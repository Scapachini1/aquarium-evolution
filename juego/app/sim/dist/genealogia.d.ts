import type { Individuo, Pariente, Partida } from "./tipos.js";
/** Apunta (o pone al día) a una criatura que vive en un tanque, y a los padres y abuelos que traiga en su árbol. */
export declare function apuntarPariente(p: Partida, i: Individuo): Pariente;
/** La criatura deja los tanques (océano): queda en la genealogía con el momento en que se fue. */
export declare function darDeBaja(p: Partida, id: string): void;
/**
 * Repasa la genealogía entera: apunta a quien vive en algún tanque y aún no está, y da de baja a quien ya no vive.
 * El núcleo la mantiene solo; esto sirve para las partidas anteriores a que la llevara (migración) y como red.
 */
export declare function censar(p: Partida): void;
/** Hijos conocidos de una criatura (ids), por orden de nacimiento. */
export declare function hijosDe(p: Partida, id: string): string[];
export interface Familia {
    /** Antepasados por niveles: [padres, abuelos, bisabuelos…], hasta donde llega la memoria de la partida. */
    antepasados: string[][];
    /** Hermanos (comparten algún progenitor), sin ella. */
    hermanos: string[];
    /** Descendientes por generaciones: [hijos, nietos…]. */
    descendientes: string[][];
}
/** La familia de una criatura, viva o no, con lo que guarda la genealogía. Ids; los datos de cada uno, en `p.genealogia`. */
export declare function familiaDe(p: Partida, id: string, niveles?: number): Familia;
