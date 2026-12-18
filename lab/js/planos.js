// Forma heredable en los planos que no son «pez»: del genotipo de forma a un MONTAJE normal.
// Port fiel de kit/montar_plano.py (diseño en kit/FORMA_PLANOS.md, sección «Integración en el Laboratorio»): mismas
// funciones, mismos nombres y mismas reglas. No depende del navegador ni de los demás módulos del Laboratorio: lo usa
// la vista Cruce (js/cruce.js) y lo ejecuta Node en la prueba de igualdad (lab/planos_prueba.mjs).
//
// Datos (los copia `kit/catalogo.py` a `out/planos/`, ver kit/tools/planos_lab.py); se piden cuando hacen falta:
//   _indice.json     qué familia tiene cada montaje (y el grupo, las poses y el peso de cada familia)
//   _piezas.json     geometría de cada pieza: eje, alcance, ancho, radial, area, vista
//   _perfiles.json   perfil de cada cuerpo: c, cov, area, caja, poly
//   <familia>.json   ranuras, cuerpos con sus plantillas por especie y pose, alelos, individuos (38 familias)
//   pez.json         la familia «pez» de cada ficha de pez (un pez entra en una quimera como montaje aproximado)
//
// Unidades y ejes del kit: x hacia la cabeza, z arriba, ángulos en grados, antihorario. Una matriz 2×2 es [a, b, c, d]
// (filas [a, b] y [c, d]).

export const H_TALLA = 0.7;          // cuánto manda el gen (1) frente a la proporción propia del cuerpo (0) en la talla de una pieza
export const LIM_K = [0.7, 1.45];    // límites de los genes continuos de talla
export const TANQUE_SIN_REGLAS = "F3";

// ------------------------------------------------------------------ aritmética como la de Python
const RAD = Math.PI / 180, DEG = 180 / Math.PI;
const clip = (v, a, b) => Math.min(b, Math.max(a, v));
/** `round(x, n)` de Python: al más cercano y, en un empate exacto, al par. */
export function red(x, n) {
  if (!Number.isFinite(x)) return x;
  const f = 10 ** n, y = x * f;
  if (Math.abs(Math.abs(y - Math.trunc(y)) - 0.5) < 1e-6) {   // cerca de un empate: se decide con el desarrollo decimal exacto
    const s = Math.abs(x).toFixed(n + 25), dot = s.indexOf(".");
    const cola = s.slice(dot + 1 + n), medio = "5" + "0".repeat(24);
    let k = BigInt(s.slice(0, dot + 1 + n).replace(".", ""));
    if (cola > medio || (cola === medio && k % 2n)) k += 1n;
    return (Number(k) * Math.sign(x)) / f;
  }
  return Math.round(y) / f;
}
/** `int(round(x))` de Python (empates al par). */
export function redE(x) {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}
const r2 = (x) => red(x, 2), r3 = (x) => red(x, 3), r4 = (x) => red(x, 4);
const pymod = (a, m) => { const r = a % m; return r < 0 ? r + m : r; };
export const wrap = (a) => pymod(a + 180.0, 360.0) - 180.0;
const esc2 = (s) => (typeof s === "number" ? [s, s] : [s[0], s[1]]);
const esNum = (v) => typeof v === "number" && Number.isFinite(v);
const copia = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));
function mediana(v) {
  const s = [...v].sort((a, b) => a - b), n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}
const media = (v) => v.reduce((a, b) => a + b, 0) / v.length;
/** `np.interp`: lineal, con los extremos sostenidos. */
function interp(x, xp, fp) {
  const n = xp.length;
  if (x <= xp[0]) return fp[0];
  if (x >= xp[n - 1]) return fp[n - 1];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xp[m] <= x) lo = m; else hi = m; }
  return fp[lo] + (fp[hi] - fp[lo]) * ((x - xp[lo]) / (xp[hi] - xp[lo]));
}
// matrices 2×2
const mmul = (A, B) => [A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3], A[2] * B[0] + A[3] * B[2], A[2] * B[1] + A[3] * B[3]];
const mvec = (A, v) => [A[0] * v[0] + A[1] * v[1], A[2] * v[0] + A[3] * v[1]];
const mdet = (A) => A[0] * A[3] - A[1] * A[2];
const minv = (A) => { const d = mdet(A); return [A[3] / d, -A[1] / d, -A[2] / d, A[0] / d]; };
const mT = (A) => [A[0], A[2], A[1], A[3]];
const mesc = (A, k) => A.map((x) => x * k);

/** Afín 2×2 de una colocación: R(ang) · diag(sx, sz') con sz' = −sz si `voltear` (la de assemble.build_generic). */
export function lin(p) {
  const [sx, sz0] = esc2(p.escala ?? 1.0);
  const a = (p.ang ?? 0.0) * RAD, c = Math.cos(a), s = Math.sin(a), sz = p.voltear ? -sz0 : sz0;
  return [c * sx, -s * sz, s * sx, c * sz];
}
/** Factor de escala lineal de una colocación (media geométrica de |sx| y |sz|). */
export const talla = (p) => Math.sqrt(Math.abs(mdet(lin(p))));
/** Afín 2×2 (giro, escala y quizá reflejo) → [ang, [sx, sz], voltear]. */
export function desdeMatriz(L) {
  const sx = Math.hypot(L[0], L[2]);
  const sz = mdet(L) / Math.max(sx, 1e-9);
  return [r2(Math.atan2(L[2], L[0]) * DEG), [r4(sx), r4(Math.abs(sz))], sz < 0];
}
const signoInst = (inst) => { const [sx, sz] = esc2(inst.escala ?? 1.0); return [sx < 0 ? -1 : 1, (sz < 0) !== !!inst.voltear ? -1 : 1]; };
/** Ángulo con el que el eje de la pieza (geometría g), con esos signos de escala, apunta a dirMundo. */
function angEje(dirMundo, g, signo) {
  const e = g.eje * RAD;
  return wrap(dirMundo - Math.atan2(signo[1] * Math.sin(e), signo[0] * Math.cos(e)) * DEG);
}
const mediaAng = (v) => Math.atan2(v.reduce((a, x) => a + Math.sin(x * RAD), 0), v.reduce((a, x) => a + Math.cos(x * RAD), 0)) * DEG;
function grupos(lst) {
  const g = new Map();
  for (const i of lst) { if (!g.has(i.lado)) g.set(i.lado, []); g.get(i.lado).push(i); }
  return g;
}
const difVista = (a, b) => Math.max(Math.abs((a?.[0] ?? 0) - (b?.[0] ?? 0)), Math.abs((a?.[1] ?? 0) - (b?.[1] ?? 0)));
/** Caja (x0, z0, x1, z1) de una pieza colocada. */
function cajaMundo(K, p) {
  const [x0, z0, x1, z1] = K.piezas[p.id ?? p.pieza].bbox;
  const A = lin(p), t = p.pos || [0, 0];
  const q = [[x0, z0], [x0, z1], [x1, z0], [x1, z1]].map((c) => { const v = mvec(A, c); return [v[0] + t[0], v[1] + t[1]]; });
  return [Math.min(...q.map((v) => v[0])), Math.min(...q.map((v) => v[1])), Math.max(...q.map((v) => v[0])), Math.max(...q.map((v) => v[1]))];
}

// ------------------------------------------------------------------ azar con semilla
/** Generador con semilla (mulberry32): `random()`, `choice(lista)`, `gauss(media, desviación)`. */
export function azar(semilla = 1, serie = 0) {
  // `serie` da generadores independientes para la misma semilla (una cría de la camada cada uno)
  let a = ((Math.imul(semilla | 0, 0x9E3779B1) ^ Math.imul((serie | 0) + 1, 0x85EBCA6B)) >>> 0) || 1;
  if (!serie) a = (semilla >>> 0) || 1;
  const random = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    random,
    choice: (l) => l[Math.floor(random() * l.length)],
    gauss: (mu = 0, sigma = 1) => mu + sigma * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()),
  };
}

// ------------------------------------------------------------------ datos cargados
/** Colores de una ficha de pez con el formato del bloque `colores` (montar_plano.colores_de_pez). */
export function coloresDePez(e) {
  const o = {};
  for (const k of ["base", "second", "fin", "iris", "belly", "spec", "patron", "patron_d", "patron_c", "seed", "acento", "acento_uso",
    "aletas_modo", "vientre_modo", "patron_zona", "patron2", "acabado", "pigmento"]) if (k in e) o[k] = e[k];
  return o;
}
const ES_PEZ = (e) => !!(e && e.cuerpo && !e.montaje);

/**
 * Piezas, fichas, montajes y planos cargados (el `Kit` de montar_plano.py).
 * ctx: {piezas: {id: meta}, montajes: {id: montaje}, especies: [ficha], leer: (nombre) => Promise<json>}
 * `leer("ave.json")` devuelve el JSON de `out/planos/ave.json`. Las familias se cargan con `await K.preparar(...)`; a
 * partir de ahí todo es síncrono.
 */
export class Kit {
  constructor({ piezas = {}, montajes = {}, especies = [], leer }) {
    this.piezas = piezas; this.montajes = montajes; this.especies = especies; this.leer = leer;
    this.ficha = Object.fromEntries(especies.map((e) => [e.id, e]));
    this._planos = {}; this._geo = null; this._perf = null; this._indice = null; this._peces = null; this._pend = {};
    this.bytes = 0;   // lo descargado hasta ahora (para el informe de la vista)
  }
  _una(nombre) { return (this._pend[nombre] ||= this.leer(nombre)); }
  /** Índice, geometría de piezas y perfiles de cuerpos: una vez. */
  async base() {
    if (this._indice) return this;
    const [i, g, p] = await Promise.all([this._una("_indice.json"), this._una("_piezas.json"), this._una("_perfiles.json")]);
    this._indice = i; this._geo = g; this._perf = p;
    return this;
  }
  get indice() { return this._indice; }
  /** Carga (una vez) las familias de esas especies o ids de familia. */
  async preparar(...ids) {
    await this.base();
    await Promise.all(ids.filter(Boolean).map((x) => this.cargar(this._indice.familias[x] || String(x).startsWith("pez:") ? x : this.familiaDe(x))));
    return this;
  }
  async cargar(fam) {
    if (!fam || this._planos[fam]) return this._planos[fam] || null;
    await this.base();
    if (fam.startsWith("pez:")) {
      this._peces ||= await this._una("pez.json");
      const P = this._peces[fam.slice(4)];
      if (!P) throw new Error(`no hay familia de pez para «${fam.slice(4)}»`);
      return (this._planos[fam] = this._anotar(P));
    }
    const P = await this._una(fam + ".json");
    return (this._planos[fam] = this._anotar(P));
  }
  /** Lo que `Kit.plano()` añade al cargar: `sigma_casa` de cada alelo y la pose de cada plantilla. */
  _anotar(P) {
    if (P._anotado) return P;
    const sig = {};
    for (const C of Object.values(P.cuerpos)) for (const Pp of Object.values(C.poses)) sig[Pp.pieza] = Pp.sigma ?? 1.0;
    for (const als of Object.values(P.alelos)) for (const A of Object.values(als)) A.sigma_casa = sig[A.cuerpo_casa] ?? 1.0;
    for (const C of Object.values(P.cuerpos)) for (const Ps of [...Object.values(C.plantillas || {}), C.poses])
      for (const [nombre, Pp] of Object.entries(Ps)) Pp.pose = nombre;
    Object.defineProperty(P, "_anotado", { value: true });
    return P;
  }
  plano(fam) {
    const P = this._planos[fam];
    if (!P) throw new Error(`la familia «${fam}» no está cargada (await K.preparar)`);
    return P;
  }
  geo(pid) {
    const g = this._geo[pid];
    if (!g) throw new Error(`sin geometría para la pieza «${pid}» (out/planos/_piezas.json)`);
    return g;
  }
  perfil(pid) {
    const p = this._perf[pid];
    if (!p) throw new Error(`sin perfil para el cuerpo «${pid}» (out/planos/_perfiles.json)`);
    return p;
  }
  /** Id de ficha o de montaje (`m:<id>` fuerza el montaje) → [ficha | null, id de montaje | null]. */
  _ids(sid) {
    if (sid.startsWith("m:")) return [null, sid.slice(2)];
    const e = this.ficha[sid] || null;
    return [e, e ? e.montaje || null : (sid in this.montajes ? sid : null)];
  }
  /** Familia de forma de una especie («pez:<id>» para un pez), o null si no es separable. Necesita `base()`. */
  familiaDe(sid) {
    const [e, mid] = this._ids(sid);
    if (e && !mid) return ES_PEZ(e) ? "pez:" + e.id : null;
    return (mid && this._indice.montaje[mid]) || null;
  }
  /** Por qué una especie no admite alelos (pose fundida, sin plantilla…), o null si los admite. */
  motivo(sid) {
    const [e, mid] = this._ids(sid);
    if (e && !mid) return ES_PEZ(e) ? null : "la ficha no tiene cuerpo de pez ni montaje";
    if (!mid || !(mid in this.montajes)) return `no hay ficha ni montaje «${sid}»`;
    if (this._indice.montaje[mid]) return null;
    return `«${mid}» no es separable: ${this._indice.omitidos[mid]?.[1] || "sin plantilla"}`;
  }
  /** [familia, id de individuo, colores] de una especie: id de ficha o de montaje. */
  individuo(sid) {
    const [e, mid] = this._ids(sid);
    if (!e && !(mid in this.montajes)) throw new Error(`no hay ficha ni montaje «${sid}»`);
    if (!mid) return ["pez:" + sid, "pez__" + sid, coloresDePez(e)];
    const m = this.montajes[mid], fam = this._indice.montaje[mid];
    const col = { ...(m.colores || {}), ...(e ? e.colores || {} : {}) };
    if (!fam || !(mid in this.plano(fam).individuos)) throw new Error(this.motivo(sid) || `«${mid}» no es separable`);
    return [fam, mid, col];
  }
  genotipo(sid) {
    const [fam, mid, col] = this.individuo(sid);
    const ind = this.plano(fam).individuos[mid];
    return { plano: fam, cuerpo: ind.cuerpo, alelos: { ...ind.alelos }, n: { ...ind.n }, k: { ...(ind.k || {}) }, cuerpo_k: [1.0, 1.0],
      injertos: [], colores: col, de: [sid], plantilla: mid, bases: Array.isArray(col.base) ? { [mid]: col.base } : {} };
  }
  /** `colores.base` de un montaje (o del pez convertido en montaje). */
  baseDe(mid) {
    if (mid in this.montajes) return this.montajes[mid].colores?.base;
    if (mid.startsWith("pez__")) return this.ficha[mid.slice(5)]?.base;
    return undefined;
  }
}

let kitUnico = null;
/** El Kit que comparten las vistas del Laboratorio (Cruce y Catálogo): uno por catálogo, lee `out/planos/` con fetch. */
export function kitDe(cat, base = "../out/planos/") {
  if (!kitUnico || kitUnico.cat !== cat) {
    kitUnico = new Kit({ piezas: cat.piezas, montajes: cat.montajes, especies: cat.especies,
      leer: async (n) => { const r = await fetch(base + n); if (!r.ok) throw new Error(`${base}${n}: ${r.status} ${r.statusText}`); return r.json(); } });
    kitUnico.cat = cat;
  }
  return kitUnico;
}

// ------------------------------------------------------------------ del genotipo al montaje
const CLONA = ["pos", "ang", "escala", "capa", "voltear", "oscurecer", "color", "color_zona", "rol"];
function clona(inst, cambios = null) {
  const p = {};
  for (const k of CLONA) if (k in inst) p[k] = copia(inst[k]);
  p.id = inst.pieza;
  if (cambios) Object.assign(p, cambios);
  if (!("rol" in p)) p.rol = p.id.split("_").includes("ojo") ? "ojo" : "otro";
  return p;
}

/** Quita o añade repeticiones de una ranura repartiéndolas por lados (interpola entre vecinas al añadir). */
export function ajustarN(insts, n) {
  if (n == null || n === insts.length || !insts.length) return insts;
  const gs = [...grupos(insts).values()], tot = insts.length, out = [];
  let resto = n;
  gs.forEach((g, j) => {
    let q = j === gs.length - 1 ? resto : redE((n * g.length) / tot);
    q = Math.max(0, Math.min(q, resto));
    resto -= q;
    if (q <= g.length) {
      const idx = q > 1 ? Array.from({ length: q }, (_, i) => redE((i * (g.length - 1)) / Math.max(q - 1, 1))) : q ? [Math.floor(g.length / 2)] : [];
      for (const i of new Set(idx)) out.push(g[i]);
    } else {
      const g2 = [...g];
      while (g2.length < q) {   // parte por la mitad el hueco más ancho
        if (g2.length === 1) { const b = copia(g2[0]); b.ang = (b.ang ?? 0) + 14; g2.push(b); continue; }
        let i = 0, mejor = -Infinity;
        for (let t = 0; t < g2.length - 1; t++) {
          const d = Math.hypot(g2[t].pos[0] - g2[t + 1].pos[0], g2[t].pos[1] - g2[t + 1].pos[1]) + Math.abs(wrap(g2[t].ang - g2[t + 1].ang)) / 200;
          if (d > mejor) { mejor = d; i = t; }
        }
        const a = g2[i], b = g2[i + 1], m = copia(a);
        m.pos = [r4((a.pos[0] + b.pos[0]) / 2), r4((a.pos[1] + b.pos[1]) / 2)];
        m.ang = r2(a.ang + wrap(b.ang - a.ang) / 2);
        m.largo = (a.largo + b.largo) / 2;
        g2.splice(i + 1, 0, m);
      }
      out.push(...g2);
    }
  });
  return out;
}

// una familia vista de frente en su pose principal (cangrejos) se ve de perfil en otra: el lado derecho de la vista
// frontal es el cercano de la de perfil, y el izquierdo el lejano
const LADO_EQ = { cerca: "der", lejos: "izq", der: "cerca", izq: "lejos" };

/** El cuerpo de esta plantilla se ve de frente (pares reflejados a izquierda y derecha) y no de perfil. */
export const esFrontal = (P, T) => P.simetria === "espejo_x" && (P.poses_frontales ?? ["frente"]).includes(T.pose ?? "frente");

/** Entrada del juego de piezas del alelo que corresponde a la repetición j de m en ese lado (por orden). */
function deCasa(casa, lado, j, m) {
  let g = casa.filter((c) => c.lado === lado);
  if (!g.length) g = casa.filter((c) => c.lado === LADO_EQ[lado]);
  if (!g.length) g = casa;
  return g.length > 1 ? g[redE((j * (g.length - 1)) / Math.max(m - 1, 1))] : g[0];
}
/** `lista.index(x)` de Python: la primera entrada IGUAL (no la misma). */
function indiceIgual(lista, x) {
  const s = JSON.stringify(x);
  for (let i = 0; i < lista.length; i++) if (lista[i] === x || JSON.stringify(lista[i]) === s) return i;
  return -1;
}
function poseDePieza(P, pid) {
  for (const C of Object.values(P.cuerpos)) for (const Pp of Object.values(C.poses)) if (Pp.pieza === pid) return Pp;
  throw new Error(`ningún cuerpo de «${P.plano}» usa la pieza ${pid}`);
}
const conColor = (p, c) => { for (const q of ["color", "color_zona"]) if (q in c) p[q] = c[q]; return p; };

// tope de área de una pieza transferida o injertada, en fracción del área del cuerpo que la recibe
const TOPE_AREA = { pinza: 0.30, aleta_extra: 0.16, concha: 1.2, brazos: 1.5, cola: 0.9, antena: 1.5 };
function tope(K, pid, s, tipo, areaCuerpo) {
  const a = K.geo(pid).area ?? 0.0;
  const lim = (TOPE_AREA[tipo] ?? 0.6) * areaCuerpo;
  return a * s * s <= lim || a <= 0 ? s : Math.sqrt(lim / a);
}

/** Coloca el alelo A en la ranura r del cuerpo-pose T (mismo plano: vale la convención de ángulos del plano). */
export function colocar(K, P, T, r, A, n, k, nativo, pose) {
  let insts = T.anclajes[r];
  const R = P.ranuras[r];
  const med = R.largo_mediano, sig = T.sigma ?? 1.0;
  if (nativo && (n == null || n === insts.length) && Math.abs(k - 1.0) < 1e-6) return insts.map((i) => clona(i));   // la especie tal cual
  const eN = mediana(insts.map((i) => i.largo)) / (med * sig);
  const eQ = A.expresividad * k;
  const f = !nativo ? clip(eQ / Math.max(eN, 1e-6), 0.45, 2.4) ** H_TALLA : k;
  const casa = A.casa;
  const natHaz = insts.length <= 2 && R.gen_n === 9;
  const cb = T.colocacion.capa ?? 10;
  if (A.haz && !natHaz) {   // el alelo es la corona entera en una pieza: va al centro de la corona
    const pos = [r4(media(insts.map((i) => i.pos[0]))), r4(media(insts.map((i) => i.pos[1])))];
    const d = mediaAng(insts.map((i) => i.dir ?? i.ang));
    const L = mediana(insts.map((i) => i.largo)) * 1.25;
    const dc = mediaAng(casa.map((x) => x.dir ?? x.ang));
    return casa.map((c) => {
      const g = K.geo(c.pieza);
      const s = (L / Math.max(g.alcance, 1e-6)) * 0.8 * k;
      const p = { id: c.pieza, pos: pos.slice(), ang: r2(wrap(c.ang + d - dc)), escala: [r4(c.signo[0] * s), r4(s)], capa: cb + c.capa, rol: c.rol ?? "otro" };
      if (c.signo[1] < 0) p.voltear = true;
      return conColor(p, c);
    });
  }
  if (natHaz && !A.haz && casa.length > 2) {   // al revés: brazos sueltos donde el cuerpo ancla un haz
    const base = insts[0];
    const d = mediaAng(insts.map((i) => i.dir ?? i.ang));
    const dc = mediaAng(casa.map((x) => x.dir ?? x.ang));
    const Lc = mediana(casa.map((x) => x.largo));
    const Tc = poseDePieza(P, A.cuerpo_casa);
    const s0 = ((base.largo * 1.15) / Math.max(Lc, 1e-6)) ** 0.4 * (T.talla / Math.max(Tc.talla, 1e-6)) ** 0.6;
    const lst = ajustarN(casa.map((c) => ({ ...c, pos: [0, 0] })), n && n > 2 ? n : null);
    // el abanico de casa puede ser muy cerrado (calamar): se abre hasta ±32° y las piezas más largas (tentáculos)
    // no pasan de 1,6 veces la mediana, para que no salga un haz estrecho y larguísimo
    const dev = lst.map((c) => wrap((c.dir ?? c.ang) - dc));
    const mx = Math.max(Math.max(...dev.map(Math.abs)), 1e-3);
    const ab = Math.max(1.0, 32.0 / mx);
    const gH = K.geo(base.pieza);
    const ancho = (gH.ancho ?? 0.0) * talla(base) * 0.5;
    const dn = [-Math.sin(d * RAD), Math.cos(d * RAD)];
    return lst.map((c, j) => {
      const g = K.geo(c.pieza);
      const s = ((s0 * Math.min(c.largo, 1.6 * Lc)) / Math.max(g.alcance, 1e-6)) * k;
      const w = ancho * (dev[j] / mx) * 0.5;
      const p = { id: c.pieza, pos: [r4(base.pos[0] + dn[0] * w), r4(base.pos[1] + dn[1] * w)], ang: r2(wrap(c.ang + d - dc + dev[j] * (ab - 1.0))),
        escala: [r4(c.signo[0] * s), r4(s)], capa: cb + (c.capa ? c.capa : 1), rol: c.rol ?? "otro" };
      if (c.signo[1] < 0) p.voltear = true;
      return conColor(p, c);
    });
  }
  insts = ajustarN(insts, n);
  const pp = pose != null ? A.por_pose?.[pose] : null;
  const out = [], cuenta = {}, tam = {};
  for (const [l, g] of grupos(insts)) tam[l] = g.length;
  const suf = pose != null ? P.sufijo_pose?.[pose] : null;
  for (const inst of insts) {
    const j = cuenta[inst.lado] ?? 0;
    cuenta[inst.lado] = j + 1;
    const c = deCasa(casa, inst.lado, j, tam[inst.lado]);
    let pid = c.pieza;
    const gN = K.geo(inst.pieza);
    const idxCasa = indiceIgual(casa, c);
    let cands = [pid];
    if (pp) cands.push(pp[Math.min(A.piezas.indexOf(pid), pp.length - 1)]);
    if (!gN.radial) {
      const clave = (q) => (!K.geo(q).radial ? Math.abs(wrap(K.geo(q).eje - gN.eje)) : 0);
      cands = cands.map((q, i) => [clave(q), i, q]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
    }
    pid = cands[0];
    if (suf) {   // versión de la pieza para esta pose y este lado, por nombre
      const v = c.pieza + suf.replace("{lado}", inst.lado);
      if (v in K.piezas) pid = v;
    }
    const gQ = K.geo(pid);
    if (!(gQ.radial || gN.radial) && difVista(gQ.vista, gN.vista) > 15) {
      const q = clona(inst);   // pieza modelada para otra vista que la de este cuerpo: aquí el alelo queda latente
      q._casa = idxCasa; q._nativa = true;
      out.push(q);
      continue;
    }
    const p = clona(inst, { id: pid });
    let s = (inst.largo / Math.max(gQ.alcance, 1e-6)) * f;   // talla absoluta: la del anclaje, corregida por el gen
    if (pid === c.pieza && !nativo) {   // sin deformar la pieza: como mucho ×1,25 de su talla de casa a igual cuerpo
      const s0 = (((c.largo / Math.max(gQ.alcance, 1e-6)) * sig) / Math.max(A.sigma_casa ?? 1.0, 1e-6)) * k;
      s = clip(s, 0.75 * s0, 1.25 * s0);
    }
    if (pid !== inst.pieza && gN.area && gQ.area) {
      // tope de bulto: la pieza no ocupa más de 1,5 veces el área de la que sustituye; las pinzas, además, no más
      // del 30 % del área del cuerpo
      s = Math.min(s, Math.sqrt((1.5 * gN.area * talla(inst) ** 2) / gQ.area));
      if (R.tipo === "pinza") s = Math.min(s, Math.sqrt((TOPE_AREA.pinza * T.talla ** 2) / gQ.area));
    }
    const [sx, sz] = esc2(inst.escala ?? 1.0);
    const t = Math.sqrt(Math.abs(sx * sz)) || 1.0;
    p.escala = [r4((sx / t) * s), r4((sz / t) * s)];
    if (!(gN.radial || gQ.radial) && Math.abs(wrap(gQ.eje - gN.eje)) > 60) p.ang = r2(angEje(inst.dir, gQ, signoInst(inst)));   // otra convención: se alinea por el eje
    if (pid !== inst.pieza) {   // el color propio viaja con la pieza (pinza clara del violinista, pico amarillo…)
      for (const q of ["color", "color_zona"]) { delete p[q]; if (q in c) p[q] = c[q]; }
      if ("rol" in c) p.rol = c.rol;
    }
    p._casa = idxCasa;
    out.push(p);
  }
  return out;
}

// ---- marco del cuerpo: eje cola→cabeza, lado dorsal y perfil, para crear anclajes
/**
 * Grosor real de la silueta en la sección `s` del eje: suma de los tramos interiores de la recta perpendicular (un
 * cuello en S que cruza dos veces la sección cuenta dos veces su grosor, no el hueco entre las dos pasadas).
 */
function cuerda(sp, tp, s) {
  const cortes = [], n = sp.length;
  for (let i = 0; i < n; i++) {
    const s0 = sp[i], s1 = sp[(i + 1) % n];
    if ((s0 > s) !== (s1 > s)) { const t0 = tp[i], t1 = tp[(i + 1) % n]; cortes.push(t0 + ((s - s0) * (t1 - t0)) / (s1 - s0)); }
  }
  cortes.sort((a, b) => a - b);
  let g = 0.0;
  for (let i = 0; i < cortes.length - 1; i += 2) g += cortes[i + 1] - cortes[i];
  return g;
}
/**
 * Marco de un cuerpo colocado: centro, eje cola→cabeza (e1), lado dorsal (e2), largo, alto, `punto(u, f)` y `coords(pos)`.
 * Solo usa el perfil precalculado del cuerpo (_perfiles.json) y su colocación.
 * `colas` (lista de posiciones de los anclajes de cola propios del cuerpo, o lista vacía) activa el eje afinado que usan
 * los injertos: si el cuerpo declara cola y ojos y su recta se aparta más de 25° del eje mayor de la silueta, manda la
 * recta cola→ojos; y un cuerpo redondeado, o erguido y sin ojos, toma como eje su propia horizontal, hacia el lado de
 * los ojos. Con `colas = null` el marco es el de siempre (lo usa `transferir`).
 */
export function marco(K, cuerpo, ojos, frontal = false, nb = 32, colas = null) {
  const pf = K.perfil(cuerpo.id);
  const A = lin(cuerpo), pb = cuerpo.pos || [0, 0];
  const poly = pf.poly.map((q) => { const v = mvec(A, q); return [v[0] + pb[0], v[1] + pb[1]]; });
  const np = poly.length, pts = [];
  for (const t of [0.0, 0.25, 0.5, 0.75]) for (let i = 0; i < np; i++) {   // 4 puntos por arista
    const a = poly[i], b = poly[(i + 1) % np];
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  const ac = mvec(A, pf.c), c = [pb[0] + ac[0], pb[1] + ac[1]];
  const C = mmul(mmul(A, [pf.cov[0], pf.cov[1], pf.cov[1], pf.cov[2]]), mT(A));
  const th = 0.5 * Math.atan2(2 * C[1], C[0] - C[3]);   // eje mayor de una simétrica 2×2, en forma cerrada
  let e1 = [Math.cos(th), Math.sin(th)];
  const m = (C[0] + C[3]) / 2, d = Math.hypot((C[0] - C[3]) / 2, C[1]);
  const l1 = m + d, l2 = Math.max(m - d, 1e-12);
  const [x0, z0, x1, z1] = pf.caja;
  const hayOjos = !!(ojos && ojos.length);
  let pista;
  if (hayOjos) pista = [media(ojos.map((o) => o.pos[0])), media(ojos.map((o) => o.pos[1]))];
  else { const v = mvec(A, [x1, (z0 + z1) / 2]); pista = [pb[0] + v[0], pb[1] + v[1]]; }
  const dp = [pista[0] - c[0], pista[1] - c[1]], ndp = Math.hypot(dp[0], dp[1]);
  const redondo = l1 / l2 < 2.2;
  const dz = mvec(A, [0.0, 1.0]), ndz = Math.hypot(dz[0], dz[1]);
  const dz0 = [dz[0] / Math.max(ndz, 1e-9), dz[1] / Math.max(ndz, 1e-9)];
  if (frontal) e1 = [1.0, 0.0];   // de frente no hay cabeza ni cola en el plano: u recorre el ancho, de derecha a izquierda
  else if (colas != null && (redondo || (!hayOjos && Math.abs(e1[0] * dz0[0] + e1[1] * dz0[1]) > 0.8))) {
    // cuerpo redondeado, o erguido y sin ojos (ascidia, esponja de tubo, nacra): su horizontal, hacia el lado de los ojos
    let ex = mvec(A, [1.0, 0.0]);
    const nex = Math.max(Math.hypot(ex[0], ex[1]), 1e-9);
    ex = [ex[0] / nex, ex[1] / nex];
    e1 = ex[0] * dp[0] + ex[1] * dp[1] >= 0 ? ex : [-ex[0], -ex[1]];
  } else if (redondo && ndp > 0.5 * Math.sqrt(l1)) e1 = [dp[0] / ndp, dp[1] / ndp];   // cuerpo redondeado: la cabeza está donde los ojos
  else if (e1[0] * dp[0] + e1[1] * dp[1] < 0) e1 = [-e1[0], -e1[1]];
  let alado = null;
  if (colas && colas.length && hayOjos && !frontal && !redondo) {
    const v = [pista[0] - media(colas.map((q) => q[0])), pista[1] - media(colas.map((q) => q[1]))];
    const nv = Math.hypot(v[0], v[1]);
    if (nv > 0.3 * Math.sqrt(l1) && (e1[0] * v[0] + e1[1] * v[1]) / nv < Math.cos(25.0 * RAD)) {
      e1 = [v[0] / nv, v[1] / nv];   // el cuerpo dice dónde tiene la cola y dónde los ojos: esa es su recta
      alado = nv;                    // y su silueta es casi toda ala: el cuerpo central es una banda junto a esa recta (`banda`)
    }
  }
  let e2 = [-e1[1], e1[0]];
  const pz = e2[0] * dz[0] + e2[1] * dz[1];
  if (Math.abs(pz) > 0.25 * ndz && pz < 0) e2 = [-e2[0], -e2[1]];
  const s = pts.map((q) => (q[0] - c[0]) * e1[0] + (q[1] - c[1]) * e1[1]);
  const t = pts.map((q) => (q[0] - c[0]) * e2[0] + (q[1] - c[1]) * e2[1]);
  let smin = Infinity, smax = -Infinity;
  for (const v of s) { if (v < smin) smin = v; if (v > smax) smax = v; }
  const top0 = new Array(nb).fill(-Infinity), bot0 = new Array(nb).fill(Infinity), ok = new Array(nb).fill(false);
  for (let i = 0; i < s.length; i++) {
    const j = clip(Math.trunc(((s[i] - smin) / Math.max(smax - smin, 1e-9)) * nb), 0, nb - 1);
    if (t[i] > top0[j]) top0[j] = t[i];
    if (t[i] < bot0[j]) bot0[j] = t[i];
    ok[j] = true;
  }
  const cen = Array.from({ length: nb }, (_, i) => smin + ((i + 0.5) * (smax - smin)) / nb);
  const cok = cen.filter((_, i) => ok[i]), tok = top0.filter((_, i) => ok[i]), bok = bot0.filter((_, i) => ok[i]);
  const top = cen.map((x) => interp(x, cok, tok)), bot = cen.map((x) => interp(x, cok, bok));   // tramos vacíos: se interpolan
  /** u: 0 = punta de la cabeza … 1 = punta de la cola; f: 0 = borde ventral … 1 = borde dorsal. */
  const punto = (u, f) => {
    const sv = smax - u * (smax - smin);
    const tt = interp(sv, cen, top), tb = interp(sv, cen, bot), tv = tb + f * (tt - tb);
    return [c[0] + e1[0] * sv + e2[0] * tv, c[1] + e1[1] * sv + e2[1] * tv];
  };
  /** Inversa de `punto`: (u, f) de un punto del mundo (f puede salirse de 0..1 si cae fuera del cuerpo). */
  const coords = (pos) => {
    const q = [pos[0] - c[0], pos[1] - c[1]];
    const sv = q[0] * e1[0] + q[1] * e1[1], tv = q[0] * e2[0] + q[1] * e2[1];
    const tt = interp(sv, cen, top), tb = interp(sv, cen, bot);
    return [(smax - sv) / Math.max(smax - smin, 1e-9), (tv - tb) / Math.max(tt - tb, 1e-6)];
  };
  const espejo = e1[0] * e2[1] - e1[1] * e2[0] < 0;   // el cuerpo está volteado: los ángulos «estándar» se reflejan
  let alto = -Infinity;
  for (let i = 0; i < nb; i++) alto = Math.max(alto, top[i] - bot[i]);
  const M = { c, e1, e2, largo: smax - smin, alto, punto, coords, theta: Math.atan2(e1[1], e1[0]) * DEG, espejo, poly, pts,
    area: pf.area * Math.abs(mdet(A)) };
  if (colas != null) {   // perfil de grosor a lo largo del eje, en orden de u (cabeza → cola), para las regiones
    const sp = poly.map((q) => (q[0] - c[0]) * e1[0] + (q[1] - c[1]) * e1[1]);
    const tp = poly.map((q) => (q[0] - c[0]) * e2[0] + (q[1] - c[1]) * e2[1]);
    M.grosor = Array.from({ length: nb }, (_, j) => cuerda(sp, tp, cen[nb - 1 - j]));
    M.s = s; M.t = t; M.smin = smin; M.smax = smax; M.redondo = redondo;
    M.alado = alado != null ? { q: [pista[0], pista[1]], w: ANCHO_BANDA * alado } : null;
  }
  return M;
}
/**
 * Lo que el cuerpo ya declara: sus anclajes propios en esta pose, por tipo de ranura (posición en el mundo, con el
 * estirado del cuerpo, y lado). De ahí salen la cabeza (ojos), el hombro, la cadera y la cola.
 */
export function pistas(P, T, cuerpo) {
  const col = T.colocacion;
  const A1 = lin(cuerpo), A0 = lin({ ...col });
  const det = A0[0] * A0[3] - A0[1] * A0[2];
  const i0 = A0[3] / det, i1 = -A0[1] / det, i2 = -A0[2] / det, i3 = A0[0] / det;   // inversa 2×2, a mano
  const m0 = A1[0] * i0 + A1[1] * i2, m1 = A1[0] * i1 + A1[1] * i3, m2 = A1[2] * i0 + A1[3] * i2, m3 = A1[2] * i1 + A1[3] * i3;
  const pb = cuerpo.pos || [0, 0], p0 = col.pos || [0, 0];
  const out = {};
  for (const [r, insts] of Object.entries(T.anclajes)) {
    const tipo = P.ranuras[r].tipo;
    for (const i of insts) {
      const dx = i.pos[0] - p0[0], dz = i.pos[1] - p0[1];
      (out[tipo] ||= []).push({ pos: [pb[0] + (m0 * dx + m1 * dz), pb[1] + (m2 * dx + m3 * dz)], lado: i.lado ?? null });
    }
  }
  return out;
}
export const ANCHO_BANDA = 0.22;    // ancho del cuerpo central de un cuerpo casi todo ala (manta), en veces la distancia cola→ojos
export const ESBELTO = 0.11;        // grosor máximo / largo por debajo del cual un cuerpo es serpentiforme y no tiene cuello (0,2 si no declara ojos)
export const UMBRAL_TRONCO = 0.5;   // el tronco es el tramo seguido, alrededor de la sección más gruesa, con al menos este grosor relativo
/**
 * Cabeza, cuello, tronco y cola de un cuerpo a lo largo de su eje (u: 0 = punta de la cabeza … 1 = punta de la cola).
 * cabeza: 0…uc (con ojos, 1,9·u de los ojos + 0,02, entre 0,05 y 0,30; sin ojos, 0,12). tronco: ut0…ut1, el tramo grueso
 * (secciones seguidas alrededor de la más gruesa con al menos la mitad de su grosor; no empieza antes de que acabe la
 * cabeza; si el cuerpo declara un par de patas traseras en la mitad de atrás del tramo, acaba en la cadera + 0,06; mide
 * al menos 0,25). cuello: uc…ut0. cola: ut1…1. `hombro`: la u del anclaje propio de ala, aleta pectoral o pata delantera.
 */
export function regiones(M, pist, ojos) {
  const g = M.grosor, nb = g.length;
  const gs = g.map((_, j) => (g[Math.max(j - 1, 0)] + 2.0 * g[j] + g[Math.min(j + 1, nb - 1)]) / 4.0);
  let gmax = -1.0, jm = 0;
  for (let j = 0; j < nb; j++) if (gs[j] > gmax) { gmax = gs[j]; jm = j; }
  let j0 = jm, j1 = jm;
  while (j0 > 0 && gs[j0 - 1] >= UMBRAL_TRONCO * gmax) j0 -= 1;
  while (j1 < nb - 1 && gs[j1 + 1] >= UMBRAL_TRONCO * gmax) j1 += 1;
  const r0 = j0 / nb, r1 = (j1 + 1) / nb;
  let uo = null;
  if (ojos && ojos.length) {
    let ox = 0.0, oz = 0.0;
    for (const o of ojos) { ox += o.pos[0]; oz += o.pos[1]; }
    uo = M.coords([ox / ojos.length, oz / ojos.length])[0];
  }
  const uc = uo != null ? Math.min(Math.max(1.9 * uo + 0.02, 0.05), 0.30) : 0.12;
  let ut0 = Math.max(r0, uc), ut1 = r1;
  if (gmax < (uo != null ? ESBELTO : 0.2) * M.largo) ut0 = uc;   // serpiente, anguila, gusano: la parte delantera fina no es un cuello
  const alado = M.alado ?? null;
  if (alado) {   // manta en tres cuartos o en planta: el grosor de la silueta es el ala; el tronco va de la cabeza a la base de la cola
    const colas = pist.cola || [];
    let uq = 0.0;
    for (const a of colas) uq += M.coords(a.pos)[0];
    uq /= Math.max(colas.length, 1);
    ut0 = uc;
    ut1 = Math.min(Math.max(uq - 0.12, ut0 + 0.25), 1.0);
    return { uc, ut0, ut1, hombro: null, uo, alado };
  }
  const patas = pist.pata || [];
  const porLado = {};
  for (const a of patas) porLado[a.lado] = (porLado[a.lado] ?? 0) + 1;
  if (patas.length && patas.length <= 4 && Math.max(...Object.values(porLado)) <= 2) {   // un par (o dos) de patas, no una fila: la cadera
    let uh = 0.0;
    for (const a of patas) uh += M.coords(a.pos)[0];
    uh /= patas.length;
    if (ut0 + 0.5 * (ut1 - ut0) < uh && uh < ut1 - 0.06) ut1 = uh + 0.06;
  }
  if (ut1 - ut0 < 0.25) ut1 = Math.min(1.0, ut0 + 0.25);
  if (ut1 - ut0 < 0.25) ut0 = ut1 - 0.25;
  let hombro = null;
  for (const a of pist.pata_del || []) { const u = M.coords(a.pos)[0]; hombro = hombro == null ? u : Math.min(hombro, u); }
  return { uc, ut0, ut1, hombro, uo, alado: null };
}
/**
 * Marco propio del tronco: su eje (el eje mayor de los puntos del contorno que caen en el tramo del tronco; si el cuerpo
 * o el tramo son redondeados o se aparta más de 65° del eje general, vale el general), su lado dorsal y su perfil (en
 * cada sección, el tramo de silueta que contiene la línea media del tronco). `punto(t, f)`: t = 0 delante del tronco …
 * 1 detrás; f = 0 borde ventral … 1 borde dorsal.
 */
export function marcoTronco(M, R, nb = 12) {
  const L = M.largo;
  const sHi = M.smax - R.ut0 * L, sLo = M.smax - R.ut1 * L;
  if (R.alado) return banda(M, R, sHi, sLo);
  let sel = [];
  for (let i = 0; i < M.pts.length; i++) if (sLo <= M.s[i] && M.s[i] <= sHi) sel.push(i);
  if (sel.length < 8) sel = M.pts.map((_, i) => i);
  const P = sel.map((i) => M.pts[i]), n = P.length;
  let cx = 0.0, cz = 0.0;
  for (const [x, z] of P) { cx += x; cz += z; }
  cx /= n; cz /= n;
  let cxx = 0.0, cxz = 0.0, czz = 0.0;
  for (const [x, z] of P) { cxx += (x - cx) * (x - cx); cxz += (x - cx) * (z - cz); czz += (z - cz) * (z - cz); }
  cxx /= n; cxz /= n; czz /= n;
  const th = 0.5 * Math.atan2(2 * cxz, cxx - czz);
  const m = (cxx + czz) / 2, d = Math.hypot((cxx - czz) / 2, cxz);
  let e1 = [Math.cos(th), Math.sin(th)];
  const g1 = M.e1, g2 = M.e2;
  if (e1[0] * g1[0] + e1[1] * g1[1] < 0) e1 = [-e1[0], -e1[1]];
  if (M.redondo || (m + d) / Math.max(m - d, 1e-12) < 1.6 || e1[0] * g1[0] + e1[1] * g1[1] < Math.cos(65.0 * RAD)) e1 = [g1[0], g1[1]];
  let e2 = [-e1[1], e1[0]];
  if (e2[0] * g2[0] + e2[1] * g2[1] < 0) e2 = [-e2[0], -e2[1]];
  let smin = Infinity, smax = -Infinity;
  for (const [x, z] of P) { const v = (x - cx) * e1[0] + (z - cz) * e1[1]; if (v < smin) smin = v; if (v > smax) smax = v; }
  const ps = M.poly.map((q) => [(q[0] - cx) * e1[0] + (q[1] - cz) * e1[1], (q[0] - cx) * e2[0] + (q[1] - cz) * e2[1]]);
  const npo = ps.length;
  const cen = Array.from({ length: nb }, (_, i) => smin + ((i + 0.5) * (smax - smin)) / nb);
  let top = new Array(nb).fill(0.0), bot = new Array(nb).fill(0.0), ok = new Array(nb).fill(false);
  for (let i = 0; i < nb; i++) {
    const cortes = [];
    for (let k = 0; k < npo; k++) {
      const [s0, t0] = ps[k], [s1, t1] = ps[(k + 1) % npo];
      if ((s0 > cen[i]) !== (s1 > cen[i])) cortes.push(t0 + ((cen[i] - s0) * (t1 - t0)) / (s1 - s0));
    }
    cortes.sort((a, b) => a - b);
    let mejor = null;
    for (let k = 0; k < cortes.length - 1; k += 2) {
      const lo = cortes[k], hi = cortes[k + 1];
      const dist = lo <= 0.0 && 0.0 <= hi ? 0.0 : Math.min(Math.abs(lo), Math.abs(hi));
      if (mejor == null || dist < mejor[0]) mejor = [dist, lo, hi];
    }
    if (mejor != null) { bot[i] = mejor[1]; top[i] = mejor[2]; ok[i] = true; }
  }
  if (!ok.some(Boolean)) { top = new Array(nb).fill(1e-3); bot = new Array(nb).fill(-1e-3); ok = new Array(nb).fill(true); }
  let alto = -Infinity;
  for (let i = 0; i < nb; i++) if (ok[i]) alto = Math.max(alto, top[i] - bot[i]);
  const cok = cen.filter((_, i) => ok[i]), tok = top.filter((_, i) => ok[i]), bok = bot.filter((_, i) => ok[i]);
  top = cen.map((x) => interp(x, cok, tok)); bot = cen.map((x) => interp(x, cok, bok));
  const c = [cx, cz];
  const punto = (t, f) => {
    const sv = smax - t * (smax - smin);
    const ts = interp(sv, cen, top), tb = interp(sv, cen, bot), tv = tb + f * (ts - tb);
    return [c[0] + e1[0] * sv + e2[0] * tv, c[1] + e1[1] * sv + e2[1] * tv];
  };
  const coords = (pos) => {
    const q = [pos[0] - c[0], pos[1] - c[1]];
    const sv = q[0] * e1[0] + q[1] * e1[1], tv = q[0] * e2[0] + q[1] * e2[1];
    const ts = interp(sv, cen, top), tb = interp(sv, cen, bot);
    return [(smax - sv) / Math.max(smax - smin, 1e-9), (tv - tb) / Math.max(ts - tb, 1e-6)];
  };
  return { c, e1, e2, largo: smax - smin, alto, punto, coords, theta: Math.atan2(e1[1], e1[0]) * DEG, espejo: e1[0] * e2[1] - e1[1] * e2[0] < 0 };
}
/**
 * Marco del tronco de un cuerpo casi todo ala (manta): una banda recta de ancho fijo junto a la recta cola→ojos. Si los
 * ojos quedan en la línea media de la silueta (vista desde arriba), la banda va centrada en ellos; si quedan en un borde
 * (tres cuartos: solo se ve el ojo cercano), va de esa recta hacia el centro de la silueta, y el borde de los ojos hace
 * de vientre (f = 0).
 */
function banda(M, R, sHi, sLo) {
  const q = R.alado.q, w = R.alado.w;
  const g1 = [M.e1[0], M.e1[1]], g2 = [M.e2[0], M.e2[1]];
  const cx0 = M.c[0], cz0 = M.c[1];
  const t0 = (q[0] - cx0) * g2[0] + (q[1] - cz0) * g2[1];
  const f0 = M.coords(q)[1];
  let e2 = g2, lo;
  if (0.35 < f0 && f0 < 0.65) lo = t0 - w / 2.0;
  else if (t0 <= 0.0) lo = t0;
  else { e2 = [-g2[0], -g2[1]]; lo = -t0; }
  const h = (sHi - sLo) / 2.0, sm = (sHi + sLo) / 2.0;
  const c = [cx0 + g1[0] * sm + e2[0] * lo, cz0 + g1[1] * sm + e2[1] * lo];
  const punto = (t, f) => {
    const sv = h - t * 2.0 * h, tv = f * w;
    return [c[0] + g1[0] * sv + e2[0] * tv, c[1] + g1[1] * sv + e2[1] * tv];
  };
  const coords = (pos) => {
    const d = [pos[0] - c[0], pos[1] - c[1]];
    return [(h - (d[0] * g1[0] + d[1] * g1[1])) / Math.max(2.0 * h, 1e-9), (d[0] * e2[0] + d[1] * e2[1]) / Math.max(w, 1e-6)];
  };
  return { c, e1: g1, e2, largo: 2.0 * h, alto: w, punto, coords, theta: Math.atan2(g1[1], g1[0]) * DEG, espejo: g1[0] * e2[1] - g1[1] * e2[0] < 0 };
}
/** Punto dentro de un polígono (regla par-impar). */
function dentro(poly, p) {
  const x = p[0], z = p[1], n = poly.length;
  let d = false;
  for (let i = 0; i < n; i++) {
    const [xa, za] = poly[i], [xb, zb] = poly[(i + 1) % n];
    if ((za > z) !== (zb > z) && x < xa + ((z - za) * (xb - xa)) / (zb - za)) d = !d;
  }
  return d;
}
/** Lleva un punto a la silueta del cuerpo si cae fuera de ella (M = marco del cuerpo). */
export function sobreCuerpo(M, pos, hacia = 0.06) {
  if (dentro(M.poly, pos)) return [pos[0], pos[1]];
  let q = M.pts[0], mejor = Infinity;
  for (const p of M.pts) { const d = Math.hypot(p[0] - pos[0], p[1] - pos[1]); if (d < mejor) { mejor = d; q = p; } }
  return [q[0] + (M.c[0] - q[0]) * hacia, q[1] + (M.c[1] - q[1]) * hacia];
}

// tipo de ranura -> en qué REGIÓN del cuerpo se crea el anclaje que falta, dónde dentro de ella, dirección estándar
// (animal mirando a +X, dorso arriba; null = la de casa del donante, medida respecto a su propio tronco) y reparto.
//   zona «tronco»: u = 0 delante del tronco … 1 detrás, sobre el marco del tronco (`marcoTronco`)
//   zona «cabeza»: u = fracción de la cabeza (0 = la punta … 1 = donde acaba), sobre el marco general
//   zona «eje»:    u = fracción del cuerpo entero (0 = punta de la cabeza … 1 = punta de la cola)
// f: 0 = borde ventral … 1 = borde dorsal (null = la altura que tiene en casa del donante)
export const CREAR = {
  pinza: { zona: "tronco", u: 0.10, f: 0.10, dir: -55, par: true },                 // bajo el pecho, por delante del hombro
  pata: { zona: "tronco", u: [0.18, 0.92], f: 0.06, dir: -90, par: true, fila: true },   // fila ventral (4 o más)
  pata_par: { zona: "tronco", u: 0.80, f: 0.08, dir: null, par: true, abajo: true },    // un par de patas: la cadera
  pata_del: { zona: "tronco", u: 0.20, f: null, dir: null, par: true },                 // el hombro
  cola: { zona: "eje", u: 0.985, f: 0.5, dir: 180, par: false },                        // punta trasera (del tronco o de la cola)
  dorsal: { zona: "tronco", u: 0.40, f: 0.97, dir: null, par: false },
  dorsal2: { zona: "tronco", u: 0.90, f: 0.97, dir: null, par: false },
  anal: { zona: "tronco", u: 0.88, f: 0.03, dir: null, par: false },
  ojo: { zona: "cabeza", u: 0.55, f: 0.64, dir: null, par: false },
  boca: { zona: "eje", u: 0.012, f: 0.46, dir: 0, par: false },
  cabeza: { zona: "eje", u: 0.04, f: 0.5, dir: 0, par: false },
  antena: { zona: "cabeza", u: 0.25, f: 0.80, dir: null, par: true },
  antena2: { zona: "cabeza", u: 0.17, f: 0.70, dir: null, par: false },
  brazos: { zona: "cabeza", u: 0.58, f: 0.16, dir: -112, par: false, abanico: 38 },    // el mentón
  concha: { zona: "tronco", u: 0.50, f: 0.70, dir: null, par: false, cubre: 0.7 },     // sobre el lomo, el 70 % del tronco
};
// lo mismo cuando el cuerpo se ve de frente (cangrejos): u = 0 borde derecho … 1 borde izquierdo; los pares se reflejan
export const CREAR_FRONTAL = {
  pata_del: { u: 0.07, f: 0.60, dir: -12, par: true, espejo: true },
  pinza: { u: 0.22, f: 0.10, dir: -60, par: true, espejo: true },
  antena: { u: 0.40, f: 0.92, dir: 70, par: true, espejo: true },
  dorsal: { u: 0.5, f: 0.97, dir: null, par: false },
  brazos: { u: 0.5, f: 0.10, dir: -90, par: false, abanico: 55 },
  boca: { u: 0.5, f: 0.06, dir: -90, par: false },
  pata_par: { u: 0.33, f: 0.15, dir: -84, par: true, espejo: true, detras: true },   // un par de patas (ave, rana): de pie bajo el cuerpo
  // la cola queda detrás del cuerpo y no se ve de frente: latente en esta pose; la concha, latente (ya es caparazón)
};
// cuerpo RADIAL visto desde arriba (estrellas, ofiuras, dólar de arena): no hay cabeza ni vientre a la vista. Los
// apéndices salen del borde del disco central, hacia fuera y por debajo del cuerpo: `ang` = grados desde el frente (que
// se toma a la derecha); cada par va a ±ang y se lleva al entrante más cercano (el hueco entre dos brazos) si lo hay a
// menos de 30°; una fila se reparte alrededor de todo el disco. Lo impar del lomo va sobre el disco: `centro` = cuánto
// se adelanta, en radios del disco. La boca y la anal quedan debajo: latentes.
export const CREAR_RADIAL = {
  pinza: { ang: 32, par: true },
  antena: { ang: 12, par: true },
  antena2: { ang: 22, par: true },
  pata_del: { ang: 64, par: true },
  pata: { ang: null, par: true, fila: true },
  pata_par: { ang: 142, par: true },
  cola: { ang: 180, par: false },
  cabeza: { ang: 0, par: false },
  brazos: { ang: null, par: false, fila: true },
  dorsal: { centro: 0.0, par: false },
  dorsal2: { centro: -0.5, par: false },
  ojo: { centro: 0.35, par: false },
  concha: { centro: 0.0, par: false, cubre: 0.9 },
};
export const SIN_CABEZA = ["ojo", "boca", "cabeza", "cola", "antena"];   // un cuerpo que declara algo de esto no es radial
export const APOYO = [-120.0, -90.0];   // dirección (respecto al tronco) de una pata de apoyo puesta en un anclaje que mira hacia atrás
// receptores que ya son caparazón o concha: una concha injertada queda latente (solo entra por una ranura homóloga)
export const CON_CAPARAZON = ["tortuga", "cangrejo", "cefalopodo_fosil", "erizo", "artropodo_planta", "molusco_concha"];
// tope de largo de una pieza injertada, en veces el largo de referencia; por defecto 0,75. La referencia es el largo del
// tronco (nunca menos del 45 % del cuerpo entero), salvo para la cola, la boca, la cabeza y el ojo (cuerpo entero)
export const TOPE_LARGO = { pinza: 0.5, brazos: 1.3, antena: 0.9, antena2: 0.9, cola: 1.3 };
/**
 * Injertos que en este receptor no pueden tener sentido y quedan latentes (no se dibujan): una cabeza en un cuerpo que
 * ya tiene la suya (ojos, boca o antenas propios) y una concha en un cuerpo que ya es caparazón o concha.
 */
export function sinSentido(P, T, tipo, pist) {
  const hay = (k) => !!(pist[k] && pist[k].length);
  if (tipo === "cabeza") return hay("ojo") || hay("boca") || hay("cabeza") || hay("antena");
  if (tipo === "concha") return CON_CAPARAZON.includes(P.plano) || T.pieza.includes("nautilus");
  return false;
}
export const PARES_PLANTA = ["ojo", "pata", "pata_del", "antena", "pinza"];
/**
 * El cuerpo se ve desde arriba (pose `planta` o pieza modelada con 50° o más de elevación): derecho e izquierdo, no cerca
 * y lejos. Con el marco `M` y las pistas del cuerpo se detecta además por la geometría el cuerpo dibujado desde arriba
 * que no lo declara (su pieza dice vista [0, 0]: trilobites, euriptéridos, insectos en planta): los anclajes propios de
 * algún tipo par (ojos, patas, aletas, antenas, pinzas) están TODOS reflejados respecto al eje: cada uno tiene pareja a la
 * misma altura del eje (u a menos de 0,04) y al otro lado de la línea media (f a más de 0,3 de distancia, una por encima
 * de 0,5 y otra por debajo). En un cuerpo de perfil las dos piezas de un par caen en el mismo lado.
 */
export function enPlanta(K, T, cuerpo, M = null, pist = null) {
  const v = K.geo(cuerpo.id).vista ?? [0, 0];
  if (T.pose === "planta" || Math.abs(v[1]) >= 50) return true;
  if (!M || !pist || v[0] !== 0 || v[1] !== 0) return false;
  for (const tipo of PARES_PLANTA) {
    const lst = pist[tipo] || [], n = lst.length;
    if (n < 2 || n % 2) continue;
    const cs = lst.map((a) => M.coords(a.pos)), libre = new Array(n).fill(true);
    let pares = 0;
    for (let i = 0; i < n; i++) {
      if (!libre[i]) continue;
      for (let j = i + 1; j < n; j++) {
        if (libre[j] && Math.abs(cs[i][0] - cs[j][0]) < 0.04 && Math.abs(cs[i][1] - cs[j][1]) > 0.3 && (cs[i][1] - 0.5) * (cs[j][1] - 0.5) < 0) {
          libre[i] = libre[j] = false; pares += 1; break;
        }
      }
    }
    if (2 * pares === n) return true;
  }
  return false;
}
/**
 * Radio de la silueta desde su centro en `n` direcciones (0 = el frente, e1; creciente hacia e2), el radio del disco
 * central (el menor) y los entrantes (mínimos locales claros: los huecos entre los brazos de una estrella). → [rs, rd, huecos]
 */
export function perfilRadial(M, n = 72) {
  const poly = M.poly, npo = poly.length;
  const cx = M.c[0], cz = M.c[1];
  const rs = [];
  for (let i = 0; i < n; i++) {
    const a = (2.0 * Math.PI * i) / n;
    const dx = M.e1[0] * Math.cos(a) + M.e2[0] * Math.sin(a), dz = M.e1[1] * Math.cos(a) + M.e2[1] * Math.sin(a);
    let r = 0.0;
    for (let k = 0; k < npo; k++) {
      const ax = poly[k][0] - cx, az = poly[k][1] - cz;
      const bx = poly[(k + 1) % npo][0] - cx, bz = poly[(k + 1) % npo][1] - cz;
      const ex = bx - ax, ez = bz - az;
      const den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = (ax * ez - az * ex) / den;   // distancia a lo largo del rayo
      const w = (ax * dz - az * dx) / den;   // posición en la arista (0..1)
      if (t > r && 0.0 <= w && w <= 1.0) r = t;
    }
    rs.push(r);
  }
  let rd = Infinity, rmax = -Infinity;
  for (const r of rs) { if (r < rd) rd = r; if (r > rmax) rmax = r; }
  const huecos = [];
  for (let i = 0; i < n; i++) {
    if (rs[i] >= 0.7 * rmax) continue;
    let ok = true;
    for (const d of [1, 2, 3]) if (rs[(i - d + n) % n] < rs[i] || rs[(i + d) % n] <= rs[i]) ok = false;
    if (ok) huecos.push((360.0 * i) / n);
  }
  return [rs, rd, huecos];
}
/** Lleva un ángulo (grados) al entrante más cercano si hay alguno a menos de `margen`. */
function aHueco(ang, huecos, margen = 30.0) {
  let mejor = ang, dm = margen;
  for (const h of huecos) { const d = Math.abs(wrap(h - ang)); if (d < dm) { mejor = h; dm = d; } }
  return mejor;
}
/** Inversa de `dirMundo`: una dirección del mundo vista desde el marco M (grados respecto a su eje). */
function dirLocal(M, dm) {
  const a = dm * RAD, vx = Math.cos(a), vz = Math.sin(a);
  return Math.atan2(vx * M.e2[0] + vz * M.e2[1], vx * M.e1[0] + vz * M.e1[1]) * DEG;
}
/** Dirección estándar (animal horizontal mirando a +X, dorso arriba) llevada al marco real del cuerpo. */
function dirMundo(M, d) {
  const a = d * RAD;
  return Math.atan2(M.e1[1] * Math.cos(a) + M.e2[1] * Math.sin(a), M.e1[0] * Math.cos(a) + M.e2[0] * Math.sin(a)) * DEG;
}
/** `min()` de Python sobre tuplas (|ángulo|, sx, sz). */
function menorGiro(ops) {
  let m = ops[0];
  for (const o of ops) if (o[0] < m[0] || (o[0] === m[0] && (o[1] < m[1] || (o[1] === m[1] && o[2] < m[2])))) m = o;
  return m;
}

/** Tamaño de un giro para compararlo con otro, en diezmilésimas de grado (los casi iguales empatan y decide el orden de los signos). */
const giro = (a) => Math.floor(Math.abs(a) * 1e4 + 0.5);

/**
 * Marco de casa del donante de un alelo (o el de su tronco): para leer la dirección y la altura que tiene la pieza en su
 * propio cuerpo. null si el donante se ve de frente (no hay eje cabeza→cola en su dibujo).
 */
function marcoCasa(K, PD, A, tronco) {
  let Tc = null;
  buscar: for (const C_ of Object.values(PD.cuerpos)) for (const Pp of Object.values(C_.poses)) if (Pp.pieza === A.cuerpo_casa) { Tc = Pp; break buscar; }
  if (!Tc || esFrontal(PD, Tc) || PD.simetria === "espejo_x") return null;
  const ch = { ...Tc.colocacion, id: Tc.pieza };
  const ph = pistas(PD, Tc, ch), oh = ojosDe(Tc);
  const Mh = marco(K, ch, oh, false, 32, (ph.cola || []).map((a) => a.pos));
  return tronco ? marcoTronco(Mh, regiones(Mh, ph, oh)) : Mh;
}

/** Pone en este cuerpo una ranura de OTRO plano: sobre una ranura homóloga si la hay; si no, crea el anclaje. → [piezas, ranura sustituida | null] */
export function injertar(K, g, T, cuerpo, piezas, inj, ojos) {
  const PD = K.plano(inj.de);
  const r2n = inj.ranura;
  const A = PD.alelos[r2n][inj.alelo];
  const R2 = PD.ranuras[r2n];
  const tipo = R2.tipo;
  const k = clip(inj.k ?? 1.0, LIM_K[0], LIM_K[1]);
  const casa = A.casa;
  const P = K.plano(g.plano);
  const cb = cuerpo.capa ?? 10;
  let homologas = Object.keys(T.anclajes).filter((r) => P.ranuras[r].tipo === tipo && !P.ranuras[r].fija);
  const out = [];
  const rel = T.talla / Math.max(PD.talla_mediana ?? T.talla, 1e-6);   // tamaño de este cuerpo frente al típico del donante
  if (homologas.length && R2.rep[1] >= 4 && R2.gen_n === 8 && T.anclajes[homologas[0]].length < 4) homologas = [];   // una fila de patas articuladas no cabe en un par de aletas
  const frontalT = esFrontal(P, T);
  const n = inj.n || casa.length;
  const lst = ajustarN(casa.map((c) => ({ ...c, pos: [0, 0], pos_casa: c.pos ?? null })), R2.gen_n ? n : null);
  const esPar = tipo === "pata" && lst.length < 4;   // un par de patas (ave, rana, pélvicas), no una fila
  let sustituye = null;
  if (homologas.length && !inj.crear && esPar && T.anclajes[homologas[0]].length >= 4) {
    // par sobre fila: dos patas no se reparten por los anclajes de una fila (saldrían como palos sueltos); se crea el
    // par con su regla (de pie bajo el cuerpo) y sustituye a la fila entera
    sustituye = homologas[0]; homologas = [];
  }
  if (homologas.length && !inj.crear) {
    const r = homologas[0];
    let insts = T.anclajes[r];
    if (A.haz || (casa.length > 2 && insts.length <= 2 && R2.gen_n === 9)) {
      // `colocar` busca el cuerpo de casa del alelo entre los cuerpos del plano: se le pasan también los del donante
      const P9 = { ...P, ranuras: { ...P.ranuras, [r]: { ...P.ranuras[r], gen_n: 9 } }, cuerpos: { ...PD.cuerpos, ...P.cuerpos } };
      return [colocar(K, P9, T, r, A, inj.n ?? null, k, false, null), r];
    }
    insts = ajustarN(insts, R2.gen_n ? inj.n ?? null : null);
    const cuenta = {}, tam = {};
    for (const [l, x] of grupos(insts)) tam[l] = x.length;
    let apoyo = null;
    if (esPar && !frontalT) {   // marcos del tronco del receptor y del donante, para las patas de apoyo (abajo)
      const pist_ = pistas(P, T, cuerpo);
      const M_ = marco(K, cuerpo, ojos, false, 32, (pist_.cola || []).map((a) => a.pos));
      const Mt_ = marcoTronco(M_, regiones(M_, pist_, ojos));
      apoyo = [Mt_, marcoCasa(K, PD, A, true), Math.max(Mt_.largo, 0.45 * M_.largo)];
    }
    for (const inst of insts) {
      const j = cuenta[inst.lado] ?? 0;
      cuenta[inst.lado] = j + 1;
      const c = deCasa(casa, casa.some((x) => x.lado === inst.lado) ? inst.lado : casa[0].lado, j, tam[inst.lado]);
      const gQ = K.geo(c.pieza), gN = K.geo(inst.pieza);
      const p = clona(inst, { id: c.pieza });
      const e = clip(A.expresividad * k, 0.6, 1.8) ** H_TALLA;
      let s = (inst.largo / Math.max(gQ.alcance, 1e-6)) * e;
      if (gN.area && gQ.area) s = Math.min(s, Math.sqrt((1.5 * gN.area * talla(inst) ** 2) / gQ.area));
      let sg = signoInst(inst);
      let dirA = inst.dir ?? 0.0;
      if (apoyo && !(gQ.radial || gN.radial)) {
        const dCasa = apoyo[1] ? dirLocal(apoyo[1], c.dir ?? -90.0) : -90.0;
        if (Math.abs(wrap(dirLocal(apoyo[0], dirA) - 180.0)) < 40.0 && Math.sin(dCasa * RAD) < -0.5) {
          // pata de apoyo (ave) en un anclaje que mira hacia atrás (aletas traseras de una foca, ancas de una rana
          // nadando): no sale recta hacia atrás sino que cuelga, hacia abajo y algo atrás, y no mide más que una pata
          // creada (0,75 veces el tronco)
          const dAp = Math.min(Math.max(dCasa, APOYO[0]), APOYO[1]) + (inst.lado === "lejos" ? 10.0 : 0.0);
          dirA = dirMundo(apoyo[0], dAp);
          s = Math.min(s, (0.75 * apoyo[2]) / Math.max(gQ.alcance, 1e-6));
        }
      }
      if (!(gQ.radial || gN.radial)) {
        // entre planos no hay convención común: se alinea el eje de la pieza con la dirección del anclaje, probando
        // también la pieza reflejada y quedándose con el giro menor
        const ops = [];
        for (const sx_ of [1, -1]) for (const sz_ of [1, -1]) if ((sx_ * sz_ > 0) === (sg[0] * sg[1] > 0)) ops.push([giro(angEje(dirA, gQ, [sx_, sz_])), sx_, sz_]);
        const [, sx_, sz_] = menorGiro(ops);
        p.ang = r2(angEje(dirA, gQ, [sx_, sz_]));
        sg = [sx_, sz_];
      }
      p.escala = [r4(sg[0] * s), r4(s)];
      delete p.voltear;
      if (sg[1] < 0) p.voltear = true;
      for (const q of ["color", "color_zona"]) { delete p[q]; if (q in c) p[q] = c[q]; }
      p.rol = c.rol ?? p.rol ?? "otro";
      out.push(p);
    }
    return [out, r];
  }
  const pist = pistas(P, T, cuerpo);
  const M = marco(K, cuerpo, frontalT ? [] : ojos, frontalT, 32, frontalT ? null : (pist.cola || []).map((a) => a.pos));
  const planta = !frontalT && enPlanta(K, T, cuerpo, M, pist);
  // radial: visto desde arriba, redondeado y sin cabeza ni cola propias (estrellas, ofiuras, dólar de arena)
  const radial = planta && M.redondo && !SIN_CABEZA.some((q_) => pist[q_] && pist[q_].length);
  const clave = esPar ? "pata_par" : tipo;
  let regla = CREAR[clave];
  if (frontalT) regla = CREAR_FRONTAL[clave];   // el cuerpo se ve de frente: pares a los dos lados, lo impar arriba o abajo
  else if (radial) regla = CREAR_RADIAL[clave];   // alrededor del disco
  if (!regla || sinSentido(P, T, tipo, pist) || (planta && tipo === "anal")) return [[], null];
  const Lb = M.largo;
  const zona = regla.zona ?? "eje";
  let Rg = null, Mt = null;
  if (!frontalT) { Rg = regiones(M, pist, ojos); Mt = marcoTronco(M, Rg); }   // regiones del receptor y marco de su tronco
  const alado = !!(Rg && Rg.alado);        // manta: el tronco es la banda central y todo se dibuja sobre el ala
  const Mz = zona === "tronco" ? Mt : M;   // marco en el que se expresa la regla
  const Lr = frontalT || tipo === "cola" || tipo === "boca" || tipo === "cabeza" || tipo === "ojo" ? Lb : Math.max(Mt.largo, 0.45 * Lb);
  let rd = null, huecos = null;
  if (radial) [, rd, huecos] = perfilRadial(M);
  // marco de casa del donante (y el de su tronco): para leer la dirección y la altura de casa respecto a su cuerpo
  const Mh = marcoCasa(K, PD, A, zona === "tronco");
  const lados = grupos(lst);
  const frontal = PD.simetria === "espejo_x";   // donante visto de frente: sus dos lados pasan a ser cerca y lejos
  let cerca, lejos;
  if (frontal) {
    const ord = [...lados.entries()].map((kv, i) => [kv[0] !== "der" ? 1 : 0, i, kv]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
    cerca = ord[0][1];
    lejos = regla.par ? cerca.map((c) => ({ ...c })) : [];
    if (ord.length > 1) {
      const m = Math.min(ord[0][1].length, ord[1][1].length);
      let distintas = false;
      for (let i = 0; i < m; i++) if (ord[0][1][i].pieza !== ord[1][1][i].pieza) distintas = true;
      if (distintas) lejos = ord[1][1];   // asimétrico (violinista): la otra pinza va al lado lejano
    }
  } else {
    const hayCerca = (lados.get("cerca") || []).length > 0;
    cerca = hayCerca ? lados.get("cerca") : lst;
    lejos = hayCerca ? lados.get("lejos") || [] : [];
    if (regla.par && !lejos.length && cerca.length === 1 && casa.length === 1 && R2.rep[1] >= 2) lejos = [{ ...cerca[0] }];
    else if (regla.par && !regla.fila && !lejos.length && cerca.length === 2) { lejos = [cerca[0]]; cerca = [cerca[1]]; }   // las dos piezas de un par vienen del mismo lado (patas de ave)
  }
  const conCorona = Object.keys(T.anclajes).some((r_) => P.ranuras[r_].tipo === "brazos");
  const espejoX = !!regla.espejo;
  if (espejoX || (planta && regla.par)) lejos = cerca.map((c) => ({ ...c }));   // la pareja es la misma pieza, reflejada
  for (const [lado, grupo] of [["lejos", lejos], ["cerca", cerca]]) {
    const m = grupo.length;
    grupo.forEach((c, j) => {
      const gQ = K.geo(c.pieza);
      let u = 0.5, f = 0.5, refleja = false, dmR = null, pos;
      if (radial) {
        if ("centro" in regla) {   // lo impar del lomo: sobre el disco
          const kc = regla.centro * rd;
          pos = [M.c[0] + M.e1[0] * kc, M.c[1] + M.e1[1] * kc];
        } else {                   // apéndices: en el borde del disco, hacia fuera
          let thR;
          if (regla.fila) { const nt = cerca.length + lejos.length; thR = (360.0 * ((lado === "cerca" ? j : nt - 1 - j) + 0.5)) / nt; }
          else thR = aHueco(lado === "cerca" ? regla.ang : -regla.ang, huecos);
          const ar = thR * RAD;
          const dv = [M.e1[0] * Math.cos(ar) + M.e2[0] * Math.sin(ar), M.e1[1] * Math.cos(ar) + M.e2[1] * Math.sin(ar)];
          const kr = 0.92 * rd;
          pos = [M.c[0] + dv[0] * kr, M.c[1] + dv[1] * kr];
          dmR = Math.atan2(dv[1], dv[0]) * DEG;
        }
      } else {
        u = regla.u;
        if (Array.isArray(u)) u = u[0] + ((u[1] - u[0]) * (j + 0.5)) / m;
        if (sustituye != null && zona === "tronco") {
          // par sobre fila: a media fila, la del propio cuerpo
          let um = 0.0;
          for (const a_ of pist[tipo]) um += Mt.coords(a_.pos)[0];
          u = clip(um / pist[tipo].length, 0.15, 0.85);
        }
        f = regla.f;
        if (f == null) f = Mh && c.pos_casa ? clip(Mh.coords(c.pos_casa)[1], 0.12, 0.8) : 0.3;   // la altura de casa
        if (zona === "cabeza") u = u * Rg.uc;
        else if (zona === "tronco" && Rg.hombro != null && (tipo === "pinza" || tipo === "pata_del")) {
          // el cuerpo declara su hombro (ala, aleta pectoral, pata delantera): las pinzas van justo por delante
          const th_ = clip(Mt.coords(M.punto(Rg.hombro, 0.5))[0], 0.08, 0.5);
          u = tipo === "pata_del" ? th_ : clip(th_ - 0.12, 0.04, 0.3);
        }
        if (tipo === "boca" && conCorona) {
          // la punta de la cabeza de un cefalópodo es la corona de brazos: el pico va en la cara, bajo el ojo
          const [uo, fo] = ojos && ojos.length ? M.coords([media(ojos.map((o) => o.pos[0])), media(ojos.map((o) => o.pos[1]))]) : [0.2, 0.6];
          u = clip(uo * 0.55, 0.03, 0.3); f = clip(fo - 0.2, 0.2, 0.6);
        }
        refleja = planta && regla.par && lado === "lejos";   // visto desde arriba: la pareja, al otro borde del eje
        if (planta && (tipo === "dorsal" || tipo === "dorsal2")) f = 0.5;
        pos = Mz.punto(u, f);
        if (zona === "cabeza" && Rg.uo != null) {
          // si la cabeza es una pieza aparte por delante del cuerpo (tortugas), o los ojos quedan lejos de donde el marco
          // pone la cabeza (nautilus, amonites), o el cuerpo es casi todo ala (manta), el anclaje va junto a los ojos
          let ox = 0.0, oz = 0.0;
          for (const o of ojos) { ox += o.pos[0]; oz += o.pos[1]; }
          ox /= ojos.length; oz /= ojos.length;
          if (Rg.uo < 0.0 || alado || Math.hypot(pos[0] - ox, pos[1] - oz) > 0.5 * Lb) {
            const hs = 0.12 * Lb, k2 = (f - 0.64) * 2.0 * hs, k1 = (regla.u - 0.55) * hs;
            pos = [ox + M.e2[0] * k2 - M.e1[0] * k1, oz + M.e2[1] * k2 - M.e1[1] * k1];
          }
        }
        if (lado === "lejos" && !espejoX && !planta) {
          const k1 = (regla.abajo ? 0.09 : 0.035) * Lr, k2 = 0.02 * Mz.alto;
          pos = [pos[0] + Mz.e1[0] * k1 + Mz.e2[0] * k2, pos[1] + Mz.e1[1] * k1 + Mz.e2[1] * k2];
        }
      }
      let L = c.largo * rel * k;
      // la concha, sobre el lomo: el 70 % del tronco, sin pasar de 1,4 veces su alto (en un cuerpo de serpiente no es una rueda)
      if (tipo === "concha") L = radial ? regla.cubre * rd : Math.min((regla.cubre * Mz.largo) / 2, 1.4 * Mz.alto);
      else if (tipo === "ojo") L = clip(L, 0.02 * Lb, 0.06 * Lb);
      else if (tipo === "cabeza" || tipo === "boca") L = clip(L, 0.10 * Lb, 0.45 * Lb);
      else {
        L = clip(L, 0.12 * Lr, (TOPE_LARGO[tipo] ?? 0.75) * Lr);
        if (planta && regla.abajo) L = 0.7 * L;
      }
      const s = tope(K, c.pieza, L / Math.max(gQ.alcance, 1e-6), tipo, M.area);
      let sg = [c.signo[0], c.signo[1]], ang;
      if (gQ.radial) ang = tipo === "concha" ? Mz.theta : 0.0;
      else if (dmR != null) {
        // radial: hacia fuera del disco; la pareja del otro lado es la misma pieza reflejada
        const gira = (sg[0] * sg[1] > 0) !== ((lado === "lejos") !== !!M.espejo);
        const ops = [];
        for (const sx_ of [1, -1]) for (const sz_ of [1, -1]) if (!regla.par || (sx_ * sz_ > 0) === gira) ops.push([giro(angEje(dmR, gQ, [sx_, sz_])), sx_, sz_]);
        const [, sx_, sz_] = menorGiro(ops);
        ang = angEje(dmR, gQ, [sx_, sz_]);
        sg = [sx_, sz_];
      } else {
        let d = regla.dir;
        if (d == null) {   // la del donante en su casa, respecto a su propio cuerpo (o a su tronco)
          d = c.dir ?? 180.0;
          if (Mh) d = dirLocal(Mh, d);
          if (regla.abajo && Math.sin(d * RAD) > 0) d = -d;   // una pata no sale hacia el lomo
          if (regla.abajo && lado === "lejos" && !planta) d = d + 10;   // la del lado lejano, un poco abierta
          if (regla.abajo && planta) d = -125.0;   // visto desde arriba, un par de patas sale hacia fuera y hacia atrás (y se ve más corto)
        } else if (regla.abanico) d = d + regla.abanico * ((2 * (j + 0.5)) / m - 1) + (lado === "lejos" ? 9 : 0);
        else if (regla.fila) d = d + 16 * ((2 * (j + 0.5)) / m - 1) * -1;
        let dm = dirMundo(Mz, d);
        if (regla.abanico && !frontalT && Math.abs(Mz.e1[1]) > 0.7) dm = -90.0 + (d - regla.dir) * (Mz.e1[1] > 0 ? 1 : -1);   // cuerpo erguido: los brazos cuelgan de verdad
        if (tipo === "pinza" && !frontalT && !planta && Math.sin(dm * RAD) > 0.17) dm = Math.cos(dm * RAD) >= 0 ? 10.0 : 170.0;   // cuerpo erguido: la pinza no sube por delante de la cabeza
        const ops = [];
        for (const sx_ of [1, -1]) for (const sz_ of [1, -1])
          if (frontal || espejoX || regla.abanico || (sx_ * sz_ > 0) === ((sg[0] * sg[1] > 0) !== Mz.espejo)) ops.push([giro(angEje(dm, gQ, [sx_, sz_])), sx_, sz_]);
        const [, sx_, sz_] = menorGiro(ops);
        ang = angEje(dm, gQ, [sx_, sz_]);
        sg = [sx_, sz_];
      }
      let capa = cb + (lado === "lejos" ? -4 + j : 4 + j);
      // desde arriba, los pares asoman por debajo del cuerpo a los dos lados (en una manta el ala los taparía: van por encima)
      if (planta && regla.par) capa = alado ? cb + 4 + j : cb - 4 + j;
      if (tipo === "cola" || tipo === "dorsal" || tipo === "dorsal2" || tipo === "anal") capa = cb - 5;
      if ((planta || alado) && (tipo === "dorsal" || tipo === "dorsal2")) capa = cb + 3;
      if (tipo === "boca" || tipo === "cabeza") capa = tipo === "boca" && !conCorona ? cb - 2 : cb + 2;
      if (tipo === "ojo") capa = cb + 20;
      if (tipo === "concha") capa = cb + 3;
      if (radial && !("centro" in regla)) capa = tipo === "cola" ? cb - 5 : cb - 4 + j;   // alrededor del disco: por debajo del cuerpo
      const p = { id: c.pieza, pos: [r4(pos[0]), r4(pos[1])], ang: r2(ang), escala: [r4(sg[0] * s), r4(s)], capa, rol: c.rol ?? "otro" };
      if (sg[1] < 0) p.voltear = true;
      if (espejoX) {
        p.capa = cb + (regla.f < 0.4 && !regla.detras ? 4 + j : -4 + j);
        if (lado === "lejos") {   // la pareja, reflejada al otro lado del cuerpo
          p.pos[0] = r4(2 * M.c[0] - p.pos[0]);
          p.ang = r2(-p.ang);
          p.escala[0] = -p.escala[0];
        }
      } else if (refleja) {
        // reflejo respecto al eje del tronco: la pieza cercana ya colocada, llevada al otro borde
        const e = Mz.e1;
        const Rf = [2.0 * e[0] * e[0] - 1.0, 2.0 * e[0] * e[1], 2.0 * e[1] * e[0], 2.0 * e[1] * e[1] - 1.0];
        const q0 = Mz.punto(u, 0.5);
        const dq = mvec(Rf, [pos[0] - q0[0], pos[1] - q0[1]]);
        p.pos = [r4(q0[0] + dq[0]), r4(q0[1] + dq[1])];
        delete p.voltear;
        const [a2, e2_, vol] = desdeMatriz(mmul(Rf, lin({ ang, escala: [sg[0] * s, s], voltear: sg[1] < 0 })));
        p.ang = a2; p.escala = e2_;
        if (vol) p.voltear = true;
      } else if (lado === "lejos" && !radial) p.oscurecer = 0.25;
      out.push(conColor(p, c));
    });
  }
  return [out, sustituye];
}

const ojosDe = (T) => (T.anclajes.ojo || []).map((i) => ({ pos: i.pos }));

export const CUELLO_MIN = 0.10;   // largo de cuello (en veces el cuerpo) a partir del cual `transferir` pasa la cabeza y el cuello por regiones
/**
 * Regiones de un cuerpo medidas sobre el marco de siempre de `transferir` (M): null si el marco afinado de los injertos
 * tendría otro eje (cuerpo redondeado o erguido sin ojos), porque entonces sus u no son comparables.
 */
function regionesEje(K, P, T, cuerpo, ojos, M) {
  const M2 = marco(K, cuerpo, ojos, false, 32, []);
  if (M2.redondo || M2.e1[0] * M.e1[0] + M2.e1[1] * M.e1[1] < 0.999) return null;
  return regiones(M2, pistas(P, T, cuerpo), ojos);
}
/**
 * Anclaje que este cuerpo no tiene, dentro del mismo plano: la colocación de casa del alelo se pasa del marco del cuerpo
 * de casa al marco de este cuerpo (misma posición u, f; mismo giro respecto al eje). Lo que cae fuera de la silueta se
 * arrima a ella. Si alguno de los dos cuerpos tiene cuello de verdad (`CUELLO_MIN`), lo que en casa va en la cabeza o en
 * el cuello se pasa por regiones (cabeza a cabeza y cuello a cuello) en vez de por la u del cuerpo entero: el penacho de
 * la nuca de una garza va a la nuca de un pato, no a su cara. Lo que va en el tronco o detrás, y todo lo demás, no cambia.
 */
export function transferir(K, P, T, cuerpo, A, k, ojos, tipo = "otro") {
  const Tc = poseDePieza(P, A.cuerpo_casa);
  const ch = { ...Tc.colocacion, id: Tc.pieza };
  const fh = esFrontal(P, Tc), ft = esFrontal(P, T);
  const Mh = marco(K, ch, fh ? [] : ojosDe(Tc), fh), Mt = marco(K, cuerpo, ft ? [] : ojos, ft);
  let Rh = null, Rt = null;
  if (!fh && !ft) {
    Rh = regionesEje(K, P, Tc, ch, ojosDe(Tc), Mh);
    Rt = Rh ? regionesEje(K, P, T, cuerpo, ojos, Mt) : null;
    if (!Rt || Math.max(Rh.ut0 - Rh.uc, Rt.ut0 - Rt.uc) < CUELLO_MIN) Rh = Rt = null;
  }
  const Bh = [Mh.e1[0], Mh.e2[0], Mh.e1[1], Mh.e2[1]], Bt = [Mt.e1[0], Mt.e2[0], Mt.e1[1], Mt.e2[1]];
  const f = (Mt.largo / Math.max(Mh.largo, 1e-6)) * k;
  const cb = cuerpo.capa ?? 10;
  const vc = K.geo(cuerpo.id).vista ?? [0, 0];
  const out = [];
  A.casa.forEach((c, j) => {
    const g = K.geo(c.pieza);
    if (!g.radial && difVista(g.vista, K.geo(Tc.pieza).vista) <= 15 && difVista(g.vista, vc) > 15) return;   // pieza modelada para otra vista: latente aquí
    const [u0, fz] = Mh.coords(c.pos);
    let u = clip(u0, 0.0, 1.0);
    if (Rh && u <= Rh.ut0) {
      if (u <= Rh.uc) u = (u * Rt.uc) / Math.max(Rh.uc, 1e-6);   // en la cabeza: misma fracción de la cabeza
      else u = Rt.uc + ((u - Rh.uc) / Math.max(Rh.ut0 - Rh.uc, 1e-6)) * (Rt.ut0 - Rt.uc);   // en el cuello: misma fracción del cuello
    }
    const pos = sobreCuerpo(Mt, Mt.punto(u, clip(fz, 0.0, 1.0)));
    const Lh = lin({ escala: c.escala, ang: c.ang, voltear: c.signo[1] < 0 && esc2(c.escala)[1] > 0 });
    const s = f > 0 ? tope(K, c.pieza, f, tipo, Mt.area) / f : 1.0;
    const [ang, esc, vol] = desdeMatriz(mesc(mmul(mmul(Bt, mT(Bh)), Lh), f * s));
    const p = { id: c.pieza, pos: [r4(pos[0]), r4(pos[1])], ang, escala: esc, capa: cb + c.capa, rol: c.rol ?? "otro", _casa: j };
    if (vol) p.voltear = true;
    if (c.capa < 0) p.oscurecer = 0.25;
    out.push(conColor(p, c));
  });
  return out;
}

/** Coloca las piezas que cuelgan de otra (ojo de la cabeza, anémonas de la pinza) siguiendo a su pieza padre. */
export function colgar(K, padres, hijas) {
  const out = [];
  for (const h of hijas) for (const p of padres) {
    if ((p._casa ?? null) !== h.padre) continue;
    const Lp = lin(p);
    const d = mvec(Lp, h.d);
    const [ang, esc, vol] = desdeMatriz(mmul(Lp, [h.m[0][0], h.m[0][1], h.m[1][0], h.m[1][1]]));
    const q = { id: h.pieza, pos: [r4(p.pos[0] + d[0]), r4(p.pos[1] + d[1])], ang, escala: esc, capa: (p.capa ?? 10) + h.capa, rol: h.rol ?? "otro" };
    if (vol) q.voltear = true;
    for (const c of ["color", "color_zona", "oscurecer"]) if (c in h) q[c] = h[c];
    out.push(q);
  }
  return out;
}

/** Genotipo de forma → montaje normal (objeto con el formato de montajes/*.json). */
export function montar(K, g, pose = null, mid = "criatura") {
  const P = K.plano(g.plano);
  const C = P.cuerpos[g.cuerpo];
  if (!C) throw new Error(`el plano «${g.plano}» no tiene el cuerpo ${g.cuerpo}`);
  pose = pose || C.principal;
  const ga = g.alelos || {}, gk = g.k || {}, gn = g.n || {};
  // plantilla: la de la especie (de las que usan este cuerpo) cuyos alelos más se parecen al genotipo; así una especie
  // real sale idéntica a su montaje y un híbrido parte de su pariente más cercano
  let mejor = null, punt = -Infinity;
  for (const m_ of Object.keys(C.plantillas || {})) {
    if (!(pose in C.plantillas[m_])) continue;
    const ia = P.individuos[m_].alelos;
    let v = 0;
    for (const [r, a] of Object.entries(ia)) if ((ga[r] ?? null) === (a ?? null)) v += 1;
    for (const r of Object.keys(ga)) if (ga[r] && !(r in ia)) v -= 0.5;
    if (m_ === g.plantilla) v += 0.25;
    if (v > punt) { punt = v; mejor = m_; }
  }
  const T = mejor ? C.plantillas[mejor][pose] : C.poses[pose];
  if (!T) throw new Error(`el cuerpo ${g.cuerpo} no tiene la pose «${pose}»`);
  const col = T.colocacion;
  const [kx, kz] = (g.cuerpo_k || [1.0, 1.0]).map((v) => clip(v, 0.85, 1.2));
  const estira = kx !== 1.0 || kz !== 1.0;
  const cuerpo = { id: T.pieza, pos: (col.pos || [0, 0]).slice(), capa: col.capa ?? 10, rol: "cuerpo" };
  for (const q of ["ang", "voltear", "color", "color_zona"]) if (q in col) cuerpo[q] = col[q];
  const [sx, sz] = esc2(col.escala ?? 1.0);
  if (estira || "escala" in col) cuerpo.escala = [r4(sx * kx), r4(sz * kz)];
  const Mdef = mmul(lin(cuerpo), minv(lin(col)));
  const pb = cuerpo.pos;
  const tp = (p) => {   // los anclajes siguen al cuerpo cuando los genes 4 y 5 lo estiran
    if (estira) { const q = mvec(Mdef, [p.pos[0] - pb[0], p.pos[1] - pb[1]]); p.pos = [r4(pb[0] + q[0]), r4(pb[1] + q[1])]; }
    return p;
  };
  let piezas = [cuerpo];
  const tMid = [T.de_montaje.split("@")[0]];
  cuerpo._de = tMid;
  const indNativo = mejor ? P.individuos[mejor] : Object.values(P.individuos).find((i) => i.cuerpo === g.cuerpo) || null;
  const expresado = {};
  const porRanura = new Map();
  for (const [r, insts] of Object.entries(T.anclajes)) {
    const R = P.ranuras[r];
    if (R.fija) { porRanura.set(r, insts.map((i) => tp({ ...clona(i), _de: tMid }))); continue; }
    const nat = indNativo ? indNativo.alelos[r] ?? null : null;
    let aid = ga[r] ?? null;   // ranura que el genotipo no trae o trae a null: alelo «ninguno», no se dibuja
    if (aid == null) continue;
    if (!(P.alelos[r] && aid in P.alelos[r])) { aid = nat; if (aid == null) continue; }
    const k = clip(gk[r] ?? 1.0, 0.2, 4.0);
    const kNat = indNativo ? indNativo.k?.[r] ?? 1.0 : 1.0;
    const nativo = aid === nat;
    const kk = nativo ? k / kNat : k;
    // repeticiones: el gen cuenta las de la pose principal de la especie; en otra pose se escala en proporción
    let n = gn[r] ?? null;
    const nRef = indNativo ? indNativo.n?.[r] ?? null : null;
    if (n != null && nRef) n = n === nRef ? null : Math.max(1, redE((n * insts.length) / nRef));
    if (n === insts.length) n = null;
    const ps = colocar(K, P, T, r, P.alelos[r][aid], n, Math.abs(kk - 1) > 0.02 ? kk : 1.0, nativo, pose).map(tp);
    const nativas = new Set(insts.map((i) => i.pieza));
    for (const p_ of ps) {   // de qué especie viene cada pieza (para trasladar su color propio a la paleta de la cría)
      let propia = nativo;
      if (!propia) { propia = !!p_._nativa; delete p_._nativa; }
      p_._de = propia || nativas.has(p_.id) ? tMid : P.alelos[r][aid].de;
    }
    porRanura.set(r, ps);
    expresado[r] = aid;
  }
  // ranuras del genotipo que este cuerpo no ancla (mismo plano): se transfiere el anclaje de casa del alelo
  const ojos = porRanura.get("ojo") || [];
  for (const [r, aid] of Object.entries(ga)) {
    if (!(aid && !(r in T.anclajes) && P.alelos[r] && aid in P.alelos[r] && !P.ranuras[r].fija)) continue;
    if (P.ranuras[r].cuelga_de || !(P.transfiere ?? true)) continue;   // en familias heterogéneas, lo que el cuerpo no ancla queda latente
    let otra = false;   // este cuerpo la ancla en otra pose: aquí queda oculta (patas recogidas al flotar o bucear)
    for (const Ps of Object.values(C.plantillas || {})) for (const Pp of Object.values(Ps)) if (r in Pp.anclajes) otra = true;
    if (otra) continue;
    const ps = transferir(K, P, T, cuerpo, P.alelos[r][aid], clip(gk[r] ?? 1.0, LIM_K[0], LIM_K[1]), ojos, P.ranuras[r].tipo);
    for (const p_ of ps) p_._de = P.alelos[r][aid].de;
    porRanura.set(r, ps);
    expresado[r] = aid;
  }
  // ranuras que cuelgan de otra pieza: si su padre ya no es el del cuerpo, siguen al padre nuevo (o desaparecen)
  for (const [r, R] of Object.entries(P.ranuras)) {
    const pr = R.cuelga_de;
    if (!pr) continue;
    const natP = indNativo ? indNativo.alelos[pr] ?? null : null;
    if ((expresado[pr] ?? null) === natP && pr in T.anclajes) continue;
    porRanura.delete(r);
    // las hijas se guardan en las coordenadas de la pieza padre de la pose principal: en una pose cuyas piezas son otro
    // render (`sufijo_pose`: cangrejos de perfil) no valen, y la ranura que cuelga desaparece
    if (porRanura.has(pr) && expresado[pr] && !P.sufijo_pose?.[T.pose ?? pose]) {
      const hs = P.alelos[pr][expresado[pr]].hijas?.[r] || [];
      const ps = colgar(K, porRanura.get(pr), hs);
      for (const p_ of ps) p_._de = P.alelos[pr][expresado[pr]].de;
      porRanura.set(r, ps);
    }
  }
  for (const inj of g.injertos || []) {
    const [nuevas, sustituye] = injertar(K, g, T, cuerpo, piezas, inj, ojos);
    for (const p_ of nuevas) p_._injerto = true;
    if (sustituye) porRanura.set(sustituye, nuevas);
    else if (nuevas.length) {
      const key = "injerto:" + inj.de + ":" + inj.ranura;
      if (!porRanura.has(key)) porRanura.set(key, []);
      porRanura.get(key).push(...nuevas);
    }
  }
  // cada pieza de una ranura que cuelga de otra dice sobre cuál va: `padre` = {id, pos} de la pieza más cercana de su
  // ranura padre. No cambia el dibujo; lo lee el movimiento propio del Laboratorio para que la hija siga a su padre
  // cuando este gira (lab/js/nado.js, CUELGA; kit/NADO.md, «Piezas hijas»)
  for (const [r, R] of Object.entries(P.ranuras)) {
    const hs = R.cuelga_de ? porRanura.get(r) : null, ps = R.cuelga_de ? porRanura.get(R.cuelga_de) : null;
    if (!hs || !ps || !ps.length) continue;
    const d = (a, b) => Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1]);
    for (const h of hs) { const pa = ps.reduce((a, b) => (d(b, h) < d(a, h) ? b : a)); h.padre = { id: pa.id, pos: pa.pos.slice() }; }
  }
  for (const ps of porRanura.values()) piezas.push(...ps);
  piezas = piezas.map((p, i) => [p, i]).sort((a, b) => (a[0].capa ?? 0) - (b[0].capa ?? 0) || a[1] - b[1]).map((x) => x[0]);
  recolorear(K, g, piezas, cuerpo);
  for (const p of piezas) for (const q of ["_casa", "_de", "_injerto", "_nativa"]) delete p[q];
  const extra = { ...(T.extra || {}) };
  if ("suelo" in extra) {   // el suelo de la pose sigue a las patas nuevas
    const nat = [];
    for (const ins of Object.values(T.anclajes)) for (const i of ins) nat.push({ ...i, id: i.pieza });
    nat.push({ ...col, id: T.pieza });
    const z0 = Math.min(...nat.map((p) => cajaMundo(K, p)[1]));
    const z1 = Math.min(...piezas.map((p) => cajaMundo(K, p)[1]));
    extra.suelo = r4(extra.suelo + z1 - z0);
  }
  const genotipo = {};
  for (const q of ["plano", "cuerpo", "alelos", "n", "k", "cuerpo_k", "injertos", "latentes", "de", "plantilla", "recolor", "bases"]) if (q in g) genotipo[q] = g[q];
  return { id: mid, plano: P.planos_montaje && P.planos_montaje.length ? P.planos_montaje[0] : g.plano, pose, piezas, colores: g.colores || {}, genotipo, ...extra };
}

// ------------------------------------------------------------------ color
// colorsys de Python, tal cual (h, l, s en 0..1)
function rgbHls(c) {
  const r = +c[0], g = +c[1], b = +c[2];
  const maxc = Math.max(r, g, b), minc = Math.min(r, g, b), sumc = maxc + minc, rangec = maxc - minc;
  const l = sumc / 2.0;
  if (minc === maxc) return [0.0, l, 0.0];
  const s = l <= 0.5 ? rangec / sumc : rangec / (2.0 - maxc - minc);
  const rc = (maxc - r) / rangec, gc = (maxc - g) / rangec, bc = (maxc - b) / rangec;
  let h = r === maxc ? bc - gc : g === maxc ? 2.0 + rc - bc : 4.0 + gc - rc;
  h = pymod(h / 6.0, 1.0);
  return [h, l, s];
}
function hlsRgb(h, l, s) {
  if (s === 0.0) return [l, l, l];
  const m2 = l <= 0.5 ? l * (1.0 + s) : l + s - l * s;
  const m1 = 2.0 * l - m2;
  const v = (hue) => {
    hue = pymod(hue, 1.0);
    if (hue < 1 / 6) return m1 + (m2 - m1) * hue * 6.0;
    if (hue < 0.5) return m2;
    if (hue < 2 / 3) return m1 + (m2 - m1) * (2 / 3 - hue) * 6.0;
    return m1;
  };
  return [v(h + 1 / 3), v(h), v(h - 1 / 3)];
}
const esRgb = (v) => Array.isArray(v) && v.length === 3;
const sinTildes = (v) => String(v ?? "none").toLowerCase().replace(/[áéíóúñ]/g, (c) => ({ á: "a", é: "e", í: "i", ó: "o", ú: "u", ñ: "n" }[c])).trim();
function es(v, dom) {
  const a = sinTildes(v), b = sinTildes(dom);
  return a === b || (a.length >= 3 && b.startsWith(a)) || a.startsWith(b);
}

/**
 * Intermedia: tono por el camino más corto de la rueda, luminosidad y saturación medias. Un gris no tiene tono: manda
 * el del otro. Con `cruzaRueda = false` (tanques reales, decisión del dueño del 16-12-2026) la cría no saca tonos que no
 * tenía ningún progenitor: si los dos tonos están a 60° o menos se mezclan; si están más lejos, hereda el tono de uno
 * de los dos (al azar) y solo se acerca un 25 % al otro en luminosidad y saturación.
 */
export function mezclaColor(a, b, t = 0.5, rng = null, cruzaRueda = true) {
  let ha = rgbHls(a), hb = rgbHls(b), h;
  if (ha[2] < 0.12 || hb[2] < 0.12) h = ha[2] < hb[2] ? hb[0] : ha[0];
  else {
    const d = pymod(hb[0] - ha[0] + 0.5, 1.0) - 0.5;
    if (!cruzaRueda && Math.abs(d) > 1.0 / 6.0) {
      if (rng && rng.random() < 0.5) [ha, hb] = [hb, ha];
      return hlsRgb(ha[0], ha[1] + (hb[1] - ha[1]) * 0.25, ha[2] + (hb[2] - ha[2]) * 0.25).map(r3);
    }
    h = pymod(ha[0] + d * t, 1.0);
  }
  return hlsRgb(h, ha[1] + (hb[1] - ha[1]) * t, ha[2] + (hb[2] - ha[2]) * t).map(r3);
}

/**
 * Color propio de una pieza llevado de la paleta de su especie a la de la cría: conserva su diferencia de tono y de luz
 * con el color base, de modo que un pico más oscuro que el cuerpo sigue siéndolo. Con la misma base no cambia.
 */
export function trasladarColor(c, baseCasa, baseNueva) {
  if (!(esRgb(c) && esRgb(baseCasa) && esRgb(baseNueva)) || (baseCasa[0] === baseNueva[0] && baseCasa[1] === baseNueva[1] && baseCasa[2] === baseNueva[2])) return c;
  let [h, l, s_] = rgbHls(c);
  const [h0, l0, s0] = rgbHls(baseCasa), [h1, l1, s1] = rgbHls(baseNueva);
  if (s_ > 0.06) {
    if (s0 > 0.06 && s1 > 0.06) h = pymod(h + (h1 - h0), 1.0);
    s_ = clip(s_ * clip(s1 / Math.max(s0, 0.05), 0.5, 2.0), 0.0, 1.0);
  }
  l = clip(l + (l1 - l0), 0.02, 0.98);
  return hlsRgb(h, l, s_).map(r3);
}

// cada campo de `colores` con la herencia de su gen (genes 41–56 y 96–115)
export const COLOR_RGB = ["base", "second", "fin", "iris", "acento", "zona_tono", "aleta_tono"];   // tono por el camino corto, luz y saturación medias
export const COLOR_NUM = ["belly", "spec", "gloss", "translucent", "patron_d", "patron_c", "patron2_d", "patron2_c", "patron_ang", "luz2", "sat2"];
export const COLOR_DOMINA = { acabado: "mate", pigmento: "normal", acento_uso: "ninguno", aletas_modo: "como el cuerpo",
  vientre_modo: "claro", patron_zona: "todo el cuerpo", patron2_zona: "todo el cuerpo",
  aletas_patron: "liso", zona_color: "ninguna", aleta_color: "ninguna", aletas_patron_en: "todas" };
// campos que solo valen si su gen discreto se expresa
const COLOR_DEPENDE = { acento: "acento_uso", zona_tono: "zona_color", aleta_tono: "aleta_color", patron2_zona: "patron2",
  patron2_d: "patron2", patron2_c: "patron2" };

/**
 * Paleta de una cría F1 (progenitores tomados como homocigotos), campo a campo con la herencia de su gen.
 * `fantasia`: tanque F1, F2 o F3 (mezcla de tonos por el camino corto); si no, la regla de los tanques reales.
 */
export function mezclarColores(ca, cb, rng, fantasia = false) {
  const out = {};
  const val = (c, k) => (k === "aletas_modo" && !(k in c) ? (esRgb(c.fin) ? "propio" : "como el cuerpo") : k in c ? c[k] : COLOR_DOMINA[k]);
  for (const [k, dom] of Object.entries(COLOR_DOMINA)) {   // discretos con dominante: si una copia lo es, se ve; si no, una de las dos
    const a = val(ca, k), b = val(cb, k);
    if (a == null && b == null) continue;
    const x = es(a, dom) || es(b, dom) ? dom : rng.choice([a, b]);
    if (!es(x, dom) || k === "aletas_modo") out[k] = x;
  }
  // patrón (47) y segundo patrón (105): codominantes
  const pa = String(ca.patron ?? "liso").split("+")[0], pb = String(cb.patron ?? "liso").split("+")[0];
  if (es(pa, "liso") || pa === pb) out.patron = es(pa, "liso") ? cb.patron ?? "liso" : ca.patron;
  else if (es(pb, "liso")) out.patron = ca.patron;
  else out.patron = pa + "+" + pb;
  const p2 = [ca, cb].filter((c) => c.patron2).map((c) => c.patron2);
  if (p2.length) out.patron2 = rng.choice(p2);
  for (const k of COLOR_RGB) {   // continuos de color: intermedia
    const a = ca[k], b = cb[k];
    if (esRgb(a) && esRgb(b)) out[k] = mezclaColor(a, b, 0.5, rng, fantasia);
    else if (esRgb(a) || esRgb(b)) out[k] = (esRgb(a) ? a : b).slice();
    else if (esNum(a) && esNum(b)) out[k] = r3((a + b) / 2);
    else if (a != null || b != null) out[k] = a != null ? a : b;
  }
  for (const k of COLOR_NUM) {   // continuos: intermedia
    const a = ca[k], b = cb[k];
    if (esNum(a) && esNum(b)) out[k] = r3((a + b) / 2);
    else if (a != null || b != null) out[k] = a != null ? a : b;
  }
  for (const k of new Set([...Object.keys(ca), ...Object.keys(cb)])) {   // lo demás (semilla, cubierta…): de uno de los dos
    if (k in out || k in COLOR_DOMINA || COLOR_RGB.includes(k) || COLOR_NUM.includes(k) || k === "patron" || k === "patron2") continue;
    out[k] = rng.choice([ca, cb].filter((c) => k in c).map((c) => c[k]));
  }
  for (const [k, de] of Object.entries(COLOR_DEPENDE))   // campos de un gen que no se expresa: fuera
    if (k in out && !(de in out) && !(k === "acento" && esNum(out[k]))) delete out[k];
  if (!es(out.aletas_modo ?? "propio", "propio")) delete out.fin;
  if (es(out.aletas_modo ?? "", "como el cuerpo") || (es(out.aletas_modo ?? "", "propio") && !esRgb(out.fin))) delete out.aletas_modo;
  return out;
}

function baseCasa(K, g, de) {
  for (const m_ of de || []) if (g.bases && m_ in g.bases) return g.bases[m_];
  for (const m_ of de || []) { const b = K.baseDe(m_); if (esRgb(b)) return b; }
  return null;
}

/**
 * Solo en crías y quimeras (`recolor`): el color propio de cada pieza se traslada de la paleta de su especie a la de la
 * criatura; una pieza injertada de otro plano pierde el suyo y toma el del cuerpo que la recibe.
 */
export function recolorear(K, g, piezas, cuerpo) {
  const base = g.colores?.base;
  if (!g.recolor || !esRgb(base)) return;
  const orden = [cuerpo, ...piezas.filter((p) => p !== cuerpo)];   // el cuerpo primero: los injertos copian su color final
  for (const p of orden) {
    if (p._injerto) {
      delete p.color; delete p.color_zona;
      if (p.rol === "cuerpo") p.rol = "otro";   // una pieza injertada no repite el patrón ni el vientre del cuerpo
      if ("color" in cuerpo && p.rol !== "ojo") p.color = cuerpo.color;
      continue;
    }
    const bc = baseCasa(K, g, p._de);
    for (const q of ["color", "color_zona"]) if (esRgb(p[q]) && bc) p[q] = trasladarColor(p[q], bc, base);
  }
}

// ------------------------------------------------------------------ herencia
// dominancia por gen de la Tabla de genes, aplicada a la ranura que gobierna: «ninguno» domina en 29, 30, 35–39
export const DOMINA_AUSENTE = new Set([29, 30, 35, 36, 37, 38, 39]);
export const TIPOS_INJERTABLES = ["pinza", "pata", "pata_del", "cola", "dorsal", "anal", "boca", "antena", "brazos", "concha", "ojo", "cabeza"];
const esFantasia = (tanque) => String(tanque ?? "").toUpperCase().startsWith("F");

/** Cría de dos genotipos en un tanque. Mismo plano: herencia por ranura. Planos distintos: ver `quimera`. */
export function cruzar(K, ga, gb, rng, tanque = null, injertosF1 = null) {
  if (ga.plano !== gb.plano) return rng.random() < 0.5 ? quimera(K, ga, gb, rng, null, tanque, injertosF1) : quimera(K, gb, ga, rng, null, tanque, injertosF1);
  const P = K.plano(ga.plano);
  const pa = rng.random() < 0.5 ? ga : gb;
  const h = { plano: ga.plano, cuerpo: pa.cuerpo, alelos: {}, n: {}, k: {}, injertos: [], de: [...(ga.de || []), ...(gb.de || [])],
    plantilla: pa.plantilla ?? null, recolor: true, bases: { ...(ga.bases || {}), ...(gb.bases || {}) } };
  for (const r of new Set([...Object.keys(ga.alelos), ...Object.keys(gb.alelos)])) {
    const R = P.ranuras[r];
    const a = ga.alelos[r] ?? null, b = gb.alelos[r] ?? null;
    let x;
    if (a == null || b == null) {   // uno de los dos no la tiene: «ninguno»
      if (R.genes.some((n) => DOMINA_AUSENTE.has(n))) x = rng.random() < 0.75 ? null : a || b;   // domina ausente (se deja un 25 % para verlo en F1)
      else x = rng.choice([a, b]);
    } else x = rng.choice([a, b]);   // dos alelos «propios» distintos: aleatoria (estructurales, no se mezclan)
    h.alelos[r] = x;
    const src = x === a ? ga : gb;
    if (x != null) {
      const na = ga.n[r] ?? null, nb = gb.n[r] ?? null;
      // repeticiones (genes 8, 9 y 18): intermedia entre los dos, o la del que la tenga (un haz no declara cuántos)
      h.n[r] = !(R.gen_n && na && nb) ? src.n[r] ?? null : rng.choice([na, nb, redE((na + nb) / 2)]);
      const ka = ga.k[r] ?? 1.0, kb = gb.k[r] ?? 1.0;
      h.k[r] = r3(clip((ka + kb) / 2 + rng.gauss(0, 0.05), LIM_K[0], LIM_K[1]));   // continuo: intermedia
    }
  }
  const ka = ga.cuerpo_k || [1, 1], kb = gb.cuerpo_k || [1, 1];
  h.cuerpo_k = [0, 1].map((i) => r3((ka[i] + kb[i]) / 2 + rng.gauss(0, 0.02)));
  h.colores = mezclarColores(ga.colores || {}, gb.colores || {}, rng, esFantasia(tanque));
  return h;
}

/**
 * Cría entre planos distintos: cuerpo, plano y paleta de `ga`; las ranuras de `gb` entran como injertos.
 * - `fuerza` (lista de ranuras de gb): se expresan esas y solo esas.
 * - Si el cuerpo tiene ranura homóloga, la del donante compite al 50 % con la propia.
 * - Si no la tiene, depende del tanque: en Sin reglas (`tanque = "F3"`) los injertos SE EXPRESAN YA EN LA PRIMERA CRÍA,
 *   con un 50 % cada uno; en cualquier otro manda la Tabla de genes (en los genes 29, 30 y 35–39 «domina ninguno»: el
 *   injerto queda en `latentes` y aparecería en F2). `injertosF1` (true/false) fuerza una u otra cosa.
 */
export function quimera(K, ga, gb, rng, fuerza = null, tanque = null, injertosF1 = null) {
  if (injertosF1 == null) injertosF1 = String(tanque) === TANQUE_SIN_REGLAS;
  const PB = K.plano(gb.plano), PA = K.plano(ga.plano);
  const h = copia(ga);
  h.de = [...(ga.de || []), ...(gb.de || [])];
  h.injertos = [...(ga.injertos || [])];
  h.latentes = [...(ga.latentes || [])];
  h.recolor = true;
  const tiposA = new Set(Object.keys(ga.alelos).filter((r) => ga.alelos[r]).map((r) => PA.ranuras[r].tipo));
  for (const [r, aid] of Object.entries(gb.alelos)) {
    const R = PB.ranuras[r];
    if (!aid || !TIPOS_INJERTABLES.includes(R.tipo) || R.fija || R.cuelga_de) continue;
    const inj = { de: gb.plano, ranura: r, alelo: aid, n: gb.n[r] ?? null, k: gb.k[r] ?? 1.0 };
    let expresa;
    if (fuerza != null) expresa = fuerza.includes(r);
    else if (tiposA.has(R.tipo) || injertosF1 || !R.genes.some((n) => DOMINA_AUSENTE.has(n))) expresa = rng.random() < 0.5;
    else { expresa = false; h.latentes.push(inj); }
    if (expresa) h.injertos.push(inj);
  }
  h.colores = { ...(ga.colores || {}) };   // paleta del progenitor que da el cuerpo (sin pérdida de color en fantasía)
  return h;
}

/**
 * ¿Pueden criar estos dos genotipos en ese tanque? (kit/FORMA_PLANOS.md, sección d)
 *   misma familia de forma           → {modo: "mismo"}: herencia por ranura, en cualquier tanque
 *   familias distintas, fantasía     → {modo: "quimera"}: en F3 los injertos se ven en la primera cría; en F1 y F2 los de
 *                                      ranura sin homóloga con «domina ninguno» quedan latentes
 *   familias distintas, tanque real  → {modo: "quimera"} si son del mismo grupo (VP, VT, AR…); si no, {modo: "incompatible"}
 */
export function compatibilidad(K, ga, gb, tanque) {
  const PA = K.plano(ga.plano), PB = K.plano(gb.plano);
  const fantasia = esFantasia(tanque), f3 = String(tanque) === TANQUE_SIN_REGLAS;
  if (ga.plano === gb.plano) return { modo: "mismo", fantasia, injertosF1: f3, grupos: [PA.grupo, PB.grupo] };
  if (fantasia) return { modo: "quimera", fantasia, injertosF1: f3, grupos: [PA.grupo, PB.grupo] };
  if (PA.grupo && PA.grupo === PB.grupo && PA.grupo !== "✦") return { modo: "quimera", fantasia, injertosF1: false, grupos: [PA.grupo, PB.grupo] };
  return { modo: "incompatible", fantasia, injertosF1: false, grupos: [PA.grupo, PB.grupo],
    motivo: `En un tanque real solo crían entre sí planos del mismo grupo: ${PA.nombre || PA.plano} es del grupo ${PA.grupo} y ${PB.nombre || PB.plano} del grupo ${PB.grupo}. Elige Carcinización, Caldo primordial o Sin reglas para cruzarlos.` };
}

/** Poses que tiene el cuerpo de un genotipo (la principal, primero). */
export function posesDe(K, g) {
  const C = K.plano(g.plano).cuerpos[g.cuerpo];
  const ps = new Set([C.principal]);
  for (const Ps of [C.poses, ...Object.values(C.plantillas || {})]) for (const p of Object.keys(Ps)) ps.add(p);
  return [...ps];
}

/** Para comparar montajes pieza a pieza (el `_norma` de montar_plano.py, sin ordenar). */
export function norma(ps) {
  return ps.map((p) => {
    const [sx, sz] = esc2(p.escala ?? 1.0);
    return { id: p.id, x: r4((p.pos || [0, 0])[0]), z: r4((p.pos || [0, 0])[1]), ang: r2(wrap(p.ang ?? 0)), sx: r4(sx), sz: r4(sz), capa: p.capa ?? null,
      voltear: !!p.voltear, rol: p.rol ?? "cuerpo", color: JSON.stringify(p.color ?? null), color_zona: JSON.stringify(p.color_zona ?? null),
      oscurecer: r4(p.oscurecer ?? 0.0) };
  });
}
