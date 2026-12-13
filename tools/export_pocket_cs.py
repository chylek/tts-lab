#!/usr/bin/env python3
"""Export Pocket TTS *Czech* (hf://vvolhejn/pocket-tts-czech) to one ONNX file + web assets, using the exporter
from github.com/thewh1teagle/pocket-tts-onnx (cloned to ~/src/pocket-tts-onnx), which only knows the
built-in --language configs. Run with the tts-lab venv (pocket-tts, torch cpu, onnx, onnxruntime):

  ~/.local/share/tts-lab/venv/bin/python tools/export_pocket_cs.py OUT_DIR [--no-quantize]

Writes OUT_DIR/pocket-tts-cs.onnx and the web asset set OUT_DIR/web/ (pocket-tts-onnx-web output).
"""
import argparse, logging, sys, types
from pathlib import Path

SRC = Path.home() / "src/pocket-tts-onnx/src"
CONFIG = "hf://vvolhejn/pocket-tts-czech/czech.yaml"
VOICE = "hf://vvolhejn/pocket-tts-czech/voices/cs_m_zenisek.wav"

# the package __init__ pulls in the phonemizers (espeak, Hebrew) the export doesn't need: register a bare package
pkg = types.ModuleType("pocket_tts_onnx"); pkg.__path__ = [str(SRC / "pocket_tts_onnx")]; sys.modules["pocket_tts_onnx"] = pkg

import pocket_tts  # noqa: E402
_load = pocket_tts.TTSModel.load_model.__func__
pocket_tts.TTSModel.load_model = classmethod(
    lambda cls, language=None, **kw: _load(cls, config=CONFIG, **kw) if language == "czech" else _load(cls, language=language, **kw))

from pocket_tts_onnx.export import export, web  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("out", type=Path)
ap.add_argument("--no-quantize", action="store_true")
a = ap.parse_args()
logging.basicConfig(level=logging.INFO, format="%(message)s")
onnx_path = export.export_model(a.out / "pocket-tts-cs.onnx", "czech", voices=[f"cs:{VOICE}"], quantize=not a.no_quantize)
sys.argv = ["pocket-tts-onnx-web", str(onnx_path), str(a.out / "web")]
web.main()
