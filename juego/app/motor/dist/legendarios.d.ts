import { type Fenotipo } from "./expresion.js";
import { type ReglasTanque } from "./tanques.js";
import type { Genoma, TanqueDoc } from "./tipos.js";
export interface ContextoReceta {
    g: Genoma;
    F: Fenotipo;
    reglas: ReglasTanque;
    /** Parámetros del tanque; null en Sin reglas (no tiene valores fijos: sus condiciones de tanque nunca se cumplen). */
    amb: TanqueDoc | null;
    cm: number;
    grupo: string | null;
    plano: string;
    /** Grupos de las criaturas que viven en el tanque donde nace. */
    gruposEnTanque: readonly string[];
    /** Planos corporales de sus abuelos y bisabuelos. */
    planosAbuelos: readonly string[];
}
type Cond = (c: ContextoReceta) => boolean;
/** Cambio que fija una receta: alelo en un gen discreto (una copia) o número en uno continuo (las dos). */
export interface Cambio {
    gen: number;
    alelo?: string;
    valor?: number;
    suma?: number;
}
export interface Receta {
    id: string;
    nombre: string;
    /** ✦: solo en tanques de fantasía. */
    fantasia?: boolean;
    /** Una por pista, en el orden de la maqueta del Catálogo. `null`: la condición «N generaciones seguidas». */
    condiciones: (Cond | null)[];
    /** Generaciones seguidas que pide la condición `null`; `mismoTanque`: solo cuentan las nacidas en este tanque. */
    generaciones?: number;
    mismoTanque?: boolean;
    resultado: (c: ContextoReceta) => Cambio[];
}
/** Tamaño adulto (cm) que se ve en un fenotipo. */
export declare const cmDeFenotipo: (F: Fenotipo) => number;
/**
 * Contexto para comprobar las recetas de una cría: su genoma, su fenotipo en el tanque donde nace y lo que hay que
 * saber de fuera (quién vive en el tanque y de qué planos eran sus abuelos).
 */
export declare function contextoReceta(g: Genoma, F: Fenotipo, tanque: string | number | ReglasTanque, extra?: {
    gruposEnTanque?: readonly string[];
    planosAbuelos?: readonly string[];
}): ContextoReceta;
export declare const alargamientoDoc: (c: ContextoReceta) => number;
export declare const compresionDoc: (c: ContextoReceta) => number;
export declare const RECETAS: readonly Receta[];
export declare const RECETA: Readonly<Record<string, Receta>>;
export interface EvaluacionRecetas {
    /** Por receta: qué condiciones cumple (índices). */
    pistas: Record<string, number[]>;
    /** Recetas que cumple entera. */
    cumple: string[];
    /** Generaciones seguidas que lleva en las recetas que lo piden. */
    rachas: Record<string, number>;
}
/**
 * Evalúa todas las recetas para una cría. `rachasPadres`: la racha más alta de sus progenitores en cada receta con
 * generaciones (de los nacidos en este tanque, si la receta lo pide); sin ella, 0.
 */
export declare function evaluarRecetas(c: ContextoReceta, rachasPadres?: (id: string, mismoTanque: boolean) => number): EvaluacionRecetas;
/**
 * Da a un juego (0 o 1) un plano corporal del documento: el gen 1 pasa a `plano:familia` y, en el mismo juego, el gen
 * 116 a un cuerpo de esa familia (fijo para ese individuo). Las ranuras del cuerpo nuevo las pone el puente con las
 * que ese cuerpo trae de casa. Sin planos registrados solo se escribe el nombre del plano. Devuelve si cambió algo.
 */
export declare function ponerPlano(g: Genoma, juego: 0 | 1, planoDoc: string): boolean;
/**
 * Aplica el resultado de una receta al genoma: en genes discretos cambia una de las dos copias (si ninguna lo tiene ya)
 * y en continuos las dos. Los resultados que suman (+0,1…) solo se aplican si la cría no expresa ya el alelo que la
 * receta fija, para que no se acumulen generación tras generación. En una criatura de montaje el alelo se escribe
 * dentro de su copia de montaje (no se pierde al expresar); «plano corporal = anfibio» lleva su familia y su cuerpo.
 * Devuelve si cambió algo (si es así, hay que volver a expresar).
 */
export declare function aplicarReceta(r: Receta, c: ContextoReceta): boolean;
export {};
