// Vista Tanque: las especies de un tanque del juego nadando juntas, a escala relativa por su tamaño adulto (cm).
// Simulación sencilla por individuo (ir y venir a lo ancho, girar en el borde, cabeceo, cambios de profundidad)
// y dibujo ordenado por profundidad (z) con el agua de delante tiñendo a las lejanas.
// Las especies con varias poses (ficha `poses`, kit/POSES.md) cambian de pose según la zona del tanque
// (kit/TANQUES.md, «Poses en el tanque»): nadan, salen por una abertura y se posan, flotan en la lámina y se
// zambullen, reposan en el fondo o agarradas a un refugio; siempre desde donde están (sin teletransportes).
//
// INTERFAZ PARA OTRAS PÁGINAS (la app del juego, app/juego). Todo lo de esta lista es añadido: la vista Tanque del
// Laboratorio no la usa y funciona igual. Quien la use crea el tanque con `new Tanque({ gl, cat, aviso, embebido: true })`.
//   ctx.embebido            no se apunta en `window.labTanque`, y la rueda y las flechas solo mueven la cámara
//                           mientras `tanque.entrada` sea true (en el Laboratorio manda la clase `.vista-tanque`)
//   cargar(id, { vacio })   abre la escena del tanque sin las especies del catálogo
//   referencia(cms | null)  zoom fijo: `longitud(cm)` se calcula con esa lista de tamaños adultos (cm) y no con quién
//                           viva hoy en el tanque (null vuelve a lo de siempre)
//   anadir(o) → d           mete un individuo suelto, con su propia malla (ver el método); d es su estado en el tanque
//   retirar(id)             lo quita y libera su malla · vaciar() quita todos los sueltos
//   individuo(id) → d       el individuo suelto con ese id (o null)
//   ponTalla(d, talla)      talla en pantalla, de 0 a 1 respecto a su tamaño adulto (crecer no rehace la malla)
//   recolocar(d)            recalcula la caja y los límites de un solo individuo (tras cambiarle talla, pose o z)
//   d.alfa                  opacidad del individuo, de 0 a 1 (sin definir = 1): para aparecer y desvanecerse
//   aNadar(d)               deja lo que esté haciendo (posado, en reposo…) y vuelve a nadar desde donde está
//   llevar(d, {fy, z})      lo manda nadando a otra altura de su zona y a otra profundidad
//   De `d` se pueden leer x, y, z (mundo), hw, hh (medias medidas), L (largo), est, pose e id; lo demás es interno.
//   entreCapas              función `(vista, orden) => halos | void` que se llama en cada cuadro después de las
//                           criaturas y antes de los halos y del primer plano de la escena: ahí se dibuja lo que va
//                           «dentro del agua» (huevos, marcas). Si devuelve una lista [{x, y, r, f, col}], se pinta
//                           como halos junto a los de bioluminiscencia. `vista` = {W, H, aspect, camX, t, vp}
//   zonasOcupadas()         perfil de decorado de la escena en unidades de mundo ({paso, ocupado[]}) o null
//   export encuadre()       cámara para una criatura suelta (el `fit()` de main.js, para retratos y miniaturas)
import { buildFish, buildMontaje } from "./montaje.js";
import * as GN from "./genes.js";
import { escenaDe, hex } from "./escena.js";

const TAU = Math.PI * 2;
const FREQ = 1.1;

// ------------------------------------------------------------------ comportamiento por plano corporal
// Tabla editable. Se compara con «plano de la ficha · plano del montaje · id del montaje · ids de sus piezas
// de cuerpo» en minúsculas (las piezas dicen la pose: «buceando», «erguido»…) y
// gana la PRIMERA fila que encaje (el orden importa: lo específico arriba). Copia en kit/montar_tanque.py.
//   zona:    superficie (flota en la línea de agua) · alto · agua · bajo (cerca del fondo) · fondo (sobre la arena)
//            · deriva (a la deriva por toda la columna, sin prisa)
//   vel:     velocidad de crucero en anchos de tanque por segundo (0 = no se desplaza)
//   ondula:  amplitud de la onda de nado (1 = la del editor)
//   fijo:    sésil: no se mueve ni gira; solo ondula un poco
export const COMPORTAMIENTO = [
  // aves con el cuerpo en pose de buceo: nadan bajo la superficie; el resto de aves flota arriba
  [/buceando|zambullid|mirlo acu[aá]tico/, { zona: "alto", vel: 0.05, ondula: 0.5 }],
  [/caracol sin concha|[aá]ngel de mar|mariposa de mar/, { zona: "deriva", vel: 0.01, ondula: 0.8 }],
  [/\bave\b|pato|gaviota|cormor[aá]n|ping[uü]ino|zambullidor|ostrero|cig[uü]e[nñ]uela|garceta|esp[aá]tula|mart[ií]n pescador|\bnido\b/,
    { zona: "superficie", vel: 0.02, ondula: 0.15 }],
  [/coral|gorgonia|esponja|an[eé]mona|bivalvo|almeja|mejill[oó]n|ostra|navaja|berberecho|nacra|tridacna|crinoideo|lirio de mar|tub[ií]cola|gusano en tubo|ascidia|cirr[ií]pedo|bellota|p[oó]lipo|hidra|zo[aá]ntido|briozoo|braqui[oó]podo/,
    { zona: "fondo", vel: 0, ondula: 0.35, fijo: true }],
  [/tortuga marina|tortuga_marina|tortuga_laud/, { zona: "agua", vel: 0.035, ondula: 0.6 }],
  [/caracol|estrella|erizo|ofiura|cangrejo|ermita[nñ]o|galatea|langosta|bogavante|cigala|is[oó]podo|pepino|quit[oó]n|poliplac|lapa|abul[oó]n|nudibranquio|babosa|liebre de mar|xifosuro|herradura|ara[nñ]a de mar|acocil|triops|notostr|sanguijuela|gusano|nemertino|larva|ninfa|tortuga|gal[aá]pago|cocodrilo|caim[aá]n|salamandra|trit[oó]n|proteo|axolote|ajolote|achoque|urodelo|\brana\b|sapo|anuro|anfibio|estomat[oó]podo|tard[ií]grado/,
    { zona: "fondo", vel: 0.01, ondula: 0.25 }],
  [/medusa|ct[eé]n[oó]foro|salpa|sif[oó]n[oó]foro|colonia|carabela|pirosoma|tunicado|velero|hidrozoo|larv[aá]ceo|heter[oó]podo|microorganismo|procariota|diatomea|flagelado|dinoflagelado|ciliado|amebozoo|foramin|alga colonial|placozoo|rot[ií]fero|cop[eé]podo|ostr[aá]codo|ostr[aá]codo|anostr|concostr/,
    { zona: "deriva", vel: 0.006, ondula: 0.8 }],
  [/manta|con alas/, { zona: "agua", vel: 0.035, ondula: 0.7 }],
  [/raya|pez plano|lenguado|platija|lofiforme|quimera|tibur[oó]n de fondo|aplanado|bichir/, { zona: "bajo", vel: 0.025, ondula: 0.7 }],
  [/gamba|camar[oó]n|quisquilla|anf[ií]podo|krill|insecto|chinche|escarabajo|notonecta|escorpi[oó]n de agua|rem[ií]pedo/,
    { zona: "bajo", vel: 0.025, ondula: 0.4 }],
  [/tibur[oó]n|pez sierra|pez luna|truncado/, { zona: "agua", vel: 0.04, ondula: 1 }],
  [/pinn[ií]pedo|foca|le[oó]n marino|lobo marino|lobo fino|morsa|nutria|cet[aá]ceo|delf[ií]n|orca|ballena|beluga|narval|sirenio|manat[ií]|mam[ií]fero|desm[aá]n/,
    { zona: "alto", vel: 0.055, ondula: 0.8 }],
  [/serpiente|culebra|anguila|iguana|lagarto/, { zona: "agua", vel: 0.03, ondula: 1 }],
];
const PEZ = { zona: "agua", vel: 0.04, ondula: 1 };
const PEZ_FONDO = { zona: "bajo", vel: 0.03, ondula: 0.9 };
// peces de fondo: por el cuerpo de la ficha o por el nombre común
const CUERPOS_FONDO = /siluro|deprimido|coridora|banjo/;
const NOMBRES_FONDO = /coridora|ancistrus|otocinclus|kuhli|locha|pez gato|bagre|gobio|blenio|rascacio|pez sapo|tr[ií]pode|granadero|saltar[ií]n|ventosa|pez ara[nñ]a|lenguado|platija/;
// aves que vadean (de pie en el fondo con el cuerpo fuera del agua)
const ZANCUDA = /zancud|lim[ií]col|garza|garceta|cig[uü]e[nñ]uela|esp[aá]tula|ostrero|flamenco/;

export const ZONA_TXT = { superficie: "superficie", alto: "aguas altas", agua: "media agua", bajo: "cerca del fondo", fondo: "fondo", deriva: "a la deriva" };
export const POSE_TXT = { nado: "nadando", posado: "posada", superficie: "flotando", reposo: "en reposo", planta: "posada en el fondo", frente: "de frente" };

// geometría del tanque (mundo: alto = 1, ancho = aspecto)
const ARENA = 0.165;             // borde trasero de la arena
const SUP = 0.83;                // línea de superficie
const sueloY = (z) => 0.03 + (ARENA - 0.045) * z;   // la arena «sube» hacia el fondo (falsa perspectiva)
const FOG = [0.035, 0.115, 0.155];
const PEQUENA_CM = 25;           // las especies por debajo de esto admiten varios individuos

// ------------------------------------------------------------------ azar con semilla (posiciones reproducibles)
function hashStr(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
// saturación suave: igual a x hasta la mitad de cap y tiende a cap sin pasarlo
const tope = (x, cap) => { const k = 0.5 * cap; return x <= k ? x : k + (cap - k) * (1 - Math.exp(-(x - k) / (cap - k))); };
const elige = (r, lista) => lista[Math.min(lista.length - 1, Math.floor(r() * lista.length))];

/**
 * Cámara que encuadra una caja `bounds` = [x0, y0, x1, y1] en un lienzo de w × h píxeles: {cx, cz, scale} para
 * `gl.drawScene`. `margin` > 1 deja aire; `ampPad` añade alto para la onda de nado. Es el `fit()` de main.js.
 */
export function encuadre(bounds, w, h, margin = 1.2, zoom = 1, ampPad = 0) {
  const bw = Math.max(0.05, bounds[2] - bounds[0]), bh = Math.max(0.05, bounds[3] - bounds[1] + ampPad);
  const scale = Math.min(w / (bw * margin), h / (bh * margin)) * zoom;
  return { cx: (bounds[0] + bounds[2]) / 2, cz: (bounds[1] + bounds[3]) / 2, scale };
}

export function nombreTanque(t) { return String(t) === "OC" ? "Océano" : String(t).startsWith("F") ? "Fantasía " + String(t).slice(1) : "Tanque " + t; }

export class Tanque {
  /**
   * ctx: {gl, cat, aviso, editados: Map(id -> colores editados), editor: () => {G, cm} }
   */
  constructor(ctx) {
    this.ctx = ctx;
    this.id = null;
    this.especies = [];            // [{key, e, kind, comp, visible, scene, scenes, poses, principal, cm}]
    this.inds = [];
    this.escala = 0.7;             // 0 real … 1 comprimida
    this.n = 1;                    // individuos por especie pequeña
    this.sel = null;               // individuo seleccionado
    this.semilla = 1;
    this.aspect = 1.6;
    // escena real del tanque (kit/tanques/tanque_<id>.json, vía catálogo) o null = fondo provisional
    this.esc = null;
    this.varEsc = null;            // variante de la escena (campo `variantes`), null = la base
    this.luzBlanca = false;        // fase 4 del color: true = sin pérdida de color ni luz actínica (colores reales)
    this.camX = 0.8;               // centro de la cámara en x (mundo); se desplaza en tanques de varias pantallas
    this.camObj = null;            // destino de la cámara (rueda, flechas o arrastre de la barra)
    this.t = 0;
    this._geoVer = 0;
    // interfaz para otras páginas (ver la cabecera)
    this.entrada = true;           // embebido: la rueda y las flechas mueven la cámara
    this.entreCapas = null;        // (vista, orden) => halos | void
    this._refCm = null;            // zoom fijo: tamaños adultos de referencia
    this._eventos();
    if (!ctx.embebido) window.labTanque = this;   // para pruebas: labTanque.irA(x), labTanque.esc, labTanque.camX, labTanque.poses()
  }

  /** Ancho del mundo: el del tanque si tiene escena y es más ancho que la pantalla. */
  get ancho() { return this.esc ? Math.max(this.aspect, this.esc.ancho) : this.aspect; }
  get arena() { return this.esc ? Math.max(0.05, this.esc.fondoY + 0.02) : ARENA; }
  get sup() { return this.esc ? (this.esc.supY > 0 ? this.esc.supY : 0.97) : SUP; }
  get hayLamina() { return !!this.esc && this.esc.supY > 0; }
  sueloY(z) { return this.esc ? 0.02 + (this.esc.fondoY - 0.01) * z : sueloY(z); }

  /** Rueda (o trackpad) y flechas desplazan la cámara por un tanque de varias pantallas. */
  _eventos() {
    const cv = this.ctx.gl.canvas;
    const activo = () => this.esc && (this.ctx.embebido ? !!this.entrada : !!cv.closest?.(".vista-tanque"));
    cv.addEventListener("wheel", (e) => {
      if (!activo()) return;
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      this.desplazar(d / Math.max(cv.clientHeight, 1));
      e.preventDefault();
    }, { passive: false });
    window.addEventListener("keydown", (e) => {
      if (!activo() || e.target.closest?.("input, select, textarea")) return;
      if (e.key === "ArrowRight") this.desplazar(0.25);
      else if (e.key === "ArrowLeft") this.desplazar(-0.25);
    });
  }

  desplazar(d) { this.camObj = (this.camObj ?? this.camX) + d; this.irA(this.camObj); }
  /** Lleva la cámara a x (mundo), dentro de los límites del tanque. */
  irA(x, ya = false) {
    const a = this.aspect, W = this.ancho;
    this.camObj = clamp(x, a / 2, Math.max(a / 2, W - a / 2));
    if (ya) this.camX = this.camObj;
  }

  get cat() { return this.ctx.cat; }

  /** Todos los tanques: los que tienen escena en el catálogo (F3 y el Océano incluidos) y los que tienen fichas. */
  tanques() {
    const ids = [...new Set([...Object.keys(this.cat.tanques || {}), ...this.cat.especies.map((e) => e.tanque).filter(Boolean).map(String)])];
    const g = (t) => (t === "OC" ? 2 : t[0] === "F" ? 1 : 0);
    return ids.sort((a, b) => g(a) - g(b) || String(a).localeCompare(String(b), "es", { numeric: true }));
  }

  /** Fichas que pueblan un tanque: las suyas (campo `tanque`) o, si no tiene (F3, Océano), la `muestra` de su
   *  escena: {"<tanque>": ["id o patrón con *", ...]}, igual que montar_tanque.py --con-especies. */
  especiesDe(id) {
    id = String(id);
    const propias = this.cat.especies.filter((e) => String(e.tanque) === id);
    const m = this.cat.tanques?.[id]?.muestra;
    if (propias.length || !m) return propias;
    const out = [];
    for (const [t, pats] of Object.entries(m)) {
      const res = (Array.isArray(pats) ? pats : [pats]).map((p) => new RegExp("^" + String(p).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$"));
      for (const e of this.cat.especies) if (String(e.tanque) === String(t) && res.some((r) => r.test(e.id)) && !out.includes(e)) out.push(e);
    }
    return out;
  }

  comportamiento(e, kind) {
    if (kind !== "montaje") return CUERPOS_FONDO.test(e.cuerpo || e._cuerpo || "") || NOMBRES_FONDO.test((e.nombre || "").toLowerCase()) ? PEZ_FONDO : PEZ;
    const mon = this.cat.montajes[e.montaje];
    const cuerpos = (mon?.piezas || []).filter((p) => (p.rol || "cuerpo") === "cuerpo").map((p) => p.id).join(" ");
    const txt = `${e.plano || ""} · ${mon?.plano || ""} · ${e.montaje || ""} · ${cuerpos}`.toLowerCase();
    for (const [re, c] of COMPORTAMIENTO) if (re.test(txt)) return c;
    return PEZ;
  }

  /** {pose: id de montaje} de una ficha (campo `poses`; si no, la pose del montaje principal). */
  posesDe(e, kind) {
    if (kind !== "montaje") return { nado: null };
    const M = this.cat.montajes, out = {};
    if (e.poses) for (const [p, mid] of Object.entries(e.poses)) if (mid && M[mid]) out[p] = mid;
    if (!Object.keys(out).length && e.montaje && M[e.montaje]) out[M[e.montaje].pose || "nado"] = e.montaje;
    return Object.keys(out).length ? out : { nado: e.montaje || null };
  }

  _especie(e, kind, ok) {
    const poses = this.posesDe(e, kind);
    let principal = Object.keys(poses).find((p) => poses[p] === e.montaje) || Object.keys(poses)[0];
    const mon = this.cat.montajes[e.montaje];
    const txt = `${e.plano || ""} ${mon?.plano || ""} ${e.nombre || ""} ${e.id || ""}`.toLowerCase();
    const zancuda = kind === "montaje" && ZANCUDA.test(txt);
    // librea por sexo (gen 93): si la ficha trae `librea_macho` / `librea_hembra`, sus individuos salen repartidos en machos y hembras
    const sexos = kind !== "editor" && GN.tieneSexos(e);
    return { key: e.id, e, kind, ok, visible: ok, scene: null, scenes: {}, poses, principal, zancuda, cm: +e.cm || 10, comp: this.comportamiento(e, kind),
      sexos, sexoBase: sexos ? GN.sexoBase(e) : null };
  }
  /** Sexo del individuo i de una especie con dos libreas: alternan, empezando por el de la librea base (null si no las tiene). */
  sexoDe(sp, i) { return sp.sexos ? (i % 2 === 0 ? sp.sexoBase : GN.SEXOS.find((s) => s !== sp.sexoBase)) : null; }
  /** Ficha de un sexo (GN.fichaSexo: la librea de ese sexo fundida sobre la base); sin sexo, la ficha tal cual. */
  fichaDe(sp, sexo = null) { return sp.sexos && sexo ? GN.fichaSexo(sp.e, sexo) : sp.e; }
  /** Tamaño adulto de un sexo en cm (`escala` de su bloque es el factor sobre el `cm` de la ficha). */
  cmDe(sp, sexo = null) { return sp.cm * (sp.sexos && sexo ? +(sp.e["librea_" + sexo]?.escala ?? 1) || 1 : 1); }

  /** `op.vacio`: solo la escena, sin las especies del catálogo (las pone quien llama, con `anadir`). */
  cargar(id, op = {}) {
    // las criaturas añadidas desde el editor se quedan al cambiar de tanque
    const delEditor = this.especies.filter((s) => s.kind === "editor");
    for (const sp of this.especies) if (sp.kind !== "editor") this._soltar(sp);
    this.inds = [];
    this.id = String(id);
    this.esc?.dispose?.();
    this.esc = escenaDe(this.ctx.gl, this.cat, this.id, this.ctx.aviso, { variante: null });
    if (this.esc) this.esc.luzBlanca = this.luzBlanca;
    this.varEsc = null;
    this._zonasMundo();
    this.camObj = null;
    this.camX = this.aspect / 2;
    const lista = op.vacio ? [] : this.especiesDe(this.id);
    this.especies = [];
    for (const e of lista) {
      const pez = !!e.cuerpo && !e.montaje;
      const ok = pez || !!(e.montaje && this.cat.montajes[e.montaje]);
      this.especies.push(this._especie(e, pez ? "pez" : "montaje", ok));
    }
    this.especies.push(...delEditor);
    this.sel = null;
    this.repoblar();
  }

  /** Cambia la variante de la escena (p. ej. «invierno»; null = la base) sin tocar las criaturas. */
  variante(nombre = null) {
    if (!this.id) return;
    this.esc?.dispose?.();
    this.esc = escenaDe(this.ctx.gl, this.cat, this.id, this.ctx.aviso, { variante: nombre || null });
    if (this.esc) this.esc.luzBlanca = this.luzBlanca;
    this.varEsc = this.esc?.variante || null;
    this._zonasMundo();
    this.inds = this.inds.filter((d) => d.suelto);   // los individuos sueltos (otra página) se quedan donde están
    this.repoblar();
  }
  /** Fase fija de la marea (-1 baja … 1 alta) o null para que suba y baje con el tiempo. */
  set marea(f) { if (this.esc) this.esc.mareaFase = f == null ? null : clamp(+f, -1, 1); }
  get marea() { return this.esc?.mareaFase ?? null; }

  /** Controles de la escena para el panel (variantes y marea), con los ayudantes de main.js. */
  controlesEscena(campo, rango, el) {
    const out = [];
    const vs = Object.keys(this.esc?.def0?.variantes || {});
    if (vs.length) {
      const sel = el("select", { "aria-label": "Variante" }, el("option", { value: "" }, "base"), ...vs.map((v) => el("option", { value: v }, v)));
      sel.value = this.varEsc || "";
      sel.addEventListener("change", () => this.variante(sel.value || null));
      out.push(campo("Variante", "escena", sel));
    }
    if (this.esc?.marea) {
      out.push(campo("Marea", "baja ↔ alta", rango(this.marea ?? 1.01, -1, 1.01, 0.01, (v) => { this.marea = v > 1 ? null : v; },
        (v) => (v > 1 ? "con el tiempo" : v.toFixed(2)))));
    }
    if (this.esc?.luzE) {   // fase 4 del color: la escena atenúa o tiñe la luz; la casilla enseña los colores reales
      const cb = el("input", { type: "checkbox", "aria-label": "Luz blanca" });
      cb.checked = this.luzBlanca;
      cb.addEventListener("change", () => this.ponLuzBlanca(cb.checked));
      const L = this.esc.def.luz;
      out.push(campo("Luz blanca", "color real", cb));
      out.push(el("p", { class: "nota" }, `Luz de la escena: ${L.profundidad_m} m, agua ${L.tinte || "—"}, intensidad ${L.intensidad || "plena"}` +
        (this.esc.luzE.act > 0 ? `, actínica ${this.esc.luzE.act}` : "") + (this.esc.luzE.perdida > 0 ? "" : ", sin pérdida de color") + "."));
    }
    return out;
  }

  /** Luz blanca (colores reales): apaga la pérdida de color, la intensidad y la luz actínica de la escena. */
  ponLuzBlanca(v) { this.luzBlanca = !!v; if (this.esc) this.esc.luzBlanca = this.luzBlanca; }

  /** Zonas de la escena en unidades de mundo (alto = 1). */
  _zonasMundo() {
    const E = this.esc;
    if (!E) { this.Zw = null; return; }
    const A = E.altoM, Z = E.Z;
    const r = (l) => (l || []).map((q) => ({ ...q, x0: q.x0 / A, x1: q.x1 / A, y: q.y != null ? q.y / A : null, perfil: q.perfil ? q.perfil.map((v) => v / A) : null }));
    this.Zw = {
      posaderos: r(Z.posaderos), libre: r(Z.superficie_libre), aberturas: r(Z.aberturas), vadeo: r(Z.vadeo),
      refugios: (Z.refugios || []).map((q) => ({ x: q.x / A, y: q.y / A, r: q.r / A })),
      ocupado: Z.perfil?.ocupado || null, paso: Z.perfil ? Z.perfil.paso_m / A : null, sinFondo: !!Z.sin_fondo,
    };
  }

  liberar() {
    for (const sp of this.especies) this._soltar(sp);
    this.especies = [];
    this.inds = [];
  }

  _soltar(sp) {
    for (const s of Object.values(sp.scenes || {})) s?.dispose();
    if (sp.scene && !Object.values(sp.scenes || {}).includes(sp.scene)) sp.scene.dispose();
    sp.scenes = {};
    sp.scene = null;
  }

  /** Añade la criatura abierta en el editor (una copia de sus genes en este momento). */
  anadirEditor(G, cm) {
    const n = this.especies.filter((s) => s.kind === "editor").length;
    const key = "editor:" + (G.id || "criatura") + ":" + n;
    const e = { id: key, nombre: G.nombre || "Criatura del editor", cientifico: "", cm, plano: "pez", nota: "Añadida desde la vista Criatura.", _G: JSON.parse(JSON.stringify(G)) };
    e._cuerpo = GN.bodyId(this.cat, G) || "";
    const sp = this._especie(e, "editor", true);
    sp.key = key;
    this.especies.push(sp);
    this.repoblar();
    return sp;
  }

  quitar(key) {
    const i = this.especies.findIndex((s) => s.key === key);
    if (i < 0) return;
    this._soltar(this.especies[i]);
    this.especies.splice(i, 1);
    this.repoblar();
  }

  /** Invalida la escena de una especie (p. ej. tras editar sus colores en la Galería). */
  invalidar(id) {
    id = String(id).split("@")[0];   // «id@sexo»: lo editado en la librea de un sexo
    for (const sp of this.especies) if (sp.e.id === id) { this._soltar(sp); this._geoVer++; }
  }

  /**
   * Escena (malla) de una especie en una pose (por defecto la principal) y, si tiene dos libreas, de un sexo. Los
   * individuos del mismo sexo comparten escena; el sexo que no tiene bloque propio usa la de la ficha tal cual.
   */
  escena(sp, pose = null, sexo = null) {
    pose = pose && sp.poses?.[pose] !== undefined ? pose : sp.principal || "nado";
    if (!sp.scenes) sp.scenes = {};
    const e = this.fichaDe(sp, sexo);
    const k = e === sp.e ? pose : pose + "@" + sexo;
    if (sp.scenes[k]) return sp.scenes[k];
    const { gl, cat, aviso } = this.ctx;
    let s;
    if (sp.kind === "montaje") {
      // un sexo puede traer otro montaje u otras poses; si esa pose no la tiene, la de la especie
      const propias = e === sp.e ? sp.poses : this.posesDe(e, sp.kind);
      let mid = propias?.[pose] || sp.poses?.[pose] || e.montaje;
      if (!cat.montajes[mid]) mid = sp.poses?.[pose] || sp.e.montaje;
      // colores de la ficha (y los editados en la Galería) y cambios de pieza de la ficha (`piezas`), como en la Galería
      // (lo editado en el sexo que tiene bloque propio se guarda aparte, con la clave «id@sexo», como en main.js)
      s = buildMontaje(gl, cat, GN.montajeDeFicha(cat.montajes[mid], e, this.ctx.editados.get(e === sp.e ? sp.e.id : sp.e.id + "@" + sexo) || null));
      s._mid = mid;
    } else {
      const G = sp.kind === "editor" ? sp.e._G : GN.fromFicha(cat, e, null);
      s = buildFish(gl, cat, GN.toSpec(cat, G), GN.resolveLook(G, cat));
    }
    s.warnings.forEach((w) => aviso(w));
    sp.scenes[k] = s;
    if (k === sp.principal) sp.scene = s;
    return s;
  }

  /** Longitud en pantalla (unidades de mundo, alto del tanque = 1) para un tamaño adulto en cm. */
  longitud(cm) {
    const vis = this._refCm ? this._refCm : this.especies.filter((s) => s.visible);
    const cmMax = Math.max(1e-4, ...vis.map((s) => s.cm));
    const p = 1 - 0.78 * this.escala;                         // 1 = proporción real; 0.22 = muy comprimida
    const rel = (c) => Math.pow(Math.max(c, 1e-4) / cmMax, p);
    // la mayor mide Lmax, elegido para que la especie mediana mida ~0.21 del alto (~12 % del ancho 16:9: ni un
    // tanque de neones gigantes ni uno de tiburones diminutos). Regla de la ventana (kit/TANQUES.md): ninguna
    // por debajo del 3 % del ancho ni por encima del 55 % (las gigantes se saturan con suavidad).
    // Misma fórmula que longitud_fn() en kit/montar_tanque.py.
    const rs = vis.map((s) => rel(s.cm)).sort((a, b) => a - b);
    const med = rs.length ? rs[rs.length >> 1] : 1;
    const Lmax = Math.max(0.26, 0.21 / Math.max(med, 0.05));
    return Math.max(0.03 * this.aspect, tope(Lmax * rel(cm), 0.55 * this.aspect));
  }

  // ------------------------------------------------------------------ poses
  /** Estados posibles de una especie en este tanque (el mismo criterio que estados() en montar_tanque.py). */
  estados(sp) {
    const P = sp.poses || {}, Z = this.Zw, est = [];
    const lam = this.hayLamina, sinF = !!Z?.sinFondo;
    if (Z) {
      if ("posado" in P && ((sp.zancuda && (Z.vadeo.length || !sinF)) || Z.posaderos.length)) est.push("posado");
      if ("superficie" in P && lam) est.push("superficie");
      if ("reposo" in P && (!sinF || Z.refugios.length)) est.push("reposo");
      if ("planta" in P && !sinF) est.push("planta");
    }
    if ("nado" in P) est.push("nado");
    if (!est.length) est.push(sp.principal || "nado");
    return est;
  }
  /** Pose con la que nada (la de `nado` o, si no la tiene, la principal). */
  poseNado(sp) { return sp.poses && "nado" in sp.poses ? "nado" : sp.principal || "nado"; }
  /** Zona de nado: las especies de superficie que también nadan, bajo la lámina (aguas altas). */
  zonaNado(sp) { return sp.comp.zona === "superficie" && "nado" in (sp.poses || {}) && Object.keys(sp.poses).length > 1 ? "alto" : sp.comp.zona; }

  /** Geometría de un individuo en una pose: escala, centro de la caja, medias medidas, línea de agua y apoyo. */
  geo(d, pose) {
    const k = pose + "|" + this._geoVer;
    d._geo = d._geo || {};
    if (d._geo[k]) return d._geo[k];
    const sp = d.sp;
    const s = this.escena(sp, pose, d.sexo);
    const b = s.bounds;
    const bw = Math.max(0.02, b[2] - b[0]), bh = Math.max(0.02, b[3] - b[1]);
    const major = sp.kind === "montaje" ? Math.max(bw, bh) : bw;
    let L = this.longitud(this.cmDe(sp, d.sexo)) * d.smul * (1 - 0.18 * d.z);
    const flota = pose === "superficie" || (sp.comp.zona === "superficie" && pose === sp.principal && pose !== "posado");
    const altoMax = flota ? 0.26 : 0.6;
    if ((L * bh) / major > altoMax) L = (altoMax * major) / bh;
    let sc = L / major;
    // zancudas vadeando: patas en el agua y cuerpo fuera (si hace falta, más alta que su escala)
    if (pose === "posado" && sp.zancuda && d.pieY != null && this.hayLamina && d.pieY < this.esc.supY0) {
      const hondo = this.esc.supY0 - d.pieY;
      if (bh * sc < 1.6 * hondo) sc = Math.min(1.6 * hondo, 0.95) / bh;
    }
    const mo = sp.kind === "montaje" ? this.cat.montajes[s._mid || sp.poses?.[pose] || sp.e.montaje] : null;
    const g = {
      s: sc, b, cx: (b[0] + b[2]) / 2, cy: (b[1] + b[3]) / 2, hw: (bw * sc) / 2, hh: (bh * sc) / 2, L: sc * major,
      linea: mo?.linea_agua ?? b[1] + 0.38 * bh, suelo: mo?.suelo ?? b[1],
    };
    d._geo[k] = g;
    return g;
  }

  /** Altura del suelo (mundo) bajo x para la profundidad z del individuo. */
  _pieSuelo(d) { return this.sueloY(d.z); }

  /** Altura del posadero en x (mundo): constante o interpolada en su perfil. */
  _yPosadero(P, x) {
    if (!P.perfil || P.perfil.length < 2) return P.y;
    const t = clamp((x - P.x0) / Math.max(P.x1 - P.x0, 1e-6), 0, 1) * (P.perfil.length - 1);
    const i = Math.floor(t), f = t - i;
    return lerp(P.perfil[i], P.perfil[Math.min(i + 1, P.perfil.length - 1)], f);
  }

  /** Pone al individuo en un estado ya colocado (al repoblar). */
  _colocarEn(d, est) {
    const Z = this.Zw, sp = d.sp, r = d.r, W = this.ancho;
    d.est = est; d.tEst = 6 + 14 * r();
    d.pose = est === "nado" ? this.poseNado(sp) : est;
    const g = this.geo(d, d.pose);
    if (est === "posado") {
      if (sp.zancuda && Z.vadeo.length) { const V = elige(r, Z.vadeo); d.tramo = V; d.pieY = V.y; d.x = lerp(V.x0, V.x1, 0.15 + 0.7 * r()); }
      else if (Z.posaderos.length && !(sp.zancuda && !Z.sinFondo)) {
        // no dos animales en el mismo sitio: hasta 6 intentos lejos de los ya posados
        let P, x;
        for (let k = 0; k < 6; k++) {
          P = elige(r, Z.posaderos); x = lerp(P.x0, P.x1, 0.2 + 0.6 * r());
          if (!(this._posados || []).some((u) => Math.abs(u - x) < 0.25)) break;
        }
        (this._posados = this._posados || []).push(x);
        d.tramo = P; d.x = x; d.pieY = this._yPosadero(P, d.x); d.z = Math.min(d.z, 0.3);
      }
      else { d.tramo = { x0: 0.03 * W, x1: 0.97 * W, suelo: true }; d.pieY = this._pieSuelo(d); d.x = lerp(0.1, 0.9, r()) * W; }
      d._geo = {};
      d.paseoX = d.x;
    } else if (est === "superficie") {
      const R = Z.libre.length ? elige(r, Z.libre) : { x0: 0.03 * W, x1: 0.97 * W };
      d.tramo = R; d.x = lerp(R.x0, R.x1, 0.15 + 0.7 * r());
    } else if (est === "reposo" || est === "planta") {
      this._sitioReposo(d);
      d.x = d.sitio.x;
    }
    d.x = clamp(d.x, g.hw, Math.max(g.hw, W - g.hw));
  }

  _sitioReposo(d) {
    const Z = this.Zw, r = d.r, W = this.ancho;
    if (Z.sinFondo && Z.refugios.length) { const R = elige(r, Z.refugios); d.sitio = { x: R.x + (r() - 0.5) * 1.2 * R.r, y: R.y + (r() - 0.5) * 0.8 * R.r, agarre: true }; }
    else if (Z.refugios.length && r() < 0.6 && d.est === "reposo") { const R = elige(r, Z.refugios); d.sitio = { x: clamp(R.x + (r() - 0.5) * 2 * R.r, 0.02, W - 0.02) }; }
    else d.sitio = { x: lerp(0.06, 0.94, r()) * W };
  }

  /** Crea los individuos (posiciones con semilla: el mismo tanque sale igual cada vez). */
  repoblar() {
    const viejos = new Map(this.inds.map((d) => [d.sp.key + "#" + d.i, d]));
    this.inds = [];
    const Z = this.Zw;
    const fijosX = [];
    this._posados = [];
    for (const sp of this.especies) {
      if (!sp.visible || !sp.ok) continue;
      // con dos libreas, al menos una pareja (también en las grandes): se ven el macho y la hembra
      const cuantos = sp.suelto ? 1 : Math.max(!sp.comp.fijo && sp.cm < PEQUENA_CM ? this.n : 1, sp.sexos ? 2 : 1);
      const R = rng(hashStr(sp.key) ^ (this.semilla * 7919));
      const grupo = { x: R(), y: R(), z: R(), dir: R() < 0.5 ? -1 : 1 };
      // las de fondo y superficie se reparten a lo ancho en vez de caer donde sea (no se amontonan)
      const quietas = this.especies.filter((x) => x.visible && x.ok && x.comp.zona === sp.comp.zona && (x.comp.zona === "fondo" || x.comp.zona === "superficie"));
      const k = quietas.indexOf(sp);
      if (k >= 0) {
        const orden = quietas.map((x) => x.key).sort((a, b) => hashStr(a + this.semilla) - hashStr(b + this.semilla));
        grupo.x = clamp((orden.indexOf(sp.key) + 0.5 + (R() - 0.5) * 0.3) / quietas.length, 0, 1);
      }
      // sésiles: en el hueco de decorado más libre (no encima de otra pieza ni de otra sésil)
      let xFijo = null;
      if (sp.comp.fijo && Z?.ocupado && !Z.sinFondo) {
        const W = this.ancho, oc = Z.ocupado;
        let best = null;
        for (let i = 0; i < 72; i++) {
          const x = lerp(0.04, 0.96, i / 71) * W;
          const o = oc[clamp(Math.floor(x / Z.paso), 0, oc.length - 1)];
          const pen = o + fijosX.reduce((a, u) => a + 1.5 * Math.exp(-(((x - u) / 0.12) ** 2)), 0) + 0.08 * R();
          if (!best || pen < best.pen) best = { x, pen };
        }
        xFijo = best.x;
        fijosX.push(xFijo);
      }
      const est = this.estados(sp);
      for (let i = 0; i < cuantos; i++) {
        const prev = viejos.get(sp.key + "#" + i);
        if (prev) { this.inds.push(prev); continue; }
        const r = rng(hashStr(sp.key + "#" + i) ^ (this.semilla * 104729));
        const d = {
          sp, i, r, sexo: this.sexoDe(sp, i),
          // los de una misma especie empiezan juntos, como un banco suelto
          fx: i === 0 ? grupo.x : clamp(grupo.x + (r() - 0.5) * (sp.comp.zona === "fondo" ? 0.6 : 0.25), 0, 1),
          fy: i === 0 ? grupo.y : clamp(grupo.y + (r() - 0.5) * 0.2, 0, 1),
          z: sp.comp.fijo ? 0.45 + 0.5 * grupo.z * (i ? r() : 1) : clamp((i === 0 ? grupo.z : grupo.z + (r() - 0.5) * 0.3) * 0.9 + 0.05, 0.02, 0.97),
          dir: grupo.dir,
          th: grupo.dir > 0 ? 0 : Math.PI,
          phase: r() * TAU,
          vmul: 0.8 + 0.4 * r(),
          smul: 0.92 + 0.12 * r(),
          bobA: 0, bobW: 0.25 + 0.35 * r(), bobPh: r() * TAU,
          yT: null, yB: null, tCambio: 2 + 8 * r(),
          pitch: 0, x: null, y: 0, t: 0,
          est: "nado", pose: this.poseNado(sp), tEst: 8 + 12 * r(), xFijo,
        };
        if (Z && est.length > 1 || (Z && est[0] !== "nado")) {
          const e0 = i === 0 ? est[0] : elige(r, est);
          if (e0 !== "nado") this._colocarEn(d, e0);
        }
        this.inds.push(d);
      }
    }
    this.colocar();
  }

  /** Tamaño y límites de cada individuo (dependen de la escala y del aspecto del lienzo). */
  colocar() {
    this._geoVer++;
    for (const d of this.inds) this._colocarUno(d);
  }

  /** Tamaño y límites de un individuo (el cuerpo de `colocar`, sin tocar la versión de la geometría). */
  _colocarUno(d) {
    const Z = this.Zw;
    const sp = d.sp;
    const gN = this.geo(d, this.poseNado(sp));
    d.s = gN.s; d.cx = gN.cx; d.cy = gN.cy; d.hw = gN.hw; d.hh = gN.hh; d.L = gN.L;
    let z = this.zonaNado(sp);
    let lo, hi;
    const ARENA = this.arena, SUP = this.sup;
    // tanques sin fondo: los de fondo se agarran a un refugio (balsa, decorado flotante); sin refugios, a la deriva
    d.agarre = null;
    if (Z?.sinFondo && (z === "fondo" || z === "bajo" || sp.comp.fijo)) {
      if (Z.refugios.length) d.agarre = Z.refugios[(hashStr(sp.key) + d.i) % Z.refugios.length];
      else z = "deriva";
    }
    if (d.agarre) { const R = d.agarre; lo = R.y - 0.4 * R.r; hi = R.y + 0.3 * R.r; }
    else if (z === "fondo") { lo = hi = this.sueloY(d.z) + d.hh; }
    else if (z === "superficie") { lo = hi = SUP + d.hh * 0.05; }
    else if (z === "bajo") { lo = ARENA + 0.015 + d.hh; hi = Math.max(lo, 0.34); }
    else if (z === "alto") { lo = 0.42; hi = SUP - 0.03 - d.hh; }
    else if (z === "deriva") { lo = ARENA + 0.08 + d.hh; hi = SUP - 0.06 - d.hh; }
    else { lo = ARENA + 0.05 + d.hh; hi = SUP - 0.05 - d.hh; }
    if (hi < lo) { const m = (lo + hi) / 2; lo = hi = m; }
    d.lo = lo; d.hi = hi;
    d.bobA = d.agarre ? 0.002 : z === "fondo" ? 0 : z === "superficie" ? 0.004 : z === "deriva" ? 0.035 : 0.012 + 0.012 * d.r();
    if (d.yB == null) d.yB = d.yT = lerp(lo, hi, d.fy);
    d.yB = clamp(d.yB, lo, hi); d.yT = clamp(d.yT, lo, hi);
    const W = this.ancho;
    d.xmin = Math.min(W / 2, d.hw + 0.02);
    d.xmax = Math.max(W / 2, W - d.hw - 0.02);
    if (d.agarre) { d.xmin = Math.max(d.xmin, d.agarre.x - d.agarre.r); d.xmax = Math.min(d.xmax, d.agarre.x + d.agarre.r); if (d.xmax < d.xmin) d.xmin = d.xmax = d.agarre.x; }
    if (d.x == null) d.x = d.xFijo != null ? d.xFijo : lerp(d.xmin, d.xmax, d.fx);
    if (d.est === "nado") { d.x = clamp(d.x, d.xmin - 0.01, d.xmax + 0.01); if (d.y === 0 || d.y == null) d.y = d.yB; }
    this._anclar(d);
  }

  setAspect(a) {
    if (Math.abs(a - this.aspect) < 1e-3) return;
    this.aspect = a;
    this.irA(this.camObj ?? this.camX, true);
    this.colocar();
  }

  /** Altura del centro para las poses ancladas (posado, superficie, reposo, planta) y medidas de la pose actual. */
  _anclar(d) {
    const g = this.geo(d, d.pose);
    d.s = g.s; d.cx = g.cx; d.cy = g.cy; d.hw = g.hw; d.hh = g.hh;
    if (d.est === "posado") d.y = d.pieY - (g.suelo - g.cy) * g.s;
    else if (d.est === "superficie") d.y = this.sup - (g.linea - g.cy) * g.s;
    else if (d.est === "reposo" || d.est === "planta") {
      d.y = d.sitio?.agarre ? d.sitio.y : this._pieSuelo(d) + (g.cy - g.b[1]) * g.s;
    }
  }

  /** Decide el siguiente estado al acabar el actual (desde nado). */
  _siguiente(d) {
    const est = this.estados(d.sp).filter((e) => e !== "nado");
    d.tEst = 8 + 14 * d.r();
    if (!est.length || d.r() < 0.35) return;
    const e = elige(d.r, est), Z = this.Zw, W = this.ancho, gN = this.geo(d, this.poseNado(d.sp));
    if (e === "posado" && Z.posaderos.length) {
      // a la abertura (o al borde del posadero) más cercana, por debajo de la lámina
      let P = Z.posaderos.reduce((a, q) => (Math.abs((q.x0 + q.x1) / 2 - d.x) < Math.abs((a.x0 + a.x1) / 2 - d.x) ? q : a));
      if (d.sp.zancuda) return;
      const bordes = [P.x0 - gN.hw * 0.6, P.x1 + gN.hw * 0.6].filter((x) => x > 0 && x < W);
      let ax = bordes.length ? bordes.reduce((a, x) => (Math.abs(x - d.x) < Math.abs(a - d.x) ? x : a)) : (P.x0 + P.x1) / 2;
      if (Z.aberturas.length) {
        const A = Z.aberturas.reduce((a, q) => (Math.abs((q.x0 + q.x1) / 2 - ax) < Math.abs((a.x0 + a.x1) / 2 - ax) ? q : a));
        if (Math.abs((A.x0 + A.x1) / 2 - ax) < 0.6) ax = clamp(ax, A.x0 + gN.hw * 0.3, A.x1 - gN.hw * 0.3);
        if (A.x1 - A.x0 < gN.hw * 0.6) ax = (A.x0 + A.x1) / 2;
      }
      d.obj = { a: "posado", x: ax, y: this.sup - gN.hh * 0.9, P };
      d.est = "ir";
    } else if (e === "superficie") {
      const R = Z.libre.length ? Z.libre.reduce((a, q) => (Math.abs((q.x0 + q.x1) / 2 - d.x) < Math.abs((a.x0 + a.x1) / 2 - d.x) ? q : a)) : { x0: 0.03 * W, x1: 0.97 * W };
      d.obj = { a: "superficie", x: clamp(d.x, R.x0 + gN.hw, Math.max(R.x0 + gN.hw, R.x1 - gN.hw)), y: this.sup - gN.hh * 0.6, R };
      d.est = "ir";
    } else if (e === "reposo" || e === "planta") {
      this._sitioReposo(d);
      const y = d.sitio.agarre ? d.sitio.y : this._pieSuelo(d) + gN.hh;
      d.obj = { a: e, x: d.sitio.x, y };
      d.est = "ir";
    }
  }

  /** Avanza la simulación dt segundos. */
  paso(dt) {
    this.t += dt;
    const W = this.ancho;
    for (const d of this.inds) {
      const c = d.sp.comp;
      d.t += dt;
      if (d.est !== "nado") { this._pasoPose(d, dt); continue; }
      const fijo = c.fijo || c.vel === 0;
      // giro: th va hacia 0 (mira a la derecha) o π (izquierda); la velocidad sigue al coseno
      if (!fijo) {
        if (d.dir > 0 && d.x >= d.xmax) d.dir = -1;
        else if (d.dir < 0 && d.x <= d.xmin) d.dir = 1;
        else if (c.zona !== "fondo" && c.zona !== "superficie" && d.r() < dt / 30) d.dir = -d.dir;   // a veces se da la vuelta sin más
      }
      const thT = d.dir > 0 ? 0 : Math.PI;
      const giro = Math.PI / (c.zona === "deriva" ? 2.5 : 0.9);
      d.th += clamp(thT - d.th, -giro * dt, giro * dt);
      const cs = Math.cos(d.th);
      // velocidad: las pequeñas, algo más vivas en proporción
      const v = fijo ? 0 : c.vel * W * d.vmul * (1 + 0.35 * clamp(1 - d.L / 0.4, 0, 1)) * (d.agarre ? 0.15 : 1);
      const vx = v * cs;
      d.x += vx * dt;
      // profundidad: cambia de objetivo de vez en cuando y se acerca suavemente
      d.tCambio -= dt;
      if (d.tCambio <= 0) { d.yT = lerp(d.lo, d.hi, d.r()); d.tCambio = 5 + 9 * d.r(); }
      const y0 = d.yB;
      d.yB += (d.yT - d.yB) * (1 - Math.exp(-dt * (c.zona === "deriva" ? 0.15 : 0.35)));
      const bob = d.bobA * Math.sin(d.t * d.bobW + d.bobPh);
      d.y = clamp(d.yB + bob, d.lo - d.bobA, d.hi + d.bobA);
      const vy = (d.yB - y0) / Math.max(dt, 1e-4) + d.bobA * d.bobW * Math.cos(d.t * d.bobW + d.bobPh);
      // cabeceo: morro hacia donde va (solo los que nadan)
      let pT = 0;
      if (!fijo && c.zona !== "fondo" && c.zona !== "superficie" && c.zona !== "deriva") {
        pT = clamp(Math.atan2(vy, Math.max(Math.abs(vx), 0.6 * v + 0.02)) * 0.6, -0.2, 0.2) * Math.sign(cs || 1);
      }
      d.pitch += (pT - d.pitch) * (1 - Math.exp(-dt * 3));
      // ritmo de la onda de nado: más rápido cuanto más corre respecto a su tamaño
      const rate = fijo ? 0.35 : clamp(0.45 + 1.4 * (Math.abs(vx) + 0.25 * v) / Math.max(d.L, 0.05), 0.4, 2.4);
      d.phase += dt * TAU * FREQ * rate;
      // cambio de pose (salir a posarse, subir a flotar, bajar a reposar)
      if (this.Zw && !fijo) { d.tEst -= dt; if (d.tEst <= 0) this._siguiente(d); }
    }
  }

  /** Estados con pose: ir a un sitio, saltar, posado, flotando, en reposo. */
  _pasoPose(d, dt) {
    const c = d.sp.comp, W = this.ancho, r = d.r;
    const gira = (dir) => { d.dir = dir; };
    const giraTh = () => { const thT = d.dir > 0 ? 0 : Math.PI; d.th += clamp(thT - d.th, -Math.PI / 0.9 * dt, Math.PI / 0.9 * dt); };
    if (d.est === "ir") {
      // nada hacia el sitio donde cambia de pose (con su pose de nado)
      const o = d.obj, dx = o.x - d.x, dy = o.y - d.y;
      if (Math.abs(dx) > 0.01) gira(Math.sign(dx));
      giraTh();
      const v = Math.max(c.vel * W * d.vmul, 0.06);
      d.x += clamp(dx, -v * dt, v * dt) * Math.max(0.3, Math.abs(Math.cos(d.th)));
      d.y += clamp(dy * (1 - Math.exp(-dt * 1.5)), -0.12 * dt, 0.12 * dt);
      d.pitch += (clamp(Math.atan2(dy, Math.abs(dx) + 0.05) * 0.5, -0.35, 0.35) * Math.sign(Math.cos(d.th) || 1) - d.pitch) * (1 - Math.exp(-dt * 3));
      d.phase += dt * TAU * FREQ * 1.2;
      if (Math.abs(dx) < 0.02 && Math.abs(dy) < 0.025) this._llegar(d);
      return;
    }
    if (d.est === "salto") {
      // salto (salir del agua o volver a ella): de un punto a otro con un arco, en 0,7 s
      const h = d.salto;
      h.t += dt / h.dur;
      const t = Math.min(1, h.t);
      d.x = lerp(h.x0, h.x1, t);
      const yb = lerp(h.y0, h.y1, t);
      d.y = yb + h.arco * Math.sin(Math.PI * t);
      d.pitch = 0;
      giraTh();
      if (t >= 1) {
        d.est = h.luego; d.tEst = 10 + 15 * r();
        if (d.est === "nado") { d.yB = d.y; d.yT = lerp(d.lo, d.hi, 0.3 + 0.5 * r()); d.tCambio = 4 + 6 * r(); }
        else this._anclar(d);
      }
      return;
    }
    d.tEst -= dt;
    d.pitch += (0 - d.pitch) * (1 - Math.exp(-dt * 4));
    if (d.est === "posado") {
      // pasea despacio por su posadero y se para; al cabo de un rato vuelve al agua (si nada)
      const P = d.tramo;
      if (Math.abs(d.paseoX - d.x) < 0.01 && r() < dt / 4) d.paseoX = lerp(P.x0 + d.hw, Math.max(P.x0 + d.hw, P.x1 - d.hw), r());
      const dx = d.paseoX - d.x;
      if (Math.abs(dx) > 0.01) { gira(Math.sign(dx)); d.x += clamp(dx, -0.025 * dt, 0.025 * dt); d.phase += dt * TAU * 0.6; }
      giraTh();
      if (!P.suelo && P.perfil) d.pieY = this._yPosadero(P, d.x);
      this._anclar(d);
      if (d.tEst <= 0 && "nado" in (d.sp.poses || {}) && !d.sp.zancuda) {
        // al borde más cercano (o a la abertura) y salto al agua
        const gN = this.geo(d, this.poseNado(d.sp));
        let ax = Math.abs(d.x - P.x0) < Math.abs(d.x - P.x1) ? P.x0 - gN.hw * 0.6 : P.x1 + gN.hw * 0.6;
        ax = clamp(ax, gN.hw, W - gN.hw);
        const Ab = this.Zw.aberturas.find((A) => ax > A.x0 - 0.1 && ax < A.x1 + 0.1);
        if (Ab) ax = clamp(ax, Ab.x0, Ab.x1);
        gira(Math.sign(ax - d.x) || d.dir);
        const y0 = d.y;
        d.pose = this.poseNado(d.sp);
        const g = this.geo(d, d.pose);
        d.s = g.s; d.cx = g.cx; d.cy = g.cy; d.hw = g.hw; d.hh = g.hh;
        d.salto = { t: 0, dur: 0.8, x0: d.x, y0, x1: ax, y1: this.sup - g.hh * 1.2, arco: 0.05, luego: "nado" };
        d.est = "salto";
      } else if (d.tEst <= 0) d.tEst = 10 + 10 * r();
      return;
    }
    if (d.est === "superficie") {
      // flota y se deja llevar; de vez en cuando se zambulle
      const R = d.tramo || { x0: 0, x1: W };
      if (d.x <= R.x0 + d.hw && d.dir < 0) gira(1);
      else if (d.x >= R.x1 - d.hw && d.dir > 0) gira(-1);
      else if (r() < dt / 12) gira(-d.dir);
      giraTh();
      d.x += d.dir * 0.012 * dt * Math.abs(Math.cos(d.th));
      d.phase += dt * TAU * 0.4;
      this._anclar(d);
      d.y += 0.002 * Math.sin(d.t * 1.3 + d.bobPh);
      if (d.tEst <= 0 && "nado" in (d.sp.poses || {})) {
        // zambullida: cambia a la pose de nado en el sitio y baja
        d.pose = this.poseNado(d.sp);
        this._anclarNado(d, this.sup - this.geo(d, d.pose).hh * 0.7);
        d.est = "nado"; d.tEst = 4 + 6 * r();
        d.yT = lerp(d.lo, d.hi, 0.2 + 0.5 * r()); d.tCambio = 3 + 4 * r();
      } else if (d.tEst <= 0) d.tEst = 10 + 10 * r();
      return;
    }
    if (d.est === "reposo" || d.est === "planta") {
      this._anclar(d);
      d.phase += dt * TAU * 0.15;
      if (d.tEst <= 0 && "nado" in (d.sp.poses || {})) {
        d.pose = this.poseNado(d.sp);
        this._anclarNado(d, d.y);
        d.est = "nado"; d.tEst = 8 + 12 * r();
        d.yT = clamp(d.y + 0.08 + 0.1 * r(), d.lo, d.hi); d.tCambio = 4 + 6 * r();
      } else if (d.tEst <= 0) d.tEst = 10 + 10 * r();
    }
  }

  /** Vuelve a nadar desde una altura dada (sin saltos de posición). */
  _anclarNado(d, y) {
    const g = this.geo(d, d.pose);
    d.s = g.s; d.cx = g.cx; d.cy = g.cy; d.hw = g.hw; d.hh = g.hh;
    d.y = d.yB = y;
  }

  /** Llega al sitio del cambio de pose. */
  _llegar(d) {
    const o = d.obj, r = d.r;
    if (o.a === "posado") {
      const P = o.P;
      d.tramo = P;
      const xIn = clamp(d.x, P.x0, P.x1);
      d.pose = "posado";
      d.pieY = this._yPosadero(P, xIn);
      d._geo = {};
      const g = this.geo(d, "posado");
      const xP = clamp(xIn, P.x0 + g.hw, Math.max(P.x0 + g.hw, P.x1 - g.hw));
      d.pieY = this._yPosadero(P, xP);
      d.paseoX = lerp(P.x0 + g.hw, Math.max(P.x0 + g.hw, P.x1 - g.hw), r());
      const y0 = d.y;
      d.s = g.s; d.cx = g.cx; d.cy = g.cy; d.hw = g.hw; d.hh = g.hh;
      d.salto = { t: 0, dur: 0.7, x0: d.x, y0, x1: xP, y1: d.pieY - (g.suelo - g.cy) * g.s, arco: 0.06, luego: "posado" };
      d.est = "salto";
    } else if (o.a === "superficie") {
      d.tramo = o.R;
      d.pose = "superficie";
      d.est = "superficie"; d.tEst = 10 + 15 * r();
      this._anclar(d);
    } else {
      d.pose = o.a;
      d.est = o.a; d.tEst = 8 + 14 * r();
      this._anclar(d);
    }
  }

  /** Lista de dibujo (de lejos a cerca) con su transformación. */
  dibujar(drawScene, L, vp, H) {
    // cámara: sigue a la criatura seleccionada; si no, va hacia el destino de la rueda o las flechas
    if (this.esc) {
      if (this.sel !== this._selPrev) { this._selPrev = this.sel; if (this.sel) this.camObj = null; }   // seguir a la elegida
      const obj = this.camObj ?? (this.sel ? this.sel.x : this.camX);
      const a = this.aspect, W = this.ancho;
      this.camX += (clamp(obj, a / 2, Math.max(a / 2, W - a / 2)) - this.camX) * 0.12;
    } else this.camX = this.aspect / 2;
    const cam = { cx: this.camX, cz: 0.5, scale: H };
    const vista = { W: vp[2], H: vp[3], aspect: this.aspect, camX: this.camX, t: this.t };
    let pending = 0;
    const fogEsc = this.esc ? [...this.esc.nie] : FOG;
    if (this.esc) pending += this.esc.fondo(vista);
    const lam = this.hayLamina ? this.sup : null;
    const yPix = lam != null ? Math.round(vp[1] + lam * vp[3]) : null;
    const tinte = this.esc ? this.esc.arr.map((x, i) => 0.5 * x + 0.5 * this.esc.nie[i]) : FOG;
    const orden = this.inds.slice().sort((a, b) => b.z - a.z);
    const lz = this.esc && !this.esc.luzBlanca ? this.esc.luzE : null;
    const ambTq = lz && lz.act > 0 ? { actinica: lz.act, tinte: 0.45, lente: 0, luz: 1 } : null;
    const dibuja0 = drawScene;
    for (const d of orden) {
      const s = this.escena(d.sp, d.pose, d.sexo);
      // opacidad por individuo (d.alfa): se baja el alfa de sus materiales mientras se dibuja y se deja como estaba
      const velado = d.alfa != null && d.alfa < 1;
      if (velado && d.alfa <= 0.003) continue;
      if (velado) drawScene = (sc, ...r) => this._conAlfa(sc, d.alfa, () => dibuja0(sc, ...r));
      else drawScene = dibuja0;
      const cs = Math.cos(d.th);
      const c = Math.sign(cs || 1) * Math.max(Math.abs(cs), 0.07);
      const fogA = this.esc ? Math.min(0.7, (0.06 + 0.45 * d.z) * Math.min(1.4, (this.esc.ag.niebla ?? 0.15) * 5) * (this.esc.ag.niebla_criaturas ?? 1)) : 0.08 + 0.5 * d.z;
      const quieta = d.est !== "nado" && d.est !== "ir";
      const amp = d.sp.comp.ondula * (d.est === "posado" || d.est === "reposo" || d.est === "planta" ? 0.15 : d.est === "superficie" ? 0.3 : 1);
      // luz de la escena bajo el agua (fase 4): intensidad × pérdida de color por canal a la altura y la distancia
      // del individuo, y luz actínica; lo que asoma por encima de la lámina se queda con la luz del aire
      const l3 = lz && lz.perdida > 0 ? lz.canal(d.y, lz.caminoZ(d.z)).map((x) => x * lz.I) : null;
      const fr = (fog, agua = true) => ({
        phase: d.phase, ampMul: amp, light: L, raw: 0,
        xf: { x: d.x, y: d.y, s: d.s, c, cx: d.cx, cy: d.cy, rot: quieta ? 0 : d.pitch, tilt: Math.sin(d.th) * 0.8, fog },
        ...(agua && l3 ? { luz3: l3 } : {}), ...(agua && ambTq ? { amb: ambTq } : {}),
      });
      const arriba = d.y + d.hh, abajo = d.y - d.hh;
      if (lam == null || arriba <= lam) pending += drawScene(s, vp, cam, fr([...fogEsc, fogA]));
      else if (abajo >= lam) pending += drawScene(s, vp, cam, fr([...fogEsc, 0], false), [vp[0], vp[1], vp[2], vp[3]]);
      else {
        // cruza la lámina: lo de arriba, nítido y sin niebla de agua; lo sumergido, teñido por el agua
        pending += drawScene(s, vp, cam, fr([...tinte, Math.min(0.8, fogA + 0.18)]), [vp[0], vp[1], vp[2], Math.max(0, yPix - vp[1])]);
        drawScene(s, vp, cam, fr([...fogEsc, 0], false), [vp[0], yPix, vp[2], Math.max(0, vp[1] + vp[3] - yPix)]);
      }
    }
    drawScene = dibuja0;
    // gancho entre las criaturas y el primer plano (huevos, marcas…): puede devolver halos que añadir
    const extra = this.entreCapas ? this.entreCapas({ ...vista, vp }, orden) : null;
    if (this.esc) this.esc.halos(vista, extra?.length ? this.halos(orden).concat(extra) : this.halos(orden));   // con o sin `bioluminiscencia` en la escena: el gen 51 basta
    if (this.esc) pending += this.esc.frente(vista);
    return pending;
  }

  /** Dibuja una escena con la opacidad `a` (0 a 1) y deja sus materiales como estaban. */
  _conAlfa(s, a, pintar) {
    const k = a * a * (3 - 2 * a), antes = s.items.map((it) => it.mat.alphaMul);
    for (const it of s.items) it.mat.alphaMul = (it.mat.alphaMul == null ? 1 : it.mat.alphaMul) * k;
    try { return pintar(); } finally { s.items.forEach((it, i) => { it.mat.alphaMul = antes[i]; }); }
  }

  // ------------------------------------------------------------------ individuos sueltos (interfaz para otras páginas)
  /** Zoom fijo: lista de tamaños adultos (cm) con la que se calcula `longitud`; null = las especies visibles. */
  referencia(cms) {
    this._refCm = cms && cms.length ? cms.map((c) => ({ cm: +c || 10 })) : null;
    this.colocar();
  }

  /**
   * Añade un individuo suelto: una criatura con su propia malla, fuera de las especies del catálogo.
   *   o.id        identificador único (texto)
   *   o.ficha     pez: ficha con el formato de kit/especies (con la librea de su sexo ya fundida)
   *   o.montajes  lo que no es pez: {pose: montaje} ya montados (los de `montar()` de planos.js); `o.principal`: la
   *               pose principal. El tanque los apunta en `cat.montajes` con claves propias y los borra al retirarlo.
   *               (También vale `o.montaje` + `o.poses` con ids que ya estén en `cat.montajes`.)
   *   o.cm        tamaño adulto en cm · o.talla: talla inicial (0 a 1; por defecto 1) · o.alfa: opacidad inicial
   *   o.nombre, o.plano   lo que no es pez: texto con el que se decide zona y forma de moverse (COMPORTAMIENTO)
   *   o.comp      comportamiento ya decidido ({zona, vel, ondula, fijo}); si se da, no se mira el texto
   *   o.sitio     {x, y, z} de partida, en mundo (p. ej. donde estaba su huevo); `o.sitio.junto`: con algo de dispersión
   *   o.semilla   para que su sitio y su fase de nado salgan siempre iguales (por defecto, del id)
   * Lanza si no se puede construir su malla. Devuelve el individuo (su estado en el tanque).
   */
  anadir(o) {
    const pez = !!o.ficha, claves = [];
    let montaje = o.montaje, poses = o.poses;
    if (!pez && o.montajes) {
      poses = {};
      for (const [pose, m] of Object.entries(o.montajes)) {
        const k = `suelto:${o.id}:${pose}`;
        this.cat.montajes[k] = m; poses[pose] = k; claves.push(k);
      }
      montaje = poses[o.principal] || claves[0];
    }
    const e = pez ? { ...o.ficha, id: String(o.id), cm: +o.cm || +o.ficha.cm || 10 }
      : { id: String(o.id), nombre: o.nombre || "", cm: +o.cm || 10, plano: o.plano || "", montaje, poses };
    let sp;
    try {
      sp = this._especie(e, pez ? "pez" : "montaje", true);
      sp.key = String(o.id); sp.cm = e.cm; sp.suelto = true; sp._claves = claves;
      sp.sexos = false; sp.sexoBase = null;
      if (o.comp) sp.comp = o.comp;
      this.escena(sp);                     // construye la malla ahora: si falla, no queda nada a medias
    } catch (err) {
      if (sp) this._soltar(sp);
      for (const k of claves) delete this.cat.montajes[k];
      throw err;
    }
    this.especies.push(sp);
    const Z = this.Zw, W = this.ancho;
    const R = rng(hashStr(sp.key) ^ ((o.semilla ?? this.semilla) * 7919));
    const grupo = { x: R(), y: R(), z: R(), dir: R() < 0.5 ? -1 : 1 };
    // sésiles: en el hueco de decorado más libre, lejos de las otras sésiles
    let xFijo = null;
    if (sp.comp.fijo && Z?.ocupado && !Z.sinFondo) {
      const oc = Z.ocupado, fijos = this.inds.filter((q) => q.xFijo != null).map((q) => q.xFijo);
      let best = null;
      for (let i = 0; i < 72; i++) {
        const x = lerp(0.04, 0.96, i / 71) * W;
        const pen = oc[clamp(Math.floor(x / Z.paso), 0, oc.length - 1)] + fijos.reduce((a, u) => a + 1.5 * Math.exp(-(((x - u) / 0.12) ** 2)), 0) + 0.08 * R();
        if (!best || pen < best.pen) best = { x, pen };
      }
      xFijo = best.x;
    }
    const r = rng(hashStr(sp.key + "#0") ^ ((o.semilla ?? this.semilla) * 104729));
    const d = {
      sp, i: 0, r, sexo: null, id: sp.key, suelto: true,
      fx: grupo.x, fy: grupo.y,
      z: sp.comp.fijo ? 0.45 + 0.5 * grupo.z : clamp(grupo.z * 0.9 + 0.05, 0.02, 0.97),
      dir: grupo.dir, th: grupo.dir > 0 ? 0 : Math.PI, phase: r() * TAU, vmul: 0.8 + 0.4 * r(), smul: 0.92 + 0.12 * r(),
      bobA: 0, bobW: 0.25 + 0.35 * r(), bobPh: r() * TAU, yT: null, yB: null, tCambio: 2 + 8 * r(),
      pitch: 0, x: null, y: 0, t: 0, est: "nado", pose: this.poseNado(sp), tEst: 8 + 12 * r(), xFijo,
    };
    d.smul0 = d.smul;
    if (o.talla != null) d.smul = d.smul0 * clamp(+o.talla, 0.02, 1);
    if (o.alfa != null) d.alfa = clamp(+o.alfa, 0, 1);
    const est = this.estados(sp), s0 = o.sitio;
    if (s0 && !sp.comp.fijo) {
      // nace donde se le dice (junto a su huevo o a su madre) y nadando
      const jit = s0.junto ? 1 : 0;
      d.z = clamp((s0.z ?? d.z) + jit * (r() - 0.5) * 0.2, 0.02, 0.97);
      d.x = (s0.x ?? 0.5 * W) + jit * (r() - 0.5) * 0.12;
      if (s0.y != null) { d.y = d.yB = s0.y + (jit ? (r() - 0.5) * 0.06 : 0.01); d.yT = d.yB + 0.1 * r(); }
    } else if ((Z && est.length > 1) || (Z && est[0] !== "nado")) {
      const e0 = est[0];
      if (e0 !== "nado") this._colocarEn(d, e0);
    }
    this.inds.push(d);
    this._colocarUno(d);
    return d;
  }

  /** El individuo suelto con ese id, o null. */
  individuo(id) { id = String(id); return this.inds.find((d) => d.suelto && d.id === id) || null; }

  /** Quita un individuo suelto (por id o por su estado) y libera su malla. */
  retirar(x) {
    const d = typeof x === "object" ? x : this.individuo(x);
    if (!d || !d.suelto) return false;
    const j = this.inds.indexOf(d);
    if (j >= 0) this.inds.splice(j, 1);
    const i = this.especies.indexOf(d.sp);
    if (i >= 0) this.especies.splice(i, 1);
    this._soltar(d.sp);
    for (const k of d.sp._claves || []) delete this.cat.montajes[k];
    if (this.sel === d) this.sel = null;
    return true;
  }

  /** Quita todos los individuos sueltos. */
  vaciar() { for (const d of this.inds.filter((q) => q.suelto)) this.retirar(d); }

  /** Recalcula la caja y los límites de un solo individuo (tras cambiarle la talla, la pose o la profundidad). */
  recolocar(d) { d._geo = {}; this._colocarUno(d); }

  /** Talla en pantalla de un individuo suelto, de 0 a 1 respecto a su tamaño adulto. No rehace su malla. */
  ponTalla(d, talla) {
    if (d.smul0 == null) d.smul0 = d.smul;
    d.smul = d.smul0 * clamp(+talla, 0.02, 1);
    this.recolocar(d);
  }

  /** Deja lo que esté haciendo (posado, flotando, en reposo…) y vuelve a nadar desde donde está. */
  aNadar(d) {
    if (d.est === "nado") return;
    d.est = "nado"; d.pose = this.poseNado(d.sp); d.obj = null; d.salto = null;
    this._anclarNado(d, d.y);
    d.yT = clamp(d.y, d.lo ?? d.y, d.hi ?? d.y); d.tCambio = 3;
  }

  /**
   * Lleva a un individuo que nada hacia otra altura y otra profundidad: `fy` de 0 (lo más bajo de su zona) a 1 (lo
   * más alto), `z` de 0 (cerca) a 1 (lejos). Va nadando, sin saltos.
   */
  llevar(d, { fy = null, z = null } = {}) {
    if (z != null) d.z = clamp(+z, 0.02, 0.98);
    if (fy != null && d.lo != null) { d.yT = lerp(d.lo, d.hi, clamp(+fy, 0, 1)); d.tCambio = 5; }
  }

  /** Perfil de decorado de la escena en unidades de mundo: {paso, ocupado: [0..1 por tramo]} o null. */
  zonasOcupadas() { return this.Zw?.ocupado ? { paso: this.Zw.paso, ocupado: this.Zw.ocupado, sinFondo: this.Zw.sinFondo } : null; }

  /** Fotóforos de una especie en coordenadas del modelo: [{u, v, r}] (r = radio en unidades del modelo). Salen de
   *  las piezas `adorno_luz` (extras de la ficha de pez o piezas del montaje) y de la lista de la escena
   *  (`bioluminiscencia.especies[id]`: [u, v, r] en fracciones de la caja de la criatura, mirando a +x). */
  luces(sp, b, pose = null, sexo = null) {
    const k = (pose || sp.principal || "nado"), kc = k + "@" + (sexo || "");
    sp._luces = sp._luces || {};
    const c0 = sp._luces[kc];
    if (c0 && c0.b === b) return c0.l;
    const cat = this.cat, out = [];
    const esc = this.escena(sp, pose, sexo);
    const esLuz = (id) => cat.piezas[id]?.cat === "adorno_luz";
    const radio = (id, esc) => { const bb = cat.piezas[id]?.bbox; return bb ? 0.5 * Math.max(bb[2] - bb[0], bb[3] - bb[1]) * (+esc || 1) : 0.02; };
    if (sp.kind === "montaje") {
      const mid = esc._mid || sp.poses?.[k] || sp.e.montaje;
      for (const p of cat.montajes[mid]?.piezas || []) if (esLuz(p.id)) out.push({ u: p.pos?.[0] ?? 0, v: p.pos?.[1] ?? 0, r: radio(p.id, Array.isArray(p.escala) ? p.escala[0] : p.escala) });
    } else {
      const ex = sp.kind === "editor" ? sp.e._G?.extras : this.fichaDe(sp, sexo).extras;
      for (const p of ex || []) if (p && esLuz(p.id)) out.push({ u: p.pos?.[0] ?? 0, v: p.pos?.[1] ?? 0, r: radio(p.id, p.escala) });
    }
    for (const [u, v, r, col] of this.esc?.bio?.especies?.[sp.e.id] || []) {
      out.push({ u: b[0] + u * (b[2] - b[0]), v: b[1] + v * (b[3] - b[1]), r: (r ?? 0.02) * (b[2] - b[0]), col: col ? hex(col) : null });
    }
    // bioluminiscencia por gen (gen 51, fase 2 del color): las luces que expone la escena de la criatura
    for (const l of esc.bio?.luces || []) out.push({ u: l.u, v: l.v, r: l.r, col: l.col });
    sp._luces[kc] = { b, l: out };
    return out;
  }

  /** Halos de bioluminiscencia de los individuos (mundo), más débiles cuanto más lejos y con un latido lento. */
  halos(orden) {
    const lista = [], bio = this.esc.bio || { fuerza: 0.55 };
    for (const d of orden) {
      const s = this.escena(d.sp, d.pose, d.sexo);
      const L = this.luces(d.sp, s.bounds, d.pose, d.sexo);
      if (!L.length) continue;
      const cs = Math.cos(d.th), c = Math.sign(cs || 1) * Math.max(Math.abs(cs), 0.07);
      const cr = Math.cos(d.pitch), sr = Math.sin(d.pitch);
      const f0 = bio.fuerza * (1 - 0.55 * d.z) * Math.min(1, Math.abs(cs) * 1.5 + 0.2);
      L.forEach((l, i) => {
        const qx = (l.u - d.cx) * d.s * c, qy = (l.v - d.cy) * d.s;
        const late = 0.75 + 0.25 * Math.sin(this.t * (0.6 + 0.13 * (i % 5)) + d.bobPh * 3 + i * 1.7);
        lista.push({ x: d.x + cr * qx - sr * qy, y: d.y + sr * qx + cr * qy, r: clamp(l.r * d.s * 3.5, 0.004, 0.045), f: f0 * late, col: l.col });
      });
    }
    return lista;
  }

  /** Estado de cada individuo (pruebas): [{id, est, pose, x, y}]. */
  poses() { return this.inds.map((d) => ({ id: d.sp.key, est: d.est, pose: d.pose, x: +d.x.toFixed(3), y: +d.y.toFixed(3), ...(d.sexo ? { sexo: d.sexo } : {}) })); }

  /** Individuo bajo el punto (mundo); el más cercano (menor z) gana. */
  tocar(wx, wy) {
    wx += this.camX - this.aspect / 2;     // el punto llega en coordenadas de pantalla
    let best = null;
    for (const d of this.inds) {
      const c = Math.max(Math.abs(Math.cos(d.th)), 0.07);
      const dx = Math.abs(wx - d.x) / Math.max(d.hw * c, 0.015), dy = Math.abs(wy - d.y) / Math.max(d.hh, 0.015);
      if (dx <= 1.05 && dy <= 1.1) {
        const score = d.z + 0.15 * Math.hypot(dx, dy);
        if (!best || score < best.score) best = { d, score };
      }
    }
    return best ? best.d : null;
  }

  get borde() { return [this.arena, this.sup]; }
  get pequena() { return PEQUENA_CM; }
}
