#!/usr/bin/env python3
"""Compare TTS-lab browser alignment (an app export JSON) with Montreal Forced Aligner TextGrids.
  python3 compare_mfa.py export.json aligned/   -> word boundary errors, phone boundary errors by class.
Takes are matched by index (t%03d.TextGrid, as written by the corpus prep in memory/in-browser-tts.md)."""
import json, re, sys, statistics as st
from collections import defaultdict
from pathlib import Path

def tiers(path):
    txt = Path(path).read_text()
    out = {}
    for name, body in re.findall(r'name = "(\w+)"(.*?)(?=name = "|\Z)', txt, re.S):
        out[name] = [(float(a), float(b), t) for a, b, t in re.findall(r'xmin = ([\d.]+)\s*xmax = ([\d.]+)\s*text = "(.*?)"', body)][1:]
    return out

# our one-char phones -> MFA czech_mfa IPA-ish phones (only for picking matching words / classes)
VOW = set("aeiouAEIOU")
def cls(p):   # coarse class for boundary-type statistics (KKY used phone groups)
    if p in VOW: return "V"
    if p in "mnN": return "N"
    if p in "lrRj": return "L"
    if p in "ptTkcC?": return "S-"   # voiceless stop/affricate
    if p in "bdDgG": return "S+"
    if p in "fsSxh" : return "F-"
    if p in "vzZ": return "F+"
    return "?"

def main(exp, adir):
    d = json.load(open(exp)); W, P = [], defaultdict(list); nboth = 0
    for i, t in enumerate(d['takes']):
        g = Path(adir) / f"t{i:03d}.TextGrid"
        if not g.exists() or not t.get('words'): continue
        tg = tiers(g); mw = [x for x in tg['words'] if x[2]]; mp = [x for x in tg['phones'] if x[2]]
        if len(mw) != len(t['words']): continue
        nboth += 1
        for w, m in zip(t['words'], mw):
            W.append((w['s'] - m[0], w['e'] - m[1]))
        # phone boundaries inside words where phone counts agree
        for k, (w, m) in enumerate(zip(t['words'], mw)):
            ours = [p for p in t['phones'] if p['k'] == k]
            theirs = [p for p in mp if p[0] >= m[0] - 1e-6 and p[1] <= m[1] + 1e-6]
            ours_n = [p for p in ours if p['p'] != '?']   # MFA has no glottal-stop phone in most entries
            if len(ours_n) != len(theirs) or len(ours_n) < 2: continue
            for a, b, ta, tb in zip(ours_n, ours_n[1:], theirs, theirs[1:]):
                P[cls(a['p']) + ">" + cls(b['p'])].append(b['s'] - tb[0])
    print(f"takes compared: {nboth}")
    for name, idx in (("word start", 0), ("word end", 1)):
        e = [x[idx] for x in W]
        print(f"{name}: n={len(e)} mean {st.mean(e)*1000:+.0f} ms, median {st.median(e)*1000:+.0f}, MAE {st.mean(map(abs, e))*1000:.0f} ms, within 20 ms {sum(abs(x) <= .02 for x in e)/len(e):.0%}, 50 ms {sum(abs(x) <= .05 for x in e)/len(e):.0%}")
    allp = [x for v in P.values() for x in v]
    print(f"phone boundaries: n={len(allp)} mean {st.mean(allp)*1000:+.0f} ms, MAE {st.mean(map(abs, allp))*1000:.0f} ms, within 20 ms {sum(abs(x) <= .02 for x in allp)/len(allp):.0%}")
    for k, v in sorted(P.items(), key=lambda kv: -len(kv[1]))[:16]:
        print(f"  {k:7s} n={len(v):4d} mean {st.mean(v)*1000:+5.0f} ms  MAE {st.mean(map(abs, v))*1000:4.0f}  after shift {st.mean(abs(x - st.mean(v)) for x in v)*1000:4.0f}")

if __name__ == "__main__":
    main(*sys.argv[1:3])
