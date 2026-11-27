"""Regenerates the README pictures, the animated loop and the cover frame from
the simulator captures in demo/raw (see scripts/capture.mjs).

    python3 scripts/docs-assets.py [suffix]     # suffix of the capture folders, e.g. 3
"""
import json
import os
import sys

from PIL import Image

SUFFIX = sys.argv[1] if len(sys.argv) > 1 else ''
BG = (5, 8, 6, 255)


def load(scene):
    return json.load(open(f'demo/raw/{scene}{SUFFIX}/meta.json'))


def raw(scene, meta, t):
    best = meta['frames'][0]
    for f in meta['frames']:
        if f['t'] <= t:
            best = f
    return Image.open(f'demo/raw/{scene}{SUFFIX}/frames/{best["file"]}').convert('RGBA')


def green(im, red=0.30, blue=0.42):
    """Capture frames carry brightness in alpha; give them the display's green."""
    a = im.split()[3]
    return Image.merge('RGBA', (a.point(lambda v: int(v * red)), a, a.point(lambda v: int(v * blue)), a))


def frame(scene, meta, t):
    bg = Image.new('RGBA', (576, 288), BG)
    bg.alpha_composite(green(raw(scene, meta, t)))
    return bg.convert('RGB')


def event(meta, kind, ending=''):
    return next(e['t'] for e in meta['events'] if e['type'] == kind and e['text'].endswith(ending))


def loudest(scene, meta, t0, t1):
    """The moment in a time range when the voice square is fullest."""
    best = (-1, t0)
    for f in meta['frames']:
        if t0 <= f['t'] <= t1:
            a = Image.open(f'demo/raw/{scene}{SUFFIX}/frames/{f["file"]}').convert('RGBA').split()[3].crop((0, 0, 46, 44))
            score = sum(1 for v in a.tobytes() if v > 250)
            if score > best[0]:
                best = (score, f['t'])
    return best[1]


fr, en, tg = load('fr-live'), load('en-live'), load('tg')
review = event(fr, 'pop', 'manquer')
shots = {
    'glasses-pop': ('fr-live', fr, loudest('fr-live', fr, review + 1300, review + 2400)),
    'glasses-forming': ('fr-live', fr, event(fr, 'pop', 'quai') + 420),
    'glasses-catch': ('fr-live', fr, event(fr, 'catch') + 2000),
    'glasses-recap': ('fr-live', fr, event(fr, 'recap') + 3000),
    'glasses-en': ('en-live', en, event(en, 'pop', 'pull off') + 1200),
    'glasses-telegram': ('tg', tg, event(tg, 'pop', 'guichet') + 1200),
    'glasses-reply': ('tg', tg, event(tg, 'reply') - 500),
}
os.makedirs('docs', exist_ok=True)
for name, (scene, meta, t) in shots.items():
    frame(scene, meta, t).resize((1152, 576), Image.NEAREST).save(f'docs/{name}.png')

# Animated loop: two reviews and a learning word from the French scene.
t0, t1 = event(fr, 'pop', 'quai') - 700, event(fr, 'pop', "d'ailleurs") + 2400
frames = [f for f in fr['frames'] if t0 <= f['t'] <= t1]
images, durations = [], []
for i, f in enumerate(frames):
    nxt = frames[i + 1]['t'] if i + 1 < len(frames) else t1
    images.append(frame('fr-live', fr, f['t']).quantize(colors=24))
    durations.append(max(40, nxt - f['t']))
images[0].save('docs/hud.gif', save_all=True, append_images=images[1:], duration=durations, loop=0, optimize=True)

# Cover: one real frame, three times the size, with crisp pixels.
os.makedirs('demo/cover', exist_ok=True)
green(raw('fr-live', fr, shots['glasses-pop'][2]), 0.42, 0.5).resize((576 * 3, 288 * 3), Image.NEAREST).save('demo/cover/hud-review.png')
print('docs images, docs/hud.gif and demo/cover/hud-review.png written')

# Cover (feature overview): crops of real display frames, enlarged with crisp pixels.
def crop(scene, meta, t, box, scale, name):
    green(raw(scene, meta, t).crop(box), 0.36, 0.48).resize(((box[2] - box[0]) * scale, (box[3] - box[1]) * scale), Image.NEAREST).save(f'demo/cover/{name}.png')


for i, word in enumerate(['guichet', 'quai', 'manquer', "d'ailleurs"]):
    crop('fr-live', fr, event(fr, 'pop', word) + 1500, (4, 186, 384, 288), 5, f'word-{i}')
crop('fr-live', fr, event(fr, 'catch') + 2000, (6, 172, 206, 258), 2, 'catch')
print('cover crops written')
