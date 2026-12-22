import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { createId } from "../lib/id";
import { promptFor, questionError, tasks } from "../lib/editing";
import { QUESTION_TYPE_LABEL } from "../lib/questions";
import type { Question, QuestionType } from "../types";

export type Action = { kind: "edit" | "prompt"; question: Question }
  | { kind: "add" } | { kind: "section"; questions: Question[] };

interface Props {
  action: Action;
  close: () => void;
  save: (questions: Question[]) => void;
  locked: boolean;
}

function Prompt({ q }: { q: Question }) {
  const [task, setTask] = useState<keyof typeof tasks>("题目解析");
  const [status, report] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const text = promptFor(q,task);
  return <>
    <p>仅在本机生成提问稿。复制前请核对题目内容，应用不会发送给外部服务。</p>
    <div className="prompt-tabs">{(Object.keys(tasks) as (keyof typeof tasks)[]).map(t =>
      <button key={t} aria-pressed={task===t} onClick={()=>{setTask(t); report("");}}>{t}</button>)}</div>
    <textarea ref={field} aria-label="提问稿" readOnly rows={11} value={text}/>
    <button className="primary-button" onClick={async()=>{
      try {
        await navigator.clipboard.writeText(text);
        report("已复制，可粘贴到你选择的 AI 工具。");
      } catch {
        field.current?.focus();
        field.current?.select();
        report("已选中文本，请手动复制。");
      }
    }}>复制提问稿</button>
    <p role="status">{status}</p>
  </>;
}

export function QuestionTools({ action, close, save, locked }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const original = "question" in action ? action.question : undefined;
  const [type, setType] = useState<QuestionType>(original?.type ?? "single");
  const [stem, setStem] = useState(original?.stem ?? "");
  const [options, setOptions] = useState(() =>
    original?.options.length ? original.options.map((text,i) => ({
      text, correct: original.answer.includes(String.fromCharCode(65+i)),
    })) : Array.from({length: 4},()=>({text:"",correct:false})));
  const [reference, setReference] = useState(original?.type === "text" ? original.answer.join("\n") : "");
  const [section, setSection] = useState(original?.section ?? "");
  const [tags, setTags] = useState(original?.tags.join("，") ?? "");
  const [hint, setHint] = useState(original?.hint ?? "");
  const [explanation, setExplanation] = useState(original?.explanation ?? "");
  const [error, setError] = useState("");
  useEffect(()=>{dialog.current?.showModal();},[]);
  function commit() {
    if (locked) return;
    if (action.kind === "section") {
      if (!section.trim()) return setError("请填写章节名称。");
      if (window.confirm(`将所列 ${action.questions.length} 道题的章节改为“${section.trim()}”，原章节将被替换。确认保存？`))
        save(action.questions.map(q => ({...q, section: section.trim()})));
      return;
    }
    const choices = options.filter(o=>o.text.trim() || o.correct);
    const q: Question = {
      ...original, id: original?.id ?? createId("question"), type, stem: stem.trim(),
      options: type === "text" ? [] : choices.map(o => o.text.trim()),
      answer: type === "text" ? (original?.type === "text" && original.answer.join("\n") === reference ? original.answer : [reference.trim()]) : choices.flatMap((o,i)=>o.correct?[String.fromCharCode(65+i)]:[]),
      section: section.trim() || undefined, difficulty: original?.difficulty ?? 0,
      tags: [...new Set(tags.split(/[,，、]/).map(t=>t.trim()).filter(Boolean))],
      hint: hint.trim() || undefined, explanation: explanation.trim() || undefined,
    };
    const message = questionError(q);
    if (message) return setError(message);
    if (!original || window.confirm("保存后会替换本题内容，保留原有成绩和收藏。确认保存？")) save([q]);
  }
  return <dialog className="question-tools" ref={dialog} onCancel={close} aria-labelledby="tools-label">
    <header><h2 id="tools-label">{{edit:"编辑题目",add:"新增题目",prompt:"AI 提问稿",section:"批量调整章节"}[action.kind]}</h2>
      <button aria-label="关闭" onClick={close}><X size={19}/></button></header>
    {action.kind === "prompt" ? <Prompt q={action.question}/> : locked ?
      <p>题目正在练习或考试中，请完成本轮作答和自评后再编辑。</p> :
      <form onSubmit={e=>{e.preventDefault();commit();}}>
        {action.kind === "section" ?
          <p>将调整当前筛选结果中的全部 {action.questions.length} 道题，包括尚未展开的题目。</p> :
          <>
            <label>题型<select value={type} onChange={e=>{
              const next=e.target.value as QuestionType;
              setType(next);
              if (next==="single") setOptions(options.map((o,i)=>({...o,correct:i===options.findIndex(a=>a.correct)})));
            }}>{Object.entries(QUESTION_TYPE_LABEL).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
            <label>题干<textarea required rows={3} value={stem} onChange={e=>setStem(e.target.value)}/></label>
            {type === "text" ? <label>参考答案<textarea rows={4} value={reference} onChange={e=>setReference(e.target.value)}/></label> :
              <fieldset><legend>选项 · 勾选正确答案</legend>
                {options.map((o,i)=>{
                  const letter=String.fromCharCode(65+i);
                  return <div key={i} className="option-edit">
                    <input type={type==="single"?"radio":"checkbox"} name="correct" aria-label={letter+" 正确"}
                      checked={o.correct} onChange={e=>setOptions(options.map((v,j)=>({...v,
                        correct:i===j?e.target.checked:type==="multiple"&&v.correct})))}/>
                    <textarea rows={1} value={o.text} aria-label={"选项 "+letter} placeholder={letter}
                      onChange={e=>setOptions(options.map((v,j)=>i===j?{...v,text:e.target.value}:v))}/>
                    <button type="button" aria-label={"移除选项 "+letter} disabled={options.length<=2}
                      onClick={()=>setOptions(options.filter((_,j)=>i!==j))}><X size={15}/></button>
                  </div>;
                })}
                {options.length<8 && <button type="button" onClick={()=>setOptions([...options,{text:"",correct:false}])}>添加选项</button>}
              </fieldset>}
            <label>知识点<input value={tags} placeholder="多个知识点用逗号分隔" onChange={e=>setTags(e.target.value)}/></label>
            <label>提示<input value={hint} onChange={e=>setHint(e.target.value)}/></label>
            <label>解析<textarea aria-label="解析" rows={3} value={explanation} onChange={e=>setExplanation(e.target.value)}/></label>
          </>}
        <label>章节<input value={section} onChange={e=>setSection(e.target.value)}/></label>
        {error && <p role="alert">{error}</p>}
        <button className="primary-button">保存</button>
      </form>}
  </dialog>;
}
