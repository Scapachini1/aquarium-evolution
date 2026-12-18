// Acciones del jugador (y de la app en su nombre): abrir tanques, soltar especies, forzar cruces, elegir crías, mover,
// soltar al océano, estrellas, velocidad… Ninguna lanza por una regla del juego: devuelven `{ ok: false, motivo }`.
import { AJUSTES } from "./ajustes.js";
import { puedeVivir } from "./ambiente.js";
import { alOceano } from "./catalogo.js";
import { apuntar, derivar, fenotipoEn, libres, residentes } from "./estado.js";
import { apuntarPariente } from "./genealogia.js";
import { TASA_MAXIMA, azar, clonar, compatibles, rasgosClave, reglasDe, semillaDe, tanqueDoc } from "./motor.js";
import { entrarBase, entrarReplica } from "./nacimiento.js";
import { decidirPuesta, ponerPuesta, revisarRelevos } from "./reproduccion.js";
import { calendarioDesde } from "./simulacion.js";
const no = (motivo) => ({ ok: false, motivo });
const nombreDe = (p, i) => p.catalogo.entradas[i.entrada]?.nombre ?? "La criatura";
/**
 * Abre un tanque (vacío). Con la progresión activa en la partida (`p.progresion.activa`; provisional, ver
 * `AJUSTES.progresion`) hace falta una llave: el primer tanque no la gasta. Sin ella, se abre sin más.
 */
export function abrirTanque(p, id) {
    const doc = tanqueDoc(id);
    if (!doc)
        return no(`No existe el tanque «${id}».`);
    if (p.tanques[doc.id])
        return no("Ese tanque ya está abierto.");
    if (Object.keys(p.tanques).length > 0) {
        const pr = progresion(p);
        if (!pr.libre && pr.llaves <= 0)
            return no(`Aún no tienes llave para otro tanque: ${pr.faltan === 1 ? "falta 1 nacimiento" : `faltan ${pr.faltan} nacimientos`}.`);
    }
    p.tanques[doc.id] = { id: doc.id, abierto: p.reloj.t, individuos: [], puestas: [], cruces: calendarioDesde(p, doc.id, p.reloj.t), tasaMutacion: null, espontaneos: true };
    return { ok: true };
}
/** ¿Cabe y puede vivir este genoma en el tanque? */
function admite(p, tanque, g) {
    if (!p.tanques[tanque])
        return no("Ese tanque no está abierto.");
    if (libres(p, tanque) <= 0)
        return no("El tanque está lleno.");
    const e = puedeVivir(g, tanque);
    return e.ok ? { ok: true } : no(`No puede vivir en ese tanque. ${e.motivos.join(" ")}`);
}
/** Suelta en un tanque un ejemplar de una especie base. La primera vez la descubre en el catálogo. */
export function soltarEspecie(p, banco, tanque, especie, op = {}) {
    const e = banco.especies[especie];
    if (!e)
        return no(`No existe la especie base «${especie}».`);
    if (banco.sinGenoma.includes(especie))
        return no(`${e.nombre} aún no tiene genoma: ${banco.motivos?.[especie] ?? "falta el puente de su plano corporal"}.`);
    const n = p.cuenta.individuo + 1;
    const g = banco.genoma(especie, { sexo: op.sexo ?? (n % 2 ? "hembra" : "macho"), semilla: semillaDe(`${p.semilla}|base|${especie}|${n}`) });
    const cabe = admite(p, tanque, g);
    if (!cabe.ok)
        return cabe;
    const ind = entrarBase(p, tanque, e, g);
    const edad = op.edad == null ? ind.tCrecer : Math.round(Math.max(0, op.edad) * ind.tVida);
    ind.nace = p.reloj.t - edad;
    ind.adulto = edad >= ind.tCrecer;
    revisarRelevos(p, tanque);
    return { ok: true, individuo: ind.id };
}
/**
 * Puebla un tanque recién abierto: `porEspecie` ejemplares de cada especie base suya que tenga genoma (sexos alternos y
 * edades repartidas para que no se vayan todas a la vez), hasta llenar. Es la progresión mínima: ver DUDAS.md.
 */
export function poblarInicial(p, banco, tanque, op = {}) {
    if (!p.tanques[tanque])
        return no("Ese tanque no está abierto.");
    const lista = (op.especies ?? banco.porTanque[tanque] ?? []).filter((id) => !banco.sinGenoma.includes(id));
    const rng = azar(semillaDe(`${p.semilla}|poblar|${tanque}`));
    const individuos = [];
    for (let vuelta = 0; vuelta < (op.porEspecie ?? AJUSTES.inicialPorEspecie); vuelta++) {
        for (const [k, id] of lista.entries()) {
            // adultas, con entre nada y `edadInicialMax` de su vida adulta ya pasada
            // sexos alternos; en la segunda vuelta, al revés, para que los dos de cada especie sean hembra y macho
            const r = soltarEspecie(p, banco, tanque, id, { sexo: (k + vuelta) % 2 ? "macho" : "hembra" });
            if (!r.ok)
                continue;
            const ind = p.individuos[r.individuo];
            ind.nace = p.reloj.t - Math.round(ind.tCrecer + rng.random() * AJUSTES.edadInicialMax * (ind.tVida - ind.tCrecer));
            individuos.push(ind.id);
        }
    }
    return { ok: true, individuos };
}
/** Cruce elegido por el jugador. Hace falta que las dos sean adultas, vivan en el mismo tanque y sean compatibles. */
export function forzarCruce(p, a, b) {
    const A = p.individuos[a], B = b == null ? null : p.individuos[b];
    if (!A || (b != null && !B))
        return no("Esa criatura ya no está en ningún tanque.");
    if (B && A.id === B.id)
        return no("Hacen falta dos criaturas distintas.");
    if (B && A.tanque !== B.tanque)
        return no("Tienen que vivir en el mismo tanque.");
    for (const x of B ? [A, B] : [A])
        if (!x.adulto || x.puesta != null)
            return no(`${nombreDe(p, x)} aún no es adulta.`);
    if (!B && A.d.sistema !== "partenogenesis")
        return no("Solo cría sola una criatura con partenogénesis.");
    if (B) {
        const c = compatibles(A.genoma, B.genoma, A.tanque);
        if (!c.ok)
            return no(c.motivo ?? "No son compatibles.");
    }
    const pu = ponerPuesta(p, A.tanque, A, B, "forzado", semillaDe(`${p.semilla}|forzado|${++p.cuenta.forzado}`), false);
    return { ok: true, puesta: pu.id, crias: [...pu.crias] };
}
/** El jugador elige si una cría de una puesta sin decidir se queda (true), se va (false) o lo deja a la app (null). */
export function elegirCria(p, id, quedarse) {
    const i = p.individuos[id];
    if (!i || i.puesta == null)
        return no("Esa cría ya no está pendiente de decisión.");
    if (quedarse == null)
        delete i.elegida;
    else
        i.elegida = quedarse;
    return { ok: true };
}
/** Decide ya una puesta (sin esperar a que lleguen a juveniles). */
export function decidirAhora(p, puesta) {
    if (!p.puestas[puesta])
        return no("Esa puesta ya está decidida.");
    return { ok: true, ...decidirPuesta(p, puesta) };
}
/** Suelta una criatura al océano (su genoma queda guardado). */
export function soltarAlOceano(p, id) {
    const i = p.individuos[id];
    if (!i)
        return no("Esa criatura ya no está en ningún tanque.");
    const tanque = i.tanque, nombre = nombreDe(p, i);
    if (i.puesta != null) {
        const pu = p.puestas[i.puesta];
        if (pu)
            pu.crias = pu.crias.filter((x) => x !== id);
    }
    alOceano(p, [i], "soltada");
    apuntar(p, { tipo: "migración", tanque, individuo: id, entrada: i.entrada, texto: `${nombre} ha sido soltada al océano.` });
    revisarRelevos(p, tanque);
    return { ok: true };
}
/** Mueve una criatura a otro tanque abierto, si cabe y puede vivir allí. */
export function moverATanque(p, id, tanque) {
    const i = p.individuos[id];
    if (!i)
        return no("Esa criatura ya no está en ningún tanque.");
    if (i.puesta != null)
        return no("Es una cría de una puesta sin decidir: decide primero si se queda.");
    const destino = tanqueDoc(tanque)?.id ?? tanque;
    if (destino === i.tanque)
        return no("Ya vive en ese tanque.");
    const cabe = admite(p, destino, i.genoma);
    if (!cabe.ok)
        return cabe;
    const origen = i.tanque;
    p.tanques[origen].individuos = p.tanques[origen].individuos.filter((x) => x !== id);
    p.tanques[destino].individuos.push(id);
    i.tanque = destino;
    delete i.espera;
    const F = fenotipoEn(i.genoma, destino);
    i.d = derivar(i.genoma, destino, F);
    i.rasgos = rasgosClave(i.genoma, { tanque: destino }, F);
    apuntarPariente(p, i);
    revisarRelevos(p, origen);
    revisarRelevos(p, destino);
    return { ok: true };
}
/** Estrella de una criatura: mientras la tenga no migra al océano. */
export function marcarEstrella(p, id, si) {
    const i = p.individuos[id];
    if (!i)
        return no("Esa criatura ya no está en ningún tanque.");
    if (si)
        i.estrella = true;
    else
        delete i.estrella;
    return { ok: true };
}
/** Estrella de una entrada del catálogo (favorita del álbum; no cambia nada en los tanques). */
export function marcarEstrellaEntrada(p, entrada, si) {
    const e = p.catalogo.entradas[entrada];
    if (!e)
        return no("Esa entrada no está en el catálogo.");
    if (si)
        e.estrella = true;
    else
        delete e.estrella;
    return { ok: true };
}
/** Nombre propio de una criatura (el de su ficha; el del catálogo es el de su forma). Vacío o null lo quita. */
export function nombrarIndividuo(p, id, nombre) {
    const i = p.individuos[id];
    if (!i)
        return no("Esa criatura ya no está en ningún tanque.");
    const n = (nombre ?? "").trim().slice(0, 40);
    if (n)
        i.nombre = n;
    else
        delete i.nombre;
    if (i.puesta == null)
        apuntarPariente(p, i);
    return { ok: true };
}
export function renombrar(p, entrada, nombres) {
    const e = p.catalogo.entradas[entrada];
    if (!e)
        return no("Esa entrada no está en el catálogo.");
    if (nombres.nombre?.trim())
        e.nombre = nombres.nombre.trim();
    if (nombres.cientifico?.trim())
        e.cientifico = nombres.cientifico.trim();
    e.nombreEditado = true;
    return { ok: true };
}
/** Velocidad del juego con la app abierta (0 = pausa). */
export function ponerVelocidad(p, v) {
    if (!(v >= 0) || v > AJUSTES.velocidadMaxima)
        return no(`La velocidad va de 0 a ${AJUSTES.velocidadMaxima}.`);
    p.reloj.velocidad = v;
    return { ok: true };
}
/** Tasa de mutación de un tanque (0 a 0,10); null vuelve a la del tanque. En Sin reglas siempre es 0,10. */
export function ponerTasaMutacion(p, tanque, tasa) {
    const tq = p.tanques[tanque];
    if (!tq)
        return no("Ese tanque no está abierto.");
    if (tasa != null && (!(tasa >= 0) || tasa > TASA_MAXIMA))
        return no(`La tasa de mutación va de 0 a ${TASA_MAXIMA}.`);
    if (reglasDe(tanque).tipo === "sinReglas" && tasa != null)
        return no("En Sin reglas la tasa de mutación es fija.");
    tq.tasaMutacion = tasa;
    return { ok: true };
}
/** Activa o para los cruces espontáneos de un tanque. */
export function ponerEspontaneos(p, tanque, si) {
    const tq = p.tanques[tanque];
    if (!tq)
        return no("Ese tanque no está abierto.");
    tq.espontaneos = si;
    return { ok: true };
}
/**
 * Replica en un tanque un genoma guardado: el representativo de una entrada del catálogo (`{ entrada }`) o el de una
 * llegada reciente al océano (`{ llegada }`, su posición en `oceano.llegadas`). Entra como cría recién nacida.
 */
export function replicar(p, origen, tanque) {
    let g, entrada;
    if ("entrada" in origen) {
        entrada = origen.entrada;
        g = p.catalogo.entradas[entrada]?.genoma;
    }
    else {
        const ll = p.oceano.llegadas[origen.llegada];
        entrada = ll?.entrada ?? "";
        g = ll?.genoma;
    }
    if (!g)
        return no("Ese genoma ya no está guardado.");
    if (!p.catalogo.entradas[entrada])
        return no("Su entrada ya no está en el catálogo (era una criatura en prueba que no se mantuvo).");
    const copia = clonar(g); // misma semilla: la réplica se ve igual que el original
    const destino = tanqueDoc(tanque)?.id ?? tanque;
    const cabe = admite(p, destino, copia);
    if (!cabe.ok)
        return cabe;
    const ind = entrarReplica(p, destino, copia, entrada);
    if (!ind)
        return no("No se ha podido replicar.");
    revisarRelevos(p, destino);
    return { ok: true, individuo: ind.id };
}
/** Activa o desactiva la progresión (llaves de tanques) de esta partida. No se pierde nada al cambiarla. */
export function ponerProgresion(p, activa) {
    p.progresion = { activa: !!activa };
    return { ok: true };
}
/** Criaturas de otros tanques que viven ahora en este (visitantes), por entrada. */
export function visitantes(p, tanque) {
    const m = new Map();
    for (const i of residentes(p, tanque))
        if (i.genoma.origen.tanque !== tanque)
            m.set(i.entrada, (m.get(i.entrada) ?? 0) + 1);
    return [...m].map(([entrada, vivas]) => ({ entrada, vivas }));
}
/**
 * Progresión mínima (provisional; `AJUSTES.progresion`): cuántos tanques se pueden abrir todavía. Una llave por cada
 * `nacimientosPorTanque` nacimientos de toda la partida; el primer tanque no gasta llave. Sin castigos: nunca baja
 * salvo al abrir un tanque. Con la progresión desactivada, `libre` es true y no hay nada que contar.
 */
export function progresion(p) {
    const A = AJUSTES.progresion, nacimientos = p.catalogo.totales.eclosiones, cada = Math.max(1, A.nacimientosPorTanque);
    const ganadas = A.llavesIniciales + Math.floor(nacimientos / cada);
    const gastadas = Math.max(0, Object.keys(p.tanques).length - 1);
    return { libre: !(p.progresion?.activa ?? A.activa), llaves: Math.max(0, ganadas - gastadas), ganadas, nacimientos, faltan: cada - (nacimientos % cada), cada };
}
