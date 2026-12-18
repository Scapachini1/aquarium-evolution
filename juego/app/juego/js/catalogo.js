// Selector de tanques y catálogo (álbum por tanque, especies nuevas de todos los tanques, buscador y filtro de estado).
// La estructura del álbum sigue la maqueta validada (lab/js/catalogo.js, kit/CATALOGO.md): resumen arriba, riel de
// tanques, y de cada tanque sus especies base, las nuevas y en prueba, las variantes y las invitadas; de cada carta,
// su ficha con genes, linaje y notas.
import J, { aviso, contar } from "./estado.js";
import { ventanaTraer } from "./genoma.js";
import * as P from "./partida.js";
import * as M from "../../motor/dist/index.js";
import { registrarHoja, repintarHoja, cerrarHoja, abrirHoja, hojaAbierta, dialogo } from "./paneles.js";
import { bloqueGenes, tipoDe, abrirFicha } from "./ficha.js";
import { el, fmtCm, relojDe, nombreTanque, TIPO_TXT } from "./ui.js";

const { S, E } = P;
const TANQUES = M.TANQUES.tanques.map((t) => t.id);
const doc = (id) => M.tanqueDoc(id) || { nombre: "" };
/** Lo que hay que dibujar de un genoma guardado (carta del catálogo o llegada al océano): {ficha} o {genotipo}. */
const fichaDeGenoma = (g, tanque) => { try { const d = S.dibujableTodo(g, tanque); return d.ficha || d.genotipo ? d : null; } catch { return null; } };
const hecho = () => { E.sucia = true; J.sincronizar = true; };
const cuando = (t) => relojDe(t).texto;
/** Legendarios en texto de jugador: los da el núcleo (S.recetaLegible), con sus pistas sin números de gen. */
const LEGENDARIOS = S.RECETAS.map((r) => S.recetaLegible(r.id));
const sinTildes = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function carta(clave, ficha, { nombre, sub = null, pie = null, onclick = null, clase = "", marca = null } = {}) {
  const lienzo = el("canvas", { class: "mini" });
  if (ficha) J.retratos.pedir(clave, ficha, lienzo);
  return el(onclick ? "button" : "div", { class: "carta " + clase, onclick },
    ficha ? lienzo : el("div", { class: "mini hueco" }, "?"),
    marca ? el("span", { class: "carta-m" }, marca) : null,
    el("span", { class: "carta-n" }, nombre), sub ? el("span", { class: "carta-s" }, sub) : null, pie);
}

// ------------------------------------------------------------------ tanques
function abrirNuevo(id) {
  const r = P.abrirTanque(id);
  if (!r.ok) { aviso(r.motivo, "mal"); return; }
  hecho();
  J.abrirTanque(id);
  cerrarHoja();
  contar(r.llegan ? `Tanque nuevo: ${doc(id).nombre}. Llegan ${r.llegan} criaturas, en parejas.` : `Tanque nuevo: ${doc(id).nombre}. Está vacío: puedes traer criaturas de otro tanque.`);
}

/** Tira de la progresión: llaves que tienes y cuánto falta para la siguiente. */
function tiraLlaves() {
  const pr = P.progresion();
  if (pr.libre) return null;
  const hecho2 = pr.cada - pr.faltan;
  return el("div", { class: "llaves" + (pr.llaves ? " hay" : "") },
    el("div", { class: "llaves-txt" },
      el("b", {}, pr.llaves ? (pr.llaves === 1 ? "Tienes una llave: abre el tanque que quieras." : `Tienes ${pr.llaves} llaves: abre los tanques que quieras.`) : "Aún no tienes llave para otro tanque."),
      el("span", {}, `La siguiente llega con ${pr.faltan} ${pr.faltan === 1 ? "nacimiento" : "nacimientos"} más (una cada ${pr.cada}). Llevas ${pr.nacimientos.toLocaleString("es")}.`)),
    el("div", { class: "llaves-barra", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": pr.cada, "aria-valuenow": hecho2 }, el("b", { style: { width: (100 * hecho2 / pr.cada).toFixed(1) + "%" } })));
}

registrarHoja("tanques", (cuerpo) => {
  const act = E.p.tanques[E.tanque];
  const tasa = act.tasaMutacion;
  const selTasa = el("select", { class: "boton suave", "aria-label": "Cambios al nacer", disabled: E.tanque === "F3" },
    [null, 0, 0.01, 0.03, 0.1].map((v) => el("option", { value: v == null ? "" : v, selected: v == null ? tasa == null : tasa != null && Math.abs(v - tasa) < 1e-6 },
      v == null ? "los propios del tanque" : v === 0 ? "ninguno" : `${Math.round(v * 100)} % por gen`)));
  selTasa.addEventListener("change", () => { const r = S.ponerTasaMutacion(E.p, E.tanque, selTasa.value === "" ? null : +selTasa.value); if (!r.ok) aviso(r.motivo, "mal"); hecho(); });
  const esp = el("input", { type: "checkbox", checked: act.espontaneos });
  esp.addEventListener("change", () => { S.ponerEspontaneos(E.p, E.tanque, esp.checked); hecho(); });
  // arriba, lo que trae hasta aquí: las llaves (si hay una sin gastar, lo primero); después, los ajustes del tanque que se mira
  const pr = P.progresion(), conLlave = pr.libre || pr.llaves > 0;
  const llaves = tiraLlaves();
  // tres modos con nombre: son atajos de los dos mandos de al lado, que siguen ahí para afinar
  const MODOS = [["Contemplativo", "Crían solas y las crías salen iguales a sus padres: el tanque se conserva", true, 0],
    ["Evolutivo", "Crían solas y cambian al nacer (3 % por gen): aparecen formas nuevas sin que hagas nada", true, 0.03],
    ["Experimental", "No crían solas y cada cría cambia mucho (10 % por gen): tú decides cada cruce", false, 0.1]];
  const esF3 = E.tanque === "F3", igual = (a, b) => (a == null) === (b == null) && (a == null || Math.abs(a - b) < 1e-6);
  const modoAct = MODOS.find((m) => m[2] === !!act.espontaneos && (esF3 || igual(m[3], tasa)));
  const modos = el("div", { class: "pestanas", title: modoAct ? modoAct[1] : "Ajustado a mano" }, MODOS.map((m) => el("button", { class: m === modoAct ? "activa" : "", title: m[1] + (esF3 ? " (en Sin reglas los cambios al nacer son fijos)" : ""),
    onclick: () => { S.ponerEspontaneos(E.p, E.tanque, m[2]); if (!esF3) { const r = S.ponerTasaMutacion(E.p, E.tanque, m[3]); if (!r.ok) aviso(r.motivo, "mal"); } hecho(); } }, m[0])));
  const ajustes = el("div", { class: "tanque-ajustes" },
    el("span", { class: "eti" }, "Este tanque"), modos,
    el("label", { class: "casilla" }, esp, "Las criaturas crían solas (1 o 2 veces al día)"),
    el("label", { class: "casilla" }, "Cambios al nacer:", selTasa),
    el("button", { class: "boton suave", title: "Pega el código de una criatura de otro acuario", onclick: ventanaTraer }, "Traer criatura"),
    el("button", { class: "boton suave peligro", title: "Vuelve a dejar este tanque con sus especies base, en parejas", onclick: async () => {
      const ok = await dialogo({ titulo: `¿Reiniciar ${nombreTanque(E.tanque)}?`, texto: ["Las criaturas que viven ahora en él se van al océano (sus genes quedan guardados y se pueden replicar) y vuelven las especies base, en parejas. El catálogo y el diario no se tocan."],
        botones: [{ texto: "Cancelar", valor: false, clase: "suave" }, { texto: "Reiniciar tanque", valor: true, clase: "primario" }] });
      if (!ok) return;
      const tq = E.tanque, T = E.p.tanques[tq];
      for (const pid of Object.keys(E.p.puestas || {})) if (E.p.puestas[pid].tanque === tq) { try { S.decidirAhora(E.p, pid); } catch { /* sigue */ } }
      for (const id of [...T.individuos]) { let r; try { r = S.soltarAlOceano(E.p, id); } catch { r = null; } if (!r || !r.ok) { delete E.p.individuos[id]; T.individuos = T.individuos.filter((x) => x !== id); } }
      for (const pid of Object.keys(E.p.puestas || {})) if (E.p.puestas[pid].tanque === tq) delete E.p.puestas[pid];
      const r = S.poblarInicial(E.p, E.banco, tq);
      if (r && r.ok === false) aviso(r.motivo, "mal"); else contar(`${nombreTanque(tq)} vuelve a empezar con sus especies base.`);
      hecho(); cerrarHoja();
    } }, "Reiniciar tanque"));
  cuerpo.append(...(llaves && pr.llaves > 0 ? [llaves, ajustes] : [ajustes, llaves]).filter(Boolean));
  const grupo = (titulo, ids) => [el("h3", { class: "eti seccion" }, titulo), el("div", { class: "tanques" }, ids.map((id) => {
    const d = doc(id), abierto = !!E.p.tanques[id], base = E.banco.porTanque[id] || [], listas = base.filter((x) => !E.banco.sinGenoma.includes(x)).length;
    let estado, boton;
    if (abierto) {
      const V = S.vistaTanque(E.p, id);
      estado = `${V.residentes} de ${V.capacidad} criaturas` + (V.criasPendientes ? ` · ${V.criasPendientes} crías` : "");
      boton = id === E.tanque ? el("span", { class: "marca menta" }, "Lo estás viendo") : el("button", { class: "boton primario", onclick: () => { J.abrirTanque(id); cerrarHoja(); } }, "Mirar");
    } else {
      estado = base.length ? (listas ? `Sin abrir · llegarían sus ${listas} especies, en parejas` : `Sin abrir · sus ${base.length} especies aún no pueden vivir en la app`) : "Sin abrir · empieza vacío";
      boton = el("button", { class: "boton", disabled: !conLlave, title: conLlave ? null : `Falta una llave: ${pr.faltan} nacimientos más`, onclick: () => abrirNuevo(id) }, conLlave ? "Abrir tanque" : "Sin llave");
    }
    const amb = [d.agua ? "agua " + d.agua : null, d.temp != null ? d.temp + " °C" : null].filter(Boolean).join(" · ");
    return el("div", { class: "tanque-fila" + (abierto ? " abierto" : "") + (id === E.tanque ? " actual" : "") },
      el("span", { class: "tanque-num" }, id), el("div", { class: "tanque-txt" }, el("b", {}, d.nombre), el("span", {}, estado + (amb ? " · " + amb : ""))), boton);
  }))];
  cuerpo.append(...grupo("Tanques reales", TANQUES.filter((t) => !t.startsWith("F"))), ...grupo("Fantasía", TANQUES.filter((t) => t.startsWith("F"))));
  const nAb = Object.keys(E.p.tanques).length;
  return { titulo: "Tanques", nota: `${nAb} ${nAb === 1 ? "abierto" : "abiertos"} de ${TANQUES.length}`, clase: "media" };
});

// ------------------------------------------------------------------ catálogo
const entradasDe = (tanque, tipo) => Object.values(E.p.catalogo.entradas).filter((e) => e.tanque === tanque && e.tipo === tipo && e.descubierta !== false);

/** Filtro de estado del álbum (como en la maqueta): se aplica a la pestaña abierta y a lo que se busca. */
const ESTADOS = [["todas", "Todas"], ["vivas", "Vivas ahora"], ["estrella", "Con estrella"], ["variantes", "Con variantes"], ["descubrir", "Por descubrir"]];
function pasa(e, estado) {
  if (estado === "todas" || !estado) return true;
  if (estado === "descubrir") return false;
  if (estado === "vivas") return e.contadores.vivas > 0;
  if (estado === "estrella") return !!e.estrella;
  if (estado === "variantes") return Object.values(E.p.catalogo.entradas).some((v) => v.tipo === "variante" && v.madre === e.id);
  return true;
}

function cartaEntrada(e, h, extra = {}) {
  return carta("e:" + e.id, fichaDeGenoma(e.genoma, e.tanque, e.id), {
    nombre: e.nombre, marca: e.estrella ? "★" : null,
    sub: extra.sub ?? `×${e.contadores.eclosiones} · ${e.contadores.vivas} ${e.contadores.vivas === 1 ? "viva" : "vivas"}`,
    onclick: () => { h.datos.entrada = e.id; repintarHoja(); h.cuerpo.scrollTop = 0; }, clase: extra.clase || "",
  });
}

function seccion(titulo, nota, cartas, vacio) {
  return [el("h3", { class: "eti seccion" }, titulo, nota ? el("small", {}, nota) : null),
    cartas.length ? el("div", { class: "cartas album" }, cartas) : el("p", { class: "nota" }, vacio)];
}

function albumTanque(h, id) {
  const C = E.p.catalogo.entradas, abierto = !!E.p.tanques[id], base = E.banco.porTanque[id] || [], est = h.datos.estado || "todas";
  const descubiertas = base.filter((x) => C[x]?.descubierta !== false && C[x]);
  const cartasBase = base.map((x) => {
    const b = E.banco.especies[x];
    if (C[x]) return pasa(C[x], est) ? cartaEntrada(C[x], h) : null;
    if (est !== "todas" && est !== "descubrir") return null;
    const puede = !E.banco.sinGenoma.includes(x);
    return carta("", null, { clase: "silueta", nombre: "Sin descubrir",
      sub: puede ? (abierto ? "Aún no ha vivido en tu tanque" : "Abre el tanque para conocerla") : "Todavía no puede vivir en la app",
      pie: puede && abierto ? el("span", { class: "carta-b" }, el("button", { class: "boton", onclick: () => {
        const r = S.soltarEspecie(E.p, E.banco, id, x);
        if (!r.ok) { aviso(r.motivo, "mal"); return; }
        hecho(); contar(`Llega al tanque: ${b.nombre}.`); repintarHoja();
      } }, "Traer un ejemplar")) : null });
  }).filter(Boolean);
  const f = (l) => l.filter((e) => pasa(e, est));
  const nuevas = f(entradasDe(id, "especie_nueva")), prueba = f(entradasDe(id, "en_prueba")), variantes = f(entradasDe(id, "variante"));
  const invitadas = abierto ? S.visitantes(E.p, id).filter((v) => C[v.entrada] && pasa(C[v.entrada], est)) : [];
  const sinNada = est !== "todas" ? "Ninguna carta con este filtro." : null;
  const d = doc(id);
  return el("div", { class: "album" },
    el("div", { class: "album-cab" }, el("h3", { class: "nombre-criatura" }, d.nombre),
      el("span", { class: "nota" }, `${nombreTanque(id)} · ${abierto ? "abierto" : "sin abrir"} · ${descubiertas.length} de ${base.length} especies base`),
      abierto && id !== E.tanque ? el("button", { class: "boton suave", onclick: () => { J.abrirTanque(id); cerrarHoja(); } }, "Mirar este tanque") : null),
    ...seccion("Especies base", `${descubiertas.length} de ${base.length}`, cartasBase, sinNada || "Este tanque no tiene especies propias: se llena con criaturas de otros."),
    ...seccion("Especies nuevas", nuevas.length ? String(nuevas.length) : null, nuevas.map((e) => cartaEntrada(e, h, { sub: `n.º ${e.numero} · ×${e.contadores.eclosiones}` })),
      sinNada || "Ninguna todavía. Una forma distinta se vuelve especie cuando se mantiene 3 generaciones seguidas. Las criaturas ya no se mezclan solas: cruza tú dos distintas con «Criar con…»."),
    ...seccion("En prueba", prueba.length ? String(prueba.length) : null, prueba.map((e) => cartaEntrada(e, h, { sub: `${e.generacionesEstables ?? 0} de 3 generaciones · ${e.contadores.vivas} vivas` })),
      sinNada || "Nada en prueba ahora. Aquí salen las formas nuevas que aún tienen que mantenerse."),
    ...seccion("Variantes", variantes.length ? String(variantes.length) : null, variantes.map((e) => cartaEntrada(e, h, { sub: (C[e.madre] ? "de " + C[e.madre].nombre + " · " : "") + `×${e.contadores.eclosiones}` })),
      sinNada || "Sin variantes todavía. Aparecen cuando una cría cambia un solo rasgo."),
    ...(invitadas.length ? seccion("Invitadas", "nacieron en otro tanque y viven aquí", invitadas.map((v) => cartaEntrada(C[v.entrada], h, { sub: `de ${nombreTanque(C[v.entrada].tanque)} · ${v.vivas} aquí` })), "") : []));
}

/** Pestaña «Especies nuevas»: todas las del catálogo (y las que están en prueba), agrupadas por tanque. */
function especiesNuevas(h) {
  const est = h.datos.estado || "todas", secs = [];
  for (const id of TANQUES) {
    const nuevas = entradasDe(id, "especie_nueva").filter((e) => pasa(e, est)).sort((a, b) => (a.numero || 0) - (b.numero || 0));
    const prueba = entradasDe(id, "en_prueba").filter((e) => pasa(e, est));
    if (!nuevas.length && !prueba.length) continue;
    secs.push(el("h3", { class: "eti seccion" }, `${nombreTanque(id)} · ${doc(id).nombre}`, el("small", {}, [nuevas.length ? `${nuevas.length} ${nuevas.length === 1 ? "especie nueva" : "especies nuevas"}` : null, prueba.length ? `${prueba.length} en prueba` : null].filter(Boolean).join(" · "))),
      el("div", { class: "cartas album" },
        nuevas.map((e) => cartaEntrada(e, h, { sub: `n.º ${e.numero} · ×${e.contadores.eclosiones} · ${e.contadores.vivas} ${e.contadores.vivas === 1 ? "viva" : "vivas"}` })),
        prueba.map((e) => cartaEntrada(e, h, { clase: "en-prueba", sub: `en prueba · ${e.generacionesEstables ?? 0} de 3 generaciones` }))));
  }
  return el("div", { class: "album ancho" },
    el("p", { class: "nota" }, "Una forma que se aleja dos rasgos o más de las especies que conoce el catálogo entra en prueba; si se mantiene 3 generaciones seguidas, es una especie nueva y recibe número. Las criaturas no se mezclan solas: las especies nuevas salen de los cruces que eliges tú."),
    secs.length ? secs : el("p", { class: "vacio" }, est !== "todas" ? "Ninguna especie nueva con este filtro." : "Todavía no hay especies nuevas ni formas en prueba. Elige una criatura, «Criar con…» otra distinta, y quédate con las crías más raras."));
}

/** Resultados del buscador: por nombre común o científico entre todo lo descubierto (y las criaturas con nombre propio). */
function resultados(h, q) {
  const C = E.p.catalogo.entradas, est = h.datos.estado || "todas", k = sinTildes(q).trim();
  const es = Object.values(C).filter((e) => e.descubierta !== false && pasa(e, est) && (sinTildes(e.nombre).includes(k) || sinTildes(e.cientifico).includes(k)));
  const orden = { especie_base: 0, especie_nueva: 1, en_prueba: 2, variante: 3 };
  es.sort((a, b) => orden[a.tipo] - orden[b.tipo] || a.nombre.localeCompare(b.nombre, "es"));
  const propias = Object.values(E.p.individuos).filter((i) => i.nombre && sinTildes(i.nombre).includes(k));
  const MAX = 60;
  return el("div", { class: "album ancho" },
    el("p", { class: "nota" }, `${es.length} ${es.length === 1 ? "carta" : "cartas"}` + (propias.length ? ` y ${propias.length} ${propias.length === 1 ? "criatura con ese nombre" : "criaturas con ese nombre"}` : "") + ` para «${q.trim()}»` + (est !== "todas" ? ` · filtro: ${ESTADOS.find((x) => x[0] === est)[1].toLowerCase()}` : "") + ". Las especies sin descubrir no tienen nombre y no salen."),
    propias.length ? el("div", { class: "cartas album" }, propias.slice(0, 12).map((i) => carta("i:" + i.id, S.vistaIndividuo(E.p, i), { nombre: i.nombre, sub: `${C[i.entrada]?.nombre || ""} · ${nombreTanque(i.tanque)}`, onclick: () => { cerrarHoja(); abrirFicha(i.id); } }))) : null,
    es.length ? el("div", { class: "cartas album" }, es.slice(0, MAX).map((e) => cartaEntrada(e, h, { sub: `${TIPO_TXT[e.tipo] || ""} · ${nombreTanque(e.tanque)}` })))
      : propias.length ? null : el("p", { class: "vacio" }, "Nada con ese nombre entre lo que has descubierto."),
    es.length > MAX ? el("p", { class: "nota" }, `Se enseñan las ${MAX} primeras: afina la búsqueda.`) : null);
}

function fichaEntrada(h, id) {
  const C = E.p.catalogo.entradas, e = C[id];
  if (!e) { h.datos.entrada = null; return h.datos.pestana === "nuevas" ? especiesNuevas(h) : albumTanque(h, h.datos.tanque); }
  const tipo = tipoDe(id), lin = e.linaje ? E.p.linajes[e.linaje] : null;
  const lienzo = el("canvas", { class: "mini grande" });
  J.retratos.pedir("e:" + e.id, fichaDeGenoma(e.genoma, e.tanque, e.id), lienzo);
  const nombre = el("input", { class: "nombre-criatura editable", value: e.nombre, "aria-label": "Nombre", title: "Puedes cambiarle el nombre" });
  nombre.addEventListener("change", () => { const r = S.renombrar(E.p, id, { nombre: nombre.value.trim() || e.nombre }); if (!r.ok) aviso(r.motivo, "mal"); hecho(); J.alCambiarNombre?.(); });
  const vivos = Object.values(E.p.individuos).filter((i) => i.entrada === id);
  const dato = (n, t) => el("div", { class: "dato" }, el("b", {}, n), el("span", {}, t));
  return el("div", { class: "entrada" },
    el("button", { class: "boton suave volver", onclick: () => { h.datos.entrada = null; repintarHoja(); } }, h.datos.q?.trim() ? "← Resultados" : h.datos.pestana === "nuevas" ? "← Especies nuevas" : "← Álbum"),
    el("div", { class: "entrada-cab" },
      el("div", { class: "entrada-foto" }, lienzo),
      el("div", { class: "entrada-txt" },
        nombre, el("p", { class: "cientifico" }, e.cientifico),
        el("p", {}, el("span", { class: "marca " + tipo.clase }, tipo.texto), " ", el("span", { class: "marca" }, nombreTanque(e.tanque, doc(e.tanque).nombre))),
        e.nota ? el("p", { class: "nota" }, "Se distingue por: " + e.nota + ".") : null,
        el("div", { class: "datos" }, dato(e.contadores.eclosiones, "veces eclosionada"), dato(e.contadores.vivas, "vivas en tanques"), dato(e.contadores.oceano, "en el océano"),
          dato("G" + e.generacionMax, "generación más alta"), dato(cuando(e.primeraEclosion), "primera vez")),
        e.progenitores?.some(Boolean) ? el("p", { class: "nota" }, "Sus primeros padres: " + e.progenitores.map((x) => x?.nombre || "desconocido").join(" × ") + ".") : null,
        el("div", { class: "fila" },
          el("button", { class: "boton primario", onclick: () => {
            const r = S.replicar(E.p, { entrada: id }, E.tanque);
            if (!r.ok) { aviso(r.motivo, "mal"); return; }
            hecho(); contar(`Una réplica de ${e.nombre} nace en ${nombreTanque(E.tanque)}.`); aviso(`Réplica de ${e.nombre} en ${nombreTanque(E.tanque)}.`, "bien"); repintarHoja();
          } }, `Replicar en ${nombreTanque(E.tanque)}`),
          el("button", { class: "boton" + (e.estrella ? " activo" : ""), onclick: () => { S.marcarEstrellaEntrada(E.p, id, !e.estrella); hecho(); repintarHoja(); } }, e.estrella ? "★ Favorita" : "☆ Marcar favorita")),
        vivos.length ? el("p", { class: "nota" }, "Vivas ahora: ", vivos.slice(0, 6).map((i, k) => [k ? ", " : "", el("button", { class: "pariente vive", onclick: () => { cerrarHoja(); abrirFicha(i.id); } }, nombreTanque(i.tanque))])) : null)),
    lin?.registro?.length ? el("div", {}, el("h3", { class: "eti seccion" }, "Linaje", el("small", {}, lin.titulo)),
      el("div", { class: "lista" }, lin.registro.slice(-12).reverse().map((a) => el("div", {}, el("span", { class: "cuando" }, `G${a.g} · ${cuando(a.t)}`), el("span", { class: "que" }, a.texto))))) : null,
    el("h3", { class: "eti seccion" }, "Genes", el("small", {}, "los del primer ejemplar")),
    bloqueGenes(e.genoma, e.tanque));
}

function legendarios() {
  const L = E.p.legendarios || {};
  return el("div", { class: "cartas album leyendas" }, LEGENDARIOS.map((l) => {
    const st = L[l.id] || { pistas: [] }, ok = !!st.descubierto, n = ok ? l.pistas.length : (st.pistas || []).length;
    return el("div", { class: "carta leyenda" + (ok ? " hecha" : "") },
      el("span", { class: "carta-n" }, ok ? l.nombre : "Sin descubrir", l.fantasia ? el("small", { title: "Solo en tanques de fantasía" }, " ✦") : null),
      el("span", { class: "carta-s" }, ok ? `${cuando(st.t)} · ${nombreTanque(st.tanque)}` : `${n} de ${l.pistas.length} pistas`),
      el("ul", {}, l.pistas.map((c, i) => el("li", { class: ok || st.pistas?.includes(i) ? "vista" : "" }, ok || st.pistas?.includes(i) ? c : "una pista por revelar"))),
      ok && l.ejemplo ? el("span", { class: "carta-s" }, "En la naturaleza: " + l.ejemplo + ".") : null);
  }));
}

registrarHoja("catalogo", (cuerpo, h) => {
  const D = h.datos;
  D.tanque ??= E.tanque; D.pestana ??= "tanque"; D.estado ??= "todas"; D.q ??= "";
  const R = S.resumenCatalogo(E.p), total = Object.keys(E.banco.especies).length, C = E.p.catalogo.entradas;
  const cifra = (n, de, t) => el("div", { class: "cifra" }, el("b", {}, String(n)), de != null ? el("i", {}, " / " + de) : null, el("span", {}, t));
  cuerpo.append(el("div", { class: "cifras" }, cifra(R.especiesBase, total, "especies base"), cifra(R.especiesNuevas, null, "especies nuevas"), cifra(R.enPrueba, null, "en prueba"),
    cifra(R.variantes, null, "variantes"), cifra(R.legendarios, LEGENDARIOS.length, "legendarios"), cifra(R.tanquesAbiertos, TANQUES.length, "tanques"), cifra(R.eclosiones.toLocaleString("es"), null, "nacimientos")));
  const buscando = !!D.q.trim();
  if (D.entrada && C[D.entrada] && (buscando || D.pestana !== "tanque")) cuerpo.append(fichaEntrada(h, D.entrada));
  else if (buscando) cuerpo.append(resultados(h, D.q));
  else if (D.pestana === "legendarios") cuerpo.append(el("p", { class: "nota" }, "Rasgos escondidos. Cada pista se revela cuando alguna criatura tuya la cumple; con todas a la vez, el rasgo aparece."), legendarios());
  else if (D.pestana === "nuevas") cuerpo.append(especiesNuevas(h));
  else {
    const riel = el("nav", { class: "riel", "aria-label": "Tanques" }, TANQUES.map((id) => {
      const base = E.banco.porTanque[id] || [], n = base.filter((x) => C[x]).length;
      const suyas = Object.values(C).filter((e) => e.tanque === id), otras = suyas.filter((e) => e.tipo !== "especie_base").length;
      const cumplen = D.estado === "todas" ? null : D.estado === "descubrir" ? base.length - n : suyas.filter((e) => pasa(e, D.estado)).length;
      return el("button", { class: (id === D.tanque ? "activa " : "") + (E.p.tanques[id] ? "abierto" : "") + (cumplen === 0 ? " nada" : ""), onclick: () => { D.tanque = id; D.entrada = null; repintarHoja(); } },
        el("span", { class: "riel-n" }, id), el("span", { class: "riel-t" }, doc(id).nombre),
        el("span", { class: "riel-c" }, cumplen != null ? String(cumplen) : [base.length ? `${n}/${base.length}` : "", otras ? ` +${otras}` : ""]));
    }));
    cuerpo.append(el("div", { class: "catalogo" }, riel, D.entrada ? fichaEntrada(h, D.entrada) : albumTanque(h, D.tanque)));
    requestAnimationFrame(() => { const a = riel.querySelector(".activa"); if (a) riel.scrollTop = Math.max(0, a.offsetTop - riel.clientHeight / 2); });
  }
  // cabecera: pestañas, buscador y filtro de estado (se crean una vez: al escribir no se pierde el cursor)
  if (!h.cabCat) {
    const buscar = el("input", { class: "buscar", type: "search", placeholder: "Buscar por nombre", "aria-label": "Buscar criaturas por nombre común o científico", value: D.q, spellcheck: "false" });
    let t = null;
    buscar.addEventListener("input", () => { D.q = buscar.value; D.entrada = null; clearTimeout(t); t = setTimeout(() => { repintarHoja(); h.cuerpo.scrollTop = 0; }, 160); });
    buscar.addEventListener("keydown", (e) => { if (e.key === "Escape" && buscar.value) { buscar.value = ""; D.q = ""; repintarHoja(); e.stopPropagation(); } });
    const filtro = el("select", { class: "boton suave filtro", "aria-label": "Filtrar por estado", title: "Filtrar por estado" }, ESTADOS.map(([v, tx]) => el("option", { value: v, selected: v === D.estado }, tx)));
    filtro.addEventListener("change", () => { D.estado = filtro.value; filtro.classList.toggle("puesto", D.estado !== "todas"); repintarHoja(); });
    h.cabCat = { buscar, filtro, pestanas: el("div", { class: "pestanas" }) };
  }
  const nNuevas = R.especiesNuevas + R.enPrueba;
  const pest = (id, t) => el("button", { class: !buscando && D.pestana === id ? "activa" : "", onclick: () => { D.pestana = id; D.entrada = null; D.q = ""; h.cabCat.buscar.value = ""; repintarHoja(); h.cuerpo.scrollTop = 0; } }, t);
  h.cabCat.pestanas.replaceChildren(pest("tanque", "Por tanque"), pest("nuevas", ["Especies nuevas", el("small", {}, String(nNuevas))]), pest("legendarios", ["Legendarios", el("small", {}, `${R.legendarios}/${LEGENDARIOS.length}`)]));
  return { titulo: "Catálogo", cabecera: [h.cabCat.pestanas, el("div", { class: "cab-der" }, h.cabCat.buscar, h.cabCat.filtro)] };
});
