#!/usr/bin/env python3
"""Does kNN-VC (github.com/bshall/knn-vc, cloned to ~/src/knn-vc) make Pocket TTS sound more like the speaker?
Matching set = first half of the takes, held-out second half = the 'real voice' for ECAPA similarity.
  ~/.local/share/tts-lab/venv/bin/python knnvc_experiment.py export.json prompts-cs.json [topk]"""
import base64, io, json, re, sys
from pathlib import Path
import numpy as np, soundfile as sf, torch, torchaudio
sys.path.insert(0, str(Path.home() / "src/knn-vc"))
from hubconf import knn_vc
from pocket_tts import TTSModel
from speechbrain.inference.speaker import EncoderClassifier
from faster_whisper import WhisperModel

exp, prompts = json.load(open(sys.argv[1])), json.load(open(sys.argv[2])); TOPK = int(sys.argv[3]) if len(sys.argv) > 3 else 4
takes = [t for t in exp["takes"] if t["state"] != "bad" and t.get("words")]
for t in takes: t["x"] = sf.read(io.BytesIO(base64.b64decode(t["audio"])), dtype="float32")[0]
pool, held = takes[: len(takes) // 2], takes[len(takes) // 2:]
SR = 24000
trim = lambda t: t["x"][max(0, int((t["words"][0]["s"] - 0.05) * SR)): int((t["words"][-1]["e"] + 0.1) * SR)]
to16 = lambda x: torchaudio.functional.resample(torch.tensor(x)[None], SR, 16000)[0]
enc = EncoderClassifier.from_hparams(source="speechbrain/spkrec-ecapa-voxceleb", savedir=str(Path.home() / ".cache/ecapa"), run_opts={"device": "cpu"})
def emb(x16):
    e = enc.encode_batch(torch.as_tensor(x16, dtype=torch.float32)[None])[0, 0]; return (e / e.norm()).numpy()
centroid = np.mean([emb(to16(trim(t))) for t in held], 0); centroid /= np.linalg.norm(centroid)
asr = WhisperModel("small", device="cpu", compute_type="int8")
def cer(text, x16):
    n = lambda s: re.sub(r"[^\w]", "", s.lower()); h = "".join(s.text for s in asr.transcribe(np.asarray(x16, dtype=np.float32), language="cs")[0])
    A, B = n(text), n(h); p = list(range(len(B) + 1))
    for i in range(1, len(A) + 1):
        c = [i]
        for j in range(1, len(B) + 1): c.append(min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (A[i - 1] != B[j - 1])))
        p = c
    return p[-1] / len(A)

# Pocket with the app's default reference (cleanest takes ~12 s, 0.15 s gaps, loudness)
ref_t = sorted(pool, key=lambda t: (t.get("cer") if t.get("cer") is not None else 0.5, -len(t["x"])))
parts, sec = [], 0
for t in ref_t:
    if sec >= 12: break
    x = trim(t); x = np.clip(x * 0.07 / (np.sqrt(np.mean(x ** 2)) + 1e-6), -1, 1); parts += [x, np.zeros(int(0.15 * SR), np.float32)]; sec += len(x) / SR + 0.15
sf.write("/tmp/ref.wav", np.concatenate(parts[:-1]), SR)
m = TTSModel.load_model(config="hf://vvolhejn/pocket-tts-czech/czech.yaml", temp=0.3); st = m.get_state_for_audio_prompt("/tmp/ref.wav")
kv = knn_vc(pretrained=True, progress=False, prematched=True, device="cpu")
mset = kv.get_matching_set([to16(trim(t)) for t in pool], vad_trigger_level=float(sys.argv[4]) if len(sys.argv) > 4 else 7)   # tensors: its path check wants str, not PosixPath
print(f"matching set: {len(pool)} takes, {mset.shape[0]} frames = {mset.shape[0] * 0.02 / 60:.1f} min")
res = {"pocket": ([], []), "pocket+knnvc": ([], [])}
out = Path("/tmp/knn_out"); out.mkdir(exist_ok=True)
for i, text in enumerate(prompts["tests"][:8]):
    x = m.generate_audio(st, text).numpy().astype(np.float32); x16 = to16(x)
    sf.write(out / f"q{i}.wav", x16.numpy(), 16000)
    q = kv.get_features(x16)
    y = kv.match(q, mset, topk=TOPK).numpy()
    sf.write(out / f"c{i}.wav", y, 16000)
    for k, a in (("pocket", x16.numpy()), ("pocket+knnvc", y)):
        res[k][0].append(float(emb(a) @ centroid)); res[k][1].append(cer(text, a))
real = [float(emb(to16(trim(t))) @ centroid) for t in held[:8]]
print(f"real held-out takes: sim {np.mean(real):.3f}")
for k, (s, c) in res.items(): print(f"{k}: sim {np.mean(s):.3f}  CER {np.mean(c):.2f}")
