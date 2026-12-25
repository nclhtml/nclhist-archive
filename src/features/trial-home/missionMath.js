export function starsFor(correct, total) {
  const ratio = total ? correct / total : 0;
  if (ratio >= 0.9) return 3;
  if (ratio >= 0.75) return 2;
  if (ratio >= 0.5) return 1;
  return 0;
}

// Consecutive correct answers ending at the latest checked question.
export function currentStreak(questions, feedback) {
  let streak = 0;
  for (let i = questions.length - 1; i >= 0; i -= 1) {
    const id = questions[i].id;
    if (!Object.hasOwn(feedback, id)) continue;
    if (!feedback[id]) break;
    streak += 1;
  }
  return streak;
}
