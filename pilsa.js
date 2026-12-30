// 성경필사 화면입니다. 본문은 bible 폴더에 있고, 쓴 글은 각자의 브라우저에만 저장됩니다.
import { check } from "./pilsa-check.js?v=36d79b98";

const BOOKS = [["psa", "시편", 150], ["pro", "잠언", 31], ["mat", "마태복음", 28], ["mrk", "마가복음", 16], ["luk", "누가복음", 24], ["jhn", "요한복음", 21], ["act", "사도행전", 28], ["rom", "로마서", 16], ["1co", "고린도전서", 16], ["2co", "고린도후서", 13], ["gal", "갈라디아서", 6], ["eph", "에베소서", 6], ["php", "빌립보서", 4], ["col", "골로새서", 4], ["1th", "데살로니가전서", 5], ["2th", "데살로니가후서", 3], ["1ti", "디모데전서", 6], ["2ti", "디모데후서", 4], ["tit", "디도서", 3], ["phm", "빌레몬서", 1], ["heb", "히브리서", 13], ["jas", "야고보서", 5], ["1pe", "베드로전서", 5], ["2pe", "베드로후서", 3], ["1jn", "요한일서", 5], ["2jn", "요한이서", 1], ["3jn", "요한삼서", 1], ["jud", "유다서", 1], ["rev", "요한계시록", 22]]
  .map(([id, name, count]) => ({ id, name, count, unit: id === "psa" ? "편" : "장" }));
const bookOf = (id) => BOOKS.find((b) => b.id === id);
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

// 저장: 장마다 한 칸씩 씁니다. { verses: { "절": "쓴 글" }, draft: { at, text }, done: "날짜", at: 마지막으로 쓴 때 }
const PREFIX = "pilsa:";
const memory = new Map(); // 저장이 막힌 브라우저에서도 창을 닫기 전까지는 쓸 수 있게 합니다.
const empty = () => ({ verses: {}, draft: null, done: "", at: 0 });
function clean(value) {
  const record = empty();
  if (!value || typeof value !== "object") return record;
  for (const [verse, text] of Object.entries(value.verses || {})) {
    if (/^\d+(-\d+)?$/.test(verse) && typeof text === "string") record.verses[verse] = text;
  }
  if (value.draft && typeof value.draft.text === "string") record.draft = { at: String(value.draft.at), text: value.draft.text };
  if (typeof value.done === "string") record.done = value.done;
  if (Number.isFinite(value.at)) record.at = value.at;
  return record;
}
const isKey = (key) => {
  const match = /^(\w{3})\/(\d+)$/.exec(key);
  const book = match && bookOf(match[1]);
  return Boolean(book) && Number(match[2]) >= 1 && Number(match[2]) <= book.count;
};
function read(key) {
  if (memory.has(key)) return memory.get(key);
  try { return clean(JSON.parse(localStorage.getItem(PREFIX + key))); } catch { return empty(); }
}
function write(key, record) {
  try {
    const text = JSON.stringify(record);
    localStorage.setItem(PREFIX + key, text);
    if (localStorage.getItem(PREFIX + key) !== text) throw new Error("저장되지 않음");
    memory.delete(key);
    return true;
  } catch {
    memory.set(key, record);
    const note = document.getElementById("store-note");
    note.textContent = "이 브라우저에서는 쓰신 말씀이 저장되지 않습니다. 창을 닫으면 지워지니 크롬이나 사파리에서 열어 주세요.";
    note.className = "alert";
    return false;
  }
}
function allRecords() {
  const keys = new Set(memory.keys());
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.startsWith(PREFIX)) keys.add(key.slice(PREFIX.length));
    }
  } catch {}
  return [...keys].filter(isKey).map((key) => ({ key, ...read(key) })).filter((r) => Object.keys(r.verses).length || r.draft);
}
const nameOf = (key) => {
  const [id, number] = key.split("/");
  const book = bookOf(id);
  return `${book.name} ${number}${book.unit}`;
};
const day = (time) => {
  const d = new Date(time);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
};

const cache = new Map();
async function loadBook(id) {
  if (!cache.has(id)) {
    const response = await fetch(`bible/${id}.json`);
    if (!response.ok) throw new Error(response.status);
    cache.set(id, (await response.json()).chapters);
  }
  return cache.get(id);
}

function heading(text) {
  const h = el("h1", "", text);
  h.tabIndex = -1;
  return h;
}

// 첫 화면: 책 고르기
function showBooks() {
  const records = allRecords();
  const nodes = [heading("성경필사"), el("p", "lead", "말씀을 한 절씩 보고 따라 써 보세요. 쓰다가 멈춰도 다음에 이어서 쓸 수 있습니다.")];
  const last = records.filter((r) => !r.done).sort((a, b) => b.at - a.at)[0];
  if (last) {
    nodes.push(el("div", "resume", el("div", "", "쓰던 말씀", el("strong", "", nameOf(last.key))), link(`#${last.key}`, "main-button", "이어서 쓰기")));
  }
  const group = (title, books) => {
    const items = books.map((b) => {
      const done = records.filter((r) => r.done && r.key.startsWith(b.id + "/")).length;
      return link(`#${b.id}`, "", el("strong", "", b.name), el("span", "", done ? `${b.count}${b.unit} 중 ${done}${b.unit} 완료` : `${b.count}${b.unit}`));
    });
    nodes.push(el("h2", "", title), el("div", "books", ...items));
  };
  group("시편과 잠언", BOOKS.slice(0, 2));
  group("신약", BOOKS.slice(2));
  view.replaceChildren(...nodes);
}

// 장 고르기
function showChapters(book) {
  const items = Array.from({ length: book.count }, (_, i) => {
    const record = read(`${book.id}/${i + 1}`);
    const state = record.done ? "완료" : Object.keys(record.verses).length || record.draft ? "쓰는 중" : "";
    const a = link(`#${book.id}/${i + 1}`, record.done ? "done" : state ? "part" : "", String(i + 1));
    if (state) a.append(el("small", "", state));
    a.setAttribute("aria-label", `${book.name} ${i + 1}${book.unit} ${state}`.trim());
    return a;
  });
  view.replaceChildren(link("#", "back", "책 다시 고르기"), heading(book.name), el("p", "lead", `몇 ${book.unit}을 쓰실지 골라 주세요.`), el("div", "chapters", ...items));
}

// 쓰기 화면
function showChapter(book, number, chapter) {
  const key = `${book.id}/${number}`;
  const all = chapter.verses;
  const verses = all.filter(([, text]) => text); // 옛 사본에 없어 "(없음)"인 절은 쓰지 않습니다.
  let record = read(key);
  const next = () => verses.findIndex(([label]) => !(label in record.verses));
  let current = record.draft ? verses.findIndex(([label]) => label === record.draft.at) : -1;
  if (current < 0) current = next();

  const meterFill = el("div");
  const count = el("p", "soft");
  const desk = el("div", "desk");
  const written = el("div");
  // 저장하기: 쓸 때마다 저절로 저장되지만, 눌러서 저장된 것을 확인할 수 있게 합니다.
  const saved = el("p");
  saved.setAttribute("role", "status");
  const tell = (kept, message = "") => {
    bar.classList.toggle("failed", !kept);
    saved.textContent = kept ? message : "저장하지 못했습니다. 크롬이나 사파리에서 열어 주세요.";
  };
  const bar = el("div", "save-bar still", button("main-button", "저장하기", () => {
    record = read(key);
    if (!Object.keys(record.verses).length && !record.draft) { tell(true, "말씀을 먼저 써 주세요."); return; }
    navigator.storage?.persist?.().catch(() => {});
    tell(write(key, record), "저장되었습니다. 다음에 이어서 쓰실 수 있습니다.");
  }), saved);
  const head = [link(`#${book.id}`, "back", `${book.name} 다른 ${book.unit} 고르기`), heading(`${book.name} ${number}${book.unit}`)];
  if (chapter.title) head.push(el("p", "psalm-title", chapter.title));
  view.replaceChildren(...head, el("div", "meter", meterFill), count, desk, bar, written);

  function save(change) {
    // 다른 창에서 쓴 절을 덮어쓰지 않도록 저장된 것을 다시 읽어 합칩니다.
    record = read(key);
    change(record);
    record.at = Date.now();
    tell(write(key, record));
  }

  function drawDesk(focus) {
    const total = verses.length;
    const finished = verses.filter(([label]) => label in record.verses).length;
    meterFill.style.width = `${(finished / total) * 100}%`;
    count.textContent = `${total}절 가운데 ${finished}절을 쓰셨습니다`;
    if (current < 0) {
      const box = el("div", "finished", el("strong", "", `${book.name} ${number}${book.unit}을 다 쓰셨습니다`), `${record.done ? day(record.done) + "에 마치셨습니다. " : ""}쓰신 말씀은 아래에서 다시 보실 수 있습니다.`);
      const following = number < book.count ? [book, number + 1] : [BOOKS[BOOKS.indexOf(book) + 1], 1];
      if (following[0]) box.append(el("br"), link(`#${following[0].id}/${following[1]}`, "main-button", `${following[0].name} ${following[1]}${following[0].unit} 쓰기`));
      desk.replaceChildren(box);
      return;
    }
    const [label, text] = verses[current];
    // 글자마다 칸을 나누어 색을 입힙니다.
    const spans = [];
    const verse = el("p", "verse", el("b", "", `${label}절`));
    for (const c of text) {
      if (/[\p{L}\p{N}]/u.test(c)) { const s = el("span", "", c); spans.push(s); verse.append(s); }
      else verse.append(c);
    }
    const input = el("textarea");
    input.setAttribute("aria-label", `${label}절 따라 쓰기`);
    input.placeholder = "여기에 따라 써 주세요";
    for (const [name, value] of [["autocomplete", "off"], ["autocorrect", "off"], ["autocapitalize", "none"], ["spellcheck", "false"], ["enterkeyhint", "next"]]) input.setAttribute(name, value);
    const saved = record.draft && record.draft.at === label ? record.draft.text : record.verses[label] || "";
    input.value = saved;
    const hint = el("p", "hint");
    hint.setAttribute("role", "status");
    const isLast = verses.every(([l], i) => i === current || l in record.verses);
    const submit = button("main-button", isLast ? "마치기" : "다음 절", () => finish(false));
    const anyway = button("text-button", "이대로 넘어가기", () => finish(true));
    anyway.hidden = true;

    function mark(final) {
      const result = check(text, input.value, final);
      spans.forEach((s, i) => { s.className = result.marks[i]; });
      let message = "";
      const e = result.error;
      if (e && e.want && e.got) message = `‘${e.want}’ 자리에 ‘${e.got}’라고 쓰셨습니다.`;
      else if (e && e.want) message = `‘${e.want}’ 글자가 빠졌습니다.`;
      else if (e) message = `‘${e.got}’ 글자가 더 들어갔습니다.`;
      hint.textContent = message || (result.complete ? "잘 쓰셨습니다." : "띄어쓰기와 문장부호는 달라도 괜찮습니다.");
      hint.className = message ? "hint warn" : "hint";
      return result;
    }
    function finish(force) {
      if (!input.value.trim()) { hint.textContent = "말씀을 먼저 써 주세요."; input.focus(); return; }
      const result = mark(true);
      if (!result.complete && !force) { anyway.hidden = false; input.focus(); return; }
      save((r) => {
        r.verses[label] = input.value.trim().replace(/\s+/g, " ");
        r.draft = null;
        if (!r.done && verses.every(([l]) => l in r.verses)) r.done = new Date().toISOString();
      });
      // 브라우저가 저장 공간을 함부로 비우지 않도록 부탁합니다.
      navigator.storage?.persist?.().catch(() => {});
      current = next();
      drawDesk(true);
      drawWritten();
    }
    input.oninput = (event) => {
      // 줄바꿈(엔터)은 "다음 절"과 같습니다.
      if (!event.isComposing && /^insert(LineBreak|Paragraph)$/.test(event.inputType || "")) {
        input.value = input.value.replace(/\n/g, "");
        finish(false);
        return;
      }
      anyway.hidden = true;
      mark(false);
      save((r) => { r.draft = input.value ? { at: label, text: input.value } : null; });
    };
    desk.replaceChildren(verse, input, hint, el("div", "actions", submit, anyway));
    mark(false);
    if (focus) {
      input.focus({ preventScroll: true });
      desk.scrollIntoView({ block: "start" });
    }
  }

  function drawWritten() {
    const rows = all.filter(([label, text]) => !text || label in record.verses).map(([label, text]) => {
      const row = el("li", "", el("b", "", label), el("span", text ? "" : "soft", text ? record.verses[label] : "(없음)"));
      if (text) {
        const edit = button("text-button", "고치기", () => { current = verses.findIndex(([l]) => l === label); drawDesk(true); });
        edit.setAttribute("aria-label", `${label}절 고치기`);
        row.append(edit);
      }
      return row;
    });
    const any = verses.some(([label]) => label in record.verses);
    written.replaceChildren(...(any ? [el("h2", "", "내가 쓴 말씀"), el("ul", "written", ...rows)] : []));
  }

  drawDesk(false);
  drawWritten();
}

// 내가 쓴 말씀 모아 보기
function showMine(message = "") {
  const records = allRecords().sort((a, b) => b.at - a.at);
  const nodes = [heading("내가 쓴 말씀")];
  if (records.length) {
    nodes.push(el("p", "lead", `모두 ${records.filter((r) => r.done).length}장을 마치셨습니다. 누르면 쓰신 말씀을 다시 보실 수 있습니다.`), el("br"));
    nodes.push(el("ul", "mine", ...records.map((r) => el("li", "", link(`#${r.key}`, "", el("strong", "", nameOf(r.key)), el("span", "soft", r.done ? `${day(r.done)} 완료` : `${Object.keys(r.verses).length}절 쓰셨습니다`))))));
  } else {
    nodes.push(el("p", "lead", "아직 쓰신 말씀이 없습니다."), el("br"), link("#", "main-button", "성경필사 시작하기"));
  }

  const file = el("input");
  file.type = "file";
  file.accept = ".json,application/json";
  file.hidden = true;
  file.onchange = async () => {
    if (!file.files[0]) return;
    try {
      const data = JSON.parse(await file.files[0].text());
      if (data.kind !== "hansomang-pilsa" || !data.chapters) throw new Error("다른 파일");
      let added = 0;
      for (const [key, value] of Object.entries(data.chapters)) {
        if (!isKey(key)) continue;
        const theirs = clean(value), mine = read(key);
        // 이 기기에 이미 쓴 절은 그대로 두고, 없는 절만 더합니다.
        write(key, { verses: { ...theirs.verses, ...mine.verses }, draft: mine.draft || theirs.draft, done: mine.done || theirs.done, at: Math.max(mine.at, theirs.at) });
        added++;
      }
      showMine(`${added}장을 불러왔습니다.`);
    } catch {
      showMine("필사 파일이 아니어서 불러오지 못했습니다.");
    }
  };
  const status = el("p", "hint", message);
  status.setAttribute("role", "status");
  const actions = el("div", "actions");
  if (records.length) {
    actions.append(button("main-button", "파일로 보관하기", () => {
      const chapters = Object.fromEntries(records.map(({ key, ...record }) => [key, record]));
      const a = link(URL.createObjectURL(new Blob([JSON.stringify({ kind: "hansomang-pilsa", chapters })], { type: "application/json" })), "");
      const now = new Date();
      a.download = `hansomang-pilsa-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }));
  }
  actions.append(button("text-button", "보관한 파일 불러오기", () => file.click()), file);
  nodes.push(el("div", "keep", el("h2", "", "쓴 말씀 보관하기"), el("p", "", "핸드폰을 바꾸거나 인터넷 기록을 지우면 쓰신 말씀이 사라집니다. 가끔 파일로 보관해 두시면 다시 불러올 수 있습니다."), actions, status));
  view.replaceChildren(...nodes);
}

let turn = 0;
async function route(first) {
  const mine = ++turn;
  const [id, number] = location.hash.slice(1).split("/");
  const book = bookOf(id);
  if (id === "mine") showMine();
  else if (book && isKey(`${id}/${number}`)) {
    try {
      const chapters = await loadBook(id);
      if (mine !== turn) return;
      showChapter(book, Number(number), chapters[number - 1]);
    } catch (error) {
      console.error(error);
      if (mine !== turn) return;
      view.replaceChildren(heading("말씀을 불러오지 못했습니다"), el("p", "lead", "인터넷 연결을 확인하고 다시 눌러 주세요."), el("br"), button("main-button", "다시 불러오기", () => route()));
    }
  } else if (book) showChapters(book);
  else showBooks();
  if (first !== true) {
    scrollTo({ top: 0, behavior: "instant" });
    view.querySelector("h1").focus({ preventScroll: true });
  }
}
addEventListener("hashchange", () => route());
route(true);
