import { createSeedData } from "../src/data/seed";
import { parseBackup, validateBackup } from "../src/lib/backup";
import { newExam } from "../src/lib/study";
import { logAnswer } from "../src/lib/learning";

function fixture() {
  const data = structuredClone(createSeedData());
  const bank = data.banks[0];
  const progress = data.progress[bank.id];
  const exam = newExam(bank.questions, "all", bank.questions.length, 5);
  progress.exam = exam;
  logAnswer(progress.questionStats, progress.daily = {}, bank.questions[0].id, 1, false, new Date());
  return { data, bank, progress, exam };
}

it("含考试和复习进度的 JSON 无损往返", () => {
  const { data } = fixture();
  expect(parseBackup(JSON.stringify(data))).toEqual(data);
});

it("拒绝残缺题库、错误类型和未识别版本", () => {
  expect(() => parseBackup("{")).toThrow();
  expect(() => validateBackup({version:1, banks:[{id:"x"}], attempts:[], activeBankId:"x"})).toThrow();
  const { data, bank } = fixture();
  expect(() => validateBackup({ ...data, version: 2 })).toThrow();
  expect(() => validateBackup({ ...data, activeBankId:"missing" })).toThrow();
  expect(() => validateBackup({ ...data, banks:[bank,bank] })).toThrow();
  bank.questions[0].answer = ["Z"];
  expect(() => validateBackup(data)).toThrow();
});

it("拒绝孤立考试题号、错误统计和不完整的作答记录", () => {
  const {data, exam, progress} = fixture();
  const valid = [...exam.order];
  exam.order.push("missing");
  expect(() => validateBackup(data)).toThrow();
  exam.order = valid;
  exam.snapshot = [];
  expect(() => validateBackup(data)).toThrow();
  delete exam.snapshot;
  expect(() => validateBackup({...data, session:{order:valid}})).toThrow();
  progress.daily = {"2026-12-23":{total:1,correct:2}};
  expect(() => validateBackup(data)).toThrow();
});
