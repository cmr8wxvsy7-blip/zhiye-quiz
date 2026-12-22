import { logAnswer } from "./learning";
import type { AppData, AttemptRecord, Exam, Question, QuestionStat, QuestionBank } from "../types";
import { gradeQuestion, shuffle } from "./questions";
import { createId } from "./id";

export function errorsFor(questions: Question[], stats: Record<string, QuestionStat>) {
  return questions.filter(q => stats[q.id] && stats[q.id].lastResult !== "correct")
    .sort((a,b) => stats[b.id].wrong - stats[a.id].wrong ||
      stats[b.id].updatedAt.localeCompare(stats[a.id].updatedAt));
}

export function newExam(questions: Question[], scope: Exam["scope"], count: number, minutes: number): Exam {
  if (!Number.isInteger(count) || count < 1 || count > questions.length ||
      !Number.isInteger(minutes) || minutes < 1 || minutes > 300) throw new RangeError("题量或时间无效");
  const started = Date.now();
  return { id: createId("exam"), scope, started, deadline: started + minutes * 60000,
    order: shuffle(questions.map(q => q.id)).slice(0,count), answers: {}, scores: {} };
}

export function remaining(exam: Exam, now: number) {
  return exam.submittedAt !== undefined ? 0 : Math.max(0, Math.ceil((exam.deadline - now) / 1000));
}

export function hasAnswer(exam: Exam, id: string) {
  return Boolean(exam.answers[id]?.some(value => value.trim()));
}

export function examResult(exam: Exam, bank: QuestionBank): AttemptRecord | null {
  if (exam.submittedAt === undefined) return null;
  const map = new Map((exam.snapshot ?? bank.questions).map(q => [q.id, q]));
  const answers: AttemptRecord["answers"] = {};
  let correct = 0, partial = 0;
  for (const id of exam.order) {
    const q = map.get(id);
    if (!q || (q.type === "text" && hasAnswer(exam,id) && exam.scores[id] === undefined)) return null;
    const answer = exam.answers[id] ?? [];
    const score = hasAnswer(exam,id) ? gradeQuestion(q, answer, exam.scores[id]).score : 0;
    if (score === 1) correct++;
    else if (score > 0) partial++;
    answers[id] = { answer, score, usedHint: false };
  }
  return { id: exam.id, mode: "exam", scope: exam.scope, bankId: bank.id, bankTitle: bank.title,
    startedAt: new Date(exam.started).toISOString(), finishedAt: new Date(exam.submittedAt).toISOString(),
    total: exam.order.length, correct, partial, wrong: exam.order.length - correct - partial, hinted: 0, answers };
}

export function saveExam(data: AppData, bank: QuestionBank, exam: Exam): AppData {
  const progress = data.progress[bank.id];
  const questionStats = { ...progress?.questionStats };
  const daily = { ...progress?.daily };
  const result = examResult(exam, bank);
  const updatedAt = new Date().toISOString();
  if (result && !data.attempts.some(item => item.id === exam.id)) {
    for (const [id, {score}] of Object.entries(result.answers)) {
      logAnswer(questionStats, daily, id, score, false, new Date(updatedAt));
    }
    data = { ...data, attempts: [result, ...data.attempts].slice(0, 60) };
  }
  return { ...data, progress: { ...data.progress, [bank.id]: { ...progress, exam, questionStats, daily, updatedAt } } };
}
