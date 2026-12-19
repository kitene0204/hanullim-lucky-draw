// 스크린샷 글자 읽기: 사진은 이 기기 안에서만 처리한다 (서버로 보내지 않음)
const LIB = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.esm.min.js';
let worker = null;
let report = () => {};

async function getWorker() {
  if (worker) return worker;
  const { default: Tesseract } = await import(LIB);
  worker = await Tesseract.createWorker('kor', 1, {
    logger: (m) => report(m.status === 'recognizing text' ? `글자 읽는 중 ${Math.round(m.progress * 100)}%` : '글자 읽기 준비 중… (처음에는 조금 걸려요)'),
  });
  await worker.setParameters({ preserve_interword_spaces: '1' });
  return worker;
}

// 작은 글씨가 잘 읽히게 키우고 흑백으로
async function prepare(file) {
  const img = await createImageBitmap(file);
  const scale = Math.min(3, Math.max(1, 2400 / img.width), 6000 / img.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  const data = g.getImageData(0, 0, canvas.width, canvas.height);
  const d = data.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = d[i + 1] = d[i + 2] = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    sum += d[i];
  }
  if (sum / (d.length / 4) < 110) { // 어두운 화면 캡처는 뒤집기
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 255 - d[i];
  }
  g.putImageData(data, 0, 0);
  return canvas;
}

export async function readImage(file, onProgress) {
  report = onProgress;
  report('글자 읽기 준비 중… (처음에는 조금 걸려요)');
  const w = await getWorker();
  const { data } = await w.recognize(await prepare(file));
  return data.text;
}
