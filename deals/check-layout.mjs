// 版面檢查：用各種比例的模擬照片與航空公司標誌，在多種螢幕寬度下量測有沒有沒對齊、跑版、超出畫面。
// 用法：node deals/check-layout.mjs [截圖資料夾]
// 模擬資料只在這支檢查程式裡使用，不會出現在正式網頁上。
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const DIR = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = process.argv[2] || null;

const today = new Date(Date.now() + 8 * 3600e3);
const day = (n) => { const d = new Date(today); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const row = (o, d, oa, da, dep, ret, price, tr, rtr, airline) => ({
  origin: o, destination: d, origin_airport: oa, destination_airport: da, price, airline,
  departure_at: dep + "T08:00:00+08:00", return_at: ret ? ret + "T18:00:00+09:00" : undefined,
  transfers: tr, return_transfers: ret ? rtr : undefined,
});
const MAIN = { updated_at: new Date().toISOString(), rows: [
  row("TPE","TYO","TPE","NRT",day(10),day(14),6890,0,0,"IT"),
  row("TPE","OSA","TPE","KIX",day(12),day(16),5980,0,0,"MM"),
  ...Array.from({ length: 24 }, (_, i) => row("TPE","OSA","TPE","KIX",day(13 + i),day(17 + i),6100 + i * 137,i % 3 ? 0 : 1,0,["MM","IT","JX","CI"][i % 4])),
  row("KHH","OKA","KHH","OKA",day(13),day(16),4590,0,0,"IT"),
  row("TPE","SEL","TPE","ICN",day(14),day(18),6100,0,0,"TW"),
  row("TPE","BKK","TPE","DMK",day(15),day(22),7350,1,1,"FD"),
  row("TPE","PQC","TPE","PQC",day(16),day(30),4551,0,0,"9G"),        // 標誌載不到 → 顯示代碼
  row("RMQ","DAD","RMQ","DAD",day(17),day(22),5200,0,0,"VJ"),
  row("TPE","SHA","TPE","PVG",day(18),day(21),3999,0,0,"MU"),
  row("TPE","HKG","TPE","HKG",day(19),day(22),3500,0,0,"UO"),
  row("TPE","CTU","TPE","TFU",day(20),day(25),8800,1,1,"3U"),
  row("TPE","CJU","TPE","CJU",day(21),day(26),4387,0,0,"7C"),
  row("TPE","VDO","TPE","VDO",day(22),day(27),9900,1,0,"QQ"),        // 不在名單的航空公司
  row("TPE","FUK","TPE","FUK",day(15),null,2399,0,0,"IT"),
  row("TPE","CJU","TPE","CJU","2027-02-04","2027-02-09",8900,0,0,"KE"),
  // 五位數價格（最寬的數字）：普吉島只有一萬多的票
  row("TPE","HKT","TPE","HKT",day(11),day(16),12845,1,1,"TG"), row("TPE","HKT","TPE","HKT",day(12),day(17),13280,1,1,"TG"),
  // 說走就走：不管今天星期幾，都放幾張近 3 週週五出發、週日回來的票
  ...[0, 1, 2].flatMap(w => [["FUK", 3999], ["OKA", 4299], ["HKG", 3199]].map(([d, p], i) => {
    const fri = day(((5 - today.getUTCDay() + 7) % 7 || 7) + 7 * w); const sun = new Date(fri); sun.setUTCDate(sun.getUTCDate() + 2);
    return row("TPE", d, "TPE", d, fri, sun.toISOString().slice(0, 10), p + w * 50 + i, 0, 0, "IT");
  })),
] };
const FSC = { updated_at: new Date().toISOString(), part: "fsc", rows: [
  row("TPE","HKG","TPE","HKG",day(18),day(21),5111,0,0,"CX"),
  row("TPE","SHA","TSA","SHA",day(25),day(29),6333,0,0,"CI"),
  row("TPE","BJS","TPE","PEK",day(26),day(30),7444,0,0,"CA"),
  row("TPE","TYO","TPE","NRT",day(27),day(31),8555,0,0,"JX"),
  row("TPE","SEL","TPE","ICN",day(28),day(32),7777,0,0,"KE"),
] };
const PICKS = { items: [{ origin:"TPE", destination:"OSA", departDate:day(12), returnDate:day(16), price:5980, direct:true,
  airline:"MM", checkedAt:new Date().toISOString(), note:"週末出發，大阪直飛不到六千" }] };
const HOTELS = { updated_at: new Date().toISOString(), items: [
  { city:"東京", country:"JP", name:"淺草站前一間名字很長很長很長的精品設計酒店（測試換行）", area:"淺草站步行 3 分鐘", rating:8.6,
    pricePerNight:2450, checkin:day(10), checkout:day(14), url:"https://tw.trip.com/hotels/detail/?hotelId=1" },
  { city:"曼谷", country:"TH", name:"測試酒店 B", area:"暹羅", rating:8.2, pricePerNight:1350, url:"https://tw.trip.com/hotels/detail/?hotelId=2" },
] };

// 模擬照片：各種比例輪流（直式、橫式、超寬、正方形），其中一個條目故意沒有照片
const SHAPES = [[600, 900], [1600, 900], [2000, 500], [800, 800], [1280, 853]];
const NO_PHOTO = "Mount Daisen";
function svg(w, h, label, bg) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="100%" height="100%" fill="${bg}"/><rect x="4" y="4" width="${w - 8}" height="${h - 8}" fill="none" stroke="#fff" stroke-width="8"/>
  <text x="50%" y="50%" font-size="${Math.min(w, h) / 8}" fill="#fff" text-anchor="middle" dominant-baseline="middle">${label}</text></svg>`;
}

const server = http.createServer((req, res) => {
  const p = path.join(DIR, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html"));
  if (!p.startsWith(DIR) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": p.endsWith(".html") ? "text/html; charset=utf-8" : "application/json" });
  fs.createReadStream(p).pipe(res);
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}/`;

// 本機字型：@fontsource 的 Plus Jakarta Sans、Noto Sans TC（npm pack 解開後的 package 資料夾）。
// 位置：環境變數 HOWTRAVLE_FONTS（裡面要有 pj/ 和 noto/），預設找 repo 根目錄的 .work/fonts
const FONT_ROOT = process.env.HOWTRAVLE_FONTS || path.join(DIR, "..", ".work", "fonts");
// 每個字型資料夾可以是 pj/package/*.css（npm pack 解開的樣子）或直接 pj/*.css
const fontDir = (n) => [path.join(FONT_ROOT, n, "package"), path.join(FONT_ROOT, n)].find(d => fs.existsSync(path.join(d, "400.css"))) || path.join(FONT_ROOT, n);
const FONT_DIRS = { pj: fontDir("pj"), noto: fontDir("noto") };
function fontCss(tag, weights) {
  return weights.map(w => { const f = path.join(FONT_DIRS[tag], `${w}.css`); return fs.existsSync(f) ? fs.readFileSync(f, "utf8").replace(/url\(\.\/files\//g, `url(https://fonts.local/${tag}/files/`) : ""; }).join("\n");
}
const FONT_CSS = fontCss("pj", [400, 500, 600, 700, 800]) + fontCss("noto", [400, 500, 700, 900]);
const REAL_FONTS = FONT_CSS.includes("Plus Jakarta Sans");
console.log(REAL_FONTS ? "字型：用正式網站的 Plus Jakarta Sans／Noto Sans TC 量" : "⚠️ 找不到本機字型，用系統字型量（數字寬度可能跟正式網站不同）");
// 網頁向維基百科要的照片寬度（只能是標準寬度，否則正式網站常常被拒絕）
const askedSizes = new Set();
const STD_SIZES = new Set(["500", "960", "1280", "1920"]);
let failedOnce = new Set();
async function setup(page) {
  // 一進來會自動打開「航線」設定；量版面時先不要（設定面板另外量）
  await page.addInitScript(() => { try { sessionStorage.setItem("howtravle_autoset_v1", "1"); } catch(e) {} });
  await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json",
    body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MAIN) }));
  await page.route("**/picks.json", r => r.fulfill({ contentType: "application/json", body: JSON.stringify(PICKS) }));
  await page.route("**/hotels.json", r => r.fulfill({ contentType: "application/json", body: JSON.stringify(HOTELS) }));
  // 字型：有本機字型檔就用跟正式網站一樣的字型量（數字比較寬，才量得出會不會擠）；沒有就用系統字型並提醒
  await page.route("https://fonts.googleapis.com/**", r => r.fulfill({ contentType: "text/css", body: FONT_CSS }));
  await page.route("https://fonts.gstatic.com/**", r => r.abort());
  await page.route("https://fonts.local/**", r => {
    const u = new URL(r.request().url()), [tag, ...rest] = u.pathname.slice(1).split("/");
    const p = path.join(FONT_DIRS[tag] || "/nonexistent", ...rest);
    if (!fs.existsSync(p)) return r.fulfill({ status: 404, body: "" });
    r.fulfill({ contentType: "font/woff2", body: fs.readFileSync(p) });
  });
  await page.route("https://en.wikipedia.org/w/api.php**", r => {
    const u = new URL(r.request().url());
    const titles = u.searchParams.get("titles").split("|");
    const size = u.searchParams.get("pithumbsize");
    askedSizes.add(size);
    const pages = titles.map((t, i) => {
      if (t === NO_PHOTO) return { title: t };
      const [w, h] = SHAPES[(t.length + i) % SHAPES.length];
      return { title: t, thumbnail: { source: `https://img.mock/${encodeURIComponent(t)}/${w}x${h}.svg?s=${size}`, width: w, height: h } };
    });
    r.fulfill({ contentType: "application/json", body: JSON.stringify({ query: { pages } }) });
  });
  await page.route("https://commons.wikimedia.org/wiki/Special:FilePath/**", r => {
    askedSizes.add(new URL(r.request().url()).searchParams.get("width"));
    r.fulfill({ contentType: "image/svg+xml", body: svg(2400, 900, "panorama", "#7c3aed") }); });
  await page.route("https://img.mock/**", r => {
    // 富士山（日本磚塊）的照片第一次故意失敗（像維基百科太忙），網頁要自己再試一次
    const u0 = r.request().url();
    if (u0.includes("Tokyo%20Tower") && !u0.includes("r=1") && !failedOnce.has(u0)) { failedOnce.add(u0); return r.fulfill({ status: 429, body: "" }); }
    const m = r.request().url().match(/\/(\d+)x(\d+)\.svg/);
    r.fulfill({ contentType: "image/svg+xml", body: svg(+m[1], +m[2], `${m[1]}x${m[2]}`, "#3b6ea5") });
  });
  // 航空公司標誌：一般是寬版；9G 兩個來源都失敗 → 要顯示代碼；MM 是很高的直式標誌
  await page.route("https://pics.avs.io/**", r => {
    const code = r.request().url().match(/\/([A-Z0-9]{2,3})\.png/)[1];
    if (code === "9G" || code === "QQ") return r.fulfill({ status: 404, body: "" });
    const [w, h] = code === "MM" ? [60, 120] : [288, 96];
    r.fulfill({ contentType: "image/svg+xml", body: svg(w, h, code, "#e11d48") });
  });
  await page.route("https://img.wway.io/**", r => r.fulfill({ status: 404, body: "" }));
}

// 文字對比：純色底上的字，小字至少 4.5:1、大字至少 3:1（照片、大圖、雷達區塊上的字不算）。
// 透明度會算進去；區塊標題上方的英文小字（::before）也量。root＝要量的範圍
async function contrast(page, root = "body", skipSheet = true) {
  return page.evaluate(([root, skipSheet]) => {
    const out = [], seen = new Set();
    const rgb = (c) => { const m = c.match(/[\d.]+/g); return m ? m.map(Number) : [0, 0, 0, 1]; };
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e);
      if (cs.backgroundImage !== "none") return null; const c = rgb(cs.backgroundColor); if ((c[3] ?? 1) > 0.95) return c; } return [255, 255, 255, 1]; };
    const opacityOf = (el) => { let o = 1; for (let e = el; e; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity); return o; };
    const test = (el, cs, label) => {
      const bg = bgOf(el); if (!bg) return;
      const op = opacityOf(el); if (op === 0) return;
      const fg = rgb(cs.color), a = (fg[3] ?? 1) * op;
      const mix = fg.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a));
      const L1 = lum(mix), L2 = lum(bg), ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight) >= 700, large = size >= 24 || (bold && size >= 18.66);
      if (ratio < (large ? 3 : 4.5)) { const k = label + "|" + cs.color; if (!seen.has(k)) { seen.add(k); out.push(`文字對比不足 ${ratio.toFixed(2)}：${label}`); } }
    };
    for (const el of document.querySelector(root).querySelectorAll("*")) {
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
      if (el.closest(".ph, .hero, .band, .sh-head, .slot, svg, .toast, .sr-only") || (skipSheet && el.closest("#sheet"))) continue;
      // 限時動態那排靠邊、被切掉一大半的圈圈故意變淡（提示還能滑），字本來就被切到，不量
      const cutTile = el.closest(".stories .tile"); if (cutTile && cutTile.style.opacity) continue;
      if ([...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) test(el, getComputedStyle(el), `「${el.textContent.trim().slice(0, 14)}」(${el.className || el.tagName})`);
      if (el.matches("h2.sec[data-eb]")) test(el, getComputedStyle(el, "::before"), `標題英文小字 ${el.dataset.eb}`);
    }
    return out;
  }, [root, skipSheet]);
}

// 選條件都在「設定」面板裡：沒打開就先打開，點完關掉（關掉才點得到後面的卡片）
async function setClick(page, sel) {
  if (!(await page.isVisible("#setSheet"))) { await page.click("#openSet"); await page.waitForSelector("#setSheet:not(.hidden)"); }
  await page.click(sel);
  await page.keyboard.press("Escape");
  await page.waitForSelector("#setSheet", { state: "hidden" }).catch(() => {});
}

// 在頁面裡量測
async function measure(page) {
  return page.evaluate(() => {
    const out = [];
    const R = (el) => el.getBoundingClientRect();
    const vis = (el) => { const r = R(el); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
    const near = (a, b, t = 1.01) => Math.abs(a - b) <= t;
    const W = document.documentElement.clientWidth;

    if (/\$\{|undefined|NaN|\[object/.test(document.body.innerText)) out.push("畫面上出現程式碼殘字（${、undefined、NaN）");
    if (document.documentElement.scrollWidth > W + 1) out.push(`整頁出現橫向捲軸：內容寬 ${document.documentElement.scrollWidth} > 畫面 ${W}`);

    // 1. 照片要剛好填滿照片框
    for (const img of document.querySelectorAll(".ph img.bgimg.ok")) {
      if (!vis(img.parentElement)) continue;
      // 用未放大前的尺寸量（大圖有刻意的慢慢放大效果）
      const pe = img.parentElement;
      if (img.offsetLeft !== 0 || img.offsetTop !== 0 || Math.abs(img.offsetWidth - pe.clientWidth) > 1 || Math.abs(img.offsetHeight - pe.clientHeight) > 1)
        out.push(`照片沒填滿框：${img.alt}（照片 ${img.offsetWidth}x${img.offsetHeight}，框 ${pe.clientWidth}x${pe.clientHeight}）`);
      if (getComputedStyle(img).objectFit !== "cover") out.push(`照片不是 cover：${img.alt}`);
    }
    // 2. 卡片照片框比例一致（機票卡＝IG 貼文 1:1、酒店城市卡 1:1）
    for (const ph of document.querySelectorAll(".card .ph")) {
      if (!vis(ph)) continue;
      const r = R(ph), want = ph.closest(".card.hc, .card.ig") ? 1 : 1.6;
      if (Math.abs(r.width / r.height - want) > 0.02) out.push(`卡片照片比例不對：${(r.width / r.height).toFixed(2)}（應為 ${want.toFixed(2)}）`);
    }
    // 3. 航空公司標誌：框大小一致、圖在框內、跟文字垂直置中
    for (const lg of document.querySelectorAll(".card .logo")) {
      if (!vis(lg)) continue;
      const r = R(lg), big = !!lg.closest(".ig-head");
      if (r.width > (big ? 76.5 : 60.5) || !near(r.height, big ? 26 : 20)) out.push(`標誌框大小不對：${r.width}x${r.height}`);
      if (big) { const nm = lg.parentElement.querySelector(".ig-name"); if (nm) { const a = R(nm); if (Math.abs((r.top + r.bottom) / 2 - (a.top + a.bottom) / 2) > 3) out.push(`IG 抬頭的標誌跟航空公司名字沒有垂直置中：${nm.textContent}`); } }
      const inner = lg.firstElementChild;
      if (inner) {
        const i = R(inner);
        if (i.left < r.left - 1 || i.right > r.right + 1 || i.top < r.top - 1 || i.bottom > r.bottom + 1)
          out.push(`標誌超出框：${inner.alt || inner.textContent}`);
      }
      const an = lg.parentElement.querySelector(".an");
      if (an) {
        const a = R(an);
        if (Math.abs((r.top + r.bottom) / 2 - (a.top + a.bottom) / 2) > 2) out.push(`標誌跟航空公司名稱沒有垂直置中：${an.textContent}`);
      }
    }
    // 4. 同一列卡片：上緣、高度、照片底部、價格要對齊
    for (const grid of document.querySelectorAll(".grid")) {
      const cards = [...grid.children].filter(c => c.classList.contains("card") && vis(c));
      const rows = {};
      for (const c of cards) (rows[Math.round(R(c).top)] ||= []).push(c);
      for (const [top, cs] of Object.entries(rows)) {
        if (cs.length < 2) continue;
        const hs = cs.map(c => R(c).height), bs = cs.map(c => R(c.querySelector(".cb, .ig-acts")).top);
        const phs = cs.map(c => R(c.querySelector(".ph")).bottom);
        if (Math.max(...hs) - Math.min(...hs) > 1) out.push(`同一列卡片高度不一（top=${top}）：${hs.map(h => h.toFixed(0)).join("/")}`);
        if (Math.max(...bs) - Math.min(...bs) > 1) out.push(`同一列卡片文字區沒對齊（top=${top}）`);
        if (Math.max(...phs) - Math.min(...phs) > 1) out.push(`同一列照片底部沒對齊（top=${top}）`);
      }
      // 卡片左右邊界要貼齊格線
      const lefts = new Set(cards.map(c => Math.round(R(c).left)));
      const gridR = R(grid);
      for (const c of cards) { const r = R(c); if (r.right > gridR.right + 1 || r.left < gridR.left - 1) out.push("卡片超出格線"); }
      const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length;
      if (cards.length && lefts.size > cols) out.push(`卡片左邊界有 ${lefts.size} 種位置，但只有 ${cols} 欄（欄位沒對齊）`);
    }
    // 5. 精簡卡片：日期列、航空公司列在同一排卡片裡上緣對齊；收藏愛心在照片右上角、不壓到標籤
    for (const grid of document.querySelectorAll(".grid")) {
      const cards = [...grid.children].filter(c => c.classList.contains("card") && vis(c) && c.querySelector(".when"));
      const rows = {};
      for (const c of cards) (rows[Math.round(R(c).top)] ||= []).push(c);
      for (const cs of Object.values(rows)) {
        if (cs.length < 2) continue;
        for (const [sel, name] of [[".top-row", "城市價格列"], [".air", "航空公司列"], [".when", "日期列"]]) {
          const v = cs.map(c => R(c.querySelector(sel)).top);
          if (Math.max(...v) - Math.min(...v) > 1) out.push(`同一排卡片的${name}沒對齊`);
        }
      }
    }
    for (const grid of document.querySelectorAll(".grid")) {
      const cards = [...grid.children].filter(c => c.classList.contains("ig") && vis(c));
      const rows = {};
      for (const c of cards) (rows[Math.round(R(c).top)] ||= []).push(c);
      for (const cs of Object.values(rows)) {
        if (cs.length < 2) continue;
        for (const [sel, name] of [[".ig-head", "IG 抬頭"], [".ig-acts", "愛心那排"], [".ig-likes", "行李天數那排"], [".ig-cap", "文案"]]) {
          const v = cs.map(c => R(c.querySelector(sel)).top);
          if (Math.max(...v) - Math.min(...v) > 1) out.push(`同一排 IG 卡片的${name}沒對齊`);
        }
      }
    }
    // 「NT$」和後面的數字不能疊在一起
    for (const e of document.querySelectorAll(".cur")) {
      const nx = e.nextSibling; if (!vis(e) || !nx || !nx.textContent.trim()) continue;
      const r = document.createRange(); r.selectNodeContents(nx);
      if (r.getBoundingClientRect().left < R(e).right - 1) { out.push(`「NT$」跟數字疊在一起：${(e.parentElement.className || e.parentElement.parentElement.className)}`); break; }
    }
    for (const c of document.querySelectorAll(".card.ig")) {
      if (!vis(c)) continue;
      const acts = c.querySelector(".ig-acts"), fv = acts && acts.querySelector(".fav-btn"), ph = R(c.querySelector(".ig-ph")), cr = R(c);
      if (fv && Math.abs(R(fv).left - R(acts).left) > 12) out.push("IG 卡片的愛心不在愛心那排最左邊");
      if (c.closest(".grid.wide") && innerWidth >= 760) { // 電腦版精選只有 1～2 張：照片在左邊、上下左貼齊卡片，文字在右邊
        if (Math.abs(ph.left - cr.left) > 1.5 || Math.abs(ph.top - cr.top) > 1.5 || Math.abs(ph.bottom - cr.bottom) > 1.5) out.push("橫排精選的照片沒有貼齊卡片");
        if (R(c.querySelector(".ig-cap")).left < ph.right || R(c.querySelector(".ig-head")).left < ph.right || R(acts).left < ph.right) out.push("橫排精選的文字跟照片疊在一起");
      } else if (Math.abs(ph.left - cr.left) > 1.5 || Math.abs(ph.right - cr.right) > 1.5) out.push("IG 照片沒有跟貼文框一樣寬");
      const dots = c.querySelectorAll(".ig-dots i").length, sl = c.querySelectorAll(".ig-sl").length;
      if (sl > 1 && dots !== sl) out.push(`IG 圓點數（${dots}）跟照片張數（${sl}）不一樣`);
      for (const t of c.querySelectorAll(".ig-tag, .ig-cnt, .badge")) { const r = R(t); if (!t.closest(".ig-sl:not(:first-child)") && (r.left < ph.left - 1 || r.right > ph.right + 1)) out.push(`IG 照片上的字超出照片：${t.textContent.trim().slice(0, 10)}`); }
    }
    for (const fb of document.querySelectorAll(".card:not(.ig) .fav-btn")) {
      if (!vis(fb)) continue;
      const card = fb.closest(".card"), ph = R(card.querySelector(".ph")), r = R(fb), bd = card.querySelector(".badges");
      if (r.top < ph.top || r.bottom > ph.bottom || r.right > ph.right || r.left < ph.left + ph.width / 2) out.push("收藏愛心不在照片右上角");
      if (bd && bd.children.length) { const b = R(bd.lastElementChild); if (b.right > r.left - 2 && b.bottom > r.top && b.top < r.bottom) out.push("照片上的標籤壓到收藏愛心"); }
    }
    // 幫我選的結果：關閉鈕不能蓋到標題、小字；按鈕一排放得下
    const win = document.querySelector("#sheet:not(.hidden) .win");
    if (win) {
      const x = R(document.querySelector("#sheet .sheet-x"));
      for (const el of win.querySelectorAll(".win-in h3, .win .eyebrow, .win-sub")) { const r = R(el);
        if (r.left < x.right && r.right > x.left && r.top < x.bottom && r.bottom > x.top) out.push(`幫我選的關閉鈕蓋到「${el.textContent.trim().slice(0, 10)}」`); }
      const bs = [...document.querySelectorAll("#sheet .sh-actions .btn2")].map(R);
      if (bs.length && Math.max(...bs.map(b => b.top)) - Math.min(...bs.map(b => b.top)) > 1) out.push("幫我選的按鈕擠成兩排");
    }
    // 點擊位置：點照片上的標籤要去訂票（整張卡片的連結）；點愛心、「N 組日期」要點到它們自己
    const sheetOpen = !document.querySelector("#sheet").classList.contains("hidden");
    const barBottom = document.querySelector(".tabbar").getBoundingClientRect().bottom;
    const hitIs = (el, sel) => { const r = R(el); const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
      if (y < barBottom + 2 || y > innerHeight - 2) return true;               // 被上方分頁列擋住或在畫面外：不算
      if (sheetOpen !== !!el.closest("#sheet")) return true;                    // 面板打開時只看面板裡的
      const top = document.elementFromPoint(x, y); return !!(top && top.closest(sel)); };
    for (const b of document.querySelectorAll(".card .badge")) if (vis(b) && !hitIs(b, ".card-link, .ig-ph")) out.push("點照片上的標籤不會去訂票");
    for (const b of document.querySelectorAll(".card .fav-btn")) if (vis(b) && !hitIs(b, ".fav-btn")) out.push("愛心被蓋住點不到");
    for (const b of document.querySelectorAll(".card .more-d")) if (vis(b) && !hitIs(b, ".more-d")) out.push("「N 組日期」被蓋住點不到");
    for (const b of document.querySelectorAll(".card .cty")) if (vis(b) && !hitIs(b, ".card-link, .ig-cap")) out.push("點城市名稱不會去訂票");
    for (const b of document.querySelectorAll(".card .ig-link, .card .ig-act, .card .ig-nav")) if (vis(b) && getComputedStyle(b).display !== "none" && !hitIs(b, ".ig-link, .ig-act, .ig-nav")) out.push(`IG 卡片的按鈕或連結被蓋住點不到：${b.className}`);
    // 其他熱門航線（文字列）：高度一樣、文字不超出
    const rrows = [...document.querySelectorAll(".rrow")].filter(vis);
    if (rrows.length) { const hs = rrows.map(e => Math.round(R(e).height)); if (Math.max(...hs) - Math.min(...hs) > 1) out.push("熱門航線列高度不一"); }
    // 5b. 城市名稱和價格在同一行：不重疊、價格不超出卡片
    for (const t of document.querySelectorAll(".top-row")) {
      if (!vis(t)) continue;
      const c = t.querySelector(".cty"), p = t.querySelector(".price"), card = R(t.closest(".card"));
      if (c && p) { const a = R(c), b = R(p); if (a.right > b.left + 1) out.push(`城市名稱壓到價格：${c.textContent}`); if (b.right > card.right + 1) out.push("價格超出卡片"); }
    }
    // 6. 文字被截斷或撐破
    for (const sel of [".ig-name", ".ig-sub", ".ig-likes .dm", ".ig-cnt", ".ig-price", ".cap .city", ".air .an", ".cty", ".hc-fly span", ".t-kid .m", ".t-kid .p", ".pr-end b", ".pf-p strong", ".pf-d", ".price", ".when b", ".when .dm", ".more-d", ".tile .t b", ".tile .t span", ".month .p", ".month .m", ".tabs button", ".hero h2", ".badge", ".mini .md", ".mini .mp strong", ".tk-end b", ".tk-p strong", ".mini .ms", ".mini .mc", ".pbadge", ".chip", ".clear-c", ".rrow .rr-c", ".rrow .rr-go", ".win-in h3", ".win .eyebrow", ".win-sub", ".btn2"]) {
      for (const el of document.querySelectorAll(sel)) {
        if (!vis(el)) continue;
        const s3 = el.closest(".s3d"); if (s3 && s3.style.transform) continue; // 3D 轉到旁邊的輪播卡片不量
        if (el.scrollWidth > el.clientWidth + 1) out.push(`文字被截斷：${sel}「${el.textContent.trim().slice(0, 20)}」`);
        const p = el.closest(".card,.tile,.slide,.tabs,.month,.mini,.rrow,.win");
        if (p) { const a = R(el), b = R(p); if (a.right > b.right + 1 || a.left < b.left - 1) out.push(`文字超出外框：${sel}「${el.textContent.trim().slice(0, 20)}」`); }
      }
    }
    // 7. 照片上的標籤要在照片裡；整張卡片可點的連結要蓋住整張卡
    for (const ph of document.querySelectorAll(".card .ph")) {
      if (!vis(ph)) continue;
      const b = ph.querySelector(".badges"), r = R(ph);
      if (b && b.children.length) { const br = R(b.lastElementChild); if (br.right > r.right || br.bottom > r.bottom) out.push("照片上的標籤超出照片"); }
    }
    for (const card of document.querySelectorAll(".card.ig")) {
      if (!vis(card)) continue;
      if (!card.querySelector(".ig-ph[data-route], .ig-ph[role]") && !card.querySelector(".ig-cap .ig-link")) out.push("IG 卡片的照片點了沒有反應");
      if (!card.querySelector(".ig-cap .ig-link[href*='trip.com']")) out.push("IG 卡片沒有機票傳送門");
    }
    for (const card of document.querySelectorAll(".card:not(.ig)")) {
      if (!vis(card)) continue;
      const l = card.querySelector(":scope > .card-link");
      if (!l) { out.push("卡片沒有整張可點的連結"); continue; }
      const a = R(l), c = R(card);
      if (Math.abs(a.width - c.width) > 1 || Math.abs(a.height - c.height) > 1) out.push("整張可點的連結沒有蓋住整張卡片");
    }
    // 8. 大圖：單張時跟大圖框同寬、框左右留邊；3D 卡片輪播（.cf）時每張一樣寬、停住的那張在正中間且左右露出隔壁卡片
    for (const s of document.querySelectorAll(".slide")) {
      if (s.closest("section.hidden")) continue;
      const hero = s.closest(".hero"), hr = R(hero);
      const s3 = s.querySelector(".s3d"); if (s3 && s3.style.transform) continue; // 轉到旁邊的卡片（3D 角度）不量
      const r = R(s);
      if (hero.classList.contains("cf")) {
        const w0 = hero.querySelector(".slide").offsetWidth;
        if (Math.abs(s.offsetWidth - w0) > 1) out.push(`輪播卡片寬度不一：${s.offsetWidth} vs ${w0}`);
        if (Math.abs((r.left - hr.left) - (hr.right - r.right)) > 2) out.push(`停住的輪播卡片沒有在正中間（左 ${Math.round(r.left - hr.left)}，右 ${Math.round(hr.right - r.right)}）`);
        if (r.left - hr.left < 14) out.push(`輪播卡片旁邊沒露出隔壁那張（只剩 ${Math.round(r.left - hr.left)}px）`);
        // 隔壁那張（3D 轉過去的）要露出一點邊，但不能蓋到中間這張
        const nx = s.nextElementSibling && s.nextElementSibling.querySelector(".s3d");
        if (nx && nx.style.transform) { const n = R(nx);
          if (n.left < r.right + 2) out.push(`隔壁的輪播卡片蓋到中間那張（${Math.round(n.left)} < ${Math.round(r.right)}）`);
          if (n.left > hr.right - 6) out.push(`隔壁的輪播卡片完全看不到（左邊在 ${Math.round(n.left)}，畫面寬 ${Math.round(hr.right)}）`); }
      } else {
        if (!near(r.width, hr.width, 1.5)) out.push(`輪播圖寬度 ${r.width} ≠ 大圖框 ${hr.width}`);
        if (hr.left < 15 || hr.right > W - 15) out.push(`大圖框沒有留邊（${hr.left}–${hr.right} / ${W}）`);
      }
      for (const el of s.querySelectorAll(".in > .wrap")) { const a = R(el); if (a.bottom > r.bottom + 1 || a.top < r.top - 1) out.push("輪播文字超出圖片"); }
      const cta = s.querySelector(".hero-cta"); if (cta) { const a = R(cta); if (a.right > r.right + 1 || a.left < r.left - 1) out.push("輪播按鈕超出圖片"); }
    }
    // 登機證卡片：在大圖裡、缺口對準撕線、日期和價格不重疊、代碼不壓到中間的飛機
    for (const ps of document.querySelectorAll("#hero .pass, #hotelHero .pass, #sheet .win .pass")) {
      if (!vis(ps)) continue; // 酒店分頁時大圖藏起來
      const host = ps.closest(".s3d"); if (host && host.style.transform) continue; // 3D 轉到旁邊的不量
      const sl = R(ps.closest(".slide, .win")), r = R(ps), isKey = ps.classList.contains("key");
      if (r.left < sl.left - 1 || r.right > sl.right + 1 || r.bottom > sl.bottom + 1) out.push("登機證卡片超出大圖");
      const route = R(ps.querySelector(".pass-route")), tear = parseFloat(getComputedStyle(ps).getPropertyValue("--tear"));
      if (Math.abs(route.height - tear) > 1.5) out.push(`登機證缺口沒對準撕線（${route.height} vs ${tear}）`);
      const d = R(ps.querySelector(".pf-d")), p = R(ps.querySelector(".pf-p"));
      if (d.right > p.left - 4) out.push("登機證的日期壓到價格");
      if (!isKey) { const ends = ps.querySelectorAll(".pr-end"), mid = R(ps.querySelector(".pr-plane"));
        if (R(ends[0]).right > mid.left || R(ends[1]).left < mid.right) out.push("登機證的機場代碼壓到飛機"); }
      // 酒店照片上的價格標不能超出照片
    }
    for (const b of document.querySelectorAll(".pbadge")) { if (!vis(b)) continue; const r = R(b), ph = R(b.closest(".ph"));
      if (r.right > ph.right - 4 || r.bottom > ph.bottom) out.push("酒店價格標超出照片");
    }
    // 輪播圓點不能壓到小標或登機證（3D 輪播時圓點在卡片下面）
    { const d = document.querySelector("#hero .hero-dots"), s0 = document.querySelector("#hero .slide");
      if (d && s0 && vis(d)) { const a = R(d); for (const el of s0.querySelectorAll(".eyebrow, .pass")) { const b = R(el);
        if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) out.push(`輪播圓點壓到${el.classList.contains("pass") ? "登機證" : "小標"}`); } } }
    const dots = document.querySelector(".hero-dots"), heroCta = document.querySelector("#hero .slide .hero-cta");
    if (dots && heroCta && vis(heroCta)) { const a = R(dots), b = R(heroCta); if (!(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom)) out.push("輪播圓點壓到按鈕"); }
    // 9. 地區磚塊、月份按鈕大小一致
    for (const [sel, name] of [["#tiles .tile", "限時動態"], ["#favList .mini", "收藏小卡"]]) {
      const els = [...document.querySelectorAll(sel)].filter(vis);
      const ws = els.map(e => Math.round(R(e).width)), hs = els.map(e => Math.round(R(e).height));
      if (els.length && (Math.max(...ws) - Math.min(...ws) > 1 || Math.max(...hs) - Math.min(...hs) > 1)) out.push(`${name}大小不一：${ws.join(",")} / ${hs.join(",")}`);
    }
    // 篩選面板：每排內容的左緣要對齊
    const ctl = [...document.querySelectorAll(".panel .pctl")].filter(vis).map(c => {
      const first = c.querySelector(".scroller > *, .row > *"); return first ? Math.round(R(first).left) : null; }).filter(v => v !== null);
    if (ctl.length && Math.max(...ctl) - Math.min(...ctl) > 1) out.push(`篩選面板各排左緣沒對齊：${ctl.join(",")}`);
    const panel = document.querySelector(".panel");
    if (panel && vis(panel)) for (const el of panel.querySelectorAll(".plbl:not(.sr-only)")) { const a = R(el), b = R(panel); if (a.left < b.left) out.push("篩選標籤超出面板"); }
    // 選機票：每排按鈕等寬、在框內；克萊茵藍的線剛好連到選到的那幾顆正中間
    for (const row of document.querySelectorAll(".tree .t-opts.t-lvl")) {
      if (!vis(row)) continue;
      const bs = [...row.children], ws = bs.map(b => Math.round(R(b).width)), rb = R(row);
      if (Math.max(...ws) - Math.min(...ws) > 1) out.push(`選機票同一排寬度不一：${ws.join(",")}`);
      for (const b of bs) { const r = R(b); if (r.left < rb.left - 1 || r.right > rb.right + 1 || r.right > W) out.push(`選機票按鈕超出：${b.textContent.trim()}`);
        if (b.scrollWidth > b.clientWidth + 1) out.push(`選機票按鈕文字被擠到：${b.textContent.trim()}`); }
    }
    const tree = document.querySelector(".tree"), svg = tree && tree.querySelector(".t-path");
    if (tree && vis(tree) && svg && svg.dataset.pts) {
      const T = R(tree), pts = JSON.parse(svg.dataset.pts);
      ["#airType", "#tripType", "#origin", "#countries", "#months"].forEach((q, i) => [...tree.querySelectorAll(`${q} button[aria-pressed="true"]`)].forEach((b, k) => {
        const r = R(b), cx = r.left - T.left + r.width / 2;
        if (!pts[i] || Math.abs(cx - pts[i][k]) > 1.5) out.push(`選機票的線沒有連到選到的按鈕正中間（第 ${i + 1} 排：${Math.round(cx)} vs ${pts[i] && pts[i][k]}）`); }));
    }
    for (const q of document.querySelectorAll(".tree .t-lab")) { if (!vis(q)) continue; const r = R(q), h = R(q.closest(".sheet-panel"));
      if (r.left < h.left || r.right > h.right - 4) out.push(`選機票的問題文字超出卡片：${q.textContent}`); }
    // 10. 分頁按鈕等寬
    const tabs = [...document.querySelectorAll(".tabs button")].map(b => Math.round(R(b).width));
    if (Math.max(...tabs) - Math.min(...tabs) > 1) out.push(`分頁按鈕寬度不一：${tabs.join(",")}`);
    // 11. 篩選列每顆按鈕高度一致、垂直置中
    for (const sc of [...document.querySelectorAll(".scroller, .quick")].filter(e => getComputedStyle(e).display === "flex")) {
      const bs = [...sc.children].filter(vis);
      const tops = bs.map(b => Math.round(R(b).top)), hs = bs.map(b => Math.round(R(b).height));
      // 會換行的那排（額外條件）：同一行的上緣要對齊、每行間距一樣，按鈕都在框內
      if (getComputedStyle(sc).flexWrap === "wrap") {
        const rows = [...new Set(tops)].sort((x, y) => x - y), scr = R(sc);
        const rowsOk = rows.every(t => tops.filter(x => Math.abs(x - t) <= 1).length > 0) && rows.length <= Math.ceil(bs.length / 1);
        if (!rowsOk || Math.max(...hs) - Math.min(...hs) > 1 || bs.some(b => R(b).right > scr.right + 1)) out.push(`#${sc.id} 按鈕沒對齊`);
        continue;
      }
      if (bs.length && (Math.max(...tops) - Math.min(...tops) > 1 || Math.max(...hs) - Math.min(...hs) > 1)) out.push(`#${sc.id} 按鈕沒對齊`);
    }
    return out;
  });
}

// 640、1000 是兩欄／三欄剛切換的寬度，最容易擠
const VIEWPORTS = [[320, 640], [360, 780], [390, 844], [640, 900], [768, 1024], [1000, 800], [1280, 900], [1440, 900]];
const all = [];
const browser = await chromium.launch();
try {
  for (const [w, h] of VIEWPORTS) {
    // 量版面時把動畫關掉（量到動畫中途的位置會誤判）；動畫另外在最後測
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: w < 700 ? 2 : 1, reducedMotion: "reduce" });
    page.on("pageerror", e => all.push(`[${w}] 網頁錯誤：${e.message}`));
    await setup(page);
    await page.goto(base);
    await page.waitForSelector("#flightList .card");
    await page.evaluate(() => document.fonts.ready);
    // 減少動態：連 ::after（品牌雷達點）都不能動
    const pingAnim = await page.$eval(".brand .ping", e => getComputedStyle(e, "::after").animationName);
    if (pingAnim !== "none") all.push(`[${w}] 減少動態時品牌雷達點還在動（${pingAnim}）`);
    // 先收藏兩條航線，讓「我收藏的航線」也一起量
    for (const b of (await page.$$("#flightList .card [data-fav]")).slice(0, 2)) await b.click();
    await page.waitForTimeout(200);
    // fsc＝便宜機票分頁勾「僅看傳統」（已經沒有傳統航空分頁）
    for (const tab of ["flights", "fsc", "hotels"]) {
      await page.click(`.tabs button[data-tab="${tab === "fsc" ? "flights" : tab}"]`);
      if (tab === "fsc") await setClick(page, '#airType button[data-v="fsc"]');
      // 捲動整頁讓延遲載入的照片都載入
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); } window.scrollTo(0, 0); });
      await page.waitForTimeout(700);
      const issues = [...await measure(page), ...await contrast(page)];
      issues.forEach(i => all.push(`[${w}px ${tab}] ${i}`));
      if (tab === "flights") {
        await page.waitForTimeout(1800); // 等第一次失敗後的重試
        // 只看畫面上看得到的（藏起來的分頁裡的照片要等打開才會載入）
        const tt = await page.$$eval('img.bgimg[alt="東京鐵塔"]', els => els.filter(e => !e.closest("section.hidden")).map(e => e.classList.contains("ok")));
        if (!tt.length || tt.some(x => !x)) all.push(`[${w}px] 東京鐵塔照片第一次失敗後沒有重試成功（${JSON.stringify(tt)}）`);
      }
      const ok = await page.$$eval(".bgimg.ok", els => els.filter(e => !e.closest("section.hidden")).length);
      const fb = await page.$$eval(".ph .fb", els => els.filter(e => !e.closest("section.hidden") && !e.parentElement.querySelector(".bgimg.ok")).length);
      const fbNames = await page.$$eval(".ph .fb", els => els.filter(e => !e.closest("section.hidden") && !e.parentElement.querySelector(".bgimg.ok")).map(e => e.textContent));
      console.log(`[${w}px ${tab}] 照片載入 ${ok} 張、使用漸層底 ${fb} 個${fb ? "（" + fbNames.join("、") + "）" : ""}、問題 ${issues.length} 個`);
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `layout-${w}-${tab}.png`), fullPage: true });
      if (tab === "fsc") await setClick(page, '#airType button[data-v="all"]');
    }
    // 便宜票雷達：標籤不重疊、不超出、點了要開價格日曆
    await page.click('.tabs button[data-tab="flights"]');
    const radar = await page.evaluate(() => {
      const out = [], svg = document.querySelector("#radar");
      if (!svg || document.querySelector("#radarSec").classList.contains("hidden")) return { out: ["雷達沒有顯示"], n: 0, labels: 0 };
      const sb = svg.getBoundingClientRect();
      const ts = [...svg.querySelectorAll(".pt text, .region, .home text, .ring-l")].map(t => ({ t: t.textContent, b: t.getBoundingClientRect() }));
      for (const { t, b } of ts) if (b.left < sb.left - 1 || b.right > sb.right + 1 || b.top < sb.top - 1 || b.bottom > sb.bottom + 1) out.push(`雷達標籤超出：${t}`);
      for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
        const a = ts[i].b, c = ts[j].b;
        if (a.left < c.right - 1 && a.right > c.left + 1 && a.top < c.bottom - 1 && a.bottom > c.top + 1) out.push(`雷達標籤重疊：${ts[i].t}／${ts[j].t}`);
      }
      // 每個點都要露出來（不能被標籤蓋住）
      const dots = [...svg.querySelectorAll(".pt .dot")].map(d => ({ d, b: d.getBoundingClientRect() }));
      for (const { d, b } of dots) for (const { t, b: tb } of ts)
        if (b.left < tb.right - 1 && b.right > tb.left + 1 && b.top < tb.bottom - 1 && b.bottom > tb.top + 1) out.push(`雷達的點被標籤蓋住：${d.parentElement.dataset.route}／${t}`);
      return { out, n: svg.querySelectorAll(".pt").length, labels: svg.querySelectorAll(".pt text").length };
    });
    radar.out.forEach(i => all.push(`[${w}px 雷達] ${i}`));
    // 雷達預算拉桿：在畫面內、文字不截斷；拉一半時一行說明不超出框
    const bud = await page.evaluate(() => {
      const out = [], R = (e) => e.getBoundingClientRect(), box = document.querySelector("#rbud");
      if (!box || box.classList.contains("hidden")) return ["沒有預算拉桿"];
      const inp = box.querySelector("input"); inp.value = String(Math.floor(Number(inp.max) / 2)); inp.dispatchEvent(new Event("input", { bubbles: true }));
      const b = R(box); if (b.left < 0 || b.right > document.documentElement.clientWidth) out.push("預算拉桿超出畫面");
      if (R(inp).height < 24) out.push("預算拉桿太小，手指不好拉");
      for (const el of box.querySelectorAll("label span, label b, .rbud-out")) { const a = R(el); if (a.right > b.right + 1 || a.left < b.left - 1) out.push(`預算文字超出：${el.textContent}`); }
      const lb = box.querySelector("label"); if (lb.scrollWidth > lb.clientWidth + 1) out.push("預算標題被擠到");
      inp.value = inp.max; inp.dispatchEvent(new Event("input", { bubbles: true }));
      return out;
    });
    bud.forEach(i => all.push(`[${w}px 雷達預算] ${i}`));
    console.log(`[${w}px] 雷達：${radar.n} 個城市，${radar.labels} 個有標籤`);
    if (SHOTS) await (await page.$("#radarSec")).screenshot({ path: path.join(SHOTS, `radar-${w}.png`) });
    await page.locator("#radar .pt").last().click(); // 最便宜的點畫在最上層
    if (!(await page.isVisible("#sheet"))) all.push(`[${w}px] 點雷達的點沒有打開價格日曆`);
    await page.keyboard.press("Escape");

    // 價格日曆面板
    let rb = await page.$("#flightList [data-route]");
    for (const m of await page.$$eval("#months button", bs => bs.map(b => b.dataset.v))) { if (rb) break; await setClick(page, `#months button[data-v="${m}"]`); rb = await page.$("#flightList [data-route]"); }
    if (!rb) all.push(`[${w}px] 找不到「看全部日期」`);
    else {
      await rb.click();
      await page.waitForSelector("#sheet:not(.hidden) .opt");
      await page.waitForTimeout(500);
      const sheetIssues = await page.evaluate(() => {
        const out = [], R = (e) => e.getBoundingClientRect();
        const panel = document.querySelector("#sheet .sheet-panel");
        if (panel.scrollWidth > panel.clientWidth + 1) out.push(`面板出現橫向捲動 ${panel.scrollWidth}>${panel.clientWidth}`);
        const pr = R(panel); if (pr.left < -1 || pr.right > document.documentElement.clientWidth + 1) out.push("面板超出畫面");
        for (const g of document.querySelectorAll(".cal-grid")) {
          const cells = [...g.children].filter(c => c.classList.contains("day"));
          const ws = new Set(cells.map(c => Math.round(R(c).width)));
          if (ws.size > 1) out.push(`日曆格子寬度不一：${[...ws].join(",")}`);
          const rows = {}; for (const c of cells) (rows[Math.round(R(c).top)] ||= []).push(Math.round(R(c).height));
          for (const hs of Object.values(rows)) if (Math.max(...hs) - Math.min(...hs) > 1) out.push("日曆同一列格子高度不一");
        }
        // 日曆每一天要在正確的星期欄（1 號對到那天的星期幾）
        for (const cal of document.querySelectorAll(".cal")) {
          const [y, m] = cal.querySelector("h4").textContent.match(/\d+/g).map(Number);
          const wds = [...cal.querySelectorAll(".wd")].map(w => Math.round(R(w).left));
          const days = [...cal.querySelectorAll(".day:not(.blank)")];
          for (const [i, d] of days.entries()) {
            const want = new Date(Date.UTC(y, m - 1, i + 1)).getUTCDay();
            if (Math.abs(Math.round(R(d).left) - wds[want]) > 1) { out.push(`日曆 ${m}/${i + 1} 不在星期${"日一二三四五六"[want]}那一欄`); break; }
          }
        }
        for (const el of document.querySelectorAll(".day .p, .day .n, .opt .d1, .opt .pp strong, .info dt, .info dd, .sh-head .city, .fest-list li, .t3-d b, .t3-p strong, .t3-tag, .sh-applied span, .sh-applied button")) {
          if (el.scrollWidth > el.clientWidth + 1) out.push(`面板文字被截斷：「${el.textContent.trim().slice(0, 16)}」`);
          const p = el.closest(".day,.opt,.info,.sh-head,.cal,.t3-row,.sh-applied"); if (p) { const a = R(el), b = R(p); if (a.right > b.right + 1 || a.left < b.left - 1) out.push(`面板文字超出外框：「${el.textContent.trim().slice(0, 16)}」`); }
        }
        // 小登機證：代碼、飛機、價格不互相重疊
        const tk = document.querySelector("#sheet .ticket");
        if (tk) { const e = [...tk.querySelectorAll(".tk-end")].map(R), pl = R(tk.querySelector(".tk-plane")), pr = R(tk.querySelector(".tk-p strong"));
          if (e[0].right > pl.left || e[1].left < pl.right || e[1].right > pr.left) out.push("日曆上方的登機證文字重疊"); }
        // 「訂最便宜」那排固定在面板底部：一打開就看得到
        for (const e of document.querySelectorAll("#sheet .cur")) { // 「NT$」和後面的數字不能疊在一起
          const nx = e.nextSibling; if (!e.offsetWidth || !nx || !nx.textContent.trim()) continue;
          const r = document.createRange(); r.selectNodeContents(nx);
          if (r.getBoundingClientRect().left < e.getBoundingClientRect().right - 1) { out.push(`「NT$」跟數字疊在一起：${e.parentElement.outerHTML.slice(0, 80)}`); break; }
        }
        const st = document.querySelector("#sheet .sh-sticky");
        if (!st) out.push("價格日曆沒有固定在底部的訂票按鈕");
        else { const a = R(st), pp = R(panel); if (Math.abs(a.bottom - Math.min(pp.bottom, innerHeight)) > 2) out.push(`訂票按鈕沒有固定在面板底部（${Math.round(a.bottom)} vs ${Math.round(pp.bottom)}）`); }
        const opts = [...document.querySelectorAll(".opt")];
        const ls = new Set(opts.map(o => Math.round(R(o).left))), rs = new Set(opts.map(o => Math.round(R(o).right)));
        if (ls.size > 1 || rs.size > 1) out.push("日期選項左右邊沒對齊");
        const x = R(document.querySelector("#sheet .sheet-x")); if (x.right > pr.right || x.top < pr.top - 1) out.push("關閉按鈕超出面板");
        return out;
      });
      sheetIssues.forEach(i => all.push(`[${w}px 價格日曆] ${i}`));
      (await contrast(page, "#sheet", false)).forEach(i => all.push(`[${w}px 價格日曆] ${i}`));
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `sheet-${w}.png`) });
      await page.keyboard.press("Escape");
    }
    // 五位數價格的價格日曆：資訊清單的價格、匯率框不能超出、不能被截斷
    await page.evaluate(() => openRoute("TPE", "HKT"));
    await page.waitForSelector("#sheet:not(.hidden) .info", { timeout: 3000 }).catch(() => all.push(`[${w}px] 普吉島價格日曆沒打開`));
    const tk5 = await page.evaluate(() => { const R = (e) => e.getBoundingClientRect(), out = [];
      for (const dd of document.querySelectorAll("#sheet .info dd")) { const a = R(dd), b = R(dd.closest(".info")); if (a.right > b.right + 1) out.push(`價格日曆資訊超出框：${dd.textContent.trim().slice(0, 14)}`); }
      return out.join("；"); });
    if (tk5) all.push(`[${w}px] ${tk5}`);
    await page.keyboard.press("Escape");
    // 幫我選
    await page.click("#luckyBtn");
    await page.waitForSelector("#sheet:not(.hidden) .win .pass", { timeout: 5000 });
    await page.waitForTimeout(400);
    (await measure(page)).forEach(i => all.push(`[${w}px 幫我選] ${i}`));
    if (SHOTS && w <= 390) await page.screenshot({ path: path.join(SHOTS, `lucky-${w}.png`) });
    await page.keyboard.press("Escape");

    // 篩選到國家後再量一次（版面最容易出問題的情境：只剩 1～2 張卡）
    await page.click('.tabs button[data-tab="flights"]');
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForFunction(() => [...document.querySelectorAll("#tiles img.bgimg")].every(i => i.classList.contains("ok")), null, { timeout: 5000 }).catch(() => {});
    // 設定面板打開時量一次（樹狀圖：置中、線、按鈕不擠），再選香港
    await page.click("#openSet"); await page.waitForSelector("#setSheet:not(.hidden)"); await page.waitForTimeout(300);
    (await measure(page)).forEach(i => all.push(`[${w}px 設定] ${i}`));
    (await contrast(page, "#setSheet", false)).forEach(i => all.push(`[${w}px 設定] ${i}`));
    { const off = await page.evaluate(() => { const t = document.querySelector("#setSheet .tree"), r = t.getBoundingClientRect(), o = document.querySelector("#origin").getBoundingClientRect();
        const tr = document.querySelector("#tripType").getBoundingClientRect();
        return [Math.round((o.left + o.right) / 2 - (r.left + r.right) / 2), Math.round((tr.left + tr.right) / 2 - (r.left + r.right) / 2)]; });
      if (Math.abs(off[0]) > 2 || Math.abs(off[1]) > 2) all.push(`[${w}px 設定] 樹狀圖沒有置中（選項偏 ${off[0]}px、來回單程偏 ${off[1]}px）`); }
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `settings-${w}.png`) });
    await page.click('#countries button[data-v="HK"]');
    await page.keyboard.press("Escape"); await page.waitForTimeout(200);
    await page.waitForTimeout(300);
    (await measure(page)).forEach(i => all.push(`[${w}px 香港] ${i}`));
    await page.close();
  }
  // ---------- 動畫開著：不能有東西一直隱形、動畫結束後版面一樣要對齊 ----------
  for (const [w, h] of [[390, 844], [1280, 900]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: "no-preference" });
    page.on("pageerror", e => all.push(`[動畫 ${w}] 網頁錯誤：${e.message}`));
    await setup(page);
    await page.goto(base);
    await page.waitForSelector("#flightList .card");
    await page.waitForTimeout(1200);
    const hero = await page.evaluate(() => {
      const s = document.querySelector("#hero .slide"), h2 = s && s.querySelector("h2"), st = s && s.querySelector(".pass strong[data-v]");
      return { act: s && s.classList.contains("act"), op: h2 ? getComputedStyle(h2).opacity : "0", fp: !!document.querySelector("#hero .fp"),
        price: st ? st.textContent : "", want: st ? "NT$" + Number(st.dataset.v).toLocaleString("en-US") : "" };
    });
    if (!hero.act || hero.op !== "1") all.push(`[動畫 ${w}] 大圖文字沒有出現（act=${hero.act} opacity=${hero.op}）`);
    if (!hero.fp) all.push(`[動畫 ${w}] 大圖沒有航線動畫`);
    // 航線圖的比例要跟畫面一樣（飛機不會被拉長）
    const asp = await page.$eval("#hero .fp", s => { const vb = s.viewBox.baseVal, r = s.getBoundingClientRect(); return [vb.width / vb.height, r.width / r.height]; });
    if (Math.abs(asp[0] / asp[1] - 1) > 0.06) all.push(`[動畫 ${w}] 大圖航線被拉長變形（${asp.map(x => x.toFixed(2)).join(" vs ")}）`);
    // 新資料進來但最便宜的 5 個城市沒變：大圖不能重畫（會閃、價格會重新跳）
    const kept = await page.evaluate(() => { const sl = document.querySelector("#hero .slide"); sl.__m = 1;
      mergeAndRender([{ origin: "TPE", destination: "SGN", origin_airport: "TPE", destination_airport: "SGN", price: 99999, airline: "VJ",
        departure_at: new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10) + "T08:00:00+08:00", transfers: 0 }]);
      return document.querySelector("#hero .slide").__m === 1; });
    if (!kept) all.push(`[動畫 ${w}] 新資料進來時大圖整個重畫（會閃一下、價格重跳）`);
    if (hero.price !== hero.want) all.push(`[動畫 ${w}] 大圖價格跳數字後不是正確價格：${hero.price} ≠ ${hero.want}`);
    // 慢慢捲到底：每個浮上來的元素都要真的出現
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 250) { scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); } });
    await page.waitForTimeout(900);
    const stuck = await page.$$eval(".rv:not(.in)", els => els.filter(e => e.offsetParent && !e.closest(".hidden")).map(e => e.className + "｜" + e.textContent.trim().slice(0, 12)));
    if (stuck.length) all.push(`[動畫 ${w}] 捲過了還沒出現：${stuck.slice(0, 5).join("、")}（共 ${stuck.length}）`);
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(600);
    (await measure(page)).filter(x => !/輪播|照片沒填滿/.test(x)).forEach(i => all.push(`[動畫 ${w}] ${i}`));
    // 收藏愛心彈跳
    await page.click("#flightList .card [data-fav]");
    if (!(await page.$("#flightList .fav-btn.pop"))) all.push(`[動畫 ${w}] 收藏沒有愛心動畫`);
    // 幫我選：彩帶
    await page.click("#luckyBtn");
    await page.waitForSelector("#sheet:not(.hidden) .win .pass", { timeout: 5000 });
    if (!(await page.$("#sheet .confetti i"))) all.push(`[動畫 ${w}] 幫我選沒有彩帶`);
    await page.waitForTimeout(1800);
    const sx = await page.$eval("#sheet .sheet-panel", p => p.scrollWidth - p.clientWidth);
    if (sx > 1) all.push(`[動畫 ${w}] 彩帶讓面板可以左右滑（多 ${sx}px）`);
    await page.keyboard.press("Escape");
    // 酒店頁：大圖文字要看得到
    await page.click('.tabs button[data-tab="hotels"]');
    await page.waitForTimeout(700);
    const hop = await page.$eval("#hotelHero h2", e => getComputedStyle(e).opacity);
    if (hop !== "1") all.push(`[動畫 ${w}] 酒店大圖文字看不到（opacity=${hop}）`);
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 250) { scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); } });
    await page.waitForTimeout(900);
    const stuckH = await page.$$eval("#hotels .rv:not(.in)", els => els.filter(e => e.offsetParent).length);
    if (stuckH) all.push(`[動畫 ${w}] 酒店頁有 ${stuckH} 個捲過了還沒出現`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `motion-${w}-hotels.png`) });
    console.log(`[動畫 ${w}] 檢查完成`);
    await page.close();
  }
  // ---------- 各航線頁（r/台北飛大阪）：說明區不能跑版、字要看得清楚；價格日曆裡的「廉航 vs 傳統航空」對齊 ----------
  for (const [w, h] of [[320, 700], [390, 844], [1280, 900]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: "reduce" });
    page.on("pageerror", e => all.push(`[${w}px 航線頁] 網頁錯誤：${e.message}`));
    await setup(page);
    await page.goto(base + "r/taipei-osaka/");
    await page.waitForSelector("#sheet:not(.hidden) .opt", { timeout: 6000 }).catch(() => all.push(`[${w}px 航線頁] 沒有打開價格日曆`));
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await new Promise(r => setTimeout(r, 30)); } });
    await page.waitForTimeout(500);
    const seo = await page.evaluate(() => {
      const out = [], box = document.querySelector("#seoRoute .seo-route"); if (!box) return ["沒有說明區"];
      const R = (e) => e.getBoundingClientRect(), b = R(box);
      if (b.left < 0 || b.right > innerWidth) out.push(`說明區超出畫面（${Math.round(b.left)}～${Math.round(b.right)}）`);
      for (const el of box.querySelectorAll("h1, h2, h3, p, li, dt, dd, td, th, .cta")) { const r = R(el); if (r.width && (r.right > b.right + 1 || r.left < b.left - 1)) out.push(`說明區文字超出外框：「${el.textContent.trim().slice(0, 14)}」`); }
      if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`整頁可以左右滑（多 ${document.documentElement.scrollWidth - innerWidth}px）`);
      return out;
    });
    seo.forEach(i => all.push(`[${w}px 航線頁] ${i}`));
    (await contrast(page, "#seoRoute")).forEach(i => all.push(`[${w}px 航線頁] ${i}`));
    (await contrast(page, "footer")).forEach(i => all.push(`[${w}px 頁尾] ${i}`));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `route-${w}.png`), fullPage: true });
    // 價格日曆：香港有廉航和傳統航空 → 兩格一樣寬、VS 在正中間、字不超出
    await page.evaluate(() => openRoute("TPE", "HKG")); await page.waitForSelector("#sheet:not(.hidden) .vs", { timeout: 4000 }).catch(() => all.push(`[${w}px] 香港的價格日曆沒有「廉航 vs 傳統航空」`));
    const vs = await page.evaluate(() => {
      const out = [], c = [...document.querySelectorAll("#sheet .vs-c")], m = document.querySelector("#sheet .vs-m"); if (c.length !== 2 || !m) return out;
      const R = (e) => e.getBoundingClientRect(), a = R(c[0]), b = R(c[1]), mm = R(m);
      if (Math.abs(a.width - b.width) > 1 || Math.abs(a.top - b.top) > 1) out.push("廉航 vs 傳統航空兩格沒有一樣寬、對齊");
      if (Math.abs((mm.left + mm.right) / 2 - (a.right + b.left) / 2) > 2) out.push("VS 沒有在兩格中間");
      for (const x of c) for (const el of x.querySelectorAll("small, strong, span, em")) { const r = R(el), p = R(x); if (r.right > p.right + 1) out.push(`廉航 vs 傳統航空的字超出：「${el.textContent.trim().slice(0, 12)}」`); }
      for (const el of document.querySelectorAll("#sheet .bag-tag, #sheet .cost-note.checked")) { const r = R(el), p = R(el.closest(".sh-body")); if (r.right > p.right + 1) out.push(`費用區的字超出：「${el.textContent.trim().slice(0, 12)}」`); }
      return out;
    });
    vs.forEach(i => all.push(`[${w}px 價格日曆] ${i}`));
    (await contrast(page, "#sheet", false)).forEach(i => all.push(`[${w}px 價格日曆 香港] ${i}`));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `vs-${w}.png`) });
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
const bad = [...askedSizes].filter(x => !STD_SIZES.has(String(x)));
if (bad.length) all.push(`向維基百科要了非標準的照片寬度：${bad.join(",")}（只能用 500／960／1280／1920）`);
console.log(`照片寬度：${[...askedSizes].sort().join("、")}`);
if (all.length) { console.log("❌ 版面問題：\n" + [...new Set(all)].join("\n")); process.exit(1); }
console.log("✅ 版面檢查全部通過");
