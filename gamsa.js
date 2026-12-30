// 오늘의 감사 화면입니다. 쓴 글은 각자의 브라우저에만 저장되고, 본인이 "나누기"를 누를 때만 밖으로 나갑니다.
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

// 날짜는 "2026-12-30"처럼 쓰는 기기의 날짜로 적습니다.
const keyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = () => keyOf(new Date());
const dateOf = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };
const isKey = (key) => /^\d{4}-\d{2}-\d{2}$/.test(key) && keyOf(dateOf(key)) === key;
const monthName = (key) => `${Number(key.slice(0, 4))}년 ${Number(key.slice(5, 7))}월`;
const dayName = (key) => `${Number(key.slice(5, 7))}월 ${Number(key.slice(8))}일 ${"일월화수목금토"[dateOf(key).getDay()]}요일`;

// 저장: 하루에 한 칸씩 씁니다. { items: ["감사한 일", ...], at: 마지막으로 쓴 때 }
const PREFIX = "gamsa:";
const memory = new Map(); // 저장이 막힌 브라우저에서도 창을 닫기 전까지는 쓸 수 있게 합니다.
function clean(value) {
  const items = Array.isArray(value?.items) ? value.items.filter((t) => typeof t === "string").map((t) => t.trim()).filter(Boolean) : [];
  return { items, at: Number.isFinite(value?.at) ? value.at : 0 };
}
function read(key) {
  if (memory.has(key)) return memory.get(key);
  try { return clean(JSON.parse(localStorage.getItem(PREFIX + key))); } catch { return clean(null); }
}
function write(key, value) {
  const record = clean(value);
  try {
    const text = record.items.length ? JSON.stringify(record) : null;
    if (text) localStorage.setItem(PREFIX + key, text);
    else localStorage.removeItem(PREFIX + key);
    if (localStorage.getItem(PREFIX + key) !== text) throw new Error("저장되지 않음");
    memory.delete(key);
    return true;
  } catch {
    memory.set(key, record);
    const note = document.getElementById("store-note");
    note.textContent = "이 브라우저에서는 쓰신 감사가 저장되지 않습니다. 창을 닫으면 지워지니 크롬이나 사파리에서 열어 주세요.";
    note.className = "alert";
    return false;
  }
}
function allDays() {
  const keys = new Set(memory.keys());
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.startsWith(PREFIX)) keys.add(key.slice(PREFIX.length));
    }
  } catch {}
  return [...keys].filter(isKey).map((key) => ({ key, ...read(key) })).filter((r) => r.items.length).sort((a, b) => (a.key < b.key ? 1 : -1));
}

// 쓰기 화면
let openDay = ""; // 지금 쓰고 있는 날
function showDay(key) {
  openDay = key;
  const isToday = key === today();
  const list = el("ol", "thanks");
  const status = el("p", "hint");
  status.setAttribute("role", "status");
  const saved = el("p");
  saved.setAttribute("role", "status");
  const bar = el("div", "save-bar still");
  // 저장이 막혀 있으면 바로 알리고, 아니면 앞의 안내를 지웁니다.
  const tell = (kept, message = "") => {
    bar.classList.toggle("failed", !kept);
    saved.textContent = kept ? message : "저장하지 못했습니다. 크롬이나 사파리에서 열어 주세요.";
  };
  const inputs = () => [...list.querySelectorAll("textarea")];
  const save = () => write(key, { items: inputs().map((i) => i.value), at: Date.now() });
  const fit = (input) => { input.style.height = "auto"; input.style.height = `${input.scrollHeight + 4}px`; };

  function add(text = "") {
    const number = inputs().length + 1;
    const input = el("textarea");
    input.rows = 1;
    input.value = text;
    input.setAttribute("aria-label", `감사 ${number}`);
    input.setAttribute("enterkeyhint", "next");
    if (number === 1) input.placeholder = "감사한 일을 써 주세요";
    input.oninput = (event) => {
      // 엔터를 누르면 다음 칸으로 갑니다.
      const enter = !event.isComposing && /^insert(LineBreak|Paragraph)$/.test(event.inputType || "");
      if (enter) input.value = input.value.replace(/\n/g, "");
      fit(input);
      status.textContent = "";
      tell(save());
      if (enter && input.value.trim()) (inputs()[number] || add()).focus();
    };
    list.append(el("li", "", el("b", "", String(number)), input));
    return input;
  }

  const items = read(key).items;
  for (let i = 0; i < Math.max(3, items.length); i++) add(items[i]);
  const done = button("main-button", "저장하기", () => {
    if (!inputs().some((i) => i.value.trim()) && !read(key).items.length && isToday) {
      saved.textContent = "감사한 일을 먼저 써 주세요.";
      inputs()[0].focus();
      return;
    }
    tell(save(), "저장되었습니다. ‘지난 감사’에서 다시 보실 수 있습니다.");
    // 브라우저가 저장 공간을 함부로 비우지 않도록 부탁합니다.
    navigator.storage?.persist?.().catch(() => {});
  });
  // 나누기: 핸드폰에서는 공유 창을 열고, 공유 창이 없는 기기에서는 글을 복사합니다. 받을 곳은 쓴 사람이 고릅니다.
  const share = button("text-button", "밴드·카카오톡으로 나누기", async () => {
    save();
    const { items } = read(key);
    if (!items.length) {
      status.textContent = "감사한 일을 먼저 써 주세요.";
      inputs()[0].focus();
      return;
    }
    const text = [`오늘의 감사 (${dayName(key)})`, ...items.map((t, i) => `${i + 1}. ${t}`)].join("\n");
    if (navigator.share) {
      try { await navigator.share({ text }); return; } catch (error) { if (error.name === "AbortError") return; }
    }
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = "글을 복사했습니다. 밴드나 카카오톡에 붙여 넣어 주세요.";
    } catch {
      status.textContent = "이 브라우저에서는 나누기가 되지 않습니다. 크롬이나 사파리에서 열어 주세요.";
    }
  });
  bar.append(done, saved);
  view.replaceChildren(
    ...(isToday ? [] : [link("#mine", "back", "지난 감사로 돌아가기")]),
    heading(isToday ? "오늘의 감사" : `${dayName(key)}의 감사`),
    el("p", "lead", isToday ? `${dayName(key)}입니다. 오늘 하루 감사한 일을 적어 보세요. 한 가지만 쓰셔도 됩니다.` : "고치거나 더 쓰실 수 있습니다. 칸을 비우면 그 감사는 지워집니다."),
    list,
    button("text-button", "한 칸 더 쓰기", () => add().focus()),
    bar,
    el("div", "actions", share),
    status,
  );
  inputs().forEach(fit);
}

// 지난 감사 모아 보기
function showMine(message = "") {
  openDay = "";
  const days = allDays();
  const nodes = [heading("지난 감사")];
  if (days.length) {
    nodes.push(el("p", "lead", `모두 ${days.length}일의 감사를 쓰셨습니다.`));
    let month = "", list;
    for (const { key, items } of days) {
      if (monthName(key) !== month) {
        month = monthName(key);
        list = el("ul", "days");
        nodes.push(el("h2", "", month), list);
      }
      const edit = link(`#${key}`, "", "고치기");
      edit.setAttribute("aria-label", `${dayName(key)} 고치기`);
      list.append(el("li", "", el("div", "top-line", el("strong", "", dayName(key)), edit), el("ol", "", ...items.map((t) => el("li", "", t)))));
    }
  } else {
    nodes.push(el("p", "lead", "아직 쓰신 감사가 없습니다."), el("br"), link("#", "main-button", "오늘의 감사 쓰기"));
  }

  const file = el("input");
  file.type = "file";
  file.accept = ".json,application/json";
  file.hidden = true;
  file.onchange = async () => {
    if (!file.files[0]) return;
    try {
      const data = JSON.parse(await file.files[0].text());
      if (data.kind !== "hansomang-gamsa" || !data.days) throw new Error("다른 파일");
      let added = 0;
      for (const [key, value] of Object.entries(data.days)) {
        if (!isKey(key)) continue;
        const theirs = clean(value), mine = read(key);
        // 이 기기에 이미 쓴 감사는 그대로 두고, 없는 것만 더합니다.
        write(key, { items: [...mine.items, ...theirs.items.filter((t) => !mine.items.includes(t))], at: Math.max(mine.at, theirs.at) });
        added++;
      }
      showMine(`${added}일의 감사를 불러왔습니다.`);
    } catch {
      showMine("오늘의 감사 파일이 아니어서 불러오지 못했습니다.");
    }
  };
  const status = el("p", "hint", message);
  status.setAttribute("role", "status");
  const actions = el("div", "actions");
  if (days.length) {
    actions.append(button("main-button", "파일로 보관하기", () => {
      const data = { kind: "hansomang-gamsa", days: Object.fromEntries(allDays().map(({ key, ...record }) => [key, record])) };
      const a = link(URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" })), "");
      a.download = `hansomang-gamsa-${today()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }));
  }
  actions.append(button("text-button", "보관한 파일 불러오기", () => file.click()), file);
  nodes.push(el("div", "keep", el("h2", "", "쓴 감사 보관하기"), el("p", "", "핸드폰을 바꾸거나 인터넷 기록을 지우면 쓰신 감사가 사라집니다. 가끔 파일로 보관해 두시면 다시 불러올 수 있습니다."), actions, status));
  view.replaceChildren(...nodes);
}

function draw() {
  const where = location.hash.slice(1);
  if (where === "mine") showMine();
  else showDay(isKey(where) ? where : today());
}
addEventListener("hashchange", () => {
  draw();
  scrollTo({ top: 0, behavior: "instant" });
  view.querySelector("h1").focus({ preventScroll: true });
});
// 날이 바뀐 뒤 다시 열면 새 날의 빈 칸을 보여 줍니다. 쓴 글은 이미 저장되어 있습니다.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !location.hash.slice(1) && openDay !== today()) draw();
});
// 다른 창에서 쓴 것을 옛 내용으로 덮어쓰지 않도록 다시 그립니다.
addEventListener("storage", (event) => {
  if ((event.key === null || event.key.startsWith(PREFIX)) && !document.hasFocus()) draw();
});
draw();
