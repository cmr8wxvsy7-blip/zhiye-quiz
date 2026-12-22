import {
  EXCEL_TEMPLATE_HEADERS,
  questionToExcelRow,
} from "../src/lib/template";
import type { Question } from "../src/types";

describe("Excel 题库导出", () => {
  it("保留 A-H 八个选项且列位置正确", () => {
    const question: Question = {
      id: "eight-options",
      type: "multiple",
      stem: "八选项测试题",
      section: "测试章节",
      options: ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛"],
      answer: ["A", "H"],
      hint: "提示内容",
      explanation: "解析内容",
      tags: ["测试"],
      difficulty: 1,
    };

    const row = questionToExcelRow(question);
    expect(EXCEL_TEMPLATE_HEADERS).toHaveLength(16);
    expect(row).toHaveLength(16);
    expect(row[1]).toBe("测试章节");
    expect(row.slice(3, 11)).toEqual(question.options);
    expect(row[11]).toBe("A,H");
    expect(row[12]).toBe("提示内容");
    expect(row[13]).toBe("解析内容");
  });
});
