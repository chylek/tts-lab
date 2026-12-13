// Self-check for ./g2p.js: node tools/g2p_test.mjs
import assert from "node:assert/strict";
import { sentencePhones } from "../g2p.js";
const p = s => sentencePhones(s.split(" ")).map(w => w.join("")).join(" ");
const cases = {
  "dítě": "DITe", "hrad": "hrat", "běží": "bjeZI", "město": "mNesto", "chleba": "xleba", "džus": "Gus", "led": "let",
  "kdo": "gdo", "vchod": "fxot", "tvůj": "tvUj", "nic": "Nic", "dny": "dni", "v kuchyni": "f kuxiNi",
  "z domu": "z domu", "s bratrem": "z bratrem", "prosba": "prozba", "hřích": "hRIx", "kvítek": "kvItek",
  "v okně": "f ?okNe", "auto": "?auto", "neuměl": "ne?umNel", "z oken": "s ?oken", "nejostřejší": "nej?ostRejSI", "neon": "neon",
};
for (const [w, want] of Object.entries(cases)) assert.equal(p(w), want, w);
console.log("g2p ok", Object.keys(cases).length);
