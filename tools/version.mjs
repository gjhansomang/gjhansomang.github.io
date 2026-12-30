// 고친 js와 css를 핸드폰과 컴퓨터가 바로 새로 받도록, 부르는 주소에 버전(?v=...)을 붙이는 도구입니다.
// js나 css를 고친 뒤 올리기 전에 실행합니다.
//
//   붙이기:   node tools/version.mjs
//   확인만:   node tools/version.mjs --check
//
// 버전은 파일 내용으로 만들기 때문에, 고치지 않은 파일의 주소는 바뀌지 않습니다.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";

const root = new URL("../", import.meta.url);
const files = readdirSync(root);
const checking = process.argv.includes("--check");
const texts = new Map(files.filter((f) => /\.(html|js|css)$/.test(f)).map((f) => [f, readFileSync(new URL(f, root), "utf8")]));
const done = new Map();

// 다른 파일을 부르는 주소부터 고친 뒤에 그 파일의 버전을 정합니다.
function stamp(file) {
  if (done.has(file)) return done.get(file);
  const text = texts.get(file).replace(/((?:href|src)="|from "\.\/)([\w-]+\.(?:js|css))(?:\?v=\w+)?"/g, (all, before, name) => (texts.has(name) ? `${before}${name}?v=${stamp(name)}"` : all));
  const version = createHash("sha256").update(text).digest("hex").slice(0, 8);
  if (text !== texts.get(file)) {
    console.log(checking ? `버전이 맞지 않습니다: ${file}` : `고쳤습니다: ${file}`);
    if (checking) process.exitCode = 1;
    else writeFileSync(new URL(file, root), text);
  }
  done.set(file, version);
  return version;
}
for (const file of texts.keys()) stamp(file);
