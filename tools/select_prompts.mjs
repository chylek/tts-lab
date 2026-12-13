// Greedy prompt selection for the TTS lab: pick Czech sentences so the first ones cover as many diphones
// as possible, then keep adding new triphones. Source: Tatoeba Czech sentences (CC-BY 2.0 FR).
//   curl -sL https://downloads.tatoeba.org/exports/per_language/ces/ces_sentences.tsv.bz2 | bunzip2 > ces.tsv
//   JEV_API_KEY=... node tools/select_prompts.mjs ces.tsv [count] > ./prompts-cs.json
// Tatoeba has typos, foreign names and touchy topics, and these get read aloud into a personal voice dataset:
// rule filters first, then every picked sentence is proofread by Jev (verdicts cached in ces.review.json
// next to the corpus); rejected ones leave the pool and the greedy pick reruns until all picks pass.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { units } from "../g2p.js";

const [file, countArg] = process.argv.slice(2), COUNT = +countArg || 300;
const seen = new Set(), lines = readFileSync(file, "utf8").split("\n").map(l => l.split("\t")[2]?.trim()).filter(Boolean);
const freq = new Map();   // corpus word counts: a word seen once in 90k sentences is usually a typo or a name
const inner = new Set();  // words seen lowercase mid-sentence: a capitalised first word that never is, is a name
for (const l of lines) {
  for (const w of l.toLowerCase().match(/\p{L}+/gu) || []) freq.set(w, (freq.get(w) || 0) + 1);
  for (const w of (l.match(/\p{L}+/gu) || []).slice(1)) if (w === w.toLowerCase()) inner.add(w);
}
const SENSITIVE = /sex|erot|porno|nah[áýé]|drog|kokain|heroin|zabi[jlt]|zabít|vražd|vrah|smrt|mrtv|sebevra|válk|zbra[ňn]|pistol|bomb|teror|nacis|hitler|holocaust|židé|žid[ůy]|muslim|islám|křesťan|náboženstv|\bbůh|\bboh[au]\b|ďáb|satan|hiroši|nagasak|trans\b|gay|homosex|lesb|rasis|černoch|cikán|politi|preziden|komunis|obscén|kurv|prdel|hovn|sra[čtn]|debil|idiot|vykořis|znásil|týr|mučen|krev|krvav|opil|chlast/i;
const cands = lines.filter(s => {
  if (seen.has(s)) return false; seen.add(s);
  const w = s.split(/\s+/), lw = s.toLowerCase().match(/\p{L}+/gu) || [];
  return w.length >= 3 && w.length <= 12 && /^[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽa-záčďéěíňóřšťúůýž ,.?!]+$/.test(s) && /[.?!]$/.test(s)
    && !/[qwxQWX]/.test(s)                                   // not Czech spelling
    && !/\s[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]/.test(s)                     // no proper nouns mid-sentence
    && inner.has(lw[0])                                       // ...nor as the first word (George, Carlos)
    && !/^(Tom|Mary|Mari|John)/.test(s)                       // Tatoeba is full of Tom & Mary ("tom" is also Czech)
    && !/,\S/.test(s) && !/(\p{L})\1\1/u.test(s)                // missing space after comma, tripled letters
    && !/([^ndztjo])\1/iu.test(lw.join(" ").replace(/ /g, "|"))  // doubled letters other than legit Czech nn dd zz tt jj oo
    && !lw.some((x, i) => x === lw[i + 1])                    // doubled words ("v v kapse")
    && lw.every(x => freq.get(x) >= 2)                        // no one-off words (typos, rare names)
    && !SENSITIVE.test(s);
}).map(s => { const w = s.split(/\s+/); return { s, d: new Set(units(w, 2)), t: new Set(units(w, 3)), n: units(w, 1).length }; });

// Proofread by Jev (TypeSafe System One, P(suitable) >= 0.5), cached. The first ~2k verdicts in the cache came
// from gpt-6.3-astra until the OpenAI credit ran out (2026-12-13); Jev matched it on the known bad examples.
const CACHE = file.replace(/\.tsv$/, "") + ".review.json", MODEL = "Jev";
const verdict = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, "utf8")) : {};
const INS = "is a Czech sentence a person will read aloud to record a personal TTS voice; family members may hear the results. " +
  "Is it suitable? It must be correct, natural Czech (no typos, no missing or wrong diacritics, no wrong word forms or missing words), " +
  "contain no foreign names or foreign words, and be neutral pleasant content (nothing sexual, violent, about death, crime, politics, " +
  "religion, gender or ethnic groups, insults).";
async function review(list) {
  const todo = [...new Set(list)].filter(s => !(s in verdict));
  for (let i = 0; i < todo.length; i += 20) {
    const batch = todo.slice(i, i + 20), body = { model: "jev-latest", state: {}, questions: {} };
    batch.forEach((s, j) => { body.state[`s${j}`] = s; body.questions[`q${j}`] = { type: "noul", instructions: `\`s${j}\` ${INS}`,
      criteria: { true: "Correct natural Czech, no foreign names, neutral content.", false: "Has a typo/grammar error, a foreign name or word, or touchy content." } }; });
    let r;
    for (let k = 0; k < 3; k++) {   // the Jev API returns sporadic 503s
      r = await fetch("https://api.typesafe.ai/v1/systemone", { method: "POST", body: JSON.stringify(body),
        headers: { Authorization: `Bearer ${process.env.JEV_API_KEY}`, "Content-Type": "application/json" } });
      if (r.ok) break; await new Promise(z => setTimeout(z, 1500));
    }
    if (!r.ok) throw new Error(`Jev ${r.status}: ${(await r.text()).slice(0, 300)}`);
    const ans = (await r.json()).answers;
    batch.forEach((s, j) => { const p = ans[`q${j}`].noul; verdict[s] = { ok: p >= 0.5, reason: `jev ${p.toFixed(2)}` }; });
  }
  writeFileSync(CACHE, JSON.stringify(verdict, null, 0));
}
const okSent = c => verdict[c.s]?.ok !== false;

const allD = new Set(cands.flatMap(c => [...c.d]));
// held-out test sentences first, so they are never prompts
const testPool = cands.filter((c, i) => i % 199 === 0 && c.n < 45);
let tests = [];
for (let k = 0; tests.length < 20 && k < testPool.length; k += 30) {
  await review(testPool.slice(k, k + 30).map(c => c.s));
  tests = testPool.filter(c => verdict[c.s]?.ok).slice(0, 20);
}
let out, curve;
for (let round = 1; ; round++) {
  const pool = new Set(cands.filter(c => !tests.includes(c) && okSent(c))), haveD = new Set(), haveT = new Set();
  out = []; curve = [];
  // lazy greedy: a sentence's gain only shrinks as coverage grows, so re-score just the current top
  const gain = c => { let gd = 0, gt = 0;
    for (const u of c.d) if (!haveD.has(u)) gd++;
    for (const u of c.t) if (!haveT.has(u)) gt++;
    return (10 * gd + gt) / (c.n + 15); };   // gain per phone read; +15 stops tiny sentences from winning
  const heap = [...pool].map(c => ({ c, sc: gain(c) })).sort((a, b) => b.sc - a.sc);
  while (out.length < COUNT && heap.length) {
    const top = heap.shift(); top.sc = gain(top.c);
    if (heap.length && top.sc < heap[0].sc) {   // stale: put it back in order
      let lo = 0, hi = heap.length; while (lo < hi) { const m = (lo + hi) >> 1; if (heap[m].sc > top.sc) lo = m + 1; else hi = m; }
      heap.splice(lo, 0, top); continue;
    }
    const best = top.c; out.push(best);
    best.d.forEach(u => haveD.add(u)); best.t.forEach(u => haveT.add(u));
    if ([10, 20, 30, 50, 100, 150, 200, 300].includes(out.length)) curve.push(`${out.length}: ${haveD.size}/${allD.size} diphones, ${haveT.size} triphones`);
  }
  await review(out.map(c => c.s));
  const bad = out.filter(c => !okSent(c)).length;
  console.error(`round ${round}: ${bad} of ${out.length} picks rejected by ${MODEL}`);
  if (!bad) break;
}
console.error(`${cands.length} candidate sentences after rule filters\n` + curve.join("\n"));
console.log(JSON.stringify({ source: "Tatoeba (tatoeba.org), CC-BY 2.0 FR; filtered + proofread by " + MODEL, prompts: out.map(c => c.s), tests: tests.map(c => c.s) }, null, 0));
