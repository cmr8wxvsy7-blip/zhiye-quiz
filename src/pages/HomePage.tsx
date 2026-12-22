import { reviewQueue } from "../lib/learning";
import { Counter } from "../components/Counter";
import {
  ArrowRight,
  BookOpen,
  Check,
  Database,
  Download,
  FileUp,
  BookMarked,
  ChartNoAxesColumn,
  Timer,
  ListRestart,
  MoonStar,
  RotateCcw,
  SunMedium,
  Trash2,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import type {
  StudyTool,
  AppData,
  PracticeMode,
  PracticeScope,
  QuestionBank,
} from "../types";

interface HomePageProps {
  data: AppData;
  activeBank: QuestionBank | null;
  initialScope: PracticeScope;
  onTool: (tool: StudyTool, scope: PracticeScope) => void;
  onStart: (mode: PracticeMode, scope: PracticeScope) => void;
  onResume: () => void;
  onSelectBank: (bankId: string) => void;
  onDeleteBank: (bankId: string) => void;
  onBackup: () => void;
  onExportBank: (bank: QuestionBank) => void;
  onOpenImport: () => void;
  onToggleTheme: () => void;
  theme: "light" | "dark";
}

function getBankStats(data: AppData, bank: QuestionBank) {
  const stats = data.progress[bank.id]?.questionStats ?? {};
  const values = Object.values(stats);
  const answered = values.length;
  const correct = values.reduce((sum, item) => sum + item.correct, 0);
  const wrong = values.reduce((sum, item) => sum + item.wrong, 0);
  const hinted = values.reduce((sum, item) => sum + item.hinted, 0);
  const attempts = correct + wrong + values.reduce((sum,item) => sum + (item.partial ?? 0),0);

  return {
    answered,
    accuracy: attempts ? Math.round((correct / attempts) * 100) : 0,
    hinted,
    wrongCount: values.filter((item) => item.lastResult !== "correct").length,
  };
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

function todayLabel(): string {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());
}

export function HomePage({
  data,
  activeBank,
  initialScope,
  onTool,
  onStart,
  onResume,
  onSelectBank,
  onDeleteBank,
  onBackup,
  onExportBank,
  onOpenImport,
  onToggleTheme,
  theme,
}: HomePageProps) {
  const reduced = useReducedMotion();
  const [scope, setScope] = useState<PracticeScope>(initialScope);
  const stats = activeBank ? getBankStats(data, activeBank) : null;
  const canResume =
    data.session && (!activeBank || data.session.bankId === activeBank.id);
  const completed =
    activeBank && stats
      ? Math.round(
          (stats.answered / Math.max(activeBank.questions.length, 1)) * 100,
        )
      : 0;
  const startLabel =
    scope === "all"
      ? "全部题目"
      : scope === "choice"
        ? "选择题"
        : "填空 / 大题";

  return (
    <motion.div
      className="page home-page native-page"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
    >
      <header className="home-toolbar">
        <div>
          <p className="page-kicker home-kicker">
            <strong>Cerces</strong>
            <span>{todayLabel()}</span>
          </p>
          <h1>今日练习</h1>
        </div>
        <div className="home-actions">
          <button
            aria-label={theme === "dark" ? "切换到浅色模式" : "切换到深色模式"}
            className="toolbar-icon"
            onClick={onToggleTheme}
          >
            {theme === "dark" ? (
              <SunMedium size={17} strokeWidth={1.8} />
            ) : (
              <MoonStar size={17} strokeWidth={1.8} />
            )}
          </button>
          <button
            className="toolbar-action"
            onClick={onOpenImport}
          >
            <FileUp size={17} strokeWidth={1.8} />
            导入题库
          </button>
        </div>
      </header>

      {activeBank && stats ? (
        <motion.section layoutId={reduced ? undefined : "study-surface"} className="study-card" aria-labelledby="study-title">
          <motion.div
            key={activeBank.id}
            className="study-card-copy"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="study-label">
              <BookOpen size={16} strokeWidth={1.8} />
              当前题库
            </div>
            <h2 id="study-title">{activeBank.title}</h2>
            <p>
              {activeBank.questions.length} 道题
              <span>·</span>
              已练习 {stats.answered} 道
              <span>·</span>
              提示 {stats.hinted} 次
            </p>
            <div className="study-meter">
              <div className="orbit" aria-label={`练习进度 ${completed}%`}>
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <defs>
                    <linearGradient id="ice" x1="0" y1="0" x2="1" y2="1">
                      <stop stopColor="#56dbca" />
                      <stop offset=".52" stopColor="#4787fb" />
                      <stop offset="1" stopColor="#8c65ed" />
                    </linearGradient>
                  </defs>
                  <circle cx="50" cy="50" r="44" />
                  <motion.circle cx="50" cy="50" r="44" stroke={completed ? "url(#ice)" : "none"}
                    initial={{ pathLength: 0 }} animate={{ pathLength: completed / 100 }}
                    transition={{ duration: reduced ? 0 : 0.95, ease: [0.22, 1, 0.36, 1] }} />
                </svg>
                <strong><Counter value={completed} />%</strong>
                <small>练习进度</small>
              </div>
              <div><strong>{stats.answered ? <><Counter value={stats.accuracy} />%</> : "—"}</strong>正确率</div>
              <div><strong><Counter value={stats.wrongCount} /></strong>待巩固</div>
            </div>
            <div className="scope-picker" aria-label="练习范围">
              {(
                [
                  ["all", "全部"],
                  ["choice", "选择题"],
                  ["text", "填空与大题"],
                ] as const
              ).map(([value, label]) => (
                <button
                  aria-pressed={scope === value}
                  className={scope === value ? "is-active" : ""}
                  key={value}
                  onClick={() => setScope(value)}
                >
                  {scope === value && <motion.span className="scope-glass" layoutId="scope-glass" />}
                  {label}
                </button>
              ))}
            </div>
            <div className="study-actions">
              {canResume && scope === "all" ? (
                <button className="primary-button" onClick={onResume}>
                  继续练习
                  <ArrowRight size={16} strokeWidth={2} />
                </button>
              ) : (
                <button
                  className="primary-button"
                  onClick={() => onStart("sequence", scope)}
                >
                  {scope === "all" ? "开始练习" : "开始" + startLabel}
                  <ArrowRight size={16} strokeWidth={2} />
                </button>
              )}
              <button
                className="plain-action"
                onClick={() => onStart("random", scope)}
              >
                <RotateCcw size={15} strokeWidth={1.8} />
                随机练习
              </button>
            </div>
          </motion.div>
        </motion.section>
      ) : (
        <section className="empty-band">
          <Database size={26} strokeWidth={1.5} />
          <h2>还没有题库</h2>
          <p>导入 Excel 或 Word 文件，开始第一轮练习。</p>
          <button className="primary-button" onClick={onOpenImport}>
            导入题库
            <ArrowRight size={16} strokeWidth={2} />
          </button>
        </section>
      )}

      {activeBank && (
        <nav className="study-launch" aria-label="学习模式">
          <button onClick={() => onTool("read", scope)}><BookMarked size={18}/>背题</button>
          <button onClick={() => onTool("exam", scope)}><Timer size={18}/>
            {data.progress[activeBank.id]?.exam && !data.progress[activeBank.id].exam?.submittedAt ? "继续考试" : "模拟考试"}
          </button>
          <button onClick={() => onTool("errors", scope)}><ListRestart size={18}/>错题本</button>
        </nav>
      )}

      {activeBank && (
        <button className="learning-entry" onClick={() => onTool("learning",scope)}>
          <ChartNoAxesColumn size={18} />
          <span>学习统计</span>
          <span>今日复习 {reviewQueue(activeBank.questions,data.progress[activeBank.id]).length} 题</span>
          <ArrowRight size={15} />
        </button>
      )}
      <section className="bank-section" aria-labelledby="bank-title">
        <div className="section-heading">
          <h2 id="bank-title">题库</h2>
          <span>{data.banks.length} 个题库</span>
        </div>

        <div className="bank-list">
          {data.banks.map((bank, index) => {
            const bankStats = getBankStats(data, bank);
            const active = bank.id === activeBank?.id;
            return (
              <motion.article
                className={`bank-row ${active ? "is-active" : ""}`}
                key={bank.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.04 + index * 0.035, duration: 0.28 }}
              >
                <button
                  className="bank-main"
                  onClick={() => onSelectBank(bank.id)}
                >
                  <span className={`bank-cover bank-cover--${index % 3}`}>
                    <span>{bank.title.trim().charAt(0) || "题"}</span>
                    <small>{bank.questions.length}</small>
                  </span>
                  <span className="bank-copy">
                    <strong>{bank.title}</strong>
                    <small>
                      {bank.questions.length} 道题 · {formatDate(bank.updatedAt)}{" "}
                      更新
                    </small>
                  </span>
                  {active && (
                    <span className="active-label">
                      <Check size={12} strokeWidth={2.2} />
                      当前
                    </span>
                  )}
                  <span className="bank-score">
                    {bankStats.answered ? `${bankStats.accuracy}%` : "未开始"}
                  </span>
                </button>
                <div className="bank-actions">
                  <button
                    aria-label={`导出 ${bank.title}`}
                    className="icon-button"
                    onClick={() => onExportBank(bank)}
                  >
                    <Database size={16} strokeWidth={1.7} />
                  </button>
                  <button
                    aria-label={`删除 ${bank.title}`}
                    className="icon-button icon-button--danger"
                    onClick={() => onDeleteBank(bank.id)}
                  >
                    <Trash2 size={16} strokeWidth={1.7} />
                  </button>
                </div>
              </motion.article>
            );
          })}
        </div>
      </section>

      <footer className="page-footer">
        <span>数据仅保存在当前设备</span>
        <button className="footer-action" onClick={onBackup}>
          <Download size={12} strokeWidth={1.9} />
          备份
        </button>
      </footer>
    </motion.div>
  );
}
