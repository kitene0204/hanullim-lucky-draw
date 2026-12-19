# 아이콘과 공유 그림 만들기 (Pillow)
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent.parent
NAVY, RED, RED2, GOLD, CREAM = '#0f1433', '#c42b33', '#e0414a', '#ffcf4a', '#fdf8ec'

def gift(d, x, y, s):
    """64칸 그림을 s배로 (favicon.svg와 같은 모양)"""
    box = lambda a, b, c, e: [x + a * s, y + b * s, x + c * s, y + e * s]
    d.rounded_rectangle(box(13, 29, 51, 53), 3 * s, RED)
    d.rounded_rectangle(box(10, 21, 54, 32), 3 * s, RED2)
    d.rectangle(box(28, 21, 36, 53), GOLD)
    d.ellipse(box(18, 9, 33, 22), outline=GOLD, width=int(4 * s))
    d.ellipse(box(31, 9, 46, 22), outline=GOLD, width=int(4 * s))

def icon(size, name, rounded):
    big = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    d.rounded_rectangle([0, 0, 1023, 1023], 224 if rounded else 0, NAVY)
    gift(d, 0, 0, 16)
    big.resize((size, size), Image.LANCZOS).save(root / name)

icon(32, 'favicon-32x32.png', True)
icon(180, 'apple-touch-icon.png', False)
icon(512, 'icon-512.png', False)

og = Image.new('RGB', (1200, 630), NAVY)
d = ImageDraw.Draw(og)
random.seed(7)
for _ in range(140):
    px, py = random.randrange(1200), random.randrange(630)
    if 180 < py < 500 and 60 < px < 1140:
        continue
    d.rectangle([px, py, px + 12, py + 18], random.choice([GOLD, RED2, '#5ad1a4', '#6fa8ff']))
d.rounded_rectangle([30, 30, 1170, 600], 36, outline=GOLD, width=8)
gift(d, 60, 165, 5)
bold = 'C:/Windows/Fonts/malgunbd.ttf'
d.text((420, 215), '한울림', font=ImageFont.truetype(bold, 76), fill=CREAM)
d.text((420, 310), '행운추첨', font=ImageFont.truetype(bold, 150), fill=GOLD)
d.text((426, 500), '중복 없이 두구두구! 연말 경품 추첨', font=ImageFont.truetype(bold, 38), fill=CREAM)
og.save(root / 'og-image.png', optimize=True)
print('ok')
