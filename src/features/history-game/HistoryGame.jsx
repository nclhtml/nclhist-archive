import React, { useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { collection, doc, onSnapshot } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";

import EightDesk, { Newspaper, OfficialRanking, RoundReport } from "./EightDesk";
import { DealingTeacher, useDealingClock, useMarketFeed } from "./dealing-ui";
import { GAMEPLAY_VERSION } from "./investor-model.mjs";
import { INDUSTRIES, companyValue, exportUnitsFor } from "./resilience-model.mjs";
import { formatYen } from "./advisor-model.mjs";
import "./japan-desk.css";
import "./history-game.css";

const errorText = (error) => String(error?.message || "The request failed.").replace(/^Firebase:\s*/i, "");

function Notice({ children, type = "" }) {
  return <div className={`hg-notice ${type ? `hg-${type}` : ""}`}
    role={type === "error" ? "alert" : "status"}>{children}</div>;
}

function Field({ label, children }) {
  return <label className="hg-field"><span>{label}</span>{children}</label>;
}

function Home({ boot, adminView, game, open }) {
  const [title, setTitle] = useState("Japan: the investment years");
  const [maxPlayers, setMaxPlayers] = useState(40);
  const [code, setCode] = useState("");
  const [company, setCompany] = useState("");
  const [industry, setIndustry] = useState("electronics");
  const createRequest = useRef(null);

  async function enter(event) {
    event.preventDefault();
    if (adminView) {
      const fields = { title: title.trim(), maxPlayers: Number(maxPlayers) };
      const key = JSON.stringify(fields);
      if (createRequest.current?.key !== key) {
        createRequest.current = { key, id: crypto.randomUUID() };
      }
      const result = await game.act("create", {
        ...fields, gameplayVersion: GAMEPLAY_VERSION, requestId: createRequest.current.id,
      });
      if (result.ok) {
        createRequest.current = null;
        open(result.data.code);
      }
    } else {
      const result = await game.act("join", { code: code.trim(), company: company.trim(), industry });
      if (result.ok) open(result.data.code);
    }
  }

  const rooms = boot.rooms.filter((room) => room.kind === (adminView ? "owner" : "player"));

  return <>
    <section className="hg-hero">
      <div>
        <span className="hg-eyebrow">1985–1995 · Company simulation</span>
        <h1>Japan<br />The investment years</h1>
        <p>Trade, borrow and decide what your company makes.</p>
      </div>
      <div className="hg-hero-seal" aria-hidden="true"><strong>日本</strong><span>Classroom</span></div>
    </section>

    <div className="hg-home-grid">
      <section className="hg-panel">
        <h2>{adminView ? "Create a classroom session" : "Join your class"}</h2>
        <form onSubmit={enter}>
          <fieldset disabled={Boolean(game.busy)}>
            {adminView ? <>
              <Field label="Title"><input required minLength="2" maxLength="80" value={title}
                onChange={(event) => setTitle(event.target.value)} /></Field>
              <Field label="Maximum students"><input required type="number" min="1" max="60" value={maxPlayers}
                onChange={(event) => setMaxPlayers(event.target.value)} /></Field>
            </> : <>
              <Field label="Session code"><input required minLength="8" maxLength="8" className="hg-code-input"
                value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} /></Field>
              <Field label="Company name"><input required minLength="2" maxLength="40" value={company}
                onChange={(event) => setCompany(event.target.value)} /></Field>
              <Field label="Industry"><select value={industry} onChange={(event) => setIndustry(event.target.value)}>
                {Object.entries(INDUSTRIES).map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}
              </select><small>{INDUSTRIES[industry].description}</small></Field>
            </>}
            <button type="submit" className="hg-primary">{adminView ? "Create session" : "Join classroom"}</button>
          </fieldset>
        </form>
      </section>

      <section className="hg-panel">
        <h2>Continue a session</h2>
        {rooms.length ? <div className="hg-session-list">
          {rooms.map((room) => <button type="button" className="hg-session-link" key={room.code}
            onClick={() => open(room.code)}>{room.title}<small>{room.code}</small></button>)}
        </div> : <p>No sessions in this version yet.</p>}
      </section>
    </div>
  </>;
}

function Reflection({ room, player, game }) {
  const [answer, setAnswer] = useState(player.reflection?.text || "");
  return (
    <section className="hg-panel">
      <h2>Final reflection · From boom to downturn</h2>
      <ol>
        <li>
          <strong>Why did you make that choice?</strong> Pick one round from
          your review. Use one number from the report. What pushed you to
          borrow, invest, expand, or hold back? Consider the news, the board’s
          target, and what you expected customers to buy.
        </li>
        <li>
          <strong>How could this spread across Japan?</strong> Use two events
          from the newspapers: one from the boom and one from the downturn.
          Explain how decisions by many companies like yours could turn an
          asset-price fall into weaker spending, production or employment.
        </li>
        <li>
          <strong>What would you do differently?</strong> Change one decision
          using only what you knew at the time. What risk would it reduce,
          and what opportunity might you give up?
        </li>
      </ol>
      <p className="hg-muted">Number your three answers. A few sentences for each is enough.</p>
      {player.official && <p className="hg-muted">
        You may use a simulation decision. Say whether your evidence comes from
        your official adviser record or the separate simulation.
      </p>}
      <form onSubmit={(event) => {
        event.preventDefault();
        game.act("reflect", { code: room.code, text: answer }, "Reflection saved.");
      }}>
        <Field label="Your answer">
          <textarea required minLength="20" maxLength="1800" value={answer}
            onChange={(event) => setAnswer(event.target.value)} />
        </Field>
        <button type="submit" className="hg-primary"
          disabled={Boolean(game.busy) || answer.trim().length < 20}>Save reflection</button>
      </form>
      {player.feedback?.reviewed && <Notice><strong>Teacher feedback</strong>
        <div>{player.feedback.text || "Your teacher reviewed your answer."}</div></Notice>}
    </section>
  );
}

function Feedback({ room, player, game }) {
  const [feedback, setFeedback] = useState(player.feedback?.text || "");
  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      game.act("feedback", {
        code: room.code, targetUid: player.uid,
        reflectionSavedAt: player.reflection.savedAt, text: feedback,
      }, "Feedback saved.");
    }}>
      <Field label="Teacher feedback">
        <textarea maxLength="1000" value={feedback} onChange={(event) => setFeedback(event.target.value)} />
      </Field>
      <button type="submit" disabled={Boolean(game.busy)}>Save feedback</button>
    </form>
  );
}

function EventPlanner({ room, game }) {
  const targetRound = room.phase === "lobby" ? 0 : room.round + 1;
  const [options, setOptions] = useState(null);
  const [settings, setSettings] = useState(null);
  const busy = Boolean(game.busy);

  async function request(action) {
    const result = await game.act(action, {
      code: room.code, targetRound,
      ...(action === "configure" ? { revision: options.revision, settings } : {}),
    });
    if (result.ok) {
      setOptions(result.data);
      setSettings(result.data.config);
    }
  }

  return (
    <details className="hg-panel">
      <summary>News for the next round</summary>
      <button type="button" disabled={busy} onClick={() => request("events")}>Load event options</button>
      {options && settings && <>
        <h3 style={{ marginTop: 12 }}>{options.date}</h3>
        <ul>{options.fixed.map((event) => <li key={event.id}>{event.headline}</li>)}</ul>
        <form onSubmit={(event) => { event.preventDefault(); request("configure"); }}>
          <fieldset disabled={busy}>
            <div className="hg-form-grid">
              <Field label="Total events"><select value={settings.count} onChange={(event) =>
                setSettings({ ...settings, count: Number(event.target.value) })}>
                <option value={0}>Automatic</option>
                {[1, 2, 3].map((count) => <option key={count} value={count}
                  disabled={count < options.minimum + settings.pinned.length}>{count}</option>)}
              </select></Field>
              <Field label="Fill spare slots with"><select value={settings.mode} onChange={(event) =>
                setSettings({ ...settings, mode: event.target.value })}>
                <option value="mixed">Mixed events</option><option value="good">Positive events</option>
                <option value="bad">Negative events</option>
              </select></Field>
            </div>
            {options.optional.map((event) => {
              const checked = settings.pinned.includes(event.id);
              const limit = (settings.count || 3) - options.minimum;
              return <label key={event.id} className="hg-checkbox">
                <input type="checkbox" checked={checked} disabled={!checked && settings.pinned.length >= limit}
                  onChange={() => setSettings({ ...settings, pinned: checked
                    ? settings.pinned.filter((id) => id !== event.id) : [...settings.pinned, event.id] })} />
                {event.headline}
              </label>;
            })}
            <button type="submit">Save event plan</button>
          </fieldset>
        </form>
        <p className="hg-muted" style={{ marginTop: 12 }}>Saved selection: {options.preview.map((event) => event.headline).join(" · ")}</p>
      </>}
    </details>
  );
}

function Teacher({ room, players, game }) {
  const [selectedUid, setSelectedUid] = useState("");
  const clock = useDealingClock(room.dealing, game.marketFeed.offset);
  const active = players.filter((player) => !player.state.suspended);
  const missing = active.filter((player) => !player.ready).length;
  const selected = players.find((player) => player.uid === selectedUid);
  const busy = Boolean(game.busy);

  const control = (action, extra = {}) => game.act(action, {
    code: room.code, round: room.round, planRevision: room.planRevision, ...extra,
  });

  async function resolve() {
    if (missing && !window.confirm(`${missing} student(s) lack a saved production plan. Settle using routine management for those plans?`)) return;
    await control("resolve", { force: Boolean(missing) });
  }

  return <>
    <section className="hg-panel">
      <div className="hg-section-heading">
        <div>
          <span className="hg-eyebrow">Teacher desk</span>
          <h2>{room.title}</h2>
          <p>{players.length} / {room.maxPlayers} joined.
            {room.phase !== "lobby" && ` Round ${room.round + 1} / ${room.totalRounds}.`}
          </p>
        </div>
        <div className="hg-code-box"><small>Session code</small><strong>{room.code}</strong></div>
      </div>
      {room.round === 0 && <Notice>Round 1 is practice. Let students read their briefing before opening trading.</Notice>}
      {room.phase === "decision" && <p>Production plans saved: {active.length - missing} / {active.length}</p>}
      {room.phase !== "finished" && <DealingTeacher room={room} game={game} />}
      <div className="hg-actions">
        {room.phase === "lobby" && <button type="button" className="hg-primary"
          disabled={busy || !players.length} onClick={() => control("start")}>Open first briefing</button>}
        {room.phase === "decision" && <button type="button" className="hg-primary"
          disabled={busy || room.paused || clock.stage !== "closed"} onClick={resolve}>Settle round</button>}
        {room.phase === "results" && <button type="button" className="hg-primary"
          disabled={busy} onClick={() => control("next")}>Open next briefing</button>}
      </div>
    </section>

    {["lobby", "results"].includes(room.phase) && <EventPlanner
      key={`${room.code}:${room.phase}:${room.round}`} room={room} game={game} />}

    {room.brief && <details className="hg-panel"><summary>Current newspaper</summary>
      <Newspaper brief={room.brief} breaking={room.dealing?.breaking} />
    </details>}
    {room.phase === "finished" && <OfficialRanking rows={room.finalRanking} />}

    <section className="hg-panel">
      <h2>Class companies</h2>
<div className="hg-table-wrap"><table>
        <thead>
          <tr>
            <th>Student / company</th>
            <th>Official company value</th>
            <th>Official adviser result</th>
            <th>Student activity</th>
            <th>Inspect</th>
          </tr>
        </thead>
        <tbody>{players.map((player) => {
          const actual = player.official?.state || player.state;
          const { board } = player;
          const review = board.lastReview;
          const adviserResult = `${board.score > 0 ? "+" : ""}${formatYen(board.score)}`;

          return <tr key={player.uid}>
            <td>{player.studentName}<small className="hg-cell-subtitle">{player.company}</small></td>
            <td>
              {formatYen(companyValue(actual))}
              {actual.suspended && <small className="hg-cell-subtitle">Company closed</small>}
            </td>
            <td>
              <strong className={review && board.score < 0 ? "hg-negative" : ""}>
                {review ? adviserResult : "—"}
              </strong>
              <small className="hg-cell-subtitle">
                {board.dismissedRound !== null
                  ? `Frozen at dismissal · Round ${board.dismissedRound + 1}`
                  : review
                    ? `Settled through Round ${review.round + 1} · ${board.warnings} warnings`
                    : "No round settled yet"}
              </small>
            </td>
            <td>{player.official ? "Simulation · " : ""}{player.state.suspended ? "closed" :
              room.phase === "decision" ? player.ready ? "plan saved" : "awaiting plan" : room.phase}</td>
            <td><button type="button" onClick={() => setSelectedUid(
              selectedUid === player.uid ? "" : player.uid
            )}>{selectedUid === player.uid ? "Close" : "Inspect"}</button></td>
          </tr>;
        })}</tbody>
      </table></div>
    </section>

    {selected && <section className="hg-panel">
      <h2>{selected.company}</h2>
      {selected.ready && selected.decision && <p>
        Saved plan: make {selected.decision.production} units
        {" · "}Send {exportUnitsFor(selected.decision, selected.state.inventory)} goods overseas
        {" · "}Factory change: {selected.decision.factories}
      </p>}
      {selected.official?.history.length > 0 && <details open>
        <summary>Official company under management</summary>
        <RoundReport entry={selected.official.history.at(-1)} />
      </details>}
      {selected.history.length > 0 && <details open>
        <summary>Student’s latest completed round</summary>
        <RoundReport entry={selected.history.at(-1)} />
      </details>}
      {room.phase === "finished" && (selected.reflection ? <>
        <blockquote className="hg-student-answer">{selected.reflection.text}</blockquote>
        <Feedback key={`${selected.uid}:${selected.reflection.savedAt}`} room={room} player={selected} game={game} />
      </> : <p>No reflection submitted yet.</p>)}
    </section>}
  </>;
}

function ConnectedGame({ auth, db, exerciseId, adminView, uid }) {
  const [boot, setBoot] = useState(null);
  const [code, setCode] = useState("");
  const [room, setRoom] = useState(null);
  const [players, setPlayers] = useState(null);
  const [busy, setBusy] = useState("");
  const pending = useRef(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [liveError, setLiveError] = useState("");
  const [retry, setRetry] = useState(0);

  const callable = useMemo(() => httpsCallable(
    getFunctions(auth.app, "us-central1"), "historyGame", { timeout: 120000 }
  ), [auth]);

  useEffect(() => {
    let active = true;
    setError("");
    callable({ action: "boot", exerciseId }).then(({ data }) => {
      if (active) setBoot(data);
    }).catch((problem) => {
      if (active) { setBoot(null); setError(errorText(problem)); }
    });
    return () => { active = false; };
  }, [callable, exerciseId, code, retry]);

  useEffect(() => {
    setRoom(null);
    setPlayers(null);
    setLiveError("");
    if (!code) return undefined;

    let active = true;
    const failed = (problem) => { if (active) setLiveError(errorText(problem)); };
    const stopRoom = onSnapshot(doc(db, "hgRooms", code), (snapshot) => {
      if (!active) return;
      if (!snapshot.exists()) setLiveError("Session not found.");
      else setRoom(snapshot.data());
    }, failed);

    const stopPlayers = adminView
      ? onSnapshot(collection(db, "hgRooms", code, "players"), (snapshot) => {
        if (active) setPlayers(snapshot.docs.map((item) => ({ ...item.data(), uid: item.id })));
      }, failed)
      : onSnapshot(doc(db, "hgRooms", code, "players", uid), (snapshot) => {
        if (active) setPlayers(snapshot.exists() ? [{ ...snapshot.data(), uid }] : []);
      }, failed);

    return () => { active = false; stopRoom(); stopPlayers(); };
  }, [db, code, adminView, uid, retry]);

  async function act(action, fields, message = "") {
    if (pending.current || auth.currentUser?.uid !== uid) return { ok: false };
    pending.current = true;
    setBusy(action);
    setError("");
    setSuccess("");
    try {
      const response = await callable({ ...fields, action, exerciseId });
      setSuccess(message);
      return { ok: true, data: response.data };
    } catch (problem) {
      setError(errorText(problem));
      return { ok: false, errorCode: problem?.code };
    } finally {
      pending.current = false;
      setBusy("");
    }
  }

  const marketFeed = useMarketFeed({ auth, exerciseId, room, uid, owner: adminView && room?.ownerUid === uid });
  const game = { busy, act, marketFeed };

  let content;
  if (!boot) {
    content = error ? <button type="button" onClick={() => setRetry((n) => n + 1)}>Reconnect</button>
      : <Notice>Connecting to the classroom…</Notice>;
  } else if (boot.gameplayVersion !== GAMEPLAY_VERSION || boot.scenario !== "japan-1985-1995") {
    content = <Notice type="error">Deploy the matching website and historyGame function, then refresh.</Notice>;
  } else if (adminView && !boot.teacher) {
    content = <Notice type="error">Teacher access is required.</Notice>;
  } else if (!code) {
    content = <Home boot={boot} adminView={adminView} game={game} open={setCode} />;
  } else if (liveError) {
    content = <Notice type="error">{liveError}{" "}
      <button type="button" onClick={() => setRetry((n) => n + 1)}>Reconnect</button></Notice>;
  } else if (!room || !players) {
    content = <Notice>Loading session…</Notice>;
  } else if (room.exerciseId !== exerciseId || room.gameplayVersion !== GAMEPLAY_VERSION ||
      room.engineVersion !== boot.engineVersion || room.scenario !== boot.scenario ||
      (adminView && room.ownerUid !== uid)) {
    content = <Notice type="error">This session is not available for this account or version.</Notice>;
  } else if (!adminView && !players.length) {
    content = <Notice type="error">Your company record is unavailable.</Notice>;
  } else if ((adminView && players.length !== room.playerCount) ||
      (room.phase !== "lobby" && players.some((player) =>
        player.openedRound !== room.round ||
        player.settledRound !== (room.phase === "decision" ? room.round - 1 : room.round)
      ))) {
    content = <Notice>Synchronizing company records…</Notice>;
} else {
    const visibleRoom = marketFeed.market
      ? { ...room, dealing: marketFeed.market }
      : room;

    content = adminView
      ? <Teacher key={code} room={visibleRoom} players={players} game={game} />
      : <EightDesk key={`${code}:${uid}:${room.round}`} room={visibleRoom} player={players[0]}
          game={game} ReflectionPanel={Reflection} />;
  }

  return <>
    <div className="hg-topbar">
      <span>{adminView ? "Teacher desk" : "Investment office"} · Japan</span>
      {code && <button type="button" disabled={Boolean(busy)} onClick={() => setCode("")}>Session list</button>}
    </div>
    {error && <Notice type="error">{error}</Notice>}
    {success && <Notice type="success">{success}</Notice>}
    {busy && <small role="status">Waiting for server confirmation…</small>}
    {content}
  </>;
}

function HistoryGameView({ auth, db, exerciseId, adminView }) {
  const [identity, setIdentity] = useState({ loading: true, uid: null });
  useEffect(() => onAuthStateChanged(auth, (user) => {
    setIdentity({ loading: false, uid: user?.uid || null });
  }), [auth]);

  return <div className="ha-game"><div className="hg-container hg-stack">
    {identity.loading ? <Notice>Checking sign-in…</Notice> :
      !identity.uid ? <Notice type="error">Sign in with your website account.</Notice> :
      <ConnectedGame key={`${identity.uid}:${exerciseId}:${adminView}`} auth={auth} db={db}
        uid={identity.uid} exerciseId={exerciseId} adminView={adminView} />}
  </div></div>;
}

export function HistoryGameAdmin(props) {
  return <HistoryGameView {...props} adminView />;
}

export function HistoryGameStudent(props) {
  return <HistoryGameView {...props} adminView={false} />;
}