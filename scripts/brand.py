# Submission images: the logo (the voice square of the display, mid-word) and a cover at upload size.
#   python3 scripts/brand.py      -> demo/logo.png (1024x1024), demo/cover-1920.jpg
import math
from PIL import Image, ImageDraw

SIZE, N = 1024, 7
PITCH = 112
DOT = 72
GREEN = (66, 255, 115)
BG = (2, 4, 3)
img = Image.new('RGB', (SIZE, SIZE), BG)
d = ImageDraw.Draw(img)
origin = (SIZE - (N - 1) * PITCH) / 2
for r in range(N):
    for c in range(N):
        dist = math.hypot(c - 3, r - 3)
        # Sound spreading from the centre, as on the display: bright core, a softer ring, the rest waiting.
        level = 1.0 if dist <= 1.5 else 0.62 if dist <= 2.3 else 0.16
        color = tuple(round(BG[i] + (GREEN[i] - BG[i]) * level) for i in range(3))
        x, y = origin + c * PITCH, origin + r * PITCH
        # The same dot as on the glasses: a square with its corners cut.
        cut = DOT / 4
        d.rectangle([x - DOT / 2 + cut, y - DOT / 2, x + DOT / 2 - cut, y + DOT / 2], fill=color)
        d.rectangle([x - DOT / 2, y - DOT / 2 + cut, x + DOT / 2, y + DOT / 2 - cut], fill=color)
img.save('demo/logo.png', optimize=True)

cover = Image.open('demo/cover.png').convert('RGB').resize((1920, 1080), Image.LANCZOS)
cover.save('demo/cover-1920.jpg', quality=90, optimize=True)
print('wrote demo/logo.png, demo/cover-1920.jpg')
