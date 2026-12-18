// Día y noche suaves, ligados al reloj de juego. No cambia nada de la simulación: es solo luz.
// Un velo de color sobre el agua (CSS, sin tocar el dibujo) y la dirección de la luz, que cruza de un lado a otro.
// Las horas son las del reloj que se enseña («Día N · hh:mm»): amanece hacia las 6 y anochece hacia las 20.

const MOMENTOS = [
  // hora, color del velo, opacidad, nombre
  [0, [6, 16, 44], 0.46, "noche"],
  [5, [8, 20, 52], 0.42, "noche"],
  [6.5, [120, 70, 60], 0.20, "amanecer"],
  [8.5, [255, 236, 200], 0.04, "mañana"],
  [12, [255, 255, 255], 0.0, "mediodía"],
  [17, [255, 226, 170], 0.05, "tarde"],
  [19.5, [150, 70, 50], 0.20, "atardecer"],
  [21.5, [10, 22, 58], 0.40, "noche"],
  [24, [6, 16, 44], 0.46, "noche"],
];
const lerp = (a, b, t) => a + (b - a) * t;

/** `frac`: fracción del día (0 = medianoche, 0,5 = mediodía). → {velo (css), opacidad, luz: [x, y], momento, nombre, noche} */
export function luzDelDia(frac) {
  const h = (((frac % 1) + 1) % 1) * 24;
  let i = 0;
  while (i < MOMENTOS.length - 2 && h >= MOMENTOS[i + 1][0]) i++;
  const A = MOMENTOS[i], B = MOMENTOS[i + 1], t = (h - A[0]) / (B[0] - A[0]), s = t * t * (3 - 2 * t);
  const c = A[1].map((x, k) => Math.round(lerp(x, B[1][k], s)));
  // el sol sale por la izquierda y se pone por la derecha; de noche, una luz alta y quieta (la luna)
  const dia = Math.min(1, Math.max(0, (h - 6) / 14));
  const noche = h < 5.8 || h > 20.6;
  const luz = noche ? [0.2, 0.62] : [lerp(-0.55, 0.55, dia), 0.42 + 0.3 * Math.sin(Math.PI * dia)];
  const nombre = (s < 0.5 ? A : B)[3];
  return { velo: `rgb(${c[0]}, ${c[1]}, ${c[2]})`, opacidad: +lerp(A[2], B[2], s).toFixed(3), luz, momento: nombre, nombre, noche };
}
