import { type Partida } from "./tipos.js";
export interface OpcionesPartida {
    /** Semilla de la partida: con la misma semilla y las mismas acciones en los mismos momentos, la misma partida. */
    semilla?: number;
    /** Momento real de inicio (ms de época). Sin él, la partida no lleva reloj real hasta el primer `ponerAlDia`. */
    ahora?: number;
    /** Progresión (llaves de tanques) activa en esta partida. Por defecto, `AJUSTES.progresion.activa`. */
    progresion?: boolean;
    /** Hora del día a la que empieza (ms desde medianoche). Por defecto, `AJUSTES.horaInicial` (las 8:00). */
    horaInicial?: number;
}
export declare function nuevaPartida(op?: OpcionesPartida): Partida;
/** Texto JSON de la partida. Lleva `version` para poder migrar partidas antiguas al cargar. */
export declare const guardar: (p: Partida) => string;
/** Carga una partida guardada (texto u objeto ya leído). Migra las versiones antiguas y rechaza las futuras. */
export declare function cargar(datos: string | object): Partida;
