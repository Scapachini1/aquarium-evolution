import type { Azar } from "./azar.js";
import type { RGB } from "./tipos.js";
/** Claves que describen a la especie y no pasan a la cría. */
export declare const AJUSTES_NO_HEREDABLES: string[];
/**
 * Mezcla de dos colores como una cría: tono por el camino corto y luminosidad y saturación medias. En tanques reales
 * (`fantasia` = false; decisión 16) no se cruza la rueda: si los tonos están a más de 60°, el tono de uno de los dos y
 * solo un 25 % de acercamiento al otro en luminosidad y saturación. Un gris (saturación < 0,12) no tiene tono.
 * Es la misma regla que `mezclaColor` de lab/js/planos.js.
 */
export declare function mezclaRgb(a: readonly number[], b: readonly number[], rng: Azar, fantasia: boolean): RGB;
/**
 * Ajustes de una cría: lo que tienen los dos progenitores se mezcla (números: la media; colores: `mezclaRgb`; tablas
 * por pieza: la unión; lo demás: de uno de los dos). Lo que solo tiene uno pasa al 50 %, salvo las tablas, que pasan
 * siempre (son datos por pieza o por sexo que solo se usan si el gen correspondiente se expresa).
 */
export declare function heredarAjustes(a: Record<string, unknown>, b: Record<string, unknown>, rng: Azar, fantasia: boolean): Record<string, unknown>;
