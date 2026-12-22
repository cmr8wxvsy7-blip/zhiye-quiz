import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { dayKey, nextReview, reviewQueue, topics } from "../lib/learning";
import type { BankProgress, QuestionBank } from "../types";

type Props = {
  bank: QuestionBank;
  progress?: BankProgress;
  back: () => void;
  practice: (ids: string[]) => void;
};

export function LearningPage({ bank, progress, back, practice }: Props) {
  const now = new Date();
  const today = dayKey(now);
  const daily = progress?.daily ?? {};
  const stats = progress?.questionStats ?? {};
  const [selected, select] = useState(today);
  const record = daily[selected];
  const days = Array.from({length: 28}, (_, i) => dayKey(now, i - 27));
  const week = days.slice(-7);
  const total = week.reduce((n,d) => n + (daily[d]?.total ?? 0),0);
  const correct = week.reduce((n,d) => n + (daily[d]?.correct ?? 0),0);
  const peak = Math.max(1,...week.map(d => daily[d]?.total ?? 0));
  const queue = reviewQueue(bank.questions,progress,today);
  const upcoming = Object.values(stats).map(nextReview).filter(d => d > today).sort()[0];
  const weak = topics(bank.questions,progress);
  return <div className="page study-tools learning">
    <header><button onClick={back}><ArrowLeft size={16}/>首页</button><strong>学习统计</strong></header>
    <p>{bank.title} · 全题库</p>
    <section className="study-paper">
      <small>间隔复习</small>
      <h2>今日待复习 {queue.length} 题</h2>
      {queue.length > 0 && <button className="primary-button" onClick={() => practice(queue.map(q=>q.id))}>开始复习</button>}
      {!queue.length && <p>{upcoming ? "下次复习 "+upcoming : "完成一次答题后，系统会安排复习。"}</p>}
      <details><summary>复习安排</summary>
        <p>到期后独立答对，下一次间隔依次为 1、3、7、14、30 天。答错、部分掌握或使用提示，次日再练。提前答对不推迟原计划。</p>
      </details>
    </section>
    <section className="study-paper">
      <small>近 7 天 · 正确率 {total ? Math.round(correct/total*100)+"%" : "—"}</small>
      <h2>答题 {total} 次</h2>
      <div className="week-bars">{week.map(d => <button key={d} onClick={()=>select(d)} aria-pressed={selected===d}>
        <span>{daily[d]?.total ?? 0}</span>
        <i style={{height: 4 + (daily[d]?.total ?? 0)/peak*75}}/>
        <span>{d.slice(-2)}日</span>
      </button>)}</div>
      <h3>近 28 天</h3>
      <div className="month-grid">{days.map(d => <button key={d} aria-label={d} aria-pressed={selected===d}
        data-active={!!daily[d]?.total} onClick={()=>select(d)}>{Number(d.slice(-2))}</button>)}</div>
      <p>{selected.slice(5)} · 答题 {record?.total ?? 0} 次，答对 {record?.correct ?? 0} 次
        {record?.total ? `（${Math.round(record.correct/record.total*100)}%）` : ""}</p>
      <small>从本次更新起按本地日期统计练习和考试的判分次数，背题不计入。部分掌握计入答题次数。</small>
    </section>
    <section className="study-paper">
      <h2>薄弱知识点</h2>
      <small>按最近一次作答统计，显示待巩固题数 / 已答题数。</small>
      {!weak.length && <p>暂无待巩固知识点</p>}
      {weak.map(([tag,g]) => <div className="topic-line" key={tag}>
        <span>{tag}</span><strong>{g.weak} / {g.seen}</strong>
      </div>)}
    </section>
  </div>;
}
