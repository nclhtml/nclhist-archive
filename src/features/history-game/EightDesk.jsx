import React, { useEffect, useId, useRef, useState } from "react";

import { formatYen, formatYenExact } from "./advisor-model.mjs";
import {
  adviserRoundResult, availableInvestmentCash, companyValue, exportUnitsFor,
  financeLimits, industryFor, prepareProduction, reservedFactoryCash,
} from "./resilience-model.mjs";
import {
  WARNING_LIMIT, crisisAllowance, targetForRound,
} from "./investor-model.mjs";
import {
  LISTED_SHARES, SHARES_PER_LOT, executionQuote, listedValue,
  markListed, maximumBuyLots,
} from "./dealing-model.mjs";
import { MarketClockLabel, useDealingClock } from "./dealing-ui";
import { Cash, DeskModal, Rows } from "./desk-widgets";
import "./eight-desk.css";

const signed = (value) => `${value > 0 ? "+" : ""}${formatYen(value)}`;
const pct = (value) => `${(value * 100).toFixed(1)}%`;
const SYMBOL = { cash: "¥", market: "↗", factory: "⚙", stock: "▦", news: "▤" };
const financeNames = {
  borrow: "Borrow now", repay: "Repay now",
  buyProperty: "Buy property", sellProperty: "Sell property",
};

function Glyph({ name }) {
  return <span aria-hidden="true">{SYMBOL[name]}</span>;
}

function QuantityShortcuts({ label, value, max, onChange, disabled = false }) {
  return (
    <div className="ed-quantity-buttons" role="group" aria-label={`${label} shortcuts`}>
      <button type="button" disabled={disabled || value <= 0}
        onClick={() => onChange(Math.max(0, value - 10))}
        aria-label={`Decrease ${label} by 10`}>−10</button>
      <button type="button" disabled={disabled || value >= max}
        onClick={() => onChange(Math.min(max, value + 10))}
        aria-label={`Increase ${label} by up to 10`}>+10</button>
      <button type="button" disabled={disabled || value === max}
        onClick={() => onChange(max)}
        aria-label={`Set ${label} to the maximum of ${max}`}>Max</button>
    </div>
  );
}

const NEWS_COPY = {
  mandate: "The board has given its new adviser responsibility for investments and production planning.",
  plaza: "Major industrial economies have agreed to coordinated currency action. The yen strengthens, putting pressure on Japanese exporters.",
  easing: "The Bank of Japan lowers its official discount rate in stages. Cheaper credit encourages borrowing and investment.",
  "low-rate": "The Bank of Japan’s official discount rate falls to 2.5%.",
  electronics: "The United States imposes duties on selected Japanese products, including certain colour televisions. The measures do not cover all Japanese exports.",
  optimism: "Rising share and land prices are encouraging more borrowing and investment.",
  "late-boom": "Share prices continue rising towards the end of 1989, even as credit becomes more expensive.",
  "land-downturn": "Land prices weaken after the share downturn. Buyers become more cautious and lenders reassess collateral.",
  "financial-strain": "Weak orders, unsold stock and overdue payments are putting pressure on companies with large debts.",
  "uneven-adjustment": "Some businesses see signs of recovery. Others are still cutting costs and repairing their finances.",
  "car-threat": "The United States threatens tariffs on selected Japanese luxury cars. Negotiations continue, leaving exporters uncertain.",
  "car-settlement": "An agreement on 28 June prevents the threatened luxury-car tariffs from taking effect.",
  "asset-confidence": "Greater investor confidence lifts demand for shares and property.",
  "market-anxiety": "Renewed market anxiety adds to selling pressure on shares.",
  "property-buyers": "Property buyers demand lower prices before committing funds.",
};

const NEWS_IMPLICATIONS = {
  mandate: "Keep the two accounts separate: investment cash buys assets; operating cash pays for production.",
  plaza: "A stronger yen can squeeze exporters. Is it safer to make more for buyers in Japan?",
  easing: "Loans cost less. Could borrowing help you invest, and how would you pay the bank if prices fell?",
  "low-rate": "Lower borrowing costs can make a larger loan tempting. Check the interest bill and what the loan would fund.",
  electronics: "Some electronics exports may be harder to sell. Check your industry’s overseas forecast before making extra goods.",
  "retailer-orders": "Japan’s forecast may rise. Can stock already on hand cover some of the extra demand?",
  "asset-confidence": "Shares and property may look more attractive. A higher price today does not guarantee a gain tomorrow.",
  "export-contract": "Read the overseas forecast before choosing how many goods to make for export.",
  "soft-retail": "Making at full capacity could leave more goods unsold. Check the lower end of the Japan forecast.",
  "export-setback": "Look again at the overseas range before committing cash to production.",
  "valuation-doubts": "Check how much of your investment money depends on shares continuing to rise.",
};

export function Newspaper({ brief, breaking = null }) {
  if (!brief) return null;
  return (
    <article className="hg-newspaper">
      <div className="hg-masthead">Tokyo Business Chronicle</div>
      <div className="hg-paper-dateline"><span>{brief.date}</span><span>Business edition</span></div>
      {breaking && <p className="ed-breaking"><strong>{breaking.headline}</strong> — {breaking.body}</p>}
      {brief.events.map((event) => (
        <section className="ed-news-story" key={event.id}>
          <h3>{event.headline}</h3>
          <p>{NEWS_COPY[event.id] ||
            event.body.replace(/^Fictional (?:event|relief event):\s*/i, "")}</p>
          {brief.index < 3 && NEWS_IMPLICATIONS[event.id] && (
            <details style={{ marginBottom: 10 }}>
              <summary>→ What could this mean for your company?</summary>
              <p className="hg-prompt">{NEWS_IMPLICATIONS[event.id]}</p>
            </details>
          )}
          {event.sources?.filter((source) => source.url.startsWith("https://")).map((source) => (
            <div key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">
              {source.title}
            </a></div>
          ))}
        </section>
      ))}
    </article>
  );
}

function DemandGraph({ rows, scaleFloor = 0 }) {
  const largest = Math.max(
    scaleFloor,
    ...rows.map(({ value }) => Array.isArray(value) ? value[1] : value)
  );
  const step = Math.max(25, Math.ceil(largest / 100) * 25);
  const max = step * 4;
  const ticks = [0, step, step * 2, step * 3, max];
  const position = (units) => `${units / max * 100}%`;

  return (
    <figure aria-label="Demand, supply and capacity on one scale in units of goods">
      <figcaption style={{ textAlign: "left" }}>
        <strong>Units of goods</strong> · blue bands show forecast ranges
      </figcaption>

      <div aria-hidden="true" style={{ position: "relative", height: 20, fontSize: 11 }}>
        {ticks.map((tick, index) => (
          <span key={tick} style={{
            position: "absolute",
            left: position(tick),
            transform: index === 0 ? "none" : index === 4 ? "translateX(-100%)" : "translateX(-50%)",
          }}>{tick}</span>
        ))}
      </div>

      {rows.map(({ label, value, colour }) => {
        const range = Array.isArray(value);
        const [low, high] = range ? value : [0, value];

        return (
          <div key={label} style={{ marginBottom: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
              <small>{label}</small>
              <strong>{range ? `${low}–${high}` : high}</strong>
            </div>
            <div aria-hidden="true" style={{
              position: "relative", height: 12, background: "#edf0e9", borderRadius: 3,
            }}>
              {ticks.slice(1, -1).map((tick) => (
                <span key={tick} style={{
                  position: "absolute", insetBlock: 0,
                  left: position(tick), borderLeft: "1px solid #c9d2c3",
                }} />
              ))}
              {high > 0 && <span style={{
                position: "absolute", insetBlock: 0, left: position(low),
                width: position(high - low), minWidth: 2,
                background: colour, borderRadius: 3,
              }} />}
            </div>
          </div>
        );
      })}
    </figure>
  );
}

function OperationsNote({ entry }) {
  const m = entry?.operations;
  if (!m) return null;

  return (
    <aside className="hg-notice" aria-label="Operations director’s note">
      <strong>⚙ Operations director’s note · Round {entry.round + 1}</strong>
      <div>
        Own goods made: {m.production} · Outside contract: {m.contractCapacity}
        {" "}units of capacity · Unused capacity: {m.idleCapacity} units
      </div>
      <div>
        Factory overhead: <Cash value={m.overhead} />.
        {m.idleCapacity > 0 && <>
          {" "}About <strong><Cash value={m.idleFactoryCost} /></strong>
          {" "}of that bill went to idle capacity.
        </>}
      </div>
      {m.contractChange === "started" && (
        <div>The director took outside work because at least 20% of capacity was spare.</div>
      )}
      {m.contractChange === "ended" && (
        <div>The director switched the equipment back to the company’s own production.</div>
      )}
      {(m.contractCapacity > 0 || m.switchCost > 0) && (
        <div>
          Outside-work payment: <Cash value={m.contractPayment} />
          {" · "}Switching cost: <Cash value={m.switchCost} />
          {" · "}Net effect before overhead: <strong>{signed(m.contractPayment - m.switchCost)}</strong>
        </div>
      )}
    </aside>
  );
}

export function RoundReport({ entry }) {
  if (!entry) return null;
  if (entry.inactive) return <p>No production: the company had already closed.</p>;

  return (
    <section>
      <h3>{entry.simulated ? "Simulation result" : "Company result"} · {entry.date}</h3>
      {entry.boardReview?.status && entry.boardReview.status !== "practice" && (
        <p className="hg-notice">
          <strong>{entry.boardReview.status === "met" ? "Adviser goal met" : "Adviser goal missed"}</strong>
          {" · "}Investment result: {signed(entry.boardReview.score)}
          {" · "}Goal: {signed(entry.boardReview.required)}
        </p>
      )}
      {entry.defaulted && <p className="hg-muted">No plan was submitted. Management chose output.</p>}
      {entry.directorAdded > 0 && <p className="hg-muted">
        +{entry.directorAdded} factory from the board-appointed operations director.
      </p>}

      <DemandGraph rows={[
        { label: "Japan · forecast", value: entry.forecast.domestic, colour: "#7899af" },
        {
          label: "Japan · goods sent",
          value: entry.openingInventory + entry.decision.production -
            exportUnitsFor(entry.decision, entry.openingInventory),
          colour: "#a88746",
        },
        { label: "Japan · actual orders", value: entry.domesticDemand, colour: "#356a91" },
        { label: "Japan · goods sold", value: entry.soldDomestic, colour: "#4a8050" },
        { label: "Overseas · forecast", value: entry.forecast.export, colour: "#7899af" },
        {
          label: "Overseas · goods sent",
          value: exportUnitsFor(entry.decision, entry.openingInventory),
          colour: "#a88746",
        },
        { label: "Overseas · actual orders", value: entry.exportDemand, colour: "#356a91" },
        { label: "Overseas · goods sold", value: entry.soldExport, colour: "#4a8050" },
        { label: "Factory output limit that round", value: entry.capacity, colour: "#777a73" },
      ]} />

      <Rows rows={[
        ["Made / left unsold", `${entry.decision.production} / ${entry.unsold} units`],
        ...(entry.operations ? [
          ["Unused capacity", `${entry.operations.idleCapacity} units`],
          ["Idle share of factory overhead", formatYen(entry.operations.idleFactoryCost)],
          ...(entry.operations.contractPayment || entry.operations.switchCost ? [
            ["Outside contract payment", formatYen(entry.operations.contractPayment)],
            ["Switching cost", formatYen(entry.operations.switchCost)],
          ] : []),
        ] : []),
        ["Cash tied up in stock (recorded value)", formatYen(entry.after.inventoryBook)],
        ["Storage bill", formatYen(entry.storage)],
        ["Cash from operations, after running costs", signed(entry.operatingCashFlow)],
        ["Investment result after interest", signed(entry.marketAndFinance)],
        ...(entry.companyPaidBank ? [["Bank shortfall paid by company", formatYen(entry.companyPaidBank)]] : []),
        ...(entry.investmentCashUsed ? [["Investment cash used for company bills", formatYen(entry.investmentCashUsed)]] : []),
        ...(entry.forcedLoss ? [["Loss on emergency sales", formatYen(entry.forcedLoss)]] : []),
        ["Company value", formatYen(companyValue(entry.after))],
      ]} />

      {entry.after.suspended && <p className="hg-notice hg-warning">{entry.after.failureReason}</p>}
    </section>
  );
}

export function OfficialRanking({ rows }) {
  if (!rows?.length) return null;
  return (
    <section className="hg-panel">
      <h2>Official company ranking</h2>
      <p className="hg-muted">Gain above a matching company under routine management. Practice decisions carry forward, but the practice round gives no board warning.</p>
      <div className="hg-table-wrap">
        <table>
          <thead><tr><th>Rank</th><th>Company</th><th>Gain</th><th>Company value</th><th>Outcome</th></tr></thead>
          <tbody>{rows.map((row) => (
            <tr key={row.id}>
              <td>{row.rank}</td>
              <td>{row.company}<small className="hg-cell-subtitle">{row.industry}</small></td>
              <td>{signed(row.gain)}</td>
              <td>{formatYen(row.netWorth)}</td>
              <td>{row.outcome}
                {row.dismissedRound !== null && <small className="hg-cell-subtitle">
                  Adviser dismissed after Round {row.dismissedRound + 1}
                </small>}
              </td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}

function FinalCard({ title, report }) {
  if (!report) return null;
  return (
    <section className="ed-panel">
      <h3>{title} · {report.outcome}</h3>
      <Rows rows={[
        ["Ending company value", formatYen(report.netWorth)],
        ["Largest recorded fall from peak", pct(report.drawdown)],
        ["Ending value below peak by", formatYen(report.belowPeak)],
        ["Debt left", formatYen(report.debt)],
      ]} />
      {report.reason && <p>{report.reason}</p>}
    </section>
  );
}

function BoardGoalGraph({ score, target, initialWorth }) {
  const limit = Math.max(1, initialWorth / 4);
  const at = (value) => 50 + Math.max(-1, Math.min(1, value / limit)) * 50;
  const outsideScale = Math.abs(score) > limit || Math.abs(target) > limit;

  return (
    <figure style={{ margin: "12px 4px" }}>
      <div role="img" aria-label={`Adviser result ${signed(score)}; target ${signed(target)}. Zero is in the centre.`}
        style={{ position: "relative", height: 32, background: "#dfe8dc", borderRadius: 6 }}>
        <span aria-hidden="true" style={{
          position: "absolute", top: 8, height: 16,
          left: `${Math.min(50, at(score))}%`, width: `${Math.abs(at(score) - 50)}%`,
          background: score < 0 ? "#ae4839" : "#38764a",
        }} />
        <span aria-hidden="true" style={{
          position: "absolute", insetBlock: 0, left: "50%", borderLeft: "2px solid #536450",
        }} />
        <span aria-hidden="true" style={{
          position: "absolute", insetBlock: 0, left: `${at(target)}%`,
          borderLeft: "3px dashed #87590b",
        }} />
        <span aria-hidden="true" style={{
          position: "absolute", bottom: 5, left: `${at(score)}%`, width: 13, height: 13,
          transform: "translateX(-50%)", borderRadius: "50%", background: "#1d3122",
          border: "2px solid white",
        }} />
      </div>
      <div aria-hidden="true" style={{
        display: "grid", gridTemplateColumns: "1fr 1fr 1fr", fontSize: 12, marginTop: 4,
      }}>
        <span>{signed(-limit)}</span>
        <span style={{ textAlign: "center" }}>{formatYen(0)}</span>
        <span style={{ textAlign: "right" }}>{signed(limit)}</span>
      </div>
      <figcaption style={{ textAlign: "left" }}>
        ● Your result · ┆ Goal{outsideScale ? " · A marker is beyond the scale; see the amount above." : ""}
      </figcaption>
    </figure>
  );
}

function BoardStatus({ room, player, state }) {
  const { board } = player;

  if (board.dismissedRound !== null) {
    const official = player.official?.state;
    return (
      <div className="hg-notice hg-warning">
        <strong>Dismissed after Round {board.dismissedRound + 1} · Simulation mode</strong>
        <div>Official adviser result: {signed(board.score)}.</div>
        <div>Your decisions now affect only the simulation. Management runs the official company.</div>
        {official && <div>Official company: {official.suspended ? "closed" : "operating"}.</div>}
      </div>
    );
  }

  const review = board.lastReview;
  const live = room.phase === "decision" && !state.suspended && Boolean(player.opening);
  const practice = room.round === 0;
  const current = live
    ? adviserRoundResult(state, player.opening, room.rules, room.brief) : null;
  const target = live
    ? board.target + (room.dealing?.breaking
      ? -crisisAllowance(state) : targetForRound(state, room.round))
    : review?.required ?? board.target;
  const score = board.score + (current?.result ?? 0);
  const gap = Math.max(0, target - score);

  return (
    <section className="hg-notice" aria-label="Board goal progress">
      <strong>◎ {practice ? "Practice round · no warning" :
        state.suspended ? "Company closed · no further reviews" :
        gap > 0 ? `${formatYen(gap)} ${live ? "still needed" : "short of the goal"}` :
        live ? "On target for now" : "Goal met"}</strong>
      <div>
        Adviser result: <strong>{signed(score)}</strong>
        {!practice && <> · Goal: <strong>{signed(target)}</strong>
          {" · "}Warnings: {board.warnings} / {WARNING_LIMIT}</>}
      </div>

      {!practice && <BoardGoalGraph score={score} target={target} initialWorth={state.initialNetWorth} />}
      {practice && <small>Your gains and losses carry forward. This round gives no warning.</small>}
      {live && !practice && <small>Includes this round’s loan interest. Holdings can still change in value.</small>}

      <details>
        <summary>What counts towards my target?</summary>
        <Rows rows={current ? [
          ["Result carried from earlier rounds", signed(board.score)],
          ["Share and property result so far", signed(current.marketChange)],
          ["Property income if held through settlement", signed(current.propertyIncome)],
          ["Loan interest already included", signed(-current.interest)],
          ["Current adviser result", signed(score)],
        ] : [
          ["Investment result in the last reviewed round", signed(review?.roundResult ?? 0)],
          ["Total adviser result", signed(score)],
        ]} />
        <p className="hg-muted">
          Trading fees count. Borrowed money is not profit. Factory spending,
          production profits and losses, and emergency sales for company bills
          are recorded in the company accounts, not this target.
        </p>
      </details>
    </section>
  );
}

function decisionEvidence(history) {
  const findings = new Map();

  function keep(key, label, weight, entry, detail) {
    if (!findings.has(key) || findings.get(key).weight < weight) {
      findings.set(key, { key, label, weight, round: entry.round + 1, detail });
    }
  }

  for (const entry of history) {
    if (entry.inactive) continue;
    const f = entry.financeEvidence;
    const o = entry.operations;

    if (f && f.debtBeforePayment > 0 && entry.companyPaidBank > 0) {
      keep("debt", "Borrowing strained company cash", entry.companyPaidBank, entry,
        `The company covered ${formatYen(entry.companyPaidBank)} of bank payments that the investment desk could not meet. Debt before principal repayment was ${formatYen(f.debtBeforePayment)}.`);
    }

    if (f && f.openingRiskAssets > 0 &&
        f.openingRiskAssets >= f.openingGrossAssets * 0.40 && f.marketChange < 0) {
      keep("assets", "Large exposure to falling asset prices", -f.marketChange, entry,
        `The company entered the round with ${formatYen(f.openingRiskAssets)} in shares and property. Market moves and trades together cost ${formatYen(-f.marketChange)}, before interest.`);
    }

    if (f && f.investmentCash > 0 && entry.boardReview?.status === "missed" &&
        f.riskAssets <= f.investmentCash / 3) {
      keep("cash", "Was keeping cash worth missing the target?", entry.boardReview.gap, entry,
        `The desk held ${formatYen(f.investmentCash)} in cash at the trading close. The board target was missed by ${formatYen(entry.boardReview.gap)}. Keeping cash may still have protected the company.`);
    }

    if (!o || entry.defaulted) continue;

    const lowerDemand = entry.forecast.domestic[0] + entry.forecast.export[0];
    const upperDemand = entry.forecast.domestic[1] + entry.forecast.export[1];
    const excess = o.goodsOffered - upperDemand;
    const short = o.totalDemand - o.goodsOffered;

    if (excess >= 5 && o.production > 0 && o.unsold >= 5) {
      keep("overproduce", "Possible overproduction", o.unsold, entry,
        `Stock plus new production supplied ${o.goodsOffered} goods against an upper forecast of ${upperDemand}. ${o.unsold} were left unsold.`);
    }

    if (short >= 10 && o.goodsOffered < lowerDemand) {
      const cause = o.production >= o.fundedCapacity
        ? "The plan used all the output the company could fund with this factory choice."
        : `The plan made ${o.production} new goods out of ${o.fundedCapacity} it could fund with this factory choice.`;
      keep("underproduce", "Supply fell short of demand", short, entry,
        `${o.goodsOffered} goods were offered; actual orders totalled ${o.totalDemand}. ${cause}`);
    }

    if (o.idleCapacity >= 25) {
      keep("capacity", "Unused factory capacity", o.idleFactoryCost, entry,
        `${o.idleCapacity} units of capacity went unused. Their share of the factory bill was about ${formatYen(o.idleFactoryCost)}. Consider whether the issue was cash, weak orders, or too much capacity.`);
    }
  }

  return [...findings.values()];
}

function InvestmentDebrief({ player }) {
  function take(simulated) {
    return player.history.filter((entry) =>
      !entry.inactive && Boolean(entry.simulated) === simulated
    );
  }

  function resultBlock(title, entries) {
    if (!entries.length) return null;
    const total = (key) => entries.reduce((sum, entry) => sum + (entry[key] || 0), 0);
    const findings = decisionEvidence(entries);

    return (
      <section style={{ marginTop: 16 }}>
        <h3>{title}</h3>
        <Rows rows={[
          ["Investment and finance result, after interest", signed(total("marketAndFinance"))],
          ["Operating profit or loss", signed(total("operatingProfit"))],
          ["Loss on emergency asset sales", formatYen(total("forcedLoss"))],
        ]} />
        {findings.length ? findings.map((item) => (
          <details key={item.key}>
            <summary>Round {item.round} · {item.label}</summary>
            <p>{item.detail}</p>
          </details>
        )) : <p className="hg-muted">
          No clear warning pattern was flagged. You can still choose a round to analyse.
        </p>}
      </section>
    );
  }

  return (
    <section className="ed-panel">
      <h2>What drove your result?</h2>
      <p>Official adviser result: <strong>{signed(player.board.score)}</strong> from investments after interest. The company ranking measures a separate result.</p>
      {resultBlock("While you were the official adviser", take(false))}
      {resultBlock("Your separate simulation after dismissal", take(true))}
    </section>
  );
}

function readPending(key) {
  try { return JSON.parse(sessionStorage.getItem(key) || "null"); }
  catch { return null; }
}

function productionDraft(player) {
  const decision = player.decision;
  return {
    japanNew: decision?.japanNew ?? 0,
    overseasNew: decision?.overseasNew ?? 0,
    factories: decision?.factories ?? 0,
  };
}

const signedPercent = (value) =>
  `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;

function PriceChart({
  points, limit, low, high, baseline, xTicks, formatY, colour, label, stepped = false,
}) {
  const x = (n) => 43 + n / Math.max(1, limit) * 254;
  const y = (n) => 77 - (n - low) / (high - low) * 65;
  const last = points[points.length - 1];

  const path = points.map((point, index) =>
    index === 0 ? `M ${x(point.x)} ${y(point.y)}` :
      stepped ? `H ${x(point.x)} V ${y(point.y)}` :
        `L ${x(point.x)} ${y(point.y)}`
  ).join(" ");

  return (
    <svg viewBox="0 0 310 103" className="ed-price-plot" role="img" aria-label={label}>
      {[high, baseline, low].map((value) => (
        <g key={value}>
          <line x1="43" x2="297" y1={y(value)} y2={y(value)}
            stroke={value === baseline ? "#87917f" : "#dbe2d6"}
            strokeDasharray={value === baseline ? "4 3" : undefined} />
          <text x="38" y={y(value) + 3} textAnchor="end">{formatY(value)}</text>
        </g>
      ))}
      {xTicks.map(([tick, name]) => (
        <text key={tick} x={x(tick)} y="96" textAnchor="middle">{name}</text>
      ))}
      <path d={path} fill="none" stroke={colour} strokeWidth="2.5"
        strokeLinejoin="round" strokeLinecap="round" />
      {stepped
        ? points.map((point) => <circle key={point.x} cx={x(point.x)} cy={y(point.y)}
          r="3" fill={colour} />)
        : last && <circle cx={x(last.x)} cy={y(last.y)} r="3" fill={colour} />}
    </svg>
  );
}

const GUIDE_STEPS = [
  {
    tab: "market", target: "goal", icon: "news",
    title: "Your job as adviser",
    text: "Grow the company and keep enough cash to pay its bills. Round 1 is practice: there is no warning, but your decisions carry forward. After three missed reviews, you can keep practising in a separate simulation.",
  },
  {
    tab: "market", target: "funds", icon: "cash",
    title: "What you can spend",
    text: "Use investment cash for shares, property or a factory decision you make. Saving a factory plan sets that money aside. The company uses separate operating cash to make goods.",
  },
  {
    tab: "market", target: "shares", icon: "market",
    title: "Compare the four shares",
    text: "Each line shows the change since trading opened. The dashed line means no change. All four cards use the same scale. Tap a card to choose that share.",
  },
  {
    tab: "market", target: "order", icon: "market",
    title: "Place a share order",
    text: "Choose Buy or Sell, enter the number of lots, then check the cash amount and fee. One lot is 1,000 shares. The order takes effect when you confirm it.",
  },
  {
    tab: "market", target: "bank", icon: "cash",
    title: "Borrow or repay",
    text: "A confirmed loan goes straight into investment cash, so you can use it before trading closes. The company still owes the money and pays interest.",
  },
  {
    tab: "market", target: "property", icon: "market",
    title: "Property moves differently",
    text: "Each dot is a price set at a round opening. Property does not move with the live shares. Check how much you could sell and what buyers would pay.",
  },
  {
    tab: "production", target: "forecast", icon: "factory",
    title: "Read the demand ranges",
    text: "The blue bands show likely orders in Japan and overseas. The grey bar is what your factories can make, not a limit on customer demand. Check stock on hand before opening another factory.",
  },
  {
    tab: "production", target: "output", icon: "factory",
    title: "Choose what to make",
    text: "Enter new goods for Japan and new goods for overseas. The desk adds them and checks your limit. Stock already on hand is offered separately. A new factory only adds capacity next round.",
  },
  {
    tab: "production", target: "save", icon: "stock",
    title: "Save your production plan",
    text: "Editing the boxes does not save the plan. Use this button before the deadline. After settlement, your report opens with actual orders, sales and unsold stock.",
  },
  {
    tab: "market", target: "clock", icon: "market",
    title: "Watch the clock",
    text: "When share trading ends, Final adjustments is your last chance to save production. Then your teacher settles the round. You’re ready to practise.",
  },
];

function SpotlightTour({ rootRef, step, index, onMove, onClose, marketRunning }) {
  const dialog = useRef(null);
  const card = useRef(null);
  const heading = useRef(null);
  const id = useId();
  const [layout, setLayout] = useState(null);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  useEffect(() => {
    let frame = 0;
    let target = null;
    let observer = null;

    function measure() {
      frame = 0;
      const viewport = dialog.current?.getBoundingClientRect();
      if (!viewport || !card.current) return;

      const bounds = target?.getBoundingClientRect();
      const width = viewport.width;
      const height = viewport.height;
      const cardWidth = card.current.offsetWidth;
      const cardHeight = card.current.offsetHeight;
      const clamp = (n, min, max) => Math.max(min, Math.min(n, Math.max(min, max)));

      let spot = null;
      let left = (width - cardWidth) / 2;
      let top = (height - cardHeight) / 2;

      if (bounds?.width && bounds.height) {
        const x1 = clamp(bounds.left - viewport.left - 5, 4, width - 4);
        const y1 = clamp(bounds.top - viewport.top - 5, 4, height - 4);
        const x2 = clamp(bounds.right - viewport.left + 5, 4, width - 4);
        const y2 = clamp(bounds.bottom - viewport.top + 5, 4, height - 4);

        if (x2 > x1 && y2 > y1) {
          spot = { left: x1, top: y1, width: x2 - x1, height: y2 - y1 };

          if (width - x2 >= cardWidth + 24) {
            left = x2 + 12;
            top = y1;
          } else if (x1 >= cardWidth + 24) {
            left = x1 - cardWidth - 12;
            top = y1;
          } else {
            left = (x1 + x2 - cardWidth) / 2;
            if (height - y2 >= cardHeight + 24) top = y2 + 12;
            else if (y1 >= cardHeight + 24) top = y1 - cardHeight - 12;
            else top = y1 > height - y2 ? 12 : height - cardHeight - 12;
          }
        }
      }

      const next = {
        spot,
        left: clamp(left, 12, width - cardWidth - 12),
        top: clamp(top, 12, height - cardHeight - 12),
      };
      setLayout((old) => JSON.stringify(old) === JSON.stringify(next) ? old : next);
    }

    function queueMeasure() {
      if (!frame) frame = requestAnimationFrame(measure);
    }

    frame = requestAnimationFrame(() => {
      frame = 0;
      target = rootRef.current?.querySelector(`[data-guide="${step.target}"]`) ||
        rootRef.current?.querySelector(`[data-guide-tab="${step.tab}"]`);
      target?.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      measure();
      heading.current?.focus({ preventScroll: true });

      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(queueMeasure);
        if (target) observer.observe(target);
        if (card.current) observer.observe(card.current);
      }
    });

    window.addEventListener("resize", queueMeasure);
    document.addEventListener("scroll", queueMeasure, true);
    window.visualViewport?.addEventListener("resize", queueMeasure);

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", queueMeasure);
      document.removeEventListener("scroll", queueMeasure, true);
      window.visualViewport?.removeEventListener("resize", queueMeasure);
    };
  }, [rootRef, step]);

  const last = index === GUIDE_STEPS.length - 1;

  return (
    <dialog ref={dialog} className="ed-tour"
      aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`}
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      {layout?.spot
        ? <div className="ed-tour-spot" style={layout.spot} aria-hidden="true" />
        : <div className="ed-tour-dim" aria-hidden="true" />}
      <section ref={card} className="ed-tour-card"
        style={{ left: layout?.left ?? 12, top: layout?.top ?? 12 }}>
        <small>Desk tour · {index + 1} / {GUIDE_STEPS.length}</small>
        <h2 ref={heading} id={`${id}-title`} tabIndex={-1}>
          <Glyph name={step.icon} /> {step.title}
        </h2>
        <p id={`${id}-text`}>{step.text}</p>
        {index === 0 && <small>The tour won’t place orders or change your plan.</small>}
        {marketRunning && <small>The clock is running. You can skip and reopen the tour later.</small>}
        <div className="ed-tour-actions">
          <button type="button" disabled={index === 0} onClick={() => onMove(index - 1)}>Back</button>
          <button type="button" className="hg-primary"
            onClick={() => last ? onClose() : onMove(index + 1)}>
            {last ? "Finish tour" : "Next"}
          </button>
        </div>
        <button type="button" className="ed-tour-skip" onClick={onClose}>Skip tour</button>
      </section>
    </dialog>
  );
}

export default function EightDesk({ room, player, game, ReflectionPanel }) {
  const [tab, setTab] = useState("market");
  const [document, setDocument] = useState(null);
  const [guideStep, setGuideStep] = useState(0);
  const deskRoot = useRef(null);
  const helpButton = useRef(null);
  const loadedSubmission = useRef(player.submittedAt);
  const seen = useRef(new Set());
  const offeredNews = useRef(null);
  const [symbol, setSymbol] = useState(LISTED_SHARES[0].id);
  const [side, setSide] = useState("buy");
  const [lots, setLots] = useState(1);
  const [kind, setKind] = useState("borrow");
  const [financePercent, setFinancePercent] = useState(50);
  const [draft, setDraft] = useState(() => productionDraft(player));
  const [receipt, setReceipt] = useState(null);
  const [ackRevision, setAckRevision] = useState(0);
  const pendingKey = `hg-r7-order:${room.code}:${room.round}:${player.uid}`;
  const [pending, setPending] = useState(() => readPending(pendingKey));

  const market = room.dealing;
  const clock = useDealingClock(market, game.marketFeed.offset);
  const state = !player.state.suspended && market ? markListed(player.state, market.prices) : player.state;
  const inRound = room.phase === "decision";
  const open = inRound && !state.suspended && !room.paused && !clock.paused &&
    ["live", "grace"].includes(clock.stage);
  const busy = Boolean(game.busy);
  const accountReady = player.balanceRevision >= ackRevision && !pending && !busy;
  const quoteReady = market?.tick === clock.tick && game.marketFeed.ready;
  const marketOpen = open && clock.stage === "live" && !clock.halted && quoteReady;
  const plan = room.brief && !state.suspended
    ? prepareProduction(state, draft, room.rules, room.brief) : null;
  const factoryReserve = reservedFactoryCash(
    state, inRound && player.ready ? player.decision : null, room.rules, room.brief
  );
  const spendableCash = availableInvestmentCash(state, factoryReserve);
  const limits = room.rules && !state.suspended
    ? financeLimits(state, room.rules, factoryReserve) : {};
  const maximum = state.suspended ? 0 : side === "buy"
    ? maximumBuyLots(state.listedPrices, symbol, spendableCash)
    : Math.min(5000, state.listed[symbol].lots);
  const quote = Number.isSafeInteger(lots) && lots >= 1 && lots <= maximum
    ? executionQuote(state.listedPrices, symbol, side, lots) : null;

  const selectedHolding = state.listed[symbol];
  const estimatedSaleGain = quote?.side === "sell"
    ? quote.cashAmount - (
        quote.lots === selectedHolding.lots
          ? selectedHolding.cost
          : Math.floor(selectedHolding.cost * quote.lots / selectedHolding.lots)
      )
    : null;

  const financeAmount = Math.floor((limits[kind] || 0) * financePercent / 100);
  const latest = player.history.at(-1);
  const selected = LISTED_SHARES.find((item) => item.id === symbol);
  const propertyRow = room.marketHistory.at(-1);
  const newsKey = `hg-r7-news:${room.code}:${player.uid}:${room.round}`;
  const guideKey = `hg-r7-guide:${room.code}:${player.uid}`;
  const reportKey = `hg-r8-report:${room.code}:${player.uid}:${room.round}`;
  const guide = GUIDE_STEPS[guideStep];

  const hasNewDraft = !player.ready || !player.decision ||
    draft.japanNew !== player.decision.japanNew ||
    draft.overseasNew !== player.decision.overseasNew ||
    draft.factories !== player.decision.factories;

  useEffect(() => {
    if (!player.ready || !player.decision || loadedSubmission.current === player.submittedAt) return;
    loadedSubmission.current = player.submittedAt;
    setDraft(productionDraft(player));
  }, [player]);

  useEffect(() => {
    if (!inRound || offeredNews.current === newsKey) return;
    offeredNews.current = newsKey;

    if (!seen.current.has(newsKey) && !readPending(newsKey)) {
      setDocument("news");
    } else if (room.round === 0 && !seen.current.has(guideKey) && !readPending(guideKey)) {
      setGuideStep(0);
      setTab(GUIDE_STEPS[0].tab);
      setDocument("guide");
    }
  }, [inRound, newsKey, guideKey, room.round]);

  useEffect(() => {
    if (!["results", "finished"].includes(room.phase) ||
        latest?.round !== room.round || latest.inactive ||
        seen.current.has(reportKey) || readPending(reportKey)) return;

    setDocument("settlement");
  }, [room.phase, room.round, latest?.round, latest?.inactive, reportKey]);

  function markSeen(key) {
    seen.current.add(key);
    try {
      sessionStorage.setItem(key, "true");
    } catch {
      // Still remember it while the desk is open.
    }
  }

  function moveGuide(index) {
    setGuideStep(index);
    setTab(GUIDE_STEPS[index].tab);
  }

  function openGuide() {
    moveGuide(0);
    setDocument("guide");
  }

  function closeDocument() {
    if (document === "news" && inRound && !seen.current.has(newsKey) && !readPending(newsKey)) {
      markSeen(newsKey);
      if (room.round === 0 && !seen.current.has(guideKey) && !readPending(guideKey)) {
        openGuide();
        return;
      }
    }

    if (document === "settlement") markSeen(reportKey);
    if (document === "guide") {
      markSeen(guideKey);
      requestAnimationFrame(() => helpButton.current?.focus({ preventScroll: true }));
    }
    setDocument(null);
  }

  function remember(order) {
    setPending(order);
    try {
      if (order) sessionStorage.setItem(pendingKey, JSON.stringify(order));
      else sessionStorage.removeItem(pendingKey);
    } catch {
      // The server still prevents a retry from executing the same order twice.
    }
  }

  async function transmit(order) {
    remember(order);
    const result = await game.act(order.action, order.data);

    if (result.ok) {
      setReceipt(result.data.receipt);
      setAckRevision(result.data.receipt.balanceRevision);
      remember(null);
    } else if ([
      "functions/invalid-argument", "functions/failed-precondition",
      "functions/permission-denied", "functions/not-found", "functions/unauthenticated",
    ].includes(result.errorCode)) {
      remember(null);
    }
    game.marketFeed.refresh();
  }

  function place(action, fields) {
    if (!accountReady) return;
    transmit({ action, data: {
      code: room.code, round: room.round, orderId: crypto.randomUUID(),
      balanceRevision: player.balanceRevision, ...fields,
    } });
  }

  const shareHistory = Object.fromEntries(LISTED_SHARES.map(({ id }) => {
    const ticks = market?.history || [];
    const openingPrice = ticks[0]?.prices[id] ?? state.listedPrices[id];
    return [id, ticks.length ? ticks.map(({ tick, prices }) => ({
      x: tick * 5,
      y: (prices[id] / openingPrice - 1) * 100,
    })) : [{ x: 0, y: 0 }]];
  }));
  const largestShareMove = Math.max(0, ...Object.values(shareHistory)
    .flat().map((point) => Math.abs(point.y)));
  const shareScale = Math.max(1, Math.ceil(largestShareMove / 2) * 2);
  const tradingSeconds = (market?.durationMs || 120000) / 1000;

  const propertyPoints = [
    { x: 0, y: 100 },
    ...room.marketHistory.map((row) => ({ x: row.round + 1, y: row.property })),
  ];
  const propertyLow = Math.min(90, Math.floor(Math.min(...propertyPoints.map((p) => p.y)) / 10) * 10);
  const propertyHigh = Math.max(110, Math.ceil(Math.max(...propertyPoints.map((p) => p.y)) / 10) * 10);

  function change(key, value) {
    const number = Number(value);
    if (!Number.isSafeInteger(number)) return;
    if (key !== "factories" && (number < 0 || number > 999)) return;
    setDraft((old) => ({ ...old, [key]: number }));
  }

  const newGoods = draft.japanNew + draft.overseasNew;
  const stockOverseas = plan?.stockForExport ?? 0;
  const stockJapan = state.inventory - stockOverseas;
  const forecast = plan?.terms.forecast;

  return (
    <div className="ed-root" ref={deskRoot}>
      <header className="ed-header">
        <div className="ed-company">
          <span>{industryFor(state.industry).name}</span>
          <h1>{player.company}</h1>
          <small>{room.brief ? `${room.brief.date} · Round ${room.round + 1} / ${room.totalRounds}` : "Waiting for the first briefing"}</small>
        </div>
        <div className="ed-cash" data-guide="funds">
          <small><Glyph name="cash" /> Cash available to invest</small>
          <strong><Cash value={spendableCash} /></strong>
          {factoryReserve > 0 && <small><Cash value={factoryReserve} /> reserved for your saved factory plan</small>}
        </div>
        <button type="button" className="ed-worth" onClick={() => setDocument("balance")}>
          <span><small>{player.official ? "Simulated company value" : "Company value"}</small>
            <strong><Cash value={companyValue(state)} /></strong></span>
        </button>
      </header>

      {room.phase === "lobby" ? (
        <section className="ed-panel">
          <h2>Board appointment</h2>
          <p>Manage the investments and choose what the company makes.</p>
          <Rows rows={[
            ["Board-appointed operations director", state.director],
            ["Company factories", state.factories],
          ]} />
        </section>
      ) : <>
        <div className="ed-toolbar">
          <div className="ed-document-buttons">
            <button type="button" onClick={() => setDocument("news")}><Glyph name="news" /> Newspaper</button>
            <button type="button" onClick={() => setDocument("history")}><Glyph name="stock" /> Round reports</button>
            <button type="button" ref={helpButton} onClick={openGuide}>? Desk tour</button>
          </div>
          {inRound && <div data-guide="clock"><MarketClockLabel clock={clock} /></div>}
        </div>

        {inRound && market && market.startedAt != null && (
          <small className="hg-muted">
            Shares · latest published quote: {market.tick * 5}s after opening
          </small>
        )}

        {inRound && game.marketFeed.error && (
          <div className="hg-notice hg-warning" role="status">
            Share prices could not refresh: {game.marketFeed.error}{" "}
            <button type="button" onClick={game.marketFeed.refresh}>Retry prices</button>
          </div>
        )}

        <div data-guide="goal"><BoardStatus room={room} player={player} state={state} /></div>
        {market?.breaking && <div className="ed-market-note"><strong>{market.breaking.headline}</strong>
          {" · "}{clock.halted ? "Shares are paused" : "See the newspaper"}</div>}
        {state.suspended && <div className="hg-notice hg-warning">{state.failureReason}</div>}

        <nav className="ed-main-tabs" aria-label="Adviser desk">
          <button type="button" data-guide-tab="market" aria-pressed={tab === "market"} className={tab === "market" ? "hg-primary" : ""}
            onClick={() => setTab("market")}><Glyph name="market" /> Markets &amp; Finance</button>
          <button type="button" data-guide-tab="production" aria-pressed={tab === "production"} className={tab === "production" ? "hg-primary" : ""}
            onClick={() => setTab("production")}><Glyph name="factory" /> Production</button>
        </nav>

        {pending && (
          <div className="hg-notice hg-warning">
            Checking your last transaction.{" "}
            <button type="button" disabled={busy} onClick={() => transmit(pending)}>Check or retry the same order</button>
          </div>
        )}
        {receipt && <div className="ed-close-strip" role="status">
          {receipt.action === "finance"
            ? `${financeNames[receipt.kind]} · Investment cash ${signed(receipt.cashChange)}`
            : `${receipt.side === "buy" ? "Bought" : "Sold"} ${receipt.shares} shares · ${formatYen(receipt.cashAmount)}`}
        </div>}

        {tab === "market" ? (
          <section className="ed-panel">
            <div className="ed-stock-layout">
              <div>
                <div className="ed-plot-caption" data-guide="shares">
                  <strong>Share prices</strong>
                  <small>Change since trading opened · same scale on all four charts</small>
                </div>
                <div className="ed-share-grid">
                  {LISTED_SHARES.map((item) => {
                    const points = shareHistory[item.id];
                    const move = points[points.length - 1].y;
                    const opening = market?.history[0]?.prices[item.id];
                    const previous = player.opening?.before?.listedPrices?.[item.id];
                    const holding = state.listed[item.id];
                    const holdingValue = holding.lots * state.listedPrices[item.id];
                    const holdingGain = holdingValue - holding.cost;
                    const holdingColour = holdingGain < 0
                      ? "ed-loss" : holdingGain > 0 ? "ed-profit" : "ed-neutral";

                    return (
                      <button type="button" key={item.id} aria-pressed={symbol === item.id}
                        className={`ed-share-card ${symbol === item.id ? "ed-selected" : ""}`}
                        onClick={() => { setSymbol(item.id); setLots(1); }}>
                        <strong>{item.name}</strong><br />
                        <small>{item.sector}</small>
                        <div className="ed-card-price">
                          <strong>{formatYenExact(
                            (market?.prices[item.id] ?? state.listedPrices[item.id]) / SHARES_PER_LOT
                          )}</strong>
                          <span className={move < 0 ? "ed-loss" : move > 0 ? "ed-profit" : "ed-neutral"}>
                            {signedPercent(move)}
                          </span>
                        </div>
                        <PriceChart points={points} limit={tradingSeconds}
                          low={-shareScale} high={shareScale} baseline={0}
                          xTicks={[[0, "0s"], [tradingSeconds, `${tradingSeconds}s`]]}
                          formatY={(value) => value === 0 ? "0%" : signedPercent(value)}
                          colour={item.colour}
                          label={`${item.name}: ${signedPercent(move)} since trading opened`} />
                        {opening && previous && <small className="ed-help">
                          Opening vs. {room.round === 0 ? "starting price" : "last close"}:
                          {" "}{signedPercent((opening / previous - 1) * 100)}
                        </small>}
                        {holding.lots > 0 ? (
                          <div className="ed-holding-details">
                            <span>{holding.lots} {holding.lots === 1 ? "lot" : "lots"} held</span>
                            <span>
                              Holding value: <strong><Cash value={holdingValue} /></strong>
                              {" "}(<strong className={holdingColour}>{signed(holdingGain)}</strong>)
                            </span>
                            <span>Gain/loss vs. what you paid, before selling costs</span>
                          </div>
                        ) : <small>No shares held</small>}
                        <span className="ed-company-signal">
                          {room.brief.companyWatch?.find((news) => news.symbol === item.id)?.text}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <section className="ed-order" data-guide="order">
                <h3>{selected.name}</h3>
                <div className="ed-buy-sell">
                  <button type="button" aria-pressed={side === "buy"} onClick={() => { setSide("buy"); setLots(1); }}>Buy</button>
                  <button type="button" aria-pressed={side === "sell"} onClick={() => { setSide("sell"); setLots(1); }}>Sell</button>
                </div>
                <label className="hg-field">
                  Lots · 1 lot = {SHARES_PER_LOT.toLocaleString()} shares
                  <input type="number" min="1" max={maximum} step="1" value={lots}
                    onChange={(event) => setLots(Number(event.target.value))} />
                </label>
<QuantityShortcuts
                  label={side === "buy" ? "lots to buy" : "lots to sell"}
                  value={lots} max={maximum} onChange={setLots}
                  disabled={Boolean(pending) || busy || state.suspended}
                />
                <small className="ed-help">Up to {maximum} lots</small>
                {quote && <Rows rows={[
                  ["Fee", formatYen(quote.fee)],
                  [side === "buy" ? "Total cost" : "Cash received", formatYen(quote.cashAmount)],
                  ...(estimatedSaleGain === null ? [] : [[
                    "Estimated gain/loss on this sale",
                    <strong className={estimatedSaleGain < 0
                      ? "ed-loss" : estimatedSaleGain > 0 ? "ed-profit" : "ed-neutral"}>
                      {signed(estimatedSaleGain)}
                    </strong>,
                  ]]),
                ]} />}
                <button type="button" className="hg-primary hg-full" disabled={!marketOpen || !accountReady || !quote}
                  onClick={() => place("dealOrder", {
                    symbol, side, lots, quoteTick: market.tick, marketRevision: market.revision,
                  })}>{side === "buy" ? "Buy now" : "Sell now"}</button>
                {open && clock.stage === "live" && !quoteReady && <small className="ed-help">Updating quote…</small>}
              </section>
            </div>

            <div className="hd-two-columns" style={{
              display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 265px), 1fr))",
              gap: 14, marginTop: 16,
            }}>
              <section className="ed-options">
                <div data-guide="property">
                  <h3>Property</h3>
                  <strong>Index {propertyRow?.property.toFixed(1) ?? "100.0"}</strong>
                  <small className="ed-help">
                    This opening: {signedPercent(room.brief.openingMove.propertyReturn * 100)}
                    {" · "}One price per round
                  </small>
                  <PriceChart points={propertyPoints} limit={room.totalRounds}
                    low={propertyLow} high={propertyHigh} baseline={100}
                    xTicks={[[0, "Base"], ...Array.from({ length: room.totalRounds }, (_, i) =>
                      [i + 1, `R${i + 1}`])]}
                    formatY={String} colour="#9c772e" stepped
                    label="Property index. Base is 100; each dot is a published round opening." />
                </div>
                <Rows rows={[
                  ["Property held", formatYen(state.property)],
                  ["Still eligible for sale this round", formatYen(limits.sellProperty || 0)],
                  ["Cash per ¥100 of property sold", `¥${Math.round(room.rules.propertyBid * 100)}`],
                ]} />
              </section>

              <section className="ed-options">
                <h3><Glyph name="cash" /> Bank &amp; property orders</h3>
                <Rows rows={[
                  ["Debt", formatYen(state.debt)],
                  ["Loan charge this round", pct(room.brief.rate)],
                  ["Available credit", formatYen(limits.borrow || 0)],
                ]} />
                <label className="hg-field" data-guide="bank">Action
                  <select value={kind} onChange={(event) => setKind(event.target.value)}>
                    {Object.entries(financeNames).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
                <label className="hg-field">Percentage of available limit
                  <input type="range" min="0" max="100" value={financePercent}
                    onChange={(event) => setFinancePercent(Number(event.target.value))} />
                </label>
                <QuantityShortcuts
                  label="percentage of the finance limit"
                  value={financePercent} max={100} onChange={setFinancePercent}
                  disabled={!limits[kind] || Boolean(pending) || busy}
                />
                <p>{financePercent}% · <strong>{formatYen(financeAmount)}</strong>
                  {kind === "sellProperty" && ` · Receive ${formatYen(Math.floor(financeAmount * room.rules.propertyBid))}`}
                </p>
                <button type="button" className="hg-primary" disabled={!open || !accountReady || financeAmount < 1}
                  onClick={() => place("finance", { kind, amount: financeAmount })}>Confirm {financeNames[kind].toLowerCase()}</button>
                <small className="ed-help">Loans arrive immediately. Interest applies to new and carried-in debt.</small>
              </section>
            </div>
          </section>
        ) : (
          <section className="ed-panel">
            {inRound && plan ? <>
              <h2><Glyph name="factory" /> {state.factories} factories
                {player.opening?.directorAdded > 0 && ` (+${player.opening.directorAdded})`}
              </h2>
              <p className="hg-muted">
                Board-appointed operations director: <strong>{state.director}</strong>.
                {player.opening?.directorAdded > 0 && " Management funded the extra factory; it is ready this round."}
              </p>
              <div className="ed-stock-layout">
                <div>
                  <div data-guide="forecast">
                    <DemandGraph
                      scaleFloor={state.inventory + state.factories * plan.terms.factoryCapacity}
                      rows={[
                        { label: "Japan · forecast", value: forecast.domestic, colour: "#7899af" },
                        { label: "Japan · new goods and stock", value: draft.japanNew + stockJapan, colour: "#4a8050" },
                        { label: "Overseas · forecast", value: forecast.export, colour: "#7899af" },
                        { label: "Overseas · new goods and stock", value: draft.overseasNew + stockOverseas, colour: "#4a8050" },
                        { label: "Stock already on hand", value: state.inventory, colour: "#a88746" },
                        { label: "Factory limit · new goods", value: plan.capacity, colour: "#777a73" },
                      ]}
                    />
                  </div>
                  <small className="ed-help">Orders can exceed capacity. Stock on hand does not use factory capacity.</small>
                </div>
                <form className="ed-options" onSubmit={async (event) => {
                  event.preventDefault();
                  if (open && !busy && plan.valid) {
                    await game.act("submit", { code: room.code, round: room.round, decision: plan.decision }, "Production plan saved.");
                  }
                }}>
                  <label className="hg-field">Factory decision
                    <select value={draft.factories} onChange={(event) => change("factories", event.target.value)}>
                      <option value={0}>Keep current factories</option>
                      <option value={-1} disabled={state.factories <= 1}>
                        Close one · net cost {formatYen(plan.terms.closeFee - plan.terms.factoryResale)}
                      </option>
                      {[1, 2, 3].filter((count) => state.factories + count <= plan.terms.maxFactories)
                        .map((count) => <option key={count} value={count}>
                          Open {count} · {formatYen(count * plan.terms.factoryPrice)}
                        </option>)}
                    </select>
                  </label>
                  <small className="ed-help">
                    Factory changes use investment cash. A saved plan reserves the money.
                    New factories produce next round; closing does not remove this round’s bills.
                  </small>
                  {plan.factoryReserve > 0 && <small className="ed-help">
                    Investment cash needed for this factory decision: <Cash value={plan.factoryReserve} />.
                  </small>}

                  <div data-guide="output" style={{ marginTop: 14 }}>
                    <div className="hg-form-grid">
                      <div>
                        <label className="hg-field">
                          <span>New goods for Japan</span>
                          <input type="number" inputMode="numeric" min="0" max="999" step="1"
                            value={draft.japanNew}
                            onChange={(event) => change("japanNew", event.target.value)} />
                        </label>
                        <QuantityShortcuts
                          label="new goods for Japan"
                          value={draft.japanNew}
                          max={Math.max(0, plan.fundedCapacity - draft.overseasNew)}
                          onChange={(value) => change("japanNew", value)}
                          disabled={busy}
                        />
                      </div>
                      <div>
                        <label className="hg-field">
                          <span>New goods for overseas</span>
                          <input type="number" inputMode="numeric" min="0" max="999" step="1"
                            value={draft.overseasNew}
                            onChange={(event) => change("overseasNew", event.target.value)} />
                        </label>
                        <QuantityShortcuts
                          label="new goods for overseas"
                          value={draft.overseasNew}
                          max={Math.max(0, plan.fundedCapacity - draft.japanNew)}
                          onChange={(value) => change("overseasNew", value)}
                          disabled={busy}
                        />
                      </div>
                    </div>
                    <Rows rows={[
                      ["New goods planned · Japan + overseas", newGoods],
                      ["Total working factory capacity", `${plan.physicalCapacity} units`],
                      ["Affordable with operating cash", `${plan.fundedCapacity} new goods`],
                    ]} />
                    {plan.fundedCapacity < plan.capacity && (
                      <details>
                        <summary>Why can’t I use all the capacity?</summary>
                        <p className="hg-muted">
                          The company has <Cash value={state.cash} /> in operating cash.
                          Making one new good costs <Cash value={plan.terms.unitCost} />.
                          Money in the investment desk is separate.
                        </p>
                      </details>
                    )}
                    {state.inventory > 0 && <small className="ed-help">
                      Existing stock: {stockJapan} for Japan · {stockOverseas} for overseas.
                    </small>}
                  </div>
                  {!plan.valid && <p className="hg-notice hg-warning">{plan.problem}</p>}
                  <button className="hg-primary" type="submit" data-guide="save" style={{ marginTop: 12 }}
                    disabled={!open || busy || !plan.valid || !hasNewDraft}>
                    {hasNewDraft ? "Save production plan" : "Production plan saved"}
                  </button>
                </form>
              </div>
            </> : <RoundReport entry={latest} />}
          </section>
        )}

        {room.phase === "results" && latest && <div className="ed-close-strip">
          <span>{latest.simulated ? "Simulation round settled" : "Round settled"}</span>
          {!latest.inactive && <span>{latest.unsold} units unsold · Company value {formatYen(companyValue(latest.after))}</span>}
          <button type="button" onClick={() => setDocument("history")}>See result</button>
        </div>}

        {room.phase === "finished" && <>
          <FinalCard title="Official company" report={player.ending?.official} />
          <FinalCard title="Your separate simulation" report={player.ending?.simulation} />
          <OfficialRanking rows={room.finalRanking} />
          <InvestmentDebrief player={player} />
          <ReflectionPanel room={room} player={player} game={game} />
        </>}
      </>}

      {document === "guide" && (
        <SpotlightTour rootRef={deskRoot} step={guide} index={guideStep}
          onMove={moveGuide} onClose={closeDocument}
          marketRunning={inRound && !clock.paused && ["live", "grace"].includes(clock.stage)} />
      )}

      <DeskModal
        key={document || "closed"}
        open={Boolean(document) && document !== "guide"}
        onClose={closeDocument}
        delivery={document === "news"}
        title={
          document === "news" ? "This round’s newspaper" :
          document === "balance" ? "Balance sheet" :
          document === "settlement" ? `Round ${room.round + 1} · Settlement report` : "Round reports"
        }
      >
        {document === "settlement" && <>
          <RoundReport entry={latest} />
          <div className="hg-actions">
            <button type="button" className="hg-primary" onClick={closeDocument}>
              {room.phase === "finished" ? "Continue to the final review" : "Back to the desk"}
            </button>
          </div>
        </>}
        {document === "news" && <>
          <Newspaper brief={room.brief} breaking={market?.breaking} />
          {inRound && player.opening?.directorAdded > 0 && (
            <aside className="hg-notice">
              <strong>⚙ +{player.opening.directorAdded} factory</strong>
              <div>The board-appointed operations director funded the build. The company pays the running bills.</div>
            </aside>
          )}
          {inRound && <OperationsNote entry={latest} />}
          <div className="hg-actions">
            <button type="button" className="hg-primary" onClick={closeDocument}>Continue</button>
          </div>
        </>}
        {document === "balance" && <>
          <h3><Glyph name="cash" /> Investment desk</h3>
          <Rows rows={[
            ["Cash available to invest", formatYen(state.advisorCash)],
            ["Shares / property held", `${formatYen(listedValue(state))} / ${formatYen(state.property)}`],
          ]} />
          <h3><Glyph name="factory" /> {player.official ? "Simulated company" : "Company"} at a glance</h3>
          <Rows rows={[
            ["Operating cash", formatYen(state.cash)],
            ["Factories / goods in stock", `${state.factories} / ${state.inventory}`],
            ["Company debt", formatYen(state.debt)],
            ["Company value after debt", formatYen(companyValue(state))],
          ]} />
          <small>Company value includes the investment desk. Operating cash is not available for normal trades.</small>
        </>}
        {document === "history" && player.history.slice().reverse().map((entry, index) => (
          <details key={entry.round} open={index === 0}>
            <summary>Round {entry.round + 1} · {entry.date}{entry.simulated ? " · Simulation" : ""}</summary>
            <RoundReport entry={entry} />
          </details>
        ))}
      </DeskModal>
    </div>
  );
}