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

// ── 스크린샷에서 읽은 글자 → 이름 목록 ──
const UI_WORDS = /전체보기|댓글|투표|참석|불참|미정|마감|출전|신고|세팅|시까지|이후|갈게요|중요|가능|시간|명단/;
const NAME = /^[가-힣][가-힣#○*]{1,3}[A-Za-z]?$/;

export function namesFromOcr(text) {
  const lines = String(text)
    .split(/\n/)
    .map((l) => l.replace(/[，、]/g, ',').replace(/(?<=[가-힣])\s*[.·]\s*(?=[가-힣])/g, ',').trim())
    .filter(Boolean);
  const pieces = (line) => line.split(',').map((p) => p.replace(/[^가-힣A-Za-z#○*]/g, '')).filter(Boolean);
  const isList = (line) => {
    const p = pieces(line);
    return line.includes(',') && !UI_WORDS.test(line) && p.filter((n) => NAME.test(n)).length * 2 >= p.length;
  };

  // 쉼표로 이어진 줄이 없으면: 한 줄에 한 명씩 적힌 캡처
  if (!lines.some(isList)) {
    return lines.filter((l) => !UI_WORDS.test(l)).map((l) => l.replace(/[^가-힣A-Za-z#○*]/g, '')).filter((n) => NAME.test(n));
  }

  const names = [];
  let open = false; // 앞 줄이 명단이어서 이어질 수 있는 상태
  let comma = true;
  for (const line of lines) {
    const p = pieces(line);
    const tail = open && !UI_WORDS.test(line) && p.length === 1 && p[0].length <= 4; // 다음 줄로 넘어간 마지막 이름
    if (!isList(line) && !tail) {
      open = false;
      continue;
    }
    // 줄 끝에서 이름이 잘렸으면 붙인다 ("이" + "계현")
    if (open && !comma && !line.startsWith(',') && names.length && p.length
      && names[names.length - 1].length + p[0].length <= 4) {
      names[names.length - 1] += p.shift();
    }
    names.push(...p);
    open = true;
    comma = line.endsWith(',');
  }
  return names.filter((n) => NAME.test(n));
}

// 서버 명단을 어떻게 받을지: 같으면 그대로, 이 기기에서 안 고쳤으면 바로 바꾸고, 고쳤으면 물어본다
export function syncDecision(local, synced, server) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (same(local, server)) return 'same';
  return !local.length || same(local, synced) ? 'apply' : 'ask';
}

// ── 날짜·제목별 저장 목록 ──
export const entryKey = (e) => `${e.date}|${e.title}`;

export function toEntries(stored) {
  if (!Array.isArray(stored)) return [];
  const texts = (list) => list.filter((n) => typeof n === 'string');
  // 예전 방식(이름만 저장)은 한 묶음으로 보여 준다
  if (typeof stored[0] === 'string') return [{ title: '이전에 저장한 명단', date: '', names: texts(stored) }];
  return stored
    .filter((e) => e && typeof e.title === 'string' && Array.isArray(e.names))
    .map((e) => ({ title: e.title, date: String(e.date || ''), names: texts(e.names) }));
}

// 날짜와 제목이 같으면 덮어쓰고, 최근 날짜부터 30개까지
export function upsertEntry(entries, entry) {
  const others = entries.filter((e) => entryKey(e) !== entryKey(entry));
  return [entry, ...others.slice(0, 29)].sort((a, b) => b.date.localeCompare(a.date));
}
