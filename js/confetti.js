// 색종이 폭죽
const canvas = document.getElementById('confetti');
const g = canvas.getContext('2d');
let bits = [];
let running = false;

export function burst() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const w = (canvas.width = innerWidth);
  const h = (canvas.height = innerHeight);
  const css = getComputedStyle(document.documentElement);
  const colors = [1, 2, 3, 4].map((i) => css.getPropertyValue(`--confetti-${i}`).trim());
  for (let i = 0; i < 180; i++) {
    const left = i % 2 === 0;
    bits.push({
      x: left ? 0 : w,
      y: h * 0.7,
      vx: (left ? 1 : -1) * (2 + Math.random() * (w / 90)),
      vy: -(6 + Math.random() * (h / 60)),
      size: 6 + Math.random() * 8,
      color: colors[i % colors.length],
      spin: Math.random() * 6,
    });
  }
  if (!running) {
    running = true;
    requestAnimationFrame(frame);
  }
}

function frame() {
  g.clearRect(0, 0, canvas.width, canvas.height);
  for (const b of bits) {
    b.x += b.vx;
    b.y += b.vy;
    b.vx *= 0.985;
    b.vy = Math.min(b.vy + 0.28, 4);
    b.spin += 0.15;
    g.fillStyle = b.color;
    g.fillRect(b.x, b.y, b.size, b.size * Math.abs(Math.cos(b.spin)) + 1);
  }
  bits = bits.filter((b) => b.y < canvas.height + 20);
  if (bits.length) requestAnimationFrame(frame);
  else {
    running = false;
    g.clearRect(0, 0, canvas.width, canvas.height);
  }
}
