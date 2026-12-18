// Lo que comparten todos los módulos de la interfaz: el estado de la vista y los avisos. No importa a nadie de la
// interfaz, para que los demás puedan importarlo sin dar vueltas.
import { $, el } from "./ui.js";

const J = {
  gl: null, cat: null, tq: null, retratos: null,
  t: 0,                  // segundos reales de animación
  vista: null,           // última S.vistaTanque del tanque abierto
  sincronizar: true,     // pedir la vista en el próximo cuadro
  desdeSync: 0,
  pendientes: 0,
  medida: { n: 0, dt: 0, js: 0, peor: 0, logica: 0 },
  luz: [-0.35, 0.6],
  lugar: "tanque",       // "tanque" u "oceano": qué escena ocupa la pantalla
  vistaOc: null,         // vista del océano (misma forma que la de un tanque)
  oyentes: new Set(),    // f(sucesos): paneles abiertos que quieren enterarse de lo que pasa
  cadaCuadro: new Set(), // f(dt, ahora)
  alArrancar: [],        // f(inicio)
  panel: null,
  // las pone main.js: abrirTanque(id), alTocar(cosa), alEscape(), alIrse(id), alCambiarPartida()
};
export default J;

export function aviso(texto, clase = "") {
  const d = el("div", { class: clase }, texto);
  $("#avisos").append(d);
  setTimeout(() => d.remove(), clase === "mal" ? 9000 : 4500);
}
const vistos = new Set();
export const avisoUnaVez = (m) => { if (!vistos.has(m)) { vistos.add(m); console.warn(m); } };

let cola = [], hasta = 0;
/** Enseña un suceso del acuario abajo, en letra de cuaderno; si llegan varios, de uno en uno. */
export function contar(texto) { if (texto) cola.push(texto); if (cola.length > 4) cola = cola.slice(-4); }
export function pasoSucesos(ahora) {
  const c = $("#suceso");
  if (ahora < hasta) return;
  if (c.classList.contains("visible")) { c.classList.remove("visible"); hasta = ahora + 1300; return; }
  if (!cola.length) return;
  c.textContent = cola.shift();
  c.classList.add("visible");
  hasta = ahora + 5200;
}
