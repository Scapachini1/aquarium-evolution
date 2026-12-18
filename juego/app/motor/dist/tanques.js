// Reglas por tanque: mutación, peso de los alelos ✦, sesgos ambientales y qué grupos se cruzan.
// Documento: «Los tres tanques de fantasía», «Mutación», «Sesgos ambientales», mecánica 11 (regla de isla).
import { TANQUES } from "./datos/tanques.js";
import { PLANOS_DOC } from "./datos/planos.js";
import { norm } from "./tabla.js";
export { TANQUES, PLANOS_DOC };
export const TANQUE_CARCINIZACION = "F1", TANQUE_CALDO = "F2", TANQUE_SIN_REGLAS = "F3";
export const TASA_MUTACION = 0.03, TASA_SIN_REGLAS = 0.1, TASA_MAXIMA = 0.1;
export const TASA_RECOMBINACION = 0.15;
const idDe = (t) => String(t).trim().toUpperCase().replace(/^TANQUE[_ ]?/, "");
export function tanqueDoc(id) {
    const k = idDe(id);
    return TANQUES.tanques.find((t) => t.id === k) ?? null;
}
export const esFantasia = (id) => id != null && idDe(id).startsWith("F");
/** Sesgos ambientales que cumple un tanque (tabla «Sesgos ambientales»). */
export function sesgosAmbientales(t) {
    const s = [];
    const f = 3;
    if (t.temp != null && t.temp <= 5) {
        s.push({ gen: 87, extremo: 1, factor: f, motivo: "temperatura de 5 °C o menos" }, { gen: 2, extremo: 1, factor: f, motivo: "temperatura de 5 °C o menos" }, { gen: 45, alelos: ["translúcido"], factor: f, motivo: "temperatura de 5 °C o menos" });
    }
    if (t.luz === "nula") {
        s.push({ gen: 16, alelos: ["telescopio", "tubular"], factor: f, motivo: "luz nula" }, { gen: 51, alelos: ["puntos", "líneas"], factor: f, motivo: "luz nula" }, { gen: 46, alelos: ["leucístico", "melánico"], factor: f, motivo: "luz nula" });
    }
    if (t.turbidez === "alta") {
        s.push({ gen: 58, alelos: ["electrorrecepción"], factor: f, motivo: "turbidez alta" }, { gen: 31, alelos: ["largos"], factor: f, motivo: "turbidez alta" }, { gen: 17, extremo: -1, factor: f, motivo: "turbidez alta" });
    }
    if (t.corriente === "alta") {
        s.push({ gen: 25, alelos: ["ventosa"], factor: f, motivo: "corriente alta" }, { gen: 5, extremo: -1, factor: f, motivo: "corriente alta" }, { gen: 80, alelos: ["sobre el fondo"], factor: f, motivo: "corriente alta" });
    }
    if (t.luz === "alta" && t.profundidad_m != null && t.profundidad_m <= 10) {
        s.push({ gen: 45, alelos: ["metálico"], factor: f, motivo: "luz alta y 10 m o menos" }, { gen: 50, extremo: 1, factor: f, motivo: "luz alta y 10 m o menos" }, { gen: 47, alelos: ["contrasombreado"], factor: f, motivo: "luz alta y 10 m o menos" });
    }
    if (t.fondo && /arena|fango/.test(norm(t.fondo))) {
        s.push({ gen: 80, alelos: ["enterrado"], factor: f, motivo: "fondo con arena o fango" }, { gen: 59, alelos: ["camuflaje"], factor: f, motivo: "fondo con arena o fango" });
    }
    if (t.agua === "salobre")
        s.push({ gen: 84, extremo: 1, factor: f, motivo: "agua salobre" });
    return s;
}
/** Reglas de un tanque por su id: "1" … "36", "F1" (Carcinización), "F2" (Caldo primordial) o "F3" (Sin reglas). */
const REGLAS = new Map();
export function reglasDe(tanque, op = {}) {
    if (typeof tanque === "object")
        return tanque;
    const simple = op.tasaMutacion == null && op.tamanoMedianoCm == null && !op.sesgosExtra;
    const k = String(tanque);
    if (simple) {
        const r = REGLAS.get(k);
        if (r)
            return r;
    }
    const r = reglasNuevas(tanque, op);
    if (simple)
        REGLAS.set(k, r);
    return r;
}
function reglasNuevas(tanque, op) {
    const id = idDe(tanque);
    const t = tanqueDoc(id);
    if (!t)
        throw new Error(`No existe el tanque «${tanque}»`);
    const tipo = id === TANQUE_CARCINIZACION ? "carcinizacion" : id === TANQUE_CALDO ? "caldo" : id === TANQUE_SIN_REGLAS ? "sinReglas" : "real";
    const tasa = tipo === "sinReglas" ? TASA_SIN_REGLAS : Math.min(TASA_MAXIMA, Math.max(0, op.tasaMutacion ?? TASA_MUTACION));
    const sesgos = tipo === "sinReglas" ? [] : sesgosAmbientales(t); // Sin reglas: sin sesgo ambiental
    if (tipo === "carcinizacion")
        sesgos.push({ gen: 1, grupo: "AR", factor: 3, motivo: "Carcinización: el gen 1 se sesga ×3 hacia planos del grupo AR" });
    if (tipo !== "sinReglas" && t.tamano === "S" && op.tamanoMedianoCm != null) {
        sesgos.push({ gen: 2, hacia: tamanoAGen(op.tamanoMedianoCm), factor: 2, motivo: "regla de isla: tanque S" });
    }
    if (tipo !== "sinReglas" && op.sesgosExtra)
        sesgos.push(...op.sesgosExtra);
    return {
        id, nombre: t.nombre, tipo, fantasia: tipo !== "real", tasaMutacion: tasa,
        pesoFantasia: tipo === "real" ? 0 : tipo === "sinReglas" ? 3 : 1, pesoRaro: tipo === "real" ? 0.2 : 1,
        cruzaGrupos: tipo !== "real", dibujaFantasia: tipo !== "real", injertosF1: tipo === "sinReglas", sesgos, ambiente: t,
    };
}
// ---------------------------------------------------------------- escalas de los genes continuos con unidad
const CM_MIN = 1e-4, CM_MAX = 4000; // gen 2: de 1 µm a 40 m, en escala logarítmica
/** Tamaño adulto en cm → valor del gen 2 (0..1). */
export const tamanoAGen = (cm) => Math.min(1, Math.max(0, Math.log(cm / CM_MIN) / Math.log(CM_MAX / CM_MIN)));
/** Valor del gen 2 → tamaño adulto en cm. */
export const genATamano = (v) => CM_MIN * Math.exp(v * Math.log(CM_MAX / CM_MIN));
/** Gen 81: de −2 °C a 80 °C, lineal. */
export const tempAGen = (c) => Math.min(1, Math.max(0, (c + 2) / 82));
export const genATemp = (v) => -2 + 82 * v;
/** Gen 83: de superficie a 11 000 m. El documento no dice la escala: se usa logarítmica (ver DUDAS.md). */
export const profAGen = (m) => Math.min(1, Math.max(0, Math.log1p(m) / Math.log1p(11000)));
export const genAProf = (v) => Math.expm1(v * Math.log1p(11000));
/** Gen 82: dulce < 0,33 ≤ salobre ≤ 0,66 < marina. */
export const aguaAGen = (agua) => (agua === "marina" ? 0.85 : agua === "salobre" ? 0.5 : 0.15);
export const genAAgua = (v) => (v < 0.33 ? "dulce" : v <= 0.66 ? "salobre" : "marina");
/** Grupo (VP, VT, AR…) de un plano del documento; null si no se conoce. */
export function grupoDePlano(plano) {
    const t = norm(plano.replace(/^✦\s*/, ""));
    const p = PLANOS_DOC.planos.find((x) => norm(x.nombre) === t) ?? PLANOS_DOC.planos.find((x) => t.startsWith(norm(x.nombre)));
    return p ? p.grupo : null;
}
