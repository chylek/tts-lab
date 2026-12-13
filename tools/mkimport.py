# Build a tts-lab import JSON from Pocket-generated stand-in "recordings" of the default prompts (test data).
# Usage: ~/.local/share/tts-lab/venv/bin/python mkimport.py <prompts-cs.json|index.html> <voice.wav or hf:// path> [N]  -> import.json
import base64, io, json, re, sys, numpy as np, soundfile as sf
from pocket_tts import TTSModel
src = open(sys.argv[1]).read()   # prompts-cs.json (first N via argv[3]) or index.html (its DEF_PROMPTS)
prompts = json.loads(src)["prompts"][:int(sys.argv[3]) if len(sys.argv) > 3 else None] if sys.argv[1].endswith(".json") else \
    [l.strip() for l in re.search(r"DEF_PROMPTS = `(.*?)`", src, re.S).group(1).splitlines() if l.strip()]
m = TTSModel.load_model(config="hf://vvolhejn/pocket-tts-czech/czech.yaml", temp=0.3)
st = m.get_state_for_audio_prompt(sys.argv[2])
takes = []
for i, p in enumerate(prompts):
    # the Czech model stops after the first sentence, so one sentence at a time
    a = np.concatenate([np.concatenate([m.generate_audio(st, x).numpy(), np.zeros(6000, np.float32)]) for x in re.split(r"(?<=[.!?])\s+", p)])
    b = io.BytesIO(); sf.write(b, a, m.sample_rate, format="WAV", subtype="PCM_16")
    takes.append({"id": f"t{i}", "pi": i, "text": p, "state": "asr", "audio": base64.b64encode(b.getvalue()).decode()})
    print(i, len(a) / m.sample_rate, flush=True)
json.dump({"v": 1, "takes": takes}, open("import.json", "w"))
