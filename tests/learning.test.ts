import { createSeedData } from "../src/data/seed";
import { logAnswer, reviewQueue, topics, dayKey } from "../src/lib/learning";
import { promptFor, questionError, tasks } from "../src/lib/editing";
import { newExam, saveExam } from "../src/lib/study";
import type { BankProgress } from "../src/types";

const bank = createSeedData().banks[0];
const [q] = bank.questions;
const date = new Date(2026,11,31,22);
function setup() {
  const stats: BankProgress["questionStats"] = {};
  const daily: NonNullable<BankProgress["daily"]> = {};
  return { stats, daily, progress:{questionStats:stats,daily,updatedAt:date.toISOString()} };
}

it("独立答对按 1、3、7 天间隔推进，重复作答不提前升级",()=>{
  const {stats,daily,progress} = setup();
  for (const [day, expected] of [[0,1],[0,1],[1,4],[4,11]]) {
    const when = new Date(2026,11,31+day,22);
    logAnswer(stats,daily,q.id,1,false,when);
    expect(stats[q.id].due).toBe(dayKey(date,expected));
    expect(reviewQueue(bank.questions,progress,dayKey(when))).toHaveLength(0);
    expect(reviewQueue(bank.questions,progress,dayKey(date,expected))).toEqual([q]);
  }
  expect(daily["2026-12-31"]).toEqual({total:2,correct:2});
});
it("错题、部分掌握和提示重置间隔，薄弱点只统计已作答题目",()=>{
  const {stats,daily,progress} = setup();
  for (const score of [0,.5,1]) {
    logAnswer(stats,daily,q.id,score,score===1,date);
    expect(stats[q.id].level).toBe(0);
    expect(stats[q.id].due).toBe("2027-01-01");
    expect(topics(bank.questions,progress).length).toBe(score===1?0:q.tags.length);
  }
});
it("旧错题进入复习队列，不虚构每日统计",()=>{
  const {stats,progress} = setup();
  stats[q.id]={correct:0,wrong:1,hinted:0,updatedAt:date.toISOString(),lastResult:"wrong"};
  expect(reviewQueue(bank.questions,progress,"2026-12-31")).toEqual([q]);
  expect(progress.daily).toEqual({});
});
it("考试对日统计只入账一次",()=>{
  const data=createSeedData();
  const exam={...newExam([q],"all",1,1),submittedAt:Date.now(),answers:{[q.id]:q.answer}};
  const saved=saveExam(saveExam(data,bank,exam),bank,exam);
  expect(Object.values(saved.progress[bank.id].daily!)).toEqual([{correct:1,total:1}]);
});
it("校验题型和答案范围",()=>{
  expect(questionError(q)).toBe("");
  expect(questionError({...q,answer:["H"]})).toBeTruthy();
  expect(questionError({...q,type:"multiple"})).toBeTruthy();
  expect(questionError({...q,type:"text",answer:[" "]})).toBeTruthy();
});
it("提问稿只包含选中题目的资料",()=>{
  expect(Object.keys(tasks)).toEqual(["题目解析", "知识点总结"]);
  for(const key of Object.keys(tasks) as (keyof typeof tasks)[]) {
    const text=promptFor(q,key);
    expect(text).toContain(q.stem);
    expect(text).toContain(tasks[key]);
    expect(text).not.toContain(bank.questions[1].stem);
  }
});
