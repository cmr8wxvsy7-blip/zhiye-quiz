import { getNavigation, swipeStep } from "../src/lib/navigation";
import { createSeedData } from "../src/data/seed";
import type { PracticeSnapshot } from "../src/types";

const bank = createSeedData().banks[0];
const questions = new Map(bank.questions.map(q => [q.id, q]));
const [a,b,c] = bank.questions.map(q => q.id);
const session: PracticeSnapshot = {
  bankId: bank.id, scope: "all", mode: "sequence", startedAt: "", index: 2,
  order: [a,b,c], submitted: { [b]: true, [c]: true }, manualScores: {},
  answers: { [a]: ["B"] }, hintStage: {}, textAnswers: { [c]: "草稿" },
};

it("跳题后回到漏答题，未提交与待自评均不计入完成数", () => {
  expect(getNavigation(session, questions)).toEqual({
    states: ["未提交", "已完成", "待自评"], done: 1, next: 0,
  });
});
it("零分自评也算完成，全部提交后才允许结算", () => {
  const result = getNavigation({ ...session, manualScores: { [c]: 0 },
    submitted: { ...session.submitted, [a]: true } }, questions);
  expect(result.done).toBe(3);
  expect(result.next).toBe(-1);
});
it("忽略短距离触碰和纵向滚动", () => {
  expect([swipeStep(30,0), swipeStep(-80,95), swipeStep(-90,9), swipeStep(120,5)]).toEqual([0,0,1,-1]);
});
