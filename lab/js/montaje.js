// Encaje: convierte una ficha (genes + piezas) en una escena de piezas colocadas, igual que
// kit/assemble.py (build y build_generic), con dos mejoras: el cuerpo se deforma de verdad
// (alargamiento, altura y tamaño de cabeza, con normales corregidas) y la base de dorsal y anal
// sigue la curva del contorno entre u0 y u1 en lugar de la cuerda recta.

import { PATRONES, ZONAS, ALETAS_PATRON, ZONAS_COLOR, ALETAS_SEL, PATRON_EN, BIOLUM, EFECTOS, EFECTOS_FX } from "./shaders.js";
export { ZONAS_COLOR, ALETAS_SEL, PATRON_EN, BIOLUM, EFECTOS, EFECTOS_FX };

import { ondaPez, ondaMontaje, movMontaje, movPez, ritmoDe, cmDe } from "./nado.js";  // eje de la onda de nado y movimiento propio por criatura y pose (kit/NADO.md)
export const OUT = "../out/";

// ------------------------------------------------------------------ genoma de color ampliado (genes 96–107)
// Igual que kit/assemble.py (genoma, _vientre, _cuerpo_patron, _aleta_capas): ver kit/COLOR_GENOMA.md.
export const ACENTO_USOS = ["ninguno", "zonas de acento", "patrón secundario", "ojos y labios", "puntas de aleta"];
export const ALETAS_MODOS = ["como el cuerpo", "secundario", "acento", "propio", "transparente", "oscurecido hacia el borde"];
export const VIENTRE_MODOS = ["igual al cuerpo", "claro", "oscuro", "secundario", "acento"];
const norm = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const ALIAS = { cuerpo: "como el cuerpo", igual: "igual al cuerpo", transparentes: "transparente", "borde oscuro": "oscurecido hacia el borde",
  invertido: "oscuro", "contrasombreado invertido": "oscuro", patron2: "patrón secundario", ojos: "ojos y labios", labios: "ojos y labios" };
/** Índice del alelo v en la lista (sin tildes; vale el comienzo, p. ej. «zonas»). */
export function alelo(v, lista, def = null) {
  if (v == null || v === "") return def;
  let n = norm(v);
  n = norm(ALIAS[n] ?? n);
  let i = lista.findIndex((x) => norm(x) === n);
  if (i < 0) i = lista.findIndex((x) => norm(x).startsWith(n));
  return i < 0 ? def : i;
}
const PAT_N = PATRONES.map(norm);
/** Índice del alelo del gen 47 (o 105); -1 = liso o desconocido. */
export const patIdx = (n) => { const i = n ? PAT_N.indexOf(norm(n)) : -1; return i > 0 ? i : -1; };
const ZONA_ALIAS = { todo: 0, cola: 6, pedunculo: 6, aletas: 7, trasera: 5 };
export const zonaIdx = (n) => { if (!n) return 0; const k = norm(n); const i = ZONAS.map(norm).indexOf(k); return i >= 0 ? i : (ZONA_ALIAS[k] ?? 0); };
const ALETA_ALIAS = { radios: 2, puntas: 7, igual: 1, cuerpo: 1 };
export const aletaIdx = (n) => { if (!n) return 0; const k = norm(n); const i = ALETAS_PATRON.map(norm).indexOf(k); return i >= 0 ? i : (ALETA_ALIAS[k] ?? 0); };

function hsl(h, s, l) {
  h = (((h % 360) + 360) % 360) / 360;
  if (s === 0) return [l, l, l];
  const m2 = l <= 0.5 ? l * (1 + s) : l + s - l * s, m1 = 2 * l - m2;
  const v = (x) => { x = ((x % 1) + 1) % 1; return x < 1 / 6 ? m1 + (m2 - m1) * x * 6 : x < 0.5 ? m2 : x < 2 / 3 ? m1 + (m2 - m1) * (2 / 3 - x) * 6 : m1; };
  return [v(h + 1 / 3), v(h), v(h - 1 / 3)];
}
function hslOf([r, g, b]) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l <= 0.5 ? d / (mx + mn) : d / (2 - mx - mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

// ------------------------------------------------------------------ genes 45 y 46 (kit/COLOR_GENOMA_2.md)
// La ficha guarda el color normal y sin acabado; el motor lo transforma. Igual que kit/assemble.py (pigmentar,
// pig_otro, acabar, acabar_otro).
export const ACABADOS = ["mate", "pastel", "neón", "fluorescente", "metálico oro", "metálico plata", "metálico cobre",
  "nacarado", "translúcido", "negro profundo"];
export const PIGMENTOS = ["normal", "leucístico", "albino", "xántico", "eritrístico", "axántico", "melánico"];
const METAL = { "metálico oro": [1.0, 0.8, 0.38], "metálico plata": [0.9, 0.93, 0.97], "metálico cobre": [0.98, 0.6, 0.42] };
const mixC = (a, b, t) => a.map((x, i) => x * (1 - t) + b[i] * t);
const c01 = (c) => c.map((x) => Math.min(1, Math.max(0, x)));
/** Nombre canónico de un acabado / pigmento escrito en una ficha (sin tildes; vale el comienzo). */
export const acabadoDe = (v) => ACABADOS[alelo(v, ACABADOS, 0)];
export const pigmentoDe = (v) => PIGMENTOS[alelo(v, PIGMENTOS, 0)];
/** Pigmentación de un color que no es el base (secundario, acento, zona y aleta destacadas, colores de pieza). */
export function pigOtro(pig, c) {
  switch (pig) {
    case "leucístico": return mixC(c, [0.9, 0.88, 0.86], 0.75);
    case "albino": return mixC(c, [0.98, 0.86, 0.62], 0.65);
    case "xántico": return mixC(c, hsl(35, 0.9, 0.55), 0.6);
    case "eritrístico": return mixC(c, hsl(350, 0.8, 0.35), 0.5);
    case "axántico": return hsl(215, 0.35, hslOf(c)[2] * 0.8);
    case "melánico": return mixC(c, [0.02, 0.02, 0.02], 0.6);
  }
  return c.slice();
}
/** Gen 46 sobre el color base, el secundario y el iris. */
export function pigmentar(pig, base, second, iris) {
  const lb = hslOf(base)[2];
  switch (pig) {
    case "leucístico": base = mixC(base, [0.94, 0.93, 0.9], 0.85); iris = [0.12, 0.13, 0.16]; break;
    case "albino": base = mixC(base, [0.98, 0.92, 0.88], 0.88); iris = [0.85, 0.16, 0.2]; break;
    case "xántico": base = hsl(48, 0.85, Math.max(0.45, lb)); break;
    case "eritrístico": base = hsl(5, 0.75, Math.min(0.55, Math.max(0.38, lb))); break;
    case "axántico": base = hsl(205, 0.3, Math.max(0.35, lb * 0.9)); break;
    case "melánico": base = mixC(base, [0.03, 0.03, 0.035], 0.85); break;
  }
  return { base: c01(base), second: c01(pigOtro(pig, second)), iris: c01(iris) };
}
/** Gen 45: colores y material del acabado. El melánico gana a los metálicos (sale negro, brillo blanco). */
export function acabar(a, pig, L) {
  const { base, second, fin } = L;
  const neon = (c) => { const [h, s, l] = hslOf(c); return hsl(h, Math.min(1, s * 1.4 + 0.2), Math.min(0.62, Math.max(0.45, l))); };
  if (a === "pastel") {
    const p = (c) => mixC(c, [0.96, 0.95, 0.94], 0.42);
    Object.assign(L, { base: p(base), second: p(second), fin: p(fin), spec: 0.18, gloss: 14 });
  } else if (a === "neón") {
    const sec = neon(second);
    Object.assign(L, { second: sec, fin: mixC(fin, sec, 0.25), emis: 0.16, spec: 0.4, gloss: 30 });
    if (hslOf(base)[1] > 0.2) L.base = mixC(base, neon(base), 0.5);
  } else if (a === "fluorescente") {
    Object.assign(L, { second: hsl(hslOf(second)[0], 1, 0.6), emis: 0.3, spec: 0.3, gloss: 28 });
  } else if (METAL[a] && pig === "melánico") {
    Object.assign(L, { spec: 0.45, gloss: 38, finSpec: 0.2, belly: Math.min(L.belly, 0.25) });
  } else if (METAL[a]) {
    const m = METAL[a];
    Object.assign(L, { base: base.map((x, i) => x * 0.55 + m[i] * 0.35), fin: fin.map((x, i) => x * 0.7 + m[i] * 0.25),
      spec: 0.95, gloss: 38, specCol: m, finSpec: 0.35, irid: 0, belly: Math.min(L.belly, 0.25) });
  } else if (a === "nacarado") Object.assign(L, { irid: 0.5, spec: 0.55, gloss: 30, base: mixC(base, [0.95, 0.95, 0.97], 0.25) });
  else if (a === "translúcido") Object.assign(L, { alphaMul: 0.62, trans: 0.8, finTrans: 0.75, spec: 0.45, gloss: 40 });
  else if (a === "negro profundo") Object.assign(L, { base: [0.012, 0.012, 0.016], fin: mixC(fin, [0.01, 0.01, 0.015], 0.85), spec: 0.06, gloss: 60, belly: 0 });
  return L;
}
/** Acabado de la zona destacada (como el base) y de la aleta destacada (como las aletas). */
export function acabarOtro(a, pig, c, aleta = false) {
  if (a === "pastel") return mixC(c, [0.96, 0.95, 0.94], 0.42);
  if (METAL[a] && pig !== "melánico") return c.map((x, i) => x * (aleta ? 0.7 : 0.55) + METAL[a][i] * (aleta ? 0.25 : 0.35));
  if (a === "nacarado" && !aleta) return mixC(c, [0.95, 0.95, 0.97], 0.25);
  if (a === "negro profundo" && aleta) return mixC(c, [0.01, 0.01, 0.015], 0.85);
  return c.slice();
}
const ZC_ALIAS = { menton: "mentón y garganta", garganta: "mentón y garganta", cabeza: "cabeza entera", nuca: "nuca y lomo",
  lomo: "nuca y lomo", pedunculo: "pedúnculo", trasera: "mitad trasera" };
const idx0 = (v, lista, alias = {}) => {
  if (v == null || v === "") return 0;
  let n = norm(v); n = norm(alias[n] ?? n);
  let i = lista.findIndex((x) => norm(x) === n);
  if (i < 0) i = lista.findIndex((x) => norm(x).startsWith(n));
  return i < 0 ? 0 : i;
};
export const zonaColorIdx = (v) => idx0(v, ZONAS_COLOR, ZC_ALIAS);
export const aletaSelIdx = (v) => idx0(v, ALETAS_SEL, { cola: "caudal", pelvicas: "pélvicas" });
export const patronEnIdx = (v) => idx0(v, PATRON_EN, { destacada: "solo la destacada", cola: "caudal" });
const SEL = { caudal: ["caudal"], dorsal: ["dorsal"], anal: ["anal"], pectorales: ["pectoral"], "pélvicas": ["pelvica"],
  impares: ["dorsal", "anal", "caudal"], pares: ["pectoral", "pelvica"] };
const aletaEn = (sel, tipo) => (SEL[sel] || []).includes(tipo);
/** Gen 113: ¿lleva esta aleta el patrón de aletas (gen 107)? */
function patronEn(g, tipo) {
  if (tipo == null || g.patEn === "todas") return true;
  if (g.patEn === "solo la destacada") return aletaEn(g.aletaSel, tipo);
  if (g.patEn === "caudal" || g.patEn === "dorsal") return tipo === g.patEn;
  return aletaEn(g.patEn, tipo);
}
/** Tipo de una pieza de aleta (genes 111 y 113): por su categoría o, en piezas propias, por su id. */
export function tipoAleta(m) {
  const t = { cola: "caudal", dorsal: "dorsal", anal: "anal", pectoral: "pectoral", pelvica: "pelvica" }[m.cat];
  if (t) return t;
  for (const [k, v] of [["cola", "caudal"], ["caudal", "caudal"], ["dorsal", "dorsal"], ["anal", "anal"], ["pectoral", "pectoral"],
    ["pelvica", "pelvica"], ["ventral", "pelvica"]]) if (String(m.id).includes(k)) return v;
  return "extra";
}

// ------------------------------------------------------------------ remates del motor de color (kit/COLOR_FASE5_MOTOR.md)
// Todo opcional, en `colores` (o en el `color` / `color_zona` de una pieza); sin ello, lo de siempre. Igual que
// kit/assemble.py (APENDICES, slot_de, seleccion, en_seleccion, tipo_extremidad, trasladar_color).
export const APENDICES = new Set(["pata", "pata_del", "pata_tras", "pinza", "garra", "antena", "antenula", "ala", "alas", "cola", "caudal",
  "uropodos", "furca", "pleopodo", "pua", "borde", "brazos", "brazo", "tentaculos", "tentaculos_orales", "labiales",
  "cerata", "rinoforos", "cirros", "branquias", "branquia", "pluma", "aleta", "aleta_contorno", "aleta_continua", "pectoral",
  "dorsal", "anal", "filamento", "penacho", "cresta", "parapodio", "lobulo", "hipostoma", "zooides", "oreja",
  "espina_dorsal", "cilios", "flagelo"]);
const TIPO_EXT = { cola: "caudal", caudal: "caudal", uropodos: "caudal", furca: "caudal", dorsal: "dorsal", cresta: "dorsal",
  espina_dorsal: "dorsal", pua: "dorsal", anal: "anal", ala: "pectoral", alas: "pectoral", pata_del: "pectoral", pinza: "pectoral",
  garra: "pectoral", pectoral: "pectoral", aleta: "pectoral", oreja: "pectoral", pata_tras: "pelvica", pata: "pelvica",
  pleopodo: "pelvica", pleopodos: "pelvica" };
/** Ranura de una pieza (`encaje.slot`) o, si no la declara, su categoría. */
export const slotDe = (m) => m?.encaje?.slot || m?.cat || "";
/** Campo de `colores` que elige piezas (`extremidades`, `patron_en`) → null, true (todas las que correspondan) o Set de nombres. */
export function seleccion(v) {
  if (v == null || v === false || v === "") return null;
  if (v === true) return true;
  const xs = new Set((typeof v === "string" ? [v] : [...v]).map(norm));
  if (xs.has("todo") || xs.has("todas") || xs.has("si")) return true;
  for (const k of ["ninguna", "ninguno", "nada"]) xs.delete(k);   // «ninguna» → conjunto vacío
  return xs;
}
/** ¿Está la pieza (meta m, colocación p) en la selección? Con true, las extremidades y apéndices (APENDICES). */
export function enSeleccion(sel, m, p) {
  if (sel == null) return false;
  if (sel === true) return APENDICES.has(slotDe(m));
  return sel.has(norm(slotDe(m))) || sel.has(norm(p.id || ""));
}
/** Tipo de aleta que hace una extremidad para los genes 111 y 113: por su ranura y, si no, como `tipoAleta`. */
export const tipoExtremidad = (m) => TIPO_EXT[slotDe(m)] || tipoAleta(m);
const esRgb3 = (v) => Array.isArray(v) && v.length === 3;
const GENES_REF = ["fin", "aletas", "second", "secundario", "acento", "base"];
/** ¿Es el `color` de una pieza el nombre de un gen de color (y no un color propio)? */
export const esGenRef = (v) => typeof v === "string" && GENES_REF.includes(norm(v));
function rgbHls([r, g, b]) {   // colorsys.rgb_to_hls
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, l, 0];
  const d = mx - mn, sat = l <= 0.5 ? d / (mx + mn) : d / (2 - mx - mn);
  const rc = (mx - r) / d, gc = (mx - g) / d, bc = (mx - b) / d;
  let h = r === mx ? bc - gc : g === mx ? 2 + rc - bc : 4 + gc - rc;
  h = (h / 6) % 1; if (h < 0) h += 1;
  return [h, l, sat];
}
function hlsRgb(h, l, sat) {   // colorsys.hls_to_rgb
  if (sat === 0) return [l, l, l];
  const m2 = l <= 0.5 ? l * (1 + sat) : l + sat - l * sat, m1 = 2 * l - m2;
  const v = (hue) => { hue = ((hue % 1) + 1) % 1; return hue < 1 / 6 ? m1 + (m2 - m1) * hue * 6 : hue < 0.5 ? m2 : hue < 2 / 3 ? m1 + (m2 - m1) * (2 / 3 - hue) * 6 : m1; };
  return [v(h + 1 / 3), v(h), v(h - 1 / 3)];
}
/** Color propio de una pieza llevado de la base con la que se escribió a la base actual (conserva su diferencia de tono y
 *  de luz con el base). Con la misma base no cambia. Igual que planos.js `trasladarColor` y assemble.trasladar_color. */
export function trasladarColor(c, baseCasa, baseNueva) {
  if (!(esRgb3(c) && esRgb3(baseCasa) && esRgb3(baseNueva)) || baseCasa.every((x, i) => +x === +baseNueva[i])) return c;
  let [h, l, s_] = rgbHls(c.map(Number));
  const [h0, l0, s0] = rgbHls(baseCasa.map(Number)), [h1, l1, s1] = rgbHls(baseNueva.map(Number));
  const cl = (v, a, b) => Math.min(b, Math.max(a, v));
  if (s_ > 0.06) {
    if (s0 > 0.06 && s1 > 0.06) h = (((h + (h1 - h0)) % 1) + 1) % 1;
    s_ = cl(s_ * cl(s1 / Math.max(s0, 0.05), 0.5, 2), 0, 1);
  }
  l = cl(l + (l1 - l0), 0.02, 0.98);
  return hlsRgb(h, l, s_).map((x) => Math.round(x * 1000) / 1000);
}

/** Resuelve los genes 96–115 de una ficha de pez o de un bloque «colores» de montaje.
 *  base y second ya llevan la pigmentación; opt = {pig, acab} (genes 46 y 45) para los colores de zona y aleta. */
export function genomaColor(c, base, second, fin, opt = {}) {
  c = c || {};
  const pig = opt.pig || "normal", acab = opt.acab || "mate";
  if (c.luz2 != null || c.sat2 != null) { const [h, s, l] = hslOf(second); second = hsl(h, c.sat2 ?? s, c.luz2 ?? l); }
  let accent = Array.isArray(c.acento) ? c.acento.slice(0, 3) : hsl(hslOf(base)[0] + 180, 0.75, 0.5);
  if (pig !== "normal" && Array.isArray(c.acento)) accent = c01(pigOtro(pig, accent));
  const uso = alelo(c.acento_uso, ACENTO_USOS, 0);
  const modo = alelo(c.aletas_modo, ALETAS_MODOS, null);
  const mezcla = base.map((x, i) => x * 0.75 + second[i] * 0.25);
  const legado = fin || mezcla;
  const finc = modo == null || modo === 3 || modo === 5 ? legado : modo === 0 ? mezcla : modo === 1 ? second : modo === 2 ? accent
    : mezcla.map((x, i) => x * 0.45 + [0.86, 0.89, 0.92][i] * 0.55);
  const partes = String(c.patron || "liso").split("+").map((x) => x.trim());
  let p2 = c.patron2 || null;
  const legacy = !p2 && partes.length > 1;
  if (legacy) p2 = partes[1];
  const ang = c.patron_ang == null || c.patron_ang === "" ? null : +c.patron_ang;
  const i1 = patIdx(partes[0]), i2 = p2 ? patIdx(p2) : -1;
  return {
    second, accent, uso, modo, fin: finc, vm: alelo(c.vientre_modo, VIENTRE_MODOS, 1),
    p1: i1, p2: i2, legacy, z1: zonaIdx(c.patron_zona), z2: zonaIdx(c.patron2_zona), ang, aleta: aletaIdx(c.aletas_patron),
    col2: uso === 2 ? accent : second.map((x) => x * 0.55),
    alt: i1 === PATRONES.indexOf("escamas ribeteadas") || i2 === PATRONES.indexOf("escamas ribeteadas"),
    // genes 108–115
    // `zona_cabeza: "pieza"`: en mentón, coronilla y cabeza entera, la cabeza es la que marca la pieza (k.B), sin el corte por u
    zonaPieza: [1, 3, 4].includes(zonaColorIdx(c.zona_color)) && ["pieza", "marca", "true"].includes(norm(c.zona_cabeza ?? "")),
    zona: zonaColorIdx(c.zona_color), aletaSel: ALETAS_SEL[aletaSelIdx(c.aleta_color)], patEn: PATRON_EN[patronEnIdx(c.aletas_patron_en)],
    zonaCol: c01(acabarOtro(acab, pig, pig === "normal" ? (Array.isArray(c.zona_tono) ? c.zona_tono.slice(0, 3) : second) : pigOtro(pig, Array.isArray(c.zona_tono) ? c.zona_tono : second))),
    aletaCol: c01(acabarOtro(acab, pig, pig === "normal" ? (Array.isArray(c.aleta_tono) ? c.aleta_tono.slice(0, 3) : second) : pigOtro(pig, Array.isArray(c.aleta_tono) ? c.aleta_tono : second), true)),
    pat2P: c.patron2_d != null || c.patron2_c != null ? [c.patron2_d ?? c.patron_d ?? 0.5, c.patron2_c ?? c.patron_c ?? 0.85] : null,
  };
}
// ------------------------------------------------------------------ efectos por gen (kit/COLOR_GENOMA_3.md, fase 2)
// Genes 50 iridiscencia, 51 bioluminiscencia, 52 fluorescencia, 53 efecto especial y 56 efecto ✦. Igual que
// kit/assemble.py (efectos_de, efectos_ctx, Canvas._fx) y kit/patterns.py (efectos); el dibujo está en PIECE_FS.
export const BIO_COLOR = [0.3, 0.9, 0.85], BIO_ROJO = [1.0, 0.1, 0.05];
export const biolumIdx = (v) => idx0(v, BIOLUM, { lineas: "líneas", linea: "líneas", senuelo: "señuelo", roja: "luz roja", ojo: "luz roja", fotoforos: "puntos" });
export const efectoIdx = (v) => idx0(v, EFECTOS, { cambio: "cambio de color", nubes: "nubes de cromatóforos", cromatoforos: "nubes de cromatóforos", negro: "ultranegro" });
export const efectoFxIdx = (v) => idx0(v, EFECTOS_FX, { holografico: "holográfico", arcoiris: "arcoíris rotatorio", "arcoiris rotatorio": "arcoíris rotatorio", tinta: "tinta viva" });
const FLUOR = { verde: [0.25, 1.0, 0.35], naranja: [1.0, 0.55, 0.1], rojo: [1.0, 0.15, 0.1] };
/** Gen 52: color en que fluoresce una zona según su tono (rojo, naranja o verde; grises y blancos, verde). */
export function colorFluor(c) {
  const [h, sat] = hslOf(c);
  if (sat < 0.12) return FLUOR.verde;
  return h >= 330 || h < 20 ? FLUOR.rojo : h < 70 ? FLUOR.naranja : FLUOR.verde;
}
/** Campo `fluorescente` de la ficha → color o null: true (según el tono del secundario), «verde» / «naranja» / «rojo» o un RGB. */
export function fluorDe(v, second) {
  if (!v) return null;
  if (Array.isArray(v)) return v.slice(0, 3).map(Number);
  if (typeof v === "string") { const k = norm(v); if (["no", "false", "ninguna", "ninguno"].includes(k)) return null; if (FLUOR[k]) return FLUOR[k]; }
  return colorFluor(second);
}
/** ¿Es esta pieza un señuelo luminoso (gen 51 «señuelo»)? Por el rol en el montaje, la ranura o el id. */
export function esSenuelo(meta, pieza = null) {
  if (pieza && norm(pieza.rol || "") === "senuelo") return true;
  const i = String(meta.id || "");
  return meta.encaje?.slot === "senuelo" || i.endsWith("_organo") || ["ilicio", "senuelo", "organo_luz"].some((k) => i.includes(k));
}
/** Genes 50, 51, 52, 53 y 56 de una ficha (o de un bloque «colores») → objeto, o null si no lleva ninguno.
 *  opt = {pig, acab, second (ya con el acabado), cubierta}. El melánico y el ultranegro apagan la iridiscencia. */
export function efectosDe(c, opt = {}) {
  c = c || {};
  let iri = +c.iridiscencia || 0;
  const bio = biolumIdx(c.biolum), ef = efectoIdx(c.efecto), fxs = efectoFxIdx(c.efecto_fx);
  const fluo = fluorDe(c.fluorescente, opt.second || [0.5, 0.5, 0.5]);
  if (!(iri > 0 || bio || ef || fxs || fluo)) return null;
  if (iri > 0) {
    if (METAL[opt.acab] || opt.acab === "nacarado") iri *= 1.3;
    if (opt.cubierta && String(opt.cubierta).startsWith("escamas")) iri *= 1.2;
    iri = Math.min(iri, 1.25);
  }
  if (opt.pig === "melánico" || ef === 3) iri = 0;
  const bioCol = Array.isArray(c.biolum_color) ? c.biolum_color.slice(0, 3).map(Number) : bio === 5 ? BIO_ROJO : BIO_COLOR;
  return { iri, bio, bioCol, ef, fxs, fluo, fluoFijo: !!fluo && typeof c.fluorescente !== "boolean" };
}
/** Efectos de una pieza (material.fx, lo que lee gl.drawScene). parte: cuerpo, aleta, dorsal, senuelo, luz u otro.
 *  S = {E, box: [cx, cz, 1/largo, semilla], sinPatron, senueloDorsal, second}; o = {base, propio}. */
function fxPieza(S, parte, o = {}) {
  const E = S.E, aleta = parte === "aleta" || parte === "dorsal";
  const bp = !E.bio ? 0 : parte === "cuerpo" ? (o.vert ? 5 : 1) : parte === "senuelo" ? 2 : parte === "dorsal" && S.senueloDorsal ? 3 : parte === "luz" ? 4 : 0;
  return {
    iri: E.iri * (aleta ? 0.5 : 1), bio: [E.bio, bp], bioCol: E.bioCol, ef: o.propio && E.ef === 3 ? 0 : E.ef, fxs: E.fxs, w: aleta ? 0.5 : parte === "cuerpo" ? 1 : 0.35,
    fluo: E.fluo, fluoB: E.fluo ? [...(E.fluoFijo || !o.base ? E.fluo : colorFluor(o.base)), S.sinPatron ? 0.45 : 0] : null,
    box: S.box, col: S.second,
  };
}
/** Copia de un material con sus efectos. `fx` no es enumerable: quien copie el material con {...mat} (siluetas del
 *  Catálogo) se queda sin efectos. Conserva el ocelo que se lee al dibujar. */
function conFx(mat, fx) {
  const m = { ...mat };
  const d = Object.getOwnPropertyDescriptor(mat, "ocelo");
  if (d && d.get) Object.defineProperty(m, "ocelo", d);
  Object.defineProperty(m, "fx", { value: fx, enumerable: false, configurable: true, writable: true });
  return m;
}

/** Color de barbillas y barbillones: el del cuerpo con su vientre (no el de las aletas). */
export function colorBarbas(g, base, belly) {
  if (!g || g.vm === 0) return base;
  if (g.vm === 2) return c01(mixC(base, [0.07, 0.065, 0.06], (0.45 + 0.5 * belly) * 0.5));
  return c01(mixC(base, g.vm === 1 ? [0.95, 0.95, 0.92] : g.vm === 3 ? g.second : g.accent, belly * 0.5));
}
/** Campos de material del cuerpo para los genes nuevos (vientre, patrones 1 y 2, acento). */
function genCuerpo(g, ctx, belly) {
  if (!g) return {};
  const m = { patLegacy: g.legacy || g.p2 < 0, zonas: [g.z1, g.z2], patAng: g.ang ?? -1, eyeU: ctx.eyeU ?? 0.1, second2: g.col2,
    patAlt: g.alt, pat: g.p1 >= 0 || g.p2 >= 0 ? [g.p1, g.p2] : null, eyeZ: ctx.eyeZ, pat2P: g.pat2P };
  if (g.zona > 0) { m.zonaD = g.zona + (g.zonaPieza ? 16 : 0); m.zonaCol = g.zonaCol; }   // + 16: la cabeza que marca la pieza (zona_cabeza)
  if (g.vm === 0) m.belly = 0;
  else if (g.vm === 2) { m.bellyCol = [0.07, 0.065, 0.06]; m.bellyInv = true; m.bellyK = 4; m.belly = 0.45 + 0.5 * (belly ?? 0.45); }  // que se note siempre
  else if (g.vm === 3) { m.bellyCol = g.second; m.bellyK = 4; }
  else if (g.vm === 4) { m.bellyCol = g.accent; m.bellyK = 4; }
  if (g.uso === 1) { m.accCol = g.accent; m.ribete = 0.85; }
  return m;
}
/** Campos de material de una aleta: patrón que pasa del cuerpo, gen 107, borde oscuro, puntas de acento. */
function genAleta(g, ctx, info = {}) {
  if (!g) return {};
  const en = (z) => z === 7 || (z === 6 && info.cola);
  const con107 = patronEn(g, info.tipo);  // gen 113
  const m = {
    finSpill: [(en(g.z1) || (g.aleta === 1 && con107)) && g.p1 >= 0 ? 1 : 0, !g.legacy && g.p2 >= 0 && en(g.z2) ? 1 : 0],
    bodyUV: ctx.bodyUV, finPat: g.aleta >= 2 && con107 ? g.aleta : 0, finDark: g.modo === 5, accent: g.accent, tipW: g.uso === 4 ? 1 : 0,
    pat: [g.p1, g.p2], patLegacy: g.legacy || g.p2 < 0, patAng: g.ang ?? -1, eyeU: ctx.eyeU ?? 0.1, second2: g.col2,
    eyeZ: ctx.eyeZf, pat2P: g.pat2P,
  };
  if (g.uso === 1) { m.accCol = g.accent; m.ribete = 0.85; }
  if (g.modo === 4) m.trans = 0.85;
  return m;
}
/** Ocelo de una aleta (gen 107): punto local fijo de la caja de la pieza y radio local (igual que assemble._ocelo). */
function oceloLocal(meta) {
  const [x0, z0, x1, z1] = meta.bbox || [-0.2, -0.1, 0, 0.1];
  const r = 0.18 * Math.sqrt((x1 - x0) * (z1 - z0));
  if (meta.encaje?.tipo === "base") return { p: [0.7 * x0 + 0.3 * x1, 0.45 * z1], r };
  return { p: [0.6 * (x0 + x1) / 2, 0.6 * (z0 + z1) / 2], r };
}
// Ocelo dentro de la membrana (COLOR_GENOMA_2): se calcula del alfa de la textura _n, que hay que leer aparte.
// Mientras se lee, la pieza cuenta como pendiente (no se dibuja) y luego el material lo toma solo (getter).
const OCELOS = new Map();  // id -> {p, r} | "cargando" | "error"
/** Igual que patterns.punto_ocelo: rejilla ≤ 64, distancia de chaflán 3-4, puntuación distancia − 0,25 × lejanía. */
export function puntoOcelo(alpha, W, H, ox, oy, ppu, lc) {
  const s = Math.max(1, Math.ceil(Math.max(W, H) / 64)), h2 = Math.floor(s / 2);
  const nx = Math.floor(W / s), ny = Math.floor(H / s);
  if (nx < 1 || ny < 1) return { p: lc, d: 0 };
  const BIG = 1 << 20;
  const D = new Int32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[j * nx + i] = alpha[(j * s + h2) * W + i * s + h2] >= 128 ? BIG : 0;
  const g = (j, i) => (j >= 0 && j < ny && i >= 0 && i < nx ? D[j * nx + i] : 0);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (D[j * nx + i])
    D[j * nx + i] = Math.min(D[j * nx + i], g(j, i - 1) + 3, g(j - 1, i) + 3, g(j - 1, i - 1) + 4, g(j - 1, i + 1) + 4);
  for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) if (D[j * nx + i])
    D[j * nx + i] = Math.min(D[j * nx + i], g(j, i + 1) + 3, g(j + 1, i) + 3, g(j + 1, i + 1) + 4, g(j + 1, i - 1) + 4);
  const gx = (ox + lc[0] * ppu - h2) / s, gy = (oy - lc[1] * ppu - h2) / s;
  let best = -1e18, bi = -1, bj = -1;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = D[j * nx + i];
    if (v <= 0) continue;
    const sc = v / 3 - 0.25 * Math.sqrt((i - gx) ** 2 + (j - gy) ** 2);
    if (sc > best) { best = sc; bi = i; bj = j; }
  }
  if (bi < 0) return { p: lc, d: 0 };
  return { p: [(bi * s + h2 - ox) / ppu, -(bj * s + h2 - oy) / ppu], d: (D[bj * nx + bi] / 3) * s / ppu };
}
function oceloMembrana(meta) {
  const q = OCELOS.get(meta.id);
  if (q) return q;
  OCELOS.set(meta.id, "cargando");
  (async () => {
    try {
      const r = await fetch(OUT + meta.dir + "/" + meta.tex.n);
      const bmp = await createImageBitmap(await r.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
      const cv = new OffscreenCanvas(bmp.width, bmp.height), cx = cv.getContext("2d");
      cx.drawImage(bmp, 0, 0);
      const px = cx.getImageData(0, 0, bmp.width, bmp.height).data;
      const al = new Uint8Array(bmp.width * bmp.height);
      for (let i = 0; i < al.length; i++) al[i] = px[i * 4 + 3];
      const L = oceloLocal(meta);
      const o = puntoOcelo(al, bmp.width, bmp.height, meta.origin_px[0], meta.origin_px[1], meta.ppu, L.p);
      OCELOS.set(meta.id, { p: o.p, r: o.d > 0 ? Math.min(L.r, 0.8 * o.d) : L.r });
    } catch (e) { OCELOS.set(meta.id, "error"); }
  })();
  return "cargando";
}
/** Ocelo local de una pieza: el de la membrana si ya está, si no el fijo. pend: aún se está leyendo. */
function oceloPieza(meta, usar) {
  if (!usar) return { ...oceloLocal(meta), pend: false };
  const q = oceloMembrana(meta);
  if (q === "cargando") return { ...oceloLocal(meta), pend: true };
  if (q === "error") return { ...oceloLocal(meta), pend: false };
  return { ...q, pend: false };
}
/** Ocelo (x, z, radio en el mundo) de una pieza colocada con la afín A, t; función que se evalúa al dibujar. */
function oceloAfin(meta, A, t, usar = false) {
  const det = Math.abs(A[0] * A[3] - A[1] * A[2]);
  const f = () => {
    const o = oceloPieza(meta, usar);
    return [A[0] * o.p[0] + A[1] * o.p[1] + t[0], A[2] * o.p[0] + A[3] * o.p[1] + t[1], Math.sqrt(det) * o.r];
  };
  f.pend = () => oceloPieza(meta, usar).pend;
  return f;
}
/** El material lee el ocelo al dibujarse (getter): así toma el de la membrana en cuanto se ha leído. */
function conOcelo(m, oc) {
  if (typeof oc === "function") {
    Object.defineProperty(m, "ocelo", { get: oc, enumerable: false, configurable: true });
    m.oceloPend = oc.pend;
  } else if (oc) m.ocelo = oc;
  return m;
}

// ------------------------------------------------------------------ utilidades geométricas
const rad = (d) => (d * Math.PI) / 180;
function rotM(deg) {
  const a = rad(deg), c = Math.cos(a), s = Math.sin(a);
  return [c, -s, s, c]; // fila mayor [[a,b],[c,d]]
}
const mul = (A, B) => [A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3], A[2] * B[0] + A[3] * B[2], A[2] * B[1] + A[3] * B[3]];
const apply = (A, v) => [A[0] * v[0] + A[1] * v[1], A[2] * v[0] + A[3] * v[1]];

/** Inversa traspuesta de A/sqrt|det A| en orden de columnas (para mat2 de GLSL). */
function normalMatrix(J) {
  const [a, b, c, d] = J;
  const det = a * d - b * c;
  const s = Math.sqrt(Math.abs(det)) || 1;
  const k = (det < 0 ? -1 : 1) / s;
  return [d * k, -b * k, -c * k, a * k];
}

/** Malla en rejilla sobre la textura de una pieza. map(lx, lz) -> {p:[x,z], J:[a,b,c,d]} */
function gridMesh(meta, nx, nz, map) {
  const [W, H] = meta.size;
  const ppu = meta.ppu;
  const [ox, oy] = meta.origin_px;
  const data = new Float32Array((nx + 1) * (nz + 1) * 10);
  const bounds = [1e9, 1e9, -1e9, -1e9];
  let o = 0;
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const uvx = i / nx, uvy = j / nz;
      const lx = (uvx * W - ox) / ppu, lz = -(uvy * H - oy) / ppu;
      const r = map(lx, lz);
      const nm = normalMatrix(r.J);
      data[o++] = r.p[0]; data[o++] = r.p[1];
      data[o++] = uvx; data[o++] = uvy;
      data[o++] = nm[0]; data[o++] = nm[1]; data[o++] = nm[2]; data[o++] = nm[3];
      const lc = r.loc || [lx, lz];  // las piezas envolventes con la cubierta del cuerpo usan coordenadas del cuerpo
      data[o++] = lc[0]; data[o++] = lc[1];
      bounds[0] = Math.min(bounds[0], r.p[0]); bounds[1] = Math.min(bounds[1], r.p[1]);
      bounds[2] = Math.max(bounds[2], r.p[0]); bounds[3] = Math.max(bounds[3], r.p[1]);
    }
  }
  const index = new Uint32Array(nx * nz * 6);
  let k = 0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      index[k++] = a; index[k++] = c; index[k++] = b;
      index[k++] = b; index[k++] = c; index[k++] = d;
    }
  }
  return { data, index, bounds };
}

const affineMap = (A, t) => (lx, lz) => ({ p: [A[0] * lx + A[1] * lz + t[0], A[2] * lx + A[3] * lz + t[1]], J: A });

function meshRes(meta, base = 1) {
  // resolución de la rejilla según el tamaño de la pieza en unidades
  const w = meta.size[0] / meta.ppu, h = meta.size[1] / meta.ppu;
  const nx = Math.max(2, Math.min(96, Math.round((w / 0.02) * base)));
  const nz = Math.max(2, Math.min(64, Math.round((h / 0.02) * base)));
  return [nx, nz];
}

// ------------------------------------------------------------------ adornos envolventes y apoyados
// Igual que kit/assemble.py (envolvente_map, apoyo_en): ver allí y kit/ASSET_SPEC.md. Todo se calcula en
// coordenadas del cuerpo sin deformar y después pasa por la deformación del cuerpo (D).
function outlineAt(B, side, u) {
  const c = B.contorno, us = c.u, P = c[side];
  if (u <= us[0]) return [P[0][0], P[0][1]];
  const n = us.length;
  if (u >= us[n - 1]) return [P[n - 1][0], P[n - 1][1]];
  let i = 0;
  while (i < n - 2 && us[i + 1] < u) i++;
  const t = (u - us[i]) / (us[i + 1] - us[i] || 1);
  return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t];
}
function headHBody(B) {
  const an = B.anclajes || {};
  if (an.cabeza) return an.cabeza.alto;
  const h = (an.branquia?.alto ?? (B.altura_max || 0.25) * 0.6) / 0.6;
  return an.ojo ? Math.min(h, 8.8 * an.ojo.r) : h;  // mismo tope por el ojo que llevan los cuerpos
}
export function uRef(B, ref) {
  const an = B.anclajes || {};
  let off = 0;
  if (Array.isArray(ref)) { off = +ref[1]; ref = ref[0]; }
  const hh = headHBody(B);
  const ojoU = an.ojo ? 0.5 - an.ojo.pos[0] : (B.cabeza_u ?? 0.25) * 0.4;
  let u;
  if (typeof ref === "number") u = ref;
  else if (ref === "hocico") u = 0;
  else if (ref === "boca") {
    let b = an.boca || {};
    b = b.superior || b.terminal || b;
    u = b.pos ? 0.5 - b.pos[0] : ojoU * 0.35;
  } else if (ref === "ojo") u = ojoU;
  else if (ref === "frente") u = an.frente ? 0.5 - an.frente.pos[0] : ojoU;
  else if (ref === "nuca") u = an.nuca ? 0.5 - an.nuca.pos[0] : Math.max(B.cabeza_u ?? 0.25, ojoU * 1.6);
  else if (ref === "dorsal") u = an.dorsal?.u ? an.dorsal.u[0] : uRef(B, "nuca") + 0.05;
  else throw new Error("referencia de tramo desconocida: " + ref);
  return Math.min(1, Math.max(0, u + off * hh));
}
function gaussSmooth(A, sig) {
  // A: lista de números o de pares; borde repetido (como np.pad mode="edge")
  const rad = Math.ceil(sig * 2.5), ker = [];
  let sum = 0;
  for (let i = -rad; i <= rad; i++) { const w = Math.exp(-0.5 * (i / sig) ** 2); ker.push(w); sum += w; }
  const n = A.length, pair = Array.isArray(A[0]);
  return A.map((_, i) => {
    let x = 0, z = 0;
    for (let j = -rad; j <= rad; j++) {
      const q = A[Math.min(n - 1, Math.max(0, i + j))], w = ker[j + rad] / sum;
      if (pair) { x += q[0] * w; z += q[1] * w; } else x += q * w;
    }
    return pair ? [x, z] : x;
  });
}
const interpArr = (d, arc, A) => {
  const n = arc.length;
  if (d <= arc[0]) return A[0];
  if (d >= arc[n - 1]) return A[n - 1];
  let i = 0;
  while (i < n - 2 && arc[i + 1] < d) i++;
  const t = (d - arc[i]) / (arc[i + 1] - arc[i] || 1);
  return A[i] + (A[i + 1] - A[i]) * t;
};
export const esEnvolvente = (m) => !!m?.encaje?.envolvente;
function bocaDe(B, bocaPos = "terminal") {
  const b = B.anclajes?.boca || {};
  const bo = b[bocaPos] || b.terminal || b;
  return bo.pos ? { pos: bo.pos, alto: bo.alto ?? headHBody(B) * 0.6 } : null;
}
/** Tramo [u0, u1] de la dorsal o la anal; si el cuerpo no lo declara se deduce de su `pos` (igual que assemble.tramo_aleta). */
export function tramoAleta(B, slot) {
  const a = B.anclajes?.[slot] || {};
  if (a.u) return a.u;
  if (a.pos) { const u0 = Math.min(0.85, Math.max(0.05, 0.5 - a.pos[0])); return [u0, Math.min(u0 + 0.25, 0.92)]; }
  return slot === "dorsal" ? [Math.max((B.cabeza_u ?? 0.25) + 0.1, 0.3), 0.7] : [0.62, 0.8];
}
/** map(lx, lz) -> {p, J, loc} de un adorno envolvente sobre el cuerpo B (D: deformación del cuerpo).
 *  opts: {cobertura: "capucha"|"leon", ojo_escala, boca_pos}. Las piezas de cubierta «propia» llevan en loc[1] la
 *  opacidad extra (recorte del flanco que no cabe, huecos de ojo y boca); el material las marca con maskLocal. */
export function envolventeMap(B, meta, escala = 1, D = null, opts = {}, n = 64) {
  const e = meta.encaje, ev = e.envolvente, an = B.anclajes || {};
  const lado = ev.lado || "dorsal";
  const cob = opts.cobertura || ev.cobertura || "capucha";
  const propia = (ev.cubierta || "propia") !== "cuerpo";
  const tramo = cob === "leon" ? ev.tramo_leon || ev.tramo : ev.tramo;  // «leon» baja también por la cara
  const u0 = uRef(B, tramo[0]);
  let u1 = uRef(B, tramo[1]);
  if (u1 < u0 + 0.02) u1 = Math.min(1, u0 + 0.02);
  const sc = headHBody(B) / (e.alto_ref || 0.2) * escala;
  const C = [];
  for (let i = 0; i < n; i++) C.push(outlineAt(B, lado, u0 + ((u1 - u0) * i) / (n - 1)));
  const arc = [0];
  for (let i = 1; i < n; i++) arc.push(arc[i - 1] + Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1]));
  const La = arc[n - 1];
  const [b0, b1] = e.base;
  const L = Math.hypot(b1[0] - b0[0], b1[1] - b0[1]);
  const [, z0, , z1] = meta.bbox;
  const nrm = (v) => { const l = Math.max(Math.hypot(v[0], v[1]), 1e-9); return [v[0] / l, v[1] / l]; };
  let T = C.map((_, i) => {  // np.gradient
    const a = C[Math.max(0, i - 1)], b = C[Math.min(n - 1, i + 1)], k = i === 0 || i === n - 1 ? 1 : 0.5;
    return nrm([(b[0] - a[0]) * k, (b[1] - a[1]) * k]);
  });
  const H = Math.max(z1, -z0, 1e-3) * sc;
  const sig = Math.min(n / 4, Math.max(1.2, (n * 0.3 * H) / Math.max(La, 1e-6)));
  T = gaussSmooth(T, sig).map(nrm);
  const N = T.map((t) => (lado === "dorsal" ? [t[1], -t[0]] : [-t[1], t[0]]));
  const depth = Math.max(-z0, 1e-4) * sc;
  let k = C.map(() => 1), avail = C.map(() => 1e3);
  const ojo = lado === "dorsal" ? an.ojo : null;
  const rOjo = ojo ? ojo.r * (opts.ojo_escala ?? 1) : 0;
  if (ojo) {
    const zlim = ojo.pos[1] + (cob !== "leon" ? (ev.margen_ojo ?? 1.3) * rOjo : -2.6 * rOjo);
    const raw = C.map((c, i) => (c[1] - zlim) / Math.max(N[i][1], 0.3));
    avail = gaussSmooth(raw, sig);
    k = gaussSmooth(raw.map((x) => Math.min(1, Math.max(ev.k_min ?? 0.3, x / depth))), sig);
  }
  let q = 1;
  if (propia && ojo) {
    const i0 = Math.floor(n * 0.3), i1 = Math.floor(n * 0.7) + 1;
    let m = 0;
    for (let i = i0; i < i1; i++) m += avail[i];
    q = Math.min(1, Math.max(0.6, m / (i1 - i0) / (0.6 * depth)));
  }
  const scp = sc * q;
  // «leon»: el flanco se estira (hasta 1,6) para llegar por las mejillas hasta debajo del ojo
  const estira = propia && ojo && cob === "leon" ? avail.map((a) => Math.min(1.6, Math.max(1, a / (0.85 * depth * q)))) : avail.map(() => 1);
  // «leon»: el flanco baja hacia las mejillas (dirección mezclada con la vertical), no en diagonal hacia la nuca
  const wv = cob === "leon" && ojo ? 0.65 : 0;
  const Ni = N.map((v) => nrm([v[0] * (1 - wv), v[1] * (1 - wv) + wv]));
  const NIx = Ni.map((v) => v[0]), NIz = Ni.map((v) => v[1]);
  const huecos = [];
  if (cob === "leon" && ojo) {
    huecos.push([ojo.pos[0], ojo.pos[1], 1.25 * rOjo, 0.7 * rOjo]);
    const bo = bocaDe(B, opts.boca_pos || "terminal");
    if (bo) huecos.push([bo.pos[0] - 0.15 * bo.alto, bo.pos[1], 0.3 * bo.alto, 0.12 * bo.alto]);
  }
  const cols = (j) => [C.map((c) => c[j]), T.map((t) => t[j]), N.map((v) => v[j])];
  const [Cx, Tx, Nx] = cols(0), [Cz, Tz, Nz] = cols(1);
  const ss = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  return (lx, lz) => {
    const s = (b0[0] - lx) / L, sc_ = Math.min(1, Math.max(0, s)), d = sc_ * La;
    const tx = interpArr(d, arc, Tx), tz = interpArr(d, arc, Tz), nx = interpArr(d, arc, Nx), nz = interpArr(d, arc, Nz);
    const ext = (s - sc_) * La;
    const px = interpArr(d, arc, Cx) + tx * ext, pz = interpArr(d, arc, Cz) + tz * ext;
    let h, jz, M = 1;
    if (propia) {
      // nada se aplasta: lo que no cabe se recorta con fundido; en cabezas pequeñas grosor y lóbulos bajan (q)
      const ee = lz < 0 ? interpArr(d, arc, estira) : 1;
      h = lz * scp * ee; jz = q * ee;
      const x = Math.max(-h, 0), dm = Math.max(interpArr(d, arc, avail), 1e-4);
      M = ss((dm - x) / (0.3 * dm));
    } else {
      // flanco: sin tocar hasta la mitad de lo que cabe; de ahí abajo se comprime
      const dmax = interpArr(d, arc, k) * depth, a = 0.5 * dmax, x = Math.max(-lz * sc, 0);
      const r = dmax < depth ? (dmax - a) / Math.max(depth - a, 1e-9) : 1;
      const comp = lz < 0 && x > a;
      h = comp ? -(a + (x - a) * r) : lz * sc; jz = comp ? r : 1;
    }
    const dx = h < 0 ? interpArr(d, arc, NIx) : nx, dz = h < 0 ? interpArr(d, arc, NIz) : nz;
    const q2 = [px + dx * h, pz + dz * h];
    for (const [hx, hz, r1, bd] of huecos) M *= ss((Math.hypot(q2[0] - hx, q2[1] - hz) - r1) / bd);
    const J = [-tx * La / L, dx * sc * jz, -tz * La / L, dz * sc * jz];
    const loc = propia ? [lx, M] : q2;
    if (!D) return { p: q2, J, loc, M };
    return { p: D.map(q2[0], q2[1]), J: mul(D.jac(q2[0]), J), loc, M };
  };
}
/** Adorno apoyado: punto del contorno (el más cercano a pos, o el de u) hundido, y giro según su normal. */
export function apoyoEn(B, meta, pos, sc, u = null) {
  const e = meta.encaje, ap = e.apoyo, lado = ap.lado || "dorsal";
  if (u == null) {
    let best = 1e9;
    for (let i = 0; i <= 400; i++) {
      const q = outlineAt(B, lado, i / 400), dd = Math.hypot(q[0] - pos[0], q[1] - pos[1]);
      if (dd < best) { best = dd; u = i / 400; }
    }
  }
  const q0 = outlineAt(B, lado, Math.max(0, u - 0.02)), q1 = outlineAt(B, lado, Math.min(1, u + 0.02));
  const l = Math.max(Math.hypot(q1[0] - q0[0], q1[1] - q0[1]), 1e-9), t = [(q1[0] - q0[0]) / l, (q1[1] - q0[1]) / l];
  const nr = lado === "dorsal" ? [t[1], -t[0]] : [-t[1], t[0]];
  const c = outlineAt(B, lado, u), hd = (ap.hundir ?? 0.004) * sc;
  const base = (e.crece || "+Z") === "-Z" ? -90 : 90;
  const da = ((((Math.atan2(nr[1], nr[0]) * 180) / Math.PI - base + 180) % 360) + 360) % 360 - 180;
  return { pos: [c[0] - nr[0] * hd, c[1] - nr[1] * hd], ang: (ap.orientar ?? 0.5) * da };
}

// ------------------------------------------------------------------ texturas de una pieza
export function pieceTextures(gl, meta) {
  const urls = ["n", "a", "k"].map((k) => OUT + meta.dir + "/" + meta.tex[k]);
  return () => {
    const t = urls.map((u) => gl.texture(u));
    if (t.includes("error")) return "error";
    if (t.includes(null)) return null;
    return { n: t[0], a: t[1], k: t[2] };
  };
}

// ------------------------------------------------------------------ deformación del cuerpo
function bodyDeform(B, sx, sz, hs) {
  const xh = 0.5 - (B.cabeza_u || 0.25);
  const a = xh - 0.05, b = xh + 0.05;
  const S = (x) => {
    if (x <= a) return 0;
    if (x >= b) return (b - a) * 0.5 + (x - b);
    const t = (x - a) / (b - a);
    return (b - a) * (t * t * t - (t * t * t * t) / 2);
  };
  const sm = (x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const map = (x, z) => [(x + (hs - 1) * S(x)) * sx, z * sz];
  const jac = (x) => [sx * (1 + (hs - 1) * sm(x)), 0, 0, sz];
  return { map, jac, sx, sz, hs, mapP: (p) => map(p[0], p[1]) };
}

function makeContour(B, D) {
  const c = B.contorno;
  if (!c || !c.u) return null;
  const us = c.u;
  const sides = {};
  for (const side of ["dorsal", "ventral"]) {
    const pts = c[side].map((p) => D.map(p[0], p[1]));
    sides[side] = pts;
  }
  const at = (side, u) => {
    const P = sides[side];
    u = Math.min(1, Math.max(0, u));
    let i = 0;
    while (i < us.length - 2 && us[i + 1] < u) i++;
    const t = (u - us[i]) / (us[i + 1] - us[i] || 1);
    return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t];
  };
  const tangent = (side, u, e = 0.03) => {
    const p0 = at(side, Math.max(0, u - e)), p1 = at(side, Math.min(1, u + e));
    const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
    const l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  };
  const arc = (side, u0, u1) => {
    let L = 0, prev = at(side, u0);
    for (let i = 1; i <= 24; i++) {
      const q = at(side, u0 + ((u1 - u0) * i) / 24);
      L += Math.hypot(q[0] - prev[0], q[1] - prev[1]);
      prev = q;
    }
    return L;
  };
  return { at, tangent, arc };
}

// ------------------------------------------------------------------ materiales
function matBody(look, ctx = {}) {
  const m = {
    role: 0, base: look.base, second: look.second, belly: look.belly, spec: look.spec, gloss: look.gloss, rim: 0.15,
    trans: look.trans, ribete: 0.3, dim: 1, specCol: look.specCol, emis: look.emis, irid: look.irid,
    alphaMul: look.alphaMul, pat: look.pat, patD: look.patD, patC: look.patC, seed: look.seed, uRange: [0.5, -0.5],
  };
  return look.gen ? { ...m, ...genCuerpo(look.gen, ctx, look.belly) } : m;
}
function matFin(look, dim = 1, ctx = null, info = {}) {
  const sel = look.gen && look.gen.aletaSel !== "ninguna" && info.tipo && aletaEn(look.gen.aletaSel, info.tipo);  // gen 111
  const m = {
    role: 1, base: sel ? look.gen.aletaCol : look.fin, second: look.second, belly: 0, spec: look.finSpec, gloss: 28, rim: 0.15,
    trans: look.finTrans, ribete: 0.3, dim, specCol: look.specCol, emis: look.emis * 0.6, irid: look.irid * 0.5,
    alphaMul: look.alphaMul, patD: look.patD, patC: look.patC, seed: look.seed,
  };
  if (!look.gen) return m;
  if (!ctx) return look.gen.uso === 1 ? { ...m, accCol: look.gen.accent, ribete: 0.85, ...(look.gen.modo === 4 ? { trans: 0.85 } : {}) }
    : look.gen.modo === 4 ? { ...m, trans: 0.85 } : m;  // antenas, barbillones: sin capas de aleta
  const x = genAleta(look.gen, ctx, info);
  if (look.gen.modo === 4) x.trans = Math.max(0.85, look.finTrans);
  return conOcelo({ ...m, ...x }, info.oc);
}
const MARFIL = [0.92, 0.89, 0.80];
const DURAS = new Set(["boca", "dientes", "hocico"]);
function matMouth(look, m) {
  // el tejido duro (k.B) de bocas, dientes y hocicos va en marfil, y su acento más marcado
  const dura = m && DURAS.has(m.cat);
  const x = { ...matBody(look), role: 3, belly: 0, pat: null, bellyInv: false, bellyK: 2, ...(dura ? { zoneCol: MARFIL, ribete: 0.5 } : {}) };
  if (dura && look.gen && (look.gen.uso === 1 || look.gen.uso === 3)) { x.accCol = look.gen.accent; x.ribete = 0.85; }
  return x;
}
function matEye(look, dim = 1) {
  const base = look.gen?.uso === 3 ? look.gen.accent : look.eyeBase || look.base;  // gen 99 «ojos y labios»
  return { role: 2, base, second: look.second, iris: look.iris, belly: 0, spec: 0.9, gloss: 60,
    rim: 0.05, trans: 0, ribete: 0, dim };
}

// ------------------------------------------------------------------ escena
class Scene {
  constructor(gl) {
    this.gl = gl;
    this.items = [];
    this.bounds = [1e9, 1e9, -1e9, -1e9];
    this.wave = { xn: 0.5, len: 1, amp: 0.02, waves: 0.85 };
    this.warnings = [];
    this.fx = null;  // efectos por gen de la criatura (genes 50, 51, 52, 53 y 56): {E, box, ...}; null = ninguno
  }
  /** Bioluminiscencia (gen 51) de la criatura para los halos de la vista Tanque: null o {alelo, color, luces}, con
   *  luces = [{u, v, r, col}] en coordenadas del modelo (las mismas que usa tanque.js `luces`). */
  get bio() {
    const F = this.fx;
    if (!F || !F.E.bio) return null;
    if (this._bio) return this._bio;
    const E = F.E, [cx, cz, k] = F.box, L = 1 / k, out = [], col = E.bioCol;
    const cuerpos = this.items.filter((it) => it.mat.fx?.bio[1] === 1 || it.mat.fx?.bio[1] === 5);
    const caja = (it) => it.bounds;
    const pon = (u, v, r) => out.push({ u, v, r, col });
    if (E.bio === 1 || E.bio === 2) for (const it of cuerpos) {
      const b = caja(it), n = 5, fz = E.bio === 1 ? 0.3 : 0.5;
      for (let i = 0; i < n; i++) pon(b[2] - (0.18 + 0.64 * i / (n - 1)) * (b[2] - b[0]), b[1] + fz * (b[3] - b[1]), (E.bio === 1 ? 0.012 : 0.01) * L);
    } else if (E.bio === 3) {
      const b = this.bounds;
      for (const [fx, fz] of [[0.1, 0.5], [0.5, 0.92], [0.9, 0.5], [0.5, 0.08], [0.3, 0.8], [0.7, 0.8]]) pon(b[0] + fx * (b[2] - b[0]), b[1] + fz * (b[3] - b[1]), 0.012 * L);
    } else if (E.bio === 4) {
      for (const it of this.items) { const p = it.mat.fx?.bio[1]; if (p === 2) { const b = caja(it); pon((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0.25 * Math.max(b[2] - b[0], b[3] - b[1])); }
        else if (p === 3) { const b = caja(it); pon((b[0] + b[2]) / 2, b[3] - 0.08 * (b[3] - b[1]), 0.015 * L); } }
    } else if (E.bio === 5) for (const it of cuerpos) {
      const m = it.mat, b = caja(it);
      if (m.eyeU != null) pon(b[2] - m.eyeU * (b[2] - b[0]), (b[1] + b[3]) / 2, 0.015 * L);
    }
    for (const it of this.items) if (it.mat.fx?.bio[1] === 4) { const b = caja(it); pon((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0.5 * Math.max(b[2] - b[0], b[3] - b[1])); }
    return (this._bio = { alelo: BIOLUM[E.bio], color: col, luces: out });
  }
  add(meta, map, res, mat, anim, layer, extra = {}) {
    if (this.fx && mat.role !== 2) {  // efectos por gen: la parte sale del papel de la pieza (igual que assemble.py)
      const pz = extra.pz || null;
      // una pieza `otro` de montaje pintada como aleta (extremidades, patron_en) sigue siendo «otro» para los efectos
      const esAleta = mat.role === 1 && !(pz && (pz.rol || "cuerpo") !== "aleta");
      const parte = esSenuelo(meta, pz) ? "senuelo"
        : esAleta ? ((pz ? tipoAleta(meta) : meta.cat) === "dorsal" ? "dorsal" : "aleta")
        : (pz ? (pz.rol || "cuerpo") === "cuerpo" : mat.role === 0) ? "cuerpo" : meta.cat === "adorno_luz" ? "luz" : "otro";
      const propio = !!pz && "color" in pz && !esGenRef(pz.color) && (!esAleta || this.fx.modoNulo);
      mat = conFx(mat, fxPieza(this.fx, parte, { base: mat.base, propio, vert: !!mat.bioVert }));
    }
    const g = gridMesh(meta, res[0], res[1], map);
    const tx = pieceTextures(this.gl, meta);
    const it = {
      id: meta.id, meta, layer, mat, anim,
      mesh: this.gl.mesh(g.data, g.index),
      // un ocelo que aún se está leyendo de la textura cuenta como pendiente (gen 107 «ocelo»)
      textures: mat.oceloPend ? () => (mat.oceloPend() ? null : tx()) : tx,
      bounds: g.bounds, ...extra,
    };
    const b = this.bounds;
    b[0] = Math.min(b[0], g.bounds[0]); b[1] = Math.min(b[1], g.bounds[1]);
    b[2] = Math.max(b[2], g.bounds[2]); b[3] = Math.max(b[3], g.bounds[3]);
    this.items.push(it);
    return it;
  }
  finish() {
    // acabado translúcido: canto claro y suelo de opacidad (variante BORDE del sombreador, gl.js)
    this.borde = this.items.some((it) => (it.mat.alphaMul ?? 1) < 1);
    this.items.sort((a, b) => a.layer - b.layer);
    return this;
  }
  dispose() {
    for (const it of this.items) this.gl.freeMesh(it.mesh);
    this.items = [];
  }
}

export const EXTRA_KEYS = ["hocico", "dientes", "adorno_cabeza", "adorno_cuerpo", "barbillon", "antena", "aleta_extra",
  "respiracion", "adorno_luz", "adorno_fx"];

const STILL = (anchor = [0, 0]) => ({ mode: 1, anchor });

// ------------------------------------------------------------------ pez (assemble.build)
/**
 * spec: ficha con ids de piezas y genes de forma; look: colores y acabado ya resueltos (genes.js).
 */
export function buildFish(gl, cat, spec, look) {
  const S = new Scene(gl);
  const P = cat.piezas;
  const warn = (m) => S.warnings.push(m);
  const B = P[spec.cuerpo];
  if (!B) { warn(`Falta el cuerpo ${spec.cuerpo}`); return S.finish(); }
  const an = B.anclajes || {};
  const sx = spec.alargamiento || 1, sz = spec.altura || 1, hs = spec.cabeza_escala || 1;
  const D = bodyDeform(B, sx, sz, hs);
  const C = makeContour(B, D);
  const hmax = (B.altura_max || 0.25) * sz;
  const fs = spec.fin_scale || 1;
  const kFin = Math.sqrt(hmax / 0.25) * fs;
  const headG = Math.sqrt(sx * hs * sz);
  const xn = D.map(0.5, 0)[0], xt = D.map(-0.5, 0)[0];
  S.wave = { xn, len: xn - xt, amp: 0.022 * (xn - xt), waves: 0.85 };
  S.onda = ondaPez(spec, S.wave);  // los peces baten de lado a lado: de perfil, la onda va al fondo (variante LAT)
  S.ritmo = ritmoDe(spec.cm);      // ritmo por tamaño, si la ficha trae su longitud (js/nado.js)
  // alelo del gen 64 que no es una onda lateral (raya, remo pectoral, anal ondulante…): movimiento propio por piezas
  // (js/nado.js movPez). `geo` guarda la geometría de las piezas que pueden moverse; null = pez de onda lateral
  const geo = S.onda ? null : new Map();
  // genes 103/106/107: u del ojo y caja del cuerpo para llevar el patrón a las aletas
  const ctx = { eyeU: an.ojo ? (xn - D.mapP(an.ojo.pos)[0]) / (xn - xt) : 0.1, bodyUV: [xn, xt, 0, hmax] };
  // ojo para la zona destacada y la banda ocular: en el cuerpo, coordenadas sin deformar; en las aletas, mundo
  const er = an.ojo ? an.ojo.r * (spec.ojo_escala || 1) : 0.025;
  ctx.eyeZ = [an.ojo ? an.ojo.pos[1] : 0, er, 1];
  ctx.eyeZf = [an.ojo ? D.mapP(an.ojo.pos)[1] : 0, er, 1 / (xn - xt)];
  const oc107 = look.gen?.aleta === 6;  // gen 107 «ocelo»: dentro de la membrana
  // efectos por gen (fase 2 de COLOR_GENOMA_3): sin ellos S.fx queda en null y los materiales no cambian
  if (look.gen?.fx) {
    const ids = [...(spec.extras || []), ...EXTRA_KEYS.flatMap((k) => spec[k] || [])].map((x) => (typeof x === "string" ? x : x.id));
    S.fx = { E: look.gen.fx, box: [(xn + xt) / 2, 0, 1 / (xn - xt), look.seed ?? 1], second: look.second,
      sinPatron: look.gen.p1 < 0 && look.gen.p2 < 0, senueloDorsal: !ids.some((i) => P[i] && esSenuelo(P[i])) && !(P[spec.dorsal] && esSenuelo(P[spec.dorsal])) };
  }
  const get = (slot) => {
    const id = spec[slot];
    if (!id) return null;
    const m = P[id];
    if (!m) { warn(`Falta la pieza ${id}`); return null; }
    return m;
  };

  // pares (pivote) -------------------------------------------------------------
  const paired = (m, pos, ang, dim, layer, amp, ph) => {
    const A = mul(rotM(ang), [kFin, 0, 0, kFin]);
    const t = D.map(pos[0], pos[1]);
    const it = S.add(m, affineMap(A, t), meshRes(m, 0.8), matFin(look, dim, ctx, { oc: oceloAfin(m, A, t, oc107), tipo: m.cat === "pelvica" ? "pelvica" : "pectoral" }),
      { mode: 1, anchor: t, pivot: (f) => amp * Math.sin(f.phase * S.ritmo * 1.35 + ph), flutter: [0.004 * kFin, 3, ph, 1.35] }, layer);
    if (geo) geo.set(it, geoPieza(m, { id: m.id, rol: "aleta", lado: dim < 1 ? "lejos" : "cerca" }, A, t, false, m.cat === "pelvica" ? "pelvica" : "pectoral"));
  };
  const pelv = get("pelvica"), pect = get("pectoral");
  if (pelv && an.pelvica) paired(pelv, [an.pelvica.pos[0] + 0.012, an.pelvica.pos[1] + 0.004], 0, 0.62, 1, 0.07, 2.1);
  if (pect && an.pectoral) paired(pect, [an.pectoral.pos[0] + 0.015, an.pectoral.pos[1] + 0.01], 8 + (spec.pectoral_ang || 0), 0.62, 2, 0.14, 2.6);

  // cola ---------------------------------------------------------------------
  const cola = get("cola");
  if (cola && an.caudal) {
    const [b0, b1] = cola.encaje?.base || [[0, -0.045], [0, 0.045]];
    const bl = Math.hypot(b1[0] - b0[0], b1[1] - b0[1]) || 0.09;
    const szT = (an.caudal.alto * sz) / bl;
    const sxT = Math.sqrt(szT) * Math.pow(hmax / 0.25, 0.25) * (spec.cola_largo || 1);
    const szz = szT * 0.5 + sxT * 0.5;
    const A = [sxT, 0, 0, szz];
    const t = D.map(an.caudal.pos[0] + 0.006, an.caudal.pos[1]);
    const tailLen = Math.max(0.05, (-(cola.bbox?.[0] ?? -0.3)) * sxT);
    const veil = /velo|delta|abanico|mariposa|corona|doble|bandera|lira|filament|nebulosa|cometa/.test(cola.id);
    const itc = S.add(cola, affineMap(A, t), meshRes(cola, 0.8), matFin(look, 1, ctx, { oc: oceloAfin(cola, A, t, oc107), cola: true, tipo: "caudal" }), {
      mode: 1, anchor: t,
      lat: { mode: 0, flutterDir: 2 },  // batido lateral: la caudal sigue la onda vértice a vértice y su aleteo va al fondo
      flutter: [(veil ? 0.06 : 0.035) * tailLen, (veil ? 0.7 : 0.9) / tailLen, -1.1, veil ? 0.75 : 1.0],
    }, 3);
    if (geo) geo.set(itc, geoPieza(cola, { id: cola.id, rol: "aleta" }, A, t, false, "cola"));
  } else if (cola) warn("El cuerpo no declara anclaje caudal");

  // dorsal y anal sobre el contorno -------------------------------------------
  const onOutline = (m, side, u0, u1, hscale, layer, ph) => {
    const [b0, b1] = m.encaje.base;
    const L = Math.hypot(b1[0] - b0[0], b1[1] - b0[1]) || 0.2;
    const szF = hscale * kFin;
    const Lc = C.arc(side, u0, u1);
    const sink = 0.004;
    const out = side === "dorsal" ? (T) => [T[1], -T[0]] : (T) => [-T[1], T[0]];
    // tangente más suavizada cuanto más alta es la aleta: sus radios no se cruzan en las zonas cóncavas
    const eT = Math.min(0.12, Math.max(0.03, 0.3 * Math.abs(m.bbox?.[3] ?? 0.1) * szF / (sz || 1)));
    const map = (lx, lz) => {
      const s = (lx - b0[0]) / (b1[0] - b0[0]);
      let u = u0 + s * (u1 - u0);
      let P0, T;
      if (s < 0) { T = C.tangent(side, u0, eT); P0 = C.at(side, u0); P0 = [P0[0] + T[0] * s * Lc, P0[1] + T[1] * s * Lc]; }
      else if (s > 1) { T = C.tangent(side, u1, eT); P0 = C.at(side, u1); P0 = [P0[0] + T[0] * (s - 1) * Lc, P0[1] + T[1] * (s - 1) * Lc]; }
      else { T = C.tangent(side, u, eT); P0 = C.at(side, u); }
      const N = out(T);
      // la anal se modela con radios hacia +z y se voltea: z local va hacia la normal exterior
      const h = lz * szF - sink;
      const k = Lc / L;
      return { p: [P0[0] + N[0] * h, P0[1] + N[1] * h], J: [-T[0] * k, N[0] * szF, -T[1] * k, N[1] * szF] };
    };
    const anchor = C.at(side, u0);
    const oc = () => { const o = oceloPieza(m, oc107); return [...map(o.p[0], o.p[1]).p, o.r * Math.sqrt((Lc / L) * szF)]; };
    oc.pend = () => oceloPieza(m, oc107).pend;
    const it = S.add(m, map, meshRes(m, 1), matFin(look, 1, ctx, { oc, tipo: side === "dorsal" ? "dorsal" : "anal" }),
      { mode: 0, anchor, flutter: [0.010 * szF, 2.2, ph, 1.0], flutterDir: 1 }, layer);
    if (geo) {
      // aleta sobre el contorno: su base va de u0 a u1; el rizo la recorre en sus coordenadas locales (largoLocal, altoLocal)
      const q1 = C.at(side, u1), cx = q1[0] - anchor[0], cy = q1[1] - anchor[1], lc = Math.hypot(cx, cy) || 1;
      const N = out(C.tangent(side, (u0 + u1) / 2, eT)), hz = Math.max(Math.abs(m.bbox?.[3] ?? 0.1), Math.abs(m.bbox?.[1] ?? 0), 1e-3);
      geo.set(it, { id: m.id, rol: "aleta", slot: side === "dorsal" ? "dorsal" : "anal", tipo: null, pos: anchor, dir: [N[0], N[1]], largo: lc, lejos: false,
        ejeX: [cx / lc, cy / lc], alto: hz * szF, principal: false, caja: null, padre: null, sobre: null, largoLocal: L, altoLocal: hz });
    }
  };
  const dor = get("dorsal");
  if (dor) {
    const e = dor.encaje || {};
    if (e.tipo === "base" && C) {
      let [u0, u1] = spec.dorsal_u || tramoAleta(B, "dorsal");
      if (!spec.dorsal_u && e.inicio === "nuca" && an.nuca) u0 = Math.max(0.05, 0.5 - an.nuca.pos[0]);
      onOutline(dor, "dorsal", u0, u1, spec.dorsal_alto || 1, 4, 0.4);
    } else if (e.tipo === "pivote" && an[e.slot]) {
      const ref = (an.hocico?.alto || hmax * 0.45) * sz;
      const s = (ref / (e.alto_ref || 0.2)) * (spec.dorsal_alto || 1);
      const t = D.mapP(an[e.slot].pos);
      S.add(dor, affineMap([s, 0, 0, s], t), meshRes(dor, 1), matFin(look, 1, ctx, { oc: oceloAfin(dor, [s, 0, 0, s], t, oc107), tipo: "dorsal" }), { mode: 1, anchor: t, flutter: [0.004, 2, 0, 1.2] }, e.capa === "delante" ? 14 : 4);
    } else warn(`No sé dónde colocar ${dor.id} en este cuerpo`);
  }
  const anal = get("anal");
  if (anal && C) {
    const [u0, u1] = spec.anal_u || tramoAleta(B, "anal");
    onOutline(anal, "ventral", u0, u1, spec.anal_alto || 1, 5, 1.3);
  }

  // accesorios (assemble.build: hocico, dientes, adornos, barbillones, antenas, aletas extra, respiración)
  const headH = (an.cabeza?.alto ?? (an.branquia?.alto ?? (B.altura_max || 0.25) * 0.6) / 0.6) * sz;
  const extras = [...(spec.extras || [])];
  for (const key of EXTRA_KEYS) {
    const v = spec[key];
    if (v) extras.push(...(Array.isArray(v) ? v : [v]));
  }
  const bocaPos = an.boca ? (an.boca[spec.boca_pos || "terminal"] ? spec.boca_pos || "terminal" : "terminal") : null;
  const bodyLike = { ...matBody(look, ctx), role: 3, belly: 0, pat: null, bellyInv: false, bellyK: 2 };
  const placeExtra = (x, layer) => {
    const opt = typeof x === "string" ? { id: x } : x;
    const m = P[opt.id];
    if (!m) { warn(`Falta la pieza ${opt.id}`); return; }
    const e = m.encaje || {};
    const slot = opt.slot || e.slot;
    const ref = e.alto_ref || 0.2;
    const esc = opt.escala ?? 1;
    let sc = (ref >= 0.24 ? hmax / 0.25 : headH / 0.2) * esc;
    let ang = opt.ang || 0;
    let mat = ["aleta_extra", "antena", "barbillon"].includes(m.cat) ? matFin(look) : bodyLike;
    if (m.cat === "barbillon") mat = { ...mat, base: colorBarbas(look.gen, look.base, look.belly) };  // del color del cuerpo
    if (DURAS.has(m.cat)) {
      mat = { ...mat, zoneCol: MARFIL, ribete: 0.5 };
      if (look.gen && (look.gen.uso === 1 || look.gen.uso === 3)) mat = { ...mat, accCol: look.gen.accent, ribete: 0.85 };
    }
    if (m.cat === "adorno_luz" && !S.fx?.E.bio) mat = { ...mat, glow: [0.45, 0.85, 1.0] };  // con el gen 51, la luz la pone él
    let pos;
    if (opt.pos) pos = D.mapP(opt.pos);
    else if (slot === "boca" && bocaPos && bocaDe(B, bocaPos)) {
      const bo = bocaDe(B, bocaPos);  // cuerpos con la boca sin posiciones: su propio anclaje
      pos = D.mapP(bo.pos);
      sc = (bo.alto * sz) / ref * esc;
      ang += an.boca[bocaPos] ? { superior: 28, terminal: 0, inferior: -22 }[bocaPos] : 0;
    } else if (slot === "hocico" && an.hocico) {
      pos = D.mapP(an.hocico.pos);
      sc = (an.hocico.alto * sz) / ref * esc;
    } else if (slot === "ojo" && an.ojo) pos = D.mapP(an.ojo.pos);
    else if (slot === "adiposa" && e.tipo === "base" && C) {
      const u0 = opt.u ?? an.adiposa?.u ?? 0.84;
      const q = C.at("dorsal", u0);
      pos = [q[0], q[1] - 0.004];
      sc = kFin * esc;
    } else if (an[slot]?.pos) {
      if (e.apoyo && B.contorno) { const r = apoyoEn(B, m, an[slot].pos, sc); pos = D.mapP(r.pos); ang += r.ang; }
      else pos = D.mapP(an[slot].pos);
    } else if (slot === "contorno" && C) {
      for (const u0 of opt.us || [0.35, 0.55, 0.75]) {
        let t, a = ang;
        if (e.apoyo) { const r = apoyoEn(B, m, null, sc, u0); t = D.mapP(r.pos); a += r.ang; }
        else { const q = C.at("dorsal", u0); t = [q[0], q[1] - 0.004]; }
        const A = mul(rotM(a), [sc, 0, 0, sc]);
        S.add(m, affineMap(A, t), meshRes(m, 0.6), mat, { mode: 0, anchor: t }, layer);
      }
      return;
    } else if (e.apoyo && B.contorno && ["frente", "nuca", "menton", "garganta"].includes(slot)) {  // sin ese anclaje: del contorno
      const uo = uRef(B, "ojo");
      const r = apoyoEn(B, m, null, sc, slot === "frente" || slot === "nuca" ? uRef(B, slot) : uo * (slot === "menton" ? 0.6 : 1.8));
      pos = D.mapP(r.pos); ang += r.ang;
    } else { warn(`${opt.id}: el cuerpo no tiene el anclaje «${slot}»`); return; }
    let A = mul(rotM(ang), [sc, 0, 0, sc]);
    if (opt.voltear) A = mul(A, [1, 0, 0, -1]);
    if (m.cat === "aleta_extra") mat = matFin(look, 1, ctx, { oc: oceloAfin(m, A, pos, oc107), tipo: "extra" });
    const flutter = mat.role === 1 ? [0.006 * sc, 2, 0.7, 1.1] : null;
    S.add(m, affineMap(A, pos), meshRes(m, 0.6), mat, { mode: 1, anchor: pos, flutter }, layer);
  };
  const capaDe = (x) => P[typeof x === "string" ? x : x.id]?.encaje?.capa || "delante";
  extras.forEach((x, i) => { if (capaDe(x) === "detras") placeExtra(x, 6 + i * 0.01); });

  // cuerpo -------------------------------------------------------------------
  const bodyMap = (lx, lz) => ({ p: D.map(lx, lz), J: D.jac(lx) });
  const bm = matBody(look, ctx);
  const bodyRes = [Math.round(Math.min(110, Math.max(40, 80 * sx))), Math.max(8, Math.round((B.size[1] / B.size[0]) * 80))];
  const body = S.add(B, bodyMap, bodyRes, bm, { mode: 0, anchor: [xt, 0] }, 10);
  if (geo) geo.set(body, { id: B.id, rol: "cuerpo", slot: "cuerpo", tipo: null, pos: [xt, 0], dir: [1, 0], largo: xn - xt, lejos: false, ejeX: [1, 0], alto: hmax, principal: true, caja: null, padre: null, sobre: null });
  if (look.detail) {
    const k = spec.cubierta_escala || 1;
    body.detail = { ...look.detail, nu: look.detail.nu * k, nv: look.detail.nv * k * Math.max(hmax / 0.25, 0.5) };
  }

  // adornos envolventes (capuchas, gibas, crestas): su base sigue el contorno real del cuerpo; las gibas
  // continúan la cubierta y el patrón del cuerpo (coordenadas del cuerpo en aLocal), las capuchas llevan su color
  extras.forEach((x, i) => {
    const opt = typeof x === "string" ? { id: x } : x;
    const m = P[opt.id];
    if (!esEnvolvente(m) || !B.contorno) return;
    const map = envolventeMap(B, m, opt.escala ?? 1, D, { cobertura: opt.cobertura, ojo_escala: spec.ojo_escala ?? 1, boca_pos: spec.boca_pos || "terminal" });
    const w = m.size[0] / m.ppu, h = m.size[1] / m.ppu;
    const res = [Math.max(8, Math.min(160, Math.round(w / 0.006))), Math.max(4, Math.min(100, Math.round(h / 0.006)))];
    const cuerpo = m.encaje.envolvente.cubierta === "cuerpo";
    const it = S.add(m, map, res, cuerpo ? bm : { ...bodyLike, maskLocal: true }, { mode: 0, anchor: [xt, 0] }, 10.5 + i * 0.01);
    if (cuerpo && body.detail) it.detail = body.detail;
  });

  // pélvica cercana, ojo, boca, pectoral cercana ------------------------------
  if (pelv && an.pelvica) paired(pelv, an.pelvica.pos, 0, 1, 11, 0.07, 0);
  const ojo = get("ojo");
  if (ojo && an.ojo) {
    const s = (an.ojo.r / (ojo.encaje?.radio || 0.03)) * (spec.ojo_escala || 1) * headG;
    const t = D.mapP(an.ojo.pos);
    S.add(ojo, affineMap([s, 0, 0, s], t), [4, 4], matEye(look), STILL(t), 12);
  }
  const boca = get("boca");
  if (boca && an.boca) {
    const pos = spec.boca_pos || "terminal";
    const bo = bocaDe(B, pos);
    if (bo) {
      const s = (bo.alto / (boca.encaje?.alto_ref || 0.2)) * (spec.boca_escala || 1) * headG;
      const ang = an.boca[pos] ? { superior: 28, terminal: 0, inferior: -22 }[pos] || 0 : 0;
      const t = D.mapP(bo.pos);
      S.add(boca, affineMap(mul(rotM(ang), [s, 0, 0, s]), t), meshRes(boca, 0.6), matMouth(look, boca), STILL(t), 13);
    }
  }
  extras.forEach((x, i) => { if (capaDe(x) !== "detras" && !esEnvolvente(P[typeof x === "string" ? x : x.id])) placeExtra(x, 14 + i * 0.01); });
  if (pect && an.pectoral) paired(pect, an.pectoral.pos, spec.pectoral_ang || 0, 1, 15, 0.14, 0);
  if (geo && S.bounds[0] < S.bounds[2]) {
    const mv = movPez(spec, S.items.map((it) => geo.get(it) || null), { b: S.bounds, cuerpo: [(xn + xt) / 2, 0] });
    if (mv) {
      S.mov = mv.escena; S.nado = mv.nado;
      S.items.forEach((it, i) => { if (mv.piezas[i]) it.anim.art = mv.piezas[i]; });
    }
  }
  return S.finish();
}

// ------------------------------------------------------------------ montajes (build_generic)
export function buildMontaje(gl, cat, mon, opts = {}) {
  const S = new Scene(gl);
  const col = mon.colores || {};
  // genes 46 y 45 (igual que assemble.build_generic): la pigmentación antes de los genes 96–115, el acabado al final
  const pig = pigmentoDe(col.pigmento), acab = acabadoDe(col.acabado);
  let base0 = col.base || [0.55, 0.6, 0.62], sec0 = col.second || base0.map((x) => x * 0.5), iris = col.iris || [0.85, 0.72, 0.3];
  let fin0 = col.fin || null;
  if (col.luz2 != null || col.sat2 != null) { const [h, s, l] = hslOf(sec0); sec0 = hsl(h, col.sat2 ?? s, col.luz2 ?? l); }
  if (pig !== "normal") { const q = pigmentar(pig, base0, sec0, iris); base0 = q.base; sec0 = q.second; iris = q.iris; fin0 = null; }
  const g = genomaColor({ ...col, luz2: null, sat2: null }, base0, sec0, fin0, { pig, acab });
  const Lk = acabar(acab, pig, { base: base0, second: g.second, fin: g.fin, belly: col.belly ?? 0.4, spec: col.spec ?? 0.3, gloss: 28,
    finSpec: 0.12, specCol: [1, 1, 1], emis: 0, irid: 0, alphaMul: 1, trans: col.translucent ?? 0.5, finTrans: 0.45 });
  const base = c01(Lk.base), second = c01(Lk.second), fin = c01(Lk.fin), accent = g.accent;
  const tinta = pig !== "normal" || acab !== "mate";
  // remates del motor de color (kit/COLOR_FASE5_MOTOR.md). Sin estos campos en `colores` nada cambia:
  //   extremidades  piezas `otro` que toman el color de aletas (genes 100, 101, 107, 111–113 y 99 «puntas»)
  //   patron_en     piezas que llevan el patrón (y, las que no son apéndices, el vientre): «cuerpo», ranuras o ids
  //   base_casa     base con la que se escribieron los colores fijos de las piezas: se trasladan a la base actual
  // y el `color` / `color_zona` de una pieza puede ser el nombre de un gen («fin», «second», «acento», «base») o de
  // otro campo de color de `colores` («pie», «gills»…).
  const extSel = seleccion(col.extremidades), patSel = seleccion(col.patron_en);
  // sin el campo, o cría de un cruce (sus piezas ya vienen trasladadas por planos.js `recolorear`): no se traslada
  const bcasa = esRgb3(col.base_casa) && !mon.genotipo?.recolor ? col.base_casa : null;
  const baseCruda = col.base || [0.55, 0.6, 0.62];
  const tieneFin = !!fin0;
  const colPieza = (c, aleta = false, casa = true) => {
    if (bcasa && casa) c = trasladarColor(c, bcasa, baseCruda);
    return tinta ? c01(acabarOtro(acab, pig, pigOtro(pig, c), aleta)) : c;
  };
  /** Color de aletas en una extremidad: como en las aletas, pero «como el cuerpo» (o sin `fin`) es el base. */
  const finExt = (tipo) => (g.modo == null && g.aletaSel !== "ninguna" && aletaEn(g.aletaSel, tipo) ? g.aletaCol
    : g.modo === 1 || g.modo === 2 || g.modo === 4 || ((g.modo == null || g.modo === 3 || g.modo === 5) && tieneFin) ? fin : base);
  /** `color` / `color_zona` de una pieza escrito como nombre → RGB del dibujo (ya con acabado y pigmento). */
  const refColor = (v, tipo = "extra") => {
    const n = norm(v);
    if (n === "fin" || n === "aletas") return finExt(tipo);
    if (n === "second" || n === "secundario") return second;
    if (n === "acento") return accent;
    const c = col[v] ?? col[n];
    return n !== "base" && esRgb3(c) ? colPieza(c, false, false) : base;   // otro color de la ficha (pie, gills…): un gen más
  };
  const fx = { specCol: Lk.specCol, emis: Lk.emis, irid: Lk.irid, alphaMul: Lk.alphaMul };
  const rib = typeof col.acento === "number" ? col.acento : 0.85;  // número: intensidad del ribete (formato antiguo)
  const items = [...mon.piezas].map((p, i) => ({ ...p, _i: i })).sort((a, b) => (a.capa || 0) - (b.capa || 0) || a._i - b._i);
  const lin = (p) => {
    const s = p.escala == null ? 1 : p.escala;
    const [sx, sz] = typeof s === "number" ? [s, s] : s;
    return mul(rotM(p.ang || 0), [sx, 0, 0, p.voltear ? -sz : sz]);
  };
  const esquinas = (p) => {
    const m = cat.piezas[p.id], A = lin(p), t = p.pos || [0, 0];
    const [x0, z0, x1, z1] = m.bbox || [-0.5, -0.1, 0.5, 0.1];
    return [[x0, z0], [x0, z1], [x1, z0], [x1, z1]].map((c) => { const q = apply(A, c); return [q[0] + t[0], q[1] + t[1]]; });
  };
  // cuerpo principal: u de las aletas y del ojo (igual que assemble.build_generic)
  const cuerpos = items.filter((p) => (p.rol || "cuerpo") === "cuerpo" && cat.piezas[p.id]);
  const area = (p) => { const A = lin(p), b = cat.piezas[p.id].bbox || [0, 0, 1, 1]; return Math.abs(A[0] * A[3] - A[1] * A[2]) * (b[2] - b[0]) * (b[3] - b[1]); };
  let bodyUV = null;
  if (cuerpos.length) {
    const q = esquinas(cuerpos.reduce((a, b) => (area(b) > area(a) ? b : a)));
    const xs = q.map((v) => v[0]), zs = q.map((v) => v[1]);
    bodyUV = [Math.max(...xs), Math.min(...xs), (Math.min(...zs) + Math.max(...zs)) / 2, Math.max(...zs) - Math.min(...zs)];
  }
  const ojo = items.find((p) => p.rol === "ojo");
  const ctx = { bodyUV: bodyUV || [0.5, -0.5, 0, 0.25], eyeU: 0.1 };
  if (ojo && bodyUV) ctx.eyeU = Math.min(1, Math.max(0, (bodyUV[0] - (ojo.pos || [0, 0])[0]) / (bodyUV[0] - bodyUV[1])));
  // ojo (mundo) para la zona destacada (gen 108) y la banda ocular
  const bl = bodyUV ? bodyUV[0] - bodyUV[1] : 1;
  const ezW = ojo ? (ojo.pos || [0, 0])[1] : (bodyUV ? bodyUV[2] : 0);
  let erW = 0.025 * bl;
  if (ojo && cat.piezas[ojo.id]) { const ob = cat.piezas[ojo.id].bbox || [-0.03, -0.03, 0.03, 0.03], A = lin(ojo); erW = 0.5 * (ob[2] - ob[0]) * Math.sqrt(Math.abs(A[0] * A[3] - A[1] * A[2])); }
  ctx.eyeZf = [ezW, erW / bl, 1 / bl];
  const fixUV = !bodyUV;
  // `patron_en`: qué piezas `cuerpo` siguen llevando el patrón y con qué caja se pinta en las demás (la del cuerpo; si
  // el cuerpo no lo lleva, la de la mayor pieza elegida: la concha de un caracol hace de cuerpo de su patrón)
  const patSet = patSel instanceof Set ? patSel : null;
  const patCuerpo = (p) => !patSet || patSet.has("cuerpo") || patSet.has(norm(p.id));
  const patOtro = (p, m) => {
    if (patSel == null || (p.rol || "cuerpo") !== "otro") return false;
    if (patSel === true) return !(Array.isArray(p.color) || DURAS.has(m.cat) || m.cat === "adorno_luz" || esSenuelo(m, p));
    return enSeleccion(patSel, m, p);
  };
  let patUV = null;
  if (patSet && !cuerpos.some(patCuerpo)) {
    const ps = items.filter((p) => cat.piezas[p.id] && patOtro(p, cat.piezas[p.id]));
    if (ps.length) {
      const q = esquinas(ps.reduce((a, b) => (area(b) > area(a) ? b : a)));
      const xs = q.map((v) => v[0]), zs = q.map((v) => v[1]);
      patUV = [Math.max(...xs), Math.min(...xs), (Math.min(...zs) + Math.max(...zs)) / 2, Math.max(...zs) - Math.min(...zs)];
    }
  }
  // efectos por gen (fase 2 de COLOR_GENOMA_3), por rol de pieza
  g.fx = efectosDe(col, { pig, acab, second });
  if (g.fx) {
    const b = ctx.bodyUV;
    S.fx = { E: g.fx, box: [(b[0] + b[1]) / 2, b[2], 1 / Math.max(b[0] - b[1], 1e-3), col.seed ?? 1], second,
      sinPatron: g.p1 < 0 && g.p2 < 0, modoNulo: g.modo == null,
      senueloDorsal: !items.some((p) => cat.piezas[p.id] && esSenuelo(cat.piezas[p.id], p)) };
  }
  const geo = new Map();   // pieza dibujada → su geometría para el movimiento propio (js/nado.js movMontaje)
  const principal = cuerpos.length ? cuerpos.reduce((a, b) => (area(b) > area(a) ? b : a)) : null;
  items.forEach((p, order) => {
    const m = cat.piezas[p.id];
    if (!m) { S.warnings.push(`${mon.id}: falta ${p.id}`); return; }
    const A = lin(p);
    const pos = p.pos || [0, 0];
    const dim = 1 - (p.oscurecer || 0);
    const rol = p.rol || "cuerpo";
    let mat;
    if (rol === "ojo") mat = { role: 2, base: g.uso === 3 ? accent : base, iris, second, belly: 0, spec: 0.9, gloss: 60, rim: 0.05, trans: 0, ribete: 0, dim };
    else if (rol === "aleta") {
      const tipo = tipoAleta(m);
      // gen 100 explícito manda; si no, el color propio de la pieza; si no, la aleta destacada (gen 111)
      const fb = g.modo != null ? fin : typeof p.color === "string" ? (["fin", "aletas"].includes(norm(p.color)) ? fin : refColor(p.color, tipo))
        : p.color ? colPieza(p.color, true) : g.aletaSel !== "ninguna" && aletaEn(g.aletaSel, tipo) ? g.aletaCol : fin;
      const oc = oceloAfin(m, A, pos, g.aleta === 6);
      mat = { role: 1, base: fb, second, belly: 0, spec: Lk.finSpec, gloss: 28, rim: 0.15, trans: Lk.finTrans, ribete: 0.3, dim,
        patD: col.patron_d ?? 0.5, patC: col.patron_c ?? 0.85, seed: col.seed ?? 1, ...fx, emis: Lk.emis * 0.6, irid: Lk.irid * 0.5,
        ...genAleta(g, ctx, { cola: m.cat === "cola", tipo }) };
      if (g.modo === 4) mat.trans = Math.max(0.85, Lk.finTrans);
      conOcelo(mat, oc);
    } else {
      const cuerpo = rol === "cuerpo";
      const pi = cuerpo && patCuerpo(p) && (g.p1 >= 0 || g.p2 >= 0);
      const zd = cuerpo && g.zona > 0;  // gen 108: la zona destacada se pinta en las piezas «cuerpo»
      // extremidad con el color de aletas (`extremidades` o `"color": "fin"`) y pieza que lleva el patrón (`patron_en`)
      const cref = typeof p.color === "string" ? p.color : null;
      const ext = rol === "otro" && (cref ? ["fin", "aletas"].includes(norm(cref)) : !("color" in p) && enSeleccion(extSel, m, p));
      const patx = patOtro(p, m);
      const tipo = ext || patx || cref || typeof p.color_zona === "string" ? tipoExtremidad(m) : null;
      const vientreX = patx && !ext && !APENDICES.has(slotDe(m));   // cabeza, cuello, concha: con el vientre del cuerpo
      let cz = p.color_zona;
      if (typeof cz === "string") cz = refColor(cz, tipo);   // zona de la pieza (k.B) con un gen: «acento» (espejuelo), «second»…
      else if (cz && bcasa) cz = trasladarColor(cz, bcasa, baseCruda);
      mat = {
        role: pi || zd ? 0 : 3, base: ext ? finExt(tipo) : cref ? refColor(cref, tipo) : p.color ? colPieza(p.color) : base, second,
        belly: cuerpo || vientreX ? Lk.belly : 0, spec: Lk.spec, gloss: Lk.gloss,
        rim: 0.15, trans: Lk.trans, ribete: rib, dim, ...fx,
        zoneCol: cz || (DURAS.has(m.cat) ? MARFIL : null),
        pat: pi ? [g.p1, g.p2] : null, patD: col.patron_d ?? 0.5, patC: col.patron_c ?? 0.85, seed: col.seed ?? 1,
        uRange: [m.bbox?.[2] ?? 0.5, m.bbox?.[0] ?? -0.5],
      };
      if (cuerpo) {
        const x = genCuerpo(g, ctx, Lk.belly); delete x.pat; delete x.ribete; delete x.accCol; Object.assign(mat, x);
        // ojo en las coordenadas locales de esta pieza (largos de pieza), como assemble.build_generic
        const bb = m.bbox || [-0.5, -0.1, 0.5, 0.1], sxA = Math.abs(A[0]) || 1, szA = A[3] || 1, kk = 1 / ((bb[2] - bb[0]) || 1);
        mat.eyeZ = [(ezW - pos[1]) / szA, (erW / sxA) * kk, kk * szA / sxA];
        mat.bioVert = Math.abs(A[3]) * (bb[3] - bb[1]) > 1.15 * Math.abs(A[0]) * (bb[2] - bb[0]);   // gen 51 «líneas» a lo largo del eje mayor
      }
      if (g.uso === 1 || (g.uso === 3 && DURAS.has(m.cat))) mat.accCol = accent;
      if (vientreX) { const x = genCuerpo(g, ctx, Lk.belly); for (const k of ["belly", "bellyCol", "bellyInv", "bellyK"]) if (k in x) mat[k] = x[k]; }
      if (ext || patx) {
        // capas de aleta (ext: zonas 6 y 7, gen 107, borde oscuro, puntas) y patrón del cuerpo que pasa a la pieza
        // (patx, con las zonas «todo el cuerpo»); se pintan con el papel de aleta del sombreador y el material de la pieza
        const uv = patUV || ctx.bodyUV, L = Math.max(uv[0] - uv[1], 1e-3);
        const ga = ext ? genAleta(g, ctx, { cola: tipo === "caudal", tipo }) : { finSpill: [0, 0], finPat: 0, finDark: false, tipW: 0 };
        const sp = [ga.finSpill[0] || (patx && g.z1 === 0 && g.p1 >= 0) ? 2 : 0, ga.finSpill[1] || (patx && g.z2 === 0 && !g.legacy && g.p2 >= 0) ? 2 : 0];
        if (sp[0] || sp[1] || ga.finPat || ga.finDark || ga.tipW) {
          Object.assign(mat, { role: 1, finSpill: sp, bodyUV: uv, uvPropia: !!patUV, finPat: ga.finPat, finDark: ga.finDark, accent, tipW: ga.tipW,
            pat: [g.p1, g.p2], patLegacy: g.legacy || g.p2 < 0, patAng: g.ang ?? -1, eyeU: ctx.eyeU ?? 0.1, second2: g.col2,
            eyeZ: patUV ? [ezW, erW / L, 1 / L] : ctx.eyeZf, pat2P: g.pat2P });
          if (ga.finPat === 6) conOcelo(mat, oceloAfin(m, A, pos, true));
        }
        if (ext && g.modo === 4) mat.trans = Math.max(0.85, Lk.trans);   // gen 100 «transparente»
      }
    }
    const it = S.add(m, affineMap(A, pos), meshRes(m, 0.7), mat, { mode: 0, anchor: pos }, order, { pz: p });
    if (fixUV) it.fixUV = true;
    geo.set(it, geoPieza(m, p, A, pos, p === principal));
  });
  const b = S.bounds;
  if (fixUV && b[0] < b[2]) for (const it of S.items) if (it.mat.bodyUV && !it.mat.uvPropia) it.mat.bodyUV = [b[2], b[0], (b[1] + b[3]) / 2, b[3] - b[1]];
  if (fixUV && b[0] < b[2] && S.fx) {  // sin pieza de cuerpo: la caja de los efectos es la de la criatura
    const box = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 1 / Math.max(b[2] - b[0], 1e-3), S.fx.box[3]];
    for (const it of S.items) if (it.mat.fx) it.mat.fx.box = box;
  }
  if (b[0] < b[2]) S.wave = { xn: b[2], len: Math.max(0.2, b[2] - b[0]), amp: 0.008 * (b[2] - b[0]), waves: 0.6 };
  // eje de la onda según el plano, el id y la pose (js/nado.js): null = en el plano de la pantalla, como siempre
  if (b[0] < b[2]) S.onda = ondaMontaje(mon, S.wave, bodyUV ? bodyUV[2] : (b[1] + b[3]) / 2);
  // modos con movimiento propio (aleteo, remo, caminar…): cuerpo rígido y piezas que giran en su anclaje. Números
  // fijos por escena (S.mov) y por pieza (anim.art) que gl.js sube como uniformes; null = la onda de siempre
  if (b[0] < b[2] && !S.onda) {
    const mv = movMontaje(mon, S.items.map((it) => geo.get(it) || null), { b, cuerpo: bodyUV ? [(bodyUV[0] + bodyUV[1]) / 2, bodyUV[2]] : null });
    if (mv) {
      S.mov = mv.escena; S.nado = mv.nado;
      S.items.forEach((it, i) => { if (mv.piezas[i]) it.anim.art = mv.piezas[i]; });
      // piezas hijas (anémonas en las pinzas, ojos en la cabeza): siguen el giro de su padre con uniformes fijos (art.pad)
      S.movHijas = mv.piezas.some((a) => a && a.pad);
      S.movBate = mv.piezas.some((a) => a && a.t);   // alas y aletas que baten hacia la cámara (art.t → uArt5)
    }
  }
  // ritmo por tamaño: los animales grandes baten más despacio (js/nado.js ritmoDe); un número fijo por escena
  S.ritmo = ritmoDe(cmDe(cat, mon));
  return S.finish();
}

/**
 * Geometría de una pieza colocada para el movimiento propio: ranura, anclaje, hacia dónde apunta y cuánto mide. Para
 * las piezas hijas: su caja en el mundo, el `padre` que diga el montaje y la pieza sobre la que se dibuja (`encaje.pieza`).
 */
function geoPieza(m, p, A, pos, principal, slot = null) {
  const [x0, z0, x1, z1] = m.bbox || [-0.5, -0.1, 0.5, 0.1];
  const c = apply(A, [(x0 + x1) / 2, (z0 + z1) / 2]), lc = Math.hypot(c[0], c[1]);
  let largo = 0;
  const caja = [Infinity, Infinity, -Infinity, -Infinity];
  for (const q of [[x0, z0], [x0, z1], [x1, z0], [x1, z1]]) {
    const v = apply(A, q); largo = Math.max(largo, Math.hypot(v[0], v[1]));
    caja[0] = Math.min(caja[0], pos[0] + v[0]); caja[1] = Math.min(caja[1], pos[1] + v[1]); caja[2] = Math.max(caja[2], pos[0] + v[0]); caja[3] = Math.max(caja[3], pos[1] + v[1]);
  }
  const ex = apply(A, [1, 0]), le = Math.hypot(ex[0], ex[1]) || 1, ez = apply(A, [0, 1]);
  return {
    id: p.id, rol: p.rol || "cuerpo", slot: slot || m.encaje?.slot || (m.cat === "cuerpo" ? "cuerpo" : m.cat), tipo: slot ? null : m.encaje?.tipo || null,
    pos, dir: lc > 1e-4 ? [c[0] / lc, c[1] / lc] : [0, 0], largo, lejos: p.lado === "lejos" || (p.lado == null && (p.oscurecer || 0) > 0.2),
    ejeX: [ex[0] / le, ex[1] / le], alto: Math.hypot(ez[0], ez[1]) * Math.max(Math.abs(z0), Math.abs(z1)), principal,
    caja, padre: p.padre || null, sobre: m.encaje?.pieza || null,
  };
}

// ------------------------------------------------------------------ pieza suelta
const FIN_CATS = new Set(["cola", "dorsal", "anal", "pectoral", "pelvica", "aleta_extra"]);
export function buildPiece(gl, cat, id, look) {
  const S = new Scene(gl);
  const m = cat.piezas[id];
  if (!m) { S.warnings.push(`Falta ${id}`); return S.finish(); }
  let mat;
  if (m.cat === "ojo") mat = matEye(look);
  else if (FIN_CATS.has(m.cat)) mat = matFin(look);
  else if (m.cat === "cuerpo") mat = { ...matBody(look), pat: m.plano === "pez" ? look.pat : null };
  else mat = matMouth(look, m);
  S.add(m, affineMap([1, 0, 0, 1], [0, 0]), meshRes(m, 0.7), mat, { mode: 0, anchor: [0, 0] }, 0);
  if (m.cat === "cuerpo" && look.detail) S.items[0].detail = look.detail;
  const b = S.bounds;
  S.wave = { xn: b[2], len: Math.max(0.1, b[2] - b[0]), amp: 0, waves: 0.8 };
  return S.finish();
}
