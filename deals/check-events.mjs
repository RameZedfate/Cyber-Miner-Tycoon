// 當地活動檔（events.json）檢查：格式、日期、城市代碼、小圖種類、來源網址。
// 用法：node deals/check-events.mjs   （每週自動更新活動後、上線前一定要跑；check-links.mjs 也會跑）
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const problems = [];
let j;
try { j = JSON.parse(fs.readFileSync(path.join(DIR, "events.json"), "utf8")); }
catch (e) { console.log("❌ events.json 不是正確的 JSON：" + e.message); process.exit(1); }

// 網站認得的城市代碼（index.html 的 CITIES）＋國家代碼
const html = fs.readFileSync(path.join(DIR, "index.html"), "utf8");
const block = (html.match(/const CITIES = \{([\s\S]*?)\n\};/) || [])[1] || "";
const codes = new Set([...block.matchAll(/\b([A-Z]{3}):\[/g)].map(m => m[1]));
for (const c of ["JP", "KR", "TH", "VN", "CN", "HK"]) codes.add(c);
if (codes.size < 50) problems.push(`讀不到 index.html 的城市代碼（只找到 ${codes.size} 個）`);
const KINDS = new Set(["fire", "water", "snow", "light", "fest", "sakura", "flower", "run", "xmas", "lantern"]);
const isDate = (x) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) && !isNaN(Date.parse(x + "T00:00:00Z")) && new Date(x + "T00:00:00Z").toISOString().startsWith(x);

if (!isDate(j.updated_at)) problems.push(`updated_at 要是 YYYY-MM-DD：${j.updated_at}`);
if (!Array.isArray(j.events) || !j.events.length) problems.push("events 要是非空的陣列");
const seen = new Set();
(j.events || []).forEach((e, i) => {
  const at = `第 ${i + 1} 筆（${e && e.n}）`;
  if (!e || typeof e !== "object") { problems.push(`${at} 不是物件`); return; }
  const cs = Array.isArray(e.c) ? e.c : [e.c];
  if (!cs.length || cs.some(c => !codes.has(c))) problems.push(`${at} 城市代碼不認得：${JSON.stringify(e.c)}`);
  if (!isDate(e.s) || !isDate(e.e)) problems.push(`${at} 日期要是 YYYY-MM-DD：${e.s}～${e.e}`);
  else if (e.s > e.e) problems.push(`${at} 開始日比結束日晚：${e.s}～${e.e}`);
  else if ((Date.parse(e.e) - Date.parse(e.s)) / 864e5 > 200) problems.push(`${at} 活動超過 200 天，應該是打錯：${e.s}～${e.e}`);
  if (typeof e.n !== "string" || !e.n.trim() || e.n.length > 40) problems.push(`${at} 名稱要有、而且不超過 40 個字`);
  if (!KINDS.has(e.k)) problems.push(`${at} 小圖種類不對：${e.k}`);
  if (typeof e.ok !== "boolean") problems.push(`${at} ok 要是 true（已公布）或 false（推估）`);
  if (typeof e.src !== "string" || !/^https?:\/\/[^\s]+$/.test(e.src)) problems.push(`${at} 要有來源網址 src`);
  const key = cs.join("+") + "|" + e.s + "|" + e.n;
  if (seen.has(key)) problems.push(`${at} 重複了`);
  seen.add(key);
});
// 一筆一行（每週更新時好比對）
const lines = fs.readFileSync(path.join(DIR, "events.json"), "utf8").split("\n").filter(l => /^\s*\{"c":/.test(l));
if (lines.length !== (j.events || []).length) problems.push(`每一筆活動要寫成一行（一行一筆）：找到 ${lines.length} 行、${(j.events || []).length} 筆`);

if (problems.length) { console.log("❌ events.json 有問題：\n" + problems.join("\n")); process.exit(1); }
const ok = j.events.filter(e => e.ok).length;
console.log(`✅ events.json 沒問題：${j.events.length} 筆活動（已公布 ${ok}、推估 ${j.events.length - ok}），更新於 ${j.updated_at}`);
