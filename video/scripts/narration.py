# Generates the narration with Kokoro (open neural TTS). Run with the Python
# that has kokoro-onnx and soundfile installed:
#   $KOKORO_DIR/venv/bin/python scripts/narration.py $KOKORO_DIR
import json, sys, os
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

kdir = sys.argv[1]
LINES = {
    "n1": "You saved this word three weeks ago.",
    "n2": "Today, someone finally said it.",
    "n3": "This is Overheard. Your vocabulary, caught in real speech.",
    "n4": "Now, a live conversation. Just listen.",
    "n5": "It works in English, too.",
    "n6": "When the conversation ends, you get a recap. What you understood, what you reviewed, and what you caught.",
    "n7a": "Speech recognition runs on your phone.",
    "n7b": "No audio ever leaves it.",
    "n7c": "And your words stay on your phone, too.",
    "n8": "Overheard. Learn from the world around you.",
    "t1": "Connect your own Telegram bot. No server needed.",
    "t2": "A friend writes. Your words light up.",
    "t3": "Answer with one tap.",
    "t4": "Voice notes, too. The transcript lands in your chat.",
}
k = Kokoro(kdir + "/kokoro-v1.0.onnx", kdir + "/voices-v1.0.bin")
os.makedirs("public/audio", exist_ok=True)
# Lines that already exist are kept as they are (delete a file to redo it).
path = "src/data/narration.json"
out = json.load(open(path)) if os.path.exists(path) else {}
for key, text in LINES.items():
    if os.path.exists(f"public/audio/{key}.wav") and out.get(key, {}).get("text") == text:
        continue
    samples, sr = k.create(text, voice="af_heart", speed=0.98, lang="en-us")
    samples = np.asarray(samples, dtype=np.float32)
    loud = np.where(np.abs(samples) > 0.008)[0]
    samples = samples[max(0, loud[0] - 480): loud[-1] + 3600]
    # Short fades so no line starts or ends with a click; peak at -3 dB.
    fade = 240
    samples[:fade] *= np.linspace(0, 1, fade)
    samples[-fade * 4:] *= np.linspace(1, 0, fade * 4)
    samples = samples / np.max(np.abs(samples)) * 0.707
    sf.write(f"public/audio/{key}.wav", samples, sr, subtype="PCM_16")
    out[key] = {"text": text, "duration": round(len(samples) / sr, 3)}
    print(key, out[key]["duration"], text)
json.dump(out, open(path, "w"), indent=1)
