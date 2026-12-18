import type { Partida } from "./tipos.js";
export interface HoraDelJuego {
    /** Día de la partida, desde 1. */
    dia: number;
    /** Hora y minuto del día (0–23, 0–59) y ms transcurridos del día. */
    h: number;
    m: number;
    ms: number;
    /** Fracción del día (0 = medianoche, 0,5 = mediodía). */
    frac: number;
    /** Es de noche (entre `AJUSTES.dia.anochece` y `AJUSTES.dia.amanece`). */
    noche: boolean;
    /** «Día 3 · 14:05». */
    texto: string;
}
/** Hora inicial de una partida (ms dentro del día); las anteriores a que el núcleo la guardara empezaban a las 8:00. */
export declare const horaInicialDe: (p: Partida) => number;
/** Día y hora del juego en el momento `t` (ms de juego; por defecto, ahora). */
export declare function horaDe(p: Partida, t?: number): HoraDelJuego;
/** Momento (ms de juego) en que empieza el día `dia` (desde 1) de la partida. */
export declare const inicioDelDia: (p: Partida, dia: number) => number;
