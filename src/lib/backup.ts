import type { AppData, PracticeScope, Question } from "../types";

function requireValid(condition: unknown, part: string): asserts condition {
  if (!condition) throw new Error(`备份中的${part}缺失或无效，未覆盖当前数据。`);
}

const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === "string";
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(text);
const id = (v: unknown): v is string => text(v) && !!v.trim() && !(v in Object.prototype);
const count = (v: unknown) => Number.isSafeInteger(v) && Number(v) >= 0;
const date = (v: unknown) => text(v) && Number.isFinite(Date.parse(v));
const score = (v: unknown) => v === 0 || v === 0.5 || v === 1;
const scope = (v: PracticeScope) => ["all", "choice", "text", "custom"].includes(v);
const modes = ["sequence", "random", "mistakes"];

function checkMap(value: unknown, check: (item: unknown) => boolean, ids?: Set<string>) {
  return record(value) && Object.entries(value).every(([key, item]) =>
    id(key) && (!ids || ids.has(key)) && check(item));
}

function checkQuestions(questions: Question[]) {
  requireValid(Array.isArray(questions), "题目列表");
  const ids = new Set<string>();
  for (const q of questions) {
    requireValid(q && id(q.id) && !ids.has(q.id) && text(q.stem) && q.stem.trim()
      && ["single", "multiple", "text"].includes(q.type)
      && strings(q.tags) && strings(q.options) && strings(q.answer) && q.answer.length
      && q.answer.every(a => a.trim()) && [0, 1, 2].includes(q.difficulty)
      && [q.section, q.hint, q.explanation].every(v => v === undefined || text(v)), "题目内容");
    if (q.type !== "text") {
      requireValid(q.options.length >= 2 && (q.type !== "single" || q.answer.length === 1)
        && q.answer.every(a => /^[A-Z]$/.test(a) && a.charCodeAt(0) - 65 < q.options.length), "选择题答案");
    }
    ids.add(q.id);
  }
  return ids;
}

function checkOrder(order: string[], known?: Set<string>) {
  requireValid(known && strings(order) && order.length && order.every(key => known.has(key))
    && new Set(order).size === order.length, "答题顺序");
  return new Set(order);
}

// Both imported JSON and previously stored data must satisfy the same invariants.
export function validateBackup(raw: unknown): AppData {
  requireValid(record(raw) && raw.version === 1 && Array.isArray(raw.banks)
    && Array.isArray(raw.attempts) && record(raw.progress), "版本或题库结构");
  const data = raw as unknown as AppData;
  const banks = new Map<string, Set<string>>();
  for (const bank of data.banks) {
    requireValid(bank && id(bank.id) && !banks.has(bank.id) && text(bank.title)
      && date(bank.updatedAt) && date(bank.createdAt), "题库信息");
    banks.set(bank.id, checkQuestions(bank.questions));
  }
  requireValid(data.activeBankId === null || banks.has(data.activeBankId), "当前题库");
  for (const [key, p] of Object.entries(data.progress)) {
    const ids = banks.get(key);
    requireValid(ids && p && date(p.updatedAt) && checkMap(p.questionStats, item =>
      record(item) && count(item.correct) && count(item.wrong) && count(item.hinted)
      && (item.partial === undefined || count(item.partial))
      && (item.level === undefined || count(item.level))
      && (item.due === undefined || date(item.due))
      && date(item.updatedAt) && text(item.lastResult)
      && ["correct", "partial", "wrong"].includes(item.lastResult), ids), "学习记录");
    requireValid(p.favoriteQuestionIds === undefined || (strings(p.favoriteQuestionIds)
      && p.favoriteQuestionIds.every(k => ids.has(k))), "收藏记录");
    requireValid(p.daily === undefined || checkMap(p.daily, d =>
      record(d) && count(d.total) && count(d.correct) && Number(d.correct) <= Number(d.total)), "学习统计");
    const e = p.exam;
    if (e !== undefined) {
      requireValid(e && id(e.id) && scope(e.scope) && count(e.started) && count(e.deadline)
        && e.deadline > e.started && e.deadline - e.started <= 300 * 60000
        && e.deadline <= 8640000000000000 && (e.submittedAt === undefined ||
          (count(e.submittedAt) && e.submittedAt >= e.started && e.submittedAt <= e.deadline)), "考试时间");
      const order = checkOrder(e.order, ids);
      if (e.snapshot !== undefined) checkOrder(e.order, checkQuestions(e.snapshot));
      requireValid(checkMap(e.answers, strings, order) && checkMap(e.scores, score, order), "考试作答");
    }
  }
  const session = data.session;
  if (session !== null) {
    requireValid(session && modes.includes(session.mode) && scope(session.scope ?? "all")
      && date(session.startedAt), "练习信息");
    const order = checkOrder(session.order, banks.get(session.bankId));
    requireValid(count(session.index) && session.index < order.size
      && checkMap(session.answers, strings, order) && checkMap(session.textAnswers, text, order)
      && checkMap(session.manualScores, score, order) && checkMap(session.hintStage, count, order)
      && checkMap(session.submitted, v => typeof v === "boolean", order), "练习进度");
  }
  for (const a of data.attempts) {
    // Deleted banks can still have historical results.
    requireValid(a && id(a.id) && id(a.bankId) && text(a.bankTitle) && scope(a.scope ?? "all")
      && (a.mode === "exam" || modes.includes(a.mode)) && date(a.startedAt) && date(a.finishedAt)
      && [a.total,a.correct,a.wrong,a.partial,a.hinted].every(count)
      && a.correct + a.partial + a.wrong === a.total
      && checkMap(a.answers, v => record(v) && strings(v.answer) && score(v.score)
        && typeof v.usedHint === "boolean"), "历史成绩");
  }
  return {
    version: 1, banks: data.banks, progress: data.progress, activeBankId: data.activeBankId,
    session: session && { ...session, scope: session.scope ?? "all" },
    attempts: data.attempts.map(a => ({ ...a, scope: a.scope ?? "all" })),
  };
}

export function parseBackup(json: string) {
  let raw: unknown;
  try { raw = JSON.parse(json); }
  catch { throw new Error("无法解析 JSON，请选择完整的 Cerces 备份文件。"); }
  return validateBackup(raw);
}
