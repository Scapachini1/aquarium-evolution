import { type OpcionesReglas } from "./motor.js";
import type { Individuo, Partida, Puesta, Suceso } from "./tipos.js";
/** ¿Podrían criar estas dos? Misma regla que `compatibles` del motor, pero con los datos ya calculados (sin expresar). */
export declare function parejaPosible(a: Individuo, b: Individuo, cruzaGrupos: boolean): boolean;
/**
 * Relevo: ¿debe esperar esta criatura antes de migrar? Sí cuando con ella hay en el tanque alguien de su grupo capaz
 * de criar y sin ella no quedaría nadie (cuentan todos: adultos, juveniles y crías sin decidir).
 */
export declare function debeEsperarRelevo(p: Partida, x: Individuo): boolean;
/** Las que esperaban relevo vuelven a comprobarse (se llama cuando cambia quién vive en el tanque). */
export declare function revisarRelevos(p: Partida, tanque: string): void;
/**
 * Vía lenta: momento hasta el que espera, como mucho, la última de una forma en prueba antes de migrar (null si no le
 * toca: no es una forma en prueba de una sola especie, o la vía lenta está desactivada).
 */
export declare function esperaHasta(x: Individuo): number | null;
/**
 * ¿Hay en el tanque pareja posible de su especie (o de una variante suya)? Cuentan las residentes aunque aún sean
 * jóvenes: mientras la haya, no se mezcla sola con otra especie (ajuste `mezclaEspontanea`).
 */
export declare function tieneParejaDeSuEspecie(p: Partida, a: Individuo, cruzaGrupos?: boolean): boolean;
/** Adultas que pueden criar por su cuenta en el tanque. */
export declare function reproductoras(p: Partida, tanque: string): Individuo[];
/**
 * Cruce espontáneo de un tanque (uno de los 1 o 2 del día). No ocurre si no hay hueco, si ya hay una puesta sin
 * decidir o si no hay pareja. Devuelve la puesta, o null.
 */
export declare function cruceEspontaneo(p: Partida, tanque: string, semilla: number, economico: boolean, salida?: Suceso[]): Puesta | null;
/** Opciones de reglas de un cruce en este tanque: tasa del jugador, regla de isla (tanques S) y coevolución. */
export declare function reglasDelCruce(p: Partida, tanque: string, padres: readonly Individuo[]): OpcionesReglas;
/**
 * Pone una puesta de `a` y `b` (o de `a` sola) y hace nacer a sus crías. No comprueba nada: quien llama ya sabe que
 * pueden criar. Con `economico`, solo se materializan las crías que podrían quedarse (ajustes de ausencia).
 */
export declare function ponerPuesta(p: Partida, tanque: string, a: Individuo, b: Individuo | null, origen: Puesta["origen"], semilla: number, economico: boolean, salida?: Suceso[]): Puesta;
/**
 * Para la interfaz: cómo se repartiría ahora una puesta sin decidir. `huecos`: sitios libres en el tanque; `tope`:
 * crías que dejaría la app como mucho (sin contar las de relevo); `reserva`: huecos guardados para otras especies.
 * Con el reparto desactivado, `tope` son todos los huecos y `reserva` es 0.
 */
export declare function repartoDePuesta(p: Partida, id: string): {
    huecos: number;
    tope: number;
    reserva: number;
    especies: number;
} | null;
/**
 * Decide una puesta: se quedan primero las que eligió el jugador y, si queda hueco, las más distintas entre sí y de las
 * que ya viven en el tanque (la que haría posible la primera pareja de su grupo va delante). El resto va al océano.
 */
export declare function decidirPuesta(p: Partida, id: string, salida?: Suceso[]): {
    quedan: string[];
    alOceano: number;
};
