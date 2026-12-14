// Czech text normalisation for the TTS lab: turns general text into words the G2P can read.
// Numbers (with gender/plural agreement for units and a few nouns), dates, times, decimals, currencies and
// units, abbreviations, acronyms (spelled out), symbols, loanwords with hard di/ti/ni, rough English
// respelling, and a respelling lexicon (built-in + the user's own: "word = how it is read").
// ponytail: no case agreement beyond dates (genitive ordinals); "1. místo" reads "první místo" by luck,
// "1. místa" too. Extend LEXICON / the user lexicon for anything specific.

const ONES = "nula jedna dva tři čtyři pět šest sedm osm devět deset jedenáct dvanáct třináct čtrnáct patnáct šestnáct sedmnáct osmnáct devatenáct".split(" ");
const TENS = ["", "", "dvacet", "třicet", "čtyřicet", "padesát", "šedesát", "sedmdesát", "osmdesát", "devadesát"];
const HUND = ["", "sto", "dvě stě", "tři sta", "čtyři sta", "pět set", "šest set", "sedm set", "osm set", "devět set"];
const G12 = { m: ["jeden", "dva"], f: ["jedna", "dvě"], n: ["jedno", "dvě"], c: ["jedna", "dva"] };   // c = counting form
const few = x => x >= 2 && x <= 4;

// Gender (jeden/jedna/jedno, dva/dvě) only for exactly 1 and 2; compounds take the counting form:
// "dvacet jedna procent", "dvacet dva korun".
function under1000(x, g = "c") {
  if (x === 1 || x === 2) return G12[g][x - 1];
  const h = Math.floor(x / 100), r = x % 100, out = [];
  if (h) out.push(HUND[h]);
  if (r && r < 20) out.push(ONES[r]);
  else if (r) { out.push(TENS[Math.floor(r / 10)]); if (r % 10) out.push(ONES[r % 10]); }
  return out.join(" ");
}
export function cardinal(n, g = "c") {
  if (n === 0) return "nula";
  if (n < 0) return "minus " + cardinal(-n, g);
  const bil = Math.floor(n / 1e9), mil = Math.floor(n / 1e6) % 1000, th = Math.floor(n / 1000) % 1000, r = n % 1000, out = [];
  if (bil) out.push(bil === 1 ? "miliarda" : under1000(bil, "f") + " " + (few(bil) ? "miliardy" : "miliard"));
  if (mil) out.push(mil === 1 ? "milion" : under1000(mil, "m") + " " + (few(mil) ? "miliony" : "milionů"));
  if (th) out.push(th === 1 ? "tisíc" : under1000(th, "m") + " " + (few(th) ? "tisíce" : "tisíc"));
  if (r) out.push(under1000(r, g));
  return out.join(" ");
}

const ORD1 = ["", "první", "druhý", "třetí", "čtvrtý", "pátý", "šestý", "sedmý", "osmý", "devátý", "desátý", "jedenáctý", "dvanáctý",
  "třináctý", "čtrnáctý", "patnáctý", "šestnáctý", "sedmnáctý", "osmnáctý", "devatenáctý"];
const ORD10 = ["", "", "dvacátý", "třicátý", "čtyřicátý", "padesátý", "šedesátý", "sedmdesátý", "osmdesátý", "devadesátý"];
const ORD100 = ["", "stý", "dvoustý", "třístý", "čtyřstý", "pětistý", "šestistý", "sedmistý", "osmistý", "devítistý"];
export function ordinal(n, genitive = false) {
  let w;
  if (n < 20) w = ORD1[n];
  else if (n < 100) w = ORD10[Math.floor(n / 10)] + (n % 10 ? " " + ORD1[n % 10] : "");
  else if (n < 1000) w = n % 100 ? HUND[Math.floor(n / 100)] + " " + ordinal(n % 100) : ORD100[n / 100];
  else return cardinal(n);
  return genitive ? w.split(" ").map(x => x.replace(/ý$/, "ého").replace(/í$/, "ího")).join(" ") : w;
}

const MONTHS = "ledna února března dubna května června července srpna září října listopadu prosince".split(" ");
// unit: [1, 2-4, 5+, gender, genitive singular (after a decimal: "jedna celá pět litru"); missing = same as 2-4]
const UNITS = {
  "%": ["procento", "procenta", "procent", "n"], "°C": ["stupeň", "stupně", "stupňů", "m"], "°": ["stupeň", "stupně", "stupňů", "m"],
  "Kč": ["koruna", "koruny", "korun", "f"], ",-": ["koruna", "koruny", "korun", "f"], "€": ["euro", "eura", "eur", "n"],
  "EUR": ["euro", "eura", "eur", "n"], "$": ["dolar", "dolary", "dolarů", "m", "dolaru"], "km/h": ["kilometr za hodinu", "kilometry za hodinu", "kilometrů za hodinu", "m", "kilometru za hodinu"],
  km: ["kilometr", "kilometry", "kilometrů", "m", "kilometru"], kg: ["kilogram", "kilogramy", "kilogramů", "m", "kilogramu"], cm: ["centimetr", "centimetry", "centimetrů", "m", "centimetru"],
  mm: ["milimetr", "milimetry", "milimetrů", "m", "milimetru"], m: ["metr", "metry", "metrů", "m", "metru"], l: ["litr", "litry", "litrů", "m", "litru"],
  h: ["hodina", "hodiny", "hodin", "f"], min: ["minuta", "minuty", "minut", "f"], kWh: ["kilowatthodina", "kilowatthodiny", "kilowatthodin", "f"],
  kW: ["kilowatt", "kilowatty", "kilowattů", "m", "kilowattu"], W: ["watt", "watty", "wattů", "m", "wattu"], MB: ["megabajt", "megabajty", "megabajtů", "m", "megabajtu"],
  GB: ["gigabajt", "gigabajty", "gigabajtů", "m", "gigabajtu"], ks: ["kus", "kusy", "kusů", "m", "kusu"],
};
// nouns right after a bare number that need feminine/neuter "jedna/jedno, dvě"
const FEM = /^(hodin|minut|sekund|korun|osob|žen|dív|holk|koč|knih|kart|stran|vět|věc|noc|tabl|lahv|láhv|sklenic|židl|postel|míst?n|zprá|otázk|odpověd|chyb|vteř|etap|kolej|škol|tříd)/;
const NEUT = /^(procent|eur|aut|kol|slov|měst|oken|ok[eo]n|vejc|vajíč|dít|děv|letadl|kuřat|zvířat|jabl|pravidl|čísl)/;
const genderOf = next => FEM.test(next) ? "f" : NEUT.test(next) ? "n" : "c";

const unitForm = (val, isDec, u) => { const U = UNITS[u], a = Math.abs(val); return isDec ? U[4] ?? U[1] : few(a) ? U[1] : a === 1 ? U[0] : U[2]; };
function numberWords(str, g = "c") {   // "3,5" "-12" "10 000" -> words
  const neg = /^[-−]/.test(str); str = str.replace(/^[-−]/, "").replace(/[  ]/g, "");
  const [i, d] = str.split(/[,.]/);
  if (i.length > 12 || (i.length > 1 && i[0] === "0" && !d)) return (neg ? "minus " : "") + [...i].map(c => ONES[+c]).join(" ");   // phone numbers, codes
  const n = +i;
  if (!d) return (neg ? "minus " : "") + cardinal(n, g);
  const cele = n <= 1 ? "celá" : few(n) ? "celé" : "celých";   // "nula celá pět", "jedna celá pět"
  return (neg ? "minus " : "") + cardinal(n, "f") + " " + cele + " " + (d[0] === "0" ? [...d].map(c => ONES[+c]).join(" ") : cardinal(+d));
}

const ABBR = { "např.": "například", "tj.": "to jest", "atd.": "a tak dále", "apod.": "a podobně", "tzv.": "takzvaný", "mj.": "mimo jiné",
  "resp.": "respektive", "cca": "cirka", "č.": "číslo", "str.": "strana", "hod.": "hodin", "min.": "minut", "sv.": "svatý", "ul.": "ulice",
  "nám.": "náměstí", "Ing.": "inženýr", "Mgr.": "magistr", "Bc.": "bakalář", "MUDr.": "doktor", "PhDr.": "doktor", "RNDr.": "doktor",
  "JUDr.": "doktor", "Dr.": "doktor", "prof.": "profesor", "doc.": "docent", "tel.": "telefon", "mil.": "milionů", "mld.": "miliard",
  "tis.": "tisíc", "aj.": "a jiné", "popř.": "popřípadě", "vč.": "včetně", "tzn.": "to znamená", "př. n. l.": "před naším letopočtem",
  "n. l.": "našeho letopočtu", "p.": "pan" };
// titles and "number/page/street" abbreviations stand before a name or number: never a sentence end
const PREFIX_ABBR = /^(Ing|Mgr|Bc|MUDr|PhDr|RNDr|JUDr|Dr|prof|doc|č|str|sv|ul|nám|tel|p)\.$/;
const LETTERS = { A: "á", Á: "dlouhé á", B: "bé", C: "cé", Č: "čé", D: "dé", Ď: "ďé", E: "é", É: "dlouhé é", Ě: "ije", F: "ef", G: "gé", H: "há",
  I: "í", Í: "dlouhé í", J: "jé", K: "ká", L: "el", M: "em", N: "en", Ň: "eň", O: "ó", Ó: "dlouhé ó", P: "pé", Q: "kvé", R: "er", Ř: "eř",
  S: "es", Š: "eš", T: "té", Ť: "ťé", U: "ú", Ú: "dlouhé ú", Ů: "ú s kroužkem", V: "vé", W: "dvojité vé", X: "iks", Y: "ypsilon",
  Ý: "dlouhé ypsilon", Z: "zet", Ž: "žet" };
const WORD_ACRO = new Set(["NATO", "UNESCO", "UNICEF", "NASA", "ČEZ", "ČEDOK", "FIFA", "UEFA", "AIDS", "LED", "PIN", "ISIC"]);
// respellings, lower-case keys; read with Czech spelling rules (y = hard i)
export const LEXICON = {
  "ok": "oukej", "okay": "oukej", "iphone": "ajfoun", "google": "gúgl", "facebook": "fejsbuk", "youtube": "jůtůb", "microsoft": "majkrosoft",
  "windows": "vindous", "apple": "epl", "android": "androjd", "manager": "menedžr", "manažer": "menedžr", "e-mail": "ímejl", "email": "ímejl",
  "mail": "mejl", "wi-fi": "vajfaj", "wifi": "vajfaj", "bluetooth": "blůtůt", "smartphone": "smartfoun", "weekend": "víkend",
  "software": "softvér", "hardware": "hardvér", "online": "onlajn", "offline": "oflajn", "web": "veb", "chat": "čet", "show": "šou",
  "jazz": "džez", "jeans": "džíns", "pizza": "pica", "pizzu": "picu", "shakespeare": "šejkspír", "mozart": "mócart", "home": "houm",
  "assistant": "asistent", "spotify": "spotifaj", "netflix": "netflix", "chatgpt": "čet džípítí", "enyaq": "enyak", "tesla": "tesla",
  "iphonu": "ajfounu", "instagram": "instagram", "whatsapp": "vocap", "linkedin": "linktin", "update": "apdejt", "cloud": "klaud",
  "notebook": "noutbuk", "laptop": "leptop", "selfie": "selfí", "byznys": "biznys", "business": "biznys", "design": "dyzajn",
  "designer": "dyzajnér", "team": "tým", "meeting": "mítink", "deadline": "dedlajn", "feedback": "fídbek", "level": "levl",
  "gentleman": "džentlmen", "džentlmen": "džentlmen", "jogurt": "jogurt", "tofu": "tofu", "sumó": "sumó", "esperanto": "esperanto",
  "café": "kafé", "fair": "fér", "fairplay": "férplej", "bowling": "boulink", "golf": "golf", "hobby": "hoby", "party": "párty",
  "server": "servr", "router": "rautr", "pc": "pé cé", "covid": "kovid", "tv": "té vé", "usb": "ú es bé", "ai": "á í",
};
// Latin/Greek loans keep d/t/n hard before i ("politika" = [polytyka]); matched pieces get i -> y
const LOAN = new RegExp([
  "politi", "kriti", "prakti", "techni", "matemati", "medic", "medi[aeu]", "ádi[oaí]", "audi", "studi(?:um|a|o|e|j)", "stadi", "indi[áa]",
  "kondi", "edi[cťt]", "tradi", "defini", "admini", "inici", "univ", "unie", "unif", "omni", "antik", "antiv", "disk", "disc", "dist",
  "dipl", "dia", "dif", "dig", "dio", "dir", "identi", "kontin", "konti", "parti", "sorti", "optim", "anti", "motiv", "aktiv", "pozit",
  "negat", "relat", "kreat", "kultiv", "titul", "tip", "tick", "(?<!pro)tiv", "tie", "die", "nie", "dium", "tium", "nium", "nism", "nist",
  "nit[au]$", "dit[au]$", "tit[au]$", "tiz", "niz", "diz", "dikt", "dinam", "dinos", "tir", "nihil", "mini(?!st)", "digit", "modi",
  "nik(?:a|u|y|ou|ách|ám|ami)$", "tik(?:a|u|y|ou|ách|ám|ami)$",
].join("|"), "g");
function hardLoans(w) {
  if (w.length < 4) return w;
  return w.replace(LOAN, m => m.replace(/([dtn])i/g, "$1y").replace(/([dtn])í/g, "$1ý"));
}
// rough English respelling, only for words that can't be Czech (th, w)
function english(w) {
  if (!/th|w/.test(w)) return w;
  return w.replace(/th/g, "t").replace(/ee|ea/g, "í").replace(/oo/g, "ú").replace(/sh/g, "š").replace(/ph/g, "f").replace(/w/g, "v").replace(/y$/, "i");
}

export function parseLexicon(text) {
  const lex = {};
  for (const line of (text || "").split("\n")) { const [a, b] = line.split("="); if (a?.trim() && b?.trim()) lex[a.trim().toLowerCase()] = b.trim(); }
  return lex;
}

// Words produced here (numbers, units, abbreviations, lexicon) are marked so the final English/loanword pass
// leaves them alone ("kilowatthodiny" must not become "kilovattodini").
const MARK = "\u0002", P = str => str.replace(/\p{L}+/gu, MARK + "$&");

export function normalize(text, userLex = {}) {
  let s = " " + text.replace(/[  ]/g, " ") + " ";
  const lex = { ...LEXICON, ...userLex };
  // multi-word user/lexicon entries first
  for (const [k, v] of Object.entries(lex)) if (/[ -]/.test(k)) s = s.replace(new RegExp(`(?<=[\\s(„"])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[\\s,.!?;:)“"])`, "gi"), P(v));
  for (const [k, v] of Object.entries(ABBR)) {   // "např." also as "Např." at a sentence start
    const esc = k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), pat = /^\p{Ll}/u.test(k) ? `[${k[0]}${k[0].toUpperCase()}]${esc.slice(1)}` : esc;
    s = s.replace(new RegExp(`(?<=[\\s(„"])${pat}(?=\\s|$)`, "gu"), P(v) + (PREFIX_ABBR.test(k) ? "" : "\u0001"));
  }
  s = s.replace(/\u0001(\s*)(?=\p{Lu}\p{Ll}|\s*$)/gu, ".$1").replace(/\u0001/g, "");   // "atd. Pak" / end keep the full stop
  s = s.replace(/(\d)(\p{Lu})(?![\p{L}])/gu, (m, d, L) => d + " " + P(LETTERS[L] || L));   // 3D -> tři dé
  s = s.replace(/(\p{L})(\d)/gu, "$1 $2").replace(/(\d)(\p{L}{2,})/gu, "$1 $2").replace(/(\p{L})-(\d)/gu, "$1 $2");   // COVID-19, iPhone15
  // dates: 24. 12. 2026 / 24.12. / 1. května
  s = s.replace(/(?<![\d,.])(\d{1,2})\.\s?(\d{1,2})\.(?:\s?(\d{4}))?/g, (m, d, mo, y) =>
    +d >= 1 && +d <= 31 && +mo >= 1 && +mo <= 12 ? P(ordinal(+d, true) + " " + MONTHS[mo - 1] + (y ? " " + cardinal(+y) : "")) : m);
  s = s.replace(/(?<![\d,.])(\d{1,2})\.\s(ledna|února|března|dubna|května|června|července|srpna|září|října|listopadu|prosince)/g, (m, d, mo) => P(ordinal(+d, true)) + " " + mo);
  // times 14:30
  s = s.replace(/(?<!\d)(\d{1,2}):(\d{2})(?!\d)/g, (m, h, mm) => P(cardinal(+h, "c") + (mm === "00" ? "" : " " + (mm[0] === "0" ? "nula " + ONES[+mm[1]] : cardinal(+mm)))));
  // currency before the number: $5, € 10
  s = s.replace(/(\$|€)\s?(\d[\d  ]*(?:[,.]\d+)?)/g, (m, u, n) => n.trimEnd() + " " + u + n.slice(n.trimEnd().length));
  const UNIT_RE = Object.keys(UNITS).sort((a, b) => b.length - a.length).map(u => u.replace(/[.*+?^${}()|[\]\\$/]/g, "\\$&")).join("|");
  // phone numbers: 777123456, 777 123 456, +420 777 123 456 -> in threes; not amounts (unit after it) or round
  // numbers written with spaces ("120 000 000")
  const threes = (a, b, c) => [a, b, c].map(x => numberWords(x)).join(", ");
  s = s.replace(/\+[  ]?420[  ]?(\d{3})[  ]?(\d{3})[  ]?(\d{3})(?!\d)/g, (m, a, b, c) => P("plus čtyři sta dvacet, " + threes(a, b, c)));
  s = s.replace(new RegExp(`(?<![\\d,.]|\\d[  ])([1-9]\\d{2})([  ]?)(\\d{3})\\2(\\d{3})(?!\\d|[,.]\\d|[  ]\\d|[  ]?(?:${UNIT_RE})(?![\\p{L}]))`, "gu"),
    (m, a, sp, b, c) => sp && b === "000" && c === "000" ? m : P(threes(a, b, c)));
  // numbers with units
  s = s.replace(new RegExp(`([-−]?\\d{1,3}(?:[  ]\\d{3})+|[-−]?\\d+)([,.]\\d+)?\\s?(${UNIT_RE})(?![\\p{L}])`, "gu"), (m, i, d, u) => {
    const val = +i.replace(/[  −-]/g, ""), U = UNITS[u];
    return P(numberWords(i + (d || ""), d ? "f" : U[3]) + " " + unitForm(val, !!d, u));
  });
  // ordinals: "5. místo", "21. století" (a number with a dot followed by a lower-case word)
  s = s.replace(/(?<![\d,.])(\d{1,3})\.(?=\s+\p{Ll})/gu, (m, n) => P(ordinal(+n)));
  // remaining numbers; gender from the next word
  s = s.replace(/([-−]?\d{1,3}(?:[  ]\d{3})+|[-−]?\d+)([,.]\d+)?(?=(\s+\u0002?(\p{L}+))?)/gu, (m, i, d, _, next) => P(numberWords(i + (d || ""), d ? "f" : genderOf((next || "").toLowerCase()))));
  // symbols
  s = s.replace(/&/g, " a ").replace(/\+/g, " plus ").replace(/=/g, " rovná se ").replace(/@/g, " zavináč ").replace(/#/g, " mřížka ")
    .replace(/[()[\]{}:;–—]/g, ", ").replace(/…/g, ".").replace(/[„“"«»*_~^|\\]/g, " ").replace(/\//g, " ").replace(/(\p{L})-(\p{L})/gu, "$1 $2");
  // acronyms spelled out (unless read as a word or in the lexicon)
  s = s.replace(/(?<![\p{L}])([A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]{2,6})(?![\p{L}])/gu, m =>
    P(WORD_ACRO.has(m) ? m.toLowerCase() : lex[m.toLowerCase()] ?? [...m].map(c => LETTERS[c] || c).join(" ")));
  // words: lexicon respelling, English, hard loans
  s = s.replace(/\u0002?\p{L}+/gu, w => {
    if (w[0] === MARK) return w.slice(1).toLowerCase();
    const lw = w.toLowerCase();
    if (lex[lw]) return lex[lw];
    return hardLoans(english(lw));
  });
  return s.replace(/\s+([,.!?])/g, "$1").replace(/,\s*,/g, ",").replace(/^[\s,]+/, "").replace(/\s+/g, " ").trim();
}
