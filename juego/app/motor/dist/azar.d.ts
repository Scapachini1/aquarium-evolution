export interface Azar {
    /** Número en [0, 1). */
    random(): number;
    /** Un elemento de la lista. */
    choice<T>(l: readonly T[]): T;
    /** Normal de media `mu` y desviación `sigma`. */
    gauss(mu?: number, sigma?: number): number;
    /** Entero en [0, n). */
    entero(n: number): number;
    /** Verdadero con probabilidad p. */
    prob(p: number): boolean;
    /** Entero de 32 bits para sembrar otro generador. */
    semilla(): number;
}
/** `serie` da generadores independientes para la misma semilla (una cría de la camada cada uno). */
export declare function azar(semilla?: number, serie?: number): Azar;
/** Semilla estable a partir de un texto (FNV-1a). */
export declare function semillaDe(texto: string): number;
/** Elige un índice con probabilidad proporcional a su peso; -1 si todos son 0. */
export declare function ponderado(pesos: readonly number[], rng: Azar): number;
