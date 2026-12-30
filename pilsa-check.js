// 쓴 글을 본문과 견주는 부분입니다. 띄어쓰기와 문장부호는 보지 않습니다.
const isLetter = (c) => /[\p{L}\p{N}]/u.test(c);
const isJamo = (c) => /[\u1100-\u11ff\u3131-\u318e\u00b7\u2025\u2022]/.test(c);

export const letters = (text) => [...text.normalize("NFC")].filter(isLetter);

// 아직 조합 중일 수 있는 끝 글자를 떼어 냅니다. (예: "하"를 치는 중의 "ㅎ", "나"로 넘어가기 전의 "한")
function split(text) {
  const all = [...text.normalize("NFC")].filter((c) => isLetter(c) || isJamo(c));
  let end = all.length;
  while (end && isJamo(all[end - 1])) end--;
  if (end) end--;
  return [all.slice(0, end), all.slice(end)];
}

// 돌려주는 값: marks는 본문 글자마다 "ok"·"bad"·"" , error는 첫 번째로 다른 곳, complete는 다 맞게 썼는지.
// final이 false이면 끝 글자는 틀렸다고 하지 않습니다.
export function check(target, typed, final = false) {
  const goal = letters(target);
  const [settled, pending] = final ? [[...typed.normalize("NFC")].filter((c) => isLetter(c) || isJamo(c)), []] : split(typed);
  const n = settled.length, m = goal.length, w = m + 1;
  const cost = new Uint16Array((n + 1) * w);
  for (let j = 0; j <= m; j++) cost[j] = j;
  for (let i = 1; i <= n; i++) {
    cost[i * w] = i;
    for (let j = 1; j <= m; j++) {
      cost[i * w + j] = Math.min(
        cost[(i - 1) * w + j - 1] + (settled[i - 1] === goal[j - 1] ? 0 : 1),
        cost[(i - 1) * w + j] + 1,
        cost[i * w + j - 1] + 1,
      );
    }
  }
  // 쓰는 중에는 본문의 앞부분과, 다 쓴 뒤에는 본문 전체와 견줍니다.
  let j = m;
  if (!final) {
    j = 0;
    for (let k = 1; k <= m; k++) {
      const a = cost[n * w + k], b = cost[n * w + j];
      if (a < b || (a === b && Math.abs(k - n) < Math.abs(j - n))) j = k;
    }
  }
  const reached = j;
  const marks = Array(m).fill("");
  let error = null;
  let i = n;
  while (i || j) {
    const here = cost[i * w + j];
    if (i && j && here === cost[(i - 1) * w + j - 1] + (settled[i - 1] === goal[j - 1] ? 0 : 1)) {
      i--; j--;
      if (settled[i] === goal[j]) marks[j] = "ok";
      else { marks[j] = "bad"; error = { want: goal[j], got: settled[i] }; }
    } else if (j && here === cost[i * w + j - 1] + 1) {
      j--;
      marks[j] = "bad"; error = { want: goal[j], got: "" };
    } else {
      i--;
      error = { want: "", got: settled[i], after: goal[j - 1] || "" };
    }
  }
  if (pending.length === 1 && pending[0] === goal[reached]) marks[reached] = "ok";
  return { marks, error, complete: !error && marks.every((mark) => mark === "ok") && settled.length + pending.length === m };
}
