// Retratos y miniaturas: criaturas sueltas dibujadas fuera del tanque (ficha, puesta, catálogo, océano).
// Usa un segundo contexto WebGL con el mismo dibujo del Laboratorio, para no tocar el lienzo del acuario.
// Un solo lienzo sirve para las dos cosas: las miniaturas se pintan en una esquina, se copian a su lienzo 2D y se
// guardan; después se pinta encima el retrato animado, que es lo único que se ve.
import { GL } from "../../../lab/js/gl.js";
import { buildFish, buildMontaje } from "../../../lab/js/montaje.js";
import * as GN from "../../../lab/js/genes.js";
import { montar } from "../../../lab/js/planos.js";
import { encuadre } from "../../../lab/js/tanque.js";

const MW = 320, MH = 200;        // tamaño de una miniatura (px)
const MAX_GUARDADAS = 260;

export class Retratos {
  /** K: el Kit de planos del Laboratorio (para lo que no es pez). */
  constructor(cat, K, aviso = () => {}) {
    this.cat = cat;
    this.K = K;
    this.cv = document.createElement("canvas");
    this.cv.width = 760; this.cv.height = 440;
    this.cv.className = "retrato-lienzo";
    this.glw = new GL(this.cv, aviso);
    this.cola = [];              // [{clave, ficha, lienzos: Set, escena, intentos}]
    this.guardadas = new Map();  // clave -> lienzo 2D ya pintado
    this.retrato = null;         // {escena, fase}
    this.t = 0;
    this.luz = [-0.35, 0.6, 0.72];
  }

  /** Escena dibujable de una criatura: {ficha} de pez o {genotipo} de forma (lo que da el núcleo en `vistaIndividuo`
   *  y en `dibujableTodo`), o una ficha suelta del catálogo. null si no se puede. */
  construir(x) {
    const cat = this.cat;
    try {
      if (!x) return null;
      if (x.genotipo) { const m = montar(this.K, x.genotipo, null, "retrato"); return buildMontaje(this.glw, cat, { ...m, id: m.cuerpo_de }); }
      const ficha = "ficha" in x && !x.cuerpo && !x.montaje ? x.ficha : x;
      if (!ficha) return null;
      if (ficha.cuerpo && !ficha.montaje) { const G = GN.fromFicha(cat, ficha, null); return buildFish(this.glw, cat, GN.toSpec(cat, G), GN.resolveLook(G, cat)); }
      if (ficha.montaje && cat.montajes[ficha.montaje]) return buildMontaje(this.glw, cat, GN.montajeDeFicha(cat.montajes[ficha.montaje], ficha, null));
    } catch (e) { console.error(e); }
    return null;
  }

  /** Pinta en `lienzo` (un <canvas>) la miniatura de una ficha. Si no está hecha, se pone a la cola y llega luego. */
  pedir(clave, ficha, lienzo) {
    lienzo.width = MW; lienzo.height = MH;
    lienzo.dataset.clave = clave;
    const g = this.guardadas.get(clave);
    if (g) { lienzo.getContext("2d").drawImage(g, 0, 0); lienzo.classList.add("lista"); return; }
    let q = this.cola.find((x) => x.clave === clave);
    if (!q) { q = { clave, ficha, lienzos: new Set(), escena: undefined, intentos: 0 }; this.cola.push(q); }
    q.lienzos.add(lienzo);
  }

  /** Criatura grande y animada del lienzo (this.cv); null la quita. */
  ponerRetrato(ficha) {
    this.retrato?.escena?.dispose?.();
    // hasta que no estén todas sus texturas no se enseña (si no, se verían solo las aletas, que no llevan textura)
    this.retrato = ficha ? { escena: this.construir(ficha), fase: 0, lista: false, cuadros: 0 } : null;
    this.cv.classList.add("esperando");
    return !!this.retrato?.escena;
  }

  _camara(b, W, H, margen) { return encuadre(b, W, H, margen); }

  _miniatura(q) {
    const glw = this.glw, H = this.cv.height;
    if (q.escena === undefined) q.escena = this.construir(q.ficha);
    const rect = [0, 0, MW, MH];
    glw.gl.enable(glw.gl.SCISSOR_TEST);
    glw.drawBg(rect, 3.1, this.luz, 0, null);
    let pend = 0;
    if (q.escena) pend = glw.drawScene(q.escena, rect, this._camara(q.escena.bounds, MW, MH, 1.25), { phase: 0.9, ampMul: 0.6, light: this.luz, raw: 0, t: 1 });
    if (pend > 0 && ++q.intentos < 600) return false;     // faltan texturas: otro cuadro
    const c = document.createElement("canvas");
    c.width = MW; c.height = MH;
    c.getContext("2d").drawImage(this.cv, 0, H - MH, MW, MH, 0, 0, MW, MH);
    this.guardadas.set(q.clave, c);
    if (this.guardadas.size > MAX_GUARDADAS) this.guardadas.delete(this.guardadas.keys().next().value);
    for (const l of q.lienzos) if (l.dataset.clave === q.clave && l.isConnected) { l.getContext("2d").drawImage(c, 0, 0); l.classList.add("lista"); }
    q.escena?.dispose?.();
    return true;
  }

  /** Un cuadro: unas pocas miniaturas de la cola y, encima, el retrato. Devuelve si ha dibujado algo. */
  cuadro(dt) {
    this.t += dt;
    const glw = this.glw, g = glw.gl;
    if (!this.cola.length && !this.retrato) return false;
    glw.t = this.t;
    const t0 = performance.now();
    while (this.cola.length && performance.now() - t0 < 6) {
      const q = this.cola[0];
      if ([...q.lienzos].every((l) => !l.isConnected)) { q.escena?.dispose?.(); this.cola.shift(); continue; }   // ya nadie la espera
      if (this._miniatura(q)) this.cola.shift();
      else { this.cola.push(this.cola.shift()); break; }   // esperando texturas: que pase la siguiente
    }
    const W = this.cv.width, H = this.cv.height, R = this.retrato;
    g.enable(g.SCISSOR_TEST);
    glw.drawBg([0, 0, W, H], this.t, this.luz, 0.6, null);
    if (R?.escena) {
      R.fase += dt * Math.PI * 2 * 1.1;
      const pend = glw.drawScene(R.escena, [0, 0, W, H], this._camara(R.escena.bounds, W, H, 1.45), { phase: R.fase, ampMul: 1, light: this.luz, raw: 0 });
      // lista cuando un cuadro entero se ha pintado sin texturas pendientes (o tras 20 s, por si alguna no llega nunca)
      if (!R.lista && (pend + glw.loading + glw.queue.length === 0 ? ++R.cuadros >= 2 : (R.cuadros = 0, (R.espera = (R.espera || 0) + dt) > 20))) {
        R.lista = true;
        this.cv.classList.remove("esperando");
      }
    }
    return true;
  }

  /** Olvida las miniaturas (al cambiar de partida). */
  vaciar() {
    for (const q of this.cola) q.escena?.dispose?.();
    this.cola = [];
    this.guardadas.clear();
    this.ponerRetrato(null);
  }

  get pendientes() { return this.cola.length; }
}
