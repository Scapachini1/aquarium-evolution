// El tanque del juego: el Tanque del Laboratorio (escena, zonas, poses, nado y orden de dibujo), poblado con los
// individuos de la simulación en vez de con las especies del catálogo. Cada individuo trae su dibujo (lo da el
// núcleo a partir de su genoma) y entra como «individuo suelto», con su propia malla.
//
// Usa solo la interfaz para otras páginas de lab/js/tanque.js (ver su cabecera): cargar(id, {vacio}), referencia,
// anadir, retirar, ponTalla, llevar, aNadar, d.alfa y el gancho entreCapas. Nada de partes internas.
//
// La malla de un individuo se crea una vez, al entrar (al nacer o al salir del huevo), y las de una puesta se reparten
// entre cuadros. Crecer es solo cambiar su talla. Lo que deja el tanque se va con una salida suave.
import { Tanque } from "../../../lab/js/tanque.js";
import { montar, posesDe } from "../../../lab/js/planos.js";
import { Huevos } from "./huevos.js";

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const TAU = Math.PI * 2;
function hash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function azar(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Talla en pantalla de una cría: las crías son iguales que los adultos, a escala, pero una recién nacida al 12 % no
 *  se vería. Se comprime un poco (potencia 0,6): nace al 28 % del largo adulto y llega al 100 % a la vez. */
export const tallaVisual = (talla) => Math.pow(clamp(talla, 0.02, 1), 0.6);

const T_ENTRAR = 1.4, T_SALIR = 3.2;   // segundos de aparecer y de irse
/** Tiempo de JS por cuadro que se dedica, como mucho, a crear mallas nuevas (siempre se crea al menos una). */
export const MS_MALLAS_POR_CUADRO = 2.5;

export class TanqueVivo extends Tanque {
  /** ctx: {gl, cat, K (Kit de planos del Laboratorio), aviso, padresDe(id) -> [id, id], alIrse(id)} */
  constructor(ctx) {
    super({ editados: new Map(), ...ctx, embebido: true });
    this.vivos = new Map();        // id -> registro {id, v, d, fade, sale, talla}
    this.huevos = new Map();       // id -> {x, y, z, r, col, fase, a, v, fuera, k}
    this.nidos = new Map();        // id de puesta -> {sitio, x, y, z, a, col, burbujas: [...], n}
    this.puestas = new Map();      // id de puesta -> la de la vista (sitio, modo, madre…)
    this.cola = [];                // [{v, origen}] esperando malla
    this._enCola = new Set();
    this.sinDibujo = new Map();    // id -> motivo (criaturas que aún no se saben dibujar)
    this._pintor = new Huevos(ctx.gl);
    this.escala = 0.7;
    this.paseo = true;             // la cámara busca sola, despacio, donde hay vida (si el tanque es más ancho que la pantalla)
    this.margen = { abajo: 0 };    // franja inferior (fracción del alto) que tapa la interfaz: la cámara no cuenta lo que hay ahí
    this._cam = { obj: null, revisar: 0, manual: -1e9, lista: false };
    this.mallas = { n: 0, ms: 0, peor: 0 };   // medida: mallas creadas y lo que han costado
    this.entreCapas = (vista) => this._entre(vista);
  }

  /** Abre un tanque: su escena, vacía. Las criaturas llegan con sincronizar(). `ref`: tamaños adultos (cm) que
   *  fijan el zoom (por defecto, los de las especies base del tanque o de la muestra de su escena). */
  abrir(id, ref = null) {
    this.vaciar();
    this.vivos.clear(); this.huevos.clear(); this.nidos.clear(); this.puestas.clear();
    this.cola = []; this._enCola.clear(); this.sinDibujo.clear();
    this.sel = null;
    this._cam = { obj: null, revisar: 0, manual: -1e9, lista: false };
    this.cargar(id, { vacio: true });
    // el zoom del tanque sale de sus especies base, no de quién viva hoy en él: nadie cambia de tamaño cuando nace o se va otra
    this.referencia(ref || this.especiesDe(id).map((e) => +e.cm || 10));
  }

  // ------------------------------------------------------------------ de la simulación al tanque
  /** Pone el tanque al día con la vista del núcleo (S.vistaTanque). Barato: se puede llamar varias veces por segundo. */
  sincronizar(V) {
    const vistos = new Set();
    this.puestas = new Map((V.puestas || []).map((p) => [p.id, p]));
    for (const v of V.individuos) {
      vistos.add(v.id);
      const r = this.vivos.get(v.id);
      if (r) { r.v = v; if (!r.sale) this._crecer(r); continue; }
      if (this._enCola.has(v.id)) { const c = this.cola.find((q) => q.v.id === v.id); if (c) c.v = v; continue; }
      if (this.sinDibujo.has(v.id)) continue;
      const h = this.huevos.get(v.id);
      if (v.etapa === "huevo") { if (h) h.v = v; else this._poner(v); continue; }
      // nace (o ya estaba al abrir el tanque): a la cola de mallas
      this._enCola.add(v.id);
      this.cola.push({ v, origen: h ? { x: h.x, y: h.y, z: h.z } : this._junto(v.id) });
    }
    for (const r of this.vivos.values()) if (!vistos.has(r.id) && !r.sale) this._despedir(r);
    for (const [id, h] of this.huevos) if (!vistos.has(id)) h.fuera = true;
    if (this.cola.some((q) => !vistos.has(q.v.id))) {
      this.cola = this.cola.filter((q) => vistos.has(q.v.id) || (this._enCola.delete(q.v.id), false));
    }
  }

  /** Sitio de uno de sus progenitores, si sigue en el tanque (las crías aparecen a su lado). */
  _junto(id, primero = null) {
    const padres = (this.ctx.padresDe?.(id) || []).slice().reverse();
    for (const pid of primero ? [primero, ...padres] : padres) {
      const d = pid && this.vivos.get(pid)?.d;
      if (d) return { x: d.x, y: d.y, z: d.z, junto: true };
    }
    return null;
  }

  // ------------------------------------------------------------------ puestas: cada una donde toca
  /** Nido de una puesta: dónde está y de qué clase es. Se decide al ver su primer huevo. */
  _nido(v) {
    const pu = this.puestas.get(v.puesta), clave = v.puesta || "suelto:" + v.id;
    let n = this.nidos.get(clave);
    if (n) return n;
    const R = azar(hash(clave) ^ 0x51ed27), W = this.ancho, o = this._junto(v.id, pu?.madre);
    let sitio = pu?.sitio || "fondo";
    if (sitio === "superficie" && !this.hayLamina) sitio = "plantas";   // sin lámina de agua no hay donde flotar
    if (sitio === "madre") sitio = "fondo";
    const Z = this.zonasOcupadas();
    const ocupado = (x) => (Z ? Z.ocupado[clamp(Math.floor(x / Z.paso), 0, Z.ocupado.length - 1)] || 0 : 0);
    let x = clamp(o ? o.x + (R() - 0.5) * 0.2 : (0.15 + 0.7 * R()) * W, 0.08, W - 0.08);
    const z = clamp((o ? o.z : R()) * 0.6 + 0.2 + (R() - 0.5) * 0.2, 0.12, 0.85);
    if (sitio === "nido" && Z) {
      // el hoyo, en un claro de arena cerca de donde está la madre
      let mejor = null;
      for (let k = -8; k <= 8; k++) { const q = clamp(x + k * 0.06, 0.08, W - 0.08), pen = ocupado(q) + Math.abs(k) * 0.03; if (!mejor || pen < mejor.pen) mejor = { x: q, pen }; }
      x = mejor.x;
    }
    n = { sitio, x, z, a: 0, n: 0, fuera: false, R, col: [0.78, 0.7, 0.56], burbujas: [] };
    if (sitio === "superficie") {
      // nido de burbujas: una balsa de burbujas pegada a la lámina de agua
      const cuantas = 26 + Math.floor(R() * 10);
      for (let i = 0; i < cuantas; i++) {
        const u = (R() + R() + R() - 1.5) * 0.075, capa = R() * R();
        n.burbujas.push({ dx: u, dy: -capa * 0.022 - 0.004, r: 0.0045 + 0.005 * R(), fase: R() * TAU });
      }
    }
    this.nidos.set(clave, n);
    return n;
  }

  _poner(v) {
    const R = azar(hash(v.id) ^ 0x9e3779b9), N = this._nido(v), W = this.ancho;
    const f = v.ficha || v.genotipo?.colores, b = Array.isArray(f?.base) ? f.base : [0.8, 0.7, 0.5];
    const r = clamp(this.longitud(v.cm) * 0.05, 0.006, 0.014);
    let x, y, z = N.z, k = 0;
    if (N.sitio === "nido") {
      // apretados en el hoyo, en un montón bajo
      const ang = R() * TAU, rad = Math.sqrt(R()) * 0.05;
      x = N.x + Math.cos(ang) * rad; z = clamp(N.z + Math.sin(ang) * 0.02, 0.05, 0.95);
      y = this.sueloY(N.z) + r * (0.4 + 2.2 * R() * (1 - rad / 0.05)) + Math.sin(ang) * 0.006;
    } else if (N.sitio === "superficie") {
      // entre las burbujas, justo bajo la lámina
      x = N.x + (R() + R() + R() - 1.5) * 0.06;
      y = this.sup - 0.008 - R() * 0.02;
    } else {
      // dispersos: caen cerca de la madre; los que caen sobre vegetación o decorado se quedan pegados a media altura
      x = N.x + (R() + R() + R() - 1.5) * 0.16; z = clamp(N.z + (R() - 0.5) * 0.5, 0.08, 0.92);
      const Z = this.zonasOcupadas(), oc = Z ? Z.ocupado[clamp(Math.floor(clamp(x, 0, W) / Z.paso), 0, Z.ocupado.length - 1)] || 0 : 0;
      const pegado = N.sitio === "plantas" ? true : oc > 0.45 && R() < 0.75;
      y = this.sueloY(z) + r * (0.6 + 1.2 * R()) + (pegado ? (0.03 + 0.2 * R() * Math.min(1, oc + 0.3)) : 0);
      if (pegado) k = 0;
    }
    x = clamp(x, 0.04, W - 0.04);
    N.n++;
    this.huevos.set(v.id, {
      v, x, y, z, r, fase: R() * TAU, a: 0, fuera: false, k, nido: N,
      col: b.map((c, i) => 0.45 * c + 0.55 * [0.97, 0.9, 0.72][i]),
    });
  }

  // ------------------------------------------------------------------ mallas
  /** Lo que no es pez: su genotipo de forma montado en cada pose de su cuerpo → {montajes: {pose: montaje}, principal}. */
  _montar(v) {
    const K = this.ctx.K, g = v.genotipo, C = K.plano(g.plano).cuerpos[g.cuerpo];
    const montajes = {};
    for (const pose of posesDe(K, g)) {
      let m;
      try { m = montar(K, g, pose, "juego_" + v.id); } catch (err) { if (pose === C.principal) throw err; continue; }
      montajes[pose] = { ...m, id: m.cuerpo_de };
    }
    if (!Object.keys(montajes).length) throw new Error("su cuerpo no tiene ninguna pose que montar");
    return { montajes, principal: montajes[C.principal] ? C.principal : Object.keys(montajes)[0] };
  }

  /** Crea la malla de un individuo y lo mete en el tanque. → registro, o null si no se pudo (o si queda para luego). */
  _crear(q) {
    const { v, origen } = q;
    this._enCola.delete(v.id);
    const pez = v.dibujo ? v.dibujo === "pez" : !!v.ficha;
    if (!pez && !v.genotipo) { this.sinDibujo.set(v.id, v.sinFicha || "aún no se sabe dibujar"); return null; }
    const t0 = performance.now();
    let d;
    try {
      const comun = { id: v.id, cm: v.cm, talla: tallaVisual(v.talla), alfa: 0, sitio: origen, semilla: this.semilla };
      if (pez) d = this.anadir({ ...comun, ficha: v.ficha });
      else {
        const M = this._montar(v), g = v.genotipo;
        // el Tanque decide dónde vive y cómo se mueve por el plano y los nombres: se le dan también los de su especie
        d = this.anadir({ ...comun, montajes: M.montajes, principal: M.principal, nombre: v.nombre, plano: [v.plano, g.plantilla, ...(g.de || [])].filter(Boolean).join(" ") });
      }
    } catch (err) {
      // una familia de forma sin cargar (un pez convertido en montaje, por ejemplo): se pide y se reintenta
      const falta = /«(.+?)» no está cargada/.exec(err.message)?.[1];
      if (falta && (q.intentos = (q.intentos || 0) + 1) <= 3) {
        this._enCola.add(v.id);
        this.ctx.K.preparar(falta).then(() => this.cola.push(q), (e2) => { this._enCola.delete(v.id); this.sinDibujo.set(v.id, e2.message); });
        return null;
      }
      console.error(err);
      this.sinDibujo.set(v.id, "no se pudo dibujar: " + err.message);
      return null;
    }
    const r = { id: v.id, v, d, fade: 0, sale: null, talla: tallaVisual(v.talla) };
    d._r = r;
    this.vivos.set(v.id, r);
    const h = this.huevos.get(r.id);
    if (h) h.fuera = true;
    const ms = performance.now() - t0, M = this.mallas;
    M.n++; M.ms += ms; if (ms > M.peor) M.peor = ms;
    return r;
  }

  /** Cambia la talla de un individuo cuando ha cambiado lo bastante para notarse (1 %). */
  _crecer(r) {
    const t = tallaVisual(r.v.talla);
    if (Math.abs(t - r.talla) < 0.01 * r.talla) return;
    r.talla = t;
    this.ponTalla(r.d, t);
  }

  _despedir(r) {
    r.sale = { t: 0 };
    this.aNadar(r.d);
    if (this.sel === r.d) { this.sel = null; this.ctx.alIrse?.(r.id); }
  }

  _quitar(r) {
    this.vivos.delete(r.id);
    this.retirar(r.d);
  }

  // ------------------------------------------------------------------ cámara tranquila
  desplazar(d) { this._cam.manual = this.t; super.desplazar(d); }

  /** Centro de la ventana con más criaturas (las que se van no cuentan). */
  _masVida() {
    const a = this.aspect, W = this.ancho, xs = [];
    for (const r of this.vivos.values()) if (!r.sale) xs.push(r.d.x);
    for (const h of this.huevos.values()) xs.push(h.x);
    if (!xs.length) return null;
    const cuenta = (c) => xs.reduce((n, x) => n + (Math.abs(x - c) < a * 0.42 ? 1 : 0), 0);
    let mejor = null;
    for (const x of xs) {
      const c = clamp(x, a / 2, Math.max(a / 2, W - a / 2)), n = cuenta(c);
      if (!mejor || n > mejor.n) mejor = { x: c, n };
    }
    return { ...mejor, aqui: cuenta(this.camX) };
  }

  _pasear(dt) {
    const C = this._cam;
    if (!this.paseo || this.sel || this.ancho <= this.aspect + 0.01) { C.obj = null; return; }
    if (this.t - C.manual < 25) { C.obj = null; return; }     // el jugador ha movido la cámara: se le deja un rato
    if (this.t >= C.revisar) {
      C.revisar = this.t + 8;
      const m = this._masVida();
      if (m && (!C.lista || m.n > m.aqui + 2 || m.aqui === 0)) C.obj = m.x;
      if (m && !C.lista) { C.lista = true; this.irA(m.x, true); }   // al abrir, directamente donde están
    }
    if (C.obj == null) return;
    const cur = this.camObj ?? this.camX, paso = 0.045 * dt;        // un paneo lento, de documental
    this.camObj = cur + clamp(C.obj - cur, -paso, paso);
    if (Math.abs(C.obj - cur) < 1e-3) C.obj = null;
  }

  /**
   * Mallas pendientes, repartidas entre cuadros: se crean mientras quede presupuesto de tiempo y siempre al menos una
   * por cuadro. Una puesta de 20 tarda así unos cuantos cuadros en aparecer entera, sin tirón.
   */
  _entradas(presupuestoMs) {
    if (!this.cola.length) return 0;
    const t0 = performance.now();
    let n = 0;
    do { if (this._crear(this.cola.shift())) n++; } while (this.cola.length && performance.now() - t0 < presupuestoMs);
    return n;
  }

  /** Un cuadro: mallas pendientes, nado, apariciones y despedidas. dt en segundos reales. */
  cuadro(dt, presupuestoMs = MS_MALLAS_POR_CUADRO) {
    this._entradas(presupuestoMs);
    this.paso(dt);
    this._pasear(dt);
    for (const r of [...this.vivos.values()]) {
      const d = r.d;
      if (r.sale) {
        // se va: se aleja hacia el fondo del agua, sube un poco y se desvanece
        r.sale.t += dt;
        r.fade = clamp(1 - r.sale.t / T_SALIR, 0, 1);
        this.llevar(d, { fy: 1, z: d.z + dt * 0.22 });
        if (r.sale.t >= T_SALIR) { this._quitar(r); continue; }
      } else if (r.fade < 1) r.fade = Math.min(1, r.fade + dt / T_ENTRAR);
      d.alfa = r.fade >= 1 ? undefined : r.fade;
    }
    const usados = new Set();
    for (const [id, h] of this.huevos) {
      h.fase += dt * 0.5;
      h.a = clamp(h.a + (h.fuera ? -dt / 0.8 : dt / 1.2), 0, 1);
      if (h.fuera && h.a <= 0) this.huevos.delete(id); else usados.add(h.nido);
    }
    // el nido (hoyo o burbujas) aparece con sus huevos y se deshace poco después de la eclosión
    for (const [k, n] of this.nidos) {
      const vivo = usados.has(n);
      n.a = clamp(n.a + (vivo ? dt / 1.5 : -dt / 6), 0, 1);
      if (!vivo && n.a <= 0) this.nidos.delete(k);
    }
  }

  // ------------------------------------------------------------------ dibujo entre las criaturas y el primer plano
  /** Gancho `entreCapas` del Tanque: pinta las puestas y devuelve el halo de la criatura elegida. */
  _entre(vista) {
    this._pintarPuestas(vista);
    const d = this.sel;
    if (d && !d._r?.sale) return [{ x: d.x, y: d.y, r: clamp(Math.max(d.hw, d.hh) * 0.9, 0.02, 0.09), f: 0.2 + 0.05 * Math.sin(this.t * 2.2), col: [0.55, 0.95, 0.85] }];
    return null;
  }

  _pintarPuestas(vista) {
    if (!this.huevos.size && !this.nidos.size) return;
    const dx = this.aspect / 2 - this.camX, lista = [], fuera = (x) => x < -0.08 || x > this.aspect + 0.08;
    for (const n of this.nidos.values()) {
      const x = n.x + dx;
      if (fuera(x) || n.a <= 0) continue;
      if (n.sitio === "nido") lista.push({ x, y: this.sueloY(n.z) + 0.004, r: 0.085 * (1 - 0.18 * n.z), fase: 0, col: n.col, a: n.a * 0.9, k: 2 });
    }
    for (const h of this.huevos.values()) {
      const x = h.x + dx;
      if (fuera(x)) continue;
      lista.push({ x, y: h.y, r: h.r * (1 - 0.18 * h.z), fase: h.fase, col: h.col, a: h.a * (1 - 0.35 * h.z), k: 0 });
    }
    for (const n of this.nidos.values()) {
      if (n.sitio !== "superficie" || n.a <= 0) continue;
      const x0 = n.x + dx;
      if (fuera(x0)) continue;
      for (const b of n.burbujas) lista.push({ x: x0 + b.dx, y: this.sup + b.dy + 0.0015 * Math.sin(this.t * 1.3 + b.fase), r: b.r, fase: 0, col: [0.82, 0.93, 0.95], a: n.a * 0.9, k: 1 });
    }
    if (lista.length) this._pintor.pintar(lista, vista.vp[2], vista.vp[3], this.aspect, vista.vp);
  }

  // ------------------------------------------------------------------ tocar
  /** Lo que hay bajo el punto (pantalla-mundo): {id} de una criatura, {huevo: id} o null. */
  bajo(wx, wy) {
    const d = this.tocar(wx, wy);
    if (d && d._r && !d._r.sale) return { id: d.id, d };
    const x = wx + this.camX - this.aspect / 2;
    let mejor = null;
    for (const [id, h] of this.huevos) {
      const q = Math.hypot(x - h.x, wy - h.y);
      if (q < Math.max(h.r * 2.2, 0.012) && (!mejor || q < mejor.q)) mejor = { huevo: id, q };
    }
    return mejor;
  }

  elegir(id) { this.sel = id ? this.vivos.get(id)?.d || null : null; return !!this.sel; }

  /** Recuento para la interfaz y las pruebas. */
  estado() {
    const vivos = [...this.vivos.values()];
    return { tanque: this.id, nadando: vivos.filter((r) => !r.sale).length, saliendo: vivos.filter((r) => r.sale).length,
      huevos: this.huevos.size, nidos: [...this.nidos.values()].map((n) => n.sitio), enCola: this.cola.length, sinDibujo: this.sinDibujo.size, mallas: this.especies.length };
  }
}
