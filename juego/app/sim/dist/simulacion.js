// Reloj y avance del tiempo. La simulación va por sucesos (madurez, fin de vida, decisión de puesta, cruce espontáneo),
// cada uno con su momento exacto, y se procesan en orden: el resultado no depende de en cuántos pasos se avance.
// Por eso un salto largo (app cerrada) da lo mismo que muchos pasos cortos, salvo el cálculo económico de las puestas.
import { AJUSTES, DIA, HORA } from "./ajustes.js";
import { alOceano } from "./catalogo.js";
import { apuntar, individuosDe, numeroDe } from "./estado.js";
import { azar, reglasDe, semillaDe } from "./motor.js";
import { cruceEspontaneo, debeEsperarRelevo, decidirPuesta, esperaHasta, revisarRelevos } from "./reproduccion.js";
import { tAdulto, tFin } from "./tiempos.js";
// ---------------------------------------------------------------- calendario de cruces espontáneos
const CAL = new Map();
/** Momentos (ms dentro del día) de los cruces espontáneos de un tanque en un día de juego. Depende solo de la semilla. */
export function calendarioCruces(semilla, tanque, dia) {
    const k = `${semilla}|${tanque}|${dia}|${AJUSTES.crucesMin}|${AJUSTES.crucesMax}`;
    let c = CAL.get(k);
    if (!c) {
        const rng = azar(semillaDe(`cruces|${k}`));
        const n = AJUSTES.crucesMin + rng.entero(Math.max(1, AJUSTES.crucesMax - AJUSTES.crucesMin + 1));
        c = Array.from({ length: n }, () => Math.floor(rng.random() * DIA)).sort((a, b) => a - b);
        if (CAL.size > 4000)
            CAL.clear();
        CAL.set(k, c);
    }
    return c;
}
/** Próximo cruce espontáneo de un tanque: día, índice dentro del día y momento. */
function proximoCruce(p, tq) {
    let { dia, hechos } = tq.cruces;
    for (;;) {
        const c = calendarioCruces(p.semilla, tq.id, dia);
        if (hechos < c.length)
            return { dia, i: hechos, t: dia * DIA + c[hechos] };
        dia++;
        hechos = 0;
    }
}
/** Calendario de un tanque que se abre ahora: los cruces de hoy anteriores a este momento ya no cuentan. */
export function calendarioDesde(p, tanque, t) {
    const dia = Math.floor(t / DIA);
    return { dia, hechos: calendarioCruces(p.semilla, tanque, dia).filter((x) => dia * DIA + x <= t).length };
}
const ORDEN = { madurez: 0, fin: 1, decision: 2, cruce: 3 };
const antes = (a, b) => a.t !== b.t ? a.t < b.t : a.tipo !== b.tipo ? ORDEN[a.tipo] < ORDEN[b.tipo] : a.tanque !== b.tanque ? a.tanque < b.tanque : a.n < b.n;
/** ¿Se queda para siempre? (estrella, o legendario Inmortal) */
export const noMigra = (i) => !!i.estrella || i.d.inmortal;
/** El suceso más temprano que toca hasta `hasta` (incluido), o null. Los atrasados cuentan como «ahora». */
function proximo(p, hasta) {
    let mejor = null;
    const ahora = p.reloj.t;
    const prueba = (c) => { if (c.t < ahora)
        c.t = ahora; if (c.t <= hasta && (!mejor || antes(c, mejor)))
        mejor = c; };
    let k = 0;
    for (const tq of Object.values(p.tanques)) {
        for (const id of tq.individuos) {
            const i = p.individuos[id];
            const n = numeroDe(id);
            if (!i.adulto)
                prueba({ t: tAdulto(i), tipo: "madurez", tanque: k, n, id });
            if (i.puesta == null && !i.espera && !noMigra(i))
                prueba({ t: tFin(i), tipo: "fin", tanque: k, n, id });
            // (vía lenta) la que espera con plazo se vuelve a comprobar cuando el plazo se cumple
            else if (i.espera && i.esperaHasta != null && i.puesta == null && !noMigra(i))
                prueba({ t: i.esperaHasta, tipo: "fin", tanque: k, n, id });
        }
        for (const id of tq.puestas)
            prueba({ t: p.puestas[id].decide, tipo: "decision", tanque: k, n: numeroDe(id), id });
        const c = proximoCruce(p, tq);
        prueba({ t: c.t, tipo: "cruce", tanque: k, n: 0, id: tq.id, dia: c.dia, i: c.i });
        k++;
    }
    return mejor;
}
function madurar(p, i, salida) {
    i.adulto = true;
    // cambio de sexo: cambia al llegar a adulta si en el tanque no hay nadie de su grupo del sexo que le falta
    if (i.d.sistema !== "cambio de sexo" || (i.genoma.sexo !== "macho" && i.genoma.sexo !== "hembra"))
        return;
    const cg = reglasDe(i.tanque).cruzaGrupos, falta = i.genoma.sexo === "macho" ? "hembra" : "macho";
    const hay = individuosDe(p, i.tanque).some((o) => o.id !== i.id && (cg || o.d.grupo === i.d.grupo) && (o.genoma.sexo === falta || o.genoma.sexo === "hermafrodita"));
    if (hay)
        return;
    i.genoma.sexo = falta;
    apuntar(p, { tipo: "cambio de sexo", tanque: i.tanque, individuo: i.id, entrada: i.entrada, texto: `${p.catalogo.entradas[i.entrada]?.nombre ?? "Una criatura"} ha cambiado de sexo: ahora es ${falta}.` }, salida);
    revisarRelevos(p, i.tanque);
}
function terminar(p, i, salida) {
    if (debeEsperarRelevo(p, i)) {
        i.espera = true;
        const hasta = esperaHasta(i);
        if (hasta != null && hasta > p.reloj.t)
            i.esperaHasta = hasta;
        else
            delete i.esperaHasta;
        return;
    }
    delete i.espera;
    delete i.esperaHasta;
    const nombre = p.catalogo.entradas[i.entrada]?.nombre ?? "Una criatura";
    const tanque = i.tanque;
    alOceano(p, [i], "fin de vida");
    apuntar(p, { tipo: "migración", tanque, individuo: i.id, entrada: i.entrada, texto: `${nombre} ha migrado al océano.` }, salida);
}
/** Momento (ms de juego) del próximo suceso de la partida: sirve para programar el refresco del widget o un aviso. */
export const proximoSuceso = (p) => {
    const s = proximo(p, Infinity);
    return s ? { t: s.t, tipo: s.tipo, tanque: Object.keys(p.tanques)[s.tanque] } : null;
};
/** Avanza el juego hasta el momento `t` (ms de juego). Devuelve los sucesos ocurridos, en orden. */
export function avanzarHasta(p, t, op = {}) {
    const salida = [];
    if (!(t > p.reloj.t))
        return salida;
    for (let guarda = 0;; guarda++) {
        if (guarda > 20_000_000)
            throw new Error("La simulación no termina: demasiados sucesos en un solo avance");
        const s = proximo(p, t);
        if (!s)
            break;
        p.reloj.t = s.t;
        if (s.tipo === "madurez")
            madurar(p, p.individuos[s.id], salida);
        else if (s.tipo === "fin")
            terminar(p, p.individuos[s.id], salida);
        else if (s.tipo === "decision")
            decidirPuesta(p, s.id, salida);
        else {
            const tq = p.tanques[s.id];
            tq.cruces = { dia: s.dia, hechos: s.i + 1 };
            cruceEspontaneo(p, tq.id, semillaDe(`${p.semilla}|cruce|${tq.id}|${s.dia}|${s.i}`), !!op.economico, salida);
        }
    }
    p.reloj.t = t;
    return salida;
}
/** Avanza con la app abierta: `dtReal` ms reales a la velocidad elegida por el jugador. */
export function avanzar(p, dtReal, op = {}) {
    if (!(dtReal > 0))
        return [];
    if (p.reloj.real != null)
        p.reloj.real += dtReal;
    return avanzarHasta(p, p.reloj.t + dtReal * p.reloj.velocidad, op);
}
/**
 * Pone la partida al día al abrir la app: calcula de una vez lo ocurrido desde el último avance, a la velocidad de
 * ausencia. Con el mismo estado y el mismo intervalo da siempre lo mismo. Los saltos largos usan el cálculo económico.
 */
export function ponerAlDia(p, ahoraReal, op = {}) {
    if (p.reloj.real == null) {
        p.reloj.real = ahoraReal;
        p.reloj.inicioReal ??= ahoraReal;
        return { sucesos: [], real: 0, juego: 0, recortado: false, economico: false };
    }
    const real = Math.max(0, ahoraReal - p.reloj.real);
    const velocidad = AJUSTES.velocidadAusencia ?? p.reloj.velocidad;
    const tope = AJUSTES.ausenciaMaximaDias * DIA;
    const juego = Math.min(real * velocidad, tope);
    const economico = op.economico ?? juego >= AJUSTES.ausenciaEconomicaDesdeHoras * HORA;
    const sucesos = avanzarHasta(p, p.reloj.t + juego, { economico });
    p.reloj.real = ahoraReal;
    return { sucesos, real, juego, recortado: real * velocidad > tope, economico };
}
