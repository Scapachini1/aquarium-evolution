// Alta de individuos: una cría recién nacida (con legendarios y catálogo) o un ejemplar de una especie base.
import { alta, entradaBase, registrarCria } from "./catalogo.js";
import { apuntar, derivar, fenotipoEn, nodoDe, nuevoId, planosDeAbuelos, residentes, tanqueDe } from "./estado.js";
import { apuntarPariente } from "./genealogia.js";
import { RECETA, aplicar, cmDe, evaluar } from "./legendarios.js";
import { AJUSTES } from "./ajustes.js";
import { GENERACIONES_ESPECIE, rasgosClave, reglasDe } from "./motor.js";
import { tiemposDe } from "./tiempos.js";
function esqueleto(p, tanque, g, F, nace) {
    const d = derivar(g, tanque, F);
    const num = (n) => F.rasgos[n].valor;
    const { tCrecer, tVida } = tiemposDe(d.cm, num(86), num(87), g.semilla);
    return {
        id: nuevoId(p, "individuo"), genoma: g, tanque, nace, tCrecer, tVida, adulto: false, padres: [null, null], arbol: [],
        entrada: "", especie: null, linajeEspecies: [], estables: 1, rasgos: rasgosClave(g, { tanque }, F), d,
    };
}
// recetas que una especie base cumple «de casa», por su genoma de referencia (se recalcula si cambian sus vecinas)
const DE_CASA = new WeakMap();
/**
 * Recetas legendarias que una especie base ya cumple sin que pase nada: su ejemplar de referencia, en el tanque de la
 * especie y con las demás especies base de ese tanque que hay en el catálogo. Las condiciones de «N generaciones
 * seguidas» se dan por cumplidas (una estirpe pura las cumple sola con el tiempo).
 */
export function recetasDeCasa(p, e) {
    const vecinas = Object.values(p.catalogo.entradas).filter((x) => x.tipo === "especie_base" && x.tanque === e.tanque);
    let c = DE_CASA.get(e.genoma);
    if (!c || c.vecinas !== vecinas.length) {
        const R = reglasDe(e.tanque), F = fenotipoEn(e.genoma, e.tanque);
        const grupos = vecinas.map((x) => (x.id === e.id ? F.grupo : fenotipoEn(x.genoma, e.tanque).grupo)).filter((x) => x != null);
        const ctx = { g: e.genoma, F, reglas: R, amb: R.tipo === "sinReglas" ? null : R.ambiente, cm: cmDe(F), grupo: F.grupo, plano: F.plano, gruposEnTanque: grupos, planosAbuelos: [] };
        c = { vecinas: vecinas.length, recetas: new Set(evaluar(ctx, () => Infinity).cumple) };
        DE_CASA.set(e.genoma, c);
    }
    return c.recetas;
}
/** La especie base de una cría «sin novedad»: todos sus progenitores son de ella y no hay otra especie en su linaje. */
function especieBaseSinMezcla(p, padres) {
    const id = padres[0]?.especie;
    if (!id || !padres.every((q) => q.especie === id && q.linajeEspecies.every((x) => x === id)))
        return null;
    const e = p.catalogo.entradas[id];
    return e && e.tipo === "especie_base" ? e : null;
}
/** Comprueba las recetas legendarias de una cría y aplica las que cumple. Devuelve el fenotipo final y lo que cumplió. */
function legendarios(p, tanque, g, F, padres) {
    const R = reglasDe(tanque);
    const ctx = {
        g, F, reglas: R, amb: R.tipo === "sinReglas" ? null : R.ambiente, cm: cmDe(F), grupo: F.grupo, plano: F.plano,
        gruposEnTanque: residentes(p, tanque).map((i) => i.d.grupo).filter((x) => x != null),
        planosAbuelos: planosDeAbuelos(padres.map((q) => nodoDe(q, "", 1))),
    };
    const ev = evaluar(ctx, (id, mismoTanque) => Math.max(0, ...padres.filter((q) => !mismoTanque || q.genoma.origen.tanque === R.id).map((q) => q.rachas?.[id] ?? 0)));
    // una especie base no descubre sola un legendario: lo que ya cumple de casa no cuenta como hallazgo de sus crías
    if (AJUSTES.legendarios.soloConNovedad && ev.cumple.length) {
        const base = especieBaseSinMezcla(p, padres);
        if (base) {
            const casa = recetasDeCasa(p, base);
            for (const id of ev.cumple.filter((x) => casa.has(x)))
                delete ev.pistas[id];
            ev.cumple = ev.cumple.filter((x) => !casa.has(x));
        }
    }
    for (const [id, idx] of Object.entries(ev.pistas)) {
        const st = (p.legendarios[id] ||= { pistas: [] });
        for (const i of idx)
            if (!st.pistas.includes(i)) {
                st.pistas.push(i);
                st.pistas.sort((a, b) => a - b);
            }
    }
    let cambio = false;
    for (const id of ev.cumple)
        cambio = aplicar(RECETA[id], ctx) || cambio;
    return { F: cambio ? fenotipoEn(g, tanque) : F, cumple: ev.cumple, rachas: ev.rachas };
}
/**
 * Nace una cría en un tanque: legendarios → rasgos y tiempos → catálogo. `puesta`: la puesta a la que pertenece (no
 * cuenta para el límite hasta que se decide). `fenotipo`: el que devuelve `cruzar` (si no se da, se calcula).
 */
export function nacer(p, tanque, g, registro, padres, puesta, salida, fenotipo) {
    const leg = legendarios(p, tanque, g, fenotipo ?? fenotipoEn(g, tanque), padres);
    const ind = esqueleto(p, tanque, g, leg.F, p.reloj.t);
    const nombre = (q) => p.catalogo.entradas[q.entrada]?.nombre ?? "";
    ind.padres = [padres[0]?.id ?? null, padres[1]?.id ?? null];
    ind.arbol = [padres[0] ? nodoDe(padres[0], nombre(padres[0]), 1) : null, padres[1] ? nodoDe(padres[1], nombre(padres[1]), 1) : null];
    if (puesta)
        ind.puesta = puesta;
    if (registro) {
        if (registro.mutaciones.length)
            ind.mutados = [...new Set(registro.mutaciones.map((m) => m.gen))].sort((a, b) => a - b);
        const letra = (x) => (x === "mezcla" ? "m" : x);
        ind.cromosomas = registro.cromosomas.map((c) => letra(c.deA)).join("") + registro.cromosomas.map((c) => letra(c.deB)).join("");
    }
    if (Object.keys(leg.rachas).length)
        ind.rachas = leg.rachas;
    const e = registrarCria(p, ind, padres, registro?.mutaciones ?? [], salida);
    p.individuos[ind.id] = ind;
    tanqueDe(p, tanque).individuos.push(ind.id);
    if (leg.cumple.length) {
        ind.legendarios = leg.cumple;
        for (const id of leg.cumple) {
            const st = (p.legendarios[id] ||= { pistas: [] });
            st.veces = (st.veces ?? 0) + 1;
            if (!e.legendarios?.includes(id))
                (e.legendarios ||= []).push(id);
            if (st.descubierto)
                continue;
            Object.assign(st, { descubierto: true, t: p.reloj.t, individuo: ind.id, entrada: e.id, tanque, generacion: g.origen.generacion });
            const l = e.linaje ? p.linajes[e.linaje] : undefined;
            l?.registro.push({ t: p.reloj.t, g: g.origen.generacion, tipo: "legendario", entrada: e.id, texto: `Rasgo legendario: ${RECETA[id].nombre}.` });
            apuntar(p, { tipo: "legendario", tanque, entrada: e.id, individuo: ind.id, texto: `Rasgo legendario descubierto: ${RECETA[id].nombre} (${e.nombre}).` }, salida);
        }
    }
    return ind;
}
/**
 * Entra en un tanque un ejemplar de una especie base (genoma de su ficha). `edad`: ms de juego que ya tiene.
 * La primera vez descubre la especie en el catálogo.
 */
export function entrarBase(p, tanque, especie, g, edad = 0) {
    g.origen = { ...g.origen, especie: especie.id };
    const ind = esqueleto(p, tanque, g, fenotipoEn(g, tanque), p.reloj.t - edad);
    const e = entradaBase(p, especie, ind);
    ind.entrada = e.id;
    ind.especie = e.id;
    ind.linajeEspecies = [e.id];
    ind.estables = GENERACIONES_ESPECIE;
    ind.rasgos = e.rasgos; // todos los de la especie comparten los rasgos clave de su entrada
    if (edad >= ind.tCrecer)
        ind.adulto = true;
    p.individuos[ind.id] = ind;
    tanqueDe(p, tanque).individuos.push(ind.id);
    alta(p, ind);
    apuntarPariente(p, ind);
    return ind;
}
/** Entra en un tanque una copia de un genoma guardado (del océano o del catálogo). Nace de nuevo, como cría. */
export function entrarReplica(p, tanque, g, entrada) {
    const e = p.catalogo.entradas[entrada];
    if (!e)
        return null;
    const ind = esqueleto(p, tanque, g, fenotipoEn(g, tanque), p.reloj.t);
    ind.entrada = e.id;
    ind.especie = e.tipo === "variante" ? e.madre ?? null : e.tipo === "en_prueba" ? null : e.id;
    ind.linajeEspecies = [...new Set([...(ind.especie ? [ind.especie] : []), ...(e.madre ? [e.madre] : [])])];
    ind.estables = e.tipo === "en_prueba" ? e.generacionesEstables ?? 1 : GENERACIONES_ESPECIE;
    p.individuos[ind.id] = ind;
    tanqueDe(p, tanque).individuos.push(ind.id);
    alta(p, ind);
    apuntarPariente(p, ind);
    return ind;
}
