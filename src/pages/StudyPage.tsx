import { LearningPage } from "./LearningPage";
import { ArrowLeft, ChevronLeft, ChevronRight, Clock3 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getDirectAnswer, matchesPracticeScope, PRACTICE_SCOPE_LABEL, QUESTION_TYPE_LABEL } from "../lib/questions";
import { errorsFor, examResult, hasAnswer, newExam, remaining } from "../lib/study";
import { swipeStep } from "../lib/navigation";
import type { BankProgress, Exam, PracticeScope, Question, QuestionBank, StudyTool } from "../types";

interface Props {
  bank: QuestionBank;
  progress?: BankProgress;
  tool: StudyTool;
  scope: PracticeScope;
  back: () => void;
  practice: (ids: string[]) => void;
  save: (exam: Exam) => void;
}

function Solution({ q }: { q: Question }) {
  return <div className="solution"><strong>参考答案</strong><p>{getDirectAnswer(q)}</p>
    {q.explanation && <><strong>解析</strong><p>{q.explanation}</p></>}
    {q.hint && !q.explanation && <><strong>提示</strong><p>{q.hint}</p></>}
  </div>;
}

function Read({ questions }: { questions: Question[] }) {
  const [index,setIndex] = useState(0);
  const start = useRef<[number,number] | null>(null);
  const reduced = useReducedMotion();
  const q = questions[index];
  function move(step: number) {
    if (!step || !questions[index + step]) return;
    setIndex(index + step);
    document.querySelector(".app-main")?.scrollTo(0,0);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "ArrowLeft") move(-1);
      if (e.key === "ArrowRight") move(1);
    }
    window.addEventListener("keydown",key);
    return () => window.removeEventListener("keydown",key);
  });
  return <div className="read-stack" onTouchStart={e => {
    const t = e.touches[0];
    start.current = e.touches.length === 1 ? [t.clientX,t.clientY] : null;
  }} onTouchEnd={e => {
    const t = e.changedTouches[0];
    if (start.current && !window.getSelection()?.toString())
      move(swipeStep(t.clientX-start.current[0],t.clientY-start.current[1]));
    start.current = null;
  }}>
    <motion.article className="study-paper" key={q.id} initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <small>{QUESTION_TYPE_LABEL[q.type]} · 背题不计分</small><h2>{q.stem}</h2>
      {q.options.map((option,i) => <p key={i}>{String.fromCharCode(65+i)}. {option}</p>)}
      <Solution q={q} />
    </motion.article>
    <div className="read-controls">
      <button disabled={!index} onClick={() => move(-1)}><ChevronLeft size={16}/>上一题</button>
      <span>{index+1} / {questions.length}</span>
      <button disabled={index===questions.length-1} onClick={() => move(1)}>下一题<ChevronRight size={16}/></button>
    </div>
  </div>;
}

function Paper({ bank, exam, save, reset }: Pick<Props,"bank"|"save"> & { exam: Exam; reset: () => void }) {
  const map = useRef<HTMLDialogElement>(null);
  const [now,setNow] = useState(Date.now);
  const locked = exam.submittedAt !== undefined;
  const seconds = remaining(exam,now);
  const result = useMemo(() => examResult(exam,bank),[exam,bank]);
  const questions = useMemo(() => {
    const map = new Map((exam.snapshot ?? bank.questions).map(q => [q.id,q]));
    return exam.order.map(id => map.get(id)!);
  },[exam.order,exam.snapshot,bank]);
  const answered = exam.order.filter(id => hasAnswer(exam,id)).length;
  useEffect(() => {
    if (locked) return;
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick,500);
    document.addEventListener("visibilitychange",tick);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange",tick); };
  },[locked]);

  useEffect(() => {
    if (locked) {
      map.current?.close();
      document.querySelector(".app-main")?.scrollTo(0,0);
    }
  },[locked,!!result]);

  function answer(id: string, values: string[]) {
    if (remaining(exam,Date.now())) save({...exam,answers:{...exam.answers,[id]:values}});
  }
  function submit() {
    if (window.confirm(`已答 ${answered} / ${questions.length} 题。交卷后不能修改，未答题计零分。确认交卷？`))
      save({...exam,submittedAt:Math.min(Date.now(),exam.deadline)});
  }
  const score = result ? Math.round(100*(result.correct+result.partial/2)/result.total) : 0;
  return <>
    {!locked ? <div className="exam-clock">
      <span><Clock3 size={16}/> {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</span>
      <button className="exam-jump" onClick={() => map.current?.showModal()}>
        答题卡 {answered} / {questions.length}
      </button>
      <button onClick={submit}>交卷</button>
      <dialog ref={map} className="answer-map" aria-label="考试答题卡"
        onClick={event => { if (event.target === event.currentTarget) map.current?.close(); }}>
        <div>
          <header><h2>答题卡</h2><button onClick={() => map.current?.close()}>关闭</button></header>
          <p>已答 {answered} / {questions.length} 题</p>
          <div className="map-grid">{questions.map((q,i) =>
            <button key={q.id} data-state={hasAnswer(exam,q.id) ? "已完成" : "未答"}
              aria-label={`第 ${i+1} 题，${hasAnswer(exam,q.id) ? "已答" : "未答"}`}
              onClick={() => {
                map.current?.close();
                document.getElementById(`exam-item-${i}`)?.scrollIntoView({ block: "start" });
              }}>{i+1}</button>)}</div>
        </div>
      </dialog>
    </div> : <section className="study-paper exam-result">
      <small>{exam.submittedAt === exam.deadline ? "时间到，已自动交卷" : "已交卷"}</small>
      {result ? <><h2>{score} 分 / 100</h2>
        <p>答对 {result.correct} · 部分掌握 {result.partial} · 答错或未答 {result.wrong}</p>
        <button className="primary-button" onClick={reset}>再考一次</button></> :
        <><h2>请为简答题自评</h2><p>对照参考答案选择掌握程度，完成后自动计分。</p></>}
    </section>}
    {questions.map((q,i) => {
      const values = exam.answers[q.id] ?? [];
      const text = q.type === "text";
      return <article className="study-paper exam-item" id={`exam-item-${i}`} key={q.id}>
        <small>第 {i+1} 题 · {QUESTION_TYPE_LABEL[q.type]}</small><h2>{q.stem}</h2>
        {text ? <textarea aria-label={`第 ${i+1} 题回答`} placeholder="输入你的回答" disabled={locked}
          value={values[0] ?? ""} onChange={e => answer(q.id,[e.target.value])}/> :
          q.options.map((option,j) => {
            const letter = String.fromCharCode(65+j);
            const checked = values.includes(letter);
            return <button className="exam-option" key={j} disabled={locked} aria-pressed={checked}
              onClick={() => answer(q.id,q.type === "single" ? [letter] : checked ? values.filter(v=>v!==letter) : [...values,letter])}>
              {letter}. {option}</button>;
          })}
        {locked && <><Solution q={q}/>
          {result ? <strong>{!hasAnswer(exam,q.id) ? "未答" : result.answers[q.id].score === 1 ? "正确" : result.answers[q.id].score === 0 ? "错误" : "部分掌握"}</strong> :
            text && hasAnswer(exam,q.id) && <div className="grade-row">{[0,.5,1].map((v,k) =>
              <button key={v} aria-pressed={exam.scores[q.id]===v} onClick={()=>save({...exam,scores:{...exam.scores,[q.id]:v}})}>
                {["未掌握","部分掌握","掌握"][k]}</button>)}</div>}</>}
      </article>;
    })}
  </>;
}

export function StudyPage({bank,progress,tool,scope,back,practice,save}: Props) {
  const questions = useMemo(()=>bank.questions.filter(q=>matchesPracticeScope(q,scope)),[bank,scope]);
  const [count,setCount] = useState(Math.min(20,questions.length));
  const [minutes,setMinutes] = useState(30);
  const [setup,setSetup] = useState(false);
  const stats = progress?.questionStats ?? {};
  const errors = errorsFor(questions,stats);
  const exam = progress?.exam;
  if (tool === "learning") return <LearningPage bank={bank} progress={progress} back={back} practice={practice}/>;
  const title = {read:"背题模式",exam:"模拟考试",errors:"错题本"}[tool];
  return <div className="page study-tools">
    <header><button onClick={back}><ArrowLeft size={16}/>首页</button><strong>{title}</strong></header>
    <p>{bank.title} · {PRACTICE_SCOPE_LABEL[tool==="exam" && exam && !setup ? exam.scope : scope]}</p>
    {tool==="exam" && exam && !setup ? <Paper key={exam.id} bank={bank} exam={exam} save={save} reset={()=>setSetup(true)}/> :
      !questions.length ? <p>此范围没有题目，请返回首页切换范围。</p> :
      tool==="read" ? <Read questions={questions}/> :
      tool==="errors" ? <section className="study-paper error-book">
        <h2>待巩固 {errors.length} 题</h2><p>按错误次数排序，答对后自动移出，保留历史次数。</p>
        {errors.length>0 && <button className="primary-button" onClick={()=>practice(errors.map(q=>q.id))}>练习全部错题</button>}
        {errors.map(q=><details key={q.id}><summary><small>错 {stats[q.id].wrong} 次 · {stats[q.id].lastResult==="partial"?"部分掌握":"待巩固"}</small><span>{q.stem}</span></summary>
          <Solution q={q}/><button className="primary-button" onClick={()=>practice([q.id])}>单题重练</button></details>)}
      </section> :
      <form className="study-paper exam-setup" onSubmit={e=>{
        e.preventDefault();
        save(newExam(questions,scope,count,minutes));
        setSetup(false);
      }}>
        <h2>随机组卷</h2><p>共 {questions.length} 题。每题等权，满分 100 分。简答题交卷后自评，部分掌握得半分。</p>
        <label>题量<input required type="number" min="1" max={questions.length} value={count||""} onChange={e=>setCount(Number(e.target.value))}/></label>
        <label>时长（分钟）<input required type="number" min="1" max="300" value={minutes||""} onChange={e=>setMinutes(Number(e.target.value))}/></label>
        <p>离开页面继续计时，到时自动交卷，未答题计零分。{exam && "开始新考试后将替换上次试卷，保留成绩记录。"}</p>
        <button className="primary-button">开始考试</button>
      </form>}
  </div>;
}
