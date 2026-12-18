import type { RGB } from "./tipos.js";
/** h en grados, s y l en 0..1. */
export declare function hslRgb(h: number, s: number, l: number): RGB;
/** → [h en grados, s, l]. Un gris devuelve tono 0. */
export declare function rgbHsl(c: readonly number[]): [number, number, number];
export declare const esRgb: (x: unknown) => x is RGB;
/** Diferencia de tono b − a por el camino corto, en vueltas: (−0,5, 0,5]. Los tonos van en 0..1. */
export declare function difTono(a: number, b: number): number;
export declare const vuelta: (x: number) => number;
export declare const acota: (x: number, a?: number, b?: number) => number;
export declare const red: (x: number, d?: number) => number;
