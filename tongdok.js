// 성경 통독 체크리스트입니다. 날마다 읽을 말씀은 content/tongdok.json에, 본문은 bible 폴더에 있고, 체크한 것은 각자의 브라우저에만 저장됩니다.
const view = document.getElementById("view");

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}
function link(href, className, ...children) {
  const a = el("a", className, ...children);
  a.href = href;
  return a;
}
function button(className, text, onclick) {
  const b = el("button", className, text);
  b.type = "button";
  b.onclick = onclick;
  return b;
}
function heading(text) {
  const h = el("h1", "", text);
  h.tabIndex = -1;
  return h;
}

// 날짜는 "2027-01-01"처럼 쓰는 기기의 날짜로 적습니다.
const keyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = () => keyOf(new Date());
const dateOf = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };
const monthOf = (key) => Number(key.slice(5, 7));
const weekday = (key) => "일월화수목금토"[dateOf(key).getDay()];
const dayName = (key) => `${monthOf(key)}월 ${Number(key.slice(8))}일 ${weekday(key)}요일`;
const number = (n) => n.toLocaleString("ko-KR");

// 본문 파일 이름: bible/gen.json 등
const BOOKS = new Map("창세기 gen 출애굽기 exo 레위기 lev 민수기 num 신명기 deu 여호수아 jos 사사기 jdg 룻기 rut 사무엘상 1sa 사무엘하 2sa 열왕기상 1ki 열왕기하 2ki 역대상 1ch 역대하 2ch 에스라 ezr 느헤미야 neh 에스더 est 욥기 job 시편 psa 잠언 pro 전도서 ecc 아가 sng 이사야 isa 예레미야 jer 예레미야애가 lam 에스겔 ezk 다니엘 dan 호세아 hos 요엘 jol 아모스 amo 오바댜 oba 요나 jon 미가 mic 나훔 nam 하박국 hab 스바냐 zep 학개 hag 스가랴 zec 말라기 mal 마태복음 mat 마가복음 mrk 누가복음 luk 요한복음 jhn 사도행전 act 로마서 rom 고린도전서 1co 고린도후서 2co 갈라디아서 gal 에베소서 eph 빌립보서 php 골로새서 col 데살로니가전서 1th 데살로니가후서 2th 디모데전서 1ti 디모데후서 2ti 디도서 tit 빌레몬서 phm 히브리서 heb 야고보서 jas 베드로전서 1pe 베드로후서 2pe 요한일서 1jn 요한이서 2jn 요한삼서 3jn 유다서 jud 요한계시록 rev".match(/\S+ \S+/g).map((pair) => pair.split(" ")));
// "사무엘하 24장 · 열왕기상 1~2장"을 장마다 나눕니다.
function chaptersOf(read) {
  return read.split(" · ").flatMap((part) => {
    const [, name, from, to, unit] = /^(\S+) (\d+)(?:~(\d+))?([장편])$/.exec(part);
    return Array.from({ length: (to || from) - from + 1 }, (_, i) => ({ id: BOOKS.get(name), number: Number(from) + i, title: `${name} ${Number(from) + i}${unit}` }));
  });
}
const cache = new Map();
async function loadBook(id) {
  if (!cache.has(id)) {
    const response = await fetch(`bible/${id}.json`);
    if (!response.ok) throw new Error(response.status);
    cache.set(id, (await response.json()).chapters);
  }
  return cache.get(id);
}

let year = 0, days = [], byDate = new Map();

// 저장: 한 해에 한 칸을 씁니다. { "2027-01-01": 체크한 때, ... }
const slot = () => `tongdok:${year}`;
let memory = null; // 저장이 막힌 브라우저에서도 창을 닫기 전까지는 쓸 수 있게 합니다.
function clean(value) {
  const checks = {};
  if (value && typeof value === "object") {
    for (const [key, at] of Object.entries(value)) if (byDate.has(key) && Number.isFinite(at)) checks[key] = at;
  }
  return checks;
}
function read() {
  if (memory) return memory;
  try { return clean(JSON.parse(localStorage.getItem(slot()))); } catch { return {}; }
}
function write(checks) {
  try {
    const text = JSON.stringify(checks);
    localStorage.setItem(slot(), text);
    if (localStorage.getItem(slot()) !== text) throw new Error("저장되지 않음");
    memory = null;
    return true;
  } catch {
    memory = checks;
    const note = document.getElementById("store-note");
    note.textContent = "이 브라우저에서는 체크하신 것이 저장되지 않습니다. 창을 닫으면 지워지니 크롬이나 사파리에서 열어 주세요.";
    note.className = "alert";
    return false;
  }
}
function setCheck(key, on) {
  // 다른 창에서 체크한 것을 덮어쓰지 않도록 저장된 것을 다시 읽습니다.
  const checks = { ...read() };
  if (on) checks[key] = Date.now();
  else delete checks[key];
  write(checks);
  // 브라우저가 저장 공간을 함부로 비우지 않도록 부탁합니다.
  navigator.storage?.persist?.().catch(() => {});
  update();
}
// 실수로 눌러 체크가 풀리지 않도록, 풀기 전에 한 번 물어봅니다.
function askUncheck(day) {
  if (!window.HTMLDialogElement) { // 물어보는 창이 없는 옛 핸드폰 브라우저
    if (confirm(`체크를 풀까요?\n${dayName(day.date)} ${day.read}`)) setCheck(day.date, false);
    return;
  }
  const box = el("dialog", "ask");
  const title = el("h2", "", "체크를 풀까요?");
  title.id = "ask-title";
  box.setAttribute("aria-labelledby", title.id);
  const keep = button("main-button", "그대로 두기", () => box.close());
  keep.autofocus = true;
  box.append(title, el("p", "", `${dayName(day.date)} ${day.read}`), el("div", "actions", keep, button("text-button", "체크 풀기", () => { box.close(); setCheck(day.date, false); })));
  box.onclose = () => box.remove();
  document.body.append(box);
  box.showModal();
}
function count(list, checks) {
  const done = list.filter((d) => d.date in checks);
  const sum = (some) => some.reduce((n, d) => n + d.count, 0);
  return { done: done.length, all: list.length, chapters: sum(done), allChapters: sum(list) };
}

let updates = []; // 체크가 바뀌면 화면의 숫자와 표시를 다시 맞추는 일들
const update = () => { const checks = read(); updates.forEach((f) => f(checks)); };

function progress() {
  const fill = el("div"), text = el("p", "soft");
  updates.push((checks) => {
    const c = count(days, checks);
    fill.style.width = `${(c.chapters / c.allChapters) * 100}%`;
    text.textContent = `${c.all}일 가운데 ${c.done}일, ${number(c.allChapters)}장 가운데 ${number(c.chapters)}장을 읽으셨습니다`;
  });
  return [el("div", "meter", fill), text];
}

// "읽었습니다" 단추
function checkButton(day, main = false) {
  const toggle = button("main-button", "", () => (day.date in read() ? askUncheck(day) : setCheck(day.date, true)));
  const status = el("p");
  status.setAttribute("role", "status");
  updates.push((checks) => {
    const on = day.date in checks;
    toggle.textContent = on ? "읽음 취소하기" : "읽었습니다";
    toggle.className = main && !on ? "main-button" : "main-button done";
    status.textContent = on ? "읽으셨습니다." : "";
  });
  return [status, toggle];
}
function todayBox(day, label) {
  const [status, toggle] = checkButton(day);
  return el("div", "resume today", el("div", "", label, el("strong", "", day.read), `${day.count}장`), status, el("div", "actions", link(`#${day.date}`, "main-button", "말씀 읽기"), toggle));
}

function monthList(month) {
  const list = days.filter((d) => monthOf(d.date) === month);
  const title = el("h2", "", `${month}월 통독표`);
  const text = el("p", "soft");
  updates.push((checks) => {
    const c = count(list, checks);
    text.textContent = `${c.all}일 가운데 ${c.done}일을 읽으셨습니다`;
  });
  const nodes = [title, text];
  let ul, week = 0;
  for (const day of list) {
    if (!ul || dateOf(day.date).getDay() === 1) {
      ul = el("ul", "plan");
      nodes.push(el("h3", "", `${++week}주차`), ul);
    }
    const box = el("input");
    box.type = "checkbox";
    box.onchange = () => {
      if (box.checked) { setCheck(day.date, true); return; }
      box.checked = true;
      askUncheck(day);
    };
    const what = el("div", "", el("strong", "", day.read));
    if (day.note) what.append(el("em", "", day.note));
    const when = el("span", "when", `${month}/${Number(day.date.slice(8))} (${weekday(day.date)})${day.date === today() ? " 오늘" : ""} · ${day.count}장`);
    const open = link(`#${day.date}`, "open", "읽기");
    open.setAttribute("aria-label", `${dayName(day.date)} ${day.read} 읽기`);
    const row = el("li", "", el("label", "", box, when, what), open);
    updates.push((checks) => {
      box.checked = day.date in checks;
      row.className = [day.date === today() && "now", box.checked && "checked"].filter(Boolean).join(" ");
    });
    ul.append(row);
  }
  const turns = el("div", "turns");
  turns.append(month > 1 ? link(`#${month - 1}`, "", `${month - 1}월 보기`) : "", month < 12 ? link(`#${month + 1}`, "", `${month + 1}월 보기`) : "");
  nodes.push(turns);
  return nodes;
}

// 저장하기: 체크할 때마다 저절로 저장되지만, 눌러서 저장된 것을 확인할 수 있게 합니다.
function saveBar() {
  const status = el("p");
  status.setAttribute("role", "status");
  const bar = el("div", "save-bar", button("main-button", "저장하기", () => {
    const checks = read();
    const kept = write(checks);
    bar.classList.toggle("failed", !kept);
    status.textContent = kept ? `저장되었습니다. 지금까지 ${Object.keys(checks).length}일을 읽으셨습니다.` : "저장하지 못했습니다. 크롬이나 사파리에서 열어 주세요.";
  }), status);
  // 체크를 바꾸면 앞의 안내를 지웁니다. 저장이 막혀 있으면 바로 알립니다.
  updates.push(() => {
    bar.classList.toggle("failed", Boolean(memory));
    status.textContent = memory ? "저장하지 못했습니다. 크롬이나 사파리에서 열어 주세요." : "";
  });
  return bar;
}

// 종이 통독표: content/tongdok.json으로 만든 PDF입니다. (tools/tongdok-pdf.mjs)
function printBox() {
  const open = link(`files/tongdok-${year}.pdf`, "main-button done", "통독표 인쇄하기");
  open.target = "_blank";
  open.rel = "noopener";
  return el("div", "print", open, el("p", "soft", "1월부터 12월까지 A4 6장입니다. 열린 화면에서 인쇄를 누르시면 한꺼번에 나옵니다."));
}

let shownDay = "";
function showToday() {
  shownDay = today();
  const day = byDate.get(shownDay);
  const nodes = [heading("성경 통독")];
  if (day) {
    nodes.push(el("p", "lead", `${dayName(shownDay)}입니다. 오늘 말씀을 읽고 체크해 보세요.`), ...progress(), todayBox(day, "오늘 읽을 말씀"));
  } else if (shownDay < days[0].date) {
    nodes.push(el("p", "lead", `${year}년 ${dayName(days[0].date)}에 시작해 한 해 동안 성경을 한 번 읽습니다. 미리 읽고 체크하셔도 됩니다.`), ...progress(), todayBox(days[0], "첫날 읽을 말씀"));
  } else {
    nodes.push(el("p", "lead", `${year}년 통독표입니다. 남은 말씀이 있으면 이어서 읽고 체크하셔도 됩니다.`), ...progress());
  }
  nodes.push(printBox(), ...monthList(day ? monthOf(shownDay) : shownDay < days[0].date ? 1 : 12), saveBar());
  view.replaceChildren(...nodes);
}

function showMonth(month) {
  view.replaceChildren(link("#", "back", "오늘 말씀으로 가기"), heading(`${year}년 ${month}월`), ...progress(), ...monthList(month), saveBar());
}

// 말씀 읽기: 그날의 본문을 보여 줍니다. 글씨 크기는 이 기기에 기억합니다.
const SIZES = [1.05, 1.2, 1.4, 1.65, 1.95];
let size = 1;
try { const kept = Number(localStorage.getItem("tongdok-size") ?? 1); if (SIZES[kept]) size = kept; } catch {}
let turn = 0;
async function showReading(day) {
  const mine = ++turn;
  const text = el("div", "reading");
  const resize = (step) => {
    size = Math.min(SIZES.length - 1, Math.max(0, size + step));
    text.style.fontSize = `${SIZES[size]}rem`;
    smaller.disabled = size === 0;
    bigger.disabled = size === SIZES.length - 1;
    if (step) try { localStorage.setItem("tongdok-size", String(size)); } catch {}
  };
  const smaller = button("text-button", "글씨 작게", () => resize(-1));
  const bigger = button("text-button", "글씨 크게", () => resize(1));
  resize(0);
  text.append(el("p", "soft", "말씀을 불러오고 있습니다."));
  const month = monthOf(day.date);
  view.replaceChildren(
    link(`#${month}`, "back", `${month}월 통독표로 가기`),
    heading(day.read),
    el("div", "sizes", el("span", "soft", dayName(day.date)), smaller, bigger),
    text,
  );
  let parts;
  try {
    parts = await Promise.all(chaptersOf(day.read).map(async ({ id, number, title }) => ({ title, chapter: (await loadBook(id))[number - 1] })));
  } catch (error) {
    console.error(error);
    if (mine === turn) text.replaceChildren(el("p", "", "말씀을 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요."), button("main-button", "다시 불러오기", () => showReading(day)));
    return;
  }
  if (mine !== turn) return;
  text.replaceChildren(...parts.flatMap(({ title, chapter }) => [
    el("h2", "", title),
    ...(chapter.title ? [el("p", "psalm-title", chapter.title)] : []),
    ...chapter.verses.map(([label, verse]) => el("p", verse ? "" : "soft", el("b", "", label), verse || "(없음)")),
  ]));
  const [status, toggle] = checkButton(day, true);
  const next = days[days.indexOf(day) + 1];
  view.append(el("div", "resume today", el("div", "", dayName(day.date), el("strong", "", day.read)), status, el("div", "actions", toggle, ...(next ? [link(`#${next.date}`, "", `다음 날 말씀 (${next.read})`)] : []))));
  update();
}

// 나의 통독: 달마다 얼마나 읽었는지 보고, 체크한 것을 파일로 보관합니다.
function showMine(message = "") {
  const checks = read();
  const months = Array.from({ length: 12 }, (_, i) => {
    const c = count(days.filter((d) => monthOf(d.date) === i + 1), checks);
    const state = c.done === c.all ? "완료" : `${c.done}/${c.all}일`;
    const a = link(`#${i + 1}`, c.done === c.all ? "done" : c.done ? "part" : "", `${i + 1}월`, el("small", "", state));
    a.setAttribute("aria-label", `${i + 1}월, ${c.all}일 가운데 ${c.done}일 읽음`);
    return a;
  });

  const file = el("input");
  file.type = "file";
  file.accept = ".json,application/json";
  file.hidden = true;
  file.onchange = async () => {
    if (!file.files[0]) return;
    let text;
    try {
      const data = JSON.parse(await file.files[0].text());
      if (data.kind !== "hansomang-tongdok" || !data.days) throw new Error("다른 파일");
      const theirs = clean(data.days);
      // 이 기기에 이미 체크한 것은 그대로 두고, 없는 것만 더합니다.
      write({ ...theirs, ...read() });
      text = `${Object.keys(theirs).length}일의 체크를 불러왔습니다.`;
    } catch {
      text = "성경 통독 파일이 아니어서 불러오지 못했습니다.";
    }
    draw(text);
  };
  const status = el("p", "hint", message);
  status.setAttribute("role", "status");
  const actions = el("div", "actions");
  if (Object.keys(checks).length) {
    actions.append(button("main-button", "파일로 보관하기", () => {
      const a = link(URL.createObjectURL(new Blob([JSON.stringify({ kind: "hansomang-tongdok", days: read() })], { type: "application/json" })), "");
      a.download = `hansomang-tongdok-${today()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }));
  }
  actions.append(button("text-button", "보관한 파일 불러오기", () => file.click()), file);
  view.replaceChildren(
    heading("나의 통독"), ...progress(),
    el("h2", "", "달마다 보기"), el("div", "chapters months", ...months), printBox(),
    el("div", "keep", el("h2", "", "체크한 것 보관하기"), el("p", "", "핸드폰을 바꾸거나 인터넷 기록을 지우면 체크하신 것이 사라집니다. 가끔 파일로 보관해 두시면 다시 불러올 수 있습니다."), actions, status),
  );
}

function draw(message) {
  updates = [];
  turn++;
  shownDay = "";
  const where = location.hash.slice(1);
  if (where === "mine") showMine(message);
  else if (byDate.has(where)) showReading(byDate.get(where));
  else if (/^([1-9]|1[0-2])$/.test(where)) showMonth(Number(where));
  else showToday();
  update();
}

async function start() {
  try {
    const response = await fetch("content/tongdok.json", { cache: "no-cache" });
    if (!response.ok) throw new Error(response.status);
    ({ year, days } = await response.json());
    byDate = new Map(days.map((d) => [d.date, d]));
  } catch (error) {
    console.error(error);
    view.replaceChildren(heading("통독표를 불러오지 못했습니다"), el("p", "lead", "인터넷 연결을 확인하고 다시 눌러 주세요."), el("br"), button("main-button", "다시 불러오기", start));
    return;
  }
  draw();
}
addEventListener("hashchange", () => {
  if (!days.length) return;
  draw();
  scrollTo({ top: 0, behavior: "instant" });
  view.querySelector("h1").focus({ preventScroll: true });
});
// 날이 바뀐 뒤 다시 열면 새 날의 말씀을 보여 줍니다.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && shownDay && shownDay !== today()) draw();
});
// 다른 창에서 체크한 것을 이 창에도 보여 줍니다.
addEventListener("storage", (event) => {
  if (!days.length || (event.key !== null && event.key !== slot())) return;
  if (byDate.has(location.hash.slice(1))) update(); // 읽던 자리를 잃지 않게 합니다.
  else draw();
});
start();
