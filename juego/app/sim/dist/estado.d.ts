import { type Fenotipo, type Genoma, type Rasgo } from "./motor.js";
import type { Derivados, Individuo, NodoArbol, Partida, Suceso, TanqueEstado } from "./tipos.js";
export declare function tanqueDe(p: Partida, id: string): TanqueEstado;
/** Individuos que viven en un tanque, por orden de llegada (huevos y alevines sin decidir incluidos). */
export declare const individuosDe: (p: Partida, tanque: string) => Individuo[];
/** Los que cuentan para el límite: todos menos las crías de una puesta sin decidir. */
export declare const residentes: (p: Partida, tanque: string) => Individuo[];
export declare function capacidad(tanque: string): number;
export declare const libres: (p: Partida, tanque: string) => number;
/** Fenotipo de un genoma en el tanque donde vive (el motor deja latente lo que su plano no puede dibujar). */
export declare const fenotipoEn: (g: Genoma, tanque: string) => Fenotipo;
/** Alelos que se ven de un gen discreto (o que se verían, si está latente), sin tildes y en minúsculas. */
export declare const alelos: (r: Rasgo) => string[];
export declare function derivar(g: Genoma, tanque: string, F: Fenotipo): Derivados;
/** Apunta un suceso en el diario de la partida y en la lista de lo ocurrido en este avance. */
export declare function apuntar(p: Partida, s: Omit<Suceso, "t">, salida?: Suceso[]): void;
export declare const nuevoId: (p: Partida, clase: "individuo" | "puesta" | "linaje") => string;
export declare const numeroDe: (id: string) => number;
/** Nodo de árbol de un individuo, para colgarlo en sus crías. `nivel` 1: con sus padres; 2: solo sus planos. */
export declare function nodoDe(i: Individuo, nombre: string, nivel: 1 | 2): NodoArbol;
/** Planos corporales de sus abuelos y bisabuelos (hasta 12), para la receta de la Hidra quimérica. */
export declare function planosDeAbuelos(arbol: (NodoArbol | null)[]): string[];
/** ¿Son hermanos, o uno es progenitor del otro? (mecánica 8: endogamia) */
export declare function emparentados(a: Individuo, b: Individuo): boolean;
