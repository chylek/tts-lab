# Transcribe WAVs with faster-whisper small (cs) to check TTS lab outputs. Run with ~/.local/share/tts-lab/venv/bin/python.
import sys, soundfile as sf, numpy as np
from faster_whisper import WhisperModel
m = WhisperModel('small', device='cpu', compute_type='int8')
for f in sys.argv[1:]:
    a, sr = sf.read(f, dtype='float32')
    if a.ndim > 1: a = a.mean(1)
    if sr != 16000: a = np.interp(np.arange(0, len(a), sr/16000), np.arange(len(a)), a).astype('float32')
    s, i = m.transcribe(a, language='cs')
    print(f, round(len(a)/16000, 2), ''.join(x.text for x in s))
