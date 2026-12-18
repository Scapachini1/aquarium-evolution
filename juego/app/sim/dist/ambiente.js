// Tolerancias: ¿puede vivir esta criatura en este tanque? Documento: «Parámetros ambientales».
import { expresar, genAAgua, genAProf, genATemp, reglasDe } from "./motor.js";
const AGUAS = ["dulce", "salobre", "marina"];
/** Franja de profundidad: 0 superficie (hasta 10 m), 1 media (hasta 200), 2 profunda (hasta 1000), 3 abisal. */
export const franja = (m) => (m <= 10 ? 0 : m <= 200 ? 1 : m <= 1000 ? 2 : 3);
const FRANJAS = ["superficie", "media", "profunda", "abisal"];
/**
 * ¿Cumple las tres condiciones (temperatura, agua, profundidad) del tanque? Los tanques de fantasía las ignoran.
 * Nunca enferma ni muere por no cumplirlas: solo sirve para no dejar moverla y para que no críe sola allí.
 */
export function puedeVivir(g, tanque, fenotipo) {
    const R = reglasDe(tanque);
    if (R.fantasia || !R.ambiente)
        return { ok: true, motivos: [] };
    const F = fenotipo ?? expresar(g, { tanque });
    const num = (n) => F.rasgos[n].valor;
    const tol = num(84), amb = R.ambiente, motivos = [];
    if (amb.temp != null) {
        const opt = genATemp(num(81)), margen = 2 + 10 * tol;
        if (Math.abs(opt - amb.temp) > margen + 1e-9)
            motivos.push(`Temperatura: vive bien entre ${(opt - margen).toFixed(0)} y ${(opt + margen).toFixed(0)} °C y el tanque está a ${amb.temp} °C.`);
    }
    if (amb.agua != null) {
        const suya = genAAgua(num(82)), d = Math.abs(AGUAS.indexOf(suya) - AGUAS.indexOf(amb.agua));
        if (d > (tol >= 0.5 ? 1 : 0))
            motivos.push(`Agua: es de agua ${suya} y el tanque es de agua ${amb.agua}.`);
    }
    if (amb.profundidad_m != null) {
        const a = franja(genAProf(num(83))), b = franja(amb.profundidad_m);
        if (Math.abs(a - b) > (tol >= 0.5 ? 1 : 0))
            motivos.push(`Profundidad: es de zona ${FRANJAS[a]} y el tanque es de zona ${FRANJAS[b]}.`);
    }
    return { ok: motivos.length === 0, motivos };
}
