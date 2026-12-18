import { type Ficha, type Genoma, type Planos, type Sexo } from "./motor.js";
export interface EspecieBase {
    id: string;
    nombre: string;
    cientifico: string;
    tanque: string;
    cm: number;
    plano: string;
    ficha: Ficha;
}
export type ConversorFicha = (ficha: Ficha, op: {
    sexo?: Sexo;
    semilla?: number;
}) => Genoma;
/** Lo que hace falta para dar genoma a las especies que no son pez. */
export interface DatosPlanos {
    /** Familias de forma: el contenido de `planos/<familia>.json`, por nombre de familia (con sus `individuos`). */
    planos: Planos;
    /** `catalogo.montajes` (basta `{ id: { colores } }`): los colores propios de cada montaje. Opcional. */
    montajes?: Readonly<Record<string, {
        colores?: Ficha;
    } | undefined>>;
}
export interface Banco {
    especies: Record<string, EspecieBase>;
    /** Ids de las especies de cada tanque, en el orden de su archivo. */
    porTanque: Record<string, string[]>;
    /** Especies cuya ficha no se puede convertir a genoma (ver `motivos`). */
    sinGenoma: string[];
    /** Por qué no tiene genoma cada especie de `sinGenoma`. */
    motivos: Record<string, string>;
    genoma(id: string, op?: {
        sexo?: Sexo;
        semilla?: number;
    }): Genoma;
}
/** Solo peces: el puente de peces del motor. */
export declare const conversorPeces: ConversorFicha;
/**
 * Conversor para todas las especies: peces con el puente de peces y montajes con el de planos. Sin `datos`, usa los
 * planos ya registrados en el motor (`usarPlanos` o `registrarPlanos`); si no hay ninguno, solo convierte peces.
 */
export declare function conversorDe(datos?: DatosPlanos): ConversorFicha;
/**
 * Da a la simulación (y al motor) las familias de forma de la app. Hace falta para todo lo que no es pez: grupo,
 * genes latentes, cuerpos y dibujo. `crearBanco(fichas, { planos })` ya lo llama.
 */
export declare function usarPlanos(planos: Planos | null): void;
/**
 * Crea el banco con las fichas de las especies base (todas las de kit/especies/tanque_*.json juntas, o las que se
 * quieran). El segundo argumento es un conversor de ficha a genoma o, lo normal, los datos de los planos de montaje
 * (`{ planos, montajes? }`), que además quedan registrados en el motor. Sin él: peces y, si ya hay planos
 * registrados, también montajes.
 */
export declare function crearBanco(fichas: readonly Ficha[], conversor?: ConversorFicha | DatosPlanos): Banco;
