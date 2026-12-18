import { TABLA } from "./datos/genes.js";
import { PIEZAS } from "./datos/piezas.js";
import { PARTES } from "./datos/partes_grupo.js";
import type { AleloDef, Copia, EstadoParte, GenDef } from "./tipos.js";
export { TABLA, PIEZAS, PARTES };
export declare const N_GENES: number;
export declare const N_CROMOSOMAS: number;
/** GENES[n] = definición del gen n (el índice 0 no se usa). */
export declare const GENES: GenDef[];
/** Números de gen de cada cromosoma (índice 0 = cromosoma 1), en orden. */
export declare const CROMOSOMAS: number[][];
/** Dónde está cada gen: [índice de cromosoma, posición dentro de él]. */
export declare const POS: [number, number][];
export declare function gen(n: number): GenDef;
export declare function norm(t: unknown): string;
/**
 * Posición de un alelo en la línea de su gen; -1 si no está. Vale sin tildes y por su comienzo («zonas» → «zonas de
 * acento de las piezas»), como en las fichas.
 */
export declare function indiceAlelo(n: number, nombre: unknown): number;
/**
 * Nombre canónico del alelo que coincide exactamente con `nombre` (sin tildes ni mayúsculas), o null. No busca por
 * el comienzo: «cangrejo» no es «cangrejo herradura».
 */
export declare function aleloExacto(n: number, nombre: unknown): string | null;
/** Nombre canónico del alelo, o null si no es de la tabla. */
export declare function aleloCanon(n: number, nombre: unknown): string | null;
export declare function defAlelo(n: number, nombre: string): AleloDef | null;
/** Una parte de una copia discreta. */
export interface Parte {
    /** Familia de forma de la que viene (solo en copias de montaje). */
    familia: string | null;
    /** Ranura que gobierna (solo en copias de montaje). */
    ranura: string | null;
    /** Alelo de la tabla, o «?» si la pieza no declara uno de la tabla. */
    alelo: string;
    /** Pieza o juego de piezas que lo cumple; null si la copia no trae variante. */
    variante: string | null;
    /** Repeticiones de esa ranura (genes 8, 9 y 18), si las cuenta. */
    n: number | null;
}
export declare const ALELO_DESCONOCIDO = "?";
/** Variante que significa «sin pieza» en genes que no tienen alelo de ausencia (24, 26…). */
export declare const SIN_PIEZA = "ninguna";
/** `"alelo:variante"` → sus partes. Una copia simple da una sola parte sin ranura. */
export declare function leerCopia(c: Copia): Parte[];
export declare function escribirParte(p: Parte): string;
export declare const escribirCopia: (ps: Parte[]) => string;
/** Copia simple `alelo[:variante]`. */
export declare const copia: (alelo: string, variante?: string | null) => string;
export declare const esCompuesta: (c: Copia) => boolean;
export declare function aleloNulo(n: number): string | null;
export declare const esNulo: (n: number, alelo: string) => boolean;
/** ¿Domina este alelo en su gen? (solo en genes «Dominan X»). */
export declare function esDominante(n: number, alelo: string): boolean;
export declare const CAMPOS_PIEZA: Record<number, {
    campo: string;
    cat: string;
    prefijo: string[];
}>;
/** Piezas de pez que cumplen ese alelo (variantes), en orden; vacío si no hay ninguna. */
export declare const variantesPez: (n: number, alelo: string) => string[];
/** Da las variantes de un alelo de un gen (las piezas que lo cumplen). */
export type ProveedorVariantes = (n: number, alelo: string) => readonly string[];
/** Gen y alelo que declara una pieza del kit; null si no es de un gen. */
export declare function aleloDePieza(id: string): {
    gen: number;
    alelo: string | null;
} | null;
/** Genes que el plano pez no puede dibujar (kit/CATALOGO.md, `planos.pez.latentes`). */
export declare const GENES_LATENTES_PEZ: readonly number[];
export declare function estadoParte(n: number, alelo: string | null, grupo: string | null): EstadoParte;
