#!/usr/bin/env python3
"""Export kNN-VC (github.com/bshall/knn-vc, MIT; clone at ~/src/knn-vc) for the browser:
  wavlm6.onnx      16 kHz wave [1, T] -> WavLM-Large layer-6 features [1, T/320, 1024] (only the first 6 layers kept)
  wavlm6_int8.onnx same, MatMul weights dynamically quantised to int8
  vocoder.onnx     features [1, N, 1024] -> 16 kHz wave [1, N*320] (prematched HiFi-GAN)
  knn.onnx         query [n, 1024], matching set [N, 1024] -> mean of the 4 cosine-nearest matching frames [n, 1024]
and checks each against PyTorch. Run with the tts-lab venv:  python3 export_knnvc.py OUT_DIR"""
import sys
from pathlib import Path
import numpy as np, torch, onnxruntime as ort
sys.path.insert(0, str(Path.home() / "src/knn-vc"))
from hubconf import knn_vc
from onnxruntime.quantization import QuantType, quantize_dynamic

out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
kv = knn_vc(pretrained=True, progress=False, prematched=True, device="cpu")
wavlm = kv.wavlm.eval()
wavlm.encoder.layers = wavlm.encoder.layers[:6]   # kNN-VC only reads layer 6

class Enc(torch.nn.Module):
    def __init__(s, m): super().__init__(); s.m = m
    def forward(s, wav): return s.m.extract_features(wav, output_layer=6, ret_layer_results=False)[0]   # [1, n, 1024]
class Voc(torch.nn.Module):
    def __init__(s, m): super().__init__(); s.m = m
    def forward(s, feats): return s.m(feats).squeeze(1)

torch.manual_seed(0); wav = torch.randn(1, 16000 * 3) * 0.1
with torch.no_grad():
    enc, voc = Enc(wavlm).eval(), Voc(kv.hifigan).eval()
    ref_f = enc(wav)
    torch.onnx.export(enc, (wav,), out / "wavlm6.onnx", input_names=["wav"], output_names=["feats"],
                      dynamic_axes={"wav": {1: "t"}, "feats": {1: "n"}}, opset_version=17, dynamo=False)
    ref_y = voc(ref_f)
    torch.onnx.export(voc, (ref_f,), out / "vocoder.onnx", input_names=["feats"], output_names=["wav"],
                      dynamic_axes={"feats": {1: "n"}, "wav": {1: "t"}}, opset_version=17, dynamo=False)
class Knn(torch.nn.Module):   # weightless: lets onnxruntime do the n x N similarity matmul multi-threaded
    def forward(s, q, m):
        qn, mn = q / q.norm(dim=1, keepdim=True), m / m.norm(dim=1, keepdim=True)
        return m[(qn @ mn.T).topk(4, dim=1).indices].mean(1)
with torch.no_grad():
    torch.onnx.export(Knn(), (ref_f[0], ref_f[0][:50]), out / "knn.onnx", input_names=["q", "m"], output_names=["out"],
                      dynamic_axes={"q": {0: "n"}, "m": {0: "N"}, "out": {0: "n"}}, opset_version=17, dynamo=False)
quantize_dynamic(str(out / "wavlm6.onnx"), str(out / "wavlm6_int8.onnx"), weight_type=QuantType.QInt8, op_types_to_quantize=["MatMul"])

# check against torch on a different length than the export example
wav2 = torch.randn(1, 16000 * 5 + 1234) * 0.1
with torch.no_grad(): f_t = enc(wav2).numpy(); y_t = voc(torch.tensor(f_t)).numpy(); f_t3 = f_t
for name in ("wavlm6.onnx", "wavlm6_int8.onnx"):
    f = ort.InferenceSession(str(out / name)).run(None, {"wav": wav2.numpy()})[0]
    a, b = f[0], f_t[0]; cos = (a * b).sum(-1) / (np.linalg.norm(a, axis=-1) * np.linalg.norm(b, axis=-1))
    print(f"{name}: {f.shape} vs torch {f_t.shape}, frame cosine mean {cos.mean():.4f} min {cos.min():.4f}, size {(out / name).stat().st_size / 1e6:.0f} MB")
y = ort.InferenceSession(str(out / "vocoder.onnx")).run(None, {"feats": f_t3})[0]
q, mm = np.random.randn(30, 1024).astype(np.float32), np.random.randn(500, 1024).astype(np.float32)
k = ort.InferenceSession(str(out / "knn.onnx")).run(None, {"q": q, "m": mm})[0]
qn, mn = q / np.linalg.norm(q, axis=1, keepdims=True), mm / np.linalg.norm(mm, axis=1, keepdims=True)
print(f"knn.onnx: max abs diff vs numpy {np.abs(k - mm[np.argsort(-(qn @ mn.T), axis=1)[:, :4]].mean(1)).max():.2e}")
print(f"vocoder.onnx: {y.shape}, max abs diff {np.abs(y - y_t).max():.2e}, size {(out / 'vocoder.onnx').stat().st_size / 1e6:.0f} MB")
