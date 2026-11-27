# Prepares the video assets from the simulator captures and the clip audio:
#   public/hud/<scene>/*.png   display frames, tinted to the G2 green (alpha = brightness)
#   src/data/hud-<scene>.json  frame times and app events (ms from clip start)
#   src/data/bands-<clip>.json 30 fps frequency bands of the clip audio, for the voice wave
#   public/audio/*             clip audio, ambient pad and UI ticks
# Run from overheard/video:  python3 scripts/prepare.py
import json, os, shutil, subprocess, wave
import numpy as np
from PIL import Image

RAW = '../demo/raw'
AUDIO = '../demo/audio'
GREEN = (60, 250, 68)
FPS = 30
BANDS = 16

os.makedirs('src/data', exist_ok=True)
os.makedirs('public/audio', exist_ok=True)

sources = {}
for scene in ['fr', 'en', 'tg']:
    # Prefer the latest captures made through the simulator's microphone path ("LIVE" on the display).
    src = next((f'{RAW}/{scene}{suffix}' for suffix in ['-live4', '4', '-live3', '3', '-live2', '-live', ''] if os.path.exists(f'{RAW}/{scene}{suffix}/meta.json')), f'{RAW}/{scene}')
    sources[scene] = src
    if not os.path.exists(f'{src}/meta.json'):
        # No fresh capture (see ../scripts/capture.mjs): keep the frames already in public/hud.
        print(scene, 'no capture found, keeping public/hud as it is')
        continue
    meta = json.load(open(f'{src}/meta.json'))
    out = f'public/hud/{scene}'
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    for f in meta['frames']:
        im = Image.open(f'{src}/frames/{f["file"]}').convert('RGBA')
        alpha = im.getchannel('A')
        tinted = Image.new('RGBA', im.size, GREEN + (0,))
        tinted.putalpha(alpha)
        tinted.save(f'{out}/{f["file"]}', optimize=True)
    json.dump({'frames': meta['frames'], 'events': [e for e in meta['events'] if e['type'] != 'final']}, open(f'src/data/hud-{scene}.json', 'w'))
    print(scene, 'from', src, len(meta['frames']), 'frames')

# Phone companion screenshots (optional): two views of the same page, the second scrolled.
phone = os.path.exists(f'{RAW}/phone.png')
if not phone and os.path.exists('public/phone/phone.png'):
    phone = None  # keep what is there
if phone:
    os.makedirs('public/phone', exist_ok=True)
    for name in ['phone.png', 'phone-2.png']:
        if os.path.exists(f'{RAW}/{name}'):
            Image.open(f'{RAW}/{name}').convert('RGB').resize((800, 1731), Image.LANCZOS).save(f'public/phone/{name}')
# Where the second screenshot sits on the page and where the caught word is in it (written by scripts/phone-shot.mjs).
info = None
if os.path.exists(f'{RAW}/phone.json'):
    info = json.load(open(f'{RAW}/phone.json'))
elif os.path.exists('src/data/assets.json'):
    info = json.load(open('src/data/assets.json')).get('phoneInfo')
json.dump({'phone': os.path.exists('public/phone/phone.png'), 'phone2': os.path.exists('public/phone/phone-2.png'), 'phoneInfo': info}, open('src/data/assets.json', 'w'))

# The video shows the display at 2.5x to 3.2x. Nearest-neighbour scaling by a
# fractional factor gives uneven pixels, so the frames are first enlarged 3x
# with hard pixels; the browser then only resamples that slightly.
for scene in ['fr', 'en', 'tg']:
    if not os.path.isdir(f'public/hud/{scene}'):
        continue
    out = f'public/hud3/{scene}'
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    for name in sorted(os.listdir(f'public/hud/{scene}')):
        im = Image.open(f'public/hud/{scene}/{name}')
        im.resize((im.width * 3, im.height * 3), Image.NEAREST).save(f'{out}/{name}')
print('3x frames ready')

def read_wav(path):
    with wave.open(path) as w:
        sr = w.getframerate()
        data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    return data, sr

# The Telegram conversation as the Bot API saw it (times in ms, like the capture).
if 'tg' in sources and os.path.exists(f'{sources["tg"]}/chat.json'):
    shutil.copy(f'{sources["tg"]}/chat.json', 'src/data/tg-chat.json')

for clip in ['fr-weekend', 'en-standup', 'tg-voice']:
    if not os.path.exists(f'{AUDIO}/{clip}.wav'):
        continue
    data, sr = read_wav(f'{AUDIO}/{clip}.wav')
    shutil.copy(f'{AUDIO}/{clip}.wav', f'public/audio/{clip}.wav')
    if os.path.exists(f'{AUDIO}/{clip}.json'):
        shutil.copy(f'{AUDIO}/{clip}.json', f'src/data/lines-{clip}.json')
    n = 1024
    edges = np.geomspace(90, 6000, BANDS + 1)
    freqs = np.fft.rfftfreq(n, 1 / sr)
    frames = int(len(data) / sr * FPS) + 1
    raw = np.zeros((frames, BANDS), dtype=np.float32)
    win = np.hanning(n)
    for i in range(frames):
        c = int(i / FPS * sr)
        seg = data[max(0, c - n // 2): c + n // 2]
        if len(seg) < n: seg = np.pad(seg, (0, n - len(seg)))
        mag = np.abs(np.fft.rfft(seg * win))
        for b in range(BANDS):
            sel = (freqs >= edges[b]) & (freqs < edges[b + 1])
            raw[i, b] = np.sqrt(mag[sel].mean()) if sel.any() else 0
    # Per-band normalisation so every band uses the full height, gated on overall energy.
    peak = np.percentile(raw, 98, axis=0) + 1e-6
    norm = np.clip(raw / peak, 0, 1) ** 1.3
    energy = raw.mean(axis=1)
    gate = np.clip(energy / (np.percentile(energy, 95) * 0.18), 0, 1)
    norm *= gate[:, None]
    # Smooth: fast attack, slower release.
    for i in range(1, frames):
        up = norm[i] > norm[i - 1]
        norm[i] = np.where(up, norm[i - 1] + (norm[i] - norm[i - 1]) * 0.75, norm[i - 1] + (norm[i] - norm[i - 1]) * 0.38)
    json.dump({'fps': FPS, 'bands': np.round(norm * 99).astype(int).tolist()}, open(f'src/data/bands-{clip}.json', 'w'))
    print(clip, frames, 'band frames')

def sox(*args):
    subprocess.run(['sox', *map(str, args)], check=True)

# Ambient pad: a slow, warm chord (D minor 9), soft sines with a slight detune.
notes = [73.42, 110.0, 146.83, 174.61, 220.0, 261.63, 329.63]
length = 110
parts = []
for i, f in enumerate(notes):
    p = f'/tmp/pad-{i}.wav'
    vol = [0.5, 0.42, 0.34, 0.26, 0.2, 0.13, 0.09][i]
    sox('-n', '-r', 48000, '-c', 2, p, 'synth', length, 'sine', f, 'sine', f * 1.003, 'tremolo', 0.07 + i * 0.023, 28, 'vol', vol)
    parts.append(p)
sox('-m', *parts, '/tmp/pad-mix.wav')
sox('/tmp/pad-mix.wav', 'public/audio/pad.wav', 'lowpass', 900, 'reverb', 70, 50, 100, 'fade', 't', 3, length, 4, 'norm', -14)

# UI ticks: short soft sine blips.
sox('-n', '-r', 48000, '-c', 2, 'public/audio/tick.wav', 'synth', 0.09, 'sine', 1320, 'fade', 'q', 0.004, 0.09, 0.08, 'norm', -12)
sox('-n', '-r', 48000, '-c', 2, 'public/audio/tick-low.wav', 'synth', 0.11, 'sine', 660, 'fade', 'q', 0.004, 0.11, 0.1, 'norm', -12)
sox('-n', '-r', 48000, '-c', 2, '/tmp/chime-a.wav', 'synth', 0.5, 'sine', 880, 'fade', 'q', 0.005, 0.5, 0.45)
sox('-n', '-r', 48000, '-c', 2, '/tmp/chime-b.wav', 'synth', 0.5, 'sine', 1318.5, 'fade', 'q', 0.005, 0.5, 0.45, 'pad', 0.09)
sox('-m', '/tmp/chime-a.wav', '/tmp/chime-b.wav', 'public/audio/chime.wav', 'norm', -12)
print('audio ready')
