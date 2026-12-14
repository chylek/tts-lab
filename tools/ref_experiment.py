#!/usr/bin/env python3
"""Which Pocket TTS voice reference sounds most like the speaker? Builds references from a TTS-lab export in
several ways, generates test sentences with Pocket TTS Czech and scores them with ECAPA speaker similarity
against held-out real takes (+ faster-whisper CER). Run with the tts-lab venv:
  python3 ref_experiment.py export.json prompts-cs.json"""
import base64, io, json, re, sys
import numpy as np, soundfile as sf, torch
from pocket_tts import TTSModel
from speechbrain.inference.speaker import EncoderClassifier
from faster_whisper import WhisperModel

exp, prompts = json.load(open(sys.argv[1])), json.load(open(sys.argv[2]))
takes = [t for t in exp["takes"] if t["state"] != "bad" and t.get("words")]
for t in takes:
    t["x"], sr = sf.read(io.BytesIO(base64.b64decode(t["audio"])), dtype="float32"); assert sr == 24000
held = takes[len(takes) // 2:]          # real speech the references never use
pool = takes[: len(takes) // 2]
SR = 24000
trim = lambda t, a=0.05, b=0.1: t["x"][max(0, int((t["words"][0]["s"] - a) * SR)): int((t["words"][-1]["e"] + b) * SR)]
def glue(ts, sec, gap):
    out, n = [], 0
    for t in ts:
        if n >= sec * SR: break
        x = trim(t); out += [x, np.zeros(int(gap * SR), np.float32)]; n += len(x) + int(gap * SR)
    return np.concatenate(out[:-1])
def loud(x, target=-23.0):   # simple RMS normalisation to ~-23 dBFS
    r = np.sqrt(np.mean(x ** 2)) + 1e-9; return np.clip(x * 10 ** (target / 20) / r, -1, 1).astype(np.float32)
by_cer = sorted(pool, key=lambda t: (t.get("cer") if t.get("cer") is not None else 0.5))
REFS = {
    "current (first takes, 15 s, 0.3 s gaps)": glue(pool, 15, 0.3),
    "best-CER takes, 20 s, 0.15 s gaps, loudness": loud(glue(by_cer, 20, 0.15)),
    "best-CER takes, 10 s, 0.15 s gaps, loudness": loud(glue(by_cer, 10, 0.15)),
    "longest single take": loud(trim(max(pool, key=lambda t: len(t["x"])))),
    "3 longest takes, 0.15 s gaps, loudness": loud(glue(sorted(pool, key=lambda t: -len(t["x"]))[:3], 30, 0.15)),
}
enc = EncoderClassifier.from_hparams(source="speechbrain/spkrec-ecapa-voxceleb", savedir=str(__import__("pathlib").Path.home() / ".cache/ecapa"), run_opts={"device": "cpu"})
def emb(x):
    x16 = torch.tensor(np.interp(np.arange(0, len(x), 1.5), np.arange(len(x)), x), dtype=torch.float32)[None]
    e = enc.encode_batch(x16)[0, 0]; return (e / e.norm()).numpy()
centroid = np.mean([emb(trim(t)) for t in held], 0); centroid /= np.linalg.norm(centroid)
real = [float(emb(trim(t)) @ centroid) for t in held[:8]]
print(f"ceiling: real held-out takes vs centroid  sim {np.mean(real):.3f}")
asr = WhisperModel("small", device="cpu", compute_type="int8")
def cer(text, x):
    n = lambda s: re.sub(r"[^\w]", "", s.lower())
    a = np.interp(np.arange(0, len(x), 1.5), np.arange(len(x)), x).astype("float32")
    h = "".join(s.text for s in asr.transcribe(a, language="cs")[0])
    A, B = n(text), n(h); p = list(range(len(B) + 1))
    for i in range(1, len(A) + 1):
        c = [i]
        for j in range(1, len(B) + 1): c.append(min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (A[i - 1] != B[j - 1])))
        p = c
    return p[-1] / len(A)
m = TTSModel.load_model(config="hf://vvolhejn/pocket-tts-czech/czech.yaml", temp=0.3)
tests = prompts["tests"][:8]
rows = [("other speaker (built-in cs_m_zenisek)", "hf://vvolhejn/pocket-tts-czech/voices/cs_m_zenisek.wav")] + list(REFS.items())
for name, ref in rows:
    if not isinstance(ref, str): sf.write("/tmp/ref.wav", ref, SR); ref_path = "/tmp/ref.wav"
    else: ref_path = ref
    st = m.get_state_for_audio_prompt(ref_path)
    sims, cers = [], []
    for t in tests:
        x = m.generate_audio(st, t).numpy().astype(np.float32)
        sims.append(float(emb(x) @ centroid)); cers.append(cer(t, x))
    dur = "" if isinstance(ref, str) else f" [{len(ref)/SR:.0f} s]"
    print(f"{name}{dur}: sim {np.mean(sims):.3f}  CER {np.mean(cers):.2f}")
