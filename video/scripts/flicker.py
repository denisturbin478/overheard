# Looks for single-frame glitches in a render: a frame that differs from both
# neighbours while the neighbours match each other (something vanished for one
# frame and came back).  python3 scripts/flicker.py ../demo/overheard-demo.mp4
import subprocess, sys
import numpy as np

path = sys.argv[1]
W, H = 480, 270
raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-vf', f'scale={W}:{H},format=gray', '-f', 'rawvideo', '-'], capture_output=True, check=True).stdout
frames = np.frombuffer(raw, dtype=np.uint8).reshape(-1, H, W).astype(np.int16)
hits = []
for i in range(1, len(frames) - 1):
    a, b, c = frames[i - 1], frames[i], frames[i + 1]
    ab = np.abs(a - b)
    # Look at the blocks that changed most: a vanished word is local.
    blocks = ab.reshape(H // 30, 30, W // 30, 30).mean(axis=(1, 3))
    y, x = np.unravel_index(blocks.argmax(), blocks.shape)
    sl = (slice(y * 30, y * 30 + 30), slice(x * 30, x * 30 + 30))
    d_ab = ab[sl].mean()
    d_bc = np.abs(b - c)[sl].mean()
    d_ac = np.abs(a - c)[sl].mean()
    if d_ab > 6 and d_bc > 6 and d_ac < 0.2 * min(d_ab, d_bc):
        hits.append((i, round(i / 30, 2), round(float(d_ab), 1)))
print(len(frames), 'frames,', len(hits), 'single-frame glitches')
for h in hits[:40]:
    print('  frame', h[0], 'at', h[1], 's, block diff', h[2])
