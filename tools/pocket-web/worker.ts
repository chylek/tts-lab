// Pocket TTS Czech in the browser: a module worker around PocketTTS from github.com/thewh1teagle/pocket-tts-onnx
// (CC-BY-4.0), fed with our Czech export (tools/export_pocket_cs.py). Built by build.sh into
// ./pocket-worker.js. Messages: {type:"init", base} -> progress/ready;
// {type:"speak", id, text, ref, refKey, seed} -> {id, audio} (24 kHz Float32Array) or {id, error}.
import * as ort from "onnxruntime-web/wasm";
import { PocketTTS } from "POCKET_SRC/tts.ts";

const ORT_VERSION = "ORT_VERSION_PLACEHOLDER";
ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
// threads need cross-origin isolation (COOP/COEP headers from server.py); without it ORT runs single-threaded
ort.env.wasm.numThreads = (self as any).crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;

const CACHE = "ttslab-pocket-cs-v1";
let tts: PocketTTS | null = null;
const voices = new Map<string, Float32Array>();
const post = (m: any, t: Transferable[] = []) => (self as any).postMessage(m, t);

// download once, keep in the Cache API; report bytes for a progress bar
async function fetchCached(url: string, done: { n: number }, total: number): Promise<ArrayBuffer> {
  const cache = await caches.open(CACHE).catch(() => null);
  const hit = await cache?.match(url);
  if (hit) { const b = await hit.arrayBuffer(); done.n += b.byteLength; post({ type: "progress", loaded: done.n, total }); return b; }
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`${url}: HTTP ${r.status}`);
  const parts: Uint8Array[] = []; const reader = r.body.getReader();
  for (;;) { const { done: end, value } = await reader.read(); if (end) break; parts.push(value); done.n += value.length; post({ type: "progress", loaded: done.n, total }); }
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
  await cache?.put(url, new Response(out.slice(0))).catch(() => {});   // quota errors: just download next time
  return out.buffer;
}

self.onmessage = async ({ data: m }: MessageEvent) => {
  try {
    if (m.type === "init") {
      const man = await (await fetch(m.base + "manifest.json")).json();
      const total = man.model.bytes + man.encoder.bytes, done = { n: 0 };
      const url = (f: { file: string; sha256: string }) => `${m.base}${f.file}?v=${f.sha256}`;   // re-export -> new cache key
      const assets = await (await fetch(url(man.assets))).json();
      const model = await fetchCached(url(man.model), done, total);
      const enc = await fetchCached(url(man.encoder), done, total);
      tts = await PocketTTS.create(model, assets);
      await tts.loadEncoder(enc);
      post({ type: "ready", threads: ort.env.wasm.numThreads });
    } else if (m.type === "speak") {
      if (!tts) throw new Error("model not loaded");
      if (m.ref && !voices.has(m.refKey)) voices.set(m.refKey, await tts.cloneVoice(m.ref, 20));
      const t0 = performance.now();   // m.voice: a built-in voice name instead of a clone
      // m.seed: same sentence + seed = same audio (Pocket samples; without a seed every call sounds different)
      const audio = await tts.speak({ text: m.text, voice: m.voice ?? voices.get(m.refKey)!, temperature: 0.3, seed: m.seed });
      post({ id: m.id, audio, ms: performance.now() - t0 }, [audio.buffer]);
    }
  } catch (e: any) { post({ id: m.id, type: m.type === "init" ? "error" : undefined, error: String(e?.message || e) }); }
};
