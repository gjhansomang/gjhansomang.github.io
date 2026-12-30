// 성경 통독 체크리스트입니다. 날마다 읽을 말씀은 content/tongdok.json에 있고, 체크한 것은 각자의 브라우저에만 저장됩니다.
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

function todayBox(day, label) {
  const toggle = button("main-button", "", () => (day.date in read() ? askUncheck(day) : setCheck(day.date, true)));
  const status = el("p");
  status.setAttribute("role", "status");
  updates.push((checks) => {
    const on = day.date in checks;
    toggle.textContent = on ? "읽음 취소하기" : "읽었습니다";
    toggle.className = on ? "main-button done" : "main-button";
    status.textContent = on ? "읽으셨습니다." : "";
  });
  return el("div", "resume today", el("div", "", label, el("strong", "", day.read), `${day.count}장`), status, toggle);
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
    const when = el("span", "when", `${month}/${Number(day.date.slice(8))} (${weekday(day.date)})${day.date === today() ? " 오늘" : ""}`);
    const row = el("li", "", el("label", "", box, when, what, el("span", "soft", `${day.count}장`)));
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
  nodes.push(...monthList(day ? monthOf(shownDay) : shownDay < days[0].date ? 1 : 12), saveBar());
  view.replaceChildren(...nodes);
}

function showMonth(month) {
  view.replaceChildren(link("#", "back", "오늘 말씀으로 가기"), heading(`${year}년 ${month}월`), ...progress(), ...monthList(month), saveBar());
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
    el("h2", "", "달마다 보기"), el("div", "chapters months", ...months),
    el("div", "keep", el("h2", "", "체크한 것 보관하기"), el("p", "", "핸드폰을 바꾸거나 인터넷 기록을 지우면 체크하신 것이 사라집니다. 가끔 파일로 보관해 두시면 다시 불러올 수 있습니다."), actions, status),
  );
}

function draw(message) {
  updates = [];
  shownDay = "";
  const where = location.hash.slice(1);
  if (where === "mine") showMine(message);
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
  if (days.length && (event.key === null || event.key === slot())) draw();
});
start();
