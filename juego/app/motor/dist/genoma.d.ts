import type { Copia, Genoma, Sexo } from "./tipos.js";
/**
 * Valor por defecto de un gen cuando nadie lo define: en los discretos, el primer alelo dominante, el alelo nulo
 * («ninguno», «liso»…) o el primero de la lista; en los continuos, 0,5.
 */
export declare function porDefecto(n: number): Copia;
/** Genoma homocigoto a partir de un valor por gen (los que falten, su valor por defecto). */
export declare function genomaHomocigoto(valores?: Record<number, Copia>, extra?: Partial<Pick<Genoma, "sexo" | "semilla" | "origen" | "ajustes">>): Genoma;
/** Las dos copias de un gen: [la del primer juego, la del segundo]. */
export declare function copias(g: Genoma, n: number): [Copia, Copia];
/** Cambia una copia (0 o 1) o las dos (`cual` sin dar) de un gen. Modifica el genoma. */
export declare function ponerCopia(g: Genoma, n: number, valor: Copia, cual?: 0 | 1): Genoma;
export declare const esHomocigoto: (g: Genoma, n: number) => boolean;
export declare function clonar(g: Genoma): Genoma;
/** Comprueba la forma del genoma; devuelve la lista de problemas (vacía si está bien). */
export declare function validar(g: Genoma): string[];
/** Todas las copias en una lista plana por número de gen: `plano[n] = [a, b]` (para guardar o mirar). */
export declare function aTabla(g: Genoma): Record<number, [Copia, Copia]>;
export declare const SEXOS: readonly Sexo[];
