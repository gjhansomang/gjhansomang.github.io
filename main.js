// content 폴더의 내용을 화면에 채웁니다. 보통은 이 파일을 고칠 필요가 없습니다.
const $ = (id) => document.getElementById(id);
// 파일 하나를 못 읽어도 나머지 내용은 나옵니다.
async function load(name, fallback) {
  try {
    const response = await fetch(`content/${name}.json`, { cache: "no-cache" });
    if (!response.ok) throw new Error(response.status);
    return (await response.json()) || fallback;
  } catch (error) {
    console.error(`${name}.json을 읽지 못했습니다.`, error);
    return fallback;
  }
}
const [church, ...lists] = await Promise.all([
  load("church", {}),
  ...["slides", "services", "sermons", "news", "bulletins", "photos"].map((name) => load(name, [])),
]);
const [slideList, services, sermons, news, bulletins, photos] = lists;
const C = { ...church, slides: slideList, services, sermons, news, bulletins, photos };

// "/images/..."를 이 홈페이지 폴더 기준 주소로 바꿉니다.
const local = (path) => (path || "").replace(/^\//, "");
const newest = (items) => [...items].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
C.sermons = newest(C.sermons);
C.bulletins = newest(C.bulletins);
// 소식은 다가오는 일정을 가까운 순서로, 그다음 지난 소식을 최근 순서로 보여 줍니다.
const now = new Date();
const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
const upcoming = (n) => (n.date || "") >= today;
C.news = [...newest(C.news.filter(upcoming)).reverse(), ...newest(C.news.filter((n) => !upcoming(n)))];
const EMPTY = "준비 중입니다";

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function fill(id, text) {
  $(id).textContent = text || EMPTY;
  $(id).classList.toggle("empty", !text);
}

function photo(file, alt) {
  const img = el("img");
  img.src = local(file);
  img.alt = alt || "";
  img.loading = "lazy";
  return img;
}

function list(id, items, makeRow) {
  $(id).append(...(items.length ? items.map(makeRow) : [el("li", "empty", EMPTY)]));
}

function row(date, title, detail, link, linkText) {
  const body = el("div", "row-body", el("strong", "", title));
  if (detail) body.append(el("span", "", detail));
  const item = el("li", "", el("span", "date", date), body);
  if (link) {
    const a = el("a", "", linkText);
    a.href = link;
    item.append(a);
  }
  return item;
}

// 큰 그림 넘기기
const slides = C.slides.map((s) => {
  const node = el("div", `slide ${s.photo ? "shade" : "plain"}`, el("p", "slogan", s.title), el("p", "sub", s.text || ""));
  if (s.label) node.prepend(el("p", "label", s.label));
  node.prepend(el("div", "photo"));
  if (s.photo) node.firstChild.style.backgroundImage = `url("${local(s.photo)}")`;
  return node;
});
$("slides").append(...slides);

let current = 0;
let timer = null;
const dots = slides.map((_, i) => {
  const dot = el("button", "dot");
  dot.type = "button";
  dot.setAttribute("aria-label", `${i + 1}번째 그림 보기`);
  // 누른 그림부터 다시 6초를 셉니다. 멈춰 둔 상태라면 멈춘 채로 둡니다.
  dot.onclick = () => { show(i); if (timer) play(); };
  return dot;
});
const playButton = el("button", "play");
playButton.type = "button";
playButton.onclick = () => (timer ? stop() : play());

function show(i) {
  current = i;
  slides.forEach((s, n) => s.classList.toggle("on", n === i));
  dots.forEach((d, n) => d.setAttribute("aria-current", n === i));
}
function play() {
  clearInterval(timer);
  timer = setInterval(() => show((current + 1) % slides.length), 6000);
  playButton.textContent = "멈춤";
}
function stop() {
  clearInterval(timer);
  timer = null;
  playButton.textContent = "재생";
}
show(0);
if (slides.length > 1) {
  $("controls").append(...dots, playButton);
  // 기기의 "애니메이션 줄이기"가 켜져 있어도 넘깁니다. 흐려지며 바뀔 뿐 움직임은 없고, "멈춤" 단추로 멈출 수 있습니다.
  play();
}

// 바로가기의 최근 설교
const latest = C.sermons[0];
$("latest-title").textContent = latest ? latest.title : "설교를 준비하고 있습니다";
$("latest-verse").textContent = (latest && latest.verse) || "";

// 오늘이 주일이면 오늘을, 아니면 다음 주일을 보여 줍니다.
const sunday = new Date();
sunday.setDate(sunday.getDate() + ((7 - sunday.getDay()) % 7));
$("sunday-date").textContent = `${sunday.getMonth() + 1}월 ${sunday.getDate()}일`;

fill("about-title", C.aboutTitle);
fill("about-text", C.aboutText);
$("about-text").hidden = !C.aboutText;
$("greeting-text").textContent = C.greeting || "";
$("greeting").hidden = !C.greeting;
fill("pastor-name", C.pastorName || "섬기는 사람");
fill("pastor-text", C.pastorText);
if (C.pastorPhoto) $("pastor-photo").append(photo(C.pastorPhoto, C.pastorName));

$("services").append(...C.services.map((s) => {
  const node = el("div", "", el("dt", "", s.name), el("dd", s.time ? "" : "empty", s.time || EMPTY));
  if (s.place) node.append(el("dd", "place", s.place));
  return node;
}));

list("sermon-list", C.sermons, (s) => row(s.date, s.title, s.verse, s.link, "설교 보기"));
list("news-list", C.news, (n) => row(n.date, n.title, n.text));
list("bulletin-list", C.bulletins, (b) => row(b.date, b.title || "주일 주보", "", local(b.file), "열기"));

// 잠긴 사진(/locked/*.bin)은 비밀번호로 푼 열쇠가 있어야 볼 수 있습니다. 만드는 방법은 tools/lock-photos.mjs에 있습니다.
const isLocked = (p) => (p.file || "").endsWith(".bin");
const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const SAVED = "photo-password";
// 저장이 막힌 브라우저에서도 사진은 볼 수 있게 합니다.
const saved = {
  get() { try { return localStorage.getItem(SAVED); } catch { return null; } },
  set(value) { try { localStorage.setItem(SAVED, value); } catch {} },
  clear() { try { localStorage.removeItem(SAVED); } catch {} },
};

// 비밀번호가 틀리면 null을 돌려줍니다.
async function openLock(lock, password) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  const wrap = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: bytes(lock.salt), iterations: lock.iterations }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  let pkcs8;
  try {
    pkcs8 = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(lock.iv) }, wrap, bytes(lock.privateKey));
  } catch {
    return null;
  }
  return crypto.subtle.importKey("pkcs8", pkcs8, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["decrypt"]);
}

async function showLocked(img, file, key) {
  try {
    const response = await fetch(local(file));
    if (!response.ok) throw new Error(response.status);
    const data = new Uint8Array(await response.arrayBuffer());
    const raw = await crypto.subtle.decrypt({ name: "RSA-OAEP" }, key, data.subarray(0, 384));
    const aes = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.subarray(384, 396) }, aes, data.subarray(396));
    img.src = URL.createObjectURL(new Blob([plain], { type: "image/jpeg" }));
  } catch (error) {
    console.error(`${file}을 열지 못했습니다.`, error);
  }
}

// 잠긴 사진은 화면 가까이 왔을 때 받아서 풉니다.
function lockedPhoto(p, key) {
  const img = el("img");
  img.alt = p.caption || "";
  const watcher = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    watcher.disconnect();
    showLocked(img, p.file, key);
  }, { rootMargin: "600px" });
  watcher.observe(img);
  return img;
}

// 사진을 연월별로 묶어 최근 것부터 보여 줍니다. 날짜가 없는 사진은 맨 아래 "교회 모습"에 모읍니다.
function renderPhotos(photos, key) {
  const groups = new Map();
  for (const p of photos) {
    if (!p.file || (isLocked(p) && !key)) continue;
    const month = (p.date || "").slice(0, 7);
    if (!groups.has(month)) groups.set(month, []);
    groups.get(month).push(p);
  }
  const months = [...groups.keys()].sort().reverse();
  $("photo-list").replaceChildren(...months.map((month) => {
    const [year, number] = month.split("-");
    const title = month ? `${year}년 ${Number(number)}월` : "교회 모습";
    const grid = el("div", "photos", ...groups.get(month).map((p) => {
      const img = isLocked(p) ? lockedPhoto(p, key) : photo(p.file, p.caption);
      if (p.position) img.style.objectPosition = p.position;
      const figure = el("figure", "", img);
      if (p.caption) figure.append(el("figcaption", "", p.caption));
      return figure;
    }));
    return el("div", "month", el("h3", "", title), grid);
  }));
  if (!photos.length) $("photo-list").append(el("p", "empty", EMPTY));
}

async function setupLock() {
  const lock = await load("photo-lock", null);
  if (!lock || !C.photos.some(isLocked)) return;
  const form = $("photo-lock"), input = $("photo-password"), message = $("photo-message"), button = form.querySelector("button");
  async function unlock(password) {
    const key = await openLock(lock, password);
    if (!key) return false;
    saved.set(password);
    form.hidden = true;
    $("photo-relock").hidden = false;
    renderPhotos(C.photos, key);
    return true;
  }
  form.onsubmit = async (event) => {
    event.preventDefault();
    const password = input.value.replace(/[\s-]/g, "").toLowerCase();
    if (!password) return;
    button.disabled = true;
    message.textContent = "여는 중입니다…";
    try {
      message.textContent = (await unlock(password)) ? "" : "비밀번호가 맞지 않습니다. 다시 확인해 주세요.";
      if (form.hidden) input.value = "";
    } catch (error) {
      console.error(error);
      message.textContent = "이 브라우저에서는 사진을 열 수 없습니다. 크롬이나 사파리에서 열어 주세요.";
    }
    button.disabled = false;
  };
  $("photo-relock").onclick = () => {
    saved.clear();
    form.hidden = false;
    $("photo-relock").hidden = true;
    renderPhotos(C.photos);
  };
  const old = saved.get();
  if (old && await unlock(old).catch(() => false)) return;
  // 비밀번호가 바뀌었으면 저장된 옛 비밀번호를 지우고 다시 묻습니다.
  if (old) saved.clear();
  form.hidden = false;
}
renderPhotos(C.photos);
await setupLock();
if (C.visitPhoto) $("visit-photo").append(photo(C.visitPhoto, "한소망교회 건물"));
fill("address", C.address);
$("phone").parentElement.hidden = !C.phone;
if (C.phone) {
  const call = el("a", "", C.phone);
  call.href = "tel:" + C.phone.replace(/[^\d+]/g, "");
  $("phone").append(call);
}
if (C.transitMap) $("transit-map").append(photo(C.transitMap, "한소망교회 약도. 숲별단지, 현대공조와 모화공단, 모화초등학교 근처이며 큰길은 입실과 울산 방면으로 이어집니다."));
if (C.transit || !C.transitMap) fill("transit", C.transit);
fill("parking", C.parking);
if (C.address) {
  $("map-link").href = "https://map.naver.com/p/search/" + encodeURIComponent(C.address);
  $("map-link").hidden = false;
}

// 내용이 채워진 뒤, 주소에 적힌 메뉴 자리로 옮겨 줍니다.
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
