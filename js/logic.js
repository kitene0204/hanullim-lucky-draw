// 화면과 상관없는 계산: 명단 정리, 공정한 뽑기

const TITLES = new Set(['회장', '부회장', '총무', '감사', '고문', '회원', '님', '참석', '참여']);
const HEADER = /^(참석|참석자|불참|미정|명단|참석자\s*명단|참석\s*명단)$|^(참석|참석자|불참|미정|총|총원|합계|투표)?\s*[:：]?\s*\d+\s*명$/;

export function parseNames(text) {
  const cleaned = String(text)
    .replace(/[(\[（][^)\]）]*\d[^)\]）]*[)\]）]/g, ' ') // (23명) 같은 숫자 괄호
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200B-\u200D]/gu, ' ');
  const names = [];
  for (const piece of cleaned.split(/[\n\r,，、;\t|/·ㆍ]+/)) {
    const line = piece
      .replace(/^\s*(?:(?:\d+\s*(?:[.):]|번(?![가-힣]))?|[-–—•●○▪■*✓✔☑>])\s*)+/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!line || HEADER.test(line)) continue;
    const tokens = line
      .split(' ')
      .filter((t) => !TITLES.has(t) && !/^\d+[.)]?$/.test(t))
      .map((t) => t.replace(/^\d+[.)]/, '').replace(/(?<=^[가-힣]{2,4})님$/, ''))
      .filter(Boolean);
    // "홍길동 이순신 강감찬"처럼 띄어쓰기로만 이어진 이름은 나눈다
    const allNames = tokens.every((t) => /^[가-힣]{2,4}[A-Za-z]?$/.test(t));
    const parts = allNames ? tokens : [tokens.join(' ')];
    for (const p of parts) if (/[\p{L}]/u.test(p)) names.push(p);
  }
  return names;
}

export function mergeNames(current, added) {
  const seen = new Set(current);
  const people = [...current];
  const duplicates = [];
  for (const name of added) {
    if (seen.has(name)) duplicates.push(name);
    else {
      seen.add(name);
      people.push(name);
    }
  }
  return { people, duplicates, addedCount: people.length - current.length };
}

export function pool(state) {
  const gone = new Set([...state.winners.map((w) => w.name), ...state.excluded]);
  return state.people.filter((n) => !gone.has(n));
}

// 0 이상 n 미만의 치우침 없는 난수
export function randomInt(n) {
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
}

export function pick(list, count) {
  const bag = [...list];
  const out = [];
  while (out.length < count && bag.length) out.push(bag.splice(randomInt(bag.length), 1)[0]);
  return out;
}
