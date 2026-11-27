# usage: sheet.py out.png cols width file...
import sys
from PIL import Image
out, cols, width = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
ims = [Image.open(f).convert('RGB') for f in sys.argv[4:]]
h = int(ims[0].height * width / ims[0].width)
rows = (len(ims) + cols - 1) // cols
g = Image.new('RGB', (cols * (width + 6) + 6, rows * (h + 6) + 6), (48, 48, 48))
for i, im in enumerate(ims):
    g.paste(im.resize((width, h), Image.LANCZOS), (6 + (i % cols) * (width + 6), 6 + (i // cols) * (h + 6)))
g.save(out)
