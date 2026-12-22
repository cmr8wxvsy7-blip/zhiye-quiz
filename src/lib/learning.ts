import type { BankProgress, Question, QuestionStat } from "../types";

const intervals = [1, 3, 7, 14, 30];

export function dayKey(date: Date, offset = 0) {
  const d = new Date(date);
  d.setDate(d.getDate() + offset);
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
}

export function nextReview(stat: QuestionStat) {
  return stat.due ?? dayKey(new Date(stat.updatedAt), stat.lastResult === "correct" ? 1 : 0);
}

export function reviewQueue(questions: Question[], progress?: BankProgress, today = dayKey(new Date())) {
  const stats = progress?.questionStats ?? {};
  return questions.filter(q => stats[q.id] && nextReview(stats[q.id]) <= today)
    .sort((a,b) => nextReview(stats[a.id]).localeCompare(nextReview(stats[b.id])) ||
      stats[b.id].wrong - stats[a.id].wrong);
}

// Mutate only a fresh copy of the aggregates supplied by the caller.
export function logAnswer(stats: BankProgress["questionStats"], daily: NonNullable<BankProgress["daily"]>,
  id: string, score: number, hint: boolean, date: Date) {
  const old = stats[id];
  const day = dayKey(date);
  const pass = score === 1 && !hint;
  const prior = old?.level ?? 0;
  const level = !pass ? 0 : old && nextReview(old) > day
    ? Math.max(1, prior) : Math.min(intervals.length, prior + 1);
  const due = pass && old && nextReview(old) > day
    ? nextReview(old) : dayKey(date, level ? intervals[level-1] : 1);
  stats[id] = {
    correct: (old?.correct ?? 0) + Number(score === 1),
    partial: (old?.partial ?? 0) + Number(score === 0.5),
    wrong: (old?.wrong ?? 0) + Number(score === 0),
    hinted: (old?.hinted ?? 0) + Number(hint),
    lastResult: score === 1 ? "correct" : score === 0 ? "wrong" : "partial",
    updatedAt: date.toISOString(), level, due,
  };
  const before = daily[day];
  daily[day] = { total: (before?.total ?? 0) + 1, correct: (before?.correct ?? 0) + Number(score === 1) };
}

export function topics(bank: Question[], progress?: BankProgress) {
  const groups = new Map<string, { seen: number; weak: number }>();
  for (const q of bank) {
    const stat = progress?.questionStats[q.id];
    if (!stat) continue;
    for (const tag of new Set(q.tags.length ? q.tags : [q.section || "未分类"])) {
      const g = groups.get(tag) ?? { seen: 0, weak: 0 };
      g.seen++;
      if (stat.lastResult !== "correct") g.weak++;
      groups.set(tag, g);
    }
  }
  return [...groups].filter(([,g]) => g.weak).sort((a,b) => b[1].weak - a[1].weak);
}
