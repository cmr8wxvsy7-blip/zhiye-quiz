import { createSeedData } from "../src/data/seed";
import { errorsFor, examResult, newExam, remaining, saveExam } from "../src/lib/study";

const data = createSeedData();
const bank = data.banks[0];
const [single, multiple, text] = bank.questions;
const exam = newExam(bank.questions.slice(0,3),"all",3,1);
const submitted = { ...exam, submittedAt: exam.deadline };

it("抽题无重复且拒绝越界题量和无效时长", () => {
  expect(new Set(exam.order).size).toBe(3);
  expect(() => newExam(bank.questions,"all",7,10)).toThrow();
  expect(() => newExam(bank.questions,"all",1,0)).toThrow();
});
it("刷新后按原截止时间计时，交卷后锁定", () => {
  expect(remaining(JSON.parse(JSON.stringify(exam)),exam.started+59001)).toBe(1);
  expect(remaining(exam,exam.deadline)).toBe(0);
  expect(remaining(submitted,exam.started)).toBe(0);
  expect(examResult(exam,bank)).toBeNull();
});
it("简答题等待自评，多选漏选和未答计零分", () => {
  const paper = {...submitted,answers:{[text.id]:["回答"],[multiple.id]:["A"]}};
  expect(examResult(paper,bank)).toBeNull();
  expect(examResult({...paper,scores:{[text.id]:0.5}},bank)).toMatchObject({partial:1,wrong:2});
});
it("只收录本次错题，重复交卷不重复计数，答对后移出且保留历史错误次数", () => {
  const once = saveExam(data,bank,submitted);
  const twice = saveExam(once,bank,submitted);
  expect(twice.attempts.length).toBe(1);
  const stats = twice.progress[bank.id].questionStats;
  expect(stats[single.id].wrong).toBe(1);
  expect(errorsFor(bank.questions,stats)).toHaveLength(3);
  const retry = {...newExam([single],"choice",1,1),submittedAt:Date.now(),answers:{[single.id]:["B"]}};
  const next = saveExam(twice,bank,retry).progress[bank.id].questionStats;
  expect(next[single.id]).toMatchObject({wrong:1,correct:1});
  expect(errorsFor(bank.questions,next)).toHaveLength(2);
});
