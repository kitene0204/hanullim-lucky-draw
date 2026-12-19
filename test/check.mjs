import assert from 'node:assert/strict';
import { parseNames, mergeNames, pool, pick } from '../js/logic.js';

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
console.log('모두 통과');
