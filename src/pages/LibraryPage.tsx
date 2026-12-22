import { QuestionTools, type Action } from "../components/QuestionTools";
import {
  BookOpen,
  Ellipsis,
  Plus,
  X,
  Play,
  Search,
  Star,
  Tags,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getDifficultyLabel } from "../lib/questions";
import type {
  BankProgress,
  Question,
  QuestionBank,
  QuestionStat,
} from "../types";
import { TypeBadge } from "../components/TypeBadge";

type StatusFilter =
  | "all"
  | "unseen"
  | "review"
  | "mastered"
  | "favorite";

interface LibraryPageProps {
  onCreateBank: () => void;
  onSave: (questions: Question[]) => void;
  lockedIds: Set<string>;
  bank: QuestionBank | null;
  banks: QuestionBank[];
  progress?: BankProgress;
  onSelectBank: (bankId: string) => void;
  onToggleFavorite: (questionId: string) => void;
  onPractice: (questionIds: string[], random?: boolean) => void;
  onOpenImport: () => void;
}

const STATUS_LABELS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "全部" },
  { value: "unseen", label: "未做" },
  { value: "review", label: "待巩固" },
  { value: "mastered", label: "已掌握" },
  { value: "favorite", label: "收藏" },
];

function includesSearch(question: Question, query: string): boolean {
  if (!query) return true;
  const target = [
    question.stem,
    ...question.options,
    ...question.tags,
  ]
    .join(" ")
    .toLocaleLowerCase("zh-CN");
  return target.includes(query);
}

function resultLabel(stat?: QuestionStat): string {
  if (!stat) return "未做";
  if (stat.lastResult === "correct") return "已掌握";
  if (stat.lastResult === "partial") return "部分掌握";
  return "待巩固";
}

function resultClass(stat?: QuestionStat): string {
  if (!stat) return "is-unseen";
  if (stat.lastResult === "correct") return "is-mastered";
  if (stat.lastResult === "partial") return "is-partial";
  return "is-review";
}

export function LibraryPage({
  bank,
  banks,
  progress,
  onSelectBank,
  onToggleFavorite,
  onPractice,
  onOpenImport, onSave, onCreateBank, lockedIds,
}: LibraryPageProps) {
  const menu = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState<Question | null>(null);
  function openMenu(question: Question | null) {
    setTarget(question);
    menu.current?.showModal();
  }
  function choose(next: Action) {
    menu.current?.close();
    setAction(next);
  }
  const [action,setAction] = useState<Action | null>(null);
  const [query, setQuery] = useState("");
  const [selectedSection, setSelectedSection] = useState("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [limit, setLimit] = useState(80);

  useEffect(() => {
    setLimit(80);
  }, [bank?.id, query, selectedSection, status]);

  useEffect(() => {
    setQuery("");
    setSelectedSection("all");
    setStatus("all");
  }, [bank?.id]);

  const favorites = new Set(progress?.favoriteQuestionIds ?? []);
  const stats = progress?.questionStats ?? {};
  const sections = useMemo(
    () =>
      [
        ...new Set(
          (bank?.questions ?? [])
            .map((question) => question.section ?? question.tags[0] ?? "未分类")
            .filter(Boolean),
        ),
      ]
        .filter(Boolean)
        .sort((left, right) => left.localeCompare(right, "zh-CN")),
    [bank],
  );
  const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN");
  const questions = bank?.questions ?? [];
  const mastered = questions.filter(q => stats[q.id]?.lastResult === "correct").length;
  const matches = questions.filter(q => includesSearch(q, normalizedQuery) &&
    (selectedSection === "all" || (q.section ?? q.tags[0] ?? "未分类") === selectedSection));
  const groups: Record<StatusFilter, Question[]> = {
    all: matches, unseen: [], review: [], mastered: [], favorite: [],
  };
  for (const q of matches) {
    const stat = stats[q.id];
    groups[!stat ? "unseen" : stat.lastResult === "correct" ? "mastered" : "review"].push(q);
    if (favorites.has(q.id)) groups.favorite.push(q);
  }
  const filtered = groups[status];

  if (!bank) {
    return (
      <motion.div
        className="page library-page"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        <section className="library-empty">
          <BookOpen size={28} strokeWidth={1.6} />
          <h1>题库还是空的</h1>
          <button className="secondary-button" onClick={onCreateBank}>新建题库</button>
          <p>导入 Excel、Word 或 PDF 后，可以在这里搜索和筛选题目。</p>
          <button className="primary-button" onClick={onOpenImport}>
            导入题库
          </button>
        </section>
      </motion.div>
    );
  }

  const mastery = bank.questions.length
    ? Math.round((mastered / bank.questions.length) * 100)
    : 0;

  return (
    <motion.div
      className="page library-page"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
    >
      <header className="library-header">
        {banks.length > 1 ? (
          <label className="bank-switch">
            <span className="sr-only">切换题库</span>
            <select value={bank.id} onChange={event => onSelectBank(event.target.value)}>
              {banks.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </label>
        ) : <h1>{bank.title}</h1>}
        <button className="library-plus" aria-label="题库操作" aria-haspopup="dialog" onClick={() => openMenu(null)}>
          <Plus size={21}/>
        </button>
      </header>
      <dialog className="library-menu" ref={menu} aria-labelledby="library-menu-title"
        onClick={e => { if (e.target === e.currentTarget) menu.current?.close(); }}>
        <div>
          <header>
            <strong id="library-menu-title">{target ? "题目操作" : "题库操作"}</strong>
            <button aria-label="关闭菜单" onClick={() => menu.current?.close()}><X size={18}/></button>
          </header>
          {target ? <>
            <p>{target.stem}</p>
            <button onClick={() => choose({kind:"edit", question:target})}>编辑</button>
            <button onClick={() => choose({kind:"prompt", question:target})}>AI 提问稿</button>
          </> : <>
            <button onClick={() => choose({kind:"add"})}>新增题目</button>
            <button onClick={() => { menu.current?.close(); onCreateBank(); }}>新建题库</button>
            <button disabled={!filtered.length} onClick={() => choose({kind:"section", questions:filtered})}>批量分章</button>
          </>}
        </div>
      </dialog>
      {action && <QuestionTools action={action} close={()=>setAction(null)}
        locked={action.kind==="edit" ? lockedIds.has(action.question.id) :
          action.kind==="section" && action.questions.some(q=>lockedIds.has(q.id))}
        save={changes=>{
          onSave(changes);
          setAction(null);
          if (action.kind!=="edit") { setQuery(""); setSelectedSection("all"); setStatus("all"); }
        }}/>}
      <div className="mastery-line">
        <span>已掌握 {mastered} / {questions.length}</span>
        <div className="mastery-bar" role="progressbar" aria-label="全题库掌握进度" aria-valuenow={mastery}>
          <motion.span initial={{ width: 0 }} animate={{ width: `${mastery}%` }} transition={{ duration: 0.45 }}/>
        </div>
        <strong>{mastery}%</strong>
      </div>

      <div className="library-tools">
        <label className="library-search">
          <Search size={16} strokeWidth={1.8} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索题干、选项或知识点"
          />
        </label>
        <label className="library-tag-select">
          <Tags size={15} strokeWidth={1.8} />
          <select
            aria-label="章节"
            value={selectedSection}
            onChange={(event) => setSelectedSection(event.target.value)}
          >
            <option value="all">全部章节</option>
            {sections.map((section) => (
              <option key={section} value={section}>
                {section}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="library-status-row" aria-label="题目状态筛选">
        {STATUS_LABELS.map((item) => (
          <button
            className={status === item.value ? "is-active" : ""}
            aria-pressed={status === item.value}
            key={item.value}
            onClick={() => setStatus(item.value)}
          >
            {item.label} <span>{groups[item.value].length}</span>
          </button>
        ))}
      </div>

      <div className="library-result-heading">
        <span>{filtered.length ? `共 ${filtered.length} 题` : "暂无题目"}</span>
        {filtered.length > 1 && (
          <button
            className="quick-set"
            onClick={() => onPractice(filtered.map((question) => question.id), true)}
          >
            随机 {Math.min(10, filtered.length)} 题
          </button>
        )}
        <button
          className="primary-button"
          disabled={filtered.length === 0}
          onClick={() => onPractice(filtered.map((question) => question.id))}
        >
          <Play size={15} fill="currentColor" />
          全部练习
        </button>
      </div>

      <div className="library-question-list">
        {filtered.slice(0, limit).map((question) => {
          const stat = stats[question.id];
          const favorite = favorites.has(question.id);
          const originalIndex =
            bank.questions.findIndex((item) => item.id === question.id) + 1;
          return (
            <article className="library-question" key={question.id}>
              <span className="library-question-number">
                {String(originalIndex).padStart(3, "0")}
              </span>
              <div className="library-question-copy">
                <div className="library-question-meta">
                  <TypeBadge type={question.type} />
                  <span>{getDifficultyLabel(question.difficulty)}</span>
                  {(question.section || question.tags[0]) && (
                    <em>{question.section ?? question.tags[0]}</em>
                  )}
                </div>
                <p>{question.stem}</p>
                <span className={`library-result ${resultClass(stat)}`}>
                  {resultLabel(stat)}
                </span>
              </div>
              <div className="question-shortcuts">
                <button className="question-more" aria-label={`第 ${originalIndex} 题更多操作`}
                  aria-haspopup="dialog" onClick={() => openMenu(question)}>
                  <Ellipsis size={19}/>
                </button>
                <button
                  aria-label={favorite ? "取消收藏" : "收藏题目"}
                  aria-pressed={favorite}
                  className={`favorite-button ${favorite ? "is-active" : ""}`}
                  onClick={() => onToggleFavorite(question.id)}
                >
                  <Star
                    size={18}
                    strokeWidth={1.8}
                    fill={favorite ? "currentColor" : "none"}
                  />
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="library-no-results">
          <Search size={22} strokeWidth={1.6} />
          <strong>没有符合条件的题目</strong>
          <span>换一个关键词、章节或状态试试。</span>
        </div>
      )}

      {filtered.length > limit && (
        <button
          className="library-load-more"
          onClick={() => setLimit((current) => current + 80)}
        >
          再显示 80 道
        </button>
      )}
    </motion.div>
  );
}
