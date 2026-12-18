// Núcleo de simulación del Acuario. Ver LEEME.md.
export * from "./ajustes.js";
export * from "./tipos.js";
export * from "./partida.js";
export * from "./genealogia.js";
export * from "./reloj.js";
export * from "./especies.js";
export * from "./tiempos.js";
export * from "./ambiente.js";
export { capacidad, libres, residentes, individuosDe, fenotipoEn, emparentados } from "./estado.js";
export * from "./nombres.js";
export { RECETAS, RECETA } from "./legendarios.js";
export * from "./pistas.js";
export { candidatas } from "./catalogo.js";
export { parejaPosible, reproductoras, debeEsperarRelevo, reglasDelCruce, tieneParejaDeSuEspecie, repartoDePuesta, esperaHasta } from "./reproduccion.js";
export * from "./simulacion.js";
export * from "./acciones.js";
export * from "./vista.js";
export { recetasDeCasa } from "./nacimiento.js";
