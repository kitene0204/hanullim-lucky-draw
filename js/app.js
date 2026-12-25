import { parseNames, namesFromOcr, mergeNames, pool, pick, randomInt, syncDecision, entryKey, toEntries, upsertEntry } from './logic.js';
import { readImage } from './ocr.js';
import { rpc } from './cloud.js';
import { sound, unlock, tick, pop, fanfare } from './sound.js';
import { burst } from './confetti.js';

const $ = (id) => document.getElementById(id);
const KEY = 'hanullim-lucky-draw';

const state = { people: [], winners: [], excluded: [], round: 0, sound: true, voice: false, theme: 'light' };
try {
  Object.assign(state, JSON.parse(localStorage.getItem(KEY)) || {});
} catch { /* 저장을 못 쓰는 브라우저면 그냥 새로 시작 */ }
// 대시보드와 같은 새 화면으로 바뀐 뒤 처음 열 때는 밝게 시작
if (!state.look) Object.assign(state, { look: 1, theme: 'light' });

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    $('notice').textContent = '이 브라우저는 저장이 안 돼요. 창을 닫지 마세요.';
  }
}

let rolling = false;
let skip = null;
let shown = null; // 지금 결과창에 보이는 회차
let timers = [];

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, onClick, className) {
  const b = el('button', text, className);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function manyValue() {
  const left = pool(state).length;
  const n = Math.floor(Number($('many').value)) || 1;
  return Math.min(Math.max(n, 1), Math.max(left, 1));
}

function renderButtons() {
  const left = pool(state).length;
  $('drawOne').disabled = rolling || left === 0;
  $('drawMany').disabled = rolling || left === 0;
  for (const id of ['minus', 'plus', 'many', 'addBtn', 'clearBtn', 'resetBtn', 'loadBtn']) $(id).disabled = rolling;
}

function render() {
  const left = pool(state).length;
  const winners = new Set(state.winners.map((w) => w.name));
  const excluded = new Set(state.excluded);

  $('total').textContent = state.people.length ? `(${state.people.length}명)` : '';
  $('counts').replaceChildren(
    '남은 사람 ', el('b', `${left}명`), ` · 당첨 ${state.winners.length}명`,
    excluded.size ? ` · 제외 ${excluded.size}명` : '',
  );
  // 제외된 사람은 뽑기 버튼 위에 크게 보여 준다
  $('outBox').hidden = !excluded.size;
  $('outTitle').textContent = `제외된 사람 ${excluded.size}명 (이름을 누르면 되돌려요)`;
  $('outList').replaceChildren(...state.excluded.map((name) => {
    const li = el('li');
    li.append(button(`${name} ↩`, () => restore(name)));
    return li;
  }));
  if (!rolling) {
    $('stageLabel').textContent = !state.people.length ? '참석자 명단을 먼저 넣어 주세요'
      : left ? '두근두근, 다음 주인공은?' : '모두 뽑았어요!';
    $('stageName').textContent = '';
    $('stage').classList.add('idle');
  }

  $('history').replaceChildren(...state.winners.map((w, i) => {
    const li = el('li');
    const who = el('span', w.name, 'who');
    if (w.prize) who.append(el('small', w.prize));
    li.append(el('span', `${i + 1}`, 'no'), who, button('취소', () => cancelWin(w.name), 'small'));
    return li;
  }).reverse());

  $('chips').replaceChildren(...state.people.map((name) => {
    const li = el('li', undefined, winners.has(name) ? 'won' : excluded.has(name) ? 'out' : '');
    li.append(el('span', name));
    if (excluded.has(name)) {
      li.append(button('되돌리기', () => restore(name), 'back'));
    }
    const x = button('×', () => {
      if (rolling) return;
      state.people = state.people.filter((n) => n !== name);
      state.excluded = state.excluded.filter((n) => n !== name);
      save();
      render();
    });
    x.setAttribute('aria-label', `${name} 명단에서 빼기`);
    li.append(x);
    return li;
  }));

  $('copyBtn').disabled = !state.winners.length;
  renderButtons();
}

function restore(name) {
  if (rolling) return;
  state.excluded = state.excluded.filter((n) => n !== name);
  save();
  render();
}

function cancelWin(name) {
  if (rolling || !confirm(`${name}님의 당첨을 취소할까요?\n취소하면 다시 뽑힐 수 있어요.`)) return;
  state.winners = state.winners.filter((w) => w.name !== name);
  save();
  render();
}

function draw(count) {
  if (rolling) return;
  const bag = pool(state);
  if (!bag.length) return;
  unlock();
  if (state.voice && window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance(' '));

  // 당첨자는 누른 순간 정해지고 바로 저장 (중간에 새로고침해도 기록이 남음)
  const chosen = pick(bag, count);
  const prize = $('prize').value.trim();
  const round = ++state.round;
  state.winners.push(...chosen.map((name) => ({ name, prize, round })));
  save();

  rolling = true;
  renderButtons();
  document.activeElement?.blur();
  const stage = $('stage');
  stage.classList.remove('idle');
  stage.classList.add('rolling');
  stage.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  $('stageLabel').textContent = '두구두구두구… (화면을 누르면 바로 공개)';

  const started = performance.now();
  const length = 3200;
  let step = 0;
  let last = '';
  let timer;
  const finish = () => {
    clearTimeout(timer);
    skip = null;
    stage.classList.remove('rolling');
    $('stageLabel').textContent = prize || '당첨!';
    $('stageName').textContent = chosen.length === 1 ? chosen[0] : `${chosen.length}명 당첨`;
    reveal(chosen, prize, round);
  };
  const roll = () => {
    const passed = performance.now() - started;
    if (passed >= length) return finish();
    let name = bag[randomInt(bag.length)];
    if (bag.length > 1) while (name === last) name = bag[randomInt(bag.length)];
    last = name;
    $('stageName').textContent = name;
    tick(step++);
    timer = setTimeout(roll, 60 + 340 * (passed / length) ** 3); // 점점 느려짐
  };
  skip = finish;
  roll();
}

function winnerCard(name, round) {
  const li = el('li');
  li.append(el('b', name), button('자리에 없어요', () => absent(name, round)));
  return li;
}

function reveal(chosen, prize, round) {
  shown = { round, prize, missing: 0 };
  $('resultPrize').textContent = prize;
  $('redrawBtn').hidden = true;
  const list = $('winners');
  list.replaceChildren();
  list.classList.toggle('solo', chosen.length === 1);
  $('overlay').hidden = false;

  const gap = chosen.length === 1 ? 0 : Math.min(450, 4000 / chosen.length);
  const done = () => {
    fanfare();
    burst();
    speak(chosen, prize);
    rolling = false;
    render();
  };
  timers = chosen.map((name, i) => setTimeout(() => {
    list.append(winnerCard(name, round));
    if (chosen.length > 1) pop();
    if (i === chosen.length - 1) done();
  }, gap * i));
}

// 자리에 없는 사람: 당첨에서 빼고 이번 추첨에서도 제외
function absent(name, round) {
  if (rolling || !confirm(`${name}님을 당첨에서 빼고, 남은 추첨에서도 제외할까요?`)) return;
  state.winners = state.winners.filter((w) => !(w.name === name && w.round === round));
  if (!state.excluded.includes(name)) state.excluded.push(name);
  save();
  for (const li of $('winners').children) {
    if (li.querySelector('b').textContent === name) li.remove();
  }
  shown.missing++;
  const again = Math.min(shown.missing, pool(state).length);
  $('redrawBtn').hidden = again === 0;
  $('redrawBtn').textContent = `${again}명 다시 뽑기`;
  render();
}

function speak(names, prize) {
  if (!state.voice || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(`${prize ? `${prize}. ` : ''}축하합니다. ${names.join('님, ')}님`);
  u.lang = 'ko-KR';
  setTimeout(() => speechSynthesis.speak(u), 900);
}

function close() {
  if (rolling) return;
  $('overlay').hidden = true;
  window.speechSynthesis?.cancel();
  render();
}

function applySettings() {
  sound.on = state.sound;
  document.documentElement.dataset.theme = state.theme;
  $('soundBtn').setAttribute('aria-pressed', state.sound);
  $('soundBtn').querySelector('use').setAttribute('href', state.sound ? '#i-volume-2' : '#i-volume-x');
  $('voiceBtn').setAttribute('aria-pressed', state.voice);
  $('themeBtn').querySelector('use').setAttribute('href', state.theme === 'dark' ? '#i-sun' : '#i-moon');
  document.querySelector('meta[name="theme-color"]').content =
    getComputedStyle(document.documentElement).getPropertyValue('--color-bar').trim();
}

function toggle(key, value) {
  state[key] = value;
  save();
  applySettings();
}

$('soundBtn').addEventListener('click', () => {
  toggle('sound', !state.sound);
  if (state.sound) { unlock(); pop(); }
});
$('voiceBtn').addEventListener('click', () => toggle('voice', !state.voice));
$('themeBtn').addEventListener('click', () => toggle('theme', state.theme === 'dark' ? 'light' : 'dark'));

$('drawOne').addEventListener('click', () => draw(1));
$('drawMany').addEventListener('click', () => {
  $('many').value = manyValue();
  draw(manyValue());
});
$('minus').addEventListener('click', () => { $('many').value = Math.max(manyValue() - 1, 1); renderButtons(); });
$('plus').addEventListener('click', () => { $('many').value = manyValue() + 1; $('many').value = manyValue(); renderButtons(); });
$('many').addEventListener('input', renderButtons);
$('many').addEventListener('change', () => { $('many').value = manyValue(); });
$('stage').addEventListener('click', () => skip?.());

$('addBtn').addEventListener('click', () => {
  const found = parseNames($('input').value);
  if (!found.length) {
    $('notice').textContent = '넣을 이름이 없어요. 위 칸에 명단을 붙여넣어 주세요.';
    return;
  }
  const { people, duplicates, addedCount } = mergeNames(state.people, found);
  state.people = people;
  $('input').value = '';
  $('notice').textContent = `${addedCount}명을 넣었어요.` + (duplicates.length
    ? ` 겹친 이름 ${duplicates.length}개는 한 번만: ${[...new Set(duplicates)].join(', ')} (동명이인이면 '${duplicates[0]}B'처럼 넣어 주세요)`
    : '');
  save();
  render();
});

// 스크린샷 → 글자 읽기 → 위 칸에 채우고, 확인한 뒤 '명단에 넣기'
let reading = false;
async function readShots(files) {
  if (reading || !files.length) return;
  reading = true;
  $('shot').disabled = true;
  const say = (msg) => { $('notice').textContent = msg; };
  try {
    const found = [];
    for (const [i, file] of files.entries()) {
      const prefix = files.length > 1 ? `사진 ${i + 1}/${files.length} · ` : '';
      found.push(...namesFromOcr(await readImage(file, (msg) => say(prefix + msg))));
    }
    if (!found.length) say('이름을 못 찾았어요. 이름 부분만 크게 잘라서 다시 올려 주세요.');
    else {
      const before = $('input').value.trim();
      $('input').value = (before ? `${before}\n` : '') + found.join(', ');
      say(`${found.length}명을 읽었어요. 틀린 글자와 인원수를 확인하고 '명단에 넣기'를 눌러 주세요.`);
    }
  } catch {
    say('글자를 읽지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.');
  } finally {
    reading = false;
    $('shot').disabled = false;
    $('shot').value = '';
  }
}
$('pasteBtn').addEventListener('click', async () => {
  const say = (msg) => { $('notice').textContent = msg; };
  try {
    const files = [];
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) => t.startsWith('image/'));
      if (type) files.push(new File([await item.getType(type)], 'paste', { type }));
    }
    if (files.length) readShots(files);
    else say('복사해 둔 그림이 없어요. 화면을 캡처(PC는 Win+Shift+S)한 뒤 다시 눌러 주세요.');
  } catch {
    say("붙여넣기가 막혔어요. '허용'을 누르거나, Ctrl+V 또는 '스크린샷에서 이름 읽기'를 써 주세요.");
  }
});
$('shot').addEventListener('change', (e) => readShots([...e.target.files]));
addEventListener('paste', (e) => {
  let files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
  if (!files.length) {
    files = [...(e.clipboardData?.items || [])].filter((i) => i.type.startsWith('image/')).map((i) => i.getAsFile()).filter(Boolean);
  }
  if (files.length) { e.preventDefault(); readShots(files); }
});

// 불러오기 전에 저장해 둔 이름을 보여 준다
function previewLoad(names, title) {
  const now = new Set(state.people);
  const saved = new Set(names);
  const added = names.filter((n) => !now.has(n));
  const removed = state.people.filter((n) => !saved.has(n));
  $('loadTitle').textContent = `${title} · ${names.length}명`;
  $('loadDiff').textContent = !state.people.length ? '지금 화면에는 명단이 없어요.'
    : !added.length && !removed.length ? `지금 화면(${state.people.length}명)과 같아요.`
      : [`지금 화면은 ${state.people.length}명`,
        added.length ? `새로 들어오는 이름 ${added.length}명(노란 테두리)` : '',
        removed.length ? `빠지는 이름: ${removed.join(', ')}` : ''].filter(Boolean).join(' · ');
  $('loadList').replaceChildren(...names.map((n) => el('li', n, state.people.length && !now.has(n) ? 'new' : '')));
  $('loadBox').hidden = false;
  return new Promise((resolve) => {
    const done = (ok) => {
      $('loadBox').hidden = true;
      $('loadOk').onclick = $('loadCancel').onclick = null;
      resolve(ok);
    };
    $('loadOk').onclick = () => done(true);
    $('loadCancel').onclick = () => done(false);
  });
}

// 명단 저장·불러오기. 암호는 맞았을 때만 이 기기에 기억해 둔다
const CODE_KEY = `${KEY}-code`;
const CLOUD_MESSAGES = {
  setup: '서버 준비가 아직이에요. (SQL을 먼저 실행해야 해요)',
  wrong: '암호가 달라요.',
  none: '아직 저장해 둔 명단이 없어요.',
  short: '암호는 6자 이상으로 해 주세요.',
  bad: '명단이 너무 커서 저장하지 못했어요.',
};
const entryLabel = (e) => (e.date ? `${e.date} ${e.title}` : e.title);

// 저장해 둔 목록에서 하나를 고르거나 지운다
function pickEntry(entries) {
  $('pickBox').hidden = false;
  return new Promise((resolve) => {
    const done = (choice) => {
      $('pickBox').hidden = true;
      resolve(choice);
    };
    $('pickList').replaceChildren(...entries.map((entry) => {
      const li = el('li');
      const open = button(entry.title, () => done({ entry }), 'open');
      open.append(el('small', `${entry.date || '날짜 없음'} · ${entry.names.length}명`));
      const del = button('지우기', () => done({ entry, remove: true }), 'del');
      del.setAttribute('aria-label', `${entryLabel(entry)} 지우기`);
      li.append(open, del);
      return li;
    }));
    $('pickClose').onclick = () => done(null);
  });
}

function remember(entry) {
  state.currentKey = entryKey(entry);
  state.synced = [...entry.names];
  $('listTitle').value = entry.date ? entry.title : '';
  if (entry.date) $('listDate').value = entry.date;
}

function apply(entry) {
  remember(entry);
  state.people = [...entry.names];
  state.excluded = state.excluded.filter((n) => entry.names.includes(n));
  save();
  render();
}

let syncing = false;
async function cloud(action, auto = false) {
  if (syncing || rolling) return;
  const say = (msg) => { $('cloudNotice').textContent = msg; };
  const code = $('code').value;
  if (code.length < 6) {
    if (!auto) $('code').focus();
    return say(CLOUD_MESSAGES.short);
  }
  if (action === 'save' && !state.people.length) return say('저장할 명단이 없어요. 먼저 명단에 넣어 주세요.');
  syncing = true;
  say(action === 'save' ? '저장하는 중…' : '불러오는 중…');
  const fail = (res) => say(CLOUD_MESSAGES[res.status] || '실패했어요. 다시 해 주세요.');
  try {
    const res = await rpc('ld_load', { p_code: code });
    if (res.status !== 'ok' && !(action === 'save' && res.status === 'none')) return fail(res);
    let entries = toEntries(res.names);
    const put = () => rpc('ld_save', { p_code: code, p_names: entries });
    const keepCode = () => {
      try { localStorage.setItem(CODE_KEY, code); } catch { /* 기억 못 해도 괜찮음 */ }
    };

    if (action === 'save') {
      const entry = {
        title: $('listTitle').value.trim() || '연말 추첨',
        date: $('listDate').value || today(),
        names: [...state.people],
      };
      entries = upsertEntry(entries, entry);
      const saved = await put();
      if (saved.status !== 'ok') return fail(saved);
      keepCode();
      remember(entry);
      save();
      return say(`'${entryLabel(entry)}' ${entry.names.length}명을 저장했어요.`);
    }

    keepCode();
    if (auto) {
      // 마지막에 쓰던 명단만 맞춘다. 고른 적이 없으면 목록이 하나이고 화면이 비었을 때만
      const entry = entries.find((e) => entryKey(e) === state.currentKey)
        || (!state.people.length && entries.length === 1 ? entries[0] : null);
      if (!entry) return say(entries.length ? `저장해 둔 명단이 ${entries.length}개 있어요. '불러오기'를 눌러 고르세요.` : '');
      const decision = syncDecision(state.people, state.synced || [], entry.names);
      if (rolling || (decision === 'ask' && !(await previewLoad(entry.names, entryLabel(entry))))) return say('');
      apply(entry);
      return say(decision === 'same' ? '' : `'${entryLabel(entry)}' ${entry.names.length}명을 불러왔어요.`);
    }

    while (entries.length) {
      say('');
      const choice = await pickEntry(entries);
      if (!choice) return;
      const { entry, remove } = choice;
      if (remove) {
        if (!confirm(`'${entryLabel(entry)}' 저장분을 지울까요?`)) continue;
        entries = entries.filter((e) => e !== entry);
        const saved = await put();
        if (saved.status !== 'ok') return fail(saved);
      } else if (await previewLoad(entry.names, entryLabel(entry))) {
        apply(entry);
        return say(`'${entryLabel(entry)}' ${entry.names.length}명을 불러왔어요.`);
      }
    }
    say(CLOUD_MESSAGES.none);
  } catch {
    say('서버에 연결하지 못했어요. 인터넷을 확인해 주세요.');
  } finally {
    syncing = false;
  }
}
const today = () => new Date().toLocaleDateString('sv-SE'); // 2026-12-20 모양
$('saveBtn').addEventListener('click', () => cloud('save'));
$('loadBtn').addEventListener('click', () => cloud('load'));

$('clearBtn').addEventListener('click', () => {
  if (!state.people.length && !state.winners.length) return;
  if (!confirm('명단과 당첨 기록을 모두 지울까요?')) return;
  Object.assign(state, { people: [], winners: [], excluded: [], round: 0 });
  $('notice').textContent = '';
  save();
  render();
});

$('resetBtn').addEventListener('click', () => {
  if (!state.winners.length && !state.excluded.length) return;
  if (!confirm('당첨 기록을 지우고 처음부터 뽑을까요?\n명단은 그대로 남아요.')) return;
  Object.assign(state, { winners: [], excluded: [], round: 0 });
  save();
  render();
});

$('copyBtn').addEventListener('click', async () => {
  const text = [`🎉 ${$('listTitle').value.trim() || '한울림 연말 추첨'} 결과`, ...state.winners.map(
    (w, i) => `${i + 1}. ${w.name}${w.prize ? ` - ${w.prize}` : ''}`,
  )].join('\n');
  try {
    await navigator.clipboard.writeText(text);
    $('copyBtn').textContent = '복사됐어요!';
    setTimeout(() => { $('copyBtn').textContent = '결과 복사'; }, 1500);
  } catch {
    prompt('길게 눌러 복사하세요', text);
  }
});

$('okBtn').addEventListener('click', close);
$('redrawBtn').addEventListener('click', () => {
  const again = shown.missing;
  $('prize').value = shown.prize;
  close();
  draw(again);
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('overlay').hidden) close(); });

// 두 번 눌러 확대 방지
addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
addEventListener('gesturestart', (e) => e.preventDefault());

applySettings();
render();

// 암호를 기억하는 기기는 열 때마다 저장해 둔 명단과 맞춘다
$('listDate').value = today();
try {
  $('code').value = localStorage.getItem(CODE_KEY) || '';
} catch { /* 저장 불가 */ }
if ($('code').value) cloud('load', true);
