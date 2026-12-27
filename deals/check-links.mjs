// 上線前檢查：用「模擬價格」打開網頁，點遍所有月份／篩選／分頁，
// 確認頁面上每一個連結都是 Trip.com 而且帶著你的聯盟編號。
// 用法：node deals/check-links.mjs [截圖資料夾]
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
const ALLIANCE = "7106961", SID = "261258404";

const today = new Date(Date.now() + 8 * 3600e3);
const day = (n) => { const d = new Date(today); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const row = (o, d, oa, da, dep, ret, price, tr = 0, rtr = 0, airline = "IT") => ({
  origin: o, destination: d, origin_airport: oa, destination_airport: da, price,
  departure_at: dep + "T08:00:00+08:00", return_at: ret ? ret + "T18:00:00+09:00" : undefined,
  transfers: tr, return_transfers: ret ? rtr : undefined, link: "/search/TPE0101TYO1", airline,
});
// 當地活動：測試用固定的一份（日期跟著今天算）。正式的 events.json 每週會自動更新，不拿來測，另外用 check-events.mjs 檢查格式
const TY = Number(day(0).slice(0, 4)), FEB = day(0).slice(5) < "02-01" ? TY : TY + 1; // 下一個 2 月
const SRC = "https://example.com/event";
const EVENTS_FIX = { updated_at: day(0), events: [
  { c: "SPK", s: `${FEB}-02-04`, e: `${FEB}-02-11`, n: "札幌雪祭", k: "snow", ok: true, src: SRC },
  { c: "SPK", s: `${FEB}-02-06`, e: `${FEB}-02-13`, n: "小樽雪燈之路", k: "snow", ok: true, src: SRC },
  { c: "SPK", s: `${FEB - 1}-11-20`, e: `${FEB}-03-14`, n: "札幌白色燈樹節", k: "light", ok: true, src: SRC },
  { c: ["OSA", "UKB"], s: `${FEB}-01-29`, e: `${FEB}-02-07`, n: "神戶光之祭（Luminarie）", k: "light", ok: true, src: SRC },
  { c: "TYO", s: `${FEB}-01-10`, e: `${FEB}-01-24`, n: "大相撲一月場所（兩國國技館）", k: "fest", ok: true, src: SRC },
  { c: "JP", s: `${FEB}-01-01`, e: `${FEB}-01-03`, n: "日本新年（初詣）", k: "light", ok: true, src: SRC },
  { c: "HKG", s: `${TY}-12-31`, e: `${TY}-12-31`, n: "維港跨年煙火", k: "fire", ok: true, src: SRC },
  { c: "OSA", s: day(20), e: day(24), n: "測試活動・大阪", k: "fest", ok: false, src: SRC },
] };
const MOCK = {
  updated_at: new Date().toISOString(),
  rows: [
    row("TPE", "TYO", "TPE", "NRT", day(10), day(14), 6890),
    row("TPE", "TYO", "TPE", "HND", day(12), day(16), 7420, 1, 1),
    row("TPE", "OSA", "TPE", "KIX", day(20), day(24), 5980),
    row("TPE", "OSA", "TPE", "KIX", day(21), day(25), 6480),          // 同航線多組日期 → 價格日曆
    row("TPE", "OSA", "TPE", "KIX", day(23), day(27), 7180),
    row("TPE", "OSA", "TPE", "ITM", day(26), day(29), 8880, 1, 1, "MM"),
    row("KHH", "OKA", "KHH", "OKA", day(30), day(33), 4590),
    row("TPE", "SEL", "TPE", "ICN", day(40), day(44), 6100),
    row("TPE", "BKK", "TPE", "BKK", day(45), day(52), 7350),
    row("TPE", "PQC", "TPE", "PQC", day(22), day(36), 4551),
    row("RMQ", "DAD", "RMQ", "DAD", day(60), day(65), 5200),
    row("TPE", "FUK", "TPE", "FUK", day(15), null, 2399),
    row("TPE", "LAX", "TPE", "LAX", day(15), day(25), 9999),        // 非日韓泰越 → 不應出現
    row("TPE", "MNL", "TPE", "MNL", day(15), day(18), 2999),        // 馬尼拉 → 不應出現
    row("TPE", "TYO", "TPE", "NRT", day(-3), day(2), 3000),         // 已出發 → 不應出現
    row("TPE", "CJU", "TPE", "CJU", "2027-02-04", "2027-02-09", 8900), // 春節連假
  ],
};
const FSC = {
  updated_at: new Date().toISOString(), part: "fsc",
  rows: [
    row("TPE", "HKG", "TPE", "HKG", day(18), day(21), 5111, 0, 0, "CX"),
    row("TPE", "HKG", "TPE", "HKG", day(19), day(22), 5222, 0, 0, "BR"),
    row("TPE", "SHA", "TSA", "SHA", day(25), day(29), 6333, 0, 0, "CI"),
    row("TPE", "BJS", "TPE", "PEK", day(26), day(30), 7444, 0, 0, "CI"),
    row("TPE", "TYO", "TPE", "NRT", day(27), day(31), 8555, 0, 0, "JX"),
    row("KHH", "BKK", "KHH", "BKK", day(35), day(40), 6666, 1, 1, "CX"),
    row("TPE", "SEL", "TPE", "ICN", day(28), day(32), 7777, 0, 0, "KE"),
    row("TPE", "CAN", "TPE", "CAN", day(29), day(33), 6100, 0, 0, "CZ"),
  ],
};
MOCK.rows.push(row("TPE", "SHA", "TPE", "PVG", day(25), day(28), 1234)); // 廉航飛上海 → 只在便宜機票出現
MOCK.rows.push(row("TPE", "HKG", "TPE", "HKG", day(25), day(28), 2345)); // 廉航飛香港 → 只在便宜機票出現
MOCK.rows.push(row("TPE", "XMN", "TPE", "XMN", day(31), day(34), 5555, 0, 0, "MF")); // 傳統航空飛大陸 → 兩邊都出現
MOCK.rows.push(row("TPE", "PQC", "TPE", "PQC", day(33), day(38), 8888, 0, 0, "9G")); // 富國太陽航空 → 傳統航空要出現
// 熱門航線細抓（?part=m0～m3）：只出現在這裡的名古屋航線，要能顯示在網頁上
const EXTRA = { part: "m1", rows: [ row("TPE", "NGO", "TPE", "NGO", day(24), day(28), 3333, 0, 0, "IT") ] };
const PICKS = { updated_at: new Date().toISOString(), items: [
  { origin: "TPE", destination: "OSA", departDate: day(20), returnDate: day(24), price: 5980, direct: true,
    checkedAt: new Date().toISOString(), note: "週末出發，大阪直飛不到六千" },
] };
const HOTELS = { updated_at: new Date().toISOString(), items: [
  { city: "東京", country: "JP", name: "測試酒店 A", area: "淺草站步行 3 分鐘", rating: 8.6, pricePerNight: 2450,
    checkin: day(10), checkout: day(14), url: "https://tw.trip.com/hotels/detail/?hotelId=123" },
  { city: "東京", country: "JP", name: "外部網址酒店（應被擋掉）", rating: 9, pricePerNight: 1000, url: "https://www.booking.com/x" },
] };

const server = http.createServer((req, res) => {
  const p = path.join(DIR, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html"));
  if (!p.startsWith(DIR) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": p.endsWith(".html") ? "text/html; charset=utf-8" : "application/json" });
  fs.createReadStream(p).pipe(res);
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}/`;

const problems = [];
const seenLinks = new Set();
// 選條件都在「設定」面板裡：沒打開就先打開，點完關掉（關掉才點得到後面的卡片）
async function setClick(page, sel) {
  if (!(await page.isVisible("#setSheet"))) { await page.click("#openSet"); await page.waitForSelector("#setSheet:not(.hidden)"); }
  await page.click(sel);
  await page.keyboard.press("Escape");
  await page.waitForSelector("#setSheet", { state: "hidden" }).catch(() => {});
}
async function checkLinks(page, where, sub1 = "howtravle") {
  // 站內的熱門航線頁（頁尾、航線頁下面的連結）不是訂票連結，另外檢查（要是本站 r/… 的頁面）
  const hrefs = await page.$$eval("a[href]", as => as.filter(a => !a.closest(".ft-routes, #seoRoute")).map(a => a.href));
  const inner = await page.$$eval(".ft-routes a, #seoRoute a", as => as.map(a => a.href));
  for (const h of inner) if (!/\/r\/[a-z-]+\/$/.test(new URL(h).pathname)) problems.push(`${where}: 熱門航線連結不是本站航線頁 → ${h}`);
  for (const h of hrefs) {
    seenLinks.add(h);
    const u = new URL(h);
    const ok = (u.hostname === "trip.com" || u.hostname.endsWith(".trip.com")) &&
      u.searchParams.get("Allianceid") === ALLIANCE && u.searchParams.get("SID") === SID &&
      new RegExp(`^${sub1}(_[a-z]+)?$`).test(u.searchParams.get("trip_sub1") || "");
    if (!ok) problems.push(`${where}: 連結沒帶聯盟編號或不是 Trip.com → ${h}`);
  }
}

// 點遍所有月份／篩選，收集畫面文字並檢查每個連結
async function collect(page) {
  let text = "";
  for (const type of ["rt", "ow"]) {
    await setClick(page, `#tripType button[data-v="${type}"]`);
    // 額外條件可複選：每次開一個條件，看完再關掉（"" ＝不加條件）
    for (const f of ["", "direct", "weekend", ...(type === "rt" ? ["five"] : [])]) {
      if (f) await setClick(page, `#filters button[data-v="${f}"]`);
      const months = await page.$$eval("#months button", bs => bs.map(b => b.dataset.v));
      for (const m of months) {
        await setClick(page, `#months button[data-v="${m}"]`);
        while (await page.isVisible("#moreBtn")) await page.click("#moreBtn"); // 展開全部
        text += await page.textContent("#flightList");
        await checkLinks(page, `${type}/${f || "全部"}/${m || "全部月份"}`, CURRENT_SUB1);
      }
      if (f) await setClick(page, `#filters button[data-v="${f}"]`);
    }
  }
  await setClick(page, '#tripType button[data-v="rt"]');
  await setClick(page, '#months button[data-v=""]');
  return text;
}
let CURRENT_SUB1 = "howtravle";

const browser = await chromium.launch();
// 動畫關掉再測（點擊位置、數量才穩定）；動畫另外在 check-layout.mjs 測
// 一進來會自動打開「航線」設定（每次打開網站一次）；一般測試先跳過，下面另外測自動打開
const SKIP_AUTOSET = () => { try { sessionStorage.setItem("howtravle_autoset_v1", "1"); } catch(e) {} };
{ const np = browser.newPage.bind(browser), nc = browser.newContext.bind(browser);
  const evRoute = (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify(EVENTS_FIX) });
  browser.newPage = async (o = {}) => { const { autoset, ...rest } = o; const p = await np({ reducedMotion: "reduce", ...rest }); if (!autoset) await p.addInitScript(SKIP_AUTOSET); await p.route("**/events.json", evRoute); return p; };
  browser.newContext = async (o = {}) => { const { autoset, ...rest } = o; const c = await nc({ reducedMotion: "reduce", ...rest }); if (!autoset) await c.addInitScript(SKIP_AUTOSET); await c.route("**/events.json", evRoute); return c; }; }
try {
  for (const src of [null, "ig_day9"]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    page.on("pageerror", e => problems.push("網頁錯誤：" + e.message));
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json",
      body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : /part=m\d/.test(r.request().url()) ? EXTRA : MOCK) }));
    await page.route("**/picks.json", r => r.fulfill({ contentType: "application/json", body: JSON.stringify(PICKS) }));
    await page.route("**/hotels.json", r => r.fulfill({ contentType: "application/json", body: JSON.stringify(HOTELS) }));
    const sub1 = src ? `howtravle_${src}` : "howtravle";
    CURRENT_SUB1 = sub1;
    await page.goto(base + (src ? `?src=${src}` : ""));
    await page.waitForSelector("#flightList .card");

    const text = await page.textContent("body");
    for (const bad of ["洛杉磯", "LAX", "MNL", "馬尼拉"]) if (text.includes(bad)) problems.push(`出現不該有的航線：${bad}`);
    if (!text.includes("Adam 精選")) problems.push("精選區沒顯示");
    if (SHOTS && !src) await page.screenshot({ path: path.join(SHOTS, "flights.png"), fullPage: true });

    // 便宜機票：要有大陸、香港
    const allText = await collect(page);
    for (const want of ["上海", "香港", "廈門", "名古屋", "NT$1,234", "NT$2,345"]) if (!allText.includes(want)) problems.push(`便宜機票缺少：${want}`);
    if (!allText.includes("台灣虎航")) problems.push("便宜機票卡片沒顯示航空公司名稱");
    for (const bad of ["洛杉磯", "馬尼拉"]) if (allText.includes(bad)) problems.push(`便宜機票出現不該有的：${bad}`);

    // 已經沒有「傳統航空」分頁：只剩便宜機票、便宜酒店
    if (await page.$('.tabs button[data-tab="fsc"]')) problems.push("不該再有「傳統航空」分頁");
    if ((await page.$$(".tabs button[data-tab]")).length !== 2) problems.push("分頁應該只有「便宜機票」「便宜酒店」兩個");
    // 最上面那排「傳統航空」＝原本的傳統航空（額外條件裡不再有僅看廉航／僅看傳統）
    await setClick(page, '#tripType button[data-v="rt"]');
    if (await page.$('#filters button[data-v="fsc"], #filters button[data-v="lcc"]')) problems.push("額外條件裡不該再有僅看廉航／僅看傳統");
    const airOrder = await page.evaluate(() => { const a = document.querySelector("#airType"), t = document.querySelector("#tripType");
      return { names: [...a.querySelectorAll("button")].map(b => b.textContent.trim()), above: a.getBoundingClientRect().bottom <= t.getBoundingClientRect().top + 1 }; });
    if (airOrder.names.join() !== "廉價航空,全部,傳統航空" || !airOrder.above) problems.push(`「廉價航空／全部／傳統航空」要在來回單程上面：${JSON.stringify(airOrder)}`);
    await setClick(page, '#airType button[data-v="fsc"]');
    if ((await page.evaluate(() => state.mode)) !== "fsc") problems.push("點「傳統航空」後應只看傳統航空");
    if ((await page.textContent("#picks")).includes("Adam 精選") && await page.isVisible("#picks")) problems.push("僅看傳統時不該顯示 Adam 手動精選");
    if (SHOTS && !src) await page.screenshot({ path: path.join(SHOTS, "fsc.png"), fullPage: true });
    const fscText = await collect(page);
    for (const want of ["國泰航空", "中華航空", "星宇航空", "大韓航空", "南方航空", "廈門航空", "富國太陽航空", "香港", "上海", "北京", "廣州", "廈門"]) if (!fscText.includes(want)) problems.push(`僅看傳統缺少：${want}`);
    for (const bad of ["NT$1,234", "NT$2,345", "NT$6,890"]) if (fscText.includes(bad)) problems.push(`僅看傳統出現不該有的票：${bad}`);
    // 「廉價航空」：傳統航空的票都不能出現
    await setClick(page, '#airType button[data-v="lcc"]');
    const lccAir = await page.evaluate(() => [...new Set(cheapestPerRoute(baseFiltered()).map(f => f.airline))].filter(a => FSC_AIRLINES[a]));
    if (lccAir.length) problems.push(`僅看廉航還出現傳統航空：${lccAir.join(",")}`);
    // 「全部」＝全部航空
    await setClick(page, '#airType button[data-v="all"]');
    if ((await page.evaluate(() => state.mode)) !== "all") problems.push("點「全部」應該看全部航空");
    if (!(await page.isVisible("#picks")) || !(await page.textContent("#picks")).includes("Adam 精選")) problems.push("取消條件後精選不見了");

    // 互動功能：價格日曆、幫我選、預算
    await page.click('.tabs button[data-tab="flights"]');
    // 找到有「看全部日期」的月份
    // 優先挑有酒店城市代碼的目的地（才測得到「順便看酒店」）；哪張卡排第一會隨日期變
    const pickRoute = () => page.evaluateHandle(() => {
      const bs = [...document.querySelectorAll("#flightList [data-route]")];
      return bs.find(b => HOTEL_CITY[canon(b.dataset.route.split("-")[1])]) || bs[0] || null; }).then(h => h.asElement());
    let routeBtn = await pickRoute();
    for (const m of await page.$$eval("#months button", bs => bs.map(b => b.dataset.v))) {
      if (routeBtn) break;
      await setClick(page, `#months button[data-v="${m}"]`);
      routeBtn = await pickRoute();
    }
    if (!routeBtn) problems.push("卡片沒有「看全部日期」按鈕：" + JSON.stringify(await page.evaluate(() => ({ mode: state.mode, type: state.type, tab: state.tab, budget: state.budget, origin: state.origin, country: state.country, filter: state.filter, n: state.flights.length, osa: routeFlights("TPE", "OSA").length, cards: document.querySelectorAll("#flightList .card").length }))));
    else {
      await routeBtn.click();
      await page.waitForSelector("#sheet:not(.hidden) .opt");
      const nOpt = await page.$$eval("#sheet .opt", els => els.length);
      if (nOpt < 2) problems.push(`價格日曆只有 ${nOpt} 組日期`);
      if (!(await page.$("#sheet .day[data-day]"))) problems.push("價格日曆沒有可點的日期");
      await page.click("#sheet .day[data-day]");
      if (!(await page.$("#sheet .opt.hi"))) problems.push("點日曆日期沒有標出對應的選項");
      await checkLinks(page, "價格日曆", sub1);
      const hx = await page.$eval("#sheet .hotel-x", a => a.href).catch(() => null);
      if (!hx) problems.push("價格日曆沒有「順便看酒店」");
      else {
        const u = new URL(hx);
        if (!u.pathname.startsWith("/hotels/list") || !/^\d+$/.test(u.searchParams.get("city") || "")) problems.push(`順便看酒店的網址不對：${hx}`);
        if (!u.searchParams.get("checkin")) problems.push("順便看酒店沒有入住日期");
      }
      await page.keyboard.press("Escape");
      if (await page.isVisible("#sheet")) problems.push("按 Esc 沒有關閉面板");
      // 手機按「返回」：要關面板、留在網站上
      const before = page.url();
      await routeBtn.click();
      await page.waitForSelector("#sheet:not(.hidden) .opt");
      await page.goBack();
      await page.waitForTimeout(300);
      if (await page.isVisible("#sheet")) problems.push("按返回沒有關閉面板");
      if (page.url() !== before || !(await page.$("#flightList"))) problems.push(`按返回離開了網站：${page.url()}`);
      // 關掉面板後再按返回不應該又出現面板
      await routeBtn.click();
      await page.waitForSelector("#sheet:not(.hidden) .opt");
      await page.click("#sheet .sheet-x");
      await page.waitForTimeout(300);
      if (await page.isVisible("#sheet")) problems.push("按 X 沒有關閉面板（返回鍵版本）");
    }
    // 出發地按鈕：點「高雄」只剩高雄出發的票，點回「全部出發地」恢復
    await setClick(page, '#origin button[data-v="KHH"]');
    const froms = await page.$$eval("#flightList .card .ig-sub", els => els.map(e => e.textContent));
    if (!froms.length || froms.some(t => !t.includes("高雄出發"))) problems.push(`點「高雄」後出現非高雄出發的票：${froms.join("／")}`);
    await checkLinks(page, "高雄出發", sub1);
    await setClick(page, '#origin button[data-v=""]');
    if ((await page.evaluate(() => state.origins.size)) !== 0) problems.push("點「全部出發地」沒有恢復");
    // 讓幫我選一定抽到有多組日期的城市（才測得到「全部日期」和返回鍵）
    const pickable = await page.evaluate(() => { const pool = cheapestPerCity(modeFiltered()).filter(f => flightUrl(f)).slice(0, 15);
      const i = pool.findIndex(f => routeFlights(f.o, f.d).length > 1); if (i < 0) return false;
      Math.random = () => (i + 0.5) / pool.length; return true; });
    if (!pickable) problems.push("測試資料裡沒有多組日期的城市可以抽");
    await page.click("#luckyBtn");
    await page.waitForSelector("#sheet:not(.hidden) .win .pass", { timeout: 5000 }).catch(() => problems.push("幫我選沒有抽出結果"));
    await checkLinks(page, "幫我選", sub1);
    const boba = await page.textContent("#sheet .boba").catch(() => "");
    const bp = await page.evaluate(() => { const t = document.querySelector("#sheet .pass strong[data-v]"); return t ? Number(t.dataset.v) : 0; });
    if (!boba.includes(`${Math.max(1, Math.round(bp / 60))} 杯珍奶`)) problems.push(`幫我選的珍奶換算不對：${boba}（票價 ${bp}）`);
    if (!(await page.$("#sheet .trip"))) problems.push("幫我選的結果沒有整趟旅費");
    await page.click("#again").catch(() => problems.push("沒有「再抽一次」"));
    await page.waitForSelector("#sheet:not(.hidden) .win .pass", { timeout: 5000 }).catch(() => {});
    // 幫我選結果上的「收藏」：按了變「已收藏」，關掉後上面出現收藏區；再按一次取消
    const lf = await page.$("#sheet .btn2.fav-btn");
    if (!lf) problems.push("幫我選的結果沒有收藏按鈕");
    else {
      const key = await lf.getAttribute("data-fav");
      const wasOn = (await lf.getAttribute("aria-pressed")) === "true";
      if (wasOn) await lf.click(); // 先變成沒收藏，從頭測
      await page.click("#sheet .btn2.fav-btn");
      const now = await page.$eval("#sheet .btn2.fav-btn", b => [b.getAttribute("aria-pressed"), b.textContent.trim(), b.classList.contains("btn2")]);
      if (now[0] !== "true" || !now[1].includes("已收藏") || !now[2]) problems.push(`幫我選的收藏按鈕沒有正確切換：${JSON.stringify(now)}`);
      // 返回鍵：幫我選 → 全部日期 → 返回要回到抽中的結果（收藏狀態還在），再返回才關掉
      const allDates = await page.$("#sheet .sh-actions [data-route]");
      if (!allDates) problems.push("幫我選的結果沒有「全部日期」");
      else {
        await allDates.click();
        await page.waitForSelector("#sheet:not(.hidden) .opt", { timeout: 3000 }).catch(() => problems.push("幫我選的「全部日期」沒有打開價格日曆"));
        await page.goBack(); await page.waitForTimeout(300);
        if (!(await page.$("#sheet:not(.hidden) .win .pass"))) problems.push("價格日曆按返回沒有回到幫我選的結果");
        else if ((await page.$eval("#sheet .btn2.fav-btn", b => b.getAttribute("aria-pressed"))) !== "true") problems.push("回到幫我選的結果後收藏狀態不見了");
      }
      if (!(await page.isVisible("#sheet"))) problems.push("幫我選的結果不見了");
      // 關掉面板後上面出現收藏區
      if (await page.isVisible("#sheet")) await page.click("#sheet .sheet-x");
      await page.waitForTimeout(300);
      if (!(await page.isVisible("#favSec"))) problems.push("幫我選收藏後，關掉面板沒有出現收藏區");
      if (!wasOn) await page.evaluate(k => { const [o, d] = k.split("-"); toggleFav(o, d); }, key); // 恢復原狀
    }
    if (await page.isVisible("#sheet")) problems.push("按 X 沒有關閉面板");
    // 疊兩層（幫我選 → 全部日期）後按 X：要全部關掉、還在網站上
    const here = page.url();
    await page.click("#luckyBtn");
    await page.waitForSelector("#sheet:not(.hidden) .win .pass", { timeout: 5000 }).catch(() => {});
    if (await page.$("#sheet .sh-actions [data-route]")) {
      await page.click("#sheet .sh-actions [data-route]");
      await page.waitForSelector("#sheet:not(.hidden) .opt", { timeout: 3000 }).catch(() => {});
    }
    await page.click("#sheet .sheet-x"); await page.waitForTimeout(400);
    if (await page.isVisible("#sheet") || page.url() !== here) problems.push(`疊兩層後按 X 沒有乾淨關掉：${page.url()}`);
    await page.click('.tabs button[data-tab="hotels"]');
    const nCity = await page.$$eval("#hotelCities .card", e => e.length);
    if (nCity < 10) problems.push(`熱門城市酒店只有 ${nCity} 個`);
    // 參考價由便宜到貴
    const refs = await page.$$eval("#hotelCities .pbadge strong", els => els.map(e => Number(e.textContent.replace(/–.*/, "").replace(/[^0-9]/g, ""))));
    if (refs.some((v, i) => i && v < refs[i - 1])) problems.push(`熱門城市酒店沒有由便宜到貴：${refs.join(",")}`);
    // 入住日期選項：換日期後連結的入住日要跟著換
    const ci = async () => new URL(await page.$eval("#hotelCities .card-link", a => a.href)).searchParams.get("checkin");
    const ci0 = await ci();
    const nDates = await page.$$eval("#hDates button", b => b.length);
    if (nDates < 2) problems.push("酒店入住日期選項不足");
    else { await page.click('#hDates button[data-v="1"]'); if ((await ci()) === ci0) problems.push("換入住日期後酒店連結沒跟著換"); await page.click('#hDates button[data-v="0"]'); }
    const htext = await page.textContent("#hotelList");
    if (htext.includes("外部網址酒店")) problems.push("非 Trip.com 的酒店沒被擋掉");
    if (!htext.includes("測試酒店 A")) problems.push("酒店沒顯示");
    await checkLinks(page, "hotels", sub1);
    if (SHOTS && !src) await page.screenshot({ path: path.join(SHOTS, "hotels.png"), fullPage: true });
    await page.close();
  }

  // 細抓的資料一直沒回應：網頁仍要在等待上限後顯示主要資料
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route("**/*workers.dev/**", r => /part=m\d/.test(r.request().url())
      ? new Promise(() => {}) // 永遠不回應
      : r.fulfill({ contentType: "application/json", body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    const t0 = Date.now();
    await page.goto(base);
    await page.waitForSelector("#flightList .card", { timeout: 15000 }).catch(() => problems.push("細抓資料沒回應時，網頁沒有顯示機票"));
    const waited = Date.now() - t0;
    if (waited > 12000) problems.push(`細抓資料沒回應時等太久：${waited}ms`);
    console.log(`細抓資料沒回應：${(waited / 1000).toFixed(1)} 秒後顯示主要資料`);
    await page.close();
  }

  // 累積資料庫有 300 筆以上：直接用，不再分段抓
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    // 精簡格式（cols＋data），跟正式抓價程式一樣；長崎只出現在這裡
    const cols = ["origin","destination","origin_airport","destination_airport","price","airline","departure_at","return_at","transfers","return_transfers","duration_to","seen"];
    const big = { part: "all", count: 320, cols, data: Array.from({ length: 320 }, (_, i) => {
      const d = ["TYO","OSA","SEL","BKK","NGS"][i % 5];
      return ["TPE", d, "TPE", d, 3000 + i, "IT", day(5 + (i % 90)), day(9 + (i % 90)), 0, 0, 180, Date.now()];
    }) };
    let partCalls = 0;
    await page.route("**/*workers.dev/**", r => {
      const u = r.request().url();
      if (/part=(m|g)\d/.test(u)) partCalls++;
      r.fulfill({ contentType: "application/json", body: JSON.stringify(u.includes("part=all") ? big : u.includes("part=fsc") ? FSC : MOCK) });
    });
    await page.goto(base);
    await page.waitForSelector("#flightList .card");
    await page.waitForTimeout(800);
    if (partCalls) problems.push(`資料庫已有 320 筆，網頁仍分段抓了 ${partCalls} 次`);
    const ngs = await page.evaluate(() => state.flights.filter(f => f.d === "NGS").length);
    if (ngs !== 64) problems.push(`精簡格式的資料庫沒有正確還原（長崎應有 64 筆，實際 ${ngs}）`);
    console.log(`資料庫 320 筆時分段抓的次數：${partCalls}`);
    await page.close();
  }

  // 收藏：點愛心 → 出現「我收藏的航線」；重新整理後還在；取消後消失
  {
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx2.newPage();
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json",
      body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    await page.goto(base);
    await page.waitForSelector("#flightList .card [data-fav]");
    if (await page.isVisible("#favSec")) problems.push("還沒收藏就出現收藏區");
    const key = await page.$eval("#flightList .card [data-fav]", b => b.dataset.fav);
    await page.click("#flightList .card [data-fav]");
    if (!(await page.isVisible("#favSec"))) problems.push("收藏後沒有出現「我收藏的航線」");
    if ((await page.$eval(`#flightList [data-fav="${key}"]`, b => b.getAttribute("aria-pressed"))) !== "true") problems.push("收藏後愛心沒有變成已收藏");
    await checkLinks(page, "收藏區");
    await page.reload();
    await page.waitForSelector("#flightList .card");
    if (!(await page.isVisible("#favSec"))) problems.push("重新整理後收藏不見了");
    await page.click(`#flightList [data-fav="${key}"]`);
    if (await page.isVisible("#favSec")) problems.push("取消收藏後收藏區沒有消失");
    await ctx2.close();
  }

  // 分享連結 ?route=TPE-OSA：要直接打開那條航線的價格日曆
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json",
      body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    await page.goto(base + "?route=TPE-TYO&src=share");
    await page.waitForSelector("#sheet:not(.hidden) .opt", { timeout: 5000 }).catch(() => problems.push("分享連結沒有打開航線面板"));
    await checkLinks(page, "分享連結", "howtravle_share");
    await page.close();
  }

  // 季節特效（要開動畫才看得到）：日本 11 月飄楓葉、首爾 1 月下雪、香港 11 月（秋高氣爽）不飄東西
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" });
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json",
      body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    await page.goto(base);
    await page.waitForSelector("#flightList .card");
    const fx = await page.evaluate(() => [seasonFX("NRT", 11), seasonFX("SEL", 1), seasonFX("HKG", 11), seasonFX("OKA", 2), seasonFX("HKG", 12), seasonFX("NRT", 11)]);
    if (!fx[0].includes("fx-leaf")) problems.push("東京 11 月應該飄楓葉");
    if (!fx[1].includes("fx-snow")) problems.push("首爾 1 月應該下雪");
    if (fx[2] !== "") problems.push("香港 11 月不該有飄落特效");
    if (!fx[3].includes("fx-petal")) problems.push("沖繩 2 月應該飄櫻花瓣");
    if (!fx[4].includes("fx-spark")) problems.push("香港 12 月應該有聖誕閃光");
    if (fx[0] !== fx[5]) problems.push("同一個城市的飄落位置每次不一樣（重畫會跳）");
    // 額外條件選起來時放花火，取消時不放；一下就消失
    await setClick(page, '#filters button[data-v="direct"]');
    if (!(await page.$(".fw i"))) problems.push("額外條件選起來時沒有花火");
    await page.waitForTimeout(1400);
    if (await page.$(".fw")) problems.push("花火沒有自己消失");
    await setClick(page, '#filters button[data-v="direct"]');
    if (await page.$(".fw")) problems.push("取消條件時不該放花火");
    // 大圖 3D 卡片輪播：第一張正面不轉，隔壁那張往後轉；點隔壁那張是轉過來，不是直接去訂票
    await page.waitForSelector("#hero.cf .slide:nth-child(2)", { timeout: 5000 }).catch(() => problems.push("大圖不是 3D 卡片輪播"));
    const tf = await page.$$eval("#hero .slide .s3d", els => els.slice(0, 2).map(e => e.style.transform));
    if (tf[0]) problems.push(`大圖第一張不該有 3D 角度：${tf[0]}`);
    if (!/rotateY\(-?\d/.test(tf[1] || "")) problems.push(`大圖第二張沒有 3D 角度：${tf[1]}`);
    const pops = [];
    page.on("popup", p => pops.push(p));
    await page.$eval("#hero .slide:nth-child(2) .pass", a => a.click());
    await page.waitForTimeout(900);
    if (pops.length) problems.push("點旁邊的輪播卡片直接打開了訂票頁（應該先轉到中間）");
    if (await page.$(".takeoff")) problems.push("點旁邊的輪播卡片（沒打開連結）不該放起飛小飛機");
    const mid = await page.$eval("#hero .slide:nth-child(2) .s3d", e => e.style.transform);
    if (mid) problems.push(`點旁邊的輪播卡片後沒有轉到中間：${mid}`);
    // 點擊感：手指按下卡片時縮一下，放開後恢復；按鈕有水波
    const card = await page.$("#flightList .card");
    await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    const cb = await (await card.$(".ig-ph")).boundingBox(); // IG 卡片：按照片時整張縮一下
    await page.mouse.move(cb.x + cb.width / 2, cb.y + 40);
    await page.mouse.down();
    if (!(await card.evaluate(e => e.classList.contains("press")))) problems.push("按下機票卡時沒有縮一下的點擊感");
    await page.mouse.up();
    await page.waitForTimeout(200);
    if (await card.evaluate(e => e.classList.contains("press"))) problems.push("放開機票卡後沒有彈回來");
    for (const pp of pops.splice(0)) await pp.close().catch(() => {});
    // 放開等於點了卡片：會打開價格日曆，先關掉
    if (await page.$("#sheet:not(.hidden)")) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
    const more = await page.$("#moreBtn:not(.hidden), #routesMore:not(.hidden)");
    if (more) {
      await more.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      const mb = await more.boundingBox();
      await page.mouse.move(mb.x + 20, mb.y + 10); await page.mouse.down();
      if (!(await more.$(".rip"))) problems.push("按鈕按下去沒有水波");
      await page.mouse.up();
    }
    // 點擊粒子：點按鈕會炸一圈小粒子，一下就自己消失
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(200); await page.click("#openSet"); await page.waitForTimeout(60);
    const nTp = await page.$$eval("#tapfx .tp", els => els.length);
    if (nTp < 8) problems.push(`點按鈕沒有炸出點擊粒子：${nTp}`);
    await page.waitForTimeout(1000);
    if (await page.$$eval("#tapfx .tp", els => els.length)) problems.push("點擊粒子沒有自己消失");
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    // 第 3 輪特效
    // 分頁的白色滑塊：點「便宜酒店」後滑到那顆上面
    await page.evaluate(() => scrollTo(0, 0));
    await page.click('.tabs button[data-tab="hotels"]'); await page.waitForTimeout(600);
    const th = await page.evaluate(() => { const t = document.querySelector(".tabs .thumb"), b = document.querySelector('.tabs button[data-tab="hotels"]');
      return t ? { w: parseFloat(t.style.width), x: Number((t.style.transform.match(/-?[\d.]+/) || [NaN])[0]), bw: b.offsetWidth, bx: b.offsetLeft } : null; });
    if (!th || Math.abs(th.w - th.bw) > 1 || Math.abs(th.x - th.bx) > 1) problems.push(`分頁滑塊沒有滑到選的那顆：${JSON.stringify(th)}`);
    await page.click('.tabs button[data-tab="flights"]'); await page.waitForTimeout(300);
    // 樹狀選單：選「高雄」時「全部」那排不再整排變藍；回到全部又整排變藍
    await setClick(page, '#origin button[data-v="KHH"]'); await page.waitForTimeout(200);
    if (await page.$("#origin.all")) problems.push("選了高雄，出發地那排還是「全部」的樣子");
    await setClick(page, '#origin button[data-v=""]'); await page.waitForTimeout(200);
    if (!(await page.$("#origin.all"))) problems.push("回到全部出發地，那排沒有整排變藍");
    // 進度條：往下捲會變長；卡片照片有景深位移
    await page.evaluate(() => scrollTo(0, 1200)); await page.waitForTimeout(400);
    const pr = await page.$eval(".progress", p => Number(p.dataset.p));
    if (!(pr > 0.05)) problems.push(`往下捲後進度條沒有變長：${pr}`);
    if (!(await page.evaluate(() => [...document.querySelectorAll(".card .ph")].some(e => e.dataset.py && e.querySelector(".bgimg") && e.querySelector(".bgimg").style.translate))))
      problems.push("機票卡照片沒有捲動景深");
    // 點機票卡：先打開價格日曆（不直接跳去 Trip.com）；日期依價格由低到高
    const cl = await page.$("#flightList .card .ig-ph"); await cl.scrollIntoViewIfNeeded();
    const clb = await cl.boundingBox();
    const cardPop = page.waitForEvent("popup", { timeout: 1500 }).catch(() => null);
    // 點卡片正中間（卡片可能剛好捲到最上面、被固定的分頁列蓋住上緣）
    await page.mouse.click(clb.x + clb.width / 2, clb.y + clb.height / 2);
    await page.waitForSelector("#sheet:not(.hidden) .opt", { timeout: 3000 }).catch(() => problems.push("點機票卡沒有打開價格日曆"));
    if (await cardPop) problems.push("點機票卡直接跳去 Trip.com（應先打開價格日曆）");
    const optPrices = await page.$$eval("#sheet .opt .pp strong", els => els.map(e => Number(e.textContent.replace(/[^0-9]/g, ""))));
    if (optPrices.some((p, i) => i && p < optPrices[i - 1])) problems.push(`幾組日期沒有從最便宜排到最貴：${optPrices.slice(0, 8).join(", ")}`);
    // 在日曆裡點訂票：小飛機起飛，一下就消失
    const popP = page.waitForEvent("popup", { timeout: 3000 }).catch(() => null);
    await page.click("#sheet .opt");
    if ((await page.$$(".takeoff")).length !== 1) problems.push("點訂票連結沒有小飛機起飛");
    await page.waitForTimeout(1100);
    if ((await page.$$(".takeoff")).length) problems.push("起飛的小飛機沒有自己消失");
    const pp = await popP; if (pp) await pp.close();
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    // 大圖圓點像限時動態一樣填滿；頂部張數跳完要是正確數字；訂票按鈕有光掃過
    // 先把滑鼠移到左上角（品牌列）再捲回頂端，不然滑鼠停在大圖上，大圖會暫停（圓點不填）
    await page.mouse.move(5, 5); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(300);
    if (await page.$("#hero.hold")) await page.waitForTimeout(4300);
    const dotAnim = await page.$eval('#heroDots button[aria-current="true"]', b => getComputedStyle(b, "::after").animationName);
    if (dotAnim !== "fill") problems.push(`大圖圓點沒有限時動態的填滿動畫：${dotAnim}`);
    const want = await page.evaluate(() => { const t = todayTW(); return state.flights.filter(f => f.dep > t).length.toLocaleString("en-US"); });
    const got = await page.textContent("#brandTag b").catch(() => "");
    if (got !== want) problems.push(`頂部低價票張數跳完不對：${got}（應為 ${want}）`);
    await page.evaluate(() => openRoute("TPE", "OSA")); await page.waitForTimeout(400);
    const ctaAnim = await page.$eval("#sheet .sh-sticky .cta", a => getComputedStyle(a, "::after").animationName).catch(() => "none");
    if (ctaAnim !== "ctashine") problems.push(`訂票按鈕沒有光掃過：${ctaAnim}`);
    // 價格日曆：最便宜的那天（只有那幾天）有呼吸光圈
    const best = await page.evaluate(() => { const ds = [...document.querySelectorAll("#sheet .day[data-day]")];
      const p = (d) => Number(d.querySelector(".p").textContent.replace(/,/g, "")), min = Math.min(...ds.map(p));
      return { wrong: ds.filter(d => d.classList.contains("best") !== (p(d) === min)).length, n: ds.filter(d => d.classList.contains("best")).length,
        anim: (document.querySelector("#sheet .day.best") ? getComputedStyle(document.querySelector("#sheet .day.best"), "::after").animationName : "none") }; });
    if (best.wrong || !best.n) problems.push(`價格日曆最便宜那天的光圈標錯：${JSON.stringify(best)}`);
    if (best.anim !== "breathe") problems.push(`最便宜那天沒有呼吸光圈：${best.anim}`);
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    // 幫我選：機場翻牌看板，每個字一塊牌，停下來的字跟抽中的城市一樣
    await page.click("#luckyBtn");
    await page.waitForSelector("#sheet .slot .flap", { timeout: 3000 }).catch(() => problems.push("幫我選沒有翻牌看板"));
    const flapOk = await page.$$eval("#slotName .flap", fs => fs.length > 0 && fs.every(f => [...f.textContent].length === 1));
    if (!flapOk) problems.push("翻牌看板每塊牌應該只有一個字");
    await page.waitForSelector("#sheet .win h3", { timeout: 5000 }).catch(() => problems.push("翻牌後沒有出現抽中的結果"));
    // 收藏：愛心噴出 8 顆小愛心，一下就消失
    const wf = await page.$('#sheet .btn2.fav-btn[aria-pressed="false"]');
    if (wf) {
      await wf.click(); await page.waitForTimeout(120);
      if ((await page.$$(".hburst i")).length !== 8) problems.push("收藏時沒有噴出小愛心");
      await page.waitForTimeout(1100);
      if (await page.$(".hburst")) problems.push("噴出的小愛心沒有自己消失");
      await page.click('#sheet .btn2.fav-btn'); // 取消，回到原本狀態
    }
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    // 雷達夜空有星星；從卡片點「N 組日期」也能正常打開價格日曆（有轉場時）
    if ((await page.$$("#radarSec > .stars i")).length < 10) problems.push("雷達區塊沒有星星");
    const wt = await page.$("#flightList .card .ig-cap .ig-date"); await wt.scrollIntoViewIfNeeded();
    await wt.click();
    await page.waitForSelector("#sheet:not(.hidden) .sh-head", { timeout: 3000 }).catch(() => problems.push("從卡片打開價格日曆失敗（轉場）"));
    await page.waitForTimeout(600);
    if (await page.evaluate(() => [...document.querySelectorAll("*")].some(e => e.style && e.style.viewTransitionName))) problems.push("轉場結束後還留著 view-transition-name");
    await page.keyboard.press("Escape");
    // 香港照片：維港夜景（一般比例的精選照片，不是會糊的超寬全景圖）
    if (!(await page.evaluate(() => LANDMARKS.HKG[0] === "File:13-08-09-peak-by-RalfR-04.jpg" && COUNTRY_PHOTO.HK[0] === LANDMARKS.HKG[0])))
      problems.push("香港照片沒換成維港夜景");
    await page.close();
  }

  // 頁尾累積瀏覽人數：第一次來帶 new=1，之後只讀；後台沒設定（回 null）就不顯示
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const asks = [];
    let visits = 123;
    await ctx.route("**/*workers.dev/**", r => { const u = r.request().url();
      if (u.includes("part=visit")) { asks.push(u.includes("new=1")); return r.fulfill({ contentType: "application/json", body: JSON.stringify({ visits: visits === null ? null : visits + (u.includes("new=1") ? 1 : 0) }) }); }
      r.fulfill({ contentType: "application/json", body: JSON.stringify(u.includes("part=fsc") ? FSC : MOCK) }); });
    const p1 = await ctx.newPage(); await p1.goto(base);
    await p1.waitForSelector("#visits:not(.hidden)", { timeout: 5000 }).catch(() => problems.push("頁尾沒有顯示累積瀏覽人數"));
    if (!(await p1.textContent("#visits")).includes("124")) problems.push(`累積瀏覽人數顯示不對：${await p1.textContent("#visits")}`);
    await p1.close();
    const p2 = await ctx.newPage(); await p2.goto(base); await p2.waitForSelector("#visits:not(.hidden)", { timeout: 5000 }).catch(() => {});
    if (asks.join() !== "true,false") problems.push(`同一個瀏覽器第二次來不該再加 1：${asks.join()}`);
    await p2.close();
    visits = null;
    const p3 = await (await browser.newContext()).newPage();
    await p3.route("**/*workers.dev/**", r => { const u = r.request().url();
      r.fulfill({ contentType: "application/json", body: JSON.stringify(u.includes("part=visit") ? { visits: null } : u.includes("part=fsc") ? FSC : MOCK) }); });
    await p3.goto(base); await p3.waitForTimeout(2000);
    if (await p3.isVisible("#visits")) problems.push("後台還沒設定 KV 時不該顯示瀏覽人數");
    await p3.close(); await ctx.close();
  }

  // 一進來自動打開「航線」設定；同一個分頁重新整理不再跳；分享連結直接開航線時不跳
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, autoset: true });
    const page = await ctx.newPage();
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json", body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    await page.goto(base); await page.waitForSelector("#flightList .card");
    await page.waitForSelector("#setSheet:not(.hidden)", { timeout: 3000 }).catch(() => problems.push("一進來沒有自動打開「航線」設定"));
    await page.keyboard.press("Escape");
    await page.reload(); await page.waitForSelector("#flightList .card"); await page.waitForTimeout(800);
    if (await page.isVisible("#setSheet")) problems.push("同一個分頁重新整理不該再自動打開設定");
    const p2 = await ctx.newPage();
    await p2.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json", body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    await p2.goto(base + "?route=TPE-OSA"); await p2.waitForSelector("#sheet:not(.hidden) .opt", { timeout: 5000 }).catch(() => {});
    await p2.waitForTimeout(600);
    if (await p2.isVisible("#setSheet")) problems.push("分享連結打開航線時不該自動打開設定");
    // 航線圈圈：名字「航線」、旁邊有小粒子；頁面上不再有找機票卡片；幫我選在雷達最下面的卡片裡
    if (!(await page.textContent("#openSet")).includes("航線")) problems.push("限時動態最左邊的名字應該是「航線」");
    if ((await page.$$("#openSet .orbit i")).length < 4) problems.push("「航線」圈圈旁邊沒有小粒子");
    if (await page.$(".finder, #fSum")) problems.push("找機票卡片應該拿掉了");
    if (!(await page.$("#radarSec .lucky-card #luckyBtn")) || !(await page.textContent("#radarSec .lucky-card")).includes("你都滑到底了")) problems.push("雷達最下面沒有「你都滑到底了，不如我幫你選吧？」卡片");
    await ctx.close();
  }

  // 今天匯率：拿得到就顯示今天的「1 : 匯率」；節慶日在日曆上畫手繪小圖並列出來
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json", body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    await page.route("https://open.er-api.com/**", r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ rates: { JPY: 4.83, KRW: 44.1, THB: 1.08, VND: 812, CNY: 0.226, HKD: 0.241 } }) }));
    await page.goto(base); await page.waitForSelector("#flightList .card");
    await page.waitForFunction(() => fxLive, null, { timeout: 5000 }).catch(() => problems.push("沒有抓今天匯率"));
    await page.evaluate(() => openRoute("TPE", "TYO")); await page.waitForSelector("#sheet .fx-box");
    if ((await page.textContent("#sheet .fx-box")).trim() !== "1 : 4.83" || !(await page.textContent("#sheet .fx-src")).includes("今天")) problems.push(`今天匯率顯示不對：${await page.textContent("#sheet .cur dd")}`);
    await page.keyboard.press("Escape");
    // 節慶日期規則（events.json 抓不到時的備用）
    const fd = await page.evaluate(() => [festDate("07:last:6", 2026), festDate("10:nth:2:6", 2026), festDate("12-31", 2026), festDate("10:nth:2:0", 2026)]);
    if (fd.join() !== "2026-07-25,2026-10-10,2026-12-31,2026-10-11") problems.push(`節慶日期算錯：${fd}`);
    const fb = await page.evaluate(() => { const saved = EVENTS; EVENTS = null; try { return [festivalsOf("NRT", "2026-10").some(f => f.name.includes("鴻巢")), festivalsOf("TYO", "2026-11").length]; } finally { EVENTS = saved; } });
    if (!fb[0] || fb[1]) problems.push(`沒有 events.json 時，固定規則的節慶不對：${fb}`);
    // events.json：城市（機場代碼也行）、整個國家、一個活動給好幾個城市、跨天的活動
    await page.waitForFunction((n) => EVENTS && EVENTS.length === n, EVENTS_FIX.events.length, { timeout: 5000 }).catch(() => problems.push("沒有讀到 events.json 的當地活動"));
    const ev = await page.evaluate((F) => ({ spk: festivalsOf("CTS", `${F}-02`).map(f => f.name), kix: festivalsOf("KIX", `${F}-01`).map(f => f.name), tyo: festivalsOf("TYO", `${F}-01`).map(f => f.name),
      mid: eventsBetween("SPK", `${F}-02-08`, `${F}-02-09`).map(f => f.name), long: festivalsOf("SPK", `${F}-01`).map(f => f.name), label: eventDateLabel({ date: `${F}-02-04`, end: `${F}-02-11` }) }), FEB);
    if (!ev.spk.includes("札幌雪祭") || !ev.spk.includes("小樽雪燈之路")) problems.push(`札幌 2 月沒有雪祭、小樽雪燈之路：${ev.spk}`);
    if (!ev.kix.some(n => n.includes("神戶光之祭"))) problems.push(`大阪 1 月沒有神戶光之祭（一個活動給好幾個城市）：${ev.kix}`);
    if (!ev.tyo.some(n => n.includes("大相撲")) || !ev.tyo.some(n => n.includes("日本新年"))) problems.push(`東京 1 月應該有大相撲和整個日本的新年：${ev.tyo}`);
    if (!ev.mid.includes("札幌雪祭")) problems.push(`雪祭期間中間的日子也要算在活動裡：${ev.mid}`);
    if (!ev.long.includes("札幌白色燈樹節")) problems.push(`跨好幾個月的燈飾，中間的月份也要列出來：${ev.long}`);
    if (ev.label !== "2/4–2/11") problems.push(`活動日期的寫法不對：${ev.label}`);
    // 札幌 2 月有票：日曆列出「2/4–2/11 札幌雪祭」，雪祭那幾天底下有淡淡的紅線
    await page.evaluate((F) => { addRows([{ origin: "TPE", destination: "CTS", origin_airport: "TPE", destination_airport: "CTS", price: 9876, airline: "IT",
      departure_at: `${F}-02-05T08:00:00+08:00`, return_at: `${F}-02-09T18:00:00+09:00`, transfers: 0, return_transfers: 0 }]); openRoute("TPE", "SPK"); }, FEB);
    await page.waitForSelector("#sheet .cal");
    const sp = await page.evaluate((F) => { const cal = [...document.querySelectorAll("#sheet .cal")].find(c => c.querySelector("h4").textContent.includes(`${F} 年 2 月`));
      return cal ? { list: cal.querySelector(".fest-list")?.textContent || "", on: cal.querySelectorAll(".day.fest-on").length, first: !!cal.querySelector(`.day.fest[aria-label*="2月4日"] .fz, .day.fest[data-day="${F}-02-04"] .fz`) } : null; }, FEB);
    if (!sp || !sp.list.includes("2/4–2/11") || !sp.list.includes("札幌雪祭") || sp.on < 5 || !sp.first) problems.push(`札幌 2 月日曆沒有畫出雪祭（跨天）：${JSON.stringify(sp)}`);
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    // 12/31 出發的香港：日曆那天畫小花火、下面列出「維港跨年煙火」
    await page.evaluate(() => { const y = new Date().getUTCFullYear(); addRows([{ origin: "TPE", destination: "HKG", origin_airport: "TPE", destination_airport: "HKG", price: 4321, airline: "CX",
      departure_at: `${y}-12-31T08:00:00+08:00`, return_at: `${y + 1}-01-03T18:00:00+08:00`, transfers: 0, return_transfers: 0 }]); openRoute("TPE", "HKG"); });
    await page.waitForSelector("#sheet .cal");
    const fe = await page.evaluate(() => ({ day: !!document.querySelector('#sheet .day.fest[data-day$="-12-31"] .fz'), list: (document.querySelector("#sheet .fest-list") || {}).textContent || "", deco: !!document.querySelector("#sheet .cal-deco svg") }));
    if (!fe.day || !fe.list.includes("維港跨年煙火") || !fe.deco) problems.push(`12/31 香港日曆沒有畫節慶：${JSON.stringify(fe)}`);
    await page.close();
  }

  // IG 機票卡：抬頭（航空公司標誌＋名字＋出發地）、照片左右滑、圓點、文案三行、機票傳送門直接去 Trip.com
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json", body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    await page.context().route(/trip\.com/, r => r.fulfill({ contentType: "text/html", body: "<html></html>" }));
    await page.goto(base + "?src=ig_test"); await page.waitForSelector("#flightList .card.ig");
    await page.waitForFunction(() => EVENTS, null, { timeout: 5000 }).catch(() => {});
    const ig = await page.evaluate(() => [...document.querySelectorAll("#flightList .card.ig")].map(c => ({
      logo: !!c.querySelector(".ig-head .logo"), name: c.querySelector(".ig-head .ig-name")?.textContent || "", sub: c.querySelector(".ig-head .ig-sub")?.textContent || "",
      dots: c.querySelectorAll(".ig-dots i").length, slides: c.querySelectorAll(".ig-track .ig-sl").length, cnt: c.querySelector(".ig-cnt")?.textContent || "",
      lines: [...c.querySelectorAll(".ig-cap p")].map(p => p.textContent.replace(/\s+/g, " ").trim()), link: c.querySelector(".ig-cap .ig-link")?.href || "",
      dots3: !!c.querySelector(".ig-head [aria-label*='更多'], .ig-head .more") })));
    if (!ig.length) problems.push("沒有 IG 機票卡");
    // 圖示全部是自己畫的 SVG：網頁原始碼裡不能有 emoji；文案有國旗和活動小圖示
    const emo = [...new Set(fs.readFileSync(path.join(DIR, "index.html"), "utf8").match(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu) || [])];
    if (emo.length) problems.push(`網頁裡還有 emoji：${emo.join(" ")}`);
    const pics = await page.evaluate(() => { const c = document.querySelector("#flightList .card.ig"); return { flag: !!c.querySelector(".ig-cap svg.flag[aria-label]"), ev: !!c.querySelector(".ig-cap svg.ev-ic"), all: Object.keys(COUNTRIES).filter(k => !flagHTML(k)), kinds: DOODLE_KINDS.filter(k => !ICONS[EVENT_ICON[k][0]]) }; });
    if (!pics.flag || !pics.ev || pics.all.length || pics.kinds.length) problems.push(`國旗或活動小圖示沒畫出來：${JSON.stringify(pics)}`);
    for (const c of ig.slice(0, 4)) {
      if (!c.logo || !c.name || !/出發$/.test(c.sub)) problems.push(`IG 抬頭要有航空公司標誌、名字、出發地：${JSON.stringify(c)}`);
      if (c.dots3) problems.push("IG 抬頭右邊不要三個點");
      if (c.slides > 5 || c.slides < 1) problems.push(`IG 照片應該 1～5 張：${c.slides}`);
      if (c.slides > 1 && (c.dots !== c.slides || c.cnt !== `1/${c.slides}`)) problems.push(`IG 圓點、1/N 跟照片張數不一樣：${c.dots}／${c.cnt}／${c.slides}`);
      if (!/飛往.+ 只要 NT\$[\d,]+$/.test(c.lines[0] || "") || !c.lines[0].startsWith(c.name)) problems.push(`IG 文案第一行不對：${c.lines[0]}`);
      if (!/^\d+\/\d+\(.\)( → \d+\/\d+\(.\))? 這期間還可以去 /.test(c.lines[1] || "")) problems.push(`IG 文案第二行不對：${c.lines[1]}`);
      if (!/^機票傳送門 tw\.trip\.com\/[A-Z]{3}-[A-Z]{3}$/.test(c.lines[2] || "")) problems.push(`IG 文案第三行不對：${c.lines[2]}`);
      if (!c.link.includes("Allianceid=7106961")) problems.push(`機票傳送門不是聯盟連結：${c.link}`);
    }
    // 開頭依航空公司換說法（虎航）
    const hooks = await page.evaluate(() => { const c = [...document.querySelectorAll("#flightList .card.ig")].find(x => x.querySelector(".ig-head .ig-name").textContent === "台灣虎航");
      if (!c) return null; const line = c.querySelector(".ig-cap p").textContent.replace(/^台灣虎航\s*/, ""); return { line, ok: [...HOOKS_AIR.IT, ...HOOKS].some(h => line.startsWith(h)) || /^比平常便宜 \d+%/.test(line) }; });
    if (hooks && !hooks.ok) problems.push(`虎航的 IG 開頭不在說法清單裡：${hooks.line}`);
    // 有活動的日子：文案寫出那個活動（香港 12/31 跨年煙火）
    const evLine = await page.evaluate(() => { const y = Number(todayTW().slice(0, 4)); return duringOf({ o: "TPE", d: "HKG", dep: `${y}-12-30`, ret: `${y + 1}-01-02` }); });
    if (!evLine || !evLine.t.includes("維港跨年煙火")) problems.push(`12/30～1/2 的香港文案應該寫維港跨年煙火：${JSON.stringify(evLine)}`);
    // 滑照片：圓點、1/N 跟著變，不會打開價格日曆
    await page.evaluate(() => { const t = document.querySelector("#flightList .card.ig .ig-track"); t.scrollTo({ left: t.clientWidth * 2 }); });
    await page.waitForTimeout(500);
    const sw = await page.evaluate(() => { const c = document.querySelector("#flightList .card.ig"); return { i: c.querySelector(".ig-ph").dataset.i, cnt: c.querySelector(".ig-cnt")?.textContent, on: [...c.querySelectorAll(".ig-dots i")].findIndex(x => x.classList.contains("on")), open: !document.querySelector("#sheet").classList.contains("hidden") }; });
    if (sw.i !== "2" || !/^3\//.test(sw.cnt || "") || sw.on !== 2 || sw.open) problems.push(`IG 照片滑到第 3 張後，圓點／1/N 不對：${JSON.stringify(sw)}`);
    // 照片抓不到的那一張要拿掉，圓點跟著少一顆
    const rm = await page.evaluate(() => { const c = document.querySelector("#flightList .card.ig"), n0 = c.querySelectorAll(".ig-sl").length, im = c.querySelector(".ig-sl:last-child img.bgimg");
      if (!im || n0 < 2) return null; giveUp(im); return { n0, n1: c.querySelectorAll(".ig-sl").length, dots: c.querySelectorAll(".ig-dots i").length }; });
    if (rm && (rm.n1 !== rm.n0 - 1 || (rm.n1 > 1 && rm.dots !== rm.n1))) problems.push(`IG 照片抓不到時沒有拿掉那一張：${JSON.stringify(rm)}`);
    // 點文案（不是連結）＝打開價格日曆；點機票傳送門＝直接去 Trip.com（trip_sub1＝post），不打開價格日曆
    await page.click("#flightList .card.ig .ig-cap .ig-date");
    await page.waitForSelector("#sheet:not(.hidden) .opt", { timeout: 3000 }).catch(() => problems.push("點 IG 文案沒有打開價格日曆"));
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    const pop = page.waitForEvent("popup", { timeout: 4000 }).catch(() => null);
    await page.click("#flightList .card.ig .ig-cap .ig-link");
    const pp = await pop; let sub = null; if (pp) { await pp.waitForURL(/trip\.com/, { timeout: 4000 }).catch(() => {}); sub = new URL(pp.url()).searchParams.get("trip_sub1"); await pp.close(); }
    if (sub !== "howtravle_ig_test_post") problems.push(`機票傳送門的 trip_sub1 應為 howtravle_ig_test_post：${sub}`);
    if (!(await page.$eval("#sheet", e => e.classList.contains("hidden")))) problems.push("點機票傳送門不該同時打開價格日曆");
    // 鍵盤：照片上按 Enter 打開價格日曆
    await page.focus("#flightList .card.ig .ig-ph"); await page.keyboard.press("Enter");
    await page.waitForSelector("#sheet:not(.hidden) .opt", { timeout: 3000 }).catch(() => problems.push("IG 照片按 Enter 沒有打開價格日曆"));
    await checkLinks(page, "IG 機票卡", "howtravle_ig_test");
    await page.close();
  }

  // 手機（觸控）：手指碰到 IG 照片時，卡片不能縮、照片外框不能變暗或有濾鏡動畫——iPhone Safari 會把正在滑的照片取消掉（滑不動）。
  // 手指往左滑換到第 2 張、不打開價格日曆；輕點照片打開價格日曆
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "no-preference" });
    const page = await ctx.newPage();
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json", body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    // 照片用固定的假圖（不靠網路）：不然滑到一半有照片抓不到被拿掉，張數、第幾張會跟著變
    const pic = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="960"><rect width="100%" height="100%" fill="#3b6ea5"/></svg>`;
    await page.route("https://en.wikipedia.org/w/api.php**", r => { const ts = new URL(r.request().url()).searchParams.get("titles").split("|");
      r.fulfill({ contentType: "application/json", body: JSON.stringify({ query: { pages: ts.map(t => ({ title: t, thumbnail: { source: `https://img.mock/${encodeURIComponent(t)}.svg` } })) } }) }); });
    await page.route(/^https:\/\/(img\.mock|commons\.wikimedia\.org|upload\.wikimedia\.org)\//, r => r.fulfill({ contentType: "image/svg+xml", body: pic }));
    await page.goto(base); await page.waitForSelector("#flightList .card.ig .ig-cnt");
    const ph = await page.$("#flightList .card.ig .ig-ph:has(.ig-cnt)");
    await page.waitForFunction(e => e.querySelector(".ig-sl .bgimg.ok"), ph, { timeout: 5000 }).catch(() => {});
    await ph.scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
    const b = await ph.boundingBox(), cx = Math.round(b.x + b.width / 2), cy = Math.round(b.y + b.height / 2);
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const look = () => ph.evaluate(e => { const c = e.closest(".card"), s = getComputedStyle(e), tp = s.transitionProperty.split(", "), td = s.transitionDuration.split(", ");
      return { press: c.classList.contains("press"), scale: getComputedStyle(c).scale, filter: s.filter,
        filterAnim: tp.some((p, k) => (p === "filter" || p === "all") && parseFloat(td[k % td.length]) > 0),
        cnt: e.querySelector(".ig-cnt")?.textContent || "", open: !document.querySelector("#sheet").classList.contains("hidden") }; });
    await touch("touchStart", cx + 120, cy); await page.waitForTimeout(250);
    const down = await look();
    if (down.press || !["none", "1"].includes(down.scale) || down.filter !== "none") problems.push(`手指碰到 IG 照片時，卡片縮了或照片外框變暗（iPhone 會滑不動）：${JSON.stringify(down)}`);
    if (down.filterAnim) problems.push("IG 照片外框不能有濾鏡動畫（iPhone 會滑不動）");
    for (let i = 1; i <= 12; i++) { await touch("touchMove", cx + 120 - i * 20, cy); await page.waitForTimeout(16); }
    await touch("touchEnd"); await page.waitForTimeout(900);
    const after = await look();
    if (!/^2\//.test(after.cnt)) problems.push(`手指往左滑，IG 照片沒有換到第 2 張：${after.cnt}`);
    if (after.open) problems.push("左右滑 IG 照片不該打開價格日曆");
    await touch("touchStart", cx, cy); await page.waitForTimeout(60); await touch("touchEnd");
    await page.waitForSelector("#sheet:not(.hidden) .opt", { timeout: 3000 }).catch(() => problems.push("手機輕點 IG 照片沒有打開價格日曆"));
    await ctx.close();
  }

  // 同一組條件（日本＋直飛）：大圖、雷達、限時動態、清單看到的城市和價格要一樣；價格日曆也照直飛
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json", body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    await page.goto(base); await page.waitForSelector("#flightList .card");
    await setClick(page, '#countries button[data-v="JP"]');
    await setClick(page, '#filters button[data-v="direct"]');
    const st = await page.evaluate(() => {
      const slides = [...document.querySelectorAll("#hero .slide")].map(s => ({ city: s.querySelector("h2")?.textContent || "", price: Number(s.querySelector(".pass strong[data-v]")?.dataset.v), eb: s.querySelector(".eyebrow")?.textContent || "",
        d: (s.querySelector(".pass")?.dataset.route || "-").split("-")[1] }));
      const cards = [...document.querySelectorAll("#flightList .card.ig")].map(c => ({ city: c.querySelector(".cty").textContent, price: Number(c.querySelector(".ig-price strong").dataset.v) }));
      const notJP = (d) => countryOf(d) !== "JP";
      return { slides, cards, heroNotDirect: cheapestPerCity(listFiltered()).filter(f => !f.direct).length,
        radarBad: [...document.querySelectorAll("#radar .pt")].map(g => g.dataset.route.split("-")[1]).filter(notJP),
        storyBad: [...document.querySelectorAll("#tiles .tile.story")].map(t => t.dataset.route.split("-")[1]).filter(notJP) };
    });
    if (!st.slides.length) problems.push("選了日本＋直飛，大圖沒有東西");
    if (await page.evaluate((ds) => ds.some(d => d && countryOf(d) !== "JP"), st.slides.map(s => s.d))) problems.push(`選了日本，大圖還出現其他國家：${st.slides.map(s => s.city)}`);
    if (st.slides.some(s => !s.eb.includes("日本") || !s.eb.includes("直飛"))) problems.push(`大圖小標沒寫出套用的條件：${st.slides.map(s => s.eb)}`);
    if (st.slides[0] && st.cards[0] && (st.slides[0].city !== st.cards[0].city || st.slides[0].price !== st.cards[0].price)) problems.push(`大圖第一名跟清單第一張不一樣：${JSON.stringify([st.slides[0], st.cards[0]])}`);
    for (const s of st.slides) { const c = st.cards.find(x => x.city === s.city); if (c && c.price !== s.price) problems.push(`大圖和清單同一個城市價格不一樣：${s.city} ${s.price}／${c.price}`); }
    if (st.heroNotDirect) problems.push("選了直飛，畫面上還有轉機的票");
    if (st.radarBad.length) problems.push(`選了日本，雷達還出現其他國家：${st.radarBad}`);
    if (st.storyBad.length) problems.push(`選了日本，限時動態還出現其他國家：${st.storyBad}`);
    // 價格日曆：大阪只剩直飛；寫出「已套用：直飛」；按「不套用條件」才看到轉機，再按「只看符合條件的」回來
    await page.evaluate(() => { sheetFrom = ""; openRoute("TPE", "OSA"); });
    await page.waitForSelector("#sheet:not(.hidden) .opt");
    const rows = () => page.$$eval("#sheet .opt-list .opt .d2, #sheet .t3-row small", els => els.map(e => e.textContent));
    const r1 = await rows(), ap1 = await page.textContent("#sheet .sh-applied").catch(() => "");
    if (r1.some(t => t.includes("轉機"))) problems.push(`選了直飛，價格日曆還有轉機的日期：${r1}`);
    if (!ap1.includes("已套用") || !ap1.includes("直飛")) problems.push(`價格日曆沒寫出套用的條件：${ap1}`);
    await page.click("#sheet [data-routeall]"); await page.waitForTimeout(200);
    const r2 = await rows();
    if (!r2.some(t => t.includes("轉機"))) problems.push("按「不套用條件」後還是看不到轉機的日期");
    if (!(await page.$("#sheet [data-routefilt]"))) problems.push("不套用條件時，要有「只看符合條件的」按鈕");
    await page.click("#sheet [data-routefilt]"); await page.waitForTimeout(200);
    if ((await rows()).some(t => t.includes("轉機"))) problems.push("按「只看符合條件的」後又出現轉機的日期");
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    // 點卡片打開價格日曆：大圖下面第一個就是日期，「你點的」那組放最上面
    const fc = await page.$("#flightList .card.ig .ig-ph"); await fc.scrollIntoViewIfNeeded();
    const fb = await fc.boundingBox(); await page.mouse.click(fb.x + fb.width / 2, fb.y + fb.height / 2);
    await page.waitForSelector("#sheet:not(.hidden) .t3");
    const tp = await page.evaluate(() => ({ me: document.querySelector("#sheet .t3-row.me")?.dataset.tdep || "", want: document.querySelector("#flightList .card.ig").dataset.fdep,
      first: document.querySelector("#sheet .sh-body").firstElementChild?.className || "", n: document.querySelectorAll("#sheet .t3-row").length,
      prices: [...document.querySelectorAll("#sheet .t3-row:not(.me) .t3-p strong")].map(e => Number(e.textContent.replace(/[^0-9]/g, ""))) }));
    if (tp.me !== tp.want) problems.push(`價格日曆最上面沒有先放你點的那組：${tp.me}（應為 ${tp.want}）`);
    if (!/\bt3\b/.test(tp.first)) problems.push(`價格日曆大圖下面第一個應該是日期：${tp.first}`);
    if (tp.n < 1 || tp.n > 4) problems.push(`價格日曆最上面應該是 1～4 組：${tp.n}`);
    if (tp.prices.some((p, i) => i && p < tp.prices[i - 1])) problems.push(`最上面那幾組沒有從便宜排到貴：${tp.prices}`);
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    // 清除條件：大圖小標不再寫日本、直飛
    await page.evaluate(() => clearFilters()); await page.waitForTimeout(200);
    const eb = await page.$eval("#hero .slide .eyebrow", e => e.textContent).catch(() => "");
    if (/日本|直飛/.test(eb)) problems.push(`清除條件後，大圖小標還寫著條件：${eb}`);
    await page.close();
  }

  // 記住上次的設定：關掉再打開還是同一組航線；分享連結打開時照連結、不蓋掉存的設定
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json", body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    const page = await ctx.newPage();
    await page.goto(base); await page.waitForSelector("#flightList .card");
    await setClick(page, '#origin button[data-v="KHH"]');
    await setClick(page, '#countries button[data-v="TH"]');
    await setClick(page, '#airType button[data-v="lcc"]');
    await setClick(page, '#tripType button[data-v="ow"]');
    await setClick(page, '#filters button[data-v="direct"]');
    const want = await page.evaluate(() => JSON.stringify({ o: [...state.origins], c: [...state.countries], k: [...state.conds].sort(), t: state.type, mode: state.mode }));
    await page.close();
    const p2 = await ctx.newPage(); await p2.goto(base); await p2.waitForSelector("#flightList .card, #flightList .empty");
    const got = await p2.evaluate(() => JSON.stringify({ o: [...state.origins], c: [...state.countries], k: [...state.conds].sort(), t: state.type, mode: state.mode }));
    if (got !== want) problems.push(`重新打開後沒有記住上次的設定：${got}（應為 ${want}）`);
    const ui = await p2.evaluate(() => ({ air: document.querySelector('#airType [aria-pressed="true"]')?.dataset.v, trip: document.querySelector('#tripType [aria-pressed="true"]')?.dataset.v, khh: document.querySelector('#origin [data-v="KHH"]').getAttribute("aria-pressed") }));
    if (ui.air !== "lcc" || ui.trip !== "ow" || ui.khh !== "true") problems.push(`重新打開後選航線的按鈕沒有跟著上次的設定：${JSON.stringify(ui)}`);
    await p2.close();
    // 分享連結：照連結打開，不套用、也不蓋掉存的設定
    const p3 = await ctx.newPage(); await p3.goto(base + "?route=TPE-OSA&src=share");
    await p3.waitForSelector("#sheet:not(.hidden) .opt", { timeout: 5000 }).catch(() => problems.push("有存設定時，分享連結還是要打開那條航線"));
    if ((await p3.evaluate(() => state.origins.size))) problems.push("分享連結打開時不該套用存的出發地");
    await p3.close();
    const p4 = await ctx.newPage(); await p4.goto(base); await p4.waitForSelector("#flightList .card, #flightList .empty");
    if ((await p4.evaluate(() => JSON.stringify({ o: [...state.origins], c: [...state.countries], k: [...state.conds].sort(), t: state.type, mode: state.mode }))) !== want) problems.push("打開分享連結後，原本存的設定被蓋掉了");
    // 已經過去的月份不要
    await p4.evaluate(() => { const p = JSON.parse(localStorage.getItem(PREFS_KEY)); p.m = ["2020-01", todayTW().slice(0, 7)]; localStorage.setItem(PREFS_KEY, JSON.stringify(p)); });
    await p4.reload(); await p4.waitForSelector("#flightList .card, #flightList .empty");
    if (await p4.evaluate(() => state.months.has("2020-01"))) problems.push("存的設定裡已經過去的月份不該再套用");
    await ctx.close();
  }

  // iPhone Safari：網址列出現時畫面變矮（面板外框跟著變矮），面板頂端和 ✕ 也要看得到、點得到
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json", body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    await page.goto(base); await page.waitForSelector("#flightList .card");
    for (const [open, sel] of [[() => openSet(), "#setSheet"], [() => openRoute("TPE", "OSA"), "#sheet"]]) {
      await page.evaluate(open); await page.waitForTimeout(400);
      const r = await page.evaluate((sel) => { const sh = document.querySelector(sel); sh.style.top = "110px"; sh.style.bottom = "90px"; // 模擬上方網址列、下方工具列佔掉的高度
        const p = sh.querySelector(".sheet-panel").getBoundingClientRect(), x = sh.querySelector(".sheet-x").getBoundingClientRect(), s = sh.getBoundingClientRect();
        const hit = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2);
        const out = { panelTop: Math.round(p.top), sheetTop: Math.round(s.top), xTop: Math.round(x.top), xHit: !!(hit && hit.closest(".sheet-x")) };
        sh.style.top = ""; sh.style.bottom = ""; return out; }, sel);
      if (r.panelTop < r.sheetTop || r.xTop < r.sheetTop || !r.xHit) problems.push(`${sel} 畫面變矮時面板頂端或 ✕ 被擋住：${JSON.stringify(r)}`);
      await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    }
    await page.close();
  }

  // 點出去的位置：點的當下 trip_sub1 變成「howtravle(_src)_位置」，後台能分開看
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    // 這一段用「大阪有很多組日期」的資料（多 14 組比較貴的），才量得到日期清單收合
    const MANY = { ...MOCK, rows: [...MOCK.rows, ...Array.from({ length: 14 }, (_, i) => row("TPE", "OSA", "TPE", "KIX", day(30 + i), day(34 + i), 9000 + i * 111))] };
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json",
      body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MANY) }));
    // trip.com 回一個空白頁，新分頁才有真正打開的網址可以讀
    await page.context().route(/trip\.com/, r => r.fulfill({ contentType: "text/html", body: "<html></html>" }));
    await page.goto(base + "?src=ig_test"); await page.waitForSelector("#flightList .card");
    const sub1Of = async (clickFn) => {
      const pop = page.waitForEvent("popup", { timeout: 4000 }).catch(() => null);
      await clickFn();
      const p = await pop; if (!p) return null;
      await p.waitForURL(/trip\.com/, { timeout: 4000 }).catch(() => {});
      const u = p.url(); await p.close();
      try { const q = new URL(u).searchParams; lastSub2 = q.get("trip_sub2"); return q.get("trip_sub1"); } catch(e) { return u; }
    };
    let lastSub2 = null;
    // 大圖的登機證：先打開價格日曆（不直接跳 Trip.com）；在日曆裡訂票記 calbook＋from_hero
    const heroPop = page.waitForEvent("popup", { timeout: 1500 }).catch(() => null);
    await page.click("#hero .slide:first-child .pass");
    await page.waitForSelector("#sheet:not(.hidden) .sh-sticky .cta", { timeout: 3000 }).catch(() => problems.push("點大圖的登機證沒有打開價格日曆"));
    if (await heroPop) problems.push("點大圖的登機證直接跳去 Trip.com（應先打開價格日曆）");
    const hb = await sub1Of(() => page.click("#sheet .sh-sticky .cta"));
    if (hb !== "howtravle_ig_test_calbook" || lastSub2 !== "from_hero") problems.push(`從大圖打開的價格日曆追蹤不對：${hb}／${lastSub2}`);
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    await page.evaluate(() => { sheetFrom = ""; });
    // 價格日曆底部的訂票按鈕
    await page.evaluate(() => openRoute("TPE", "OSA")); await page.waitForSelector("#sheet .sh-sticky .cta");
    const cb = await sub1Of(() => page.click("#sheet .sh-sticky .cta"));
    if (cb !== "howtravle_ig_test_calbook") problems.push(`價格日曆訂票按鈕的 trip_sub1 不對：${cb}`);
    const co = await sub1Of(() => page.click("#sheet .opt"));
    if (co !== "howtravle_ig_test_calopt") problems.push(`價格日曆日期選項的 trip_sub1 不對：${co}`);
    const ct = await sub1Of(() => page.click("#sheet .t3 .t3-row"));
    if (ct !== "howtravle_ig_test_caltop") problems.push(`價格日曆最上面那幾組的 trip_sub1 應為 caltop：${ct}`);
    if (lastSub2) problems.push(`不是從卡片打開的價格日曆不該帶 trip_sub2：${lastSub2}`);
    // 機票卡和日期選項：廉航寫「託運另購」
    if (!(await page.$$eval("#flightList .card .bag-mini.lcc", els => els.some(e => e.textContent.includes("託運另購"))))) problems.push("廉航機票卡沒有寫「託運另購」");
    if (!(await page.$$eval("#sheet .opt .d2", els => els.some(e => e.textContent.includes("託運另購"))))) problems.push("價格日曆的日期選項沒有寫「託運另購」");
    // 幾組日期：先顯示最便宜的 6 組，其他收起來；第一組標「最便宜」；按「再看」全部展開
    const shown = () => page.$$eval("#sheet .opt", els => els.filter(e => e.offsetParent).length);
    const nAll = await page.$$eval("#sheet .opt", els => els.length);
    if (nAll <= 8) problems.push(`測試資料的大阪應該有很多組日期：${nAll}`);
    if (await shown() !== 6) problems.push(`幾組日期一開始應該只顯示 6 組：${await shown()}`);
    if (!/最便宜/.test(await page.textContent("#sheet .opt.best .pp > span").catch(() => ""))) problems.push("最便宜的那組沒有標「最便宜」");
    const moreTxt = await page.textContent("#sheet .opt-more").catch(() => "");
    if (!moreTxt.includes(`再看 ${nAll - 6} 組`)) problems.push(`「再看」按鈕的組數不對：${moreTxt}`);
    // 點日曆上一個被收起來的日期：清單自動展開並標出那一組
    const hiddenDep = await page.evaluate(() => { const x = [...document.querySelectorAll("#sheet .opt.x")].pop(); return x ? x.dataset.dep : ""; });
    if (!hiddenDep) problems.push(`幾組日期沒有收起來的組（共 ${nAll} 組）`);
    else { await page.click(`#sheet .day[data-day="${hiddenDep}"]`); await page.waitForTimeout(500); }
    if (await shown() !== nAll) problems.push("點日曆上被收起來的日期，清單沒有展開");
    if (!(await page.$eval(`#sheet .opt.hi`, e => !!e.offsetParent).catch(() => false))) problems.push("點日曆日期後，對應的那組沒有顯示出來");
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    await page.evaluate(() => openRoute("TPE", "OSA")); await page.waitForSelector("#sheet .opt-more");
    await page.click("#sheet .opt-more");
    if (await shown() !== nAll) problems.push("按「再看」沒有展開全部日期");
    if (await page.$eval("#sheet .opt-more", e => !!e.offsetParent).catch(() => false)) problems.push("展開後「再看」按鈕還在");
    // 日曆：已經整週過去的那幾排不畫；沒有票的日子不是灰色方塊
    const calInfo = await page.evaluate(() => {
      const t = todayTW(), cal = [...document.querySelectorAll("#sheet .cal")].find(c => c.querySelector("h4").textContent.includes(`${Number(t.slice(5, 7))} 月`));
      if (!cal) return null;
      const ns = [...cal.querySelectorAll(".day:not(.blank) .n")].map(e => Number(e.textContent));
      const nil = cal.querySelector(".day.nil");
      return { first: ns[0], want: Math.max(1, Number(t.slice(8)) - parseD(t).getUTCDay()), cols: (cal.querySelectorAll(".cal-grid > *").length) % 7,
        nilBg: nil ? getComputedStyle(nil).backgroundColor : "" };
    });
    if (calInfo) {
      if (calInfo.first !== calInfo.want) problems.push(`這個月的日曆應該從 ${calInfo.want} 號那一週開始：${calInfo.first}`);
      if (calInfo.nilBg && calInfo.nilBg !== "rgba(0, 0, 0, 0)") problems.push(`沒有票的日子不該有底色：${calInfo.nilBg}`);
    }
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    // 香港：廉航和傳統航空都有 → 價格日曆有「廉航 vs 傳統航空」，點傳統航空那格記 calvs
    await page.evaluate(() => { sheetFrom = ""; openRoute("TPE", "HKG"); }); await page.waitForSelector("#sheet:not(.hidden) .opt");
    const vsInfo = await page.evaluate(() => { const c = [...document.querySelectorAll("#sheet .vs .vs-c")]; return { n: c.length, t: c.map(x => x.textContent.replace(/\s+/g, " ")), say: document.querySelector("#sheet .vs-say")?.textContent || "" }; });
    if (vsInfo.n !== 2) problems.push(`香港應該有「廉航 vs 傳統航空」兩格：${vsInfo.n}`);
    else {
      if (!vsInfo.t[0].includes("託運另購") || !vsInfo.t[1].includes("含託運")) problems.push(`廉航 vs 傳統航空的行李說明不對：${vsInfo.t}`);
      if (!/NT\$5,111/.test(vsInfo.t[1])) problems.push(`傳統航空最低價應該是國泰 5,111：${vsInfo.t[1]}`);
      if (!/便宜|划算|貴/.test(vsInfo.say)) problems.push(`廉航 vs 傳統航空沒有給建議：${vsInfo.say}`);
      const cv = await sub1Of(() => page.click("#sheet .vs .vs-c.fsc"));
      if (cv !== "howtravle_ig_test_calvs") problems.push(`廉航 vs 傳統航空點出去的 trip_sub1 不對：${cv}`);
    }
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    // 從機票卡打開的價格日曆：trip_sub1 一樣是 calopt，trip_sub2 記 from_card；從限時動態打開記 from_story
    const fc = await page.$("#flightList .card .ig-ph"); await fc.scrollIntoViewIfNeeded();
    const fb = await fc.boundingBox(); await page.mouse.click(fb.x + fb.width / 2, fb.y + fb.height / 2);
    await page.waitForSelector("#sheet:not(.hidden) .opt");
    const c1 = await sub1Of(() => page.click("#sheet .opt"));
    if (c1 !== "howtravle_ig_test_calopt" || lastSub2 !== "from_card") problems.push(`從卡片打開的價格日曆追蹤不對：${c1}／${lastSub2}`);
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    await page.evaluate(() => scrollTo(0, 0)); await page.click("#tiles .tile.story"); await page.waitForSelector("#sheet:not(.hidden) .sh-sticky .cta");
    const c2 = await sub1Of(() => page.click("#sheet .sh-sticky .cta"));
    if (c2 !== "howtravle_ig_test_calbook" || lastSub2 !== "from_story") problems.push(`從限時動態打開的價格日曆追蹤不對：${c2}／${lastSub2}`);
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    // 限時動態那排：右邊還有城市時右邊淡出；電腦有箭頭，按了往右滑、左邊箭頭出現
    const st = async () => page.evaluate(() => { const w = document.querySelector(".stories-wrap"), t = document.querySelector("#tiles"), vis = (q) => { const e = w.querySelector(q); return !!e && getComputedStyle(e).display !== "none"; };
      return { more: t.scrollWidth > t.clientWidth + 4, l: w.classList.contains("more-l"), r: w.classList.contains("more-r"), prev: vis(".st-nav.prev"), next: vis(".st-nav.next"), x: t.scrollLeft,
        cut: [...t.children].filter(k => { const l = k.offsetLeft - t.scrollLeft; return l < t.clientWidth - 2 && l + k.offsetWidth > t.clientWidth + 2; }).map(k => ({ o: Number(k.style.opacity || 1), f: (t.clientWidth - (k.offsetLeft - t.scrollLeft)) / k.offsetWidth })) }; });
    const s0 = await st();
    if (s0.more) {
      if (!s0.r || s0.l) problems.push(`限時動態一開始應該只有右邊還有：${JSON.stringify(s0)}`);
      if (s0.cut.some(c => c.f < 0.55 ? !(c.o < 1) : c.f > 0.65 && c.o < 1)) problems.push(`限時動態靠邊的圈圈：切掉一大半的要變淡、露出六成以上的不淡：${JSON.stringify(s0.cut)}`);
      if (page.viewportSize().width >= 760) {
        if (!s0.next || s0.prev) problems.push(`電腦版限時動態一開始應該只有右箭頭：${JSON.stringify(s0)}`);
        await page.click(".st-nav.next"); await page.waitForTimeout(900);
        const s1 = await st();
        if (!(s1.x > s0.x + 50)) problems.push("按限時動態右箭頭沒有往右滑");
        if (!s1.prev) problems.push("限時動態往右滑之後左箭頭沒有出現");
        await page.click(".st-nav.prev"); await page.waitForTimeout(900);
      }
    }
    // 酒店城市卡
    await page.click('.tabs button[data-tab="hotels"]');
    const hc = await sub1Of(async () => { const c = await page.$("#hotelCities .card .card-link"); await c.scrollIntoViewIfNeeded(); const b = await c.boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height * 0.3); });
    if (hc !== "howtravle_ig_test_hotelcity") problems.push(`酒店城市卡的 trip_sub1 不對：${hc}`);
    // 聯盟編號不能被動到
    const href = await page.$eval("#hotelCities .card .card-link", a => a.href);
    const u = new URL(href);
    if (u.searchParams.get("Allianceid") !== ALLIANCE || u.searchParams.get("SID") !== SID) problems.push("標位置時聯盟編號被改掉了");
    await page.close();
  }

  // 再次打開秒開：第一次存下資料；第二次網路很慢時先用存的畫出卡片，新資料到了整個換掉（舊價格不留）
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p1 = await ctx.newPage();
    await p1.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json",
      body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    await p1.goto(base); await p1.waitForSelector("#flightList .card");
    const saved = await p1.evaluate(() => { try { return JSON.parse(localStorage.getItem("howtravle_data_v1")).rows.length; } catch(e) { return 0; } });
    if (!saved) problems.push("第一次打開沒有存下資料（再次打開不會秒開）");
    await p1.close();
    // 新資料：富國島那條航線沒了（傳統航空資料也沒有富國島）、大阪變便宜
    const FRESH = { updated_at: new Date().toISOString(), rows: MOCK.rows.filter(r => r.destination !== "PQC").map(r => r.destination === "OSA" ? { ...r, price: r.price - 1000 } : r) };
    let release; const gate = new Promise(r => { release = r; });
    const p2 = await ctx.newPage();
    await p2.route("**/*workers.dev/**", async r => { await gate; r.fulfill({ contentType: "application/json",
      body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : FRESH) }); });
    await p2.goto(base);
    await p2.waitForSelector("#flightList .card", { timeout: 1500 }).catch(() => problems.push("再次打開時網路慢，沒有先用存的資料畫出卡片"));
    if (!(await p2.textContent("#updated")).includes("正在更新")) problems.push("用存的資料時沒有標示「正在更新」");
    if (!(await p2.evaluate(() => state.flights.some(f => canon(f.d) === "PQC")))) problems.push("存的資料裡應該還有富國島");
    release();
    await p2.waitForFunction(() => !document.querySelector("#updated").textContent.includes("正在更新"), null, { timeout: 5000 }).catch(() => problems.push("新資料到了沒有換掉「正在更新」"));
    const after = await p2.evaluate(() => ({ sel: state.flights.some(f => canon(f.d) === "PQC"),
      osa: Math.min(...state.flights.filter(f => canon(f.d) === "OSA").map(f => f.price)) }));
    if (after.sel) problems.push("新資料到了，已經沒有的航線（富國島）還留在畫面資料裡");
    if (after.osa !== 4980) problems.push(`新資料到了，大阪價格沒有更新：${after.osa}`);
    // 超過 6 小時的舊資料不用
    await p2.evaluate(() => { const c = JSON.parse(localStorage.getItem("howtravle_data_v1")); c.t = Date.now() - 7 * 3600e3; localStorage.setItem("howtravle_data_v1", JSON.stringify(c)); });
    const p3 = await ctx.newPage();
    await p3.route("**/*workers.dev/**", r => new Promise(() => {})); // 永遠不回
    await p3.goto(base); await p3.waitForTimeout(1200);
    if (await p3.$("#flightList .card")) problems.push("超過 6 小時的舊資料不該拿來顯示");
    await ctx.close();
  }

  // 酒店城市卡：順便看機票（就算機票分頁選了別的出發地，也找全部出發地最便宜的來回）；回到最上面的小飛機
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json",
      body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    await page.goto(base); await page.waitForSelector("#flightList .card");
    await setClick(page, '#origin button[data-v="KHH"]');
    await page.click('.tabs button[data-tab="hotels"]');
    const fly = await page.$('#hotelCities .hc-fly[data-hroute$="-OSA"]');
    if (!fly) problems.push("大阪酒店卡沒有「來回機票」");
    else {
      if (!(await fly.textContent()).includes("5,980")) problems.push(`大阪酒店卡的機票價格不對：${await fly.textContent()}`);
      await fly.click();
      await page.waitForSelector("#sheet:not(.hidden) .opt", { timeout: 3000 }).catch(() => problems.push("點酒店卡的機票沒有打開價格日曆"));
      const head = await page.textContent("#sheet .sh-head .city").catch(() => "");
      if (!head.includes("大阪")) problems.push(`酒店卡打開的價格日曆不是大阪：${head}`);
      const pops = []; page.on("popup", p => pops.push(p)); await page.waitForTimeout(200);
      if (pops.length) problems.push("點酒店卡的機票不該直接打開 Trip.com 酒店頁");
      await page.keyboard.press("Escape");
    }
    if ((await page.evaluate(() => [...state.origins].join())) !== "KHH") problems.push("看酒店卡機票價格後，機票分頁原本選的出發地被改掉");
    // 回到最上面
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(300);
    if (!(await page.isVisible("#toTop.show"))) problems.push("捲到很下面沒有出現「回到最上面」");
    await page.click("#toTop"); await page.waitForTimeout(400);
    if ((await page.evaluate(() => scrollY)) > 5) problems.push("按「回到最上面」沒有回到頂端");
    await page.waitForTimeout(300);
    if (await page.isVisible("#toTop.show")) problems.push("回到頂端後「回到最上面」應該收起來");
    await page.close();
  }

  // 電腦滑鼠：機票卡照片跟著滑鼠傾斜、有光；滑鼠離開恢復
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "no-preference" });
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json",
      body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    await page.goto(base);
    await page.waitForSelector("#flightList .card .ig-ph");
    const ph = await page.$("#flightList .card .ig-ph"); await ph.scrollIntoViewIfNeeded(); await page.waitForTimeout(2600); // 等抓不到的照片重試完、拿掉
    const b = await ph.boundingBox();
    // 滑鼠移到照片上：右箭頭出現、左箭頭（第一張）不出現；按右箭頭換到第 2 張，圓點、1/5 跟著變
    await page.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.5); await page.waitForTimeout(200);
    const nv = await ph.evaluate(e => ({ next: getComputedStyle(e.querySelector(".ig-nav.next")).display, prev: getComputedStyle(e.querySelector(".ig-nav.prev")).display }));
    if (nv.next === "none" || nv.prev !== "none") problems.push(`電腦滑鼠移到 IG 照片上，箭頭顯示不對：${JSON.stringify(nv)}`);
    await page.click("#flightList .card .ig-ph .ig-nav.next"); await page.waitForTimeout(900);
    const st2 = await ph.evaluate(e => ({ i: e.dataset.i, cnt: e.querySelector(".ig-cnt").textContent, on: [...e.closest(".card").querySelectorAll(".ig-dots i")].findIndex(x => x.classList.contains("on")), open: !document.querySelector("#sheet").classList.contains("hidden") }));
    if (st2.i !== "1" || !/^2\//.test(st2.cnt) || st2.on !== 1) problems.push(`按 IG 照片的右箭頭沒有換到第 2 張：${JSON.stringify(st2)}`);
    if (st2.open) problems.push("按 IG 照片的箭頭不該打開價格日曆");
    // IG 卡片不傾斜（照片在白色貼文框裡）
    await page.mouse.move(b.x + b.width * 0.9, b.y + b.height * 0.1); await page.mouse.move(b.x + b.width * 0.85, b.y + b.height * 0.15);
    if (await ph.evaluate(e => e.closest(".card").classList.contains("tilt"))) problems.push("IG 機票卡不該傾斜");
    await page.close();
  }

  // 精簡版：沒有手動精選就不顯示精選區；清除地區、沒票時的按鈕、連假日期、分享失敗時的連結框
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json",
      body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    await page.route("**/picks.json", r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) }));
    await page.goto(base);
    await page.waitForSelector("#flightList .card");
    if (await page.isVisible("#picks")) problems.push("沒有手動精選時不該顯示精選區");
    for (const gone of ["#intro", "#quick", "#countdown", "#weekendSec", "#radarRank", "#toFilter", "#shareSite", "#budget"])
      if (await page.$(gone)) problems.push(`精簡版不該再有：${gone}`);
    // 讓人想出國的小資訊：季節對到對的城市、平均氣溫、當地時間、城市一句話
    const seasonCases = await page.evaluate(() => [
      ["TYO", 11, "賞楓季"], ["OKA", 11, "暖冬避寒"], ["OKA", 2, "緋寒櫻季"], ["CJU", 1, null], ["SEL", 1, "滑雪季"],
      ["BKK", 4, "潑水節"], ["SPK", 2, "雪祭"], ["HKG", 12, "聖誕燈飾"], ["DAD", 5, "海灘季"], ["TYO", 6, null],
    ].map(([c, m, want]) => { const got = (seasonOf(c, m) || {}).t || null; return got === want ? "" : `${c} ${m}月 應為 ${want}，實際 ${got}`; }).filter(Boolean));
    if (seasonCases.length) problems.push("季節標籤對錯城市：" + seasonCases.join("；"));
    if ((await page.evaluate(() => tempOf("NRT", 1))) !== 5) problems.push("機場代碼查不到城市的平均氣溫");
    if (!/^\d\d:\d\d$/.test(await page.evaluate(() => localTime("BKK")))) problems.push("當地時間格式不對");
    // 整趟旅費：機票＋平價酒店每晚參考價 × 晚數（東京 4 晚 × 2,000）
    const tc = await page.evaluate(() => tripCost({ d: "NRT", price: 6890, dep: "2026-11-14", ret: "2026-11-18" }));
    if (!tc || tc.nights !== 4 || tc.hotel !== 8000 || tc.total !== 14890 || tc.pair !== 10890) problems.push(`整趟旅費算錯：${JSON.stringify(tc)}`);
    const tcOw = await page.evaluate(() => tripCost({ d: "BKK", price: 3000, dep: "2026-11-14" }));
    if (!tcOw || tcOw.nights !== 3) problems.push(`單程的整趟旅費應以 3 晚估：${JSON.stringify(tcOw)}`);
    if (await page.evaluate(() => tripCost({ d: "VDO", price: 3000, dep: "2026-11-14" })) !== null) problems.push("沒有酒店參考價的城市不該顯示整趟旅費");
    // 系統設定「減少動態」時，照片上不能有飄落的楓葉／雪
    if (await page.$(".fx")) problems.push("減少動態時還有季節飄落特效");
    // 減少動態時：分段滑塊照樣對準（只是不滑），點連結不放小飛機、卡片價格不跳數字
    await page.click("#openSet"); await page.waitForSelector("#setSheet:not(.hidden)"); await page.waitForTimeout(200);
    const thr = await page.evaluate(() => { const t = document.querySelector("#tripType .thumb"), b = document.querySelector('#tripType button[aria-pressed="true"]');
      return t && b ? Math.abs(parseFloat(t.style.width) - b.offsetWidth) : -1; });
    await page.keyboard.press("Escape"); await page.waitForSelector("#setSheet", { state: "hidden" }).catch(() => {});
    if (!(thr >= 0 && thr <= 1)) problems.push(`減少動態時來回／單程的滑塊沒對準：${thr}`);
    // 雷達預算：拉到某個價錢，超過的城市變淡，文字說能飛幾個城市
    if (await page.isVisible("#rbud")) {
      const bud = await page.evaluate(() => {
        const inp = document.querySelector("#rbudIn"); inp.value = "1"; inp.dispatchEvent(new Event("input", { bubbles: true }));
        const b = budgetSteps[1], pts = [...document.querySelectorAll("#radar .pt")];
        const wrong = pts.filter(g => g.classList.contains("over") !== (Number(g.dataset.p) > b)).length;
        return { b, wrong, out: document.querySelector("#rbudOut").textContent, n: radarAll.filter(f => f.price <= b).length, st: state.radarBudget };
      });
      if (bud.wrong) problems.push(`雷達預算：${bud.wrong} 個城市變淡不對（預算 ${bud.b}）`);
      if (!bud.out.includes(`可以飛 ${bud.n} 個城市`)) problems.push(`雷達預算文字不對：${bud.out}（應為 ${bud.n} 個）`);
      if (bud.st !== bud.b) problems.push("雷達預算沒有記住");
      // 換分頁再回來（雷達重畫）要保留預算
      await page.click('.tabs button[data-tab="hotels"]');
      await page.click('.tabs button[data-tab="flights"]');
      const kept = await page.evaluate(() => state.radarBudget);
      if (kept !== bud.b) problems.push(`換分頁後雷達預算不見了：${kept}`);
      await page.evaluate(() => { const inp = document.querySelector("#rbudIn"); inp.value = inp.max; inp.dispatchEvent(new Event("input", { bubbles: true })); });
      if ((await page.textContent("#rbudV")) !== "不限" || await page.$("#radar .pt.over")) problems.push("雷達預算拉到底沒有回到「不限」");
    } else problems.push("沒有雷達預算拉桿");
    // 精簡：大圖和機票卡只留重點（不放天氣、季節、城市一句話；這些在價格日曆裡看）
    if (await page.$("#flightList .card .mood, #hero .mood, #hero .mood-e")) problems.push("大圖或機票卡上不該再有天氣小標");
    if (await page.$("#hero .slide .vibe")) problems.push("大圖不該再有城市一句話");
    if ((await page.$$("#hero .slide:first-child .eyebrow")).length !== 1) problems.push("大圖上方應該只有一個小標");
    await page.click("#flightList .card .ig-cap .ig-date");
    await page.waitForSelector("#sheet:not(.hidden) .info", { timeout: 3000 }).catch(() => {});
    // 統一排法：當地時間、台灣時間、天氣溫度、當月特色、貨幣（國旗＋匯率框），再來機票／酒店／機＋酒、備註，然後幾組日期、日曆
    const dts = await page.$$eval("#sheet .info:not(.costs) dt", ds => ds.map(d => d.textContent));
    if (dts.join() !== "當地時間,台灣時間,天氣溫度,當月特色,貨幣") problems.push(`價格日曆資訊的順序不對：${dts}`);
    if (!(await page.$("#sheet .info .flag")) || !/^1 : [\d.,]+$/.test((await page.textContent("#sheet .fx-box").catch(() => "")).trim())) problems.push("貨幣沒有國旗或「1 : 匯率」框");
    if (!(await page.textContent("#sheet .fx-src")).includes("約")) problems.push("拿不到今天匯率時應標示「參考匯率（約）」");
    const cdt = await page.$$eval("#sheet .costs dt", ds => ds.map(d => d.textContent));
    // 廉航（虎航）：機票、託運行李（另購）、酒店、機＋酒＋行李
    if (cdt.join() !== "機票,託運行李,酒店,合計") problems.push(`價格日曆費用的順序不對：${cdt}`);
    const bagTxt = await page.textContent("#sheet .costs .ir.bag").catch(() => "");
    if (!bagTxt.includes("另購") || !/NT\$1,600/.test(bagTxt)) problems.push(`廉航的託運行李沒寫「另購、約 NT$1,600」：${bagTxt}`);
    const sumOk = await page.evaluate(() => { const n = (q) => Number((document.querySelector(q)?.textContent || "").replace(/[^0-9]/g, ""));
      const irs = [...document.querySelectorAll("#sheet .costs .ir")]; const v = (i) => Number(irs[i].querySelector("dd").textContent.split("每晚")[0].replace(/[^0-9]/g, ""));
      return v(0) + 1600 + v(2) === n("#sheet .costs .ir.sum .sv"); });
    if (!sumOk) problems.push("機＋酒＋行李的總價不等於 機票＋行李 1,600＋酒店");
    if (!/查到時間/.test(await page.textContent("#sheet .cost-note.checked").catch(() => ""))) problems.push("價格日曆沒寫機票價格查到的時間");
    // 酒店寫清楚怎麼算：每晚參考價 × 晚數
    const hd = await page.$$eval("#sheet .costs .ir", rs => (rs[2] && rs[2].textContent) || "");
    if (!/每晚約 NT\$[\d,]+ × \d+ 晚/.test(hd) || !hd.includes("參考價")) problems.push(`酒店沒寫「每晚約 NT$○ × N 晚」參考價：${hd}`);
    if (!(await page.textContent("#sheet .cost-note").catch(() => "")).includes("2 人")) problems.push("價格日曆沒有「酒店均以 2 人」的備註");
    const order = await page.evaluate(() => { const b = document.querySelector("#sheet .sh-body"), idx = (q) => [...b.querySelectorAll("*")].indexOf(b.querySelector(q)); return [idx(".info"), idx(".opt-list"), idx(".cal")]; });
    if (!(order[0] < order[1] && order[1] < order[2])) problems.push(`價格日曆應該是資訊 → 幾組日期 → 日曆：${order}`);
    await page.keyboard.press("Escape");
    await setClick(page, '#filters button[data-v="direct"]');
    if ((await page.$eval('#filters button[data-v="direct"]', b => b.getAttribute("aria-pressed"))) !== "true") problems.push("額外條件按了沒有變成選取");
    await setClick(page, '#filters button[data-v="direct"]');
    if (await page.evaluate(() => state.conds.size)) problems.push("額外條件再按一次應該取消");
    // 設定裡選國家 → 清單上方出現「✕ 國家」可以清掉
    await setClick(page, '#countries button[data-v="VN"]');
    if (!(await page.isVisible("#clearC"))) problems.push("選了國家後沒有出現清除按鈕");
    const emptyM = await page.evaluate(() => monthKeys().find(k => !baseFiltered().some(f => f.dep.startsWith(k))));
    if (emptyM) {
      await setClick(page, `#months button[data-v="${emptyM}"]`);
      if (!(await page.$("#flightList [data-clear]"))) problems.push("篩選到沒票時沒有「看全部最便宜的票」");
      else {
        await page.click("#flightList [data-clear]");
        if (!(await page.$("#flightList .card"))) problems.push("按「看全部最便宜的票」後沒有恢復");
        if ((await page.evaluate(() => state.months.size)) !== 0) problems.push("按「看全部最便宜的票」後月份應回到「全部」");
      }
    }
    // 飛哪裡？可複選：日本＋韓國時，清單和限時動態都只有這兩國；點「全部」回到全部
    await setClick(page, '#countries button[data-v="JP"]'); await setClick(page, '#countries button[data-v="KR"]');
    const jk = await page.evaluate(() => ({ list: [...new Set(cheapestPerRoute(baseFiltered()).map(f => f.country))], stories: [...document.querySelectorAll("#tiles .story")].map(b => countryOf(canon(b.dataset.route.split("-")[1]))) }));
    if (jk.list.some(c => c !== "JP" && c !== "KR") || !jk.list.length) problems.push(`選日本＋韓國，清單出現別的國家：${jk.list}`);
    if (jk.stories.some(c => c !== "JP" && c !== "KR") || !jk.stories.length) problems.push(`選日本＋韓國，限時動態出現別的國家：${jk.stories}`);
    await setClick(page, '#countries button[data-v=""]');
    if (await page.evaluate(() => state.countries.size)) problems.push("點「全部」國家沒有回到全部");
    if ((await page.$eval('#countries button[data-v=""]', b => b.getAttribute("aria-pressed"))) !== "true") problems.push("「全部」國家沒有標成選取");
    await setClick(page, '#countries button[data-v="JP"]');
    await page.click("#clearC");
    if (await page.evaluate(() => state.countries.size)) problems.push("按清除後國家沒有清掉");
    // 限時動態：綠框（極力推薦）／紅框（普通偏便宜），只有兩種；點了打開那條航線的詳細（價格日曆）
    const rings = await page.$$eval("#tiles .story .ring", rs => rs.map(r => r.classList.contains("go") ? "go" : r.classList.contains("ok") ? "ok" : "?"));
    if (!rings.length || rings.includes("?")) problems.push(`限時動態外框只能是綠或紅：${rings}`);
    if (!rings.includes("go")) problems.push("限時動態沒有任何綠框（極力推薦）");
    const st0 = await page.$eval("#tiles .story", b => b.dataset.route);
    await page.click("#tiles .story");
    await page.waitForSelector("#sheet:not(.hidden) .sh-head", { timeout: 3000 }).catch(() => problems.push("點限時動態沒有打開機票詳細"));
    const stCity = await page.textContent("#sheet .sh-head .city").catch(() => "");
    if (!stCity.includes(await page.evaluate((r) => cityName(r.split("-")[1]), st0))) problems.push(`點限時動態打開的不是那個城市：${stCity}`);
    await page.keyboard.press("Escape");
    // 最左邊是「設定」：打開設定面板
    if (!(await page.$("#tiles .tile:first-child#openSet"))) problems.push("限時動態最左邊應該是「設定」");
    await page.click("#openSet");
    if (!(await page.isVisible("#setSheet .tree"))) problems.push("點「設定」沒有打開樹狀圖");
    await page.keyboard.press("Escape");
    if (await page.isVisible("#setSheet")) problems.push("設定面板按 Esc 沒有關掉");
    if (await page.$("#moreRoutes")) problems.push("「其他熱門航線」應該拿掉了");
    // 樹狀選單：預設「全部月份」，價格是所有月份的最低價；點某個月再點「全部」可以回來
    if ((await page.evaluate(() => state.months.size)) !== 0) problems.push("月份預設應該是「全部」");
    const allP = await page.evaluate(() => { const b = document.querySelector('#months .t-all small'); const ps = cheapestPerRoute(baseFiltered()).map(f => f.price); return [b ? b.textContent : "", ps.length ? Math.min(...ps) : null]; });
    if (allP[1] && !allP[0].replace(/,/g, "").includes(String(Math.round(allP[1])))) problems.push(`「全部」月份的最低價不對：${allP[0]}（應為 ${allP[1]}）`);
    const km = await page.$$eval("#months .t-kid", bs => bs.map(b => b.dataset.v));
    if (km.length !== 4) problems.push(`「幾月飛」下面應該有 4 個月份：${km.length}`);
    await setClick(page, `#months button[data-v="${km[0]}"]`);
    if (await page.$("#months.all")) problems.push("選了某個月，月份那排還是「全部」的樣子");

    await setClick(page, '#months button[data-v=""]');
    if ((await page.evaluate(() => state.months.size)) !== 0 || !(await page.$("#months.all"))) problems.push("點「全部」月份沒有回到全部");
    // 幾月飛？可複選：選兩個月，清單只有這兩個月的票
    await setClick(page, `#months button[data-v="${km[0]}"]`); await setClick(page, `#months button[data-v="${km[1]}"]`);
    const twoM = await page.evaluate((ks) => cheapestPerRoute(baseFiltered().filter(f => okMonth(f.dep))).every(f => ks.includes(f.dep.slice(0, 7))), [km[0], km[1]]);
    if (!twoM || (await page.evaluate(() => state.months.size)) !== 2) problems.push("選兩個月時清單出現別的月份");
    await setClick(page, '#months button[data-v=""]');
    // 克萊茵藍的線連起選到的（可複選會分岔）：每排選到的按鈕正中間都要有線接到
    const pathOK = async () => {
      await page.click("#openSet"); await page.waitForSelector("#setSheet:not(.hidden)"); await page.waitForTimeout(150);
      const r = await page.evaluate(() => { const t = document.querySelector("#setSheet .tree"), T = t.getBoundingClientRect(), pts = JSON.parse(t.querySelector(".t-path").dataset.pts);
        const want = ["#airType", "#tripType", "#origin", "#countries", "#months"].map(q => [...t.querySelectorAll(`${q} button[aria-pressed="true"]`)].map(b => { const r = b.getBoundingClientRect(); return Math.round(r.left - T.left + r.width / 2); }));
        return { pts, want }; });
      await page.keyboard.press("Escape"); await page.waitForSelector("#setSheet", { state: "hidden" }).catch(() => {});
      return r.want.every((row, i) => row.length === (r.pts[i] || []).length && row.every((x, k) => Math.abs(x - r.pts[i][k]) <= 2)) ? null : JSON.stringify(r);
    };
    await setClick(page, '#origin button[data-v="KHH"]'); await setClick(page, `#months button[data-v="${km[1]}"]`);
    let bad = await pathOK(); if (bad) problems.push(`選高雄＋${km[1]}，線沒有連到選到的按鈕：${bad}`);
    // 複選：高雄＋台北、日本＋泰國
    await setClick(page, '#origin button[data-v="TPE"]'); await setClick(page, '#countries button[data-v="JP"]'); await setClick(page, '#countries button[data-v="TH"]');
    bad = await pathOK(); if (bad) problems.push(`複選時線沒有分岔連到每個選到的：${bad}`);
    if ((await page.evaluate(() => [...state.origins].sort().join()))!== "KHH,TPE") problems.push("哪裡飛？沒辦法複選");
    await setClick(page, '#origin button[data-v=""]'); await setClick(page, '#countries button[data-v=""]'); await setClick(page, '#months button[data-v=""]');
    bad = await pathOK(); if (bad) problems.push(`選全部時，線沒有連到「全部」：${bad}`);
    // 出發地有台南；免費資料沒有台南的預估價時，老實說並給「看高雄出發」「去 Trip.com 查台南出發」
    await setClick(page, '#origin button[data-v="TNN"]');
    if (!(await page.textContent("#flightList")).includes("台南出發的國際線比較少")) problems.push("選台南時沒有說明台南出發的國際線比較少");
    const tnnHref = await page.$eval('#flightList .empty a', a => a.href).catch(() => "");
    if (!/dcity=tnn/.test(tnnHref) || !/Allianceid=7106961/.test(tnnHref)) problems.push(`台南的「去 Trip.com 查」連結不對：${tnnHref}`);
    await page.click('#flightList [data-origin="KHH"]');
    if ((await page.evaluate(() => [...state.origins].join())) !== "KHH") problems.push("按「看高雄出發」沒有換成高雄");
    await setClick(page, '#origin button[data-v=""]');
    // 「全部」放在每排正中間：高雄 台南 全部 台中 台北
    const mid = await page.evaluate(() => ["#origin", "#countries", "#months"].map(q => { const bs = [...document.querySelectorAll(`${q} button`)]; return [bs.findIndex(b => !b.dataset.v), Math.floor(bs.length / 2), bs.map(b => b.textContent.trim().slice(0, 2)).join(" ")]; }));
    for (const [i, want, txt] of mid) if (i !== want) problems.push(`「全部」沒有在正中間：${txt}`);
    if (mid[0][2] !== "高雄 台南 全部 台中 台北") problems.push(`哪裡飛？的順序應為「高雄 台南 全部 台中 台北」：${mid[0][2]}`);
    // 選到的是克萊茵藍
    const kb = await page.$eval('#months .t-all', b => getComputedStyle(b).color);
    if (kb !== "rgb(0, 47, 167)") problems.push(`選到的按鈕不是克萊茵藍：${kb}`);
    // 單程時不顯示「五天前後」
    await setClick(page, '#tripType button[data-v="ow"]');
    if (await page.$('#filters button[data-v="five"]')) problems.push("單程時不該有「五天前後」");
    await setClick(page, '#tripType button[data-v="rt"]');
    // 五天前後：只留 4～6 天的來回
    await setClick(page, '#filters button[data-v="five"]');
    const badLen = await page.evaluate(() => cheapestPerRoute(baseFiltered()).filter(f => { const n = diffDays(f.dep, f.ret) + 1; return n < 4 || n > 6; }).length);
    if (badLen) problems.push(`勾「五天前後」還有 ${badLen} 張不是 4～6 天的票`);
    await setClick(page, '#filters button[data-v="five"]');
    // 點卡片日期 → 價格日曆；在日曆裡分享：沒有系統分享、也不能複製時，要跳出連結
    const when = await page.$("#flightList .card .ig-cap .ig-date");
    if (!when) problems.push("卡片的日期不能點");
    else {
      await when.click();
      await page.waitForSelector("#sheet:not(.hidden) .opt", { timeout: 3000 }).catch(() => problems.push("點卡片日期沒有打開價格日曆"));
      await page.evaluate(() => { try { delete Navigator.prototype.share; } catch(e) {} Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("no")) }, configurable: true }); });
      await page.click("#sheet [data-share]");
      const shareUrl = await page.$eval(".share-url", i => i.value).catch(() => null);
      if (!shareUrl || !/route=[A-Z]{3}-[A-Z]{3}&src=share/.test(shareUrl)) problems.push(`分享失敗時沒有跳出連結：${shareUrl}`);
      if (!(await page.textContent("#sheet .sub").catch(() => "")).includes("杯珍奶")) problems.push("分享文字沒有珍奶換算");
      await page.keyboard.press("Escape");
    }
    await page.close();
  }

  // 傳統航空＋單程的分享連結：朋友打開要在傳統航空分頁、單程，並打開那條航線
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const ow = { updated_at: new Date().toISOString(), part: "fsc", rows: [...FSC.rows, row("TPE", "HKG", "TPE", "HKG", day(20), null, 3210, 0, 0, "CX")] };
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json",
      body: JSON.stringify(r.request().url().includes("part=fsc") ? ow : MOCK) }));
    await page.goto(base + "?route=TPE-HKG&m=fsc&t=ow&src=share");
    await page.waitForSelector("#sheet:not(.hidden) .opt", { timeout: 5000 }).catch(() => problems.push("傳統航空單程的分享連結沒有打開航線面板"));
    const st = await page.evaluate(() => ({ mode: state.mode, type: state.type, tab: document.querySelector('.tabs [aria-selected="true"]').dataset.tab,
      chip: document.querySelector('#airType button[data-v="fsc"]').getAttribute("aria-pressed") }));
    if (st.mode !== "fsc" || st.type !== "ow" || st.tab !== "flights" || st.chip !== "true") problems.push(`分享連結的「僅看傳統」／單程沒套用：${JSON.stringify(st)}`);
    const price = await page.textContent("#sheet .opt .pp strong").catch(() => "");
    if (!price.includes("3,210")) problems.push(`傳統航空單程分享連結的價格不對：${price}`);
    await checkLinks(page, "傳統航空單程分享", "howtravle_share");
    await page.close();
  }

  // 收藏降價提醒：上次看到 9,999，這次比較便宜 → 顯示；同樣價格再打開 → 不顯示
  {
    const ctx3 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx3.addInitScript(() => {
      if (sessionStorage.getItem("seeded")) return; sessionStorage.setItem("seeded", "1");
      localStorage.setItem("howtravle_fav_v1", JSON.stringify(["TPE-OSA"]));
      localStorage.setItem("howtravle_favprice_v1", JSON.stringify({ "TPE-OSA|all|rt": { p: 9999, t: 1 } }));
    });
    const page = await ctx3.newPage();
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json",
      body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    await page.goto(base);
    await page.waitForSelector("#flightList .card");
    await page.waitForFunction(() => dataSettled, null, { timeout: 12000 }).catch(() => problems.push("資料一直沒有齊全"));
    if (!(await page.textContent("#favList").catch(() => "")).includes("比你上次看便宜")) problems.push("收藏的航線降價了卻沒有顯示「比你上次看便宜」");
    // 收藏不受出發地按鈕影響：收藏的是台北出發，點「高雄」後收藏區還要在
    await setClick(page, '#origin button[data-v="KHH"]');
    if (!(await page.isVisible("#favSec")) || !(await page.textContent("#favList")).includes("大阪")) problems.push("選了別的出發地，收藏的航線就不見了");
    // 選了月份後換出發地：那個月還有票就留在那個月
    await setClick(page, '#origin button[data-v=""]');
    const m2 = await page.evaluate(() => { const ks = monthKeys(); return ks.find(k => baseFiltered().some(f => f.dep.startsWith(k) && f.o === "TPE")); });
    if (m2) {
      await setClick(page, `#months button[data-v="${m2}"]`);
      await setClick(page, '#origin button[data-v="TPE"]');
      if ((await page.evaluate(() => [...state.months].join())) !== m2) problems.push("換出發地後，原本選的月份（還有票）被換掉了");
      await setClick(page, `#months button[data-v="${m2}"]`);
      await setClick(page, '#origin button[data-v=""]');
    }
    await page.reload(); await page.waitForSelector("#flightList .card");
    await page.waitForFunction(() => dataSettled, null, { timeout: 12000 }).catch(() => {});
    if ((await page.textContent("#favList").catch(() => "")).includes("比你上次看便宜")) problems.push("同樣價格重新打開，還顯示降價");
    await ctx3.close();
  }

  // 各航線頁（給 Google 搜尋）：要是最新產生的；打開直接跳出那條航線的價格日曆；說明區有現在的最低價；訂票連結記 seo_航線
  {
    const { spawnSync } = await import("node:child_process");
    const chk = spawnSync(process.execPath, [path.join(DIR, "build-routes.mjs"), "--check"], { encoding: "utf8" });
    if (chk.status !== 0) problems.push((chk.stdout || chk.stderr || "航線頁檢查失敗").trim());
    const evc = spawnSync(process.execPath, [path.join(DIR, "check-events.mjs")], { encoding: "utf8" });
    if (evc.status !== 0) problems.push((evc.stdout || evc.stderr || "events.json 檢查失敗").trim());
    const { ROUTES } = await import("./build-routes.mjs");
    const sm = fs.readFileSync(path.join(DIR, "sitemap.xml"), "utf8");
    for (const r of ROUTES) if (!sm.includes(`/deals/r/${r.slug}/</loc>`)) problems.push(`sitemap.xml 沒有 r/${r.slug}/`);
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route("**/*workers.dev/**", r => r.fulfill({ contentType: "application/json", body: JSON.stringify(r.request().url().includes("part=fsc") ? FSC : MOCK) }));
    // 首頁頁尾：每條航線都有連結
    await page.goto(base); await page.waitForSelector("#flightList .card");
    const ft = await page.$$eval(".ft-routes a", as => as.map(a => a.getAttribute("href")));
    if (ft.length !== ROUTES.length || ROUTES.some(r => !ft.includes(`r/${r.slug}/`))) problems.push(`首頁頁尾的熱門航線連結不齊：${ft.length}／${ROUTES.length}`);
    if (await page.$("#seoRoute, h1")) problems.push("首頁不該有航線頁的說明區");
    // 台北飛大阪
    const picksOk = []; page.on("response", r => { const u = new URL(r.url()); if (u.pathname === "/picks.json" && r.ok()) picksOk.push(u.pathname); });
    await page.goto(base + "r/taipei-osaka/");
    await page.waitForSelector("#sheet:not(.hidden) .opt", { timeout: 5000 }).catch(() => problems.push("航線頁沒有直接打開那條航線的價格日曆"));
    const info = await page.evaluate(() => ({ title: document.title, h1: document.querySelector("#seoRoute h1")?.textContent || "", canon: document.querySelector('link[rel="canonical"]')?.href,
      city: document.querySelector("#sheet .sh-head .city")?.textContent || "", live: document.querySelector("#seoLive")?.textContent || "",
      rows: document.querySelectorAll("#seoLive .seo-t tbody tr").length, cur: document.querySelector('.ft-routes a[aria-current="page"]')?.getAttribute("href"),
      autoset: !document.querySelector("#setSheet").classList.contains("hidden") }));
    if (!info.title.startsWith("台北飛大阪便宜機票") || !info.h1.startsWith("台北飛大阪便宜機票")) problems.push(`航線頁標題不對：${info.title}／${info.h1}`);
    if (!/\/deals\/r\/taipei-osaka\/$/.test(info.canon || "")) problems.push(`航線頁的 canonical 不對：${info.canon}`);
    if (!info.city.includes("大阪")) problems.push(`航線頁打開的價格日曆不是大阪：${info.city}`);
    if (!/查到：台北飛大阪來回最低 NT\$5,980/.test(info.live)) problems.push(`航線頁說明區沒有填進現在的最低價：${info.live.slice(0, 80)}`);
    if (info.rows < 1) problems.push("航線頁說明區沒有各月份最低價表");
    await page.waitForFunction(() => document.querySelectorAll("#seoLive .seo-ev li").length > 0, null, { timeout: 4000 }).catch(() => problems.push("航線頁說明區沒有大阪近期活動"));
    if (info.cur !== "r/taipei-osaka/") problems.push(`航線頁頁尾沒有標出目前這一條：${info.cur}`);
    if (info.autoset) problems.push("航線頁不該自動打開「選航線」");
    await checkLinks(page, "航線頁", "howtravle_seo_tpeosa");
    // 照片、精選、酒店資料這些相對路徑要找得到（頁面在 r/…/ 底下，靠 <base> 指回 deals/）
    const bad = await page.evaluate(() => [...document.querySelectorAll('img[src^="http://127"]')].filter(i => i.complete && !i.naturalWidth).map(i => i.src));
    if (bad.length) problems.push(`航線頁有圖片載不到：${bad.slice(0, 3)}`);
    if (!picksOk.length) problems.push("航線頁沒有從 deals/picks.json 讀到精選（相對路徑不對？）");
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    // 說明區的「打開價格日曆」按鈕
    await page.click("#seoLive .seo-open"); await page.waitForSelector("#sheet:not(.hidden) .opt", { timeout: 3000 }).catch(() => problems.push("航線頁說明區的按鈕沒有打開價格日曆"));
    await page.close();
  }

  // 資料抓不到時：不可以顯示假價格
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.route("**/*workers.dev/**", r => r.fulfill({ status: 500, body: "" }));
  await page.goto(base);
  await page.waitForSelector("#flightList .empty");
  if (await page.$("#flightList .card")) problems.push("資料抓不到時仍出現機票卡片");
  await checkLinks(page, "無資料");
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "nodata.png") });
} finally {
  await browser.close();
  server.close();
}

console.log(`檢查了 ${seenLinks.size} 個不同的連結`);
if (problems.length) { console.log("❌ 有問題：\n" + [...new Set(problems)].join("\n")); process.exit(1); }
console.log("✅ 全部連結都是 Trip.com 且帶聯盟編號 7106961 / 261258404");
