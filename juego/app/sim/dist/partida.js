// Partida nueva, guardar y cargar.
import { AJUSTES } from "./ajustes.js";
import { censar } from "./genealogia.js";
import { VERSION_PARTIDA } from "./tipos.js";
export function nuevaPartida(op = {}) {
    return {
        version: VERSION_PARTIDA,
        semilla: (op.semilla ?? 1) >>> 0 || 1,
        reloj: { t: 0, velocidad: 1, real: op.ahora ?? null, inicioReal: op.ahora ?? null, horaInicial: op.horaInicial ?? AJUSTES.horaInicial },
        cuenta: { individuo: 0, puesta: 0, forzado: 0, linaje: 0 },
        tanques: {}, individuos: {}, puestas: {},
        catalogo: { entradas: {}, nuevas: [], siguienteNumero: AJUSTES.primerNumeroEspecieNueva, totales: { eclosiones: 0, variantes: 0, especiesNuevas: 0, enPruebaRetiradas: 0 } },
        linajes: {}, oceano: { total: 0, llegadas: [] }, legendarios: {}, diario: [],
        genealogia: {}, progresion: { activa: op.progresion ?? AJUSTES.progresion.activa },
    };
}
/** Texto JSON de la partida. Lleva `version` para poder migrar partidas antiguas al cargar. */
export const guardar = (p) => JSON.stringify(p);
/** Pasos de migración: `MIGRACIONES[n]` convierte una partida de la versión n a la n + 1. */
const MIGRACIONES = {
    // 1 → 2: la partida lleva dentro la hora inicial, la progresión y la genealogía (el diario pasa a ser el largo, sin
    // cambiar de forma). La genealogía se reconstruye con quien vive ahora y lo que guardan sus árboles (padres y
    // abuelos); la progresión queda activa solo si la partida no había abierto ya más de un tanque.
    1: (o) => {
        const p = o;
        p.reloj.horaInicial ??= AJUSTES.horaInicial;
        p.progresion ??= { activa: AJUSTES.progresion.activa && Object.keys(p.tanques ?? {}).length <= 1 };
        if (!p.genealogia) {
            p.genealogia = {};
            if (p.individuos && p.catalogo)
                censar(p);
        }
    },
};
/** Carga una partida guardada (texto u objeto ya leído). Migra las versiones antiguas y rechaza las futuras. */
export function cargar(datos) {
    const o = (typeof datos === "string" ? JSON.parse(datos) : JSON.parse(JSON.stringify(datos)));
    if (!o || typeof o !== "object" || typeof o.version !== "number")
        throw new Error("No es una partida del Acuario: le falta el número de versión");
    if (o.version > VERSION_PARTIDA)
        throw new Error(`La partida es de una versión más nueva (${o.version}) que esta app (${VERSION_PARTIDA})`);
    while (o.version < VERSION_PARTIDA) {
        const paso = MIGRACIONES[o.version];
        if (!paso)
            throw new Error(`No sé migrar una partida de la versión ${String(o.version)}`);
        paso(o);
        o.version = o.version + 1;
    }
    for (const k of ["semilla", "reloj", "cuenta", "tanques", "individuos", "puestas", "catalogo", "linajes", "oceano", "legendarios", "diario", "genealogia", "progresion"]) {
        if (o[k] == null)
            throw new Error(`Partida incompleta: falta «${k}»`);
    }
    return o;
}
