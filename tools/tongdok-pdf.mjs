// 종이로 인쇄할 성경 통독표(files/tongdok-2027.pdf)를 만드는 도구입니다. 화면과 같은 content/tongdok.json으로 만듭니다.
// 날마다의 분량을 고치면 다시 실행해서 종이와 화면을 맞춥니다. Playwright(Chromium)와 인터넷(글꼴)이 필요합니다.
//
//   node tools/tongdok-pdf.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = new URL("../", import.meta.url);
const { year, days } = JSON.parse(readFileSync(new URL("content/tongdok.json", root), "utf8"));
const sum = (list) => list.reduce((n, d) => n + d.count, 0);
const at = (d) => d.date.split("-").map(Number);
const weekday = (d) => { const [y, m, n] = at(d); return new Date(Date.UTC(y, m - 1, n)).getUTCDay(); };
const short = (d) => `${at(d)[1]}/${at(d)[2]}`;
const first = (d) => d.read.replace(/^(\S+ \d+)(?:~\d+)?([장편]).*$/, "$1$2");
const last = (d) => d.read.split(" · ").at(-1).replace(/^(\S+) (?:\d+~)?(\d+[장편])$/, "$1 $2");

function month(m) {
  const list = days.filter((d) => at(d)[1] === m);
  const weeks = [];
  for (const d of list) {
    if (!weeks.length || weekday(d) === 1) weeks.push([]);
    weeks.at(-1).push(d);
  }
  const rows = weeks.map((w, i) => `<tr class="week"><td colspan="5">${i + 1}주차 (${short(w[0])}${w.length > 1 ? ` ~ ${short(w.at(-1))}` : ""}) · ${sum(w)}장</td></tr>` + w.map((d) => {
    const day = weekday(d);
    return `<tr class="${day === 0 || day === 6 ? "end" : ""}"><td><i></i></td><td class="when">${short(d)} (${"일월화수목금토"[day]})</td><td class="read"><span>${d.read}</span></td><td>${d.count}장</td><td class="memo"><span>${d.note || ""}</span></td></tr>`;
  }).join("")).join("");
  return `<section><h2>${year}년 ${m}월<small>${first(list[0])} ~ ${last(list.at(-1))} (${list.length}일 / ${sum(list)}장)</small></h2>
    <table><colgroup><col style="width:8%"><col style="width:16%"><col style="width:49%"><col style="width:7%"><col></colgroup>
    <thead><tr><th>완료</th><th>날짜</th><th>말씀 범위</th><th>장수</th><th>비고 / 메모</th></tr></thead><tbody>${rows}</tbody></table></section>`;
}
const pages = [1, 3, 5, 7, 9, 11].map((m, i) => {
  const list = days.filter((d) => at(d)[1] === m || at(d)[1] === m + 1);
  const size = `${list.length}일`, chapters = `${sum(list)}장`;
  return `<article><header><div><h1>한소망교회 ${year}년 ${m}~${m + 1}월 성경 통독표</h1><p>${first(list[0])} ~ ${last(list.at(-1))} · 총 ${size} / ${chapters} 완독 계획</p></div>
    <p><b>이름:</b> ____________________ &nbsp; <b>달성 현황:</b> _______ / ${size} (${chapters})</p></header>
    <main>${month(m)}${month(m + 1)}</main><footer><span>한소망교회 · gjhansomang.github.io</span><span>${i + 1} / 6</span></footer></article>`;
}).join("");
const html = `<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><title>${year}년 성경 통독표</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gothic+A1:wght@400;700;800&display=swap"><style>
@page { size: A4 landscape; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font: 9pt/1.2 "Gothic A1", sans-serif; color: #1c2733; -webkit-print-color-adjust: exact; }
article { width: 297mm; height: 209.9mm; padding: 9mm 11mm 7mm; display: flex; flex-direction: column; break-after: page; overflow: hidden; }
article:last-child { break-after: auto; }
header { display: flex; justify-content: space-between; align-items: flex-end; padding-bottom: 1.8mm; border-bottom: .5mm solid #2b4a3c; }
h1 { font-size: 16pt; color: #1f3a2e; } h2 { display: flex; justify-content: space-between; align-items: baseline; margin: 2mm 0 1.2mm; font-size: 11.5pt; }
small { font-size: 8.5pt; font-weight: 400; } b { color: #1f3a2e; }
main { flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 9mm; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
th, td { height: 4.45mm; border: .2mm solid #b9c6d3; text-align: center; white-space: nowrap; line-height: 1; }
th { background: #2b4a3c; color: #fff; border-color: #2b4a3c; font-size: 8.5pt; }
.week td { background: #ecf1ed; text-align: left; padding-left: 1.5mm; font-weight: 700; font-size: 8.5pt; }
.read, .memo { text-align: left; padding-left: 1.5mm; } .memo { font-size: 8pt; font-weight: 700; color: #1f3a2e; }
.end { background: #f7f9fb; } .end .when { font-weight: 700; }
i { display: block; width: 3mm; height: 3mm; margin: auto; border: .3mm solid #1c2733; border-radius: .5mm; }
footer { display: flex; justify-content: space-between; font-size: 8pt; color: #4a5a6a; }
</style><body>${pages}</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(html, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
// 잘리는 곳이 하나라도 있으면 만들지 않습니다.
const cut = await page.evaluate(() => [
  ...[...document.querySelectorAll("article")].filter((a) => a.querySelector("footer").getBoundingClientRect().top < Math.max(...[...a.querySelectorAll("table")].map((t) => t.getBoundingClientRect().bottom))).map(() => "쪽 아래"),
  ...[...document.querySelectorAll("td span")].filter((s) => s.getBoundingClientRect().right > s.parentElement.getBoundingClientRect().right - 2).map((s) => s.textContent),
]);
const font = await page.evaluate(() => document.fonts.check('9pt "Gothic A1"', "창세기"));
if (cut.length || !font) { console.error("만들지 못했습니다:", font ? cut : "글꼴을 불러오지 못했습니다."); process.exit(1); }
await page.pdf({ path: fileURLToPath(new URL(`files/tongdok-${year}.pdf`, root)), preferCSSPageSize: true, printBackground: true });
await browser.close();
console.log(`files/tongdok-${year}.pdf`);
