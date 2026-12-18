// Catálogo vivo: a qué entrada pertenece cada criatura que nace (variante, en prueba o especie nueva), sus nombres,
// su linaje y sus contadores; y el océano. Regla: kit/CATALOGO.md, «Regla: variante o especie nueva».
import { AJUSTES } from "./ajustes.js";
import { apuntar, nuevoId } from "./estado.js";
import { darDeBaja } from "./genealogia.js";
import { GENERACIONES_ESPECIE, GENES, clasificar, clonar, diferencias, norm, semillaDe, tanqueDoc } from "./motor.js";
import { nombrarEspecie, nombrarVariante, nombreColor, unico } from "./nombres.js";
const G = (n) => `G${n}`;
/** Entrada de una especie base; se crea (descubierta) la primera vez que una criatura suya entra en un tanque. */
export function entradaBase(p, datos, ind) {
    let e = p.catalogo.entradas[datos.id];
    if (!e) {
        e = p.catalogo.entradas[datos.id] = {
            id: datos.id, tipo: "especie_base", tanque: datos.tanque, nombre: datos.nombre, cientifico: datos.cientifico, descubierta: true,
            contadores: { eclosiones: 0, vivas: 0, oceano: 0 }, primeraEclosion: p.reloj.t, generacionMax: 0,
            firma: "", rasgos: ind.rasgos, fino: ind.d.fino, genoma: clonar(ind.genoma), primerIndividuo: ind.id,
        };
    }
    return e;
}
/** Apunta un individuo en su entrada (y en su linaje): una eclosión más y uno más vivo. */
export function alta(p, ind) {
    const e = p.catalogo.entradas[ind.entrada];
    e.contadores.eclosiones++;
    e.contadores.vivas++;
    e.generacionMax = Math.max(e.generacionMax, ind.genoma.origen.generacion);
    p.catalogo.totales.eclosiones++;
    const l = e.linaje ? p.linajes[e.linaje] : undefined;
    if (l) {
        l.eclosiones++;
        l.generacionMax = Math.max(l.generacionMax, ind.genoma.origen.generacion);
    }
}
function apunteLinaje(p, linaje, a) {
    const l = linaje ? p.linajes[linaje] : undefined;
    if (!l)
        return;
    l.registro.push({ t: p.reloj.t, ...a });
    if (l.registro.length > AJUSTES.registroLinajeMax)
        l.registro.splice(0, l.registro.length - AJUSTES.registroLinajeMax);
}
function linajeNuevo(p, id, titulo, fundadores) {
    return (p.linajes[id] = { id, titulo, fundadores, entradas: [], registro: [], generacionMax: 0, eclosiones: 0 });
}
/** Linaje de una especie (base o nueva): se crea la primera vez que hace falta. */
function linajeDeEspecie(p, e) {
    if (e.linaje)
        return e.linaje;
    const id = `base:${e.id}`;
    if (!p.linajes[id])
        linajeNuevo(p, id, `Linaje de ${e.nombre}`, [e.id]).entradas.push(e.id);
    e.linaje = id;
    return id;
}
/** Candidatas de una cría: las especies de su linaje y todas las especies nuevas ya reconocidas. */
export function candidatas(p, linajeEspecies) {
    const out = [], vistas = new Set();
    for (const id of linajeEspecies) {
        const e = p.catalogo.entradas[id];
        if (e && (e.tipo === "especie_base" || e.tipo === "especie_nueva") && !vistas.has(id)) {
            out.push({ id, rasgos: e.rasgos, linaje: true });
            vistas.add(id);
        }
    }
    for (const id of p.catalogo.nuevas)
        if (!vistas.has(id))
            out.push({ id, rasgos: p.catalogo.entradas[id].rasgos });
    return out;
}
const valorFirma = (n, r, ref) => (n === 2 ? (r[2] > ref[2] ? "+" : "-") : String(r[n]));
/** Firma de una criatura frente a su especie de referencia: los rasgos clave distintos con su valor. */
export const firmaClave = (difs, r, ref) => difs.map((n) => `${n}=${valorFirma(n, r, ref)}`).join(";");
const slug = (t) => norm(t).replace(/[^a-z0-9+=-]+/g, "_").replace(/^_+|_+$/g, "");
/** Acabado y pigmentación que difieren de los de la referencia. */
function finoDistinto(fino, ref) {
    const a = fino.split("|"), b = ref.split("|");
    return a.filter((x, i) => x !== b[i]);
}
/** La nota entre paréntesis, salvo que el nombre ya la diga («Barbo cereza con caminar (con caminar)»). */
const conNota = (e) => (e.nota && !norm(e.nombre).includes(norm(e.nota)) ? ` (${e.nota})` : "");
const nombresUsados = (p) => new Set(Object.values(p.catalogo.entradas).map((e) => e.nombre));
/**
 * Clasifica una cría recién nacida y la apunta en el catálogo: fija `entrada`, `especie`, `estables` y `linajeEspecies`
 * del individuo, crea la entrada si es la primera de su forma, reconoce la especie nueva si su combinación lleva 3
 * generaciones y lo deja escrito en su linaje.
 */
export function registrarCria(p, ind, padres, mutaciones, salida) {
    const C = p.catalogo;
    const gen = ind.genoma.origen.generacion;
    // (si en este tanque una de sus especies ya se separó —mecánica 10—, la población de aquí es de la especie separada)
    const aqui = (id) => (C.entradas[`${id}@${ind.tanque}`] ? `${id}@${ind.tanque}` : id);
    ind.linajeEspecies = [...new Set(padres.flatMap((q) => [...q.linajeEspecies, ...(q.especie ? [q.especie] : [])]).map(aqui))];
    ind.estables = 1 + Math.max(0, ...padres.filter((q) => diferencias(q.rasgos, ind.rasgos).length === 0).map((q) => q.estables));
    const c = clasificar(ind.rasgos, candidatas(p, ind.linajeEspecies), ind.estables);
    const ref = c.referencia ? C.entradas[c.referencia] : undefined;
    const mutados = new Set(mutaciones.map((m) => m.gen));
    const nombreDe = (id) => (id && C.entradas[id]?.nombre) || "";
    const progenitores = padres.map((q) => ({ id: q.entrada, nombre: nombreDe(q.entrada) }));
    const linajePadres = padres.map((q) => C.entradas[q.entrada]?.linaje).find((x) => x && !x.startsWith("base:"));
    const datos = (difs) => ({
        ref: ref ? { nombre: ref.nombre, cientifico: ref.cientifico, rasgos: ref.rasgos } : { nombre: "Criatura", cientifico: "Aquaria ignota", rasgos: ind.rasgos },
        rasgos: ind.rasgos, diferencias: difs, color: nombreColor(ind.d.tono, ind.d.saturacion, ind.d.luz), fino: [],
        otraCientifico: padres.map((q) => q.especie && q.especie !== ref?.id ? C.entradas[q.especie]?.cientifico : undefined).find((x) => x),
    });
    /** Qué clase de novedad es, para el registro del linaje: por mutación, recesivo que aflora o herencia corriente. */
    const clase = (genes, fino = []) => {
        if (genes.some((n) => mutados.has(n)) || (fino.length > 0 && AJUSTES.genesFinos.some((n) => mutados.has(n))))
            return "mutacion";
        if (!genes.length && !fino.length)
            return "normal";
        const nadieLoMostraba = padres.length > 0 && padres.every((q) => genes.every((n) => String(q.rasgos[n]) !== String(ind.rasgos[n])) && (!fino.length || q.d.fino !== ind.d.fino));
        return nadieLoMostraba ? "portadora" : "normal";
    };
    const crear = (e, tipoApunte, texto) => {
        C.entradas[e.id] = e;
        p.linajes[e.linaje]?.entradas.push(e.id);
        apunteLinaje(p, e.linaje, { g: gen, tipo: tipoApunte, texto, entrada: e.id });
        return e;
    };
    const base = (id, tipo, firma, n, difs) => ({
        id, tipo, tanque: ind.tanque, nombre: unico(n.nombre, nombresUsados(p)), cientifico: n.cientifico, descubierta: true,
        contadores: { eclosiones: 0, vivas: 0, oceano: 0 }, primeraEclosion: p.reloj.t, generacionMax: gen, progenitores,
        ...(ref ? { madre: ref.id } : {}), diferencias: difs, nota: n.nota, firma, rasgos: ind.rasgos, fino: ind.d.fino, genoma: clonar(ind.genoma), primerIndividuo: ind.id,
    });
    let e;
    if (c.tipo === "variante" && ref) {
        const fino = finoDistinto(ind.d.fino, ref.fino);
        ind.especie = ref.id;
        if (!c.diferencias.length && !fino.length)
            e = ref; // es de la especie, sin más
        else {
            const firma = [firmaClave(c.diferencias, ind.rasgos, ref.rasgos), ...(fino.length ? [`f=${ind.d.fino}`] : [])].filter((x) => x).join(";");
            const id = `${ref.id}~${slug(firma)}`;
            e = C.entradas[id] ?? (() => {
                const d = datos(c.diferencias);
                d.fino = fino;
                const nueva = base(id, "variante", firma, nombrarVariante(d), c.diferencias);
                nueva.linaje = linajePadres ?? linajeDeEspecie(p, ref);
                C.totales.variantes++;
                const genes = [...c.diferencias, ...(fino.length ? AJUSTES.genesFinos : [])];
                const tipo = clase(c.diferencias, fino);
                const coletilla = tipo === "mutacion" ? ` (mutación en ${genes.filter((n) => mutados.has(n)).map((n) => GENES[n].nombre.toLowerCase()).join(", ")})` : tipo === "portadora" ? " (no lo mostraba ninguno de sus progenitores)" : "";
                apuntar(p, { tipo: "variante", tanque: ind.tanque, entrada: id, individuo: ind.id, texto: `Variante nueva: ${nueva.nombre}${conNota(nueva)}.` }, salida);
                return crear(nueva, tipo, `Primera ${nueva.nombre}: ${nueva.nota}${coletilla}.`);
            })();
        }
    }
    else {
        const firma = `${ref?.id ?? "?"}|${ref ? firmaClave(c.diferencias, ind.rasgos, ref.rasgos) : JSON.stringify(ind.rasgos)}`;
        const id = `ep_${semillaDe(firma).toString(36)}`;
        const previa = C.entradas[id];
        if (!previa) {
            const nueva = base(id, "en_prueba", firma, nombrarEspecie(datos(c.diferencias), AJUSTES.descriptoresEnNombre), c.diferencias);
            nueva.generacionesEstables = ind.estables;
            if (linajePadres)
                nueva.linaje = linajePadres;
            else {
                const lid = nuevoId(p, "linaje");
                linajeNuevo(p, lid, `Linaje de ${nueva.nombre}`, [...new Set(padres.map((q) => q.especie ?? q.entrada))]);
                nueva.linaje = lid;
            }
            e = crear(nueva, clase(c.diferencias), `Primera eclosión de ${nueva.nombre}, a ${c.diferencias.length} rasgos clave de ${ref?.nombre ?? "cualquier especie"}: ${nueva.nota}. En prueba.`);
            apuntar(p, { tipo: "en prueba", tanque: ind.tanque, entrada: id, individuo: ind.id, texto: `En prueba: ${nueva.nombre}${conNota(nueva)}.` }, salida);
        }
        else {
            e = previa;
            if (e.tipo === "en_prueba")
                e.generacionesEstables = Math.max(e.generacionesEstables ?? 1, ind.estables);
        }
        if (e.tipo === "en_prueba" && c.tipo === "especie_nueva")
            reconocer(p, e, ind, salida);
        ind.especie = e.tipo === "especie_nueva" ? e.id : null;
    }
    // mecánica 10 (especiación): una población que cría entre sí, generación tras generación, en un tanque que no es
    // el de su especie acaba registrada como especie distinta. No cambia con quién puede cruzarse.
    const esp = ind.especie ? C.entradas[ind.especie] : undefined;
    if (esp && AJUSTES.generacionesEspeciacion > 0 && esp.tanque !== ind.tanque) {
        const puros = padres.length > 0 && padres.every((q) => q.especie === esp.id);
        ind.aislada = puros ? 1 + Math.min(...padres.map((q) => (q.genoma.origen.tanque === ind.tanque ? q.aislada ?? 0 : 0))) : 0;
        if (ind.aislada >= AJUSTES.generacionesEspeciacion) {
            e = separar(p, esp, ind, salida);
            delete ind.aislada;
        }
    }
    ind.entrada = e.id;
    alta(p, ind);
    return e;
}
/** Epíteto pseudolatino de un tanque: «Amazonas aguas negras» → «amazonensis». */
function epitetoDeTanque(nombre) {
    const vacias = /^(lago|lagos|rio|mar|zona|fondo|bosque|pradera|arrecife|agua|aguas|tanque|pozas|llanura|rapidos|manantial|charca|estuario|marino|nano|y|de|del|la|el|los|las)$/;
    const palabras = norm(nombre).replace(/[^a-z ]+/g, " ").split(/\s+/).filter((x) => x.length > 2);
    const base = (palabras.find((x) => !vacias.test(x)) ?? palabras[0] ?? "nova").replace(/[aeiou]?s?$/, "");
    return `${base || "nov"}ensis`;
}
/**
 * Registra como especie distinta la población de `esp` que lleva las generaciones de `generacionesEspeciacion`
 * criando separada en el tanque de `ind`. La primera vez crea la entrada (con número de álbum); después devuelve la
 * misma. El individuo pasa a ser de ella.
 */
function separar(p, esp, ind, salida) {
    const C = p.catalogo, id = `${esp.id}@${ind.tanque}`, gen = ind.genoma.origen.generacion;
    let e = C.entradas[id];
    if (!e) {
        const lugar = tanqueDoc(ind.tanque)?.nombre ?? `tanque ${ind.tanque}`;
        const genero = (esp.cientifico.split(/\s+/)[0] ?? "Aquaria").replace(/[^\p{L}]/gu, "") || "Aquaria";
        e = C.entradas[id] = {
            id, tipo: "especie_nueva", tanque: ind.tanque, numero: C.siguienteNumero++, nombre: unico(`${esp.nombre} de ${lugar}`, nombresUsados(p)),
            cientifico: `${genero} ${epitetoDeTanque(lugar)}`, descubierta: true, contadores: { eclosiones: 0, vivas: 0, oceano: 0 }, primeraEclosion: p.reloj.t,
            generacionMax: gen, reconocida: { generacion: gen, t: p.reloj.t }, madre: esp.id, diferencias: [],
            nota: `población separada ${AJUSTES.generacionesEspeciacion} generaciones en ${lugar}`, firma: `separada|${esp.id}|${ind.tanque}`,
            rasgos: ind.rasgos, fino: ind.d.fino, genoma: clonar(ind.genoma), primerIndividuo: ind.id, linaje: linajeDeEspecie(p, esp),
        };
        p.linajes[e.linaje]?.entradas.push(id);
        C.nuevas.push(id);
        C.totales.especiesNuevas++;
        apunteLinaje(p, e.linaje, { g: gen, tipo: "especie", entrada: id, texto: `${AJUSTES.generacionesEspeciacion} generaciones separada de las demás en ${lugar}: ${e.nombre} es especie nueva (n.º ${e.numero}).` });
        apuntar(p, { tipo: "especie nueva", tanque: ind.tanque, entrada: id, individuo: ind.id, texto: `Especie nueva por separación: ${e.nombre} (${e.cientifico}), n.º ${e.numero}.` }, salida);
    }
    ind.especie = id;
    ind.linajeEspecies = [id];
    return e;
}
/** Una entrada en prueba pasa a especie nueva: recibe número, se vuelve candidata y sus individuos pasan a ser de ella. */
function reconocer(p, e, ind, salida) {
    const C = p.catalogo, gen = ind.genoma.origen.generacion;
    e.tipo = "especie_nueva";
    e.numero = C.siguienteNumero++;
    e.reconocida = { generacion: gen, t: p.reloj.t };
    e.rasgos = ind.rasgos;
    e.fino = ind.d.fino;
    delete e.generacionesEstables;
    C.nuevas.push(e.id);
    C.totales.especiesNuevas++;
    for (const i of Object.values(p.individuos))
        if (i.entrada === e.id)
            i.especie = e.id;
    apunteLinaje(p, e.linaje, { g: gen, tipo: "especie", entrada: e.id, texto: `${GENERACIONES_ESPECIE} generaciones estables, a dos o más rasgos clave de cualquier especie: ${e.nombre} es especie nueva (n.º ${e.numero}).` });
    apuntar(p, { tipo: "especie nueva", tanque: ind.tanque, entrada: e.id, individuo: ind.id, texto: `Especie nueva: ${e.nombre} (${e.cientifico}), n.º ${e.numero}.` }, salida);
}
/** Retira una entrada en prueba que se ha quedado sin individuos vivos (y su linaje, si no le queda ninguna entrada). */
function retirarSiProcede(p, e) {
    if (e.tipo !== "en_prueba" || e.contadores.vivas > 0 || e.estrella || !AJUSTES.retirarEnPruebaSinVivos)
        return;
    delete p.catalogo.entradas[e.id];
    p.catalogo.totales.enPruebaRetiradas++;
    const l = e.linaje ? p.linajes[e.linaje] : undefined;
    if (l) {
        l.entradas = l.entradas.filter((x) => x !== e.id);
        if (!l.entradas.length && !l.id.startsWith("base:"))
            delete p.linajes[l.id];
    }
}
function recortarOceano(p) {
    const L = p.oceano.llegadas;
    if (L.length > AJUSTES.oceanoLlegadasMax)
        L.splice(0, L.length - AJUSTES.oceanoLlegadasMax);
    for (let i = L.length - 1 - AJUSTES.oceanoGenomasMax; i >= 0 && L[i].genoma; i--)
        delete L[i].genoma;
}
/**
 * Manda individuos al océano: salen de su tanque, su entrada pasa una viva a océano y queda una llegada por entrada
 * (con el genoma de uno de ellos). Los que llegan juntos de la misma entrada comparten llegada.
 */
export function alOceano(p, inds, motivo) {
    const porEntrada = new Map();
    for (const ind of inds) {
        const tq = p.tanques[ind.tanque];
        if (tq)
            tq.individuos = tq.individuos.filter((x) => x !== ind.id);
        delete p.individuos[ind.id];
        darDeBaja(p, ind.id);
        const e = p.catalogo.entradas[ind.entrada];
        if (e) {
            e.contadores.vivas--;
            e.contadores.oceano++;
        }
        p.oceano.total++;
        const ll = porEntrada.get(ind.entrada);
        if (ll) {
            ll.n++;
            delete ll.propio;
        }
        else
            porEntrada.set(ind.entrada, { t: p.reloj.t, entrada: ind.entrada, nombre: e?.nombre ?? "", tanque: ind.tanque, generacion: ind.genoma.origen.generacion, n: 1, motivo, genoma: ind.genoma, ...(ind.nombre ? { propio: ind.nombre } : {}) });
    }
    const llegadas = [...porEntrada.values()];
    p.oceano.llegadas.push(...llegadas);
    for (const ll of llegadas) {
        const e = p.catalogo.entradas[ll.entrada];
        if (e)
            retirarSiProcede(p, e);
    }
    recortarOceano(p);
    return llegadas;
}
/** Crías de una puesta que no llegaron a materializarse (cálculo económico): cuentan como eclosionadas y en el océano. */
export function alOceanoSinMaterializar(p, n, entrada, tanque, generacion) {
    if (n <= 0)
        return;
    const e = p.catalogo.entradas[entrada];
    if (e) {
        e.contadores.eclosiones += n;
        e.contadores.oceano += n;
    }
    p.catalogo.totales.eclosiones += n;
    p.oceano.total += n;
    p.oceano.llegadas.push({ t: p.reloj.t, entrada, nombre: e?.nombre ?? "", tanque, generacion, n, motivo: "crías no elegidas" });
    recortarOceano(p);
}
