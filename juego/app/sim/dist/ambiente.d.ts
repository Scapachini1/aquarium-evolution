import { type Fenotipo, type Genoma } from "./motor.js";
/** Franja de profundidad: 0 superficie (hasta 10 m), 1 media (hasta 200), 2 profunda (hasta 1000), 3 abisal. */
export declare const franja: (m: number) => number;
export interface Encaje {
    ok: boolean;
    motivos: string[];
}
/**
 * ¿Cumple las tres condiciones (temperatura, agua, profundidad) del tanque? Los tanques de fantasía las ignoran.
 * Nunca enferma ni muere por no cumplirlas: solo sirve para no dejar moverla y para que no críe sola allí.
 */
export declare function puedeVivir(g: Genoma, tanque: string, fenotipo?: Fenotipo): Encaje;
