import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { createSeedData } from "../data/seed";
import type { AppData } from "../types";
import { parseBackup, validateBackup } from "./backup";
import { createId } from "./id";

type Stored = AppData & { generation?: string };
interface QuizDatabase extends DBSchema {
  state: { key: string; value: Stored };
}

const STATE = "app-data";
const PREVIOUS = "before-restore";
const FALLBACK = "zhiye-quiz-data";
const JOURNAL = "zhiye-quiz-pending-v1";
let db: IDBPDatabase<QuizDatabase> | undefined;
let generation = "legacy";
let last: AppData | undefined;
let pending = "";

function clearPending(token: string) {
  try {
    if (token && pending === token && JSON.parse(localStorage.getItem(JOURNAL) ?? "null")?.token === token) {
      localStorage.removeItem(JOURNAL);
      pending = "";
    }
  } catch { /* The IndexedDB transaction has already committed. */ }
}

// Keep question banks and historical attempts out of the synchronous write path.
function journal(data: AppData) {
  const token = createId("write");
  pending = token;
  try {
    localStorage.setItem(JOURNAL, JSON.stringify({
      token, generation, activeBankId: data.activeBankId, session: data.session,
      progress: data.progress, latest: data.attempts[0],
    }));
  } catch { /* Private mode or quota limits: the direct database write still runs. */ }
  return token;
}

export async function saveAppData(data: AppData) {
  if (!db) {
    localStorage.setItem(FALLBACK, JSON.stringify(data));
    last = data;
    return;
  }
  // Start the transaction during the input event, without awaiting a new connection.
  if (last?.banks !== data.banks) generation = createId("banks");
  const token = last?.banks === data.banks ? journal(data) : "";
  last = data;
  await db.put("state", { ...data, generation }, STATE);
  clearPending(token);
}

export async function loadAppData(): Promise<AppData> {
  try {
    db = await openDB<QuizDatabase>("zhiye-quiz", 1, {
      upgrade(database) { database.createObjectStore("state"); },
    });
  } catch {
    const backup = localStorage.getItem(FALLBACK);
    if (!backup) throw new Error("无法打开本机数据库，请检查浏览器存储权限。");
    return parseBackup(backup);
  }
  const stored = await db.get("state", STATE);
  if (stored === undefined) {
    const backup = localStorage.getItem(FALLBACK);
    const initial = backup ? parseBackup(backup) : createSeedData();
    await saveAppData(initial);
    return initial;
  }
  const data = validateBackup(stored);
  last = data;
  generation = stored.generation ?? "legacy";
  let draft;
  try { draft = JSON.parse(localStorage.getItem(JOURNAL) ?? "null"); }
  catch { return data; }
  if (!draft || draft.generation !== generation || !draft.token) return data;
  const latest = draft.latest;
  let resumed: AppData;
  try {
    resumed = validateBackup({
      ...data, activeBankId: draft.activeBankId, progress: draft.progress, session: draft.session,
      attempts: latest && latest.id !== data.attempts[0]?.id
        ? [latest, ...data.attempts].slice(0, 60) : data.attempts,
    });
  } catch { return data; }
  await saveAppData(resumed);
  return resumed;
}

export async function readPrevious() {
  if (!db) return undefined;
  const value = await db.get("state", PREVIOUS);
  return value === undefined ? undefined : validateBackup(value);
}

export async function replaceData(value: AppData, current: AppData | null) {
  const restored = validateBackup(value);
  if (!db) throw new Error("本机数据库不可用，未覆盖数据。");
  const nextGeneration = createId("restore");
  const tx = db.transaction("state", "readwrite");
  // Both writes must commit together. Never replace a good undo copy with corrupt data.
  const writes = [tx.store.put({ ...restored, generation: nextGeneration }, STATE)];
  if (current) writes.push(tx.store.put(current, PREVIOUS));
  await Promise.all([...writes, tx.done]);
  generation = nextGeneration;
  last = restored;
  clearPending(pending);
  return restored;
}
