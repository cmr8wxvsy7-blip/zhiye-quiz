import { useState } from "react";
import { parseBackup } from "../lib/backup";
import { readPrevious } from "../lib/storage";
import type { AppData } from "../types";

export function Recovery({ restore }: { restore: (value: AppData) => Promise<void> }) {
  const [message, setMessage] = useState("本机数据无法读取。原数据尚未覆盖，请先尝试重新加载。");
  async function recover(file?: File) {
    try {
      const data = file ? parseBackup(await file.text()) : await readPrevious();
      if (!data) throw new Error("没有恢复前的快照，请选择完整的 JSON 备份。");
      if (window.confirm(`使用这份备份中的 ${data.banks.length} 个题库替换当前本机数据？`)) await restore(data);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "恢复失败，请检查存储空间。");
    }
  }
  return <main className="page recovery-page">
    <h1>恢复学习数据</h1>
    <p role="alert">{message}</p>
    <button className="primary-button" onClick={() => location.reload()}>重新加载</button>
    <button className="secondary-button" onClick={() => void recover()}>恢复上次快照</button>
    <label>选择 JSON 备份<input type="file" accept=".json,application/json"
      onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void recover(file); }}/></label>
  </main>;
}
