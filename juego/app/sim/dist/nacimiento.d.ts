import { type Fenotipo, type Genoma, type RegistroCruce } from "./motor.js";
import type { Entrada, Individuo, Partida, Suceso } from "./tipos.js";
/**
 * Recetas legendarias que una especie base ya cumple sin que pase nada: su ejemplar de referencia, en el tanque de la
 * especie y con las demás especies base de ese tanque que hay en el catálogo. Las condiciones de «N generaciones
 * seguidas» se dan por cumplidas (una estirpe pura las cumple sola con el tiempo).
 */
export declare function recetasDeCasa(p: Partida, e: Entrada): Set<string>;
/**
 * Nace una cría en un tanque: legendarios → rasgos y tiempos → catálogo. `puesta`: la puesta a la que pertenece (no
 * cuenta para el límite hasta que se decide). `fenotipo`: el que devuelve `cruzar` (si no se da, se calcula).
 */
export declare function nacer(p: Partida, tanque: string, g: Genoma, registro: RegistroCruce | null, padres: readonly Individuo[], puesta: string | undefined, salida?: Suceso[], fenotipo?: Fenotipo): Individuo;
/**
 * Entra en un tanque un ejemplar de una especie base (genoma de su ficha). `edad`: ms de juego que ya tiene.
 * La primera vez descubre la especie en el catálogo.
 */
export declare function entrarBase(p: Partida, tanque: string, especie: {
    id: string;
    nombre: string;
    cientifico: string;
    tanque: string;
}, g: Genoma, edad?: number): Individuo;
/** Entra en un tanque una copia de un genoma guardado (del océano o del catálogo). Nace de nuevo, como cría. */
export declare function entrarReplica(p: Partida, tanque: string, g: Genoma, entrada: string): Individuo | null;
