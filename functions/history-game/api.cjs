"use strict";

const functions = require("firebase-functions/v1");
const admin = require("firebase-admin");
const crypto = require("node:crypto");

const { GameError, ENGINE_VERSION, SCENARIO, defaultEventSettings } =
  require("./engine.cjs");
const { EIGHT_ROUNDS, normalizeEightSettings, eightEventOptions } =
  require("./eight-scenario.cjs");
const { createInvestorPacket } = require("./investor-scenario.cjs");
const { createEightTape, revealEightMarket } = require("./eight-market.cjs");

const economyModule = import("./resilience-model.mjs");
const investorModule = import("./investor-model.mjs");
const dealingModule = import("./dealing-model.mjs");

const db = admin.firestore();
const SUPER_ADMIN = "clng@ktls.edu.hk";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const roomRef = (code) => db.collection("hgRooms").doc(code);
const privateRef = (code) => db.collection("hgPrivateRooms").doc(code);
const packetRef = (code, round) => privateRef(code).collection("rounds").doc(String(round));
const membershipRef = (uid, code) =>
  db.collection("hgUsers").doc(uid).collection("rooms").doc(code);
const grantRef = (id, uid) =>
  db.collection("hgExerciseAccess").doc(id).collection("users").doc(uid);

function fail(code, message) {
  throw new functions.https.HttpsError(code, message);
}

const lower = (value) => String(value ?? "").trim().toLowerCase();

function text(value, min, max, label) {
  if (typeof value !== "string" || value.trim().length < min || value.trim().length > max) {
    fail("invalid-argument", `${label} must contain ${min}–${max} characters.`);
  }
  return value.trim();
}

function whole(value, min, max, label) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    fail("invalid-argument", `${label} must be a whole number from ${min} to ${max}.`);
  }
  return value;
}

function documentId(value, label) {
  const id = text(value, 1, 128, label);
  if (id.includes("/") || id === "." || id === "..") {
    fail("invalid-argument", `Invalid ${label}.`);
  }
  return id;
}

function uuid(value, label) {
  if (typeof value !== "string" || !UUID.test(value)) {
    fail("invalid-argument", `Invalid ${label}.`);
  }
  return value;
}

function personFrom(context) {
  if (!context.auth) fail("unauthenticated", "Sign in with your website account.");
  const token = context.auth.token;
  if (typeof token.email !== "string" || token.email_verified !== true) {
    fail("permission-denied", "Use a verified website account.");
  }
  return {
    uid: context.auth.uid,
    email: lower(token.email),
    name: String(token.name || "Student").slice(0, 80),
  };
}

async function checkAccess(tx, person, exerciseId) {
  const roleDoc = await tx.get(db.collection("user_roles").doc(person.email));
  const role = roleDoc.data()?.role;
  const teacher = person.email === SUPER_ADMIN || role === "admin";

  if (!teacher && (typeof role !== "string" || !role.trim())) {
    fail("permission-denied", "Your account has no valid website role.");
  }

  const exercise = await tx.get(db.collection("exercises").doc(exerciseId));
  if (!exercise.exists) fail("not-found", "This exercise no longer exists.");
  if (exercise.data().componentName !== "HistoryGame") {
    fail("failed-precondition", "Set the exercise component name to HistoryGame.");
  }

  const assignedGroups = Array.isArray(exercise.data().assignedGroups)
    ? exercise.data().assignedGroups : [];
  if (assignedGroups.length > 200 || assignedGroups.some((value) => typeof value !== "string")) {
    fail("failed-precondition", "The exercise has invalid assigned groups.");
  }

  const groups = new Set(assignedGroups.map(lower).filter(Boolean));
  let studentId = "";
  let className = "";
  let basis = teacher ? "admin" : groups.has("all") ? "all" :
    groups.has(lower(role)) ? "role" : "";

  if (!basis) {
    const students = await tx.get(
      db.collection("students").where("email", "==", person.email).limit(1)
    );
    const profile = students.docs[0];

    if (profile && typeof profile.data().className === "string" &&
        groups.has(lower(profile.data().className))) {
      basis = "class";
      className = profile.data().className;
      studentId = profile.id;
    }
  }

  if (!basis) fail("permission-denied", "This exercise is not assigned to your group or class.");

  return {
    teacher,
    role: typeof role === "string" ? role : "admin",
    grant: {
      exerciseId, email: person.email, roleValue: typeof role === "string" ? role : "",
      assignedGroups, basis, className, studentId,
    },
  };
}

function readRoom(snapshot, exerciseId, version) {
  if (!snapshot.exists) fail("not-found", "Session not found.");
  const room = snapshot.data();
  if (room.exerciseId !== exerciseId) {
    fail("permission-denied", "This session belongs to another exercise.");
  }
  if (
    room.gameplayVersion !== version || room.accessVersion !== 2 ||
    room.engineVersion !== ENGINE_VERSION || room.scenario !== SCENARIO
  ) {
    fail("failed-precondition", "This is an old session. Create a new classroom session.");
  }
  return room;
}

function readSetup(snapshot) {
  const setup = snapshot.data();
  if (!setup || typeof setup.seed !== "string") {
    fail("failed-precondition", "The private room configuration is missing.");
  }
  return setup;
}

function chosenSettings(setup, round) {
  return setup.scheduled?.round === round ? setup.scheduled.settings : defaultEventSettings();
}

function initialMarket(tape, round, now) {
  return {
    version: 1, round, durationMs: tape.durationMs, graceMs: tape.graceMs,
    startedAt: null, pausedAt: null, pausedMs: 0, revision: 0, tick: 0,
    prices: tape.path[0], history: [{ tick: 0, prices: tape.path[0] }], publishedAt: now,
  };
}

module.exports = functions.region("us-central1").runWith({
  timeoutSeconds: 120, memory: "512MB", maxInstances: 10,
}).https.onCall(async (data, context) => {
  try {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      fail("invalid-argument", "A request is required.");
    }

    const person = personFrom(context);
    const exerciseId = documentId(data.exerciseId, "exercise ID");
    const action = data.action;
    const now = Date.now();
    const [economy, investor, dealing] = await Promise.all([
      economyModule, investorModule, dealingModule,
    ]);
    const version = investor.GAMEPLAY_VERSION;
    const candidateCode = action === "create"
      ? Array.from({ length: 8 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join("")
      : null;
    const candidateSeed = action === "create" ? crypto.randomBytes(32).toString("hex") : null;
    const rankingKey = action === "join" ? crypto.randomUUID() : null;

    return await db.runTransaction(async (tx) => {
      const access = await checkAccess(tx, person, exerciseId);

      function finish(result) {
        tx.set(grantRef(exerciseId, person.uid), { ...access.grant, checkedAt: now });
        return result;
      }

      if (action === "boot") {
        const memberships = await tx.get(
          db.collection("hgUsers").doc(person.uid).collection("rooms")
            .where("exerciseId", "==", exerciseId)
        );
        const rooms = memberships.docs.map((doc) => doc.data())
          .filter((m) => m.gameplayVersion === version && m.accessVersion === 2 &&
            m.engineVersion === ENGINE_VERSION && m.scenario === SCENARIO &&
            (m.kind === "player" || (m.kind === "owner" && access.teacher)))
          .sort((a, b) => b.createdAt - a.createdAt)
          .map(({ code, title, kind }) => ({ code, title, kind }));

        return finish({
          teacher: access.teacher, role: access.role, rooms,
          gameplayVersion: version, engineVersion: ENGINE_VERSION, scenario: SCENARIO,
        });
      }

      if (action === "create") {
        if (!access.teacher) fail("permission-denied", "Teacher access is required.");
        if (data.gameplayVersion !== version) {
          fail("failed-precondition", "Refresh the website before creating a session.");
        }

        const title = text(data.title, 2, 80, "Session title");
        const maxPlayers = whole(data.maxPlayers, 1, 60, "Maximum students");
        const requestId = uuid(data.requestId, "request ID");
        const requestRef = db.collection("hgCreateRequests").doc(person.uid)
          .collection("requests").doc(requestId);
        const previous = await tx.get(requestRef);

        if (previous.exists) {
          const saved = previous.data();
          const existing = readRoom(await tx.get(roomRef(saved.code)), exerciseId, version);
          if (existing.ownerUid !== person.uid) fail("permission-denied", "Not your room.");
          return finish({ code: saved.code });
        }

        const reference = roomRef(candidateCode);
        if ((await tx.get(reference)).exists) {
          fail("aborted", "Please try creating the room again.");
        }

        const membership = {
          code: candidateCode, title, exerciseId, gameplayVersion: version,
          accessVersion: 2, engineVersion: ENGINE_VERSION, scenario: SCENARIO,
          createdAt: now,
        };

        tx.create(reference, {
          ...membership, ownerUid: person.uid, maxPlayers, playerCount: 0,
          phase: "lobby", round: 0, totalRounds: EIGHT_ROUNDS.length,
          advisorMode: 2, lessonVersion: 4, dealingVersion: 1, paused: false,
          marketConfig: { ...dealing.DEFAULT_MARKET_CONFIG }, marketConfigRevision: 0,
          dealing: null, brief: null, rules: null, planRevision: 0,
          briefHistory: [], marketHistory: [], finalRanking: null, updatedAt: now,
        });
        tx.create(privateRef(candidateCode), { seed: candidateSeed, scheduled: null, createdAt: now });
        tx.set(membershipRef(person.uid, candidateCode), { ...membership, kind: "owner" });
        tx.create(requestRef, { code: candidateCode, exerciseId, createdAt: now });
        return finish({ code: candidateCode });
      }

      const code = text(data.code, 8, 8, "Session code").toUpperCase();
      if (!/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/.test(code)) {
        fail("invalid-argument", "Invalid session code.");
      }

      const reference = roomRef(code);
      const room = readRoom(await tx.get(reference), exerciseId, version);
      const owner = access.teacher && room.ownerUid === person.uid;
      const playerRef = reference.collection("players").doc(person.uid);

      function ownerOnly() {
        if (!owner) fail("permission-denied", "Only this session's owner can use this control.");
      }

      function currentRound() {
        if (data.round !== room.round) {
          fail("failed-precondition", "The round changed. Wait for the screen to update.");
        }
      }

      function nextRound() {
        if (room.phase === "lobby") return 0;
        if (room.phase === "results" && room.round + 1 < room.totalRounds) return room.round + 1;
        fail("failed-precondition", "Use this control in the lobby or between rounds.");
      }

      async function getPlayer() {
        const snapshot = await tx.get(playerRef);
        if (!snapshot.exists) fail("permission-denied", "Join the session first.");
        return snapshot.data();
      }

      async function getPacket() {
        const snapshot = await tx.get(packetRef(code, room.round));
        const packet = snapshot.data();
        if (!packet || packet.index !== room.round || packet.engineVersion !== ENGINE_VERSION) {
          fail("failed-precondition", "The round's server record is missing or incompatible.");
        }
        return packet;
      }

      if (action === "join") {
        const company = text(data.company, 2, 40, "Company name");
        if ((await tx.get(playerRef)).exists) return finish({ code });
        if (room.ownerUid === person.uid) {
          fail("failed-precondition", "Use a separate student account to join.");
        }
        if (room.phase !== "lobby") fail("failed-precondition", "This session has already started.");
        if (room.playerCount >= room.maxPlayers) fail("resource-exhausted", "This session is full.");
        if (!Object.prototype.hasOwnProperty.call(economy.INDUSTRIES, data.industry)) {
          fail("invalid-argument", "Choose an available industry.");
        }

        const setup = readSetup(await tx.get(privateRef(code)));
        const director = crypto.createHash("sha256").update(`${setup.seed}:${person.uid}`).digest()[0] < 128
          ? "expansion-minded" : "conservative";

        tx.create(playerRef, {
          ...investor.initialInvestor(data.industry, director),
          uid: person.uid, studentName: person.name, company, rankingKey,
          history: [], opening: null, openedRound: -1, settledRound: -1,
          balanceRevision: 0, dealCount: 0, dealLog: [], lastDealAt: 0,
          ready: false, decision: null, reflection: null, feedback: null, joinedAt: now,
        });
        tx.update(reference, { playerCount: room.playerCount + 1, updatedAt: now });
        tx.set(membershipRef(person.uid, code), {
          code, title: room.title, exerciseId, gameplayVersion: version,
          engineVersion: ENGINE_VERSION, scenario: SCENARIO, accessVersion: 2,
          kind: "player", createdAt: now,
        });
        return finish({ code });
      }

      if (action === "marketClock") {
        if (!owner) await getPlayer();
        currentRound();

        if (room.phase !== "decision" || !room.dealing) {
          return finish({ serverNow: Date.now(), market: null });
        }

        const market = room.dealing;
        const checkedAt = Date.now();

        if (dealing.marketClock(market, checkedAt).tick <= market.tick) {
          return finish({ serverNow: checkedAt, market });
        }

        const packet = await getPacket();
        const time = Date.now();
        const published = revealEightMarket(market, packet.dealing, time, dealing);

        if (published !== market) {
          tx.update(reference, { dealing: published, updatedAt: time });
        }

        // Return only published quotes. The future price path stays private.
        return finish({ serverNow: time, market: published });
      }

      if (action === "dealOrder" || action === "finance") {
        const player = await getPlayer();
        const orderId = uuid(data.orderId, "order reference");
        const receiptRef = privateRef(code).collection("dealers").doc(person.uid)
          .collection("orders").doc(orderId);
        const previous = await tx.get(receiptRef);
        const fingerprint = JSON.stringify([
          action, data.round, data.balanceRevision, data.quoteTick, data.marketRevision,
          data.symbol, data.side, data.lots, data.kind, data.amount,
        ]);

        if (previous.exists) {
          if (previous.data().fingerprint !== fingerprint) {
            fail("invalid-argument", "This order reference already belongs to a different order.");
          }
          return finish({ receipt: previous.data().receipt });
        }

        currentRound();
        if (room.phase !== "decision" || room.paused || !room.dealing || player.state.suspended ||
            player.openedRound !== room.round || player.settledRound !== room.round - 1) {
          fail("failed-precondition", "This account cannot place orders now.");
        }
        if (data.balanceRevision !== player.balanceRevision) {
          fail("failed-precondition", "Your balance changed. Review the updated account.");
        }
        if (player.dealCount >= dealing.MAX_ORDERS) {
          fail("failed-precondition", "The round's transaction limit has been reached.");
        }

        const packet = await getPacket();
        const time = Date.now();
        if (time - player.lastDealAt < 800) {
          fail("failed-precondition", "Wait briefly before placing another order.");
        }
        const market = revealEightMarket(room.dealing, packet.dealing, time, dealing);
        const clock = dealing.marketClock(market, time);
        if (clock.paused || !["live", "grace"].includes(clock.stage)) {
          fail("failed-precondition", "Finance is not open.");
        }

        if (action === "dealOrder") {
          try {
            dealing.checkTradeWindow(market, time, data);
          } catch (error) {
            if (error instanceof dealing.DealingError) fail("failed-precondition", error.message);
            throw error;
          }
        }

        const prices = packet.dealing.path[clock.tick];
        const state = dealing.markListed(player.state, prices);
        const reserved = economy.reservedFactoryCash(
          state, player.ready ? player.decision : null, room.rules, room.brief
        );

        let result;
        if (action === "dealOrder") {
          try {
            result = economy.tradeWithInvestmentCash(
              state, prices, data.symbol, data.side, data.lots, reserved
            );
          } catch (error) {
            if (error instanceof dealing.DealingError) fail("invalid-argument", error.message);
            throw error;
          }
        } else {
          const amount = whole(data.amount, 1, 100000000, "Amount");
          const limits = economy.financeLimits(state, room.rules, reserved);
          if (!Object.prototype.hasOwnProperty.call(limits, data.kind) || amount > limits[data.kind]) {
            fail("invalid-argument", "That amount exceeds the current account limit.");
          }
          if (data.kind === "sellProperty" && Math.floor(amount * room.rules.propertyBid) < 1) {
            fail("invalid-argument", "The sale is too small.");
          }
          result = economy.applyFinance(state, room.rules, data.kind, amount, reserved);
        }

        const balanceRevision = player.balanceRevision + 1;
        const receipt = {
          ...result.receipt, action, orderId, round: room.round,
          acceptedAt: time, balanceRevision,
        };
        tx.update(playerRef, {
          state: result.state, balanceRevision, lastDealAt: time,
          dealCount: player.dealCount + 1, dealLog: [...player.dealLog, receipt].slice(-12),
        });
        tx.create(receiptRef, { fingerprint, receipt });
        if (market !== room.dealing) tx.update(reference, { dealing: market, updatedAt: time });
        return finish({ receipt });
      }

      if (action === "submit") {
        currentRound();
        const player = await getPlayer();
        const clock = dealing.marketClock(room.dealing, Date.now());
        if (
          room.phase !== "decision" || room.paused || clock.paused ||
          !["live", "grace"].includes(clock.stage) || player.state.suspended ||
          player.openedRound !== room.round || player.settledRound !== room.round - 1
        ) {
          fail("failed-precondition", "This round is not accepting production plans.");
        }
        const plan = economy.prepareProduction(player.state, data.decision, room.rules, room.brief);
        if (!plan.valid) fail("invalid-argument", plan.problem);
        tx.update(playerRef, {
          ready: true, decision: plan.decision,
          submittedAt: Math.max(now, Number(player.submittedAt || 0) + 1),
        });
        return finish({ saved: true });
      }

      if (action === "reflect") {
        if (room.phase !== "finished") fail("failed-precondition", "The game has not finished.");
        const answer = text(data.text, 20, 1800, "Reflection");
        const player = await getPlayer();
        if (player.reflection?.text === answer) return finish({ saved: true });
        tx.update(playerRef, {
          reflection: {
            text: answer, reviewKey: "reflection",
            savedAt: Math.max(now, Number(player.reflection?.savedAt || 0) + 1),
          },
          feedback: null,
        });
        return finish({ saved: true });
      }

      ownerOnly();

      if (action === "feedback") {
        if (room.phase !== "finished") fail("failed-precondition", "The game has not finished.");
        const target = reference.collection("players").doc(documentId(data.targetUid, "student ID"));
        const student = (await tx.get(target)).data();
        if (!student?.reflection || student.reflection.savedAt !== data.reflectionSavedAt) {
          fail("failed-precondition", "The reflection changed. Read the current version.");
        }
        tx.update(target, {
          feedback: { text: text(data.text, 0, 1000, "Feedback"), reviewed: true, savedAt: now },
        });
        return finish({ saved: true });
      }

      if (action === "marketSettings") {
        nextRound();
        const durationSeconds = whole(data.durationSeconds, 30, 600, "Trading time");
        const graceSeconds = whole(data.graceSeconds, 0, 120, "Final adjustment time");
        if (durationSeconds % 5 || graceSeconds % 5) {
          fail("invalid-argument", "Use 5-second steps.");
        }
        if (data.revision !== room.marketConfigRevision) {
          fail("failed-precondition", "Timing changed in another tab. Review it and retry.");
        }
        tx.update(reference, {
          marketConfig: { durationSeconds, graceSeconds },
          marketConfigRevision: room.marketConfigRevision + 1,
        });
        return finish({ saved: true });
      }

      if (action === "events" || action === "configure") {
        const target = nextRound();
        if (data.targetRound !== target) fail("failed-precondition", "The planning round changed.");
        const setup = readSetup(await tx.get(privateRef(code)));
        if (action === "events") return finish(eightEventOptions(room, setup, target, room.planRevision));
        if (data.revision !== room.planRevision) {
          fail("failed-precondition", "Another tab changed the plan. Reload event options.");
        }
        const settings = normalizeEightSettings(target, data.settings);
        const updated = { ...setup, scheduled: { round: target, settings } };
        const revision = room.planRevision + 1;
        const preview = eightEventOptions(room, updated, target, revision);
        tx.update(privateRef(code), { scheduled: updated.scheduled });
        tx.update(reference, { planRevision: revision, updatedAt: now });
        return finish(preview);
      }

      if (action === "start" || action === "next") {
        if (action === "start" && room.startedAt != null) return finish({ started: true });
        if (action === "next" && room.round === data.round + 1) return finish({ advanced: true });
        currentRound();
        const target = nextRound();
        if ((action === "start" ? room.phase !== "lobby" : room.phase !== "results") ||
            room.playerCount < 1 || data.planRevision !== room.planRevision) {
          fail("failed-precondition", "The round is not ready to open. Check the roster and event plan.");
        }

        const setup = readSetup(await tx.get(privateRef(code)));
        const players = await tx.get(reference.collection("players"));
        if (players.size !== room.playerCount) fail("failed-precondition", "The roster is out of sync.");

        const packet = createInvestorPacket(target, setup.seed, chosenSettings(setup, target));
        packet.dealing = createEightTape(packet, setup.seed, room.marketConfig, room.dealing?.prices, dealing);
        packet.brief.companyWatch = packet.dealing.watch;
        const previousProperty = room.marketHistory.at(-1)?.property ?? 100;
        const property = Math.round(previousProperty * (1 + packet.combined.propertyBps / 10000) * 100) / 100;

        for (const doc of players.docs) {
          const player = doc.data();
          if (player.settledRound !== target - 1) fail("failed-precondition", "A company is out of sync.");
          tx.update(doc.ref, {
            ...investor.openInvestorRound(player, packet),
            openedRound: target, ready: false, decision: null,
            balanceRevision: player.balanceRevision + 1, dealCount: 0, dealLog: [], lastDealAt: 0,
          });
        }

        tx.create(packetRef(code, target), packet);
        tx.update(privateRef(code), { scheduled: null });
        tx.update(reference, {
          round: target, phase: "decision", paused: false,
          dealing: initialMarket(packet.dealing, target, now), rules: packet.rules,
          brief: packet.brief, briefHistory: [...room.briefHistory, packet.brief],
          marketHistory: [...room.marketHistory, { round: target, date: packet.brief.date, property }],
          updatedAt: now, ...(action === "start" ? { startedAt: now } : {}),
        });
        return finish(action === "start" ? { started: true } : { advanced: true });
      }

      currentRound();

      if (action === "openMarket") {
        if (room.phase !== "decision" || room.paused || !room.dealing) {
          fail("failed-precondition", "Open a round before starting the market.");
        }
        if (room.dealing.startedAt != null) return finish({ opened: true });
        const time = Date.now();
        tx.update(reference, { dealing: { ...room.dealing, startedAt: time, publishedAt: time } });
        return finish({ opened: true });
      }

      if (action === "pause") {
        if (room.phase !== "decision" || !room.dealing || typeof data.paused !== "boolean") {
          fail("failed-precondition", "There is no open round to pause.");
        }
        if (data.paused === room.paused) return finish({ paused: data.paused });
        if (data.marketRevision !== room.dealing.revision) {
          fail("failed-precondition", "The market clock changed. Try again.");
        }

        const packet = await getPacket();
        const time = Date.now();
        const clock = dealing.marketClock(room.dealing, time);
        if (!["live", "grace"].includes(clock.stage)) {
          fail("failed-precondition", "Only live trading or final adjustments can be paused.");
        }

        const market = revealEightMarket(room.dealing, packet.dealing, time, dealing);
        tx.update(reference, {
          paused: data.paused,
          dealing: {
            ...market, revision: market.revision + 1, pausedAt: data.paused ? time : null,
            pausedMs: data.paused ? market.pausedMs : market.pausedMs + time - market.pausedAt,
            publishedAt: time,
          },
        });
        return finish({ paused: data.paused });
      }

      if (action !== "resolve") fail("invalid-argument", "Unknown game action.");
      if (["results", "finished"].includes(room.phase)) return finish({ resolved: true });
      if (room.phase !== "decision" || room.paused ||
          dealing.marketClock(room.dealing, Date.now()).stage !== "closed") {
        fail("failed-precondition", "Wait for trading and final adjustments to close.");
      }

      const packet = await getPacket();
      const players = await tx.get(reference.collection("players"));
      if (players.size !== room.playerCount) fail("failed-precondition", "The roster is out of sync.");
      const missing = players.docs.filter((doc) => !doc.data().state.suspended && !doc.data().ready);
      if (missing.length && data.force !== true) {
        fail("failed-precondition", `${missing.length} student(s) have not submitted a production plan.`);
      }

      const finished = room.round === room.totalRounds - 1;
      const companies = [];
      for (const doc of players.docs) {
        const player = doc.data();
        if (player.openedRound !== room.round || player.settledRound !== room.round - 1) {
          fail("failed-precondition", "A company's round record is out of sync.");
        }

        const result = investor.settleInvestorRound(player, packet);
        const complete = { ...player, ...result };
        const ending = finished ? investor.finishInvestor(complete) : null;
        if (finished) companies.push({ ...complete, ending });

        tx.update(doc.ref, {
          ...result, settledRound: room.round, ready: false, decision: null,
          balanceRevision: player.balanceRevision + 1,
          ...(finished ? { ending } : {}),
        });
      }

      const time = Date.now();
      tx.update(reference, {
        phase: finished ? "finished" : "results",
        dealing: revealEightMarket(room.dealing, packet.dealing, time, dealing),
        updatedAt: time,
        ...(finished ? { finalRanking: investor.investmentRanking(companies), finishedAt: time } : {}),
      });
      return finish({ resolved: true, finished });
    });
  } catch (error) {
    if (error instanceof functions.https.HttpsError) throw error;
    if (error instanceof GameError) {
      throw new functions.https.HttpsError("invalid-argument", error.message);
    }
    console.error("History game API error:", error);
    throw new functions.https.HttpsError(
      "internal", "The game could not complete this request. Please try again."
    );
  }
});