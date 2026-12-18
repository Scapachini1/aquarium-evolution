// Tiempos de vida: cuánto tarda en crecer y cuánto vive una criatura, y en qué etapa está.
// Documento: «Tiempos» (tabla a 1×), genes 86 (velocidad de crecimiento) y 87 (longevidad).
import { AJUSTES, HORA } from "./ajustes.js";
import { azar } from "./motor.js";
/** Horas hasta adulto a 1× para un tamaño adulto en cm (tabla del documento, interpolada por el logaritmo del tamaño). */
export function horasHastaAdulto(cm) {
    const T = AJUSTES.crecimiento;
    if (!(cm > T[0][0]))
        return T[0][1];
    for (let i = 1; i < T.length; i++) {
        const [c0, h0] = T[i - 1], [c1, h1] = T[i];
        if (cm <= c1)
            return h0 + (h1 - h0) * (Math.log(cm / c0) / Math.log(c1 / c0));
    }
    return T[T.length - 1][1];
}
/** Gen 86 (0..1) → multiplicador del tiempo de crecimiento (escala logarítmica: 0,5 = ×1). */
export const multCrecimiento = (v) => AJUSTES.crecimientoMin * Math.pow(AJUSTES.crecimientoMax / AJUSTES.crecimientoMin, v);
/** Gen 87 (0..1) → cuántas veces el tiempo de crecimiento dura la vida (escala logarítmica: 0,5 = ×10). */
export const multVida = (v) => AJUSTES.vidaMin * Math.pow(AJUSTES.vidaMax / AJUSTES.vidaMin, v);
/**
 * Tiempo hasta adulto y vida total (ms de juego) de un individuo. `semilla` es la del genoma: fija su variación
 * individual de vida (ajuste `variacionVida`).
 */
export function tiemposDe(cm, gen86, gen87, semilla) {
    const tCrecer = Math.max(1, Math.round(horasHastaAdulto(cm) * multCrecimiento(gen86) * HORA));
    const u = azar(semilla, 8701).random() * 2 - 1;
    const tVida = Math.max(tCrecer + 1, Math.round(tCrecer * multVida(gen87) * (1 + AJUSTES.variacionVida * u)));
    return { tCrecer, tVida };
}
/** Fracción de su crecimiento que lleva (0 al nacer, 1 o más de adulto). */
export const crecimiento = (i, t) => Math.max(0, (t - i.nace) / i.tCrecer);
/** Fracción de su vida que lleva (pasa de 1 si tiene estrella, es inmortal o espera relevo). */
export const edadRelativa = (i, t) => Math.max(0, (t - i.nace) / i.tVida);
export function etapa(i, t) {
    const f = crecimiento(i, t);
    if (f >= 1)
        return "adulto";
    if (f >= AJUSTES.fraccionJuvenil)
        return "juvenil";
    return i.d.conHuevo && f < AJUSTES.fraccionHuevo ? "huevo" : "alevin";
}
/** Talla actual como fracción de la adulta: de `tallaAlNacer` a 1, en línea recta. */
export function tallaRelativa(i, t) {
    return AJUSTES.tallaAlNacer + (1 - AJUSTES.tallaAlNacer) * Math.min(1, crecimiento(i, t));
}
/** Cuándo pasa a juvenil, cuándo a adulto y cuándo le toca irse al océano. */
export const tJuvenil = (i) => i.nace + Math.ceil(i.tCrecer * AJUSTES.fraccionJuvenil);
export const tAdulto = (i) => i.nace + i.tCrecer;
export const tFin = (i) => i.nace + i.tVida;
