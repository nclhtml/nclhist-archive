import {
  closeCompany,
  companyReport,
  companyValue,
  industryFor,
  initialCompany,
  openCompany,
} from "./resilience-model.mjs";
import { markListed } from "./dealing-model.mjs";

export const GAMEPLAY_VERSION = 8;
export const WARNING_LIMIT = 3;

// Cumulative investment-profit goals: add these amounts at each review.
// Rounds 2–4 add ¥4M, ¥16M and ¥22M, for cumulative goals of ¥4M, ¥20M and ¥42M.
const TARGET_RATES = [0, 0.02, 0.08, 0.11, 0, 0, 0, 0];
const CRISIS_ALLOWANCE = 0.06;

export const adjustedWorth = (state) => companyValue(state) - (state.boardCapital || 0);
export const scoreAgainst = (state, reference) => adjustedWorth(state) - adjustedWorth(reference);

export function initialInvestor(industry, director) {
  return {
    state: initialCompany(industry, director),
    reference: initialCompany(industry, director),
    referenceOpening: null,
    official: null,
    board: {
      warnings: 0,
      reviews: 0,
      target: 0,
      score: 0,
      dismissedRound: null,
      officialScore: 0,
      officialClosed: false,
      lastReview: null,
    },
  };
}

export function targetForRound(state, round) {
  return Math.round(state.initialNetWorth * (TARGET_RATES[round] || 0));
}

export function crisisAllowance(state) {
  return Math.round(state.initialNetWorth * CRISIS_ALLOWANCE);
}

export function openInvestorRound(player, packet) {
  const opening = openCompany(player.state, packet);
  const referenceOpening = openCompany(player.reference, packet);
  const officialOpening = player.official ? openCompany(player.official.state, packet) : null;

  return {
    opening,
    state: opening.after,
    referenceOpening,
    reference: referenceOpening.after,
    official: officialOpening ? {
      ...player.official, state: officialOpening.after, opening: officialOpening,
    } : null,
  };
}

function finish(state, decision, packet, opening) {
  const finalPrices = packet.dealing.path[packet.dealing.path.length - 1];
  return closeCompany(
    state.suspended ? state : markListed(state, finalPrices), decision, packet, opening
  );
}

export function settleInvestorRound(player, packet) {
  const simulated = Boolean(player.official);
  const submitted = player.ready && !player.state.suspended;
  const student = {
    ...finish(player.state, submitted ? player.decision : null, packet, player.opening),
    simulated,
    defaulted: !player.state.suspended && !submitted,
  };
  const actual = simulated
    ? finish(player.official.state, null, packet, player.official.opening)
    : student;
  const reference = finish(player.reference, null, packet, player.referenceOpening);
  const previous = player.board;
  const board = { ...previous };

  if (!previous.officialClosed) {
    board.officialScore = scoreAgainst(actual.after, reference.after);
    board.officialClosed = actual.after.suspended;
  }

  if (!simulated && !actual.inactive) {
    const practice = packet.index === 0;
    const shock = Boolean(packet.dealing.halt);
    const roundTarget = targetForRound(actual.after, packet.index);
    board.target += shock ? 0 : roundTarget;
    const required = board.target - (shock && !practice ? crisisAllowance(actual.after) : 0);
    const roundResult = student.marketAndFinance;
    board.score = previous.score + roundResult;
    const missed = !practice && board.score < required;

    board.reviews += practice ? 0 : 1;
    board.warnings += missed ? 1 : 0;
    if (board.warnings >= WARNING_LIMIT) board.dismissedRound = packet.index;

    board.lastReview = {
      round: packet.index, required, roundTarget, roundResult,
      status: practice ? "practice" : missed ? "missed" : "met",
    };
  }

  const recordedStudent = !simulated && !student.inactive ? {
    ...student,
    boardReview: {
      ...board.lastReview,
      score: board.score,
      gap: Math.max(0, board.lastReview.required - board.score),
      companyWorth: adjustedWorth(actual.after),
      referenceWorth: adjustedWorth(reference.after),
    },
  } : student;

  const history = [...player.history, recordedStudent];
  const official = simulated ? {
    state: actual.after,
    opening: null,
    history: [...player.official.history, actual],
  } : board.dismissedRound !== null ? {
    // The two branches start at the identical completed position.
    state: actual.after, opening: null, history: [],
  } : null;

  return {
    state: student.after,
    reference: reference.after,
    referenceOpening: null,
    official,
    board,
    history,
  };
}

export function finishInvestor(player) {
  const officialHistory = [
    ...player.history.filter((entry) => !entry.simulated),
    ...(player.official?.history || []),
  ];

  return {
    official: companyReport(player.official?.state || player.state, officialHistory),
    simulation: player.official ? companyReport(player.state, player.history) : null,
  };
}

export function investmentRanking(players) {
  const rows = players.map((player) => ({
    id: player.rankingKey,
    company: player.company,
    industry: industryFor(player.state.industry).name,
    gain: player.board.officialScore,
    netWorth: player.ending.official.netWorth,
    outcome: player.ending.official.outcome,
    dismissedRound: player.board.dismissedRound,
  })).sort((a, b) => b.gain - a.gain || a.company.localeCompare(b.company));

  return rows.map((row, index) => ({
    ...row,
    rank: rows.findIndex((other) => other.gain === row.gain) + 1,
  }));
}