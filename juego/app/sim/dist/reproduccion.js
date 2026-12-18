// Reproducción en el tanque: quién se empareja con quién, la puesta, qué crías se quedan y el relevo.
// Documento: «Reproducción», «Modelo de sexo», «Compatibilidad», mecánicas 7, 8, 11 y 12.
import { AJUSTES } from "./ajustes.js";
import { alOceano, alOceanoSinMaterializar } from "./catalogo.js";
import { apuntar, emparentados, individuosDe, libres, nuevoId, residentes, tanqueDe } from "./estado.js";
import { apuntarPariente } from "./genealogia.js";
import { GENES, azar, compatibles, cruzar, diferencias, ponderado, reglasDe, tamanoDePuesta, tanqueDoc } from "./motor.js";
import { nacer } from "./nacimiento.js";
import { tJuvenil } from "./tiempos.js";
// ---------------------------------------------------------------- pareja posible (cuenta rápida, con los derivados)
function puedeCon(a, b) {
    const s = a.d.sistema, sa = a.genoma.sexo, sb = b.genoma.sexo;
    if (s === "hermafrodita")
        return true;
    if (s === "tres sexos")
        return sa !== sb;
    return (sa === "macho" && sb === "hembra") || (sa === "hembra" && sb === "macho") || sb === "hermafrodita";
}
/** ¿Podrían criar estas dos? Misma regla que `compatibles` del motor, pero con los datos ya calculados (sin expresar). */
export function parejaPosible(a, b, cruzaGrupos) {
    if (!cruzaGrupos && (a.d.grupo !== b.d.grupo || a.d.grupo == null || a.d.grupo === "✦"))
        return false;
    return puedeCon(a, b) || puedeCon(b, a);
}
const criaSola = (i) => i.d.sistema === "partenogenesis";
function hayPareja(l, cruzaGrupos) {
    if (l.some(criaSola))
        return true;
    for (let i = 0; i < l.length; i++)
        for (let j = i + 1; j < l.length; j++)
            if (parejaPosible(l[i], l[j], cruzaGrupos))
                return true;
    return false;
}
/**
 * Relevo: ¿debe esperar esta criatura antes de migrar? Sí cuando con ella hay en el tanque alguien de su grupo capaz
 * de criar y sin ella no quedaría nadie (cuentan todos: adultos, juveniles y crías sin decidir).
 */
export function debeEsperarRelevo(p, x) {
    if (!AJUSTES.relevoAntesDeMigrar)
        return false;
    const cg = reglasDe(x.tanque).cruzaGrupos;
    // vía lenta: la última de una forma en prueba (o su última pareja) espera, con plazo, a dejar descendencia de su forma
    const hasta = esperaHasta(x);
    if (hasta != null && p.reloj.t < hasta) {
        const forma = individuosDe(p, x.tanque).filter((i) => i.id !== x.id && i.entrada === x.entrada);
        if (!forma.length || (forma.some((o) => parejaPosible(x, o, cg)) && !hayPareja(forma, cg)))
            return true;
    }
    if (AJUSTES.relevoPorEspecie) {
        // por especie: espera si con ella su especie puede criar en el tanque y sin ella no
        const suyas = individuosDe(p, x.tanque).filter((i) => i.id !== x.id && especieDe(i) === especieDe(x));
        if ((criaSola(x) || suyas.some((o) => parejaPosible(x, o, cg))) && !hayPareja(suyas, cg))
            return true;
    }
    const otros = individuosDe(p, x.tanque).filter((i) => i.id !== x.id && (cg || i.d.grupo === x.d.grupo));
    if (!(criaSola(x) || otros.some((o) => parejaPosible(x, o, cg))))
        return false;
    return !hayPareja(otros, cg);
}
/** Las que esperaban relevo vuelven a comprobarse (se llama cuando cambia quién vive en el tanque). */
export function revisarRelevos(p, tanque) {
    for (const i of individuosDe(p, tanque))
        if (i.espera) {
            delete i.espera;
            delete i.esperaHasta;
        }
}
/**
 * Vía lenta: momento hasta el que espera, como mucho, la última de una forma en prueba antes de migrar (null si no le
 * toca: no es una forma en prueba de una sola especie, o la vía lenta está desactivada).
 */
export function esperaHasta(x) {
    const V = AJUSTES.viaLenta;
    return enPruebaDeLinaje(x) && V.esperaVidas > 0 ? x.nace + x.tVida * (1 + V.esperaVidas) : null;
}
// ---------------------------------------------------------------- elegir pareja
const pesoDe = (i) => (i.d.vistoso ? AJUSTES.pesoVistoso : 1);
/** Orden de una lista por sorteo ponderado sin reemplazo. */
function sorteo(l, pesos, rng) {
    const resto = [...l], w = [...pesos], out = [];
    while (resto.length) {
        const k = ponderado(w, rng);
        if (k < 0)
            break;
        out.push(resto[k]);
        resto.splice(k, 1);
        w.splice(k, 1);
    }
    return out;
}
const especieDe = (i) => i.especie ?? i.entrada;
/** Vía lenta: forma en prueba nacida dentro de una sola especie (por mutación, no por mezcla de especies). */
function enPruebaDeLinaje(i) {
    return AJUSTES.viaLenta.activa && i.especie == null && i.linajeEspecies.length === 1;
}
/** Con quién cría sola: una forma en prueba de una sola especie cuenta, para criar, como de esa especie. */
const especieParaCriar = (i) => (enPruebaDeLinaje(i) ? i.linajeEspecies[0] : especieDe(i));
const joven = (p, o) => p.reloj.t - o.nace < 0.5 * o.tVida;
/**
 * ¿Hay en el tanque pareja posible de su especie (o de una variante suya)? Cuentan las residentes aunque aún sean
 * jóvenes: mientras la haya, no se mezcla sola con otra especie (ajuste `mezclaEspontanea`).
 */
export function tieneParejaDeSuEspecie(p, a, cruzaGrupos = reglasDe(a.tanque).cruzaGrupos) {
    const e = especieParaCriar(a);
    return residentes(p, a.tanque).some((b) => b.id !== a.id && especieParaCriar(b) === e && parejaPosible(a, b, cruzaGrupos));
}
/** Adultas que pueden criar por su cuenta en el tanque. */
export function reproductoras(p, tanque) {
    const fantasia = reglasDe(tanque).fantasia;
    return residentes(p, tanque).filter((i) => i.adulto && (fantasia || !AJUSTES.soloCrianLasQueEncajan || i.d.encaja));
}
/**
 * Cruce espontáneo de un tanque (uno de los 1 o 2 del día). No ocurre si no hay hueco, si ya hay una puesta sin
 * decidir o si no hay pareja. Devuelve la puesta, o null.
 */
export function cruceEspontaneo(p, tanque, semilla, economico, salida) {
    const tq = tanqueDe(p, tanque);
    if (!tq.espontaneos || libres(p, tanque) <= 0 || tq.puestas.length >= AJUSTES.puestasPendientesMax)
        return null;
    const R = reglasDe(tanque), rng = azar(semilla);
    const pool = reproductoras(p, tanque);
    const solas = new Map();
    const V = AJUSTES.viaLenta;
    // vía lenta: a una criatura de una forma en prueba le toca criar más a menudo
    const pesoTurno = (i) => pesoDe(i) * (enPruebaDeLinaje(i) ? V.pesoEnPrueba : 1);
    for (const a of sorteo(pool, pool.map(pesoTurno), rng)) {
        if (criaSola(a) && !AJUSTES.partenogenesisSoloSinPareja)
            return ponerPuesta(p, tanque, a, null, "espontáneo", rng.semilla(), economico, salida);
        let posibles = pool.filter((b) => b.id !== a.id && parejaPosible(a, b, R.cruzaGrupos));
        const modo = AJUSTES.mezclaEspontanea;
        if (modo !== "siempre") {
            // dentro de su especie mientras tenga con quién; si no tiene a nadie, solo con otras que tampoco tengan
            // (quien cría sola —partenogénesis— no está «sin pareja»: no le hace falta; ajuste `partenogenesisCuentaComoPareja`)
            const sola = (x) => { let v = solas.get(x.id); if (v === undefined) {
                v = !(AJUSTES.partenogenesisCuentaComoPareja && criaSola(x)) && !tieneParejaDeSuEspecie(p, x, R.cruzaGrupos);
                solas.set(x.id, v);
            } return v; };
            if (!sola(a) || modo === "nunca")
                posibles = posibles.filter((b) => especieParaCriar(b) === especieParaCriar(a));
            else
                posibles = posibles.filter((b) => sola(b));
        }
        // vía lenta: dentro de su especie, prefiere a las de su misma forma (misma variante, misma forma en prueba); con
        // mezcla libre («siempre») no se aplica: ahí manda `preferenciaMismaEspecie`
        const pesos = posibles.map((b) => pesoDe(b) * (especieDe(a) === especieDe(b) ? AJUSTES.preferenciaMismaEspecie : 1) * (V.activa && modo !== "siempre" && a.entrada === b.entrada ? V.preferenciaMismaForma : 1));
        for (const b of sorteo(posibles, pesos, rng)) {
            if (compatibles(a.genoma, b.genoma, tanque).ok)
                return ponerPuesta(p, tanque, a, b, "espontáneo", rng.semilla(), economico, salida);
        }
        if (criaSola(a))
            return ponerPuesta(p, tanque, a, null, "espontáneo", rng.semilla(), economico, salida);
    }
    return null;
}
// ---------------------------------------------------------------- puesta
const mediana = (l) => { const s = [...l].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const DEFENSAS = () => GENES[57].alelos.filter((a) => !a.bloqueado && !/^ningun/.test(a.nombre)).map((a) => a.nombre);
/** Opciones de reglas de un cruce en este tanque: tasa del jugador, regla de isla (tanques S) y coevolución. */
export function reglasDelCruce(p, tanque, padres) {
    const tq = tanqueDe(p, tanque), op = {};
    if (tq.tasaMutacion != null)
        op.tasaMutacion = tq.tasaMutacion;
    const viven = residentes(p, tanque);
    if (tanqueDoc(tanque)?.tamano === "S" && viven.length)
        op.tamanoMedianoCm = mediana(viven.map((i) => i.d.cm));
    const f = AJUSTES.coevolucion;
    if (f > 0 && viven.some((i) => i.d.cazador)) {
        const extra = [];
        // el cazador que convive con criaturas de su tamaño o menores; las presas que conviven con un cazador de su tamaño o mayor
        if (padres.some((q) => q.d.cazador && viven.some((o) => o.id !== q.id && o.d.cm <= q.d.cm)))
            extra.push({ gen: 15, alelos: ["placas trituradoras"], factor: f, motivo: "coevolución: cazador" });
        if (padres.some((q) => !q.d.cazador && viven.some((o) => o.d.cazador && o.d.cm >= q.d.cm)))
            extra.push({ gen: 57, alelos: DEFENSAS(), factor: f, motivo: "coevolución: presa" });
        if (extra.length)
            op.sesgosExtra = extra;
    }
    return op;
}
/**
 * Pone una puesta de `a` y `b` (o de `a` sola) y hace nacer a sus crías. No comprueba nada: quien llama ya sabe que
 * pueden criar. Con `economico`, solo se materializan las crías que podrían quedarse (ajustes de ausencia).
 */
export function ponerPuesta(p, tanque, a, b, origen, semilla, economico, salida) {
    const tq = tanqueDe(p, tanque);
    const madre = b && a.genoma.sexo !== "hembra" && b.genoma.sexo === "hembra" ? b : a;
    const total = Math.max(1, tamanoDePuesta(madre.genoma, tanque));
    const n = economico ? Math.min(total, Math.max(1, Math.max(0, libres(p, tanque)) * AJUSTES.ausenciaFactorLibres + AJUSTES.ausenciaCriasExtra)) : total;
    const opR = reglasDelCruce(p, tanque, b ? [a, b] : [a]);
    const R = Object.keys(opR).length ? reglasDe(tanque, opR) : reglasDe(tanque);
    const pu = { id: nuevoId(p, "puesta"), tanque, t: p.reloj.t, decide: p.reloj.t, padres: [a.id, b?.id ?? null], origen, total, sinMaterializar: total - n, entradaMadre: madre.entrada, crias: [] };
    p.puestas[pu.id] = pu;
    tq.puestas.push(pu.id);
    const padres = b ? [a, b] : [a];
    const opciones = { tanque: R, semilla, sinComprobar: true, emparentados: !!b && emparentados(a, b), especiesDistintas: !!b && especieDe(a) !== especieDe(b) };
    let decide = Infinity;
    for (let i = 0; i < n; i++) {
        const { cria, registro, fenotipo } = cruzar(a.genoma, b ? b.genoma : null, { ...opciones, serie: i });
        const ind = nacer(p, tanque, cria, registro, padres, pu.id, salida, fenotipo);
        pu.crias.push(ind.id);
        decide = Math.min(decide, tJuvenil(ind));
    }
    pu.decide = decide;
    const nombre = (i) => p.catalogo.entradas[i.entrada]?.nombre ?? "criatura";
    apuntar(p, { tipo: "cruce", tanque, n: total, texto: `${origen === "forzado" ? "Cruce elegido" : "Cruce espontáneo"}: ${nombre(a)}${b ? ` × ${nombre(b)}` : " (sola)"}. Puesta de ${total}.` }, salida);
    revisarRelevos(p, tanque);
    return pu;
}
// ---------------------------------------------------------------- qué crías se quedan
function distancia(a, b) {
    return diferencias(a.rasgos, b.rasgos).length + (a.genoma.sexo !== b.genoma.sexo ? AJUSTES.pesoSexoDistinto : 0) + (a.d.fino !== b.d.fino ? AJUSTES.pesoFinoDistinto : 0);
}
/**
 * Reparto de una puesta (ajuste `repartoPuesta`): cuántas crías puede dejar la app como mucho (`tope`) y cuántos
 * huecos quedan reservados para que las demás especies del tanque puedan relevarse (`reserva`).
 * `libresApp`: huecos que quedan después de las crías elegidas por el jugador.
 */
function reparto(p, pu, crias, conjunto, libresApp, cg) {
    const R = AJUSTES.repartoPuesta;
    const especies = new Map();
    for (const o of conjunto) {
        const k = especieDe(o);
        const l = especies.get(k);
        if (l)
            l.push(o);
        else
            especies.set(k, [o]);
    }
    const propias = new Set();
    for (const c of crias) {
        propias.add(especieDe(c));
        propias.add(especieParaCriar(c));
    }
    for (const id of pu.padres) {
        const q = id ? p.individuos[id] : undefined;
        if (q) {
            propias.add(especieDe(q));
            propias.add(especieParaCriar(q));
        }
    }
    const tope = Math.min(R.topeMax, Math.max(R.topeMin, Math.ceil(libresApp / Math.max(R.repartoMin, especies.size))));
    let reserva = 0;
    for (const [k, suyas] of especies) {
        if (propias.has(k) || !hayPareja(suyas, cg))
            continue; // la de la puesta no se reserva a sí misma; la que no puede criar aquí, tampoco
        const jovenes = suyas.filter((o) => joven(p, o));
        if (hayPareja(jovenes, cg))
            continue;
        reserva += Math.min(R.reservaPorEspecie, jovenes.length ? 1 : 2);
    }
    return { tope, reserva: Math.min(reserva, R.reservaMaxima), especies: especies.size };
}
/**
 * Para la interfaz: cómo se repartiría ahora una puesta sin decidir. `huecos`: sitios libres en el tanque; `tope`:
 * crías que dejaría la app como mucho (sin contar las de relevo); `reserva`: huecos guardados para otras especies.
 * Con el reparto desactivado, `tope` son todos los huecos y `reserva` es 0.
 */
export function repartoDePuesta(p, id) {
    const pu = p.puestas[id];
    if (!pu)
        return null;
    const cg = reglasDe(pu.tanque).cruzaGrupos, huecos = Math.max(0, libres(p, pu.tanque));
    const crias = pu.crias.map((x) => p.individuos[x]).filter((i) => !!i && i.puesta === id);
    if (!AJUSTES.repartoPuesta.activo)
        return { huecos, tope: huecos, reserva: 0, especies: 0 };
    const elegidas = Math.min(huecos, crias.filter((c) => c.elegida === true).length);
    return { huecos, ...reparto(p, pu, crias, residentes(p, pu.tanque), huecos - elegidas, cg) };
}
/**
 * Decide una puesta: se quedan primero las que eligió el jugador y, si queda hueco, las más distintas entre sí y de las
 * que ya viven en el tanque (la que haría posible la primera pareja de su grupo va delante). El resto va al océano.
 */
export function decidirPuesta(p, id, salida) {
    const pu = p.puestas[id];
    if (!pu)
        return { quedan: [], alOceano: 0 };
    const tanque = pu.tanque, tq = tanqueDe(p, tanque), cg = reglasDe(tanque).cruzaGrupos;
    const crias = pu.crias.map((x) => p.individuos[x]).filter((i) => !!i && i.puesta === id);
    const hueco = Math.max(0, libres(p, tanque));
    const quedan = [], fuera = [], dudosas = [];
    for (const c of crias) {
        if (c.elegida === true && quedan.length < hueco)
            quedan.push(c);
        else if (c.elegida === false || c.elegida === true)
            fuera.push(c);
        else
            dudosas.push(c);
    }
    const conjunto = [...residentes(p, tanque), ...quedan];
    const cerca = dudosas.map((c) => Math.min(Infinity, ...conjunto.map((o) => distancia(c, o))));
    // reparto: tope de crías que deja la app por puesta y huecos reservados a las demás especies (ajuste `repartoPuesta`)
    const rep = AJUSTES.repartoPuesta.activo ? reparto(p, pu, crias, conjunto, hueco - quedan.length, cg) : null;
    const V = AJUSTES.viaLenta;
    let porApp = 0, formasNuevas = 0;
    while (quedan.length < hueco && dudosas.length) {
        const sinPareja = new Map(); // por grupo: ¿aún no hay pareja posible en el tanque?
        const falta = (c) => {
            const k = cg ? "*" : c.d.grupo ?? "?";
            let v = sinPareja.get(k);
            if (v === undefined) {
                v = !hayPareja(conjunto.filter((o) => cg || o.d.grupo === c.d.grupo), cg);
                sinPareja.set(k, v);
            }
            return v;
        };
        // relevo por especie: +60 si con ella su especie pasa a tener pareja; +30 si sus mayores (adultas) aún no tienen
        // una pareja joven que las sustituya y ella la completa o la empieza
        // (vía lenta: una forma en prueba de una sola especie se releva como una especie pequeña: la primera de su forma se
        // queda —hasta dos formas por puesta—, y después la que le da pareja o una más joven que la continúe)
        const relevoDeEspecie = (c) => {
            const forma = c.especie == null;
            if (forma && !enPruebaDeLinaje(c))
                return 0;
            const suyas = conjunto.filter((o) => (forma ? o.entrada === c.entrada : especieDe(o) === especieDe(c)));
            // nadie de su especie en el tanque (sus mayores se fueron con la puesta ya puesta): con el reparto, es ella quien
            // la continúa (antes se quedaba sin más, porque había hueco para todas)
            if (!suyas.length)
                return forma ? (formasNuevas < 2 ? V.bonoForma : 0) : rep ? 60 : 0;
            const jovenes = suyas.filter((o) => joven(p, o));
            if (!hayPareja(suyas, cg))
                return suyas.some((o) => parejaPosible(c, o, cg)) ? 60 : forma && !jovenes.length ? 30 : 0;
            if (hayPareja(jovenes, cg))
                return 0;
            return !jovenes.length || jovenes.some((o) => parejaPosible(c, o, cg)) ? 30 : 0;
        };
        let mejor = -1, nota = -Infinity, mejorRelevo = -1, notaRelevo = -Infinity;
        dudosas.forEach((c, i) => {
            let x = cerca[i] === Infinity ? 0 : cerca[i], bono = 0;
            if (AJUSTES.relevoAntesDeMigrar && falta(c) && (criaSola(c) || conjunto.some((o) => parejaPosible(c, o, cg))))
                bono += 100;
            // y por especie: la cría que da a su especie la pareja que le falta, o una pareja de repuesto para sus mayores
            if (AJUSTES.relevoAntesDeMigrar && AJUSTES.relevoPorEspecie)
                bono += relevoDeEspecie(c);
            // el relevo de una especie se parece a ella: entre dos crías de relevo, antes la que es de la especie sin más
            if (rep && bono > 0 && c.entrada === c.especie)
                bono += 5;
            x += bono;
            if (x > nota) {
                nota = x;
                mejor = i;
            }
            if (bono > 0 && x > notaRelevo) {
                notaRelevo = x;
                mejorRelevo = i;
            }
        });
        // una cría que no es relevo solo se queda si no pasa del tope y deja libres los huecos reservados a las demás
        // (el tope cuenta las que se quedan «porque sí», no las de relevo)
        if (rep && mejor !== mejorRelevo && (porApp >= rep.tope || hueco - quedan.length <= rep.reserva)) {
            if (mejorRelevo < 0)
                break;
            mejor = mejorRelevo;
        }
        if (mejor !== mejorRelevo)
            porApp++;
        const c = dudosas.splice(mejor, 1)[0];
        cerca.splice(mejor, 1);
        if (c.especie == null && !conjunto.some((o) => o.entrada === c.entrada))
            formasNuevas++;
        quedan.push(c);
        conjunto.push(c);
        dudosas.forEach((o, i) => { cerca[i] = Math.min(cerca[i], distancia(o, c)); });
    }
    fuera.push(...dudosas);
    const sinSitio = fuera.filter((c) => c.elegida === true).length;
    if (sinSitio)
        apuntar(p, { tipo: "aviso", tanque, n: sinSitio, texto: `No había hueco para ${sinSitio === 1 ? "una cría elegida" : `${sinSitio} crías elegidas`}: ${sinSitio === 1 ? "ha ido" : "han ido"} al océano.` }, salida);
    for (const c of quedan) {
        delete c.puesta;
        delete c.elegida;
        apuntarPariente(p, c);
    }
    const gen = crias[0]?.genoma.origen.generacion ?? 0;
    delete p.puestas[id];
    tq.puestas = tq.puestas.filter((x) => x !== id);
    alOceano(p, fuera, "crías no elegidas");
    alOceanoSinMaterializar(p, pu.sinMaterializar, pu.entradaMadre, tanque, gen);
    const van = fuera.length + pu.sinMaterializar;
    apuntar(p, { tipo: "puesta decidida", tanque, n: quedan.length, texto: `De la puesta de ${pu.total}, ${quedan.length === 1 ? "se queda 1 cría" : `se quedan ${quedan.length} crías`} y ${van} ${van === 1 ? "va" : "van"} al océano.` }, salida);
    revisarRelevos(p, tanque);
    return { quedan: quedan.map((c) => c.id), alOceano: van };
}
