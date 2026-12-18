import type { Etapa, Individuo } from "./tipos.js";
/** Horas hasta adulto a 1× para un tamaño adulto en cm (tabla del documento, interpolada por el logaritmo del tamaño). */
export declare function horasHastaAdulto(cm: number): number;
/** Gen 86 (0..1) → multiplicador del tiempo de crecimiento (escala logarítmica: 0,5 = ×1). */
export declare const multCrecimiento: (v: number) => number;
/** Gen 87 (0..1) → cuántas veces el tiempo de crecimiento dura la vida (escala logarítmica: 0,5 = ×10). */
export declare const multVida: (v: number) => number;
/**
 * Tiempo hasta adulto y vida total (ms de juego) de un individuo. `semilla` es la del genoma: fija su variación
 * individual de vida (ajuste `variacionVida`).
 */
export declare function tiemposDe(cm: number, gen86: number, gen87: number, semilla: number): {
    tCrecer: number;
    tVida: number;
};
/** Fracción de su crecimiento que lleva (0 al nacer, 1 o más de adulto). */
export declare const crecimiento: (i: Pick<Individuo, "nace" | "tCrecer">, t: number) => number;
/** Fracción de su vida que lleva (pasa de 1 si tiene estrella, es inmortal o espera relevo). */
export declare const edadRelativa: (i: Pick<Individuo, "nace" | "tVida">, t: number) => number;
export declare function etapa(i: Pick<Individuo, "nace" | "tCrecer" | "d">, t: number): Etapa;
/** Talla actual como fracción de la adulta: de `tallaAlNacer` a 1, en línea recta. */
export declare function tallaRelativa(i: Pick<Individuo, "nace" | "tCrecer">, t: number): number;
/** Cuándo pasa a juvenil, cuándo a adulto y cuándo le toca irse al océano. */
export declare const tJuvenil: (i: Pick<Individuo, "nace" | "tCrecer">) => number;
export declare const tAdulto: (i: Pick<Individuo, "nace" | "tCrecer">) => number;
export declare const tFin: (i: Pick<Individuo, "nace" | "tVida">) => number;
