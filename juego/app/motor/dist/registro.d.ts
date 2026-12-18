import type { Planos } from "./puente_planos.js";
export interface RegistroPlanos {
    planos: Planos;
    /** Grupo (VP, VT, AR…) de cada familia de forma. */
    grupos: Readonly<Record<string, string>>;
    /** Genes que cada familia no puede dibujar («pez» incluido). */
    latentes: Readonly<Record<string, readonly number[]>>;
    /** Cuerpos de la familia a la que pertenece un cuerpo (el gen 116 muta entre ellos). */
    cuerpos: (cuerpo: string) => readonly string[];
    /** Familia de forma de cada plano corporal del documento (sin tildes, en minúsculas): «anfibio» → «anfibio». */
    familiaDeDoc: Readonly<Record<string, string>>;
    /** Familia de forma de cada montaje del kit: «cangrejo_violinista» → «cangrejo». */
    familiaDeMontaje: Readonly<Record<string, string>>;
}
/** El registro en vigor, o null si la app no ha registrado planos. */
export declare const registroPlanos: () => RegistroPlanos | null;
/** Uso interno: lo pone `registrarPlanos`. */
export declare function ponerRegistroPlanos(r: RegistroPlanos | null): void;
