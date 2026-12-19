// 효과음은 파일 없이 Web Audio로 만든다 (인터넷 없이도 남)
let ctx = null;
let noise = null;
export const sound = { on: true };

// 폰은 버튼을 누른 순간에 소리를 켜 줘야 한다
export function unlock() {
  if (!sound.on) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  // 아이폰 무음 스위치가 켜져 있어도 소리가 나게 (지원하는 기기만)
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  if (!ctx) {
    ctx = new AC();
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== 'running') ctx.resume();
}

function tone(freq, start, length, type = 'triangle', volume = 0.2) {
  if (!sound.on || !ctx) return;
  const t = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + length);
}

function hit(start, length, freq, volume) {
  if (!sound.on || !ctx) return;
  const t = ctx.currentTime + start;
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + length);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t, Math.random() * 0.5, length);
}

export function tick(step) {
  tone(520 + (step % 4) * 90, 0, 0.06, 'square', 0.08);
  hit(0, 0.07, 180, 0.6); // 두구두구
}

export function pop() {
  tone(660, 0, 0.12, 'sine', 0.25);
  tone(990, 0.07, 0.18, 'sine', 0.2);
}

export function fanfare() {
  hit(0, 0.9, 6000, 0.35); // 심벌
  [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.36]].forEach(([f, s]) => tone(f, s, 0.25));
  [523, 659, 784, 1047].forEach((f) => tone(f, 0.55, 1.1, 'triangle', 0.14));
}
