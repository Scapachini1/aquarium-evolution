// Cría: elegir pareja a mano y decidir qué crías de una puesta se quedan. Las reglas son del núcleo (forzarCruce,
// elegirCria, decidirAhora); aquí solo se enseñan y se piden.
import J, { aviso, contar } from "./estado.js";
import * as P from "./partida.js";
import * as M from "../../motor/dist/index.js";
import { abrirPanel, cerrarPanel } from "./paneles.js";
import { abrirFicha, tipoDe } from "./ficha.js";
import { $, el, fmtDuracion, fmtCm, SEXO_SIG, SEXO_TXT, ETAPA_TXT } from "./ui.js";

const { S, E } = P;
const nombreDe = (i) => E.p.catalogo.entradas[i.entrada]?.nombre || "Criatura";
const fichaDe = (i) => S.vistaIndividuo(E.p, i);   // trae `ficha` (pez) o `genotipo` (lo demás)

function carta(i, { sub = null, pie = null, onclick = null, clase = "" } = {}) {
  const lienzo = el("canvas", { class: "mini" });
  J.retratos.pedir("i:" + i.id, fichaDe(i), lienzo);
  return el(onclick ? "button" : "div", { class: "carta " + clase, onclick },
    lienzo,
    el("span", { class: "carta-n" }, `${SEXO_SIG[i.genoma.sexo] || ""} ${nombreDe(i)}`),
    sub ? el("span", { class: "carta-s" }, sub) : null, pie);
}

// ------------------------------------------------------------------ elegir pareja
let modo = null;   // {a} mientras se elige pareja
export const eligiendoPareja = () => modo?.a || null;

export function cruzar(a, b) {
  const r = S.forzarCruce(E.p, a, b);
  if (!r.ok) { aviso(r.motivo, "mal"); return false; }
  E.sucia = true; J.sincronizar = true;
  const A = E.p.individuos[a], B = b ? E.p.individuos[b] : null;
  contar(B ? `${nombreDe(A)} y ${nombreDe(B)} han criado: puesta de ${E.p.puestas[r.puesta].total}.` : `${nombreDe(A)} ha criado sola: puesta de ${E.p.puestas[r.puesta].total}.`);
  modo = null;
  abrirPuesta(r.puesta);
  return true;
}

export function elegirPareja(a) {
  const A = E.p.individuos[a];
  if (!A) return;
  const todas = S.individuosDe(E.p, A.tanque).filter((x) => x.id !== a && x.puesta == null);
  const si = [], no = [];
  for (const B of todas) {
    if (!B.adulto) { no.push([B, "aún no es adulta"]); continue; }
    const c = M.compatibles(A.genoma, B.genoma, A.tanque);
    (c.ok ? si : no).push([B, c.ok ? null : (c.motivo || "no son compatibles")]);
  }
  const cuerpo = el("div", { class: "ficha cria" },
    el("h2", { class: "nombre-criatura" }, "Pareja para " + nombreDe(A)),
    el("p", { class: "nota" }, `${SEXO_TXT[A.genoma.sexo] || ""}. Elige aquí o toca una criatura en el tanque.`));
  if (!A.adulto || A.puesta != null) {
    cuerpo.append(el("p", { class: "vacio" }, `${nombreDe(A)} aún no es adulta. Vuelve cuando haya crecido.`));
  } else {
    if (A.d.sistema === "partenogenesis") cuerpo.append(el("button", { class: "boton primario", onclick: () => cruzar(a, null) }, "Que críe sola"));
    cuerpo.append(si.length
      ? el("div", { class: "cartas" }, si.map(([B]) => carta(B, { sub: tipoDe(B.entrada).texto, onclick: () => cruzar(a, B.id) })))
      : el("p", { class: "vacio" }, "Ahora mismo no hay en el tanque ninguna adulta con la que pueda criar."));
    if (no.length) cuerpo.append(el("details", { class: "crom" }, el("summary", {}, el("span", { class: "crom-t" }, "No pueden criar con ella"), el("span", { class: "crom-c" }, String(no.length))),
      el("ul", { class: "motivos" }, no.map(([B, m]) => el("li", {}, el("b", {}, `${SEXO_SIG[B.genoma.sexo] || ""} ${nombreDe(B)}`), " · " + m))))) ;
  }
  cuerpo.append(el("button", { class: "boton suave", onclick: () => abrirFicha(a) }, "← Volver a su ficha"));
  modo = { a };
  J.tq.elegir(a);
  abrirPanel(cuerpo, { clase: "panel-ficha ancho", alCerrar: () => { if (modo?.a === a) { modo = null; J.tq.elegir(null); } } });
  J.tq.elegir(a);
}

// ------------------------------------------------------------------ la puesta
let puestaAbierta = null;
export function abrirPuesta(id) {
  const pu = E.p.puestas[id];
  if (!pu) return false;
  if (pu.tanque !== E.tanque) J.abrirTanque(pu.tanque);
  const cuerpo = el("div", { class: "ficha cria" });
  let verTodas = false;
  const pinta = () => {
    const pq = E.p.puestas[id];
    if (!pq) { cerrarPanel(); return; }
    const crias = pq.crias.map((c) => E.p.individuos[c]).filter(Boolean);
    const libres = S.libres(E.p, pq.tanque), elegidas = crias.filter((c) => c.elegida === true).length;
    const rep = S.repartoDePuesta(E.p, id);
    const [pa, pb] = pq.padres.map((x) => (x ? E.p.individuos[x] : null));
    // quien ya migró sigue teniendo nombre: lo guarda la genealogía de la partida
    const ida = (pid) => { const g = pid ? E.genea[pid] : null; return g ? `${SEXO_SIG[g.s] || ""} ${g.x || g.n}`.trim() + " (ya migró)" : "una que ya migró"; };
    const quien = (x, idx) => x ? el("button", { class: "pariente vive", onclick: () => abrirFicha(x.id) }, `${SEXO_SIG[x.genoma.sexo] || ""} ${x.nombre || nombreDe(x)}`) : el("span", { class: "pariente" }, idx === 1 && !pq.padres[1] ? "" : ida(pq.padres[idx]));
    const falta = pq.decide - E.p.reloj.t;
    const total = crias.length + (pq.sinMaterializar || 0);
    // cuántas se quedarán si no eliges: las de relevo de su especie y, como mucho, el tope (una puesta no llena el tanque)
    const sola = libres <= 0 ? "El tanque está lleno: irán todas al océano, salvo que sueltes antes a otra."
      : rep && rep.tope < libres ? `Hay ${libres} ${libres === 1 ? "sitio libre" : "sitios libres"}. Si no eliges, el acuario se queda con pocas (la pareja que releva a sus mayores y hasta ${rep.tope} más, las más distintas) y deja sitio a las demás especies. Tú puedes elegir hasta ${libres}.`
      : `Hay sitio para ${libres} de las ${total}. Si no eliges, se quedan las más distintas entre sí. El resto irá al océano.`;
    // primero las que traen algo nuevo (otra forma que la de su madre); las iguales a sus padres, plegadas
    const nuevaForma = (c) => c.entrada !== pq.entradaMadre;
    const distintas = crias.filter((c) => nuevaForma(c) || c.elegida != null), iguales = crias.filter((c) => !(nuevaForma(c) || c.elegida != null));
    const cartaDe = (c) => {
      const t = tipoDe(c.entrada), V = J.vista?.individuos.find((x) => x.id === c.id);
      const pon = (v) => () => { const r = S.elegirCria(E.p, c.id, c.elegida === v ? null : v); if (!r.ok) aviso(r.motivo, "mal"); E.sucia = true; pinta(); };
      const mut = (c.mutados || []).length;
      return carta(c, {
        clase: c.elegida === true ? "queda" : c.elegida === false ? "va" : "",
        sub: [(t.clase ? t.texto.split(" · ")[0] : "") || (V ? ETAPA_TXT[V.etapa] : ""), mut ? `${mut} ${mut === 1 ? "gen cambiado" : "genes cambiados"}` : ""].filter(Boolean).join(" · "),
        pie: el("span", { class: "carta-b" },
          el("button", { class: "boton" + (c.elegida === true ? " activo" : ""), "aria-pressed": String(c.elegida === true), onclick: pon(true) }, "Se queda"),
          el("button", { class: "boton" + (c.elegida === false ? " activo" : ""), "aria-pressed": String(c.elegida === false), onclick: pon(false) }, "Al océano"),
          el("button", { class: "boton suave", title: "Ver su ficha y sus genes", onclick: () => abrirFicha(c.id) }, "Genes")),
      });
    };
    const nombreMadre = E.p.catalogo.entradas[pq.entradaMadre]?.nombre || "sus padres";
    const muestra = (l) => { const vistos = new Set(), out = []; for (const c of l) if (!vistos.has(c.genoma.sexo)) { vistos.add(c.genoma.sexo); out.push(c); } return out; };
    cuerpo.replaceChildren(...[
      el("h2", { class: "nombre-criatura" }, `Puesta de ${pq.total}`),
      el("p", {}, quien(pa, 0), pq.padres[1] ? " × " : " cría sola", pq.padres[1] ? quien(pb, 1) : null),
      el("p", { class: "ficha-estado" }, sola),
      el("p", { class: "nota" }, `Se decide sola en ${fmtDuracion(falta)}, cuando la primera sea joven.`),
      pq.sinMaterializar ? el("p", { class: "nota" }, `${pq.sinMaterializar} más nacieron mientras no estabas y ya van camino del océano.`) : null,
      el("p", { class: "cuenta-elegidas" + (elegidas > libres ? " pasa" : "") }, elegidas ? `Has elegido ${elegidas} de ${libres} ${libres === 1 ? "sitio" : "sitios"}.` + (elegidas > libres ? " Sobran: las últimas irán al océano." : "") : "Aún no has elegido ninguna."),
      distintas.length ? el("h4", { class: "eti grupo" }, iguales.length ? `Con algo distinto · ${distintas.length}` : `Las ${distintas.length}`) : null,
      distintas.length ? el("div", { class: "cartas" }, distintas.map(cartaDe)) : null,
      iguales.length ? el("h4", { class: "eti grupo" }, `Como ${nombreMadre} · ${iguales.length}`) : null,
      // de las iguales a sus padres basta ver una de cada sexo; las demás, al pedirlas
      iguales.length ? el("div", { class: "cartas" }, (verTodas ? iguales : muestra(iguales)).map(cartaDe)) : null,
      iguales.length > muestra(iguales).length && !verTodas ? el("button", { class: "boton suave ver-mas", onclick: () => { verTodas = true; pinta(); } }, `Ver las otras ${iguales.length - muestra(iguales).length}, iguales a estas`) : null,
      el("div", { class: "fila" }, el("button", { class: "boton primario", onclick: () => {
        const r = S.decidirAhora(E.p, id);
        if (!r.ok) { aviso(r.motivo, "mal"); return; }
        E.sucia = true; J.sincronizar = true;
        contar(`Se quedan ${r.quedan.length} ${r.quedan.length === 1 ? "cría" : "crías"}` + (r.alOceano ? ` y ${r.alOceano} van al océano.` : "."));
        cerrarPanel();
      } }, "Decidir ahora"))].filter(Boolean));
  };
  pinta();
  const oyente = () => { if (!E.p.puestas[id]) { if (puestaAbierta === id) cerrarPanel(); } };
  J.oyentes.add(oyente);
  puestaAbierta = id;
  abrirPanel(cuerpo, { clase: "panel-ficha ancho", alCerrar: () => { J.oyentes.delete(oyente); if (puestaAbierta === id) puestaAbierta = null; } });
  return true;
}

/** Aviso discreto de puesta pendiente junto al rótulo del tanque. */
export function pintarAvisoPuesta() {
  const b = $("#aviso-puesta"), pus = J.vista?.puestas || [];
  if (!pus.length) { b.hidden = true; return; }
  const pu = pus[0];
  b.hidden = false;
  b.textContent = (pus.length > 1 ? `${pus.length} puestas · ` : `Puesta de ${pu.total} · `) + `elige crías`;
  b.title = `Elegir qué crías se quedan. Si no, se decide sola en ${fmtDuracion(pu.decide - J.vista.t)}.`;
  b.onclick = () => abrirPuesta(pu.id);
}
