// El Océano como lugar: su escena (el tanque «OC» del catálogo de escenas) con las últimas llegadas nadando, y a un
// lado la lista de lo que ha llegado, con «Replicar». El océano no es un tanque del núcleo: aquí se arma una vista con
// la misma forma que `S.vistaTanque` a partir de `partida.oceano.llegadas`, y el TanqueVivo la dibuja como cualquier otra.
import J, { aviso, contar } from "./estado.js";
import * as P from "./partida.js";
import * as M from "../../motor/dist/index.js";
import { abrirPanel, cerrarPanel } from "./paneles.js";
import { el, fmtCm, relojDe, nombreTanque } from "./ui.js";

const { S, E } = P;
/** Cuántas de las últimas llegadas nadan en la escena (las más recientes que conservan su genoma). */
export const OCEANO_NADAN = 24;
const MOTIVO = { "crías no elegidas": "cría que no cabía", "fin de vida": "terminó su vida en el tanque", soltada: "la soltaste tú" };

const claveDe = (l) => `oc:${l.t}:${l.entrada}:${l.tanque}:${l.motivo}`;
const DIB = new WeakMap();
/** Lo que hay que dibujar de una llegada: {dibujo, ficha | genotipo, cm} o null. */
function dibujoDe(l) {
  let d = DIB.get(l.genoma);
  if (d === undefined) {
    try {
      const r = S.dibujableTodo(l.genoma, l.tanque);
      const cm = M.genATamano(S.fenotipoEn(l.genoma, l.tanque).rasgos[2].valor);
      d = r.ficha || r.genotipo ? { dibujo: r.ficha ? "pez" : "montaje", ficha: r.ficha || null, genotipo: r.genotipo, cm } : null;
    } catch (e) { console.error(e); d = null; }
    DIB.set(l.genoma, d);
  }
  return d;
}

/** Las llegadas que nadan ahora en la escena, de la más reciente a la más antigua: [{l, idx, clave, d}]. */
export function nadando() {
  const out = [], vistas = new Set();
  const L = E.p.oceano.llegadas;
  for (let idx = L.length - 1; idx >= 0 && out.length < OCEANO_NADAN; idx--) {
    const l = L[idx];
    if (!l.genoma) continue;
    const clave = claveDe(l);
    if (vistas.has(clave)) continue;
    const d = dibujoDe(l);
    if (!d) continue;
    vistas.add(clave);
    out.push({ l, idx, clave, d });
  }
  return out;
}

/** Vista del océano con la forma de `S.vistaTanque` (lo que TanqueVivo.sincronizar necesita). */
export function vistaOceano() {
  const N = nadando();
  return {
    id: "OC", nombre: "Océano", t: E.p.reloj.t, puestas: [], residentes: N.length, capacidad: OCEANO_NADAN, criasPendientes: 0,
    individuos: N.map(({ l, clave, d }) => ({
      id: clave, dibujo: d.dibujo, ficha: d.ficha ? { ...d.ficha, id: clave } : null, genotipo: d.genotipo, cm: d.cm, talla: 1, etapa: "adulto",
      nombre: l.propio || l.nombre, plano: d.genotipo?.plano || "pez", estado: "residente", semilla: l.genoma.semilla,
    })),
  };
}

function replicar(idx, l) {
  const r = S.replicar(E.p, { llegada: idx }, E.tanque);
  if (!r.ok) { aviso(r.motivo, "mal"); return; }
  E.sucia = true; J.sincronizar = true;
  contar(`Vuelve del océano: una réplica de ${l.nombre} nace en ${nombreTanque(E.tanque)}.`);
  aviso(`Réplica de ${l.nombre} en ${nombreTanque(E.tanque)}.`, "bien");
}

let elegida = null;
/** Panel del océano: la llegada elegida (si hay) y la lista de lo último que ha llegado. */
export function panelOceano(clave = elegida) {
  elegida = clave;
  const O = E.p.oceano, C = E.p.catalogo.entradas, N = nadando();
  const sel = N.find((x) => x.clave === clave) || null;
  J.tq.elegir(sel ? sel.clave : null);
  const cuerpo = el("div", { class: "ficha oceano-panel" });
  const pon = (...xs) => cuerpo.append(...xs.filter(Boolean));   // (append convierte un null en el texto «null»)
  if (sel) {
    const { l, idx, d } = sel;
    pon(el("div", { class: "retrato" }, J.retratos.cv),
      el("h2", { class: "nombre-criatura" }, l.propio || l.nombre),
      l.propio ? el("p", { class: "cientifico" }, l.nombre) : null,
      el("p", {}, el("span", { class: "marca" }, nombreTanque(l.tanque, M.tanqueDoc(l.tanque)?.nombre)), " ", el("span", { class: "marca" }, "Generación " + l.generacion), " ", el("span", { class: "marca" }, fmtCm(d.cm))),
      el("p", { class: "ficha-estado" }, `Llegó el ${relojDe(l.t).texto.toLowerCase()}: ${MOTIVO[l.motivo] || l.motivo}` + (l.n > 1 ? `, con ${l.n - 1} más como ella.` : ".")),
      el("div", { class: "fila" }, el("button", { class: "boton primario", onclick: () => replicar(idx, l) }, `Replicar en ${nombreTanque(E.tanque)}`),
        C[l.entrada] ? el("button", { class: "boton suave", onclick: () => J.abrirHoja("catalogo", { tanque: C[l.entrada].tanque, entrada: l.entrada }) }, "Ver en el catálogo") : null),
      el("p", { class: "nota" }, "Una réplica nace de nuevo, como cría, con los mismos genes."));
  } else {
    pon(el("h2", { class: "nombre-criatura" }, "Océano"),
      el("p", { class: "ficha-estado" }, `${O.total.toLocaleString("es")} ${O.total === 1 ? "criatura ha llegado" : "criaturas han llegado"} hasta aquí.`),
      el("p", { class: "nota" }, N.length
        ? `Nadan a la vista las ${N.length === 1 ? "última" : N.length + " últimas"} que llegaron. Toca una para saber de dónde viene o para traer una réplica a ${nombreTanque(E.tanque)}.`
        : "Aquí llega lo que termina su vida en un tanque, las crías que no caben y lo que sueltas. Nada se pierde."));
  }
  const filas = O.llegadas.map((l, idx) => ({ l, idx })).reverse().slice(0, 60).map(({ l, idx }) => {
    const lienzo = el("canvas", { class: "mini" }), d = l.genoma ? dibujoDe(l) : null, clave = claveDe(l);
    if (d) J.retratos.pedir(`o:${clave}`, d, lienzo);
    const nada = N.some((x) => x.clave === clave);
    return el("div", { class: "oceano-fila" + (clave === elegida ? " elegida" : "") },
      el(nada ? "button" : "div", { class: "oceano-quien", title: nada ? "Verla en el océano" : null, onclick: nada ? () => panelOceano(clave) : null },
        d ? lienzo : el("div", { class: "mini hueco" }, "~"),
        el("div", { class: "oceano-txt" }, el("b", {}, (l.propio ? `${l.propio} · ` : "") + l.nombre + (l.n > 1 ? ` ×${l.n}` : "")),
          el("span", {}, `${MOTIVO[l.motivo] || l.motivo} · ${nombreTanque(l.tanque)} · ${relojDe(l.t).texto}`))),
      l.genoma ? el("button", { class: "boton", onclick: () => replicar(idx, l) }, "Replicar") : null);
  });
  const mas = Object.values(C).filter((e) => e.contadores.oceano > 0).sort((a, b) => b.contadores.oceano - a.contadores.oceano).slice(0, 8);
  pon(el("h3", { class: "eti" }, sel ? "Otras llegadas" : "Últimas llegadas"),
    filas.length ? el("div", { class: "oceano" }, filas) : el("p", { class: "vacio" }, "El océano está en calma. Todavía no ha llegado nadie."),
    mas.length ? el("h3", { class: "eti" }, "Las que más han llegado") : null,
    mas.length ? el("div", { class: "lista" }, mas.map((e) => el("div", {}, el("span", { class: "que" }, e.nombre), el("span", { class: "donde" }, `${e.contadores.oceano.toLocaleString("es")}`)))) : null,
    el("button", { class: "boton suave volver-tanque", onclick: () => J.irATanque() }, `← Volver a ${nombreTanque(E.tanque)}`));
  // (abrir un panel cierra el anterior, que suelta el retrato y la elegida: por eso se ponen después)
  abrirPanel(cuerpo, { clase: "panel-ficha", alCerrar: () => { J.retratos.ponerRetrato(null); if (J.lugar === "oceano") J.tq.elegir(null); } });
  J.retratos.ponerRetrato(sel ? sel.d : null);
  J.tq.elegir(sel ? sel.clave : null);
}
export const olvidarElegida = () => { elegida = null; };
