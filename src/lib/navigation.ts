import type { PracticeSnapshot, Question } from "../types";

export function getNavigation(session: PracticeSnapshot, questions: ReadonlyMap<string, Question>) {
  const states = session.order.map(id => {
    if (!session.submitted[id]) {
      return session.answers[id]?.length || session.textAnswers[id]?.trim() ? "未提交" : "未答";
    }
    return questions.get(id)?.type === "text" && session.manualScores[id] === undefined
      ? "待自评" : "已完成";
  });
  const done = states.filter(state => state === "已完成").length;
  const after = states.findIndex((state, i) => i > session.index && state !== "已完成");
  const next = after < 0 ? states.findIndex(state => state !== "已完成") : after;
  return { states, done, next };
}

export function swipeStep(dx: number, dy: number) {
  if (Math.abs(dx) < 58 || Math.abs(dx) < Math.abs(dy) * 1.6) return 0;
  return dx < 0 ? 1 : -1;
}
