import type { Individuo, Partida, Suceso } from "./tipos.js";
/** Momentos (ms dentro del día) de los cruces espontáneos de un tanque en un día de juego. Depende solo de la semilla. */
export declare function calendarioCruces(semilla: number, tanque: string, dia: number): number[];
/** Calendario de un tanque que se abre ahora: los cruces de hoy anteriores a este momento ya no cuentan. */
export declare function calendarioDesde(p: Partida, tanque: string, t: number): {
    dia: number;
    hechos: number;
};
/** ¿Se queda para siempre? (estrella, o legendario Inmortal) */
export declare const noMigra: (i: Individuo) => boolean;
/** Momento (ms de juego) del próximo suceso de la partida: sirve para programar el refresco del widget o un aviso. */
export declare const proximoSuceso: (p: Partida) => {
    t: number;
    tipo: "madurez" | "fin" | "decision" | "cruce";
    tanque: string;
} | null;
export interface OpcionesAvance {
    /** Cálculo económico de las puestas (solo se materializan las crías que podrían quedarse). */
    economico?: boolean;
}
/** Avanza el juego hasta el momento `t` (ms de juego). Devuelve los sucesos ocurridos, en orden. */
export declare function avanzarHasta(p: Partida, t: number, op?: OpcionesAvance): Suceso[];
/** Avanza con la app abierta: `dtReal` ms reales a la velocidad elegida por el jugador. */
export declare function avanzar(p: Partida, dtReal: number, op?: OpcionesAvance): Suceso[];
export interface PuestaAlDia {
    sucesos: Suceso[];
    /** Tiempo real que ha pasado y tiempo de juego que se ha calculado (ms). */
    real: number;
    juego: number;
    /** El tiempo pasaba del tope (`ausenciaMaximaDias`) y se ha recortado. */
    recortado: boolean;
    economico: boolean;
}
/**
 * Pone la partida al día al abrir la app: calcula de una vez lo ocurrido desde el último avance, a la velocidad de
 * ausencia. Con el mismo estado y el mismo intervalo da siempre lo mismo. Los saltos largos usan el cálculo económico.
 */
export declare function ponerAlDia(p: Partida, ahoraReal: number, op?: OpcionesAvance): PuestaAlDia;
