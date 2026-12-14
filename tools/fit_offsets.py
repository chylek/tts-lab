#!/usr/bin/env python3
"""Fit per-boundary-type time offsets (browser CTC alignment minus MFA) and cross-validate them.
  python3 fit_offsets.py export.json aligned/ [--json]
Boundary type = class(left phone) > class(right phone); "_" = silence (pause in MFA). Prints the table the app
uses (OFFSETS in index.html) with --json."""
import json, sys, statistics as st
from collections import defaultdict
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from compare_mfa import tiers, cls

def boundaries(t, tg):
    """[(type, ours, mfa)] for every phone boundary incl. word edges; None if the take doesn't line up."""
    mw = [x for x in tg['words'] if x[2]]
    if len(mw) != len(t['words']): return None
    sil = [x for x in tg['words'] if not x[2] and x[1] - x[0] > 0.03]
    after_pause = lambda tm: any(abs(s[1] - tm) < 1e-3 for s in sil)
    before_pause = lambda tm: any(abs(s[0] - tm) < 1e-3 for s in sil)
    mp = [x for x in tg['phones'] if x[2]]
    out, prev = [], None
    for k, (w, m) in enumerate(zip(t['words'], mw)):
        ours = [p for p in t['phones'] if p['k'] == k and p['p'] != '?']
        theirs = [p for p in mp if p[0] >= m[0] - 1e-6 and p[1] <= m[1] + 1e-6]
        if len(ours) != len(theirs) or not ours: prev = None; continue
        left = "_" if after_pause(m[0]) or prev is None else cls(prev)
        out.append((left + ">" + cls(ours[0]['p']), ours[0]['s'], theirs[0][0]))
        for a, b, tb in zip(ours, ours[1:], theirs[1:]):
            out.append((cls(a['p']) + ">" + cls(b['p']), b['s'], tb[0]))
        if before_pause(m[1]) or k == len(mw) - 1:
            out.append((cls(ours[-1]['p']) + ">_", ours[-1]['e'], theirs[-1][1]))
        prev = ours[-1]['p']
    return out

def fit(rows, min_n=8):
    by = defaultdict(list)
    for typ, o, m in rows: by[typ].append(o - m)
    glob = st.median([o - m for _, o, m in rows])
    return {k: round(st.median(v), 3) for k, v in by.items() if len(v) >= min_n}, round(glob, 3)

def mae(rows, table=None, glob=0.0):
    e = [abs((o - (table.get(t, glob) if table is not None else 0)) - m) for t, o, m in rows]
    return st.mean(e) * 1000, sum(x <= .02 for x in e) / len(e), sum(x <= .05 for x in e) / len(e)

def main(exp, adir, as_json=False):
    d = json.load(open(exp)); per = []
    for i, t in enumerate(d['takes']):
        g = Path(adir) / f"t{i:03d}.TextGrid"
        if g.exists() and t.get('phones'):
            b = boundaries(t, tiers(g))
            if b: per.append(b)
    even = [r for i, b in enumerate(per) if i % 2 == 0 for r in b]; odd = [r for i, b in enumerate(per) if i % 2 for r in b]
    allr = even + odd
    tab, glob = fit(even)
    print(f"takes {len(per)}, boundaries {len(allr)}")
    print("held-out (odd takes)  raw: MAE %.0f ms, <=20 ms %.0f%%, <=50 ms %.0f%%" % (lambda a: (a[0], a[1]*100, a[2]*100))(mae(odd)))
    print("held-out, global shift   : MAE %.0f ms, <=20 ms %.0f%%, <=50 ms %.0f%%" % (lambda a: (a[0], a[1]*100, a[2]*100))(mae(odd, {}, glob)))
    print("held-out, per-type table : MAE %.0f ms, <=20 ms %.0f%%, <=50 ms %.0f%%" % (lambda a: (a[0], a[1]*100, a[2]*100))(mae(odd, tab, glob)))
    for typ in ("_>V", "_>S-", "_>F-", "V>_", "N>_"):
        rows = [r for r in odd if r[0] == typ]
        if rows: print(f"  {typ:5s} n={len(rows):3d} raw MAE {mae(rows)[0]:.0f} -> {mae(rows, tab, glob)[0]:.0f} ms")
    full, g = fit(allr)
    if as_json: print(json.dumps({"default": g, **full}, sort_keys=True))

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], "--json" in sys.argv)
