import { type ContextoExpresion, type Fenotipo } from "./expresion.js";
import type { Genoma } from "./tipos.js";
/** Genes que cuentan como rasgo clave y su nombre. */
export declare const RASGOS_CLAVE: Readonly<Record<number, string>>;
/**
 * Valor de cada rasgo clave de una criatura (gen 2 en cm; 4 y 5 en bandas de 0,2; 41 en bandas de 60°).
 * - Gen 1 (decisión 22 del dueño): la familia de forma («pez», «gamba», «anfibio»…: las de kit/planos), no el texto
 *   libre del plano de la ficha: «gamba» y «gamba filtradora», o «rana» y «anuro», son el mismo plano.
 * - Gen 116 (decisión 21): la variante de cuerpo, solo en lo que no es pez. Entre dos peces no se compara (su
 *   arquetipo ya cuenta en 4 y 5) y entre un pez y otro plano siempre es distinto.
 */
export type Rasgos = Record<number, string | number>;
export declare const MINIMO_ESPECIE = 2, GENERACIONES_ESPECIE = 3, FACTOR_TAMANO = 1.5;
/**
 * Rasgos clave que se ven en una criatura. El alargamiento y la compresión son los nominales de su arquetipo de cuerpo
 * (pez) por los genes 4 y 5. Los rasgos 57–63 entran con su alelo (las fichas aún no los definen: valen el de por defecto).
 * `fenotipo`: el suyo, si ya está calculado (por ejemplo, el que devuelve `cruzar`).
 */
export declare function rasgosClave(g: Genoma, ctx?: ContextoExpresion, fenotipo?: Fenotipo): Rasgos;
/** Rasgos clave en los que se diferencian dos criaturas (números de gen). */
export declare function diferencias(a: Rasgos, b: Rasgos): number[];
export interface Candidata {
    id: string;
    rasgos: Rasgos;
    /** De su linaje (la especie de sus progenitores o antepasados). A igualdad gana frente a una especie nueva ajena. */
    linaje?: boolean;
}
export type TipoCriatura = "variante" | "en_prueba" | "especie_nueva";
export interface Clasificacion {
    tipo: TipoCriatura;
    /** Especie de referencia: la candidata más cercana (de ella es variante, o de ella se separa). */
    referencia: string | null;
    /** Rasgos clave en los que se diferencia de la de referencia. */
    diferencias: number[];
    nombres: string[];
}
/**
 * Clasifica una cría frente a sus candidatas (las especies de su linaje y las especies nuevas ya reconocidas; nunca una
 * especie base ajena a su linaje):
 * - a un solo rasgo clave de la más cercana, o solo en rasgos no clave → variante de esa especie;
 * - a dos o más → especie nueva si esa combinación lleva 3 generaciones seguidas; si no, en prueba.
 * `generacionesEstables`: cuántas generaciones seguidas lleva esa combinación de rasgos clave (ver `generacionesEstables`).
 */
export declare function clasificar(rasgos: Rasgos, candidatas: readonly Candidata[], generaciones?: number, op?: {
    minimo?: number;
    generaciones?: number;
}): Clasificacion;
/**
 * Generaciones seguidas que lleva la combinación de rasgos clave de la última: `linea` va de la más antigua a la más
 * nueva (una entrada por generación de la línea de la cría, ella incluida).
 */
export declare function generacionesEstables(linea: readonly Rasgos[]): number;
