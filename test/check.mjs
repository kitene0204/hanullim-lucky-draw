import assert from 'node:assert/strict';
import { parseNames, namesFromOcr, mergeNames, pool, pick, syncDecision, toEntries, upsertEntry } from '../js/logic.js';

assert.deepEqual(parseNames('1. 홍길동\n2) 이순신\n3.강감찬\n'), ['홍길동', '이순신', '강감찬']);
assert.deepEqual(parseNames('홍길동, 이순신 강감찬'), ['홍길동', '이순신', '강감찬']);
assert.deepEqual(parseNames('참석 (3명)\n✅ 홍길동님\n- 이순신 총무\n참석자 2명'), ['홍길동', '이순신']);
assert.deepEqual(parseNames('1 홍길동 2 이순신'), ['홍길동', '이순신']);
assert.deepEqual(parseNames('번개맨\n김 철수\nJohn Kim\n손님'), ['번개맨', '김 철수', 'John Kim', '손님']);
assert.deepEqual(parseNames('123\n\n , '), []);

const m = mergeNames(['홍길동'], ['홍길동', '이순신', '이순신']);
assert.deepEqual(m.people, ['홍길동', '이순신']);
assert.equal(m.duplicates.length, 2);

assert.deepEqual(pool({ people: ['a', 'b', 'c'], winners: [{ name: 'a' }], excluded: ['c'] }), ['b']);

const people = Array.from({ length: 50 }, (_, i) => `p${i}`);
const state = { people, winners: [], excluded: [] };
while (pool(state).length) state.winners.push(...pick(pool(state), 7).map((name) => ({ name })));
assert.equal(new Set(state.winners.map((w) => w.name)).size, 50);
assert.equal(pick(['a'], 5).length, 1);

const hits = [0, 0, 0, 0, 0];
for (let i = 0; i < 50000; i++) hits[pick([0, 1, 2, 3, 4], 1)[0]]++;
assert.ok(hits.every((h) => h > 9400 && h < 10600), `치우침: ${hits}`);
assert.deepEqual(
  namesFromOcr('13시 30분 참석 신고 및 세팅\n김하늘, 이바다, 박구름, 최나무, 이\n바람, 정별\n전체보기 >\n14시까지 갈게요!\n강 산, 조은빛,\n윤슬기\n전체보기'),
  ['김하늘', '이바다', '박구름', '최나무', '이바람', '정별', '강산', '조은빛', '윤슬기'],
);
assert.deepEqual(namesFromOcr('참석자 명단\n1 김하늘\n2 이바다\n전체보기'), ['김하늘', '이바다']);
assert.equal(syncDecision(['a'], [], ['a']), 'same');
assert.equal(syncDecision([], [], ['a']), 'apply');
assert.equal(syncDecision(['a'], ['a'], ['a', 'b']), 'apply');
assert.equal(syncDecision(['a', 'c'], ['a'], ['a', 'b']), 'ask');
assert.equal(syncDecision(['a'], undefined, ['b']), 'ask');
assert.deepEqual(toEntries(['a', 'b']), [{ title: '이전에 저장한 명단', date: '', names: ['a', 'b'] }]);
assert.deepEqual(toEntries([]), []);
assert.deepEqual(toEntries(undefined), []);
let list = upsertEntry([], { title: '가', date: '2026-01-01', names: ['a'] });
list = upsertEntry(list, { title: '나', date: '2026-12-01', names: ['b'] });
list = upsertEntry(list, { title: '가', date: '2026-01-01', names: ['c'] });
assert.deepEqual(list.map((e) => [e.title, e.names[0]]), [['나', 'b'], ['가', 'c']]);
for (let i = 0; i < 40; i++) list = upsertEntry(list, { title: `t${i}`, date: '2026-12-31', names: [] });
assert.equal(list.length, 30);
assert.equal(upsertEntry(list, { title: '옛날', date: '2020-01-01', names: [] }).at(-1).title, '옛날');
console.log('모두 통과');
