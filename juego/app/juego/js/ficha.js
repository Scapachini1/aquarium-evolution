// Ficha de criatura: quién es, de dónde viene y qué genes lleva (lo que se ve, lo que lleva oculto y lo latente).
import J, { aviso, contar } from "./estado.js";
import * as P from "./partida.js";
import * as M from "../../motor/dist/index.js";
import { abrirPanel, cerrarPanel, dialogo } from "./paneles.js";
import { ventanaExportar } from "./genoma.js";
import { $, el, fmtCm, fmtDuracion, SEXO_TXT, SEXO_SIG, ETAPA_TXT, nombreTanque } from "./ui.js";

const { S, E } = P;

// ------------------------------------------------------------------ genes en palabras
const MOTIVO = {
  fantasia: "solo se ve en un tanque de fantasía",
  grupo: "las criaturas de su grupo no lo muestran en este tanque",
  sexo: "solo se ve en el otro sexo",
  plano: "su cuerpo no tiene dónde mostrarlo",
};

/** Valor de un gen en texto: alelo, tamaño, tono o porcentaje. */
export function textoValor(n, v) {
  const g = M.GENES[n];
  if (v == null) return "—";
  if (Array.isArray(v)) return v.join(" + ");
  if (g?.tipo === "C" || typeof v === "number") {
    if (n === 2) return fmtCm(M.genATamano(+v));
    if (g?.circular) return Math.round(+v * 360) + "°";
    return Math.round(+v * 100) + " %";
  }
  return String(v);
}
/** Una de las dos copias de un gen, en texto. */
export function textoCopia(n, c) {
  if (typeof c === "number") return textoValor(n, c);
  try { return M.leerCopia(c).map((p) => p.alelo).filter((a, i, l) => l.indexOf(a) === i).join(" + "); } catch { return String(c); }
}
function textoRasgo(n, r) {
  if (r.partes?.length) {
    const t = r.partes.map((p) => p.parte?.alelo).filter(Boolean);
    if (t.length) return [...new Set(t)].join(" + ");
  }
  return textoValor(n, r.valor);
}

/** Lo que hay que saber de los genes de un genoma en un tanque: por cromosoma, y los resúmenes de oculto y latente. */
export function leerGenes(genoma, tanque, mutados = []) {
  const F = S.fenotipoEn(genoma, tanque);
  const mut = new Set(mutados || []);
  const croms = M.CROMOSOMAS.map((nums, c) => ({
    n: c + 1, nombre: M.TABLA.cromosomas[c]?.nombre || "Cromosoma " + (c + 1),
    genes: nums.map((n) => {
      const r = F.rasgos[n], g = M.GENES[n];
      return {
        n, nombre: g.nombre, continuo: g.tipo === "C", tono: !!g.circular && typeof r.valor === "number" ? r.valor : null,
        valor: textoRasgo(n, r), estado: r.estado, oculto: r.oculto || null,
        latente: r.estado === "latente" ? (r.latente != null ? textoValor(n, r.latente) : textoRasgo(n, r)) : null, motivo: r.motivoLatente || null,
        copias: r.copias.map((c) => textoCopia(n, c)), distintas: r.heterocigoto, muto: mut.has(n),
        fraccion: g.tipo === "C" && typeof r.valor === "number" ? r.valor : null,
      };
    }),
  }));
  const todos = croms.flatMap((c) => c.genes);
  return {
    F, croms,
    ocultos: todos.filter((g) => g.estado === "portadora" && g.oculto),
    latentes: todos.filter((g) => g.estado === "latente"),
    mutados: todos.filter((g) => g.muto),
  };
}

function filaGen(g) {
  const cls = "gen " + (g.estado === "latente" ? "latente" : g.estado === "portadora" ? "oculto" : g.estado === "atavismo" ? "atavismo" : "") + (g.muto ? " muto" : "");
  const titulo = `Gen ${g.n}. Una copia: ${g.copias[0]} · la otra: ${g.copias[1]}` + (g.muto ? " · cambió al nacer (mutación)" : "");
  let valor;
  if (g.estado === "latente") valor = el("span", { class: "gen-v" }, String(g.latente ?? "—"));
  else if (g.tono != null) valor = el("span", { class: "gen-v" }, el("i", { class: "tono", style: { background: `hsl(${Math.round(g.tono * 360)} 70% 55%)` } }), g.valor);
  else if (g.fraccion != null && g.n !== 2) valor = el("span", { class: "gen-v" }, el("i", { class: "barra" }, el("b", { style: { width: Math.round(g.fraccion * 100) + "%" } })), g.valor);
  else valor = el("span", { class: "gen-v" }, g.valor);
  return el("div", { class: cls, title: titulo },
    el("span", { class: "gen-n" }, g.nombre, g.muto ? el("em", { class: "punto rosa", title: "Cambió al nacer" }) : null),
    valor,
    g.estado === "portadora" && g.oculto ? el("span", { class: "gen-x" }, "lleva oculto: " + g.oculto) : null,
    g.estado === "latente" ? el("span", { class: "gen-x" }, "latente: " + (MOTIVO[g.motivo] || "no se ve aquí")) : null,
    g.estado === "atavismo" ? el("span", { class: "gen-x" }, "rasgo antiguo que ha vuelto") : null);
}

/** Bloque de genes por cromosoma (lo usan la ficha de criatura y la del catálogo). */
export function bloqueGenes(genoma, tanque, mutados = []) {
  const G = leerGenes(genoma, tanque, mutados);
  const lista = (gs, f) => gs.map((g) => el("li", {}, el("b", {}, g.nombre + ": "), f(g)));
  // de lo latente, arriba solo lo que diría algo si se viera (no un «ninguna» ni un 0 de un cuerpo que no lo usa)
  const conAlgo = G.latentes.filter((g) => !/^(0( %)?|—|ningun[oa]|liso|normal(es)?)$/i.test(String(g.latente)));
  const resumen = el("div", { class: "genes-resumen" },
    el("div", { class: "caja ambar" }, el("h4", {}, `Lleva oculto · ${G.ocultos.length}`),
      G.ocultos.length ? el("ul", {}, lista(G.ocultos, (g) => `${g.oculto} (se ve ${g.valor})`))
        : el("p", {}, "Nada: lo que se ve es todo lo que hay.")),
    el("div", { class: "caja" }, el("h4", {}, `Latente · ${G.latentes.length}`),
      G.latentes.length ? el("ul", {}, lista(conAlgo.slice(0, 8), (g) => `${g.latente} · ${MOTIVO[g.motivo] || "no se ve aquí"}`),
        G.latentes.length > Math.min(8, conAlgo.length) ? el("li", { class: "nota" }, conAlgo.length ? `y ${G.latentes.length - Math.min(8, conAlgo.length)} más que su cuerpo no muestra` : "Genes que su cuerpo no tiene dónde mostrar. Los lleva y los hereda.") : null)
        : el("p", {}, "Nada dormido.")),
    G.mutados.length ? el("div", { class: "caja rosa" }, el("h4", {}, `Cambió al nacer · ${G.mutados.length}`),
      el("p", {}, G.mutados.slice(0, 6).map((g) => g.nombre).join(", ") + (G.mutados.length > 6 ? "…" : ""))) : null);
  const croms = G.croms.map((c) => {
    const o = c.genes.filter((g) => g.estado === "portadora" && g.oculto).length, l = c.genes.filter((g) => g.estado === "latente").length, m = c.genes.filter((g) => g.muto).length;
    return el("details", { class: "crom" },
      el("summary", {}, el("span", { class: "crom-n" }, c.n), el("span", { class: "crom-t" }, c.nombre),
        el("span", { class: "crom-c" }, `${c.genes.length} genes`, o ? el("i", { class: "punto ambar", title: o + " con algo oculto" }) : null,
          l ? el("i", { class: "punto hueco", title: l + " latentes" }) : null, m ? el("i", { class: "punto rosa", title: m + " cambiaron al nacer" }) : null)),
      c.genes.map(filaGen));
  });
  return el("div", { class: "genes" },
    el("p", { class: "nota" }, "Cada gen tiene dos copias, una de cada progenitor. Pasa el cursor por un gen para verlas."),
    resumen,
    el("div", { class: "leyenda" }, el("span", {}, el("i", { class: "punto menta" }), "se ve"), el("span", {}, el("i", { class: "punto ambar" }), "lleva oculto"),
      el("span", {}, el("i", { class: "punto hueco" }), "latente"), el("span", {}, el("i", { class: "punto rosa" }), "cambió al nacer")),
    croms);
}

// ------------------------------------------------------------------ quién es
export function tipoDe(entrada) {
  const C = E.p.catalogo.entradas, e = C[entrada];
  if (!e) return { texto: "Sin clasificar", clase: "" };
  if (e.tipo === "especie_base") return { texto: "Especie base", clase: "" };
  if (e.tipo === "especie_nueva") return { texto: `Especie nueva · n.º ${e.numero ?? "—"}`, clase: "ambar" };
  if (e.tipo === "en_prueba") return { texto: `En prueba · ${e.generacionesEstables ?? 0} de 3 generaciones`, clase: "rosa" };
  return { texto: "Variante" + (C[e.madre] ? " de " + C[e.madre].nombre : ""), clase: "menta" };
}

// ------------------------------------------------------------------ familia: el árbol de linaje entero
/** Lo que se sabe de un individuo, viva o no: de la partida si sigue en un tanque, de la genealogía si ya se fue. */
function quien(id) {
  const i = E.p.individuos[id], g = E.genea[id];
  if (!i && !g) return null;
  const nombreForma = i ? E.p.catalogo.entradas[i.entrada]?.nombre || g?.n || "" : g.n;
  return { id, vive: !!i, sexo: i ? i.genoma.sexo : g.s, propio: i ? i.nombre || null : g.x || null, forma: nombreForma, padres: (i ? i.padres : g.p) || [], tanque: i ? i.tanque : g.q };
}
function etiqueta(q, clase = "") {
  const texto = [el("span", { class: "sx" }, SEXO_SIG[q.sexo] || ""), " ", q.propio ? el("b", {}, q.propio) : null, q.propio ? el("span", { class: "de" }, " · " + q.forma) : q.forma];
  return el(q.vive ? "button" : "span", { class: "pariente " + (q.vive ? "vive " : "") + clase, title: q.vive ? `Vive en ${nombreTanque(q.tanque)}: abrir su ficha` : "Ya no está en los tanques",
    onclick: q.vive ? () => abrirFicha(q.id) : null }, texto);
}

/** Antepasados, hasta donde llegue la memoria del acuario. Los cuatro primeros niveles, a la vista; el resto, plegado. */
function antepasados(id, nivel = 1, vistos = new Set()) {
  const q = quien(id);
  const padres = (q?.padres || []);
  if (!padres.some(Boolean)) return null;
  return el("ul", { class: nivel === 1 ? "arbol" : null }, padres.map((pid) => {
    if (!pid) return nivel === 1 ? null : el("li", { class: "nadie" }, "desconocido");
    const p = quien(pid);
    if (!p) return el("li", { class: "nadie" }, "ya no se recuerda");
    if (vistos.has(pid) || nivel > 9) return el("li", {}, etiqueta(p));
    const mas = antepasados(pid, nivel + 1, new Set([...vistos, pid]));
    if (mas && nivel >= 4) return el("li", {}, el("details", {}, el("summary", {}, etiqueta(p), el("span", { class: "mas" }, "sus padres")), mas));
    return el("li", {}, etiqueta(p), mas);
  }));
}
function contarAntepasados(id, vistos = new Set(), n = 0) {
  for (const pid of quien(id)?.padres || []) if (pid && !vistos.has(pid) && quien(pid)) { vistos.add(pid); contarAntepasados(pid, vistos); }
  return vistos.size;
}

/** Descendientes conocidos: hijos, nietos… Los hijos, a la vista; de ahí para abajo, plegado. */
function descendientes(id, H, nivel = 1) {
  const hijos = H.get(id) || [];
  if (!hijos.length) return null;
  const MAX = nivel === 1 ? 14 : 8;
  return el("ul", { class: nivel === 1 ? "arbol abajo" : null }, hijos.slice(0, MAX).map((hid) => {
    const q = quien(hid);
    if (!q) return null;
    const otro = q.padres.find((x) => x && x !== id), o = otro ? quien(otro) : null;
    const con = nivel === 1 && o ? el("span", { class: "mas" }, "con " + (o.propio || o.forma)) : null;
    const nietos = (H.get(hid) || []).length;
    if (!nietos || nivel >= 6) return el("li", {}, etiqueta(q), con);
    return el("li", {}, el("details", {}, el("summary", {}, etiqueta(q), con, el("span", { class: "mas" }, `${nietos} ${nietos === 1 ? "cría" : "crías"}`)), descendientes(hid, H, nivel + 1)));
  }), hijos.length > MAX ? el("li", { class: "nadie" }, `y ${hijos.length - MAX} más`) : null);
}

function familia(i) {
  // índice de hijos por progenitor (la genealogía la lleva el núcleo, dentro de la partida)
  const H = new Map();
  for (const [k, g] of Object.entries(E.genea)) for (const pid of g.p || []) if (pid) { if (!H.has(pid)) H.set(pid, []); H.get(pid).push(k); }
  for (const l of H.values()) l.sort((a, b) => (+a.slice(1) || 0) - (+b.slice(1) || 0));
  const todos = new Set(), vivos = new Set();
  const baja = (id) => { for (const h of H.get(id) || []) if (!todos.has(h)) { todos.add(h); if (E.p.individuos[h]) vivos.add(h); baja(h); } };
  baja(i.id);
  const anc = antepasados(i.id), nAnc = contarAntepasados(i.id), des = descendientes(i.id, H);
  const hermanos = i.padres.some(Boolean) ? [...new Set(i.padres.filter(Boolean).flatMap((p) => H.get(p) || []))].filter((x) => x !== i.id) : [];
  const hVivos = hermanos.filter((x) => E.p.individuos[x]);
  return el("div", { class: "familia" },
    el("h4", {}, "De dónde viene", nAnc ? el("small", {}, `${nAnc} ${nAnc === 1 ? "antepasado conocido" : "antepasados conocidos"}`) : null),
    anc || el("p", { class: "nota" }, "Llegó al tanque como ejemplar de su especie: no tiene padres en el acuario."),
    hermanos.length ? el("p", { class: "nota hermanos" }, `${hermanos.length} ${hermanos.length === 1 ? "hermana conocida" : "hermanas y hermanos conocidos"}` + (hVivos.length ? ", en los tanques: " : "."),
      hVivos.slice(0, 5).map((x, k) => [k ? " " : "", etiqueta(quien(x))])) : null,
    el("h4", {}, "Su descendencia", todos.size ? el("small", {}, `${todos.size} en total · ${vivos.size} ${vivos.size === 1 ? "vive" : "viven"} en los tanques`) : null),
    des || el("p", { class: "nota" }, i.adulto ? "Aún no tiene crías que se hayan quedado en un tanque." : "Todavía es joven para criar."));
}

function lineaVida(v) {
  if (v.estado === "cría sin decidir") return "Cría de una puesta: aún no se sabe si se queda.";
  if (v.etapa !== "adulto") return `Será adulta en ${fmtDuracion(v.tAdulto - J.vista.t)}.`;
  if (v.inmortal) return "No migra nunca: es inmortal.";
  if (v.estrella) return "Con estrella: se queda en el tanque.";
  if (v.esperaRelevo) return "Le toca migrar, pero espera a que haya relevo en el tanque.";
  if (v.tFin != null) return `Migrará al océano en unas ${fmtDuracion(Math.max(0, v.tFin - J.vista.t))}.`;
  return "";
}

let abierta = null;   // {id, refrescar}
export const fichaAbierta = () => abierta?.id || null;

/** Abre la ficha de un individuo del tanque que se está mirando. */
export function abrirFicha(id) {
  const i = E.p.individuos[id];
  if (!i) return false;
  if (i.tanque !== E.tanque) J.abrirTanque(i.tanque);
  const V = S.vistaIndividuo(E.p, i);
  const ent = E.p.catalogo.entradas[i.entrada];
  const tipo = tipoDe(i.entrada);

  const estrella = el("button", { class: "estrella", "aria-pressed": String(!!i.estrella), title: "Con estrella no migra al océano" }, "★");
  const lienzo = J.retratos.cv;
  if (J.lugar !== "tanque") J.irATanque();
  J.retratos.ponerRetrato(V);
  const estado = el("p", { class: "ficha-estado" });
  const vida = el("div", { class: "vida" }, el("b", {}));
  const cuando = el("p", { class: "nota" });

  const pinta = () => {
    const v = J.vista?.individuos.find((x) => x.id === id) || V;
    estado.replaceChildren(`${SEXO_SIG[v.sexo] || ""} ${SEXO_TXT[v.sexo] || v.sexo} · ${ETAPA_TXT[v.etapa] || v.etapa} · ${fmtCm(v.cmAhora)}` + (v.etapa !== "adulto" ? ` (de adulta, ${fmtCm(v.cm)})` : "") + ` · ${fmtDuracion(v.edad)} de edad`);
    vida.firstChild.style.width = Math.round(Math.min(1, Math.max(0, v.vida)) * 100) + "%";
    vida.classList.toggle("fija", !!(v.estrella || v.inmortal));
    cuando.textContent = lineaVida(v);
    estrella.setAttribute("aria-pressed", String(!!v.estrella));
    estrella.classList.toggle("puesta", !!v.estrella);
  };
  estrella.addEventListener("click", () => {
    const r = S.marcarEstrella(E.p, id, !E.p.individuos[id]?.estrella);
    if (!r.ok) { aviso(r.motivo, "mal"); return; }
    E.sucia = true; J.sincronizar = true;
    J.vista = S.vistaTanque(E.p, E.tanque);
    pinta();
    const como = E.p.individuos[id].nombre || V.nombre;
    contar(E.p.individuos[id].estrella ? `${como} tiene estrella: se queda en el tanque.` : `${como} ya no tiene estrella.`);
  });

  const otros = Object.keys(E.p.tanques).filter((t) => t !== i.tanque);
  const mover = otros.length ? el("select", { class: "boton suave", "aria-label": "Mover a otro tanque" },
    el("option", { value: "" }, "Mover a otro tanque…"), otros.map((t) => el("option", { value: t }, nombreTanque(t, S.vistaTanque(E.p, t).nombre)))) : null;
  mover?.addEventListener("change", () => {
    if (!mover.value) return;
    const r = S.moverATanque(E.p, id, mover.value);
    if (!r.ok) { aviso(r.motivo, "mal"); mover.value = ""; return; }
    E.sucia = true; J.sincronizar = true;
    contar(`${V.nombre} se muda a ${nombreTanque(mover.value)}.`);
    cerrarPanel();
  });

  // nombre propio: el de esta criatura (el de su forma, que comparte con las de su clase, se cambia en el catálogo)
  const propio = el("input", { class: "nombre-criatura editable propio", value: i.nombre || "", placeholder: V.nombre, maxlength: 40, "aria-label": "Nombre propio", title: "Ponle un nombre propio (Intro para guardar)", spellcheck: "false" });
  const forma = el("p", { class: "cientifico" });
  const pintaNombre = () => { const n = E.p.individuos[id]?.nombre; forma.replaceChildren(n ? `${V.nombre}` : "", n && ent?.cientifico ? " · " : "", ent?.cientifico ? el("i", {}, ent.cientifico) : ""); propio.classList.toggle("puesto", !!n); };
  propio.addEventListener("keydown", (e) => { if (e.key === "Enter") propio.blur(); if (e.key === "Escape") { propio.value = E.p.individuos[id]?.nombre || ""; propio.blur(); e.stopPropagation(); } });
  propio.addEventListener("change", () => {
    const antes = E.p.individuos[id]?.nombre || "";
    const r = S.nombrarIndividuo(E.p, id, propio.value);
    if (!r.ok) { aviso(r.motivo, "mal"); return; }
    const n = E.p.individuos[id].nombre || "";
    propio.value = n;
    E.sucia = true; J.sincronizar = true; P.censar();
    pintaNombre();
    if (n !== antes) contar(n ? `${V.nombre} se llama ahora ${n}.` : `${V.nombre} vuelve a no tener nombre propio.`);
  });
  pintaNombre();

  const acciones = el("div", { class: "fila ficha-acciones" },
    el("button", { class: "boton primario", onclick: () => J.elegirPareja?.(id) }, "Criar con…"),
    el("button", { class: "boton suave peligro", onclick: async () => {
      const ok = await dialogo({ titulo: `¿Soltar a ${V.nombre} al océano?`, texto: ["Deja el tanque ahora. Sus genes quedan guardados en el océano y se puede replicar."],
        botones: [{ texto: "Cancelar", valor: false, clase: "suave" }, { texto: "Soltar al océano", valor: true, clase: "primario" }] });
      if (!ok) return;
      const r = S.soltarAlOceano(E.p, id);
      if (!r.ok) { aviso(r.motivo, "mal"); return; }
      E.sucia = true; J.sincronizar = true;
      contar(`${V.nombre} se va al océano.`);
      cerrarPanel();
    } }, "Soltar al océano"),
    el("button", { class: "boton suave", title: "Saca esta criatura como un código de texto para llevarla a otro acuario", onclick: () => ventanaExportar(id) }, "Copiar genoma"),
    mover);

  const cuerpo = el("div", { class: "ficha" },
    el("div", { class: "retrato" }, lienzo),
    el("div", { class: "ficha-cab" },
      el("div", { class: "ficha-nombre" }, propio, forma),
      estrella),
    el("p", {}, el("span", { class: "marca " + tipo.clase }, tipo.texto), " ", el("span", { class: "marca" }, `Generación ${V.generacion}`),
      V.visitante ? el("span", { class: "marca" }, "Nació en " + nombreTanque(i.genoma.origen?.tanque ?? "otro tanque")) : null,
      (V.legendarios || []).map((l) => el("span", { class: "marca ambar" }, "Legendario: " + (S.RECETA[l]?.nombre || l)))),
    ent?.nota ? el("p", { class: "nota" }, "Se distingue por: " + ent.nota + ".") : null,
    estado, vida, cuando,
    acciones,
    el("h3", { class: "eti" }, "Familia"), familia(i),
    el("h3", { class: "eti" }, "Genes"), bloqueGenes(i.genoma, i.tanque, i.mutados));

  let tic = 0;
  const cada = (dt) => {
    tic += dt;
    if (tic < 1) return;
    tic = 0;
    if (!E.p.individuos[id]) return;
    if (!J.tq.sel && abierta?.id === id) J.tq.elegir(id);   // acaba de entrar en el tanque (venía de otro)
    pinta();
  };
  J.cadaCuadro.add(cada);
  abierta = { id };
  J.tq.elegir(id);
  abrirPanel(cuerpo, { clase: "panel-ficha", alCerrar: () => {
    J.cadaCuadro.delete(cada);
    J.retratos.ponerRetrato(null);
    if (abierta?.id === id) { abierta = null; J.tq.elegir(null); }
  } });
  J.tq.elegir(id);
  pinta();
  return true;
}

/** La criatura de la ficha ha dejado el tanque. */
export function seFue(id) { if (abierta?.id === id) cerrarPanel(); }
