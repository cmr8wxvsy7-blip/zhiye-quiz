import { Recovery } from "./components/Recovery";
import { logAnswer } from "./lib/learning";
import { StudyPage } from "./pages/StudyPage";
import { errorsFor, saveExam, examResult } from "./lib/study";
import { flushSync } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell, type AppView } from "./components/AppShell";
import { createId } from "./lib/id";
import {
  gradeQuestion,
  matchesPracticeScope,
  PRACTICE_SCOPE_LABEL,
  shuffle,
} from "./lib/questions";
import { loadAppData, saveAppData, replaceData } from "./lib/storage";
import { downloadJsonBackup, exportBankToExcel } from "./lib/template";
import type {
  StudyTool,
  AppData,
  AttemptRecord,
  PracticeMode,
  PracticeScope,
  PracticeSnapshot,
  Question,
  QuestionBank,
} from "./types";
import { HomePage } from "./pages/HomePage";
import { ImportPage } from "./pages/ImportPage";
import { LibraryPage } from "./pages/LibraryPage";
import { PracticePage } from "./pages/PracticePage";
import { SummaryPage } from "./pages/SummaryPage";

export default function App() {
  const [data, setData] = useState<AppData | null>(null);
  const latest = useRef<AppData | null>(null);
  const restoring = useRef(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [study, setStudy] = useState<{tool: StudyTool; scope: PracticeScope}>({tool:"read",scope:"all"});
  const [origin, setOrigin] = useState<"home" | "library">("home");
  const [view, setView] = useState<AppView>("home");
  const [lastAttempt, setLastAttempt] = useState<AttemptRecord | null>(null);
  const [notice, setNotice] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">(
    () =>
      (document.documentElement.dataset.theme as "light" | "dark" | undefined) ??
      "dark",
  );

  useEffect(() => {
    let alive = true;
    void loadAppData().then(value => {
      if (alive) {
        latest.current = value;
        setData(value);
      }
    }).catch(() => { if (alive) setLoadFailed(true); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    const scroller = document.querySelector<HTMLElement>(".app-main");
    if (scroller) scroller.scrollTop = 0;
  }, [view]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    document
      .getElementById("theme-color")
      ?.setAttribute("content", theme === "dark" ? "#080b11" : "#f2f1ec");
  }, [theme]);

  useEffect(() => {
    if (localStorage.getItem("zhiye-theme")) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const syncTheme = () => setTheme(media.matches ? "dark" : "light");
    syncTheme();
    media.addEventListener("change", syncTheme);
    return () => media.removeEventListener("change", syncTheme);
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    localStorage.setItem("zhiye-theme", next);
    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTheme(next);
      return;
    }
    const rect = document.querySelector(".toolbar-icon")?.getBoundingClientRect();
    const x = rect ? rect.x + rect.width / 2 : innerWidth / 2;
    const y = rect ? rect.y + rect.height / 2 : 40;
    const transition = document.startViewTransition(() => flushSync(() => setTheme(next)));
    transition.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(150vmax at ${x}px ${y}px)`] },
        { duration: 540, easing: "cubic-bezier(.4,0,.15,1)", pseudoElement: "::view-transition-new(root)" },
      );
    }).catch(() => { /* A second theme change superseded this transition. */ });
  }

  const activeBank = useMemo(
    () =>
      data?.banks.find((bank) => bank.id === data.activeBankId) ??
      data?.banks[0] ??
      null,
    [data],
  );

  function updateData(updater: (current: AppData) => AppData) {
    if (!latest.current || restoring.current) return;
    const next = updater(latest.current);
    latest.current = next;
    setData(next);
    void saveAppData(next).catch(() => setNotice("保存失败，请检查存储空间并立即导出备份。"));
  }

  // A running paper keeps its original deadline even when another page is open.
  useEffect(() => {
    if (!data) return;
    const deadlines = data.banks.flatMap(bank => {
      const exam = data.progress[bank.id]?.exam;
      return exam && exam.submittedAt === undefined ? [exam.deadline] : [];
    });
    if (!deadlines.length) return;
    const check = () => {
      const now = Date.now();
      if (!deadlines.some(time => time <= now)) return;
      updateData(current => current.banks.reduce((state, bank) => {
        const exam = state.progress[bank.id]?.exam;
        return exam && exam.submittedAt === undefined && exam.deadline <= now
          ? saveExam(state, bank, { ...exam, submittedAt: exam.deadline }) : state;
      }, current));
    };
    const timer = window.setTimeout(check, Math.max(0, Math.min(...deadlines) - Date.now()));
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [data]);

  function startPractice(
    bankId: string,
    mode: PracticeMode,
    scope: PracticeScope = "all",
  ) {
    if (!data) return;
    const bank = data.banks.find((item) => item.id === bankId);
    if (!bank) return;

    let available: Question[] = bank.questions.filter((question) =>
      matchesPracticeScope(question, scope),
    );
    if (mode === "mistakes") {
      const stats = data.progress[bank.id]?.questionStats ?? {};
      available = errorsFor(available, stats);
    }

    if (available.length === 0) {
      setNotice(
        mode === "mistakes"
          ? `目前没有${PRACTICE_SCOPE_LABEL[scope]}的待巩固题目。`
          : `这套题库没有${PRACTICE_SCOPE_LABEL[scope]}。`,
      );
      return;
    }

    const order = available.map((question) => question.id);
    const session: PracticeSnapshot = {
      bankId: bank.id,
      mode,
      scope,
      order: mode === "sequence" ? order : shuffle(order),
      index: 0,
      answers: {},
      textAnswers: {},
      manualScores: {},
      submitted: {},
      hintStage: {},
      startedAt: new Date().toISOString(),
    };
    updateData((current) => ({
      ...current,
      activeBankId: bank.id,
      session,
    }));
    setOrigin(view === "library" ? "library" : "home");
    setView("practice");
  }

  function resumePractice() {
    if (!data?.session) return;
    const bankExists = data.banks.some(
      (bank) => bank.id === data.session?.bankId,
    );
    if (!bankExists) {
      updateData((current) => ({ ...current, session: null }));
      setNotice("原练习题库已不存在，请重新开始。");
      return;
    }
    setOrigin(view === "library" ? "library" : "home");
    setView("practice");
  }

  function startFilteredPractice(questionIds: string[], random = false) {
    if (!data || !activeBank) return;
    const allowed = new Set(activeBank.questions.map((question) => question.id));
    const order = questionIds.filter((id) => allowed.has(id));
    if (order.length === 0) {
      setNotice("当前筛选结果没有可练习的题目。");
      return;
    }
    const session: PracticeSnapshot = {
      bankId: activeBank.id,
      mode: random ? "random" : "sequence",
      scope: "custom",
      order: random ? shuffle(order).slice(0, 10) : order,
      index: 0,
      answers: {},
      textAnswers: {},
      manualScores: {},
      submitted: {},
      hintStage: {},
      startedAt: new Date().toISOString(),
    };
    updateData((current) => ({
      ...current,
      activeBankId: activeBank.id,
      session,
    }));
    setOrigin(view === "library" ? "library" : "home");
    setView("practice");
  }

  function toggleFavorite(questionId: string, bankId = activeBank?.id) {
    if (!bankId) return;
    updateData((current) => {
      const bankProgress = current.progress[bankId] ?? {
        questionStats: {},
        favoriteQuestionIds: [],
        updatedAt: new Date().toISOString(),
      };
      const favorites = new Set(bankProgress.favoriteQuestionIds ?? []);
      if (favorites.has(questionId)) favorites.delete(questionId);
      else favorites.add(questionId);
      return {
        ...current,
        progress: {
          ...current.progress,
          [bankId]: {
            ...bankProgress,
            favoriteQuestionIds: [...favorites],
            updatedAt: new Date().toISOString(),
          },
        },
      };
    });
  }

  function recordQuestionResult(
    questionId: string,
    score: number,
    usedHint: boolean,
  ) {
    if (!data?.session) return;
    const bankId = data.session.bankId;
    updateData((current) => {
      const bankProgress = current.progress[bankId] ?? {
        questionStats: {},
        updatedAt: new Date().toISOString(),
      };
      const questionStats = { ...bankProgress.questionStats };
      const daily = { ...bankProgress.daily };
      const now = new Date();
      logAnswer(questionStats, daily, questionId, score, usedHint, now);
      return {
        ...current,
        progress: {
          ...current.progress,
          [bankId]: {
            ...bankProgress, questionStats, daily,
            lastQuestionId: questionId, updatedAt: now.toISOString(),
          },
        },
      };
    });
  }

  function finishPractice(session: PracticeSnapshot) {
    if (!data) return;
    const bank = data.banks.find((item) => item.id === session.bankId);
    if (!bank) return;
    const map = new Map(bank.questions.map((question) => [question.id, question]));
    const answers: AttemptRecord["answers"] = {};
    let correct = 0;
    let partial = 0;
    let wrong = 0;
    let hinted = 0;

    session.order.forEach((questionId) => {
      const question = map.get(questionId);
      if (!question) return;
      const selected = session.answers[questionId] ?? [];
      const score = gradeQuestion(
        question,
        selected,
        session.manualScores[questionId],
      ).score;
      const usedHint = (session.hintStage[questionId] ?? 0) > 0;
      if (score >= 1) correct += 1;
      else if (score > 0) partial += 1;
      else wrong += 1;
      if (usedHint) hinted += 1;
      answers[questionId] = { answer: selected, score, usedHint };
    });

    const attempt: AttemptRecord = {
      id: createId("attempt"),
      bankId: bank.id,
      bankTitle: bank.title,
      mode: session.mode,
      scope: session.scope,
      startedAt: session.startedAt,
      finishedAt: new Date().toISOString(),
      total: session.order.length,
      correct,
      partial,
      wrong,
      hinted,
      answers,
    };

    updateData((current) => ({
      ...current,
      session: null,
      attempts: [attempt, ...current.attempts].slice(0, 60),
      activeBankId: bank.id,
    }));
    setLastAttempt(attempt);
    setView("summary");
  }

  function importQuestions(title: string, questions: Question[]) {
    if (questions.length === 0) return;
    const now = new Date().toISOString();
    const bank: QuestionBank = {
      id: createId("bank"),
      title,
      description: `从文件导入，共 ${questions.length} 道题。`,
      questions,
      createdAt: now,
      updatedAt: now,
    };
    updateData((current) => ({
      ...current,
      activeBankId: bank.id,
      banks: [bank, ...current.banks],
      progress: {
        ...current.progress,
        [bank.id]: {
          questionStats: {},
          favoriteQuestionIds: [],
          updatedAt: now,
        },
      },
    }));
    setNotice(`已导入 ${questions.length} 道题。`);
    setView("home");
  }

  function saveQuestions(changes: Question[]) {
    if (!activeBank) return;
    const bankId = activeBank.id;
    const edits = new Map(changes.map(q => [q.id, q]));
    updateData(current => {
      const progress = current.progress[bankId];
      const exam = progress?.exam;
      const now = new Date().toISOString();
      const banks = current.banks.map(bank => {
        if (bank.id !== bankId) return bank;
        const known = new Set(bank.questions.map(q => q.id));
        return { ...bank, updatedAt: now, questions: [
          ...changes.filter(q => !known.has(q.id)),
          ...bank.questions.map(q => edits.get(q.id) ?? q),
        ] };
      });
      if (!exam || exam.snapshot || !exam.order.some(id => edits.has(id))) return { ...current, banks };
      const ids = new Set(exam.order);
      const snapshot = activeBank.questions.filter(q => ids.has(q.id));
      return { ...current, banks, progress: { ...current.progress,
        [bankId]: { ...progress, exam: { ...exam, snapshot } },
      } };
    });
    setNotice(`已保存 ${changes.length} 道题`);
  }

  function createBank() {
    const title = window.prompt("新题库名称")?.trim();
    if (!title) return;
    const now = new Date().toISOString();
    const bank: QuestionBank = { id: createId("bank"), title, description: "", questions: [], createdAt: now, updatedAt: now };
    updateData(current => ({ ...current, banks: [bank,...current.banks], activeBankId: bank.id,
      progress: { ...current.progress, [bank.id]: { questionStats: {}, updatedAt: now } } }));
  }

  async function restoreBackup(restored: AppData) {
    if (restoring.current) return;
    restoring.current = true;
    try {
      const value = await replaceData(restored, latest.current);
      latest.current = value;
      setData(value);
      setLoadFailed(false);
      setStudy({ tool: "read", scope: "all" });
      setView("home");
      setNotice("备份已恢复。");
    } finally {
      restoring.current = false;
    }
  }

  function deleteBank(bankId: string) {
    if (!data) return;
    const bank = data.banks.find((item) => item.id === bankId);
    if (!bank) return;
    const confirmed = window.confirm(
      `删除“${bank.title}”会移除该题库及其本地进度。练习记录会保留，但无法恢复题目。是否继续？`,
    );
    if (!confirmed) return;
    updateData((current) => {
      const banks = current.banks.filter((item) => item.id !== bankId);
      const progress = { ...current.progress };
      delete progress[bankId];
      return {
        ...current,
        banks,
        progress,
        activeBankId:
          current.activeBankId === bankId ? (banks[0]?.id ?? null) : current.activeBankId,
        session:
          current.session?.bankId === bankId ? null : current.session,
      };
    });
  }

  if (loadFailed) return <Recovery restore={restoreBackup}/>;
  if (!data) {
    return (
      <div className="app-loading">
        <span />
        <p>正在整理题库…</p>
      </div>
    );
  }

  const paper = activeBank && data.progress[activeBank.id]?.exam;
  const lockedIds = new Set([
    ...(data.session?.bankId === activeBank?.id ? data.session?.order ?? [] : []),
    ...(activeBank && paper && !examResult(paper,activeBank) ? paper.order : []),
  ]);
  const sessionBank = data.session
    ? data.banks.find((bank) => bank.id === data.session?.bankId)
    : null;

  return (
    <>
      <AppShell
        view={view}
        onNavigate={setView}
      >
        <AnimatePresence mode="popLayout">
          <motion.div key={view} className="scene" exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
          {view === "study" && activeBank && (
            <StudyPage bank={activeBank} progress={data.progress[activeBank.id]}
              tool={study.tool} scope={study.scope} back={() => setView("home")}
              save={exam => updateData(current => saveExam(current, activeBank, exam))}
              practice={ids => {
                if (data.session && !window.confirm("开始本轮练习将替换未完成的普通练习。是否继续？")) return;
                startFilteredPractice(ids);
              }} />
          )}
          {view === "home" && (
            <HomePage
              activeBank={activeBank}
              initialScope={study.scope}
              data={data}
              key="home"
              onBackup={() => downloadJsonBackup(data)}
              onDeleteBank={deleteBank}
              onExportBank={(bank) => void exportBankToExcel(bank)}
              onOpenImport={() => setView("import")}
              onResume={resumePractice}
              onSelectBank={(bankId) =>
                updateData((current) => ({ ...current, activeBankId: bankId }))
              }
              onTool={(tool, scope) => { setStudy({tool, scope}); setView("study"); }}
              onStart={(mode, scope) => {
                if (activeBank) startPractice(activeBank.id, mode, scope);
              }}
              onToggleTheme={toggleTheme}
              theme={theme}
            />
          )}
          {view === "import" && (
            <ImportPage
              key="import"
              existingQuestions={data.banks.flatMap((bank) => bank.questions)}
              onBack={() => setView("home")}
              onImport={importQuestions}
              onRestore={restoreBackup}
            />
          )}
          {view === "library" && (
            <LibraryPage
              bank={activeBank}
              banks={data.banks}
              key={`library-${activeBank?.id ?? "empty"}`}
              onOpenImport={() => setView("import")}
              onPractice={startFilteredPractice}
              onCreateBank={createBank}
              onSave={saveQuestions}
              lockedIds={lockedIds}
              onSelectBank={(bankId) =>
                updateData((current) => ({ ...current, activeBankId: bankId }))
              }
              onToggleFavorite={toggleFavorite}
              progress={
                activeBank ? data.progress[activeBank.id] : undefined
              }
            />
          )}
          {view === "practice" && data.session && sessionBank && (
            <PracticePage
              bank={sessionBank}
              initialSession={data.session}
              favorites={data.progress[sessionBank.id]?.favoriteQuestionIds ?? []}
              onToggleFavorite={(id) => toggleFavorite(id, sessionBank.id)}
              key={`practice-${data.session.bankId}`}
              origin={origin}
              onExit={() => setView(origin)}
              onFinish={finishPractice}
              onQuestionResult={recordQuestionResult}
              onSessionChange={(session) =>
                updateData((current) => ({ ...current, session }))
              }
            />
          )}
          {view === "summary" && lastAttempt && (
            <SummaryPage
              attempt={lastAttempt}
              key="summary"
              onHome={() => setView("home")}
              onRestart={() =>
                startPractice(
                  lastAttempt.bankId,
                  "sequence",
                  lastAttempt.scope,
                )
              }
              onReviewMistakes={() =>
                startPractice(
                  lastAttempt.bankId,
                  "mistakes",
                  lastAttempt.scope,
                )
              }
            />
          )}
          </motion.div>
        </AnimatePresence>
      </AppShell>

      <AnimatePresence>
        {notice && (
          <motion.div
            className="toast"
            initial={{ opacity: 0, y: 15, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
          >
            {notice}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
