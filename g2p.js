// Czech grapheme-to-phoneme, rule based (Czech spelling is close to phonemic). One character per phoneme:
// vowels a e i o u, long A E I O U; T=ť D=ď N=ň C=č S=š Z=ž R=ř x=ch G=dž, ?=glottal stop, the rest as spelled.
// Glottal stop before a word-initial vowel and after the prefixes ne-/nej- (Matoušek & Kala, TSD 2005: as its own
// phone it beat a vowel allophone); it is voiceless, so "v okně" -> f ?okNe.
// ponytail: no loanword exceptions ("politika" gets soft T), no voicing across words except one-letter prepositions.
export const ROMAN = { A: "a", E: "e", I: "i", O: "o", U: "u", T: "t", D: "d", N: "n", C: "c", S: "s", Z: "z", R: "r", x: "ch", G: "dz" };
const VOICELESS = { b: "p", d: "t", D: "T", g: "k", v: "f", z: "s", Z: "S", h: "x", G: "C" };
const VOICED = Object.fromEntries(Object.entries(VOICELESS).map(([a, b]) => [b, a]));
const OBSTR = new Set([...Object.keys(VOICELESS), ...Object.values(VOICELESS), "c", "?"]);
const VOWEL = new Set([..."aeiouAEIOU"]);
const SIMPLE = { a: "a", "á": "A", b: "b", c: "c", "č": "C", "ď": "D", d: "d", e: "e", "é": "E", f: "f", g: "g", h: "h", i: "i", "í": "I",
  j: "j", k: "k", l: "l", m: "m", "ň": "N", n: "n", o: "o", "ó": "O", p: "p", r: "r", "ř": "R", s: "s", "š": "S", "ť": "T", t: "t", u: "u",
  "ú": "U", "ů": "U", v: "v", w: "v", y: "i", "ý": "I", z: "z", "ž": "Z", q: "kv", x: "ks" };
const SOFT = { d: "D", t: "T", n: "N" };

export const normWord = w => w.toLowerCase().replace(/[^\p{L}]/gu, "");

function wordPhones(w) {
  w = normWord(w);
  const out = [];
  for (let i = 0; i < w.length; i++) {
    const c = w[i], n = w[i + 1];
    if (c === "c" && n === "h") { out.push("x"); i++; continue; }
    if (c === "d" && n === "ž") { out.push("G"); i++; continue; }
    if (SOFT[c] && (n === "i" || n === "í" || n === "ě")) { out.push(SOFT[c]); continue; }
    if (c === "ě") {
      const p = w[i - 1];
      if ("bpvf".includes(p)) out.push("j");
      else if (p === "m") out.push("N");
      out.push("e"); continue;
    }
    if (SIMPLE[c]) out.push(...SIMPLE[c]);   // unknown letters are dropped
  }
  if (VOWEL.has(out[0])) out.unshift("?");
  const pre = /^nej?[aeiouáéíóúů]/.test(w) && w.length > 4 ? (w[2] === "j" ? 3 : 2) : 0;   // ne|uměl, nej|ostřejší
  if (pre && VOWEL.has(out[pre])) out.splice(pre, 0, "?");
  return out;
}
const isObstr = p => OBSTR.has(p);
const voiced = p => p in VOICELESS || p === "G";
// Regressive voicing assimilation inside an obstruent cluster; "v" takes part but doesn't spread voicing.
function assimilate(ph) {
  for (let i = ph.length - 2; i >= 0; i--)
    if (isObstr(ph[i]) && isObstr(ph[i + 1]) && ph[i + 1] !== "v")
      ph[i] = voiced(ph[i + 1]) ? VOICED[ph[i]] || ph[i] : VOICELESS[ph[i]] || ph[i];
  return ph;
}
const NONSYL = new Set(["v", "s", "k", "z"]);   // one-letter prepositions are pronounced with the next word
// Phones per word of a sentence: [[...], [...]]. Final devoicing per word, except a non-syllabic preposition
// which assimilates to the next word ("v kuchyni" -> f k...).
export function sentencePhones(words) {
  const per = words.map(wordPhones);
  for (let k = 0; k < per.length; k++) {
    const ph = per[k];
    if (NONSYL.has(normWord(words[k])) && per[k + 1]?.length) {
      const both = assimilate([...ph, ...per[k + 1]]);
      per[k] = both.slice(0, ph.length);
    } else {
      assimilate(ph);
      const l = ph.length - 1;
      if (l >= 0 && isObstr(ph[l])) ph[l] = VOICELESS[ph[l]] || ph[l];
    }
  }
  return per;
}
// Diphones/triphones of a sentence, with "_" for the silence at its start and end.
export function units(words, n) {
  const ph = ["_", ...sentencePhones(words).flat(), "_"], out = [];
  for (let i = 0; i + n <= ph.length; i++) out.push(ph.slice(i, i + n).join(""));
  return out;
}
