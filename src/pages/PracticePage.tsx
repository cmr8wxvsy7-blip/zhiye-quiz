import { getNavigation, swipeStep } from "../lib/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CircleHelp,
  Lightbulb,
  LayoutGrid,
  Sparkles,
  Star,
  X,
  XCircle,
} from "lucide-react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  getDirectAnswer,
  getDifficultyLabel,
  gradeQuestion,
  PRACTICE_SCOPE_LABEL,
} from "../lib/questions";
import type {
  PracticeMode,
  PracticeSnapshot,
  Question,
  QuestionBank,
} from "../types";
import { TypeBadge } from "../components/TypeBadge";

interface PracticePageProps {
  bank: QuestionBank;
  initialSession: PracticeSnapshot;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onSessionChange: (session: PracticeSnapshot) => void;
  origin: "home" | "library";
  onExit: () => void;
  onFinish: (session: PracticeSnapshot) => void;
  onQuestionResult: (
    questionId: string,
    score: number,
    usedHint: boolean,
  ) => void;
}

const MODE_LABEL: Record<PracticeMode, string> = {
  sequence: "顺序练习",
  random: "随机练习",
  mistakes: "错题巩固",
};

function withUpdatedSession(
  session: PracticeSnapshot,
  patch: Partial<PracticeSnapshot>,
): PracticeSnapshot {
  return { ...session, ...patch };
}

export function PracticePage({
  bank,
  initialSession,
  favorites,
  onToggleFavorite,
  onSessionChange,
  origin,
  onExit,
  onFinish,
  onQuestionResult,
}: PracticePageProps) {
  const [session, setSession] = useState(initialSession);
  const [answerFlash, setAnswerFlash] = useState<"correct" | "wrong" | "partial" | null>(
    null,
  );
  const reduceMotion = useReducedMotion();
  const questionMap = useMemo(
    () => new Map(bank.questions.map((question) => [question.id, question])),
    [bank.questions],
  );
  const favorite = favorites.includes(session.order[session.index]);
  const currentQuestion = questionMap.get(session.order[session.index]);
  const submitted = currentQuestion
    ? Boolean(session.submitted[currentQuestion.id])
    : false;
  const selected = currentQuestion
    ? (session.answers[currentQuestion.id] ?? [])
    : [];
  const manualScore = currentQuestion
    ? session.manualScores[currentQuestion.id]
    : undefined;
  const hintStage = currentQuestion
    ? (session.hintStage[currentQuestion.id] ?? 0)
    : 0;
  const sheet = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [direction, setDirection] = useState(1);
  const { states, done, next } = useMemo(
    () => getNavigation(session, questionMap), [session, questionMap],
  );
  const progress = Math.round(done / session.order.length * 100);
  const returningHome = origin === "home";
  const backLabel = returningHome ? "首页" : "题库";
  const answerState = currentQuestion
    ? gradeQuestion(currentQuestion, selected, manualScore)
    : { correct: false, partial: false, score: 0 };
  const canMoveNext = submitted && (currentQuestion?.type !== "text" || manualScore !== undefined);
  const directAnswer = currentQuestion ? getDirectAnswer(currentQuestion) : "";

  useEffect(() => {
    if (!answerFlash) return;
    const timeout = window.setTimeout(() => setAnswerFlash(null), 510);
    return () => window.clearTimeout(timeout);
  }, [answerFlash]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (sheet.current?.open || event.altKey || event.metaKey || event.ctrlKey ||
          event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        if (!event.repeat) jump(session.index + (event.key === "ArrowLeft" ? -1 : 1));
        return;
      }
      if (!currentQuestion || submitted) return;
      if (event.key >= "1" && event.key <= "4") {
        const index = Number(event.key) - 1;
        if (currentQuestion.options[index] !== undefined) {
          event.preventDefault();
          toggleOption(String.fromCharCode(65 + index));
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  if (!currentQuestion) {
    return (
      <div className="practice-missing">
        <CircleHelp size={28} strokeWidth={1.6} />
        <h1>题目无法读取</h1>
        <p>题库可能已被修改，请返回首页重新开始。</p>
        <button className="primary-button" onClick={onExit}>
          返回首页
        </button>
      </div>
    );
  }
  const question = currentQuestion;

  function commitSession(next: PracticeSnapshot) {
    setSession(next);
    onSessionChange(next);
  }

  function toggleOption(letter: string) {
    if (submitted) return;
    const current = session.answers[question.id] ?? [];
    const nextAnswer =
      question.type === "single"
        ? [letter]
        : current.includes(letter)
          ? current.filter((item) => item !== letter)
          : [...current, letter].sort();
    commitSession({
      ...session,
      answers: { ...session.answers, [question.id]: nextAnswer },
    });
  }

  function updateTextAnswer(value: string) {
    commitSession({
      ...session,
      textAnswers: { ...session.textAnswers, [question.id]: value },
    });
  }

  function revealHint() {
    commitSession({
      ...session,
      hintStage: { ...session.hintStage, [question.id]: 1 },
    });
  }

  function submitChoice() {
    if (submitted || selected.length === 0) return;
    const result = gradeQuestion(question, selected);
    commitSession({
      ...session,
      submitted: { ...session.submitted, [question.id]: true },
    });
    setAnswerFlash(result.correct ? "correct" : result.partial ? "partial" : "wrong");
    onQuestionResult(
      question.id,
      result.score,
      hintStage > 0,
    );
  }

  function markText(score: number) {
    if (manualScore !== undefined) return;
    const result = gradeQuestion(question, selected, score);
    commitSession({
      ...session,
      submitted: { ...session.submitted, [question.id]: true },
      manualScores: {
        ...session.manualScores,
        [question.id]: score,
      },
    });
    setAnswerFlash(result.correct ? "correct" : result.partial ? "partial" : "wrong");
    onQuestionResult(
      question.id,
      result.score,
      hintStage > 0,
    );
  }

  function showTextReference() {
    if (submitted) return;
    commitSession({
      ...session,
      submitted: { ...session.submitted, [question.id]: true },
    });
  }

  function jump(index: number) {
    if (index < 0 || index >= session.order.length || index === session.index) return;
    setDirection(index > session.index ? 1 : -1);
    setAnswerFlash(null);
    document.querySelector(".app-main")?.scrollTo(0, 0);
    commitSession(withUpdatedSession(session, { index }));
  }

  function goNext() {
    if (!canMoveNext) return;
    if (next === -1) onFinish(session);
    else jump(next);
  }

  const enterMotion = reduceMotion
    ? {}
    : {
        initial: { opacity: 0, x: 38 * direction, scale: 0.98 },
        animate: { opacity: 1, x: 0, scale: 1 },
        exit: "leave",
        variants: { leave: (sign: number) => ({ opacity: 0, x: -28 * sign, scale: 0.98, transition: { duration: 0.13 } }) },
        transition: {
          duration: 0.28,
          ease: [0.22, 1, 0.36, 1] as const,
        },
      };

  return (
    <motion.div
      className="practice-page"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <header className="practice-header">
        <button
          aria-label={`返回${backLabel}`}
          className="practice-back"
          onClick={onExit}
        >
          <ArrowLeft size={17} strokeWidth={1.9} />
          <span>{backLabel}</span>
        </button>
        <div className="practice-context">
          <strong>{bank.title}</strong>
          <span>
            {MODE_LABEL[session.mode]} · {PRACTICE_SCOPE_LABEL[session.scope]}
          </span>
        </div>
        <button className="practice-step-pill" aria-haspopup="dialog"
          aria-label={`打开答题卡，第 ${session.index + 1} 题，共 ${session.order.length} 题`}
          onClick={() => {
            sheet.current?.showModal();
            sheet.current?.querySelector('[aria-current="step"]')?.scrollIntoView({ block: "nearest" });
          }}>
          <LayoutGrid size={14} /> {session.index + 1} / {session.order.length}
        </button>
      </header>
      <dialog ref={sheet} className="answer-map" aria-labelledby="map-title"
        onClick={event => { if (event.target === event.currentTarget) sheet.current?.close(); }}>
        <div>
          <header>
            <h2 id="map-title">答题卡</h2>
            <button aria-label="关闭答题卡" onClick={() => sheet.current?.close()}><X size={18} /></button>
          </header>
          <p>已完成 {done} / {states.length} · 左右滑动切题</p>
          <div className="map-grid">
            {states.map((state, i) => (
              <button key={session.order[i]} data-state={state}
                aria-current={session.index === i ? "step" : undefined}
                aria-label={`第 ${i + 1} 题，${state}`}
                onClick={() => { sheet.current?.close(); jump(i); }}>
                {i + 1}
              </button>
            ))}
          </div>
        </div>
      </dialog>

      <div className="practice-progress" aria-label={`练习进度 ${progress}%`}>
        <motion.span
          animate={{ width: `${progress}%` }}
          transition={{ duration: reduceMotion ? 0 : 0.45, ease: "easeOut" }}
        />
      </div>

      <div className="practice-layout"
        onTouchStart={event => {
          const point = event.touches[0];
          touch.current = event.touches.length === 1 && point.clientX > 22 &&
            point.clientX < window.innerWidth - 22 && !(event.target instanceof HTMLTextAreaElement)
            ? { x: point.clientX, y: point.clientY } : null;
        }}
        onTouchCancel={() => { touch.current = null; }}
        onTouchEnd={event => {
          const start = touch.current;
          touch.current = null;
          if (!start || window.getSelection()?.toString()) return;
          const point = event.changedTouches[0];
          jump(session.index + swipeStep(point.clientX - start.x, point.clientY - start.y));
        }}
      >
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.section
            className="question-sheet"
            data-feedback={answerFlash}
            layoutId={reduceMotion || !returningHome ? undefined : "study-surface"}
            key={currentQuestion.id}
            {...enterMotion}
          >
            <div className="question-meta">
              <button
                className="practice-star"
                aria-label={favorite ? "取消收藏本题" : "收藏本题"}
                aria-pressed={favorite}
                onClick={() => onToggleFavorite(currentQuestion.id)}
              >
                <Star size={19} fill={favorite ? "currentColor" : "none"} />
              </button>
              <span className="question-number">第 {session.index + 1} 题</span>
              <div>
                <TypeBadge type={currentQuestion.type} />
                <span className="difficulty-label">
                  {getDifficultyLabel(currentQuestion.difficulty)}
                </span>
              </div>
            </div>
            {currentQuestion.type !== "text" && (
              <p className="selection-cue">
                {currentQuestion.type === "single"
                  ? "请选择 1 项"
                  : "请选择所有正确选项"}
              </p>
            )}

            <h1 className="question-stem">{currentQuestion.stem}</h1>

            {currentQuestion.options.length > 0 ? (
              <div
                className={`option-list option-list--${currentQuestion.type}`}
                role={currentQuestion.type === "multiple" ? "group" : "radiogroup"}
              >
                {currentQuestion.options.map((option, index) => {
                  const letter = String.fromCharCode(65 + index);
                  const isSelected = selected.includes(letter);
                  const isCorrect =
                    submitted && currentQuestion.answer.includes(letter);
                  const isWrong =
                    submitted && isSelected && !currentQuestion.answer.includes(letter);
                  return (
                    <motion.button
                      className={`option-row ${isSelected ? "is-selected" : ""} ${
                        isCorrect ? "is-correct" : ""
                      } ${isWrong ? "is-wrong" : ""}`}
                      disabled={submitted}
                      role={
                        currentQuestion.type === "multiple"
                          ? "checkbox"
                          : "radio"
                      }
                      aria-checked={isSelected}
                      initial={
                        reduceMotion ? false : { opacity: 0, y: 8, scale: 0.995 }
                      }
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      key={letter}
                      onClick={() => toggleOption(letter)}
                      transition={{
                        delay: reduceMotion ? 0 : 0.04 + index * 0.045,
                        duration: 0.26,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      whileTap={
                        reduceMotion || submitted ? undefined : { scale: 0.985 }
                      }
                    >
                      {isSelected && (
                        <motion.span
                          className="option-active-line"
                          layoutId="option-active-line"
                          transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        />
                      )}
                      <span className="option-letter">{letter}</span>
                      <span className="option-text">{option}</span>
                      <span className="option-state">
                        {isCorrect ? (
                          <Check size={17} strokeWidth={2.2} />
                        ) : isWrong ? (
                          <X size={17} strokeWidth={2.2} />
                        ) : isSelected ? (
                          <span className="selected-check">
                            <Check size={14} strokeWidth={2.8} />
                          </span>
                        ) : (
                          <span
                            className={`choice-indicator choice-indicator--${currentQuestion.type}`}
                          />
                        )}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            ) : (
              <div className="text-answer">
                <label htmlFor="long-answer">你的回答</label>
                <textarea
                  id="long-answer"
                  placeholder="先写结论，再补关键步骤…"
                  readOnly={submitted}
                  rows={7}
                  value={session.textAnswers[currentQuestion.id] ?? ""}
                  onChange={(event) => updateTextAnswer(event.target.value)}
                />
              </div>
            )}

            <AnimatePresence>
              {submitted && (
                <motion.div
                  className={`answer-panel ${
                    currentQuestion.type === "text"
                      ? manualScore === undefined
                        ? "is-review"
                        : answerState.correct
                          ? "is-correct"
                          : answerState.partial
                            ? "is-partial"
                            : "is-wrong"
                      : answerState.correct
                        ? "is-correct"
                        : "is-wrong"
                  }`}
                  initial={{ opacity: 0, height: 0, y: 8 }}
                  animate={{ opacity: 1, height: "auto", y: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.24 }}
                >
                  <div className="answer-status">
                    {currentQuestion.type === "text" ? (
                      manualScore === undefined ? (
                        <>
                          <Sparkles size={18} strokeWidth={1.8} />
                          <span>对照参考答案，给自己的回答评分</span>
                        </>
                      ) : answerState.correct ? (
                        <>
                          <CheckCircle2 size={18} strokeWidth={1.9} />
                          <span>已标记为掌握</span>
                        </>
                      ) : answerState.partial ? (
                        <>
                          <CircleHelp size={18} strokeWidth={1.9} />
                          <span>已标记为部分掌握</span>
                        </>
                      ) : (
                        <>
                          <XCircle size={18} strokeWidth={1.9} />
                          <span>已加入待巩固</span>
                        </>
                      )
                    ) : answerState.correct ? (
                      <>
                        <CheckCircle2 size={18} strokeWidth={1.9} />
                        <span>回答正确</span>
                      </>
                    ) : (
                      <>
                        <XCircle size={18} strokeWidth={1.9} />
                        <span>再对照一下答案</span>
                      </>
                    )}
                    {hintStage > 0 && <em>本题使用了提示</em>}
                  </div>

                  {currentQuestion.type === "text" ? (
                    <>
                      <div className="reference-answer">
                        <span>参考答案</span>
                        <p>{currentQuestion.answer[0]}</p>
                      </div>
                      {manualScore === undefined && (
                        <div className="self-grade">
                          <span>自评：</span>
                          <button onClick={() => markText(1)}>掌握</button>
                          <button onClick={() => markText(0.5)}>部分掌握</button>
                          <button onClick={() => markText(0)}>未掌握</button>
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="correct-answer">
                      正确答案
                      <strong>{currentQuestion.answer.join("、")}</strong>
                    </p>
                  )}

                  {currentQuestion.explanation && (
                    <div className="explanation">
                      <span>解析</span>
                      <p>{currentQuestion.explanation}</p>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            <div className="question-actions">
              <div className="question-tags">
                {currentQuestion.tags.slice(0, 3).map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
              {!submitted ? (
                <button
                  className="primary-button"
                  disabled={
                    currentQuestion.type === "text"
                      ? !(session.textAnswers[currentQuestion.id] ?? "").trim()
                      : selected.length === 0
                  }
                  onClick={
                    currentQuestion.type === "text"
                      ? showTextReference
                      : submitChoice
                  }
                >
                  {currentQuestion.type === "text"
                    ? "对照参考答案"
                    : "提交答案"}
                  <ArrowRight size={17} strokeWidth={2} />
                </button>
              ) : (
                <button
                  className="primary-button"
                  disabled={!canMoveNext}
                  onClick={goNext}
                >
                  {!canMoveNext ? "请先自评" : next === -1 ? "完成练习" : next === session.index + 1 ? "下一题" : `补答第 ${next + 1} 题`}
                  <ArrowRight size={17} strokeWidth={2} />
                </button>
              )}
            </div>
          </motion.section>
        </AnimatePresence>

        <aside className="answer-help" key={currentQuestion.id}>
          {hintStage === 0 ? (
            !submitted && (
              <button className="reveal-answer" onClick={revealHint}
                title="查看答案会记录一次提示">
                <Lightbulb size={15} strokeWidth={1.7} />
                查看答案
              </button>
            )
          ) : (
            <motion.div
              className="direct-answer"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.22 }}
            >
              <span>{currentQuestion.type === "text" ? "参考答案" : "正确答案"}</span>
              <p>{directAnswer}</p>
              {currentQuestion.hint && (
                <div className="extra-hint">
                  <strong>补充提示</strong>
                  <p>{currentQuestion.hint}</p>
                </div>
              )}
            </motion.div>
          )}

        </aside>
      </div>

      <AnimatePresence>
        {answerFlash && (
          <motion.div
            aria-hidden="true"
            className={`answer-flash answer-flash--${answerFlash}`}
            key={answerFlash}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.1 }}
          >
            <svg viewBox="0 0 60 60" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
              {answerFlash === "correct" ? (
                <path pathLength="1" d="M15 30.5 25.5 41 45 20" />
              ) : answerFlash === "partial" ? (
                <path pathLength="1" d="M18 30H42" />
              ) : (
                <>
                  <path pathLength="1" d="M19 19 41 41" />
                  <path pathLength="1" d="M41 19 19 41" />
                </>
              )}
            </svg>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
