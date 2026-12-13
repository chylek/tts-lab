#!/usr/bin/env python3
"""TTS lab: serve this directory (the app + pocket-cs/ model files) with cross-origin isolation headers.

Everything runs in the browser; COOP/COEP make the page crossOriginIsolated, which gives onnxruntime-web
SharedArrayBuffer and so 4 wasm threads for Pocket TTS. Stdlib only:
  python3 server.py [port] [bind]
(Until 2026-12-13 it also ran Pocket TTS itself behind POST /api/pocket; the browser port replaced that.)
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        # "credentialless" keeps CDN/HF fetches working without CORP headers
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "credentialless")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8740
    bind = sys.argv[2] if len(sys.argv) > 2 else "127.0.0.1"
    ThreadingHTTPServer((bind, port), partial(Handler, directory=str(Path(__file__).parent))).serve_forever()
