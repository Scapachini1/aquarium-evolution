// Rasgos legendarios: las recetas viven en el motor de genes (una sola vez, para el motor, la simulación y el
// Laboratorio). Aquí solo se les da el nombre con el que el núcleo las ha usado siempre. Cómo se usan al nacer una cría
// (pistas, rachas, descubrimiento) está en nacimiento.ts.
export { RECETAS, RECETA, evaluarRecetas as evaluar, aplicarReceta as aplicar, cmDeFenotipo as cmDe, alargamientoDoc as alargamiento, compresionDoc as compresion, contextoReceta, } from "./motor.js";
