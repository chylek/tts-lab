// kNN-VC in the browser (github.com/bshall/knn-vc, MIT): WavLM-Large layer-6 features (int8), kNN = mean of the
// 4 cosine-nearest frames of the speaker's own recordings, prematched HiFi-GAN vocoder. ONNX files from
// scripts/tts-lab/export_knnvc.py. Messages: {type:"init", base} -> progress/ready; {type:"feats", id, wav}
// (16 kHz) -> {id, feats, n}; {type:"setMatch", id, feats, n}; {type:"convert", id, wav} -> {id, wav} (16 kHz).
import * as ort from "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.29.0/dist/ort.wasm.min.mjs";
ort.env.wasm.wasmPaths = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.29.0/dist/";
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;

const CACHE = "ttslab-knnvc-v1", FILES = ["wavlm6_int8.onnx", "knn.onnx", "vocoder.onnx"];
let enc, knn, voc, M = null, MN = 0;
const post = (m, t = []) => self.postMessage(m, t);

async function fetchCached(url, done, total) {
  const cache = await caches.open(CACHE).catch(() => null), hit = await cache?.match(url);
  if (hit) { const b = await hit.arrayBuffer(); done.n += b.byteLength; post({ type: "progress", loaded: done.n, total }); return b; }
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`${url}: HTTP ${r.status}`);
  const parts = [], reader = r.body.getReader();
  for (;;) { const { done: end, value } = await reader.read(); if (end) break; parts.push(value); done.n += value.length; post({ type: "progress", loaded: done.n, total }); }
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
  await cache?.put(url, new Response(out.slice(0))).catch(() => {});
  return out.buffer;
}
const session = b => ort.InferenceSession.create(b, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
const features = async wav => (await enc.run({ wav: new ort.Tensor("float32", wav, [1, wav.length]) })).feats;

self.onmessage = async ({ data: m }) => {
  try {
    if (m.type === "init") {
      const sizes = await Promise.all(FILES.map(f => fetch(m.base + f, { method: "HEAD" }).then(r => +r.headers.get("content-length") || 0).catch(() => 0)));
      const total = sizes.reduce((a, b) => a + b, 0) || 193e6, done = { n: 0 };
      const bufs = []; for (const f of FILES) bufs.push(await fetchCached(m.base + f, done, total));
      [enc, knn, voc] = await Promise.all(bufs.map(session));
      post({ type: "ready", threads: ort.env.wasm.numThreads });
    } else if (m.type === "feats") {
      const f = await features(m.wav), data = new Float32Array(f.data);
      post({ id: m.id, feats: data, n: f.dims[1] }, [data.buffer]);
    } else if (m.type === "setMatch") {
      M = m.feats; MN = m.n; post({ id: m.id });
    } else if (m.type === "convert") {
      if (!M) throw new Error("no matching set");
      const q = await features(m.wav), n = q.dims[1];
      const { out } = await knn.run({ q: new ort.Tensor("float32", q.data, [n, 1024]), m: new ort.Tensor("float32", M, [MN, 1024]) });
      const y = new Float32Array((await voc.run({ feats: new ort.Tensor("float32", out.data, [1, n, 1024]) })).wav.data);
      post({ id: m.id, wav: y }, [y.buffer]);
    }
  } catch (e) { post({ id: m.id, type: m.type === "init" ? "error" : undefined, error: String(e?.message || e) }); }
};
