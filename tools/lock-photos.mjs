// 사진을 암호로 잠그는 도구입니다. 비밀번호와 원본 사진은 저장소에 절대 올리지 않습니다.
//
//   처음 만들기:       PHOTO_PASSWORD=... node tools/lock-photos.mjs init
//   사진 추가:         node tools/lock-photos.mjs add 2026-04 "설명" 저장소_밖의_사진.jpg [...]
//   비밀번호 바꾸기:   PHOTO_OLD_PASSWORD=... PHOTO_PASSWORD=... node tools/lock-photos.mjs change
//
// 사진마다 새 AES 열쇠로 잠그고, 그 열쇠는 공개 열쇠(content/photo-lock.json)로 잠급니다.
// 그래서 사진을 추가할 때는 비밀번호가 필요 없습니다. 볼 때만 비밀번호가 필요합니다.
// 비밀번호를 바꾸면 열쇠를 새로 만들어 모든 사진을 다시 잠급니다. 다만 저장소의 예전 기록에 남은
// 파일은 옛 비밀번호로 계속 열립니다.
import { readFile, writeFile, mkdir, unlink } from "node:fs/promises";
import { randomBytes } from "node:crypto";

const root = new URL("../", import.meta.url);
const lockFile = new URL("content/photo-lock.json", root);
const photosFile = new URL("content/photos.json", root);
const { subtle } = globalThis.crypto;
const b64 = (data) => Buffer.from(data).toString("base64");
const RSA = { name: "RSA-OAEP", hash: "SHA-256" };

// main.js와 똑같이 빈칸과 줄표를 빼고 소문자로 맞춥니다.
const clean = (text) => (text || "").replace(/[\s-]/g, "").toLowerCase();

async function wrapKey(password, salt, iterations) {
  const base = await subtle.importKey("raw", Buffer.from(password), "PBKDF2", false, ["deriveKey"]);
  return subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

async function init() {
  const password = clean(process.env.PHOTO_PASSWORD);
  if (password.length < 12) throw new Error("PHOTO_PASSWORD는 12자 이상이어야 합니다. 잠긴 파일은 누구나 받을 수 있어 짧으면 뚫립니다.");
  const pair = await subtle.generateKey({ ...RSA, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, true, ["encrypt", "decrypt"]);
  const salt = randomBytes(16), iv = randomBytes(12), iterations = 600000;
  const wrap = await wrapKey(password, salt, iterations);
  const privateKey = await subtle.encrypt({ name: "AES-GCM", iv }, wrap, await subtle.exportKey("pkcs8", pair.privateKey));
  const lock = { iterations, salt: b64(salt), iv: b64(iv), privateKey: b64(privateKey), publicKey: b64(await subtle.exportKey("spki", pair.publicKey)) };
  await writeFile(lockFile, JSON.stringify(lock, null, 2) + "\n");
}

// 파일 모양: 잠긴 AES 열쇠(384바이트) + iv(12바이트) + 잠긴 사진
async function lockPhoto(photo) {
  const { publicKey } = JSON.parse(await readFile(lockFile, "utf8"));
  const rsa = await subtle.importKey("spki", Buffer.from(publicKey, "base64"), RSA, false, ["encrypt"]);
  const raw = randomBytes(32), iv = randomBytes(12);
  const aes = await subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
  const body = await subtle.encrypt({ name: "AES-GCM", iv }, aes, photo);
  const name = `locked/${randomBytes(8).toString("hex")}.bin`;
  await mkdir(new URL("locked/", root), { recursive: true });
  await writeFile(new URL(name, root), Buffer.concat([Buffer.from(await subtle.encrypt(RSA, rsa, raw)), iv, Buffer.from(body)]));
  return `/${name}`;
}

async function change() {
  const lock = JSON.parse(await readFile(lockFile, "utf8"));
  const buf = (text) => Buffer.from(text, "base64");
  const wrap = await wrapKey(clean(process.env.PHOTO_OLD_PASSWORD), buf(lock.salt), lock.iterations);
  const pkcs8 = await subtle.decrypt({ name: "AES-GCM", iv: buf(lock.iv) }, wrap, buf(lock.privateKey)).catch(() => { throw new Error("옛 비밀번호가 맞지 않습니다."); });
  const key = await subtle.importKey("pkcs8", pkcs8, RSA, false, ["decrypt"]);
  const photos = JSON.parse(await readFile(photosFile, "utf8"));
  // 모두 풀린 것을 확인한 뒤에만 새로 잠급니다.
  const opened = [];
  for (const p of photos.filter((p) => (p.file || "").endsWith(".bin"))) {
    const data = await readFile(new URL(p.file.slice(1), root));
    const aes = await subtle.importKey("raw", await subtle.decrypt(RSA, key, data.subarray(0, 384)), "AES-GCM", false, ["decrypt"]);
    opened.push([p, Buffer.from(await subtle.decrypt({ name: "AES-GCM", iv: data.subarray(384, 396) }, aes, data.subarray(396)))]);
  }
  await init();
  const old = [];
  for (const [p, photo] of opened) {
    old.push(p.file);
    p.file = await lockPhoto(photo);
  }
  await writeFile(photosFile, JSON.stringify(photos, null, 2) + "\n");
  for (const file of new Set(old)) await unlink(new URL(file.slice(1), root));
}

const [command, ...args] = process.argv.slice(2);
if (command === "init") await init();
else if (command === "change") await change();
else if (command === "add" && args.length > 2) {
  const [date, caption, ...files] = args;
  const photos = JSON.parse(await readFile(photosFile, "utf8"));
  for (const file of files) photos.push({ file: await lockPhoto(await readFile(file)), caption, date });
  await writeFile(photosFile, JSON.stringify(photos, null, 2) + "\n");
} else {
  console.error("사용법은 이 파일 맨 위를 보세요.");
  process.exitCode = 1;
}
