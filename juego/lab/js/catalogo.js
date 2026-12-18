// Vista Catálogo (maqueta para verificar la propuesta de diseño): álbum de los 39 tanques, Especies nuevas, Océano y
// Legendarios → ficha de laboratorio (pestañas Genoma, Linaje, Notas y variantes) → volver. Las criaturas se dibujan
// en vivo con el motor del Laboratorio (montaje.js + gl.js) y se copian a lienzos 2D colocados en la página.
// Lo real: las especies de cada tanque, su aspecto y los genes que se expresan, sacados de cada ficha
// (out/catalogo.json). Lo de ejemplo: el estado de la partida (qué está descubierto, contadores, variantes, océano,
// legendarios, linajes, notas), que sale de UN archivo: lab/demo/partida_demo.json (lo genera
// lab/demo/generar_partida.py; modelo en kit/CATALOGO.md).
// Rendimiento: solo existen los lienzos de la vista abierta; cada miniatura se dibuja una vez cuando entra en
// pantalla (las siluetas de las no descubiertas son una imagen compartida, sin lienzo); solo se animan la carta
// seleccionada, la que tiene el ratón encima y la criatura grande; las escenas se sueltan al terminar y las
// texturas se liberan por antigüedad al pasar de un presupuesto y todas al salir de la vista.
import * as GN from "./genes.js";
import { buildFish, buildMontaje, OUT, acabadoDe, pigmentoDe } from "./montaje.js";
import { GENES as GENES_DOC, CROMOSOMAS } from "./catalogo_genes.js";
import { kitDe, montar } from "./planos.js";
// la tabla completa (119 genes: documento, 96–115 de color y 116–119 de la forma heredable); si a la tabla le faltara
// alguno de los de forma, se toma de genes.js
const GENES = [...GENES_DOC, ...GN.GENES_FORMA.filter((g) => !GENES_DOC.some((d) => d.n === g.n))].sort((a, b) => a.n - b.n);
const GEN = Object.fromEntries(GENES.map((g) => [g.n, g]));
import { LEGENDARIOS, LEGENDARIO } from "./catalogo_legendarios.js";

const PARTIDA = "demo/partida_demo.json";
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fecha = (iso) => { if (!iso) return "—"; const [, m, d] = iso.split("-").map(Number); return `${d} ${MESES[m - 1]}`; };
const num = (v, d = 2) => (+v).toLocaleString("es", { minimumFractionDigits: d, maximumFractionDigits: d });
const cmTxt = (cm) => {
  if (cm == null) return "?";
  cm = +cm;
  if (cm >= 100) return (cm / 100).toLocaleString("es", { maximumFractionDigits: 1 }) + " m";
  if (cm < 0.1) return (cm * 10000).toLocaleString("es", { maximumFractionDigits: 0 }) + " µm";
  return cm.toLocaleString("es", { maximumFractionDigits: 1 }) + " cm";
};
const norm = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const TIPOS = { especie_base: "Especie base", especie_nueva: "Especie nueva", en_prueba: "En prueba", variante: "Variante", individuo: "Individuo del linaje" };
const CORTOS = ["Plano", "Cabeza", "Aletas", "Cubierta", "Color", "Patrón", "Rasgos", "Comportamiento", "Fisiología"];
const SIL = [0.17, 0.25, 0.31];      // color plano de las siluetas
const SIL_FONDO = [0.047, 0.094, 0.13];
/** Silueta genérica de las no descubiertas: un pez base sencillo, la misma para todas (no da pistas de forma). */
const GENERICA = { id: "_generica", nombre: "Sin descubrir", plano: "pez", cm: 5, cuerpo: "cuerpo_pez_fusiforme", cola: "cola_horquillada", dorsal: "dorsal_simple",
  anal: "anal_normal", pectoral: "pectoral_normales", pelvica: "pelvica_normales", ojo: "ojo_normal", boca: "boca_normal", patron: "liso", base: [0.5, 0.5, 0.5] };
// Rasgos clave (kit/CATALOGO.md): los del documento + tamaño (2), tipo de ojo (16), dorsal (22) y adorno de cabeza (36).
const CLAVE = { 1: "plano", 116: "variante de cuerpo", 2: "tamaño", 4: "alargamiento", 5: "compresión", 16: "tipo de ojo", 20: "cola", 22: "dorsal", 36: "adorno de cabeza", 41: "tono base", 47: "patrón" };
const ORDEN_CLAVE = [1, 116, 2, 4, 5, 16, 20, 22, 36, 41, 47];
/** Rasgos clave de forma. En las criaturas que no son pez salen de su genotipo de forma (js/planos.js; kit/FORMA_PLANOS.md, sección c). */
// El 116 (variante de cuerpo) solo lo tienen los que no son pez: entre dos peces no se compara (su arquetipo ya cuenta en 4 y 5)
// y entre un pez y otro plano siempre es distinto.
const CLAVE_FORMA = [116, 4, 5, 16, 20, 22, 36];
/** Alargamiento y compresión nominales de cada arquetipo de cuerpo (se multiplican por los genes 4 y 5 y se agrupan en bandas de 0,2). */
const ARQ = { fusiforme: [1, 1], alargado: [1.4, 1], anguila: [2, 1], anguiliforme: [2, 1], cinta: [2.2, 0.8], cuchillo: [1.5, 1.2], vibora: [1.8, 1],
  torpedo: [1.2, 1], arowana: [1.4, 1], siluro: [1.4, 0.9], esturion: [1.5, 0.9], navaja: [1.6, 1.2], robusto: [0.9, 1.15], mero: [0.9, 1.1],
  lobo: [1.1, 1], alto: [0.8, 1.4], disco: [0.6, 1.7], hacha: [0.7, 1.6], romboidal: [0.8, 1.4], hoja: [0.8, 1.4], oval: [0.8, 1.2],
  globoso: [0.6, 1.1], cabezon: [0.8, 1], coridora: [0.85, 1.1], deprimido: [1, 0.5], banjo: [0.9, 0.5], blobfish: [0.7, 0.8], lumpo: [0.7, 1],
  // los seis que faltaban (propuestos: por la proporción de su pieza frente a la del arquetipo del que salen)
  anguila_electrica: [2, 1], coridora_esbelta: [1, 1.1], cuchillo_alto: [0.9, 1.3], esturion_beluga: [1.3, 0.9], lobo_atlantico: [1, 1], siluro_cabezon: [1.4, 0.9] };
const ALBUM = ["especie_base", "especie_nueva", "en_prueba"];                 // tipos que tienen carta propia en el álbum
const CON_FICHA = [...ALBUM, "variante", "individuo"];
/** Fantasía 3 no tiene fichas ni escena: no hay especies base, solo especies nuevas nacidas allí e invitadas. */
const SIN_REGLAS = { id: "F3", nombre: "Sin reglas", fantasia: true,
  linea: "El tanque donde todo vale. No tiene especies propias: entra cualquier criatura de cualquier otro tanque, real o de fantasía, y se cruza con cualquier otra." };
const ESTADOS = [["todas", "Todas"], ["descubiertas", "Descubiertas"], ["por_descubrir", "Por descubrir"], ["con_variantes", "Con variantes"], ["con_estrella", "Con estrella"]];
const PESTANAS = [["tanque", "Por tanque"], ["nuevas", "Especies nuevas"], ["oceano", "Océano"], ["legendarios", "Legendarios"]];
/** Memoria de texturas que el Catálogo se permite antes de soltar las que llevan más tiempo sin usarse (MiB, con mipmaps). */
const PRESUPUESTO_TEX_MB = 192;
/** Tiempo de un cuadro que se puede gastar en miniaturas quietas (ms): pasado ese tiempo, las demás esperan al cuadro siguiente. */
const LIMITE_QUIETAS_MS = 6;
/** Miniaturas ya dibujadas que se guardan para volver a un tanque sin montar nada (MiB de píxeles; las más antiguas se tiran). */
const LIMITE_MINIS_MB = 32;
const MAX_RESULTADOS = 48;

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else if (k === "style") e.setAttribute("style", v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
const pl = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const ejemplo = (txt = "datos de ejemplo") => el("span", { class: "cat-ejemplo", title: "Inventado para la maqueta (lab/demo/partida_demo.json, generado por lab/demo/generar_partida.py). El juego aún no existe." }, txt);

/** Lienzo donde se copia una criatura dibujada por el motor (f = a color). Clave: «f:<id>» o «f:<id>@macho|hembra». */
const arte = (modo, id, cls = "", extra = {}) => el("canvas", { class: "cat-arte " + cls, "data-cv": `${modo}:${id}`, ...extra });
/** Silueta de las no descubiertas: una sola imagen para todas (variable CSS --cat-sil), sin lienzo ni escena propios. */
const silueta0 = (cls = "") => el("div", { class: "cat-arte cat-arte-sil " + cls, "aria-hidden": "true" });

function fit(b, w, h, margin, amp) {
  const bw = Math.max(0.05, b[2] - b[0]), bh = Math.max(0.05, b[3] - b[1] + amp);
  return { cx: (b[0] + b[2]) / 2, cz: (b[1] + b[3]) / 2, scale: Math.min(w / (bw * margin), h / (bh * margin)) };
}
const ordenTanque = (a, b) => { const fa = /^F/.test(a), fb = /^F/.test(b); return fa - fb || parseFloat(a.replace("F", "")) - parseFloat(b.replace("F", "")); };

// ------------------------------------------------------------------ herencia (Tabla de genes)
/** Lo que se ve con dos copias, según la regla de herencia del gen. */
export function resolverHerencia(n, a, b) {
  const g = GEN[n];
  const h = norm(g.herencia);
  if (a == null || b == null) return null;
  if (norm(a) === norm(b)) {
    const dom = h.startsWith("domina") && !dominantes(g).includes(norm(a));
    return { ve: [a], texto: dom ? "recesivo doble" : "las dos copias iguales", estado: "expresa" };
  }
  if (h.startsWith("domina")) {
    const L = dominantes(g), da = L.includes(norm(a)), db = L.includes(norm(b));
    if (da && !db) return { ve: [a], oculto: b, texto: `portadora de ${b}`, estado: "portadora" };
    if (db && !da) return { ve: [b], oculto: a, texto: `portadora de ${a}`, estado: "portadora" };
    return { ve: [a, b], azar: true, texto: "una de las dos al 50 %", estado: "expresa" };
  }
  if (h.startsWith("codominante")) {
    const nulo = (x) => /^(ninguna|ninguno|liso|0)$/.test(norm(x));
    const ve = [a, b].filter((x) => !nulo(x));
    return { ve: ve.length ? [ve.join(" + ")] : [a], texto: ve.length > 1 ? "los dos · codominante" : "codominante", estado: "expresa" };
  }
  if (h.startsWith("intermedia")) {
    const na = parseFloat(a), nb = parseFloat(b);
    if (!isNaN(na) && !isNaN(nb)) {
      const grados = /°/.test(a);
      let m = (na + nb) / 2;
      if (grados && Math.abs(na - nb) > 180) m = (m + 180) % 360;   // camino corto de la rueda
      const v = grados ? Math.round(m) + "°" : String(+m.toFixed(2));
      return { ve: [v], texto: "intermedia", estado: "expresa" };
    }
    return { ve: [a, b], azar: true, texto: "punto medio de la línea", estado: "expresa" };
  }
  return { ve: [a, b], azar: true, texto: "una de las dos al 50 %", estado: "expresa" };
}
function dominantes(g) {
  const m = /^dominan? (.+?)(?: \(|$)/i.exec(g.herencia);
  if (!m) return [];
  return m[1].split(/, | y /).map(norm);
}
/** ¿El resultado de la herencia coincide con lo que dibuja la ficha? */
function coincide(res, exp) {
  if (!res || !exp || exp.fuente === "sin dato") return null;
  const e = norm(exp.v);
  const cerca = (x) => { const a = parseFloat(x), b = parseFloat(exp.v); return /°/.test(x) && !isNaN(a) && !isNaN(b) ? Math.abs(a - b) <= 3 : false; };
  const ok = res.ve.some((x) => norm(x) === e || e.startsWith(norm(x)) || cerca(x));
  return ok ? true : exp.fuente === "defecto" ? null : false;   // si la ficha no fija el gen, no hay con qué comparar
}

// ------------------------------------------------------------------ vista
export class Catalogo {
  constructor({ gl, cat, aviso, abrirEnLab }) {
    Object.assign(this, { gl, cat, aviso, abrirEnLab });
    this.escenas = new Map();
    this.st = { pestana: "tanque", tanque: "1", sel: "tvd", ficha: null, fpestana: "genoma", gen: null, fijo: null,
      q: "", estado: "todas", leg: "leviatan", sexo: "macho", limite: MAX_RESULTADOS };
    this.listo = false;
    this.cuadro = 0;
    this.uso = new Map();        // url de textura -> último cuadro en que la usó una escena del Catálogo
    this.ajenas = new Set();     // texturas que ya estaban cargadas al entrar (son de otras vistas: no se tocan)
    this.porBorrar = new Set();  // texturas del Catálogo que aún estaban bajando cuando se salió de la vista
    this.estado = new WeakMap(); // lienzo -> lo último que se dibujó en él
    this.visibles = [];
    this.revisar = true;
    this.cuenta = { liberadas: 0, escenas: 0 };
    this.presupuestoTexMB = PRESUPUESTO_TEX_MB;
    this.minis = new Map();      // «clave|ancho x alto» -> lienzo con la miniatura quieta ya dibujada (orden = antigüedad)
    this.minisBytes = 0;
  }

  async cargar() {
    if (this.listo) return;
    const r = await fetch(PARTIDA, { cache: "no-store" });
    if (!r.ok) throw new Error(`${PARTIDA}: ${r.status}`);
    const P = (this.partida = await r.json());
    this.fichas = new Map(this.cat.especies.map((e) => [e.id, e]));
    for (const u of P.fichas_extra || []) {
      const x = await (await fetch(u, { cache: "no-store" })).json();
      for (const f of x) if (!this.fichas.has(f.id)) this.fichas.set(f.id, f);   // las fichas del catálogo mandan
    }
    // tanques: los que tienen fichas (su escena, si existe, da nombre y ambiente) + Sin reglas
    const porT = new Map();
    for (const e of this.cat.especies) if (e.tanque != null) (porT.get(String(e.tanque)) || porT.set(String(e.tanque), []).get(String(e.tanque))).push(e);
    const ids = [...new Set([...porT.keys(), SIN_REGLAS.id])].sort(ordenTanque);
    this.tanques = new Map(ids.map((id) => {
      const T = this.cat.tanques?.[id] || (id === SIN_REGLAS.id ? SIN_REGLAS : {});
      const p = P.tanques?.[id] || {};
      return [id, { id, nombre: T.nombre || "Tanque " + id, linea: T.linea || "", ambiente: T.ambiente || null, fantasia: /^F/.test(id),
        abierto: p.abierto || null, invitadas: p.invitadas || p.visitantes || [], especies: (porT.get(id) || []).map((e) => e.id) }];
    }));
    // criaturas: las especies base salen del catálogo (número = su puesto en el álbum); la partida aporta su estado
    const estado = new Map(P.criaturas.map((c) => [c.id, c]));
    this.crit = new Map();
    let n = 0;
    for (const T of this.tanques.values()) for (const id of T.especies) {
      const p = estado.get(id);
      this.crit.set(id, { descubierta: false, ...(p || {}), id, ficha: id, tipo: "especie_base", tanque: T.id, numero: ++n });
    }
    this.totalBase = n;
    for (const c of P.criaturas) if (!this.crit.has(c.id)) this.crit.set(c.id, { ...c, tanque: String(c.tanque) });
    this.crit.set(GENERICA.id, { id: GENERICA.id, _ficha: GENERICA, tipo: "generica" });
    for (const c of this.crit.values()) if (!this.ficha(c)) this.aviso(`Catálogo: falta la ficha de «${c.id}»`);
    await this.prepararFormas();
    this.clasificar();
    this.indices();
    this.listo = true;
  }
  /** Índices que no cambian durante la sesión: variantes por especie, cartas por tanque y resumen general. */
  indices() {
    this.varsDe = new Map();
    for (const c of this.crit.values()) if (c.tipo === "variante" && c.madre) (this.varsDe.get(c.madre) || this.varsDe.set(c.madre, []).get(c.madre)).push(c);
    for (const v of this.varsDe.values()) v.sort((a, b) => String(a.primera_eclosion).localeCompare(String(b.primera_eclosion)));
    for (const T of this.tanques.values()) {
      T.base = T.especies.map((id) => this.crit.get(id));
      T.nuevas = [...this.crit.values()].filter((c) => c.tanque === T.id && (c.tipo === "especie_nueva" || c.tipo === "en_prueba")).sort((a, b) => (a.numero ?? 9e9) - (b.numero ?? 9e9) || String(a.primera_eclosion).localeCompare(String(b.primera_eclosion)));
      T.huecos = (this.partida.huecos_especies_nuevas || []).filter((h) => String(h.tanque) === T.id);
      T.desc = T.base.filter((c) => c.descubierta).length;
      T.nNuevas = T.nuevas.filter((c) => c.tipo === "especie_nueva").length;
      T.nVar = [...this.crit.values()].filter((c) => c.tipo === "variante" && c.tanque === T.id).length;
      T.cartas = T.base.length + T.nuevas.length + T.huecos.length + T.invitadas.length;
    }
    // dónde vive como invitada cada criatura (tanques que no son el suyo)
    this.invitadaEn = new Map();
    for (const T of this.tanques.values()) for (const v of T.invitadas) (this.invitadaEn.get(v.criatura) || this.invitadaEn.set(v.criatura, []).get(v.criatura)).push({ T, v });
    const todas = [...this.crit.values()];
    const leg = this.partida.legendarios || {};
    this.resumen = {
      base: todas.filter((c) => c.tipo === "especie_base" && c.descubierta).length, baseTotal: this.totalBase,
      nuevas: todas.filter((c) => c.tipo === "especie_nueva").length, enPrueba: todas.filter((c) => c.tipo === "en_prueba").length,
      variantes: todas.filter((c) => c.tipo === "variante" && c.descubierta).length,
      legendarios: LEGENDARIOS.filter((l) => leg[l.id]?.descubierto).length, legTotal: LEGENDARIOS.length,
      pistas: LEGENDARIOS.reduce((s, l) => s + (leg[l.id]?.descubierto ? 0 : (leg[l.id]?.pistas || []).length), 0),
      abiertos: [...this.tanques.values()].filter((T) => T.abierto).length, tanques: this.tanques.size,
      oceano: todas.reduce((s, c) => s + (c.contadores?.oceano || 0), 0),
    };
  }

  // ---------------------------------------------------------------- datos
  T(id) { return this.tanques.get(String(id)); }
  tituloTanque(T, corto = false) { return T ? `${T.fantasia ? "Fantasía " + T.id.slice(1) : "Tanque " + T.id}${corto ? "" : " · " + T.nombre}` : ""; }
  ambiente(T) {
    const a = T?.ambiente;
    if (!a) return T?.id === SIN_REGLAS.id ? "sin valores fijos: cambia con las criaturas que tiene dentro" : "";
    return [a.temp != null ? `${String(a.temp).replace(".", ",").replace("-", "−")} °C` : null, a.agua ? "agua " + a.agua : null,
      a.profundidad_m != null ? `${String(a.profundidad_m).replace(".", ",")} m` : null, a.luz ? "luz " + a.luz : null].filter(Boolean).join(" · ");
  }
  ficha(c) { return c._ficha ? c._ficha : c.ficha ? this.fichas.get(c.ficha) : c.base ? this.ficha(this.crit.get(c.base)) : null; }
  /**
   * Ficha de un sexo: la ficha con lo que traiga `librea_macho` / `librea_hembra` encima (campos de ficha que cambian;
   * en montajes, dentro de `colores`). Sin esos campos devuelve la ficha tal cual. Las crías son iguales que los adultos.
   */
  fichaDe(c, sexo = null) { return GN.fichaSexo(this.ficha(c), sexo); }   // el mismo fundido que usan Criatura y la Galería
  /** ¿La ficha distingue macho y hembra? */
  sexos(c) { return GN.tieneSexos(this.ficha(c)); }
  /** Sexo que enseña la ficha abierta (null si esa criatura no tiene dos libreas). */
  sexoDe(c) { return this.sexos(c) ? this.st.sexo : null; }
  nombre(c) { return c.nombre || this.ficha(c)?.nombre || c.id; }
  cientifico(c) {
    if (c.cientifico) return c.cientifico;
    const f = this.ficha(c);
    if (f?.cientifico) return f.cientifico;
    return c.madre ? this.cientifico(this.crit.get(c.madre)) : "";
  }
  esPez(c) { const f = this.ficha(c); return !!(f && f.cuerpo && !f.montaje); }
  /** Genes del Laboratorio de un pez: los de su ficha (fromFicha ya lee acabado y pigmento) más lo que cambie la variante. */
  genes(c, sexo = null) {
    if (!sexo && c._G) return c._G;
    const G = GN.fromFicha(this.cat, this.fichaDe(c, sexo), null);
    for (const [k, v] of Object.entries(c.deriva || {})) G[k] = v;
    if (!sexo) c._G = G;
    return G;
  }
  /** Bloque `colores` de una criatura de montaje: el del montaje, el de la ficha y lo que cambie la variante. */
  colores(c, sexo = null) {
    const f = this.fichaDe(c, sexo);
    const m = this.cat.montajes[f?.montaje];
    const { forma: _, ...d } = c.deriva || {};   // `deriva.forma` es el genotipo de forma, no un color
    return { ...(m?.colores || {}), ...(f?.colores || {}), ...d };
  }
  // ---------------------------------------------------------------- forma heredable de los que no son pez
  /** El Kit de la forma heredable (out/planos/), el mismo que usa la vista Cruce. */
  get K() { return kitDe(this.cat, OUT + "planos/"); }
  /** ¿Trae forma propia? Una cría con `deriva.forma` (alelos de ranura, cuerpo o estirado cambiados) o una ficha guardada en Cruce (`forma`, sin `montaje`). */
  formaPropia(c) { const f = this.ficha(c); return c.deriva?.forma || (f && !f.montaje && !f.cuerpo && f.forma) || null; }
  /** Qué hay que pedirle al Kit para esta criatura: «m:<montaje>» o el id de su familia de forma. */
  origenForma(c) { const f = this.ficha(c); return !f || this.esPez(c) ? null : f.montaje ? "m:" + f.montaje : f.forma?.plano || null; }
  /**
   * Genotipo de forma de una criatura que no es pez ({plano, cuerpo, alelos, n, k, cuerpo_k…}): el deducido del montaje de
   * su ficha (o el `forma` de una ficha de cría) con `deriva.forma` encima. Null si su familia aún no está cargada
   * (`prepararFormas`, `forma`) o si su montaje no es separable.
   */
  genotipo(c) {
    if (c._g) return c._g;
    const f = this.ficha(c), o = this.origenForma(c);
    if (!o) return null;
    let g;
    try {
      if (f.montaje) g = this.K.genotipo(o);
      else { this.K.plano(o); g = { cuerpo_k: [1, 1], injertos: [], ...f.forma, alelos: { ...f.forma.alelos }, n: { ...f.forma.n }, k: { ...f.forma.k } }; }
    } catch { return null; }
    const d = c.deriva?.forma;
    if (d) g = { ...g, ...(d.cuerpo ? { cuerpo: d.cuerpo } : {}), alelos: { ...g.alelos, ...(d.alelos || {}) }, n: { ...g.n, ...(d.n || {}) }, k: { ...g.k, ...(d.k || {}) },
      cuerpo_k: d.cuerpo_k || g.cuerpo_k, ...(d.injertos ? { injertos: d.injertos } : {}) };
    return (c._g = g);
  }
  /** Carga, antes de clasificar, las familias de forma de las crías que no son pez y de las especies de su linaje. */
  async prepararFormas() {
    const ids = new Set(), vistos = new Set();
    const sube = (c) => {
      if (!c || vistos.has(c.id)) return;
      vistos.add(c.id);
      const o = this.origenForma(c);
      if (o) ids.add(o);
      for (const p of c.progenitores || []) sube(this.crit.get(p));
      if (c.base) sube(this.crit.get(c.base));
    };
    for (const c of this.crit.values()) if (c.tipo === "cria" || c.tipo === "individuo") sube(c);
    if (!ids.size) return;
    const r = await Promise.allSettled([...ids].map((o) => this.K.preparar(o)));
    const mal = r.filter((x) => x.status === "rejected");
    if (mal.length) this.aviso(`Catálogo: no se pudo leer la forma de ${mal.length === ids.size ? "ninguna familia" : pl(mal.length, "familia", "familias")} (out/planos/): esas criaturas se clasifican solo por plano, tamaño, tono y patrón`);
  }
  /** Alelo que cuenta como rasgo clave en un gen de forma: el del documento si sus piezas lo declaran; si no, la variante (el juego de piezas). */
  aleloClave(P, e, n) {
    if (!e) return "ninguno";
    const ps = e.partes.filter((p) => p.copias).map((p) => {
      const v = GN.leerCopia(p.copias[0]).variante;
      if (v == null) return null;
      const d = (P.alelos[p.ranura]?.[v]?.gen_doc || []).find((x) => x[0] === n);
      return [p.ranura, d ? String(d[1]) : v];
    }).filter(Boolean).sort((a, b) => a[0].localeCompare(b[0]));
    return ps.length > 1 ? ps.map((x) => x.join("=")).join(" · ") : ps.length ? ps[0][1] : "ninguno";
  }
  /** Montaje de una criatura con forma propia, generado de su genotipo (como las crías de la vista Cruce); null si no se puede. */
  montajeForma(c, sexo = null) {
    const g = this.genotipo(c);
    if (!g) return null;
    try {
      const K = this.K, P = K.plano(g.plano), C = P.cuerpos[g.cuerpo];
      let m = montar(K, g, null, c.id);
      const f = this.fichaDe(c, sexo);
      if (f?.piezas) m = GN.montajeDeFicha(m, { piezas: f.piezas });
      const de = C.de.includes(g.plantilla) ? g.plantilla : C.de[0];   // nada como la especie que da el cuerpo
      return { ...m, id: P.individuos[de]?.poses?.[m.pose] || de, plano: this.cat.montajes[de]?.plano || m.plano, colores: this.colores(c, sexo), _id: c.id };
    } catch (e) { this.aviso(`Catálogo: no se pudo montar la forma de «${c.id}»: ${e.message}`); return null; }
  }
  /** Ficha para «Enviar al Laboratorio»: la real si la hay; si es una variante derivada, con sus genes cambiados. */
  fichaLab(c) {
    const f0 = this.ficha(c);
    if (!c.deriva && !this.formaPropia(c)) return f0;
    if (!this.esPez(c)) {
      const m = this.formaPropia(c) ? this.montajeForma(c) : null;   // con forma propia viaja el montaje generado, como las fichas de la vista Cruce
      if (!m) return { ...f0, nombre: this.nombre(c), colores: this.colores(c) };
      const { montaje: _, poses: __, _poses: ___, ...f } = f0 || {};
      const { _id, ...mg } = m;
      return { ...f, id: c.id, nombre: this.nombre(c), colores: this.colores(c), forma: this.genotipo(c), montaje_generado: { ...mg, cuerpo_de: m.id, id: c.id } };
    }
    const f = GN.toFicha(this.cat, this.genes(c));
    f.nombre = this.nombre(c);
    return f;
  }
  /** Variantes observadas (calculadas: criaturas cuya especie más cercana es esta) y huecos con pista (datos). */
  variantes(c) {
    return { vistas: (this.varsDe?.get(c.id) || []).map((x) => ({ id: x.id, nota: x.nota })), huecos: c.huecos || [] };
  }
  /** Genomas en el océano de una entrada con los de sus variantes. */
  enOceano(c) { return (c.contadores?.oceano || 0) + (this.varsDe?.get(c.id) || []).reduce((s, v) => s + (v.contadores?.oceano || 0), 0); }

  // ---------------------------------------------------------------- rasgos clave y clasificación
  rasgos(c) {
    if (c._R) return c._R;
    const f = this.ficha(c);
    if (!f) return null;
    // plano (gen 1): en los que no son pez cuenta la familia de forma, no el texto libre de la ficha
    // («gamba» y «gamba filtradora», o «rana» y «anuro», son el mismo plano). Decisión del dueño, 16-12-2026.
    const fam = this.esPez(c) ? null : (f.montaje && this.K.indice?.montaje?.[f.montaje]) || f.forma?.plano || null;
    const r = { 1: fam || f.plano || (f.cuerpo ? "pez" : "?"), 2: +f.cm || null };
    const banda = (v) => Math.floor(v / 0.2 + 1e-6);
    const tono = (h) => Math.floor((((h % 360) + 360) % 360) / 60);
    if (!this.esPez(c)) {   // montajes: del bloque de colores salen el tono base (41) y el patrón (47)
      const col = this.colores(c);
      if (col.base) r[41] = tono(GN.rgb2hsl(col.base)[0]);
      r[47] = norm(col.patron || "liso");
      // la forma, de su genotipo: cuerpo (116), su estirado (4 y 5, en las mismas bandas de 0,2) y las ranuras de ojo, cola, dorsal y adorno
      const g = this.genotipo(c);
      if (!g) { r.sinForma = true; return this.origenForma(c) ? r : (c._R = r); }   // familia sin cargar: no se guarda (puede llegar después)
      const P = this.K.plano(g.plano), F = GN.genomaForma(P, g), [kx, kz] = g.cuerpo_k || [1, 1];
      Object.assign(r, { 116: g.cuerpo, 4: banda(kx), 5: banda(kz) });
      for (const n of [16, 20, 22, 36]) r[n] = this.aleloClave(P, F[n], n);
      return (c._R = r);
    }
    const G = this.genes(c);
    const a = ARQ[G.arquetipo] || [1, 1];
    Object.assign(r, { 4: banda(a[0] * G.alargamiento), 5: banda(a[1] * G.altura), 16: this.expresado(16, c).v, 20: this.expresado(20, c).v,
      22: this.expresado(22, c).v, 36: this.expresado(36, c).v, 41: tono(G.tono), 47: this.expresado(47, c).v });
    return (c._R = r);
  }
  /** Rasgos clave en los que se diferencian dos criaturas (los genes 57–63 aún no tienen dato en las fichas). */
  diferencias(a, b) {
    const A = this.rasgos(a), B = this.rasgos(b);
    if (!A || !B) return [];
    const d = [];
    for (const n of ORDEN_CLAVE) {
      if (!(n in A) && !(n in B)) continue;
      if (CLAVE_FORMA.includes(n) && (A.sinForma || B.sinForma)) continue;   // sin genotipo de forma no hay con qué comparar
      if (n === 2) { if (A[2] && B[2] && Math.max(A[2], B[2]) / Math.min(A[2], B[2]) >= 1.5) d.push(n); continue; }
      if (String(A[n]) !== String(B[n])) d.push(n);
    }
    return d;
  }
  /** Especie más cercana en rasgos clave entre las candidatas (a igualdad, la primera: las de su linaje van delante). */
  cercana(c, especies) {
    let mejor = null;
    for (const e of especies) {
      if (e.id === c.id) continue;
      const d = this.diferencias(c, e);
      if (!mejor || d.length < mejor.difs.length) mejor = { id: e.id, difs: d };
    }
    return mejor;
  }
  /**
   * Regla: a un solo rasgo clave (o solo en rasgos no clave) de la especie más cercana → variante suya;
   * a dos o más → especie nueva si la combinación se mantiene 3 generaciones (si no, en prueba).
   * Se mide contra el catálogo según va creciendo (por orden de primera eclosión), no contra el progenitor.
   */
  clasificar() {
    const R = this.partida.rasgos_clave || {};
    const minimo = R.minimo_especie ?? 2, gens = R.generaciones ?? 3;
    const especies = [...this.crit.values()].filter((c) => c.tipo === "especie_base");
    for (const e of especies) e.clasif = null;   // las especies base son fijas: no se comparan entre sí
    const nuevas = [];
    const crias = [...this.crit.values()].filter((c) => c.tipo === "cria" || c.tipo === "individuo")
      .sort((a, b) => String(a.primera_eclosion).localeCompare(String(b.primera_eclosion)));
    for (const c of crias) {
      const m = this.cercana(c, this.candidatas(c, nuevas));
      c.clasif = m;
      const n = m ? m.difs.length : 0;
      if (c.tipo === "individuo") { c.candidata = n >= minimo; continue; }
      if (n >= minimo) {
        c.tipo = (c.generaciones_estables ?? 0) >= gens ? "especie_nueva" : "en_prueba";
        if (c.tipo === "especie_nueva") nuevas.push(c);
      } else { c.tipo = "variante"; c.madre = m?.id; }
    }
  }
  /**
   * Especies contra las que se mide una cría: las de sus progenitores y antepasados (las especies base son fijas: nunca
   * se es variante de una base ajena al linaje) y, detrás, las especies nuevas ya reconocidas del catálogo.
   */
  candidatas(c, nuevas) {
    const out = new Set();
    const vistos = new Set();
    const sube = (id) => {
      const a = this.crit.get(id);
      if (!a || vistos.has(id)) return;
      vistos.add(id);
      if (a.tipo === "especie_base" || a.tipo === "especie_nueva") { out.add(a); return; }
      if (a.tipo === "variante" && a.madre) sube(a.madre);
      for (const p of a.progenitores || []) sube(p);
      if (a.base) sube(a.base);
    };
    for (const p of c.progenitores || []) sube(p);
    if (c.base) sube(c.base);
    for (const e of nuevas) out.add(e);
    out.delete(c);
    return [...out];
  }
  /** «Se diferencia de X en: cola, tono base (2 rasgos clave)» y la conclusión según la regla. */
  textoClasif(c) {
    const m = c.clasif;
    if (!m) return null;
    const e = this.crit.get(m.id);
    const n = m.difs.length;
    const lista = n ? m.difs.map((k) => CLAVE[k]).join(", ") : "ningún rasgo clave";
    const R = this.partida.rasgos_clave || {};
    const minimo = R.minimo_especie ?? 2;
    let concl;
    if (c.tipo === "especie_base") concl = "Especie base: es la referencia de su forma.";
    else if (c.tipo === "variante") concl = n ? `Un solo rasgo clave: variante de ${this.nombre(e)}.` : `Solo cambian rasgos no clave${this.noClave(c, e)}: variante de ${this.nombre(e)}.`;
    else if (c.tipo === "especie_nueva") concl = `${n} rasgos clave (mínimo ${minimo}) y ${c.generaciones_estables} generaciones estables: especie nueva.`;
    else if (c.tipo === "en_prueba") concl = `${n} rasgos clave, pero ${c.generaciones_estables ?? 0} de 3 generaciones estables: en prueba.`;
    else concl = c.candidata ? `${n} rasgos clave: candidata a especie nueva, pero la combinación no se mantuvo 3 generaciones.` : "Individuo del linaje.";
    return { especie: e, n, lista, concl };
  }
  noClave(c, e) {
    const d = [45, 46, 21, 28, 17, 23].filter((n) => this.expresado(n, c).v !== this.expresado(n, e).v).map((n) => GEN[n].nombre.toLowerCase());
    return d.length ? ` (${d.join(", ")})` : "";
  }
  codigo(c) { return c.numero ? "ACU-" + String(c.numero).padStart(4, "0") : "sin número"; }
  subtitulo(c) {
    if (c.tipo === "especie_base") return `Especie base · ${cmTxt(this.ficha(c)?.cm)}`;
    if (c.tipo === "variante") return `Variante de ${this.nombre(this.crit.get(c.madre) || { id: "?" })}`;
    return `${TIPOS[c.tipo] || c.tipo} · G${c.generacion_max ?? "?"}`;
  }
  linajeDe(c) {
    const Ls = this.partida.linajes || {};
    if (c.linaje && Ls[c.linaje]) return { id: c.linaje, L: Ls[c.linaje] };
    for (const [id, L] of Object.entries(Ls)) if (L.columnas.some((k) => k.nodos?.some((n) => n.id === c.id))) return { id, L, aparece: true };
    return null;
  }
  /** ¿Pasa el filtro de estado? */
  pasa(c) {
    switch (this.st.estado) {
      case "descubiertas": return !!c.descubierta;
      case "por_descubrir": return !c.descubierta;
      case "con_variantes": return !!c.descubierta && (this.varsDe.get(c.id) || []).length > 0;
      case "con_estrella": return !!c.estrella;
    }
    return true;
  }
  /** Criaturas descubiertas cuyo nombre común o científico contiene el texto (las no descubiertas aún no tienen nombre). */
  buscar(q) {
    const t = norm(q);
    const orden = { especie_base: 0, especie_nueva: 1, en_prueba: 2, variante: 3, individuo: 4 };
    return [...this.crit.values()].filter((c) => c.descubierta && CON_FICHA.includes(c.tipo) && this.pasa(c) &&
      (norm(this.nombre(c)).includes(t) || norm(this.cientifico(c)).includes(t)))
      .sort((a, b) => orden[a.tipo] - orden[b.tipo] || ordenTanque(a.tanque, b.tanque) || (a.numero ?? 9e9) - (b.numero ?? 9e9) || this.nombre(a).localeCompare(this.nombre(b), "es"));
  }

  /** Valor que se expresa de cada gen, sacado de la ficha (lo único real). */
  expresado(n, c, sexo = null) {   // sexo: la librea de ese sexo (rejilla del genoma de una ficha con dos libreas)
    const f = this.fichaDe(c, sexo);
    if (!f) return { v: "—", fuente: "sin dato" };
    const P = this.cat.piezas, C = this.cat.cubiertas;
    const pez = this.esPez(c);
    const G = pez ? this.genes(c, sexo) : null;
    if (n === 93) { const d = GN.dimorfismo(this.ficha(c)); return { v: d.join(" + "), fuente: d[0] === "ninguno" ? "defecto" : "ficha" }; }
    const pieza = (id, nada) => {
      if (id && typeof id === "object") id = id.id || id.pieza || Object.values(id).find((v) => typeof v === "string");
      return id ? (P[id]?.alelo || String(id).replace(/^[a-z]+_/, "").replace(/_/g, " ")) : nada;
    };
    const R = (v, fuente = "ficha", color = null) => ({ v: String(v), fuente, color });
    const hue = (rgb) => Math.round(GN.rgb2hsl(rgb)[0]) + "°";
    const lat = this.partida.planos[f.plano || "pez"]?.latentes;
    if (lat && n in lat) return { v: lat[n], fuente: "latente" };
    if (!pez) {
      if (n === 1) return R(f.plano || "?");
      if (n === 2) return R(cmTxt(f.cm * (sexo && +f.escala ? +f.escala : 1)));
      // color y patrón de los montajes: su bloque `colores` usa los mismos nombres que las fichas de pez
      const col = this.colores(c, sexo), d = c.deriva || {};
      const de = (k) => (k in d ? "variante" : k in (f.colores || {}) ? "ficha" : "defecto");
      const hsl = col.base ? GN.rgb2hsl(col.base) : null;
      switch (n) {
        case 41: return hsl ? R(Math.round(hsl[0]) + "°", "ficha", col.base) : { v: "sin dato", fuente: "sin dato" };
        case 42: return hsl ? R(num(hsl[2]), "ficha", col.base) : { v: "sin dato", fuente: "sin dato" };
        case 43: return hsl ? R(num(hsl[1]), "ficha", col.base) : { v: "sin dato", fuente: "sin dato" };
        case 44: return col.second ? R(hue(col.second), "ficha", col.second) : { v: "sin dato", fuente: "sin dato" };
        case 45: return R(acabadoDe(col.acabado), de("acabado"));
        case 46: return R(pigmentoDe(col.pigmento), de("pigmento"));
        case 47: return R(col.patron || "liso", de("patron"));
        case 48: return col.patron_d != null ? R(num(col.patron_d)) : { v: "sin dato", fuente: "sin dato" };
        case 49: return col.patron_c != null ? R(num(col.patron_c)) : { v: "sin dato", fuente: "sin dato" };
        case 98: return Array.isArray(col.acento) ? R(hue(col.acento), "ficha", col.acento) : R("sin acento", "defecto");
        case 99: return R(col.acento_uso || "ninguno", de("acento_uso"));
        case 100: return R(col.aletas_modo || (col.fin ? "propio" : "como el cuerpo"), col.aletas_modo || col.fin ? "ficha" : "defecto");
        case 101: return col.fin ? R(hue(col.fin), "ficha", col.fin) : { v: "sin dato", fuente: "sin dato" };
        case 102: return R(col.vientre_modo || "claro", de("vientre_modo"));
        case 103: return R(col.patron_zona || "todo el cuerpo", de("patron_zona"));
        case 104: return R(col.patron_ang == null || col.patron_ang === "" ? "propia del alelo" : Math.round(+col.patron_ang) + "°", de("patron_ang"));
        case 105: return R(col.patron2 || "ninguno", de("patron2"));
        case 106: return R(col.patron2_zona || "todo el cuerpo", de("patron2_zona"));
        case 107: return R(col.aletas_patron || "liso", de("aletas_patron"));
      }
      const x = this.genesAmpliados(n, GN.leerGenesColor({ patron2: col.patron2 || "", patron_d: col.patron_d, patron_c: col.patron_c }, col), col, de, R);
      if (x) return x;
      // genes de forma: del genotipo deducido del montaje de la especie (js/planos.js; kit/FORMA_PLANOS.md, sección c)
      const fo = this.forma(c);
      if (fo?.[n]) {   // en los discretos, las dos copias `alelo:variante` (especie base: iguales)
        const ps = fo[n].partes.filter((p) => p.copias), cop = (i) => ps.map((p) => (ps.length > 1 ? p.ranura + " = " : "") + p.copias[i]).join(" · ");
        return { ...R(fo[n].v, "deducido del montaje (genotipo de forma)"), copias: ps.length ? [cop(0), cop(1)] : null };
      }
      if (fo && GN.GENES_DE_FORMA.includes(n)) return R("no aplica: su plano no tiene esa ranura", "deducido del montaje (genotipo de forma)");
      return { v: "sin dato", fuente: "sin dato" };
    }
    if (n >= 116) return n === 116 ? R(`${G.arquetipo} (arquetipo de pez)`) : R("no aplica al plano pez", "defecto");   // genes 116–119
    switch (n) {
      case 1: return R(f.plano || "pez");
      case 2: return R(cmTxt(f.cm * (sexo && +f.escala ? +f.escala : 1)));
      case 4: return R(`${G.arquetipo} · ×${num(G.alargamiento)}`);
      case 5: return R(`${G.arquetipo} · altura ×${num(G.altura)}`);
      case 6: return R("×" + num(G.cabeza_escala));
      case 11: return R(G.cabeza);
      case 12: return R(pieza(G.hocico, "normal"), G.hocico ? "ficha" : "defecto");
      case 13: return R(G.boca_pos);
      case 14: return R(pieza(G.boca, "—"));
      case 15: return R(pieza(G.dientes, "ninguno"), G.dientes ? "ficha" : "defecto");
      case 16: return R(pieza(G.ojo, "ciego"));
      case 17: return R("×" + num(G.ojo_escala));
      case 18: return R("2", "defecto");
      case 19: return R(pieza(G.respiracion, "branquias"), G.respiracion ? "ficha" : "defecto");
      case 20: return R(pieza(G.cola, "sin cola"));
      case 21: return R("×" + num(G.cola_largo));
      case 22: return R(pieza(G.dorsal, "ausente"));
      case 23: return R("×" + num(G.dorsal_alto));
      case 24: return R(pieza(G.pectoral, "—"));
      case 25: return R(pieza(G.pelvica, "ausentes"));
      case 26: return R(pieza(G.anal, "—"));
      case 27: return R(pieza(G.aleta_extra, "ninguna"), G.aleta_extra ? "ficha" : "defecto");
      case 28: return R("×" + num(G.fin_scale));
      case 30: return R(pieza(G.antena, "ninguna"), G.antena ? "ficha" : "defecto");
      case 31: return R(pieza(G.barbillon, "ninguno"), G.barbillon ? "ficha" : "defecto");
      case 33: return R(C[G.cubierta]?.gen === 33 ? C[G.cubierta].alelo : "sin escamas");
      case 34: return R(C[G.cubierta]?.gen === 34 ? C[G.cubierta].alelo : "lisa", C[G.cubierta]?.gen === 34 ? "ficha" : "defecto");
      case 36: return R(pieza(G.adorno_cabeza, "ninguno"), G.adorno_cabeza ? "ficha" : "defecto");
      case 37: return R(pieza(G.adorno_cuerpo, "ninguno"), G.adorno_cuerpo ? "ficha" : "defecto");
      case 38: return R(pieza(G.adorno_luz, "ninguno"), G.adorno_luz ? "ficha" : "defecto");
      case 40: return R(pieza(G.adorno_fx, "ninguno"), G.adorno_fx ? "ficha" : "defecto");
      case 45: return R(G.acabado, c.deriva?.acabado ? "variante" : f.acabado ? "ficha" : "defecto");
      case 46: return R(G.pigmento, c.deriva?.pigmento ? "variante" : f.pigmento ? "ficha" : "defecto");
      case 47: return R(G.p2legacy && G.patron2 ? `${G.patron} + ${G.patron2}` : G.patron);
      case 48: return R(num(G.patron_d));
      case 49: return R(num(G.patron_c));
      case 99: return R(G.acento_uso, f.acento_uso ? "ficha" : "defecto");
      case 100: return R(G.aletas_modo, f.aletas_modo || f.fin ? "ficha" : "defecto");
      case 102: return R(G.vientre_modo, f.vientre_modo ? "ficha" : "defecto");
      case 103: return R(G.patron_zona, f.patron_zona ? "ficha" : "defecto");
      case 104: return R(G.patron_ang == null ? "propia del alelo" : Math.round(G.patron_ang) + "°", f.patron_ang != null ? "ficha" : "defecto");
      case 105: return R(G.patron2 && !G.p2legacy ? G.patron2 : "ninguno", f.patron2 ? "ficha" : "defecto");
      case 106: return R(G.patron2_zona, f.patron2_zona ? "ficha" : "defecto");
      case 107: return R(G.aletas_patron, f.aletas_patron ? "ficha" : "defecto");
    }
    { const x = this.genesAmpliados(n, G, f, (k) => (c.deriva && k in c.deriva ? "variante" : f[k] != null && f[k] !== "" ? "ficha" : "defecto"), R); if (x) return x; }
    if ((n >= 41 && n <= 44) || (n >= 96 && n <= 98) || n === 101) {   // colores ya resueltos (solo estos genes los necesitan)
      const L = sexo ? GN.resolveLook(G, this.cat) : (c._L ||= GN.resolveLook(G, this.cat));
      switch (n) {
        case 41: return R(Math.round(G.tono) + "°", "ficha", L.base);
        case 42: return R(num(G.luz), "ficha", L.base);
        case 43: return R(num(G.sat), "ficha", L.base);
        case 44: return R(Math.round(G.tono2) + "°", "ficha", L.second);
        case 96: return R(num(G.luz2), "ficha", L.second);
        case 97: return R(num(G.sat2), "ficha", L.second);
        case 98: return G.acento ? R(hue(G.acento), "ficha", G.acento) : R("sin acento", "defecto");
        case 101: return R(hue(L.fin), "ficha", L.fin);
      }
    }
    return { v: "sin dato", fuente: "sin dato" };
  }
  /**
   * Genes 108–115 (segunda ampliación del color, kit/COLOR_GENOMA_2.md) y efectos por gen (50–53 y 56), iguales en peces y
   * en montajes: G trae los valores ya leídos con sus nombres canónicos (GN.leerGenesColor), `f` es la ficha o el bloque
   * `colores` y `de(campo)` dice de dónde sale cada uno. Devuelve null si el gen no es de estos.
   */
  genesAmpliados(n, G, f, de, R) {
    const hue = (rgb) => Math.round(GN.rgb2hsl(rgb)[0]) + "°", luz = (rgb) => num(GN.rgb2hsl(rgb)[2]);
    const zona = G.zona_color && G.zona_color !== "ninguna", aleta = G.aleta_color && G.aleta_color !== "ninguna";
    const p2 = (v, v1) => (!G.patron2 ? R("sin segundo patrón", "defecto") : v != null ? R(num(v)) : R(v1 != null ? `= 1.º (${num(v1)})` : "= 1.º", "defecto"));
    switch (n) {
      case 50: return R(num(G.iridiscencia || 0), de("iridiscencia"));
      case 51: return R(G.biolum || "ninguna", de("biolum"), G.biolum && G.biolum !== "ninguna" ? G.biolum_color : null);
      case 52: return R(G.fluorescente ? "sí" : "no", de("fluorescente"), Array.isArray(G.fluorescente) ? G.fluorescente : null);
      case 53: return R(G.efecto || "ninguno", de("efecto"));
      case 56: return R(G.efecto_fx || "ninguno", de("efecto_fx"));
      case 108: return R(G.zona_color || "ninguna", de("zona_color"));
      case 109: return !zona ? R("sin zona destacada", "defecto") : G.zona_tono ? R(hue(G.zona_tono), "ficha", G.zona_tono) : R("el del secundario", "defecto");
      case 110: return !zona ? R("sin zona destacada", "defecto") : G.zona_tono ? R(luz(G.zona_tono), "ficha", G.zona_tono) : R("la del secundario", "defecto");
      case 111: return R(G.aleta_color || "ninguna", de("aleta_color"));
      case 112: return !aleta ? R("sin aleta destacada", "defecto") : G.aleta_tono ? R(hue(G.aleta_tono), "ficha", G.aleta_tono) : R("el del secundario", "defecto");
      case 113: return R(G.aletas_patron_en || "todas", de("aletas_patron_en"));
      case 114: return p2(G.patron2_d, G.patron_d);
      case 115: return p2(G.patron2_c, G.patron_c);
    }
    return null;
  }
  /**
   * Genoma de forma de una especie de montaje ({n.º de gen: {v, partes}}, GN.genomaForma), deducido de su montaje. Los datos
   * de su familia (out/planos/<familia>.json) se piden la primera vez: mientras llegan devuelve null y después repinta.
   */
  forma(c) {
    const o = this.origenForma(c);
    if (!o) return null;
    const clave = this.formaPropia(c) ? "c:" + c.id : o;   // una cría con forma propia tiene su genoma; las demás, el de su montaje
    this.formas ||= new Map();
    if (this.formas.has(clave)) return this.formas.get(clave);
    this.formas.set(clave, null);
    const K = this.K;
    K.preparar(o).then(() => { const g = this.genotipo(c); this.formas.set(clave, g ? GN.genomaForma(K.plano(g.plano), g) : false); })
      .catch(() => this.formas.set(clave, false))   // sin plantilla (pose fundida) o sin out/planos/: se queda en «sin dato»
      .then(() => { if (this.st.ficha) this.render(); });
    return null;
  }
  /** Estado de un gen en la rejilla: copias (si se conocen), lo que se ve y la celda. */
  gen(n, c, sexo = null) {
    const exp = this.expresado(n, c, sexo);
    const par = c.genoma?.[n] || null;
    const mut = (c.mutaciones || []).find((m) => m.gen === n);
    let res = par ? resolverHerencia(n, par[0], par[1]) : null;
    let estado = exp.fuente === "latente" ? "latente" : res?.estado === "portadora" ? "portadora" : "expresa";
    if (mut) estado = "mutacion";
    const sinDato = exp.fuente === "sin dato" && !par;
    return { n, g: GEN[n], exp, par, res, mut, estado, sinDato, ok: par ? coincide(res, exp) : null };
  }

  // ---------------------------------------------------------------- escenas y memoria
  /** Escena del motor para una clave de lienzo («f:<id>[@sexo]», «s:_generica»). Se guarda mientras alguien la use. */
  escena(key) {
    let s = this.escenas.get(key);
    if (s) { s._t = this.cuadro; return s; }
    const modo = key[0];
    let id = key.slice(2), sexo = null;
    const k = id.lastIndexOf("@");
    if (k > 0) { sexo = id.slice(k + 1); id = id.slice(0, k); }
    const c = this.crit.get(id);
    const f = c && this.fichaDe(c, sexo);
    if (!f) return null;
    const { gl, cat } = this;
    const mf = this.formaPropia(c) ? this.montajeForma(c, sexo) : null;   // cría con forma propia: su montaje sale de su genotipo
    if (mf) s = buildMontaje(gl, cat, mf);
    else if (f.montaje && cat.montajes[f.montaje]) {
      s = buildMontaje(gl, cat, GN.montajeDeFicha({ ...cat.montajes[f.montaje], colores: this.colores(c, sexo) }, { piezas: f.piezas }));
    } else if (f.cuerpo) {
      const G = this.genes(c, sexo);
      s = buildFish(gl, cat, GN.toSpec(cat, G), GN.resolveLook(G, cat));
    } else return null;
    s.warnings.forEach((w) => this.aviso(w));
    if (modo === "s") silueta(s);
    s._t = this.cuadro;
    s._urls = s.items.flatMap((it) => [...(it.meta?.tex ? ["n", "a", "k"].map((q) => OUT + it.meta.dir + "/" + it.meta.tex[q]) : []), ...(it.detail?.url ? [it.detail.url] : [])]);
    this.escenas.set(key, s);
    this.cuenta.escenas++;
    return s;
  }
  /** Piezas de la escena que aún esperan textura (las pide si hace falta) y apunta que sus texturas están en uso. */
  pendientes(s) {
    for (const u of s._urls) this.uso.set(u, this.cuadro);
    let p = 0;
    for (const it of s.items) {
      if (!it.mesh) continue;
      if (it.textures() === null) p++;
      if (it.detail && this.gl.texture(it.detail.url, true) === null) p++;
    }
    return p;
  }
  liberar() { for (const s of this.escenas.values()) s.dispose(); this.escenas.clear(); }
  /** Guarda una miniatura quieta recién dibujada; al pasar del límite tira las que llevan más tiempo sin verse. */
  guardarMini(key, w, h, cv) {
    const id = `${key}|${w}x${h}`;
    if (this.minis.has(id) || w * h > 640 * 400) return;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    c.getContext("2d").drawImage(cv, 0, 0);
    this.minis.set(id, c);
    this.minisBytes += w * h * 4;
    for (const [k, x] of this.minis) {
      if (this.minisBytes <= LIMITE_MINIS_MB * 2 ** 20) break;
      this.minisBytes -= x.width * x.height * 4;
      x.width = x.height = 0;
      this.minis.delete(k);
    }
  }
  /** Copia una miniatura guardada a su lienzo (sin escena ni texturas). Falso si no la hay con ese tamaño. */
  usarMini(key, w, h, cv) {
    const id = `${key}|${w}x${h}`, c = this.minis.get(id);
    if (!c) return false;
    this.minis.delete(id); this.minis.set(id, c);                // pasa a ser la más reciente
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    cv.getContext("2d").drawImage(c, 0, 0);
    return true;
  }
  tirarMinis() { for (const c of this.minis.values()) c.width = c.height = 0; this.minis.clear(); this.minisBytes = 0; }
  /** Suelta las escenas que nadie ha pedido en los últimos cuadros (las miniaturas ya dibujadas no la necesitan). */
  podar(cuadros = 90) {
    for (const [k, s] of this.escenas) if (s._t < this.cuadro - cuadros) { s.dispose(); this.escenas.delete(k); }
  }
  /**
   * Memoria de texturas del Catálogo. Si pasa del presupuesto, borra las que llevan más tiempo sin usarse (nunca las
   * del cuadro actual ni las que ya tenían cargadas otras vistas).
   * gl.js aún no tiene una función para soltar texturas: aquí se borra la textura y su entrada de la caché (gl.tex).
   */
  recortar() {
    const gl = this.gl;
    const peso = (e) => e.w * e.h * 4 * (4 / 3);
    let total = 0;
    const mias = [];
    for (const [u, e] of gl.tex) if (e.state === "ok" && !this.ajenas.has(u)) { total += peso(e); mias.push([u, e]); }
    const tope = this.presupuestoTexMB * 2 ** 20;
    if (total > tope) {
      mias.sort((a, b) => (this.uso.get(a[0]) ?? -1) - (this.uso.get(b[0]) ?? -1));
      for (const [u, e] of mias) {
        if (total <= tope * 0.7) break;
        if ((this.uso.get(u) ?? -1) >= this.cuadro - 2) break;   // lo que queda está en uso ahora mismo
        gl.gl.deleteTexture(e.tex);
        gl.tex.delete(u);
        this.uso.delete(u);
        total -= peso(e);
        this.cuenta.liberadas++;
      }
    }
    this.texBytes = total;
  }
  /**
   * Al salir: borra las texturas que cargó el Catálogo (la lista se fija en ese momento: lo que carguen después otras
   * vistas no se toca). Las que aún estaban bajando se borran en una pasada posterior. Devuelve cuántas faltan.
   */
  soltarTexturas() {
    const gl = this.gl;
    let cargando = 0;
    for (const u of this.porBorrar) {
      const e = gl.tex.get(u);
      if (e?.state === "cargando") { cargando++; continue; }
      if (e?.state === "ok") { gl.gl.deleteTexture(e.tex); this.cuenta.liberadas++; }
      if (e) gl.tex.delete(u);                                  // también las que estaban en cola o con error
      this.porBorrar.delete(u);
    }
    gl.queue = gl.queue.filter((u) => gl.tex.has(u));
    return cargando;
  }
  /** Lo que ocupa ahora el Catálogo: texturas propias (MiB con mipmaps), escenas vivas y lienzos con imagen. */
  memoria() {
    this.recortar();
    let lienzos = 0, px = 0;
    for (const cv of this.raiz?.querySelectorAll("canvas[data-cv]") || []) if (this.estado.has(cv)) { lienzos++; px += cv.width * cv.height; }
    let n = 0, ajenasMB = 0;
    for (const [u, e] of this.gl.tex) if (e.state === "ok") { if (this.ajenas.has(u)) ajenasMB += e.w * e.h * 4 * (4 / 3); else n++; }
    return { texturas: n, texturasMB: +(this.texBytes / 2 ** 20).toFixed(1), presupuestoMB: this.presupuestoTexMB, deOtrasVistasMB: +(ajenasMB / 2 ** 20).toFixed(1),
      liberadas: this.cuenta.liberadas, escenasVivas: this.escenas.size, escenasCreadas: this.cuenta.escenas,
      miniaturasGuardadas: this.minis.size, miniaturasMB: +(this.minisBytes / 2 ** 20).toFixed(1), lienzos, lienzosMB: +(px * 4 / 2 ** 20).toFixed(1), lienzosEnPagina: this.raiz?.querySelectorAll("canvas[data-cv]").length || 0 };
  }

  // ---------------------------------------------------------------- mostrar / ocultar
  async mostrar(escenario) {
    if (!this.raiz) {
      this.raiz = el("div", { id: "cat-raiz", class: "cat" });
      escenario.append(this.raiz);
      this.tecla = (e) => {
        if (this.raiz.hidden) return;
        if (e.key === "Escape" && this.st.ficha) { this.volver(); e.preventDefault(); }
        else if (e.key === "Escape" && this.st.q && !this.st.ficha) { this.st.q = ""; this.render(); e.preventDefault(); }
      };
      window.addEventListener("keydown", this.tecla);
      this.raiz.addEventListener("scroll", () => { this.revisar = true; }, { capture: true, passive: true });
      window.addEventListener("resize", () => { this.revisar = true; });
    }
    clearTimeout(this.barrido);
    this.ajenas = new Set([...this.gl.tex.keys()].filter((u) => !this.porBorrar.has(u)));   // lo que hay cargado es de otras vistas
    document.body.classList.add("cat-activo");
    this.raiz.hidden = false;
    if (!this.listo) {
      this.raiz.replaceChildren(el("p", { class: "cat-vacio" }, "Cargando el catálogo…"));
      try { await this.cargar(); } catch (e) {
        console.error(e);
        this.raiz.replaceChildren(el("p", { class: "cat-vacio" }, "No se pudo leer " + PARTIDA + ": " + e.message));
        return;
      }
    }
    this.render();
  }
  /** Al salir de la vista se sueltan las escenas, los lienzos y todas las texturas que cargó el Catálogo. */
  ocultar() {
    document.body.classList.remove("cat-activo");
    if (!this.raiz) return;
    this.raiz.hidden = true;
    this.raiz.replaceChildren();
    this.liberar();
    this.tirarMinis();
    this.visibles = [];
    this.porBorrar = new Set([...this.gl.tex.keys()].filter((u) => !this.ajenas.has(u)));
    this.uso.clear();
    const barrer = () => { if (this.raiz.hidden && this.soltarTexturas()) this.barrido = setTimeout(barrer, 800); };   // las que aún estaban bajando
    barrer();
  }
  render() {
    if (!this.raiz || this.raiz.hidden || !this.listo) return;
    const scroll = this.raiz.querySelector(".cat-album .cat-secciones")?.scrollTop;
    const riel = this.raiz.querySelector(".cat-riel")?.scrollTop;
    this.raiz.replaceChildren(this.st.ficha ? this.vistaFicha() : this.vistaAlbum());
    const g = this.raiz.querySelector(".cat-album .cat-secciones");
    if (g && scroll && !this.st.ficha && !this.arriba) g.scrollTop = scroll;
    const r = this.raiz.querySelector(".cat-riel");
    if (r) { if (riel != null) r.scrollTop = riel; r.querySelector(".sel")?.scrollIntoView({ block: "nearest" }); }
    this.raiz.querySelector(".cat-leg.sel")?.scrollIntoView({ block: "nearest" });
    this.arriba = false;
    this.revisar = true;
  }
  /** Cambia de pestaña, de tanque, de búsqueda o de filtro: suelta las escenas de lo que se deja de ver. */
  ir(cambios) {
    Object.assign(this.st, cambios);
    if ("pestana" in cambios || "tanque" in cambios) { this.st.ficha = null; this.st.limite = MAX_RESULTADOS; }
    this.liberar();
    this.arriba = true;
    this.render();
    this.recortar();
  }
  /** Solo el cuerpo del álbum (al escribir en el buscador no se toca la cabecera: el cuadro de texto no pierde el foco). */
  pintarCuerpo() {
    const viejo = this.raiz?.querySelector(".cat-album > .cat-cuerpo");
    if (!viejo) return this.render();
    viejo.replaceWith(this.cuerpoAlbum());
    this.raiz.querySelector(".cat-album .cat-pestanas")?.classList.toggle("cat-buscando", !!this.st.q.trim());
    this.revisar = true;
  }
  abrir(id, pestana = null) {
    const c = this.crit.get(id);
    if (!c || !c.descubierta) return;
    this.st.ficha = id;
    if (pestana) this.st.fpestana = pestana;
    this.st.gen = this.st.fijo = null;
    this.st.sexo = GN.sexoBase(this.ficha(c));   // se abre por el sexo de la librea base
    this.liberar();
    this.render();
    this.raiz.querySelector(".cat-der")?.scrollTo(0, 0);
  }
  volver() {
    const c = this.crit.get(this.st.ficha);
    if (c && !this.st.q && this.st.pestana === "tanque") {       // de vuelta al álbum, con su carta (o la de su especie) elegida
      const e = ALBUM.includes(c.tipo) ? c : this.crit.get(c.madre);
      if (e && (e.tanque === this.st.tanque || this.T(this.st.tanque)?.invitadas.some((v) => v.criatura === e.id))) this.st.sel = e.id;
    }
    this.st.ficha = null;
    this.liberar();
    this.render();
  }
  irATanque(t, sel = null) { this.ir({ pestana: "tanque", tanque: String(t), q: "", estado: "todas", ...(sel ? { sel } : {}) }); }

  // ---------------------------------------------------------------- álbum: cabecera, resumen, buscador
  vistaAlbum() {
    const st = this.st, R = this.resumen;
    const cuenta = { nuevas: R.nuevas, legendarios: `${R.legendarios}/${R.legTotal}` };
    const buscar = el("input", { class: "cat-buscar", type: "search", placeholder: "Buscar por nombre común o científico", "aria-label": "Buscar criaturas por nombre",
      value: st.q, spellcheck: "false", autocomplete: "off",
      oninput: (e) => { st.q = e.target.value; st.limite = MAX_RESULTADOS; clearTimeout(this.tBuscar); this.tBuscar = setTimeout(() => { this.liberar(); this.arriba = true; this.pintarCuerpo(); }, 160); } });
    const filtro = el("select", { class: "cat-estado" + (st.estado !== "todas" ? " cat-on" : ""), "aria-label": "Filtrar por estado", title: "Filtrar por estado",
      onchange: (e) => { st.estado = e.target.value; e.target.classList.toggle("cat-on", st.estado !== "todas"); st.limite = MAX_RESULTADOS; this.liberar(); this.pintarCuerpo(); } },
      ...ESTADOS.map(([k, t]) => el("option", { value: k, selected: st.estado === k }, t)));
    const cab = el("header", { class: "cat-cab" },
      el("div", { class: "cat-cab-izq" }, el("h2", { class: "cat-marca" }, "Catálogo"),
        el("nav", { class: "cat-pestanas" + (st.q.trim() ? " cat-buscando" : ""), role: "tablist" }, ...PESTANAS.map(([k, t]) => el("button", { class: st.pestana === k ? "activa" : "", role: "tab",
          "aria-selected": String(st.pestana === k), "data-pestana": k, onclick: () => this.ir({ pestana: k, q: "" }) }, t, cuenta[k] != null ? el("small", {}, String(cuenta[k])) : null)))),
      el("div", { class: "cat-cab-der" }, buscar, filtro));
    const dato = (v, de, t, pct = null) => el("div", { class: "cat-res" }, el("b", {}, String(v)), de != null ? el("i", {}, ` / ${de}`) : null, el("span", {}, t),
      pct != null ? el("u", { title: `${Math.round(pct * 100)} %` }, el("s", { style: `width:${(100 * pct).toFixed(1)}%` })) : null);
    const resumen = el("div", { class: "cat-resumen", "aria-label": "Progreso general" },
      dato(R.base, R.baseTotal, "especies base", R.base / R.baseTotal),
      dato(R.nuevas, null, R.nuevas === 1 ? "especie nueva" : "especies nuevas" + (R.enPrueba ? ` · ${R.enPrueba} en prueba` : "")),
      dato(R.variantes, null, "variantes"),
      dato(R.legendarios, R.legTotal, "legendarios", R.legendarios / R.legTotal),
      dato(R.abiertos, R.tanques, "tanques abiertos", R.abiertos / R.tanques),
      el("span", { class: "cat-res-fin" }, ejemplo("partida de ejemplo · datos inventados")));
    return el("div", { class: "cat-album" }, cab, resumen, this.cuerpoAlbum());
  }
  cuerpoAlbum() {
    const st = this.st;
    let c;
    if (st.q.trim()) c = this.pestanaResultados();
    else if (st.pestana === "tanque") c = this.pestanaTanque();
    else if (st.pestana === "nuevas") c = this.pestanaNuevas();
    else if (st.pestana === "oceano") c = this.pestanaOceano();
    else c = this.pestanaLegendarios();
    c.classList.add("cat-cuerpo");
    return c;
  }
  vacio(titulo, texto, ...extra) {
    return el("div", { class: "cat-vacio-caja" },
      el("div", { class: "cat-vacio-icono", "aria-hidden": "true" }, el("i"), el("i"), el("i")),
      el("h3", {}, titulo), el("p", {}, texto), ...extra);
  }
  seccion(titulo, hechas, total, txt, cartas, nota = null) {
    return el("section", { class: "cat-seccion" },
      el("div", { class: "cat-seccion-cab" }, el("h2", {}, titulo),
        total != null ? el("div", { class: "cat-barra", title: txt }, el("i", { style: `width:${total ? (100 * hechas / total).toFixed(1) : 0}%` })) : null,
        el("span", { class: "cat-progreso-txt" }, txt)),
      nota ? el("p", { class: "cat-nota" }, nota) : null,
      cartas.length ? el("div", { class: "cat-rejilla" }, ...cartas) : el("p", { class: "cat-nota cat-sin" }, "Ninguna carta con este filtro."));
  }
  /** Deja elegida una carta que esté a la vista (si la elegida no lo está, la primera descubierta). */
  elegir(crits) {
    if (!crits.some((c) => c.id === this.st.sel)) this.st.sel = (crits.find((c) => c.descubierta) || crits[0])?.id ?? null;
  }

  // ---------------------------------------------------------------- pestaña Por tanque
  pestanaTanque() {
    const st = this.st, T = this.T(st.tanque) || this.tanques.values().next().value;
    const filtra = st.estado !== "todas";
    const riel = el("nav", { class: "cat-riel cat-scroll", "aria-label": "Tanques" },
      filtra ? el("div", { class: "cat-riel-tit" }, `${ESTADOS.find((e) => e[0] === st.estado)[1]}, por tanque`) : null, ...[...this.tanques.values()].map((X) => {
      const n = filtra ? [...X.base, ...X.nuevas].filter((c) => this.pasa(c)).length : null;
      const total = X.base.length;
      const txt = filtra ? String(n) : total ? `${X.desc}/${total}` : pl(X.nNuevas, "nueva", "nuevas");
      return el("button", { class: "cat-riel-t" + (X.id === T.id ? " sel" : "") + (X.abierto ? "" : " cat-cerrado") + (filtra && !n ? " cat-nada" : ""), "data-tanque": X.id,
        title: `${this.tituloTanque(X)} · ${X.abierto ? `${X.desc} de ${total} especies base` : "sin abrir"}`, onclick: () => this.ir({ tanque: X.id }) },
        el("b", {}, X.id), el("span", {}, X.nombre), el("small", {}, txt),
        el("u", {}, el("s", { style: `width:${total ? (100 * X.desc / total).toFixed(0) : X.nNuevas ? 100 : 0}%` })));
    }));
    const base = T.base.filter((c) => this.pasa(c));
    const nuevas = T.nuevas.filter((c) => this.pasa(c));
    const huecos = filtra && st.estado !== "por_descubrir" ? [] : T.huecos;
    const invit = T.invitadas.map((v) => ({ v, c: this.crit.get(v.criatura) })).filter((x) => x.c && this.pasa(x.c));
    this.elegir([...base, ...nuevas, ...invit.map((x) => x.c)]);
    const enPrueba = T.nuevas.length - T.nNuevas;
    const cab = el("div", { class: "cat-progreso" },
      el("h1", {}, this.tituloTanque(T)),
      el("span", { class: "cat-chipt" + (T.abierto ? "" : " cat-cerrado") }, T.abierto ? `abierto el ${fecha(T.abierto)}` : "sin abrir"),
      el("div", { class: "cat-progreso-txt" }, [T.base.length ? `${T.desc} de ${T.base.length} especies base` : "sin especies base", pl(T.nNuevas, "especie nueva", "especies nuevas"),
        pl(T.nVar, "variante", "variantes")].join(" · ")),
      el("span", { class: "cat-amb", title: T.linea }, this.ambiente(T)));
    const secs = [];
    if (!T.abierto) secs.push(el("p", { class: "cat-aviso-t" }, el("b", {}, "Tanque sin abrir. "), `Sus ${T.base.length} especies base esperan en silueta: se descubren al eclosionar por primera vez. `, el("span", { class: "cat-tenue" }, T.linea)));
    if (T.base.length) secs.push(this.seccion("Especies base", T.desc, T.base.length, `${T.desc} de ${T.base.length}`, base.map((c) => this.carta(c))));
    else secs.push(el("p", { class: "cat-aviso-t" }, el("b", {}, "Sin reglas no tiene especies propias. "), "Aquí solo hay especies nuevas nacidas en este tanque e invitadas de otros tanques. ", el("span", { class: "cat-tenue" }, T.linea)));
    if (T.abierto || T.nuevas.length) secs.push(this.seccion("Especies nuevas", T.nNuevas, T.nNuevas + T.huecos.length + enPrueba,
      `${pl(T.nNuevas, "descubierta", "descubiertas")}${enPrueba ? ` · ${enPrueba} en prueba` : ""}${T.huecos.length ? ` · ${T.huecos.length} por descubrir` : ""}`,
      [...nuevas.map((c) => this.carta(c)), ...huecos.map((h) => this.cartaHueco(h))],
      "Dos o más rasgos clave distintos de las especies de su linaje y de las especies nuevas, mantenidos 3 generaciones. A un solo rasgo es una variante."));
    // invitadas: especies de otros tanques que viven ahora en este (no cuentan para el progreso del tanque)
    const vivas = T.invitadas.reduce((s, v) => s + (v.vivas || 0), 0);
    if (T.invitadas.length) secs.push(this.seccion("Invitadas", null, null,
      `${pl(T.invitadas.length, "especie de otro tanque vive aquí", "especies de otros tanques viven aquí")} · ${pl(vivas, "individuo", "individuos")}`,
      invit.map(({ v, c }) => this.carta(c, { invitada: true, veces: "×" + v.vivas, titulo: "vivas en este tanque",
        sub: `De ${this.tituloTanque(this.T(c.tanque), true).toLowerCase()} · aquí desde el ${fecha(v.desde)}` })),
      "No son de este tanque: nacieron en otro y viven aquí. No cuentan para su progreso; su carta sigue en el álbum de su tanque natal."));
    else if (T.abierto && st.estado === "todas") secs.push(el("section", { class: "cat-seccion cat-seccion-vacia" },
      el("div", { class: "cat-seccion-cab" }, el("h2", {}, "Invitadas"), el("span", { class: "cat-progreso-txt" }, "ninguna criatura de otro tanque vive aquí"))));
    return el("div", { class: "cat-tanque-vista" }, riel,
      el("div", { class: "cat-tanque" }, cab, el("div", { class: "cat-medio" }, el("div", { class: "cat-secciones cat-scroll" }, ...secs), this.lado())));
  }
  cartaHueco(h) {
    return el("div", { class: "cat-carta cat-sil cat-hueco" }, silueta0(),
      el("div", { class: "cat-carta-info" }, el("div", { class: "cat-fila" }, el("span", { class: "cat-carta-nombre cat-tenue" }, "Sin descubrir")), el("div", { class: "cat-sub" }, h.pista)));
  }

  // ---------------------------------------------------------------- pestaña Especies nuevas (todas, en el orden de los tanques)
  pestanaNuevas() {
    const R = this.resumen;
    const grupos = [...this.tanques.values()].map((T) => ({ T, crits: T.nuevas.filter((c) => this.pasa(c)), huecos: this.st.estado === "todas" || this.st.estado === "por_descubrir" ? T.huecos : [] }))
      .filter((g) => g.crits.length || g.huecos.length);
    this.elegir(grupos.flatMap((g) => g.crits));
    const secs = grupos.map(({ T, crits, huecos }) => el("section", { class: "cat-seccion" },
      el("div", { class: "cat-seccion-cab" }, el("h2", {}, el("button", { class: "cat-enlace", onclick: () => this.irATanque(T.id) }, this.tituloTanque(T))),
        el("span", { class: "cat-progreso-txt" }, [T.nNuevas ? pl(T.nNuevas, "especie nueva", "especies nuevas") : null, T.nuevas.length > T.nNuevas ? `${T.nuevas.length - T.nNuevas} en prueba` : null,
          huecos.length ? `${huecos.length} por descubrir` : null].filter(Boolean).join(" · "))),
      el("div", { class: "cat-rejilla" }, ...crits.map((c) => this.carta(c)), ...huecos.map((h) => this.cartaHueco(h)))));
    return el("div", { class: "cat-tanque" },
      el("div", { class: "cat-progreso" }, el("h1", {}, "Especies nuevas"),
        el("div", { class: "cat-progreso-txt" }, `${pl(R.nuevas, "reconocida", "reconocidas")} · ${R.enPrueba} en prueba`),
        el("p", { class: "cat-regla" }, "Dos o más rasgos clave distintos de su linaje y de las demás especies nuevas, mantenidos 3 generaciones. En el orden de los tanques, como las especies base.")),
      el("div", { class: "cat-medio" }, el("div", { class: "cat-secciones cat-grupos cat-scroll" }, ...(secs.length ? secs : [el("p", { class: "cat-nota cat-sin" }, "Ninguna especie nueva con este filtro.")])), this.lado()));
  }

  // ---------------------------------------------------------------- pestaña Océano
  pestanaOceano() {
    const R = this.resumen;
    const grupos = [...this.crit.values()].filter((c) => (ALBUM.includes(c.tipo) || c.tipo === "individuo") && c.descubierta && this.enOceano(c) > 0 && this.pasa(c))
      .map((c) => ({ c, n: this.enOceano(c) })).sort((a, b) => b.n - a.n || this.nombre(a.c).localeCompare(this.nombre(b.c), "es"));
    this.elegir(grupos.map((g) => g.c));
    const llegadas = (this.partida.oceano?.llegadas || []).filter((l) => this.crit.get(l.criatura));
    const lista = el("aside", { class: "cat-llegadas cat-scroll" },
      el("h2", {}, "Últimas llegadas", ejemplo("de ejemplo")),
      ...llegadas.map((l) => {
        const c = this.crit.get(l.criatura);
        return el("button", { class: "cat-llegada", title: "Abrir su ficha", onclick: () => this.abrir(c.id, "genoma") },
          arte("f", c.id),
          el("div", {}, el("b", {}, this.nombre(c), l.n > 1 ? el("i", {}, ` ×${l.n}`) : null),
            el("span", {}, `${fecha(l.fecha)} · ${this.tituloTanque(this.T(l.tanque), true)} · G${l.generacion}`), el("span", {}, l.motivo)));
      }));
    const rejilla = this.seccion("Recuento por especie", null, null, `${grupos.length} con genomas en el océano · variantes incluidas en su especie`,
      grupos.map(({ c, n }) => {
        const nv = (this.varsDe.get(c.id) || []).filter((v) => v.contadores?.oceano).length;
        return this.carta(c, { veces: "×" + n, titulo: "genomas en el océano", sub: `${this.tituloTanque(this.T(c.tanque), true)}${nv ? ` · ${pl(nv, "variante", "variantes")}` : ""}` });
      }));
    return el("div", { class: "cat-tanque" },
      el("div", { class: "cat-progreso" }, el("h1", {}, "Océano"),
        el("div", { class: "cat-progreso-txt" }, `${R.oceano.toLocaleString("es")} genomas`),
        el("p", { class: "cat-regla" }, "Aquí van las crías que no se quedan y las criaturas que terminan su vida. Su genoma se guarda y se puede replicar en un tanque.")),
      el("div", { class: "cat-medio" }, lista, el("div", { class: "cat-secciones cat-scroll" }, rejilla), this.lado()));
  }

  // ---------------------------------------------------------------- pestaña Legendarios
  legEstado(L) { const s = this.partida.legendarios?.[L.id] || {}; return { ...s, pistas: s.descubierto ? L.condiciones.map((_, i) => i) : s.pistas || [] }; }
  pestanaLegendarios() {
    const st = this.st, R = this.resumen;
    const lista = LEGENDARIOS.map((L, i) => ({ L, i, s: this.legEstado(L) }))
      .filter(({ s }) => st.estado === "descubiertas" ? s.descubierto : st.estado === "por_descubrir" ? !s.descubierto : st.estado === "con_estrella" ? this.crit.get(s.criatura)?.estrella : true);
    if (!lista.some((x) => x.L.id === st.leg)) st.leg = lista[0]?.L.id ?? null;
    const cartas = lista.map(({ L, i, s }) => {
      const sel = st.leg === L.id, n = String(i + 1).padStart(2, "0");
      const pistas = el("ul", { class: "cat-pistas" }, ...L.condiciones.map((t, k) => s.pistas.includes(k) ? el("li", { class: "on" }, t) : el("li", { "aria-label": "pista sin revelar" }, el("i"))));
      const attrs = { class: "cat-carta cat-leg" + (s.descubierto ? " cat-leg-ok" : "") + (sel ? " sel" : ""), tabindex: 0, "data-leg": L.id, onclick: () => this.elegirLeg(L.id) };
      if (!s.descubierto) return el("div", attrs,
        el("div", { class: "cat-leg-arte" }, silueta0("cat-arte-mist"), el("span", { class: "cat-leg-q", "aria-hidden": "true" }, "?")),
        el("div", { class: "cat-carta-info" },
          el("div", { class: "cat-fila" }, el("span", { class: "cat-carta-nombre cat-tenue" }, "Sin descubrir"), el("span", { class: "cat-num" }, "n.º " + n)),
          el("div", { class: "cat-sub" }, s.pistas.length ? `${s.pistas.length} de ${L.condiciones.length} pistas` : `${L.condiciones.length} condiciones, ninguna revelada`), pistas));
      const c = this.crit.get(s.criatura);
      return el("div", { ...attrs, ondblclick: () => c && this.abrir(c.id, "genoma") },
        el("div", { class: "cat-leg-arte" }, c ? arte("f", c.id) : silueta0()),
        el("div", { class: "cat-carta-info" },
          el("div", { class: "cat-fila" }, el("span", { class: "cat-carta-nombre cat-oro" }, L.nombre), el("span", { class: "cat-num" }, "n.º " + n)),
          el("div", { class: "cat-sub" }, `Receta cumplida · ${fecha(s.fecha)} · ${this.T(s.tanque)?.nombre || ""}`), pistas));
    });
    return el("div", { class: "cat-tanque" },
      el("div", { class: "cat-progreso" }, el("h1", {}, "Legendarios"),
        el("div", { class: "cat-progreso-txt" }, `${R.legendarios} de ${R.legTotal} recetas cumplidas · ${pl(R.pistas, "pista revelada", "pistas reveladas")}`),
        el("p", { class: "cat-regla" }, "Un rasgo legendario se consigue cuando una cría nace cumpliendo todas las condiciones de su receta. Hasta entonces solo se ven las pistas.")),
      el("div", { class: "cat-medio" }, el("div", { class: "cat-secciones cat-scroll" },
        cartas.length ? el("div", { class: "cat-rejilla cat-rejilla-leg" }, ...cartas) : el("p", { class: "cat-nota cat-sin" }, "Ningún legendario con este filtro.")), this.ladoLeg()));
  }
  elegirLeg(id) {
    this.st.leg = id;
    this.raiz.querySelectorAll(".cat-leg").forEach((x) => x.classList.toggle("sel", x.dataset.leg === id));
    this.raiz.querySelector(".cat-lado")?.replaceWith(this.ladoLeg());
    this.revisar = true;
  }
  ladoLeg() {
    const L = LEGENDARIO[this.st.leg];
    if (!L) return el("aside", { class: "cat-lado" }, el("p", { class: "cat-tenue" }, "Elige una carta."));
    const s = this.legEstado(L), n = LEGENDARIOS.indexOf(L) + 1;
    const receta = (todas) => el("ul", { class: "cat-pistas cat-pistas-lado" }, ...L.condiciones.map((t, k) => todas || s.pistas.includes(k) ? el("li", { class: "on" }, t) : el("li", {}, el("i"), el("span", { class: "cat-tenue" }, "sin revelar"))));
    if (!s.descubierto) {
      return el("aside", { class: "cat-lado" },
        el("div", { class: "cat-etiq" }, `Rasgo legendario · n.º ${String(n).padStart(2, "0")}`, ejemplo()),
        el("h2", { class: "cat-tenue" }, "Sin descubrir"),
        el("div", { class: "cat-lado-arte cat-leg-arte" }, silueta0("cat-arte-mist"), el("span", { class: "cat-leg-q", "aria-hidden": "true" }, "?")),
        el("div", { class: "cat-sub" }, `Pistas: ${s.pistas.length} de ${L.condiciones.length}`),
        receta(false),
        el("p", { class: "cat-nota" }, "Una pista se revela cuando alguna criatura de tu catálogo cumple esa condición. La receta se cumple cuando una cría nace con todas a la vez."),
        el("div", { class: "cat-datos cat-datos-v" },
          el("div", { class: "cat-dato" }, el("span", {}, "Resultado"), el("b", { class: "cat-tenue" }, "se sabrá al conseguirlo")),
          el("div", { class: "cat-dato" }, el("span", {}, "Alelos bloqueados"), el("b", {}, L.bloqueados.length ? `desbloquea ${L.bloqueados.length}` : "ninguno")),
          L.fantasia ? el("div", { class: "cat-dato" }, el("span", {}, "Dónde"), el("b", {}, "✦ solo en tanques de fantasía")) : null));
    }
    const c = this.crit.get(s.criatura);
    return el("aside", { class: "cat-lado" },
      el("div", { class: "cat-etiq" }, `Rasgo legendario · n.º ${String(n).padStart(2, "0")}`, ejemplo()),
      el("h2", { class: "cat-oro" }, L.nombre),
      el("div", { class: "cat-cient" }, "Ejemplo real: " + L.ejemplo),
      c ? el("div", { class: "cat-lado-arte cat-leg-arte" }, arte("f", c.id)) : null,
      el("div", { class: "cat-sub" }, "Receta"),
      receta(true),
      L.nota ? el("p", { class: "cat-nota" }, L.nota) : null,
      el("div", { class: "cat-datos cat-datos-v" },
        el("div", { class: "cat-dato" }, el("span", {}, "Resultado"), el("b", {}, L.resultado)),
        el("div", { class: "cat-dato" }, el("span", {}, "Alelos bloqueados"), el("b", {}, L.bloqueados.length ? L.bloqueados.map(([g, a]) => `${a} (${g})`).join(", ") : "ninguno: fija alelos normales")),
        el("div", { class: "cat-dato" }, el("span", {}, "La consiguió"), el("b", {}, c ? `${this.nombre(c)}, G${s.generacion}` : "—")),
        el("div", { class: "cat-dato" }, el("span", {}, "Dónde y cuándo"), el("b", {}, `${this.T(s.tanque)?.nombre || s.tanque} · ${fecha(s.fecha)}`))),
      c ? el("div", { class: "cat-lado-botones" },
        el("button", { class: "boton primario cat-abrir", onclick: () => this.abrir(c.id, "genoma") }, "Abrir su ficha"),
        el("button", { class: "boton", onclick: () => this.abrir(c.id, "linaje") }, "Ver su linaje")) : null);
  }

  // ---------------------------------------------------------------- resultados del buscador
  pestanaResultados() {
    const st = this.st, q = st.q.trim();
    const res = this.buscar(q);
    this.elegir(res);
    const sinNombre = this.resumen.baseTotal - this.resumen.base;
    const cartas = res.slice(0, st.limite).map((c) => this.carta(c, { sub: `${this.tituloTanque(this.T(c.tanque), true)} · ${c.tipo === "variante" ? this.subtitulo(c) : TIPOS[c.tipo]}` }));
    return el("div", { class: "cat-tanque" },
      el("div", { class: "cat-progreso" }, el("h1", {}, `Resultados de «${q}»`),
        el("div", { class: "cat-progreso-txt" }, pl(res.length, "criatura", "criaturas") + (st.estado !== "todas" ? ` · filtro: ${ESTADOS.find((e) => e[0] === st.estado)[1].toLowerCase()}` : "")),
        el("button", { class: "boton cat-limpiar", onclick: () => this.ir({ q: "" }) }, "Quitar la búsqueda"),
        el("p", { class: "cat-regla" }, `Busca en los nombres comunes y científicos de lo descubierto, variantes incluidas. Las ${sinNombre} especies sin descubrir no tienen nombre todavía.`)),
      el("div", { class: "cat-medio" }, el("div", { class: "cat-secciones cat-scroll" },
        res.length ? el("div", { class: "cat-rejilla" }, ...cartas) : this.vacio("Nada con ese nombre", "Ninguna criatura descubierta se llama así. Prueba con otra parte del nombre común o del científico."),
        res.length > st.limite ? el("button", { class: "boton cat-mas", onclick: () => { st.limite += MAX_RESULTADOS; this.pintarCuerpo(); } }, `Mostrar ${Math.min(MAX_RESULTADOS, res.length - st.limite)} más (quedan ${res.length - st.limite})`) : null),
      this.lado()));
  }

  // ---------------------------------------------------------------- cartas y panel de la derecha
  puntos(c) {
    const { vistas, huecos } = this.variantes(c);
    const n = vistas.length + huecos.length;
    if (!n) return el("span", { class: "cat-puntos" });
    return el("span", { class: "cat-puntos", title: `${vistas.length} de ${n} variantes descubiertas` },
      ...Array.from({ length: Math.min(n, 8) }, (_, i) => el("i", { class: i < vistas.length ? "on" : "" })));
  }
  /** Carta del álbum. o.sub y o.veces cambian el texto según la pestaña (invitada, océano, resultado de búsqueda). */
  carta(c, o = {}) {
    const sel = this.st.sel === c.id;
    if (!c.descubierta) {
      return el("div", { class: "cat-carta cat-sil" + (sel ? " sel" : ""), tabindex: 0, title: "Sin descubrir", "data-id": c.id,
        onclick: () => this.seleccionar(c.id) },
        silueta0(),
        el("div", { class: "cat-carta-info" },
          el("div", { class: "cat-fila" }, el("span", { class: "cat-carta-nombre cat-tenue" }, "Sin descubrir"), el("span", { class: "cat-num" }, "n.º " + String(c.numero).padStart(3, "0"))),
          el("div", { class: "cat-sub" }, c.pista || "Especie base del tanque")));
    }
    return el("div", { class: "cat-carta" + (o.invitada ? " cat-invitada" : "") + (sel ? " sel" : ""), tabindex: 0, "data-id": c.id,
      onclick: () => this.seleccionar(c.id), ondblclick: () => this.abrir(c.id, "genoma"),
      onkeydown: (e) => { if (e.key === "Enter") this.abrir(c.id, "genoma"); } },
      arte("f", c.id),
      el("div", { class: "cat-carta-info" },
        el("div", { class: "cat-fila" }, el("span", { class: "cat-carta-nombre" }, this.nombre(c)),
          el("span", { class: "cat-veces", title: o.titulo || "veces eclosionada" }, o.veces ?? "×" + (c.contadores?.eclosiones ?? 0))),
        el("div", { class: "cat-sub" }, o.sub || this.subtitulo(c)),
        el("div", { class: "cat-fila" }, this.puntos(c),
          c.legendario ? el("span", { class: "cat-estrella" }, "✦ legendario") : c.estrella ? el("span", { class: "cat-estrella" }, "★ con estrella") : null)));
  }
  seleccionar(id) {
    if (this.st.sel === id) return;
    this.st.sel = id;
    this.raiz.querySelectorAll(".cat-carta[data-id]").forEach((x) => x.classList.toggle("sel", x.dataset.id === id));
    this.raiz.querySelector(".cat-lado")?.replaceWith(this.lado());
    this.revisar = true;
  }
  lado() {
    const c = this.crit.get(this.st.sel);
    if (!c) return el("aside", { class: "cat-lado" }, el("p", { class: "cat-tenue" }, "Elige una carta."));
    const T = this.T(c.tanque);
    const natal = el("button", { class: "cat-enlace", title: "Ir a su tanque", onclick: () => this.irATanque(c.tanque, ALBUM.includes(c.tipo) ? c.id : c.madre) }, this.tituloTanque(T));
    if (!c.descubierta) {
      return el("aside", { class: "cat-lado" }, el("div", { class: "cat-etiq" }, "Seleccionada"),
        el("h2", { class: "cat-tenue" }, "Sin descubrir"),
        el("div", { class: "cat-lado-arte" }, silueta0()),
        el("p", {}, c.pista || "Especie base del tanque"),
        el("div", { class: "cat-datos" }, el("div", { class: "cat-dato" }, el("span", {}, "Tanque"), natal)),
        el("p", { class: "cat-nota" }, `Hueco n.º ${String(c.numero).padStart(3, "0")} del álbum. Todas las no descubiertas usan la misma silueta de pez base: la pista es solo el texto.`));
    }
    const k = c.contadores || {};
    const { vistas, huecos } = this.variantes(c);
    const madre = c.tipo === "variante" ? this.crit.get(c.madre) : null;
    const prog = c.progenitores ? c.progenitores.map((p) => this.nombre(this.crit.get(p) || { id: p })).join(" × ") : c.tipo === "especie_base" ? "especie base" : madre ? this.nombre(madre) : "—";
    const fila = (a, b) => el("div", { class: "cat-dato" }, el("span", {}, a), el("b", {}, b));
    const total = this.enOceano(c);
    return el("aside", { class: "cat-lado" },
      el("div", { class: "cat-etiq" }, "Seleccionada", ejemplo()),
      el("h2", {}, this.nombre(c)),
      el("div", { class: "cat-cient" }, this.cientifico(c) || "—"),
      el("div", { class: "cat-datos" },
        fila("Veces eclosionada", k.eclosiones ?? 0), fila("Primera eclosión", fecha(c.primera_eclosion)), fila("Generación más alta", "G" + (c.generacion_max ?? 0)),
        fila("Vivas en tanques", k.vivas ?? 0), fila("En el océano", total > (k.oceano ?? 0) ? `${k.oceano ?? 0} · ${total} con variantes` : k.oceano ?? 0),
        fila(madre ? "Variante de" : "Progenitores", prog), el("div", { class: "cat-dato" }, el("span", {}, "Tanque natal"), natal),
        this.invitadaEn.get(c.id) ? el("div", { class: "cat-dato" }, el("span", {}, "Invitada en"), el("b", {}, ...this.invitadaEn.get(c.id).flatMap(({ T: X, v }, i) => [i ? ", " : null,
          el("button", { class: "cat-enlace", title: `${this.tituloTanque(X)} · ${pl(v.vivas, "viva", "vivas")} desde el ${fecha(v.desde)}`, onclick: () => this.irATanque(X.id, c.id) }, `${X.fantasia ? X.nombre : "tanque " + X.id} (${v.vivas})`)]))) : null,
        c.legendario && LEGENDARIO[c.legendario] ? el("div", { class: "cat-dato" }, el("span", {}, "Legendario"),
          el("button", { class: "cat-enlace cat-oro", onclick: () => this.ir({ pestana: "legendarios", q: "", leg: c.legendario }) }, LEGENDARIO[c.legendario].nombre)) : null),
      ALBUM.includes(c.tipo) ? el("div", { class: "cat-sub" }, `Variantes: ${vistas.length} de ${vistas.length + huecos.length}`) : null,
      vistas.length ? el("div", { class: "cat-mini" }, ...vistas.slice(0, 4).map((v) => arte("f", v.id, "", { title: this.nombre(this.crit.get(v.id)) }))) : null,
      el("div", { class: "cat-lado-botones" },
        el("button", { class: "boton primario cat-abrir", onclick: () => this.abrir(c.id, "genoma") }, "Abrir ficha completa"),
        el("button", { class: "boton", onclick: () => this.aviso("Replicar en un tanque: no está en la maqueta", "info") }, "Replicar en un tanque")));
  }

  // ---------------------------------------------------------------- ficha
  vistaFicha() {
    const st = this.st, c = this.crit.get(st.ficha);
    const pest = [["genoma", "Genoma"], ["linaje", "Linaje"], ["notas", "Notas y variantes"]];
    const origen = st.q.trim() ? "Resultados" : st.pestana === "tanque" ? "Álbum" : PESTANAS.find((p) => p[0] === st.pestana)[1];
    const cab = el("header", { class: "cat-cab" },
      el("div", { class: "cat-cab-izq" },
        el("button", { class: "boton cat-volver", onclick: () => this.volver(), title: "Volver (Esc)" }, "← " + origen),
        el("div", { class: "cat-miga" }, el("b", {}, "Catálogo"), ` · Ficha genética · ${this.codigo(c)}`),
        el("nav", { class: "cat-pestanas", role: "tablist" }, ...pest.map(([k, t]) => el("button", { class: st.fpestana === k ? "activa" : "", role: "tab",
          "aria-selected": String(st.fpestana === k), onclick: () => { st.fpestana = k; this.liberar(); this.render(); } }, t)))),
      el("div", { class: "cat-cab-der" },
        ejemplo("partida de ejemplo"),
        el("button", { class: "boton" + (c.estrella ? " cat-on" : ""), onclick: () => { c.estrella = !c.estrella; this.render(); } }, c.estrella ? "★ Con estrella" : "☆ Marcar con estrella"),
        el("button", { class: "boton primario cat-lab", onclick: () => this.abrirEnLab(this.fichaLab(c), this.sexoDe(c)), title: "Abre esta criatura en la vista Criatura" }, "Enviar al Laboratorio")));
    const ancho = st.fpestana === "linaje";
    let der;
    if (st.fpestana === "genoma") der = this.pestanaGenoma(c);
    else if (st.fpestana === "linaje") der = this.pestanaLinaje(c);
    else der = this.pestanaNotas(c);
    return el("div", { class: "cat-ficha" + (ancho ? " cat-ancha" : "") }, cab,
      el("div", { class: "cat-ficha-cuerpo" }, ancho ? null : this.columnaIzq(c), el("section", { class: "cat-der cat-scroll" }, der)));
  }
  columnaIzq(c) {
    const k = c.contadores || {};
    const { vistas, huecos } = this.variantes(c);
    const stat = (v, t, cls = "") => el("div", { class: "cat-stat " + cls }, el("b", {}, String(v)), el("span", {}, t));
    const tipo = (TIPOS[c.tipo] || c.tipo).toLowerCase();
    const T = this.T(c.tanque);
    let origen;
    if (c.progenitores) {
      const co = c.cruce_origen;
      origen = el("div", { class: "cat-origen" },
        el("div", { class: "cat-sub" }, co ? `Cruce de origen · ${co.tipo}, día ${co.dia}${co.probabilidad ? " · repetirlo: " + co.probabilidad : ""}` : "Progenitores"),
        el("div", { class: "cat-cruce" }, this.miniNodo(c.progenitores[0]), el("span", { class: "cat-por" }, "×"), this.miniNodo(c.progenitores[1])));
    } else if (c.madre) {
      origen = el("div", { class: "cat-origen" }, el("div", { class: "cat-sub" }, "Variante de"), el("div", { class: "cat-cruce" }, this.miniNodo(c.madre)));
    } else {
      const L = this.linajeDe(c);
      origen = el("div", { class: "cat-origen" }, el("div", { class: "cat-sub" }, `Especie base · ${this.tituloTanque(T)}`),
        L ? el("p", { class: "cat-p" }, "Aparece en el ", el("a", { href: "#", onclick: (e) => { e.preventDefault(); this.st.fpestana = "linaje"; this.render(); } }, L.L.titulo.toLowerCase()), ".") : el("p", { class: "cat-p cat-tenue" }, "Todavía no aparece en ningún linaje."));
    }
    // macho y hembra: solo si la ficha trae librea_macho / librea_hembra (la fase de color; las crías son iguales que los adultos)
    const dimorfa = this.sexos(c);
    const clave = dimorfa ? `${c.id}@${this.st.sexo}` : c.id;
    const sexos = dimorfa ? el("div", { class: "cat-sexos", role: "group", "aria-label": "Sexo" }, ...[["macho", "♂ Macho"], ["hembra", "♀ Hembra"]].map(([s, t]) =>
      el("button", { class: "cat-sexo" + (this.st.sexo === s ? " activa" : ""), "aria-pressed": String(this.st.sexo === s), onclick: () => { this.st.sexo = s; this.render(); } },
        arte("f", `${c.id}@${s}`, "", { "data-m": String(+(1.16 / GN.escalaSexo(this.ficha(c), s)).toFixed(3)), title: this.fichaDe(c, s).descripcion || "" }), el("span", {}, t)))) : null;
    return el("section", { class: "cat-izq" },
      el("div", { class: "cat-grande" }, arte("f", clave, "", { "data-m": dimorfa ? String(+(1.2 / GN.escalaSexo(this.ficha(c), this.st.sexo)).toFixed(3)) : "1.2" }),
        this.st.fpestana === "notas" ? el("span", { class: "cat-lamina" }, `lámina 1 · ${dimorfa ? this.st.sexo : "adulto"}${c.tipo === "especie_base" ? "" : ", generación " + (c.generacion_max ?? 0)}`) : null),
      sexos,
      el("div", {}, el("h1", { class: "cat-nombre" }, this.nombre(c)),
        el("div", { class: "cat-cient" }, el("i", {}, this.cientifico(c) || "sin nombre científico"), ` · ${tipo}`)),
      el("div", { class: "cat-stats" },
        stat(k.eclosiones ?? 0, "veces eclosionada"), stat(fecha(c.primera_eclosion), "primera eclosión"), stat("G" + (c.generacion_max ?? 0), "generación más alta"),
        stat(k.vivas ?? 0, "vivas en tanques"), stat(k.oceano ?? 0, "en el océano"), stat(vistas.length + huecos.length ? `${vistas.length} / ${vistas.length + huecos.length}` : "—", "variantes", "cat-oro")),
      this.cajaClasif(c),
      origen);
  }
  /** «Se diferencia de X en: …» con el recuento y la regla aplicada. */
  cajaClasif(c) {
    const t = this.textoClasif(c);
    if (!t) return null;
    return el("div", { class: "cat-clasif" },
      el("div", { class: "cat-sub" }, "Clasificación por rasgos clave", el("span", { class: "cat-nota", title: "Las especies base son fijas: solo cuentan las especies de su linaje y las especies nuevas reconocidas" }, " · frente a su linaje y las especies nuevas")),
      el("p", {}, "Se diferencia de ", el("a", { href: "#", onclick: (e) => { e.preventDefault(); this.abrir(t.especie.id); } }, this.nombre(t.especie)),
        " en: ", el("b", {}, t.lista), ` (${t.n})`),
      el("p", { class: "cat-clasif-concl" + (c.tipo === "especie_nueva" ? " cat-oro" : "") }, t.concl));
  }
  miniNodo(id) {
    const c = this.crit.get(id);
    if (!c) return el("div", { class: "cat-mini-nodo" }, id);
    return el("button", { class: "cat-mini-nodo", title: "Abrir su ficha", onclick: () => this.abrir(id) }, arte("f", id), el("span", {}, this.nombre(c)));
  }

  pestanaGenoma(c) {
    const st = this.st;
    const sx = this.sexoDe(c);   // con dos libreas, la rejilla lee la del sexo elegido (el gen 93 dice en qué se diferencian)
    const porCrom = CROMOSOMAS.map((nombre, i) => ({ nombre, i, genes: GENES.filter((g) => g.crom === i + 1).sort((a, b) => a.n - b.n) }));
    const detalle = el("div", { class: "cat-gen-detalle", "aria-live": "polite" });
    const pinta = (n) => {
      if (n == null) { detalle.replaceChildren(el("span", { class: "cat-tenue" }, "Pasa el ratón por una celda (o púlsala para fijarla): número, nombre, las dos copias y lo que se ve.")); return; }
      const x = this.gen(n, c, sx);
      const cop = x.par ? [x.par[0], x.par[1]] : x.exp.copias ? x.exp.copias : x.exp.fuente === "latente" ? [x.exp.v, x.exp.v] : null;
      detalle.replaceChildren(
        el("b", {}, `g${n} · ${x.g.nombre}`), el("span", { class: "cat-tenue" }, ` · cromosoma ${x.g.crom} · ${x.g.tipo === "C" ? "continuo" : "discreto"}`),
        el("div", { class: "cat-gen-copias" },
          el("span", {}, "Copia A: ", el("b", {}, cop ? cop[0] : "—")), el("span", {}, "Copia B: ", el("b", {}, cop ? cop[1] : "—")),
          el("span", {}, "Se ve: ", el("b", { class: "cat-e-" + x.estado }, x.estado === "latente" ? "nada (el plano no lo dibuja)" : x.exp.v),
            x.exp.color ? el("i", { class: "cat-chip", style: `background:${GN.toHex(x.exp.color)}` }) : null,
            el("small", { class: "cat-fuente" }, fuenteTxt(x.exp.fuente))),
          !x.par && x.exp.fuente !== "latente" && x.exp.fuente !== "sin dato" ? el("small", { class: "cat-tenue" }, "copias no registradas (especie base: se suponen iguales)") : null),
        el("div", { class: "cat-tenue cat-gen-her" }, "Herencia: " + x.g.herencia + (x.mut ? ` · mutación en ${x.mut.generacion}: ${x.mut.nota}` : "")));
    };
    st.abiertos ||= new Set([0, 1, 2, 3, 4, 5]);   // 7, 8 y 9 (rasgos, comportamiento, fisiología) salen plegados
    const filas = porCrom.map((cr) => {
      const abierto = st.abiertos.has(cr.i);
      const conDato = cr.genes.filter((g) => !this.gen(g.n, c, sx).sinDato).length;
      const plegar = () => { abierto ? st.abiertos.delete(cr.i) : st.abiertos.add(cr.i); this.render(); };
      return el("div", { class: "cat-crom" + (abierto ? "" : " cat-plegado") },
      el("button", { class: "cat-crom-nom", title: `Cromosoma ${cr.i + 1}: ${cr.nombre} · pulsa para ${abierto ? "plegar" : "desplegar"}`, "aria-expanded": String(abierto), onclick: plegar },
        el("i", {}, abierto ? "▾" : "▸"), `${cr.i + 1} · ${CORTOS[cr.i]}`),
      !abierto ? el("button", { class: "cat-crom-resumen", onclick: plegar }, `${cr.genes.length} genes · ${conDato} con dato`) :
      el("div", { class: "cat-celdas" }, ...cr.genes.map((g) => {
        const x = this.gen(g.n, c, sx);
        const b = el("button", { class: `cat-celda cat-e-${x.estado}${x.sinDato ? " cat-sindato" : ""}${x.ok === false ? " cat-mal" : ""}${st.fijo === g.n ? " fija" : ""}`,
          "aria-label": `Gen ${g.n}, ${g.nombre}`, title: `g${g.n} · ${g.nombre}`,
          onmouseenter: () => pinta(g.n), onfocus: () => pinta(g.n), onmouseleave: () => pinta(st.fijo),
          onclick: () => { st.fijo = st.fijo === g.n ? null : g.n; this.raiz.querySelectorAll(".cat-celda.fija").forEach((q) => q.classList.remove("fija")); if (st.fijo) b.classList.add("fija"); pinta(st.fijo); } },
          el("span", {}, String(g.n)));
        return b;
      })),
      el("div", { class: "cat-crom-org" }, c.origen_cromosomas?.[cr.i] || "—"));
    });
    pinta(st.fijo);
    const leyenda = el("div", { class: "cat-leyenda" }, ...[["expresa", "se expresa"], ["portadora", "portadora"], ["latente", "latente"], ["mutacion", "mutación"]]
      .map(([k, t]) => el("span", {}, el("i", { class: "cat-celda cat-e-" + k }), t)), el("span", {}, el("i", { class: "cat-celda cat-e-expresa cat-sindato" }), "sin dato en la ficha"));
    // alelos destacados
    // los que la entrada destaque; si no, los más vistosos que su ficha defina (las criaturas de montaje aún no traen genes de forma)
    const dest = (c.destacados || (this.esPez(c) ? [20, 47, 41, 46, 33, 22] : [1, 116, 2, 47, 41, 44, 46, 45])).filter((n) => !this.gen(n, c, sx).sinDato);
    const tabla = el("div", { class: "cat-tabla" },
      el("div", { class: "cat-tr cat-th" }, el("div", {}, "N.º"), el("div", {}, "Gen"), el("div", {}, "Copia A"), el("div", {}, "Copia B"), el("div", {}, "Resultado"), el("div", { title: "¿Coincide con lo que dibuja la ficha?" }, "Ficha")),
      ...dest.map((n) => {
        const x = this.gen(n, c, sx);
        const par = x.par || [x.exp.v, x.exp.v];
        const res = x.res || resolverHerencia(n, par[0], par[1]);
        const ok = coincide(res, x.exp);
        const ve = res.azar ? (ok ? x.exp.v : res.ve.join(" o ")) : res.ve.join(" + ");
        const cls = x.mut ? "cat-e-mutacion" : res.estado === "portadora" ? "cat-e-portadora" : "cat-e-expresa";
        return el("div", { class: "cat-tr", onmouseenter: () => pinta(n), onmouseleave: () => pinta(st.fijo) },
          el("div", { class: "cat-tenue" }, String(n)), el("div", {}, el("b", {}, x.g.nombre)),
          el("div", {}, par[0]), el("div", {}, par[1]),
          el("div", { class: cls }, `${ve} · ${x.mut ? "mutación en " + x.mut.generacion : res.texto}`),
          el("div", { class: ok === false ? "cat-mal-txt" : "cat-ok-txt", title: `La ficha dibuja: ${x.exp.v}` }, ok === false ? `≠ ${x.exp.v}` : ok ? "✓" : "—"));
      }));
    return el("div", { class: "cat-genoma" },
      el("div", { class: "cat-caja" },
        el("div", { class: "cat-caja-cab" }, el("h2", {}, `Genoma · ${GENES.length} genes en 9 cromosomas${sx ? " · " + sx : ""}`), leyenda),
        el("div", { class: "cat-croms" }, ...filas),
        detalle,
        el("p", { class: "cat-nota" }, "Real: el valor que se expresa de los genes que dibuja el Laboratorio, leído de la ficha. ", ejemplo("de ejemplo"), " las dos copias, portadoras, mutaciones y el origen de cada cromosoma.")),
      el("div", { class: "cat-caja" },
        el("div", { class: "cat-caja-cab" }, el("h2", {}, "Alelos destacados"), c.genoma ? ejemplo("copias de ejemplo") : ejemplo("especie base: copias supuestas iguales")),
        tabla,
        el("p", { class: "cat-nota" }, "El resultado se calcula con la regla de herencia de la Tabla de genes; la última columna lo compara con lo que dibuja la ficha.")));
  }


  pestanaLinaje(c) {
    const L = this.linajeDe(c);
    if (!L) {
      return el("div", { class: "cat-linaje" }, el("div", { class: "cat-lin-cab" }, el("div", {}, el("div", { class: "cat-sub" }, "Catálogo · árbol de linaje"), el("h1", {}, this.nombre(c)))),
        this.vacio("Sin linaje registrado", c.tipo === "especie_base"
          ? "Es una especie base y aún no ha entrado en ningún cruce con otras especies. Cuando lo haga, su linaje aparecerá aquí."
          : "Esta criatura no tiene sucesos de linaje en la partida de ejemplo."));
    }
    const lin = L.L;
    const cols = [];
    for (const k of lin.columnas) {
      if (k.paso) { cols.push(el("div", { class: "cat-paso" }, el("span", {}, k.paso), el("i"))); continue; }
      cols.push(el("div", { class: "cat-gen" },
        el("div", { class: "cat-gen-cab" }, el("b", {}, k.g), el("span", {}, k.sub)),
        el("div", { class: "cat-gen-nodos" }, ...k.nodos.map((nd) => {
          const x = this.crit.get(nd.id);
          const yo = nd.id === c.id;
          return el("button", { class: "cat-nodo" + (nd.marca ? " cat-nodo-oro" : "") + (yo ? " cat-nodo-yo" : ""), title: yo ? "Esta ficha" : "Abrir su ficha",
            onclick: () => this.abrir(nd.id, "linaje") },
            arte("f", nd.id),
            el("div", { class: "cat-nodo-info" }, el("b", {}, x ? this.nombre(x) : nd.id), el("span", {}, nd.sub), nd.marca ? el("span", { class: "cat-oro" }, nd.marca) : null));
        }))));
    }
    const reg = el("aside", { class: "cat-registro" },
      el("h2", {}, "Registro"),
      el("div", { class: "cat-reg-lista" }, ...lin.registro.map((r) => el("div", { class: "cat-reg" },
        el("div", { class: "cat-reg-pt" }, el("i", { class: "cat-r-" + r.tipo }), el("u")),
        el("div", {}, el("div", { class: "cat-sub" }, `${fecha(r.fecha)} · ${r.g}`), el("div", { class: "cat-reg-txt" }, r.texto))))),
      el("div", { class: "cat-reg-pie" },
        el("p", { class: "cat-sub" }, `${pl(lin.oceano, "genoma de este linaje está", "genomas de este linaje están")} en el océano y se ${lin.oceano === 1 ? "puede" : "pueden"} replicar.`),
        el("button", { class: "boton primario", onclick: () => this.ir({ pestana: "oceano", q: "" }) }, "Ver en el océano"),
        el("button", { class: "boton", onclick: () => this.aviso("Repetir el cruce de origen: no está en la maqueta", "info") }, "Repetir el cruce de origen")));
    return el("div", { class: "cat-linaje" },
      el("div", { class: "cat-lin-cab" },
        el("div", {}, el("div", { class: "cat-sub" }, "Catálogo · árbol de linaje", ejemplo()),
          el("h1", {}, lin.titulo), L.aparece ? el("p", { class: "cat-sub" }, `${this.nombre(c)} aparece en este linaje (marcada).`) : null),
        el("div", { class: "cat-chips" }, ...lin.chips.map((t) => el("span", {}, t)))),
      el("div", { class: "cat-lin-cuerpo" }, el("div", { class: "cat-arbol" }, ...cols), reg));
  }

  pestanaNotas(c) {
    const f = this.ficha(c);
    const G = this.esPez(c) ? this.genes(c) : null;
    const { vistas, huecos } = this.variantes(c);
    const rk = this.rasgos(c);
    const tc = this.textoClasif(c);
    const rkTxt = rk ? Object.entries(CLAVE).filter(([n]) => n in rk).map(([n, nom]) =>
      `${nom} ${n === "2" ? cmTxt(rk[2]) : n === "41" ? `${rk[41] * 60}–${rk[41] * 60 + 60}°` : n === "4" || n === "5" ? "banda " + rk[n] : rk[n]}`).join(" · ") : "";
    const portadoras = Object.keys(c.genoma || {}).map(Number).map((n) => this.gen(n, c)).filter((x) => x.res?.estado === "portadora");
    const notas = c.notas || f?.nota || "Sin notas todavía.";
    const tanque = this.T(c.tanque);
    const cuerpo = G ? `${G.arquetipo} con cola ${this.expresado(20, c).v}` : f?.plano || "";
    const varCarta = (v) => {
      const x = this.crit.get(v.id);
      return el("button", { class: "cat-var", onclick: () => (v.id === c.id ? null : this.abrir(v.id, "notas")), title: v.id === c.id ? "Esta ficha" : "Abrir su ficha" },
        arte("f", v.id), el("b", {}, corto(x, c, this)), el("span", {}, v.nota || ""));
    };
    return el("div", { class: "cat-papel" },
      el("div", { class: "cat-papel-cab" }, el("span", {}, `Cuaderno de campo · entrada n.º ${c.numero ?? "—"}`),
        el("span", {}, c.tipo === "especie_nueva" ? `Especie nueva · reconocida al mantenerse 3 generaciones${c.reconocida ? ` (G${c.reconocida.generacion}, ${fecha(c.reconocida.fecha)})` : ""}` : TIPOS[c.tipo] || "")),
      el("div", { class: "cat-papel-cuerpo" },
        el("div", { class: "cat-papel-izq" },
          el("h1", {}, this.nombre(c)),
          el("div", { class: "cat-papel-cient" }, this.cientifico(c) || "—"),
          el("div", { class: "cat-papel-sub" }, `Tanque natal: ${this.tituloTanque(tanque)} · ${cmTxt(f?.cm)} · ${cuerpo}`),
          el("p", { class: "cat-mano" }, notas),
          el("div", { class: "cat-papel-sub" }, c.notas ? ejemplo("nota de ejemplo") : el("span", { class: "cat-fuente" }, "nota de la ficha"),
            c.tipo !== "especie_base" ? " · Los dos nombres se pueden cambiar." : ""),
          rk ? el("div", { class: "cat-clave" }, el("h3", {}, "Rasgos clave"),
            el("p", {}, rkTxt),
            tc ? el("p", {}, `Referencia (la más cercana de su linaje o de las especies nuevas): ${this.nombre(tc.especie)}, a ${tc.n} (${tc.lista}). `, el("span", { class: c.tipo === "especie_nueva" ? "cat-ok-txt" : "" }, tc.concl),
              el("small", { class: "cat-fuente" }, " calculado de las fichas")) : null) : null,
          el("div", { class: "cat-clave" }, el("h3", {}, "Rasgos y genes ocultos"),
            c.rasgos ? el("p", {}, c.rasgos.join(" · ")) : null,
            el("p", { class: "cat-papel-sub" }, portadoras.length
              ? `Portadora de ${portadoras.map((x) => `${x.res.oculto} (g${x.n})`).join(" y de ")}: no se ve, pero puede aflorar al cruzar dos portadoras.`
              : "Sin portadoras conocidas."))),
        el("div", { class: "cat-papel-der" },
          el("div", { class: "cat-caja-cab" }, el("h2", {}, "Variantes observadas"), el("span", { class: "cat-papel-sub" }, `${vistas.length} de ${vistas.length + huecos.length}`)),
          el("div", { class: "cat-vars" }, ...vistas.map(varCarta),
            ...huecos.map((h) => el("div", { class: "cat-var cat-var-hueco" }, el("div", { class: "cat-var-vacio" }, "sin observar"), el("span", {}, h.pista + (h.gen ? ` · g${h.gen}` : ""))))),
          !vistas.length && !huecos.length ? el("p", { class: "cat-papel-sub" }, "Sin variantes registradas.") : null)));
  }

  // ---------------------------------------------------------------- dibujo
  /** Dibuja una escena en la esquina del lienzo WebGL (que en esta vista es pequeño) a w × h píxeles; devuelve el rectángulo usado. */
  pintar(s, key, w, h, fr, anim, margen) {
    const gl = this.gl, g = gl.gl;
    const W = gl.canvas.width, H = gl.canvas.height;
    const k = Math.min(1, W / w, H / h);                         // si no cabe en el lienzo WebGL, se dibuja más pequeño
    const vp = [0, 0, Math.max(1, Math.floor(w * k)), Math.max(1, Math.floor(h * k))];
    const sil = key[0] === "s";
    g.viewport(...vp); g.scissor(...vp);
    if (sil) { g.clearColor(...SIL_FONDO, 1); g.clear(g.COLOR_BUFFER_BIT); }
    else gl.drawBg(vp, fr.t + (anim ? 0 : semilla(key) * 7), fr.light, 0.5, null);
    if (s.items.length) {
      const cam = fit(s.bounds, vp[2], vp[3], margen, s.wave.amp * 2);
      const fase = anim ? fr.phase + semilla(key) * 6.28 : semilla(key) * 6.28;   // las quietas, en una pose fija
      gl.drawScene(s, vp, cam, { phase: fase, ampMul: sil ? 0.6 : 1, light: fr.light, raw: 0 }, vp);
    }
    return vp;
  }
  /** La silueta genérica se dibuja una sola vez y se reparte como imagen de fondo (--cat-sil) a todas las cartas sin descubrir. */
  prepararSilueta(fr) {
    const key = "s:" + GENERICA.id;
    const s = this.escena(key);
    if (!s) { this.silLista = true; return 0; }
    const p = this.pendientes(s);
    if (p) return p;
    const w = 448, h = 252, H = this.gl.canvas.height;
    const vp = this.pintar(s, key, w, h, fr, false, 1.16);
    const cv = el("canvas", { width: w, height: h });
    cv.getContext("2d").drawImage(this.gl.canvas, 0, H - vp[3], vp[2], vp[3], 0, 0, w, h);
    this.raiz.style.setProperty("--cat-sil", `url(${cv.toDataURL("image/png")})`);
    this.silLista = true;
    return 0;
  }
  /** Lienzos que se ven ahora (dentro de la vista y de su zona de desplazamiento). A los que quedan lejos se les quita la imagen. */
  mirar(dpr) {
    const vista = this.raiz.getBoundingClientRect();
    const cajas = new Map();
    this.visibles = [];
    for (const cv of this.raiz.querySelectorAll("canvas[data-cv]")) {
      const r = cv.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      let T = Math.max(r.top, vista.top), B = Math.min(r.bottom, vista.bottom);
      const sc = cv.closest(".cat-scroll");
      if (sc) { const q = cajas.get(sc) || cajas.set(sc, sc.getBoundingClientRect()).get(sc); T = Math.max(T, q.top); B = Math.min(B, q.bottom); }
      if (B - T >= 1) { this.visibles.push({ cv, w: Math.round(r.width * dpr), h: Math.round(r.height * dpr) }); continue; }
      // fuera de la vista: se dibujará al aparecer; si queda a más de una pantalla, suelta su imagen
      if (cv.width > 1 && (r.bottom < vista.top - vista.height || r.top > vista.bottom + vista.height)) { cv.width = cv.height = 1; this.estado.delete(cv); }
    }
  }
  /**
   * Dibuja las criaturas de la página en sus lienzos 2D. Solo van animadas la carta seleccionada, la que tiene el
   * ratón encima y la criatura grande de la ficha; las demás se dibujan una vez, cuando entran en pantalla y ya tienen
   * sus texturas (unas pocas por cuadro), y sueltan su escena. Cada una se pinta en la esquina del lienzo WebGL y se
   * copia en el acto con drawImage a su lienzo: no se lee el lienzo entero cada cuadro.
   * Devuelve las piezas que esperan textura.
   */
  dibujar(fr) {
    const t0 = performance.now();
    const gl = this.gl, g = gl.gl;
    const dpr = gl.resize();
    const H = gl.canvas.height;
    const m = (this.med ||= { n: 0, t: t0, js: 0, animadas: 0, estaticas: 0, guardadas: 0, max: 0, montar: 0, pintar: 0, largos: 0 });
    if (!this.raiz || this.raiz.hidden || !this.listo) return 0;
    this.cuadro++;
    g.enable(g.SCISSOR_TEST);
    let pend = 0, quietas = 0;
    if (!this.silLista) pend += this.prepararSilueta(fr);
    if (this.revisar || this.cuadro % 30 === 0) { this.mirar(dpr); this.revisar = false; }
    for (const v of this.visibles) {
      const { cv, w, h } = v;
      if (!cv.isConnected) { this.revisar = true; continue; }
      const key = cv.dataset.cv;
      const anim = !!cv.closest(ANIMADAS);
      const e = this.estado.get(cv);
      if (!anim && e && e.key === key && e.w === w && e.h === h) continue;      // ya está dibujada
      // las quietas se reparten entre cuadros: al menos una por cuadro y las que quepan en el tiempo previsto
      if (!anim && this.usarMini(key, w, h, cv)) { this.estado.set(cv, { key, w, h }); m.guardadas++; continue; }   // ya se dibujó antes
      if (!anim && quietas && performance.now() - t0 > LIMITE_QUIETAS_MS) { pend++; continue; }
      const nueva = !this.escenas.has(key);
      const tA = performance.now();
      const s = this.escena(key);
      if (nueva) { m.montar += performance.now() - tA; if (!anim) quietas++; }
      if (!s) { this.estado.set(cv, { key, w, h }); continue; }
      const p = this.pendientes(s);
      if (p) { pend += p; continue; }                                          // sin texturas aún: se dibuja cuando lleguen
      const tB = performance.now();
      const vp = this.pintar(s, key, w, h, fr, anim, +(cv.dataset.m || 1.16));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      cv.getContext("2d").drawImage(gl.canvas, 0, H - vp[3], vp[2], vp[3], 0, 0, w, h);
      m.pintar += performance.now() - tB;
      this.estado.set(cv, { key, w, h });
      if (anim) m.animadas++; else { m.estaticas++; if (!nueva) quietas++; this.guardarMini(key, w, h, cv); }
    }
    this.podar();
    if (this.cuadro % 45 === 0) this.recortar();
    const dt = performance.now() - t0;
    m.n++; m.js += dt; if (dt > m.max) m.max = dt; if (dt > 16.7) m.largos++;
    return pend;
  }
  /** Cuadros por segundo del Catálogo desde la última llamada, ms de JS por cuadro (medio y peor) y lienzos dibujados por cuadro. */
  fps() {
    const m = this.med, ahora = performance.now();
    this.med = null;
    if (!m || !m.n) return null;
    return { fps: +(m.n * 1000 / (ahora - m.t)).toFixed(1), jsMs: +(m.js / m.n).toFixed(2), jsMaxMs: +m.max.toFixed(1),
      // reparto del tiempo: montar escenas (JS), pintar y copiar (WebGL; sin GPU lo hace el procesador) y el resto del bucle
      montarMs: +(m.montar / m.n).toFixed(2), pintarMs: +(m.pintar / m.n).toFixed(2), restoMs: +((m.js - m.montar - m.pintar) / m.n).toFixed(2),
      cuadrosLargos: m.largos, animadasPorCuadro: +(m.animadas / m.n).toFixed(2), estaticasPorCuadro: +(m.estaticas / m.n).toFixed(2), miniaturasNuevas: m.estaticas,
      miniaturasGuardadas: m.guardadas, cuadros: m.n, lienzos: this.raiz?.querySelectorAll("canvas[data-cv]").length, visibles: this.visibles.length };
  }
}

/** Nombre corto de una variante dentro de la ficha de su madre: «Tetra velo dorado albino» → «Albino». */
function corto(x, madre, C) {
  const n = C.nombre(x), m = C.nombre(madre);
  if (x.madre !== madre.id || !n.startsWith(m)) return n;
  const r = n.slice(m.length).trim();
  return r ? r[0].toUpperCase() + r.slice(1) : n;
}

const ANIMADAS = ".cat-carta.sel, .cat-carta:hover, .cat-grande, .cat-nodo:hover, .cat-var:hover, .cat-mini-nodo:hover, .cat-mini canvas:hover, .cat-llegada:hover, .cat-sexo:hover";
/** Número estable en [0, 1) para cada clave (pose y fondo de las miniaturas quietas). */
function semilla(t) { let h = 2166136261; for (const ch of t) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000; }

function fuenteTxt(f) {
  return { ficha: "de la ficha", defecto: "valor por defecto (la ficha no lo fija)", variante: "de la variante (gen aplicado a la ficha madre)", latente: "", "sin dato": "la ficha aún no define este gen" }[f] ?? f;
}

/** La misma criatura con un color plano: siluetas de las cartas sin descubrir. */
function silueta(s) {
  for (const it of s.items) {
    it.mat = { ...it.mat, base: SIL, second: SIL, second2: SIL, iris: SIL, accent: SIL, accCol: null, bellyCol: SIL, zoneCol: null, pat: null,
      belly: 0, spec: 0.03, gloss: 8, rim: 0, emis: 0, glow: [0, 0, 0], irid: 0, finPat: 0, tipW: 0, ribete: 0, trans: 0, finDark: false,
      ocelo: null, specCol: [1, 1, 1], alphaMul: 1, zonaD: 0 };
    it.detail = null;
  }
}
