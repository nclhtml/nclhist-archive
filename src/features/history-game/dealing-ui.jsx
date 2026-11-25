import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { marketClock } from "./dealing-model.mjs";

function newestPublishedMarket(snapshot, reply) {
  if (
    !snapshot || !reply ||
    reply.round !== snapshot.round ||
    reply.revision !== snapshot.revision
  ) return snapshot;

  if (snapshot.startedAt == null && reply.startedAt != null) return reply;

  return reply.startedAt === snapshot.startedAt && reply.tick > snapshot.tick
    ? reply : snapshot;
}

export function useMarketFeed({ auth, exerciseId, room, uid, owner }) {
  const [offset, setOffset] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [published, setPublished] = useState(null);

  const code = room?.code;
  const round = room?.round;
  const enabled = room?.phase === "decision" && Boolean(room?.dealing) && Boolean(uid);
  const market = newestPublishedMarket(
    room?.dealing,
    enabled && published?.code === code ? published.market : null
  );

  const latest = useRef(null);
  const refreshHook = useRef(null);
  latest.current = { code, round, enabled, market };

  const call = useMemo(() => httpsCallable(
    getFunctions(auth.app, "us-central1"), "historyGame", { timeout: 30000 }
  ), [auth]);

  useEffect(() => {
    setReady(false);
    setError("");
    if (!enabled) return undefined;

    let active = true;
    let pending = false;
    let synced = false;
    let serverOffset = 0;
    let nextAttempt = 0;
    let lastReply = null;
    let lastContact = 0;
    const stagger = [...uid].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 1000;

    async function pulse(force = false) {
      const current = latest.current;
      const now = Date.now();

      if (!active || pending || !current.enabled || current.code !== code ||
          current.round !== round || auth.currentUser?.uid !== uid ||
          now < nextAttempt) return;

      const quote = newestPublishedMarket(current.market, lastReply);
      const clock = marketClock(quote, now + serverOffset);
      const quoteDue = clock.tick > quote.tick && (
        owner || clock.elapsed >= (quote.tick + 1) * 5000 + 1000 + stagger
      );
      const waitingForOpening = quote.startedAt == null &&
        now - lastContact >= (owner ? 2500 : 8000 + stagger);

      if (!force && synced && !quoteDue && !waitingForOpening) return;

      pending = true;
      const sent = Date.now();

      try {
        const { data } = await call({ action: "marketClock", exerciseId, code, round });
        if (!active) return;

        const received = Date.now();
        serverOffset = data.serverNow - (sent + received) / 2;
        lastContact = received;
        lastReply = data.market || null;

        if (lastReply?.round === round) {
          setPublished({ code, market: lastReply });
        }

        synced = true;
        setOffset(serverOffset);
        setReady(true);
        setError("");
        nextAttempt = received + 500;
      } catch (problem) {
        if (!active) return;
        synced = false;
        setReady(false);
        setError(String(problem?.message || "Unable to refresh share prices.")
          .replace(/^Firebase:\s*/i, ""));
        nextAttempt = Date.now() + 3000 + stagger;
      } finally {
        pending = false;
      }
    }

    function refresh() {
      if (document.visibilityState === "hidden") {
        synced = false;
        setReady(false);
        return;
      }
      nextAttempt = 0;
      pulse(true);
    }

    refreshHook.current = refresh;
    pulse(true);

    const timer = window.setInterval(() => {
      if (document.visibilityState !== "hidden") pulse();
    }, 500);

    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);

    return () => {
      active = false;
      refreshHook.current = null;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [enabled, code, round, owner, uid, auth, call, exerciseId]);

  const refresh = useCallback(() => refreshHook.current?.(), []);
  return { offset, ready, error, refresh, market };
}

export function useDealingClock(market, offset = 0) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (market?.startedAt == null) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [market?.startedAt]);
  return marketClock(market, now + offset);
}

export function MarketClockLabel({ clock }) {
  const seconds = Math.ceil((clock.halted ? clock.haltRemainingMs : clock.remainingMs) / 1000) || 0;
  const labels = {
    off: "Waiting", briefing: "Read the briefing", live: "Trading open",
    grace: "Final adjustments", closed: "Round closed",
  };
  return (
    <div className={`jd-clock jd-clock-${clock.stage}`} role="status">
      <span>{clock.paused ? "Paused" : clock.halted ? "Share trading suspended" : labels[clock.stage]}</span>
      {["live", "grace"].includes(clock.stage) && (
        <strong>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</strong>
      )}
    </div>
  );
}

export function DealingTeacher({ room, game }) {
  const clock = useDealingClock(room.dealing, game.marketFeed.offset);
  const [duration, setDuration] = useState(room.marketConfig.durationSeconds);
  const [grace, setGrace] = useState(room.marketConfig.graceSeconds);

  useEffect(() => {
    setDuration(room.marketConfig.durationSeconds);
    setGrace(room.marketConfig.graceSeconds);
  }, [room.marketConfigRevision, room.code, room.marketConfig.durationSeconds, room.marketConfig.graceSeconds]);

  const command = (action, fields = {}) => game.act(action, {
    code: room.code, round: room.round, marketRevision: room.dealing?.revision, ...fields,
  });

  return (
    <section className="jd-teacher-market">
      <h3>Market clock</h3>
      {room.phase === "decision" && <>
        <MarketClockLabel clock={clock} />
        {clock.stage === "briefing" && (
          <button type="button" className="hg-primary" disabled={Boolean(game.busy)}
            onClick={() => command("openMarket")}>Open market and production plans</button>
        )}
        {["live", "grace"].includes(clock.stage) && (
          <button type="button" disabled={Boolean(game.busy)}
            onClick={() => command("pause", { paused: !room.paused })}>
            {room.paused ? "Resume clock" : "Pause clock"}
          </button>
        )}
      </>}
      {["lobby", "results"].includes(room.phase) && (
        <form onSubmit={(event) => {
          event.preventDefault();
          command("marketSettings", {
            revision: room.marketConfigRevision,
            durationSeconds: Number(duration), graceSeconds: Number(grace),
          });
        }}>
          <div className="hg-form-grid">
            <label className="hg-field">Trading seconds
              <input type="number" min="30" max="600" step="5" required
                value={duration} onChange={(event) => setDuration(event.target.value)} />
            </label>
            <label className="hg-field">Final adjustment seconds
              <input type="number" min="0" max="120" step="5" required
                value={grace} onChange={(event) => setGrace(event.target.value)} />
            </label>
          </div>
          <button type="submit" disabled={Boolean(game.busy)}>Save timing</button>
        </form>
      )}
    </section>
  );
}