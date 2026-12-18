import { TANQUES } from "./datos/tanques.js";
import { PLANOS_DOC } from "./datos/planos.js";
import type { TanqueDoc } from "./tipos.js";
export { TANQUES, PLANOS_DOC };
export type TipoTanque = "real" | "carcinizacion" | "caldo" | "sinReglas";
export declare const TANQUE_CARCINIZACION = "F1", TANQUE_CALDO = "F2", TANQUE_SIN_REGLAS = "F3";
export declare const TASA_MUTACION = 0.03, TASA_SIN_REGLAS = 0.1, TASA_MAXIMA = 0.1;
export declare const TASA_RECOMBINACION = 0.15;
/** Un sesgo: en ese gen, esos alelos pesan ×`factor` al mutar; en un continuo, la media se desplaza hacia `extremo`. */
export interface Sesgo {
    gen: number;
    /** Discretos: alelos favorecidos (por su comienzo: «metálico» vale para oro, plata y cobre). */
    alelos?: string[];
    /** Gen 1: se favorecen los planos de ese grupo. */
    grupo?: string;
    /** Continuos: +1 hacia 1, −1 hacia 0. */
    extremo?: 1 | -1;
    /** Continuos: valor (0..1) hacia el que se desplaza la media (regla de isla). */
    hacia?: number;
    /** ×3 por defecto; ×2 en las reglas que lo dicen (desplaza 0,03 en vez de 0,05). */
    factor: number;
    motivo: string;
}
export interface ReglasTanque {
    id: string;
    nombre: string;
    tipo: TipoTanque;
    fantasia: boolean;
    /** Tasa de mutación por gen y por copia heredada. */
    tasaMutacion: number;
    /** Peso de los alelos ✦ al mutar: 0 en tanques reales, 1 en Carcinización y Caldo, 3 en Sin reglas. */
    pesoFantasia: number;
    /** En tanques reales, los alelos ~ del grupo pesan ×0,2. */
    pesoRaro: number;
    /** Se cruza cualquier grupo con cualquier otro. */
    cruzaGrupos: boolean;
    /** Las partes ✦ del grupo (y los alelos ✦) se dibujan; si no, quedan latentes. */
    dibujaFantasia: boolean;
    /** Los injertos entre planos se expresan ya en la primera cría (Sin reglas). */
    injertosF1: boolean;
    sesgos: Sesgo[];
    ambiente: TanqueDoc | null;
}
export declare function tanqueDoc(id: string | number): TanqueDoc | null;
export declare const esFantasia: (id: string | number | null | undefined) => boolean;
/** Sesgos ambientales que cumple un tanque (tabla «Sesgos ambientales»). */
export declare function sesgosAmbientales(t: TanqueDoc): Sesgo[];
export interface OpcionesReglas {
    /** Tasa de mutación ajustada por el jugador (0 a 0,10). En Sin reglas siempre es 0,10. */
    tasaMutacion?: number;
    /** Regla de isla (tanques S): tamaño mediano del tanque en cm. Sin él, la regla no se aplica. */
    tamanoMedianoCm?: number;
    /** Sesgos extra (coevolución, mecánica 12): los pone quien conoce la población del tanque. */
    sesgosExtra?: Sesgo[];
}
export declare function reglasDe(tanque: string | number | ReglasTanque, op?: OpcionesReglas): ReglasTanque;
/** Tamaño adulto en cm → valor del gen 2 (0..1). */
export declare const tamanoAGen: (cm: number) => number;
/** Valor del gen 2 → tamaño adulto en cm. */
export declare const genATamano: (v: number) => number;
/** Gen 81: de −2 °C a 80 °C, lineal. */
export declare const tempAGen: (c: number) => number;
export declare const genATemp: (v: number) => number;
/** Gen 83: de superficie a 11 000 m. El documento no dice la escala: se usa logarítmica (ver DUDAS.md). */
export declare const profAGen: (m: number) => number;
export declare const genAProf: (v: number) => number;
/** Gen 82: dulce < 0,33 ≤ salobre ≤ 0,66 < marina. */
export declare const aguaAGen: (agua: string | null) => number;
export declare const genAAgua: (v: number) => "dulce" | "salobre" | "marina";
/** Grupo (VP, VT, AR…) de un plano del documento; null si no se conoce. */
export declare function grupoDePlano(plano: string): string | null;
