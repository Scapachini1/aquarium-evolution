// La hora del día dentro de la partida. `reloj.t` cuenta ms de juego desde el inicio; la partida empieza a una hora
// del día (`reloj.horaInicial`, por defecto las 8:00 del día 1) y de ahí salen el día y la hora que se enseñan, los
// días del diario y la luz. Lo sabe el núcleo para que todos los clientes (app, widget, teléfono) cuenten igual.
import { AJUSTES, DIA, HORA } from "./ajustes.js";
/** Hora inicial de una partida (ms dentro del día); las anteriores a que el núcleo la guardara empezaban a las 8:00. */
export const horaInicialDe = (p) => p.reloj.horaInicial ?? AJUSTES.horaInicial;
/** Día y hora del juego en el momento `t` (ms de juego; por defecto, ahora). */
export function horaDe(p, t = p.reloj.t) {
    const x = t + horaInicialDe(p);
    const dia = Math.floor(x / DIA) + 1;
    const ms = ((x % DIA) + DIA) % DIA;
    const h = Math.floor(ms / HORA), m = Math.floor((ms % HORA) / 60000);
    const hh = ms / HORA;
    return { dia, h, m, ms, frac: ms / DIA, noche: hh < AJUSTES.dia.amanece || hh >= AJUSTES.dia.anochece, texto: `Día ${dia} · ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}` };
}
/** Momento (ms de juego) en que empieza el día `dia` (desde 1) de la partida. */
export const inicioDelDia = (p, dia) => (dia - 1) * DIA - horaInicialDe(p);
