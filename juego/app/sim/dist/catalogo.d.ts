import { type Candidata, type Mutacion, type Rasgos } from "./motor.js";
import type { Entrada, Individuo, Llegada, MotivoOceano, Partida, Suceso } from "./tipos.js";
/** Entrada de una especie base; se crea (descubierta) la primera vez que una criatura suya entra en un tanque. */
export declare function entradaBase(p: Partida, datos: {
    id: string;
    nombre: string;
    cientifico: string;
    tanque: string;
}, ind: Pick<Individuo, "id" | "genoma" | "rasgos" | "d">): Entrada;
/** Apunta un individuo en su entrada (y en su linaje): una eclosión más y uno más vivo. */
export declare function alta(p: Partida, ind: Individuo): void;
/** Candidatas de una cría: las especies de su linaje y todas las especies nuevas ya reconocidas. */
export declare function candidatas(p: Partida, linajeEspecies: readonly string[]): Candidata[];
/** Firma de una criatura frente a su especie de referencia: los rasgos clave distintos con su valor. */
export declare const firmaClave: (difs: readonly number[], r: Rasgos, ref: Rasgos) => string;
/**
 * Clasifica una cría recién nacida y la apunta en el catálogo: fija `entrada`, `especie`, `estables` y `linajeEspecies`
 * del individuo, crea la entrada si es la primera de su forma, reconoce la especie nueva si su combinación lleva 3
 * generaciones y lo deja escrito en su linaje.
 */
export declare function registrarCria(p: Partida, ind: Individuo, padres: readonly Individuo[], mutaciones: readonly Mutacion[], salida?: Suceso[]): Entrada;
/**
 * Manda individuos al océano: salen de su tanque, su entrada pasa una viva a océano y queda una llegada por entrada
 * (con el genoma de uno de ellos). Los que llegan juntos de la misma entrada comparten llegada.
 */
export declare function alOceano(p: Partida, inds: readonly Individuo[], motivo: MotivoOceano): Llegada[];
/** Crías de una puesta que no llegaron a materializarse (cálculo económico): cuentan como eclosionadas y en el océano. */
export declare function alOceanoSinMaterializar(p: Partida, n: number, entrada: string, tanque: string, generacion: number): void;
