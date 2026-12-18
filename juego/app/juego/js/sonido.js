// Sonido ambiente, muy discreto y desactivado por defecto. Todo sintetizado con Web Audio, sin archivos:
//   · un rumor grave de agua (ruido marrón por un filtro que se mueve despacio),
//   · un brillo tenue de superficie (ruido en banda estrecha que sube y baja),
//   · y, de tarde en tarde, una burbuja (un seno corto que sube de tono), cada vez en un lado.
// De noche todo baja. No depende de la simulación ni la cambia. Se enciende en «Partida» o con la tecla M.
// Los navegadores solo dejan sonar después de un gesto: si el ajuste viene activado de la partida, arranca con el
// primer clic o la primera tecla.

let ctx = null, maestro = null, rumor = null, brillo = null, filtro = null, activo = false, temporizador = null, noche = false;
const VOLUMEN = 0.055;   // tope del volumen general: tiene que oírse solo si se presta atención

function ruido(c, segundos, marron) {
  const n = Math.floor(c.sampleRate * segundos), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  let ultimo = 0;
  for (let i = 0; i < n; i++) {
    const blanco = Math.random() * 2 - 1;
    if (marron) { ultimo = (ultimo + 0.02 * blanco) / 1.02; d[i] = ultimo * 3.2; } else d[i] = blanco;
  }
  // el final enlaza con el principio (sin chasquido al repetirse)
  const f = Math.floor(c.sampleRate * 0.25);
  for (let i = 0; i < f; i++) { const k = i / f; d[n - f + i] = d[n - f + i] * (1 - k) + d[i] * k; }
  return b;
}

function montar() {
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return false;
  ctx = new C();
  maestro = ctx.createGain(); maestro.gain.value = 0; maestro.connect(ctx.destination);
  // rumor de agua
  const fr = ctx.createBufferSource(); fr.buffer = ruido(ctx, 5, true); fr.loop = true;
  filtro = ctx.createBiquadFilter(); filtro.type = "lowpass"; filtro.frequency.value = 380; filtro.Q.value = 0.4;
  rumor = ctx.createGain(); rumor.gain.value = 0.9;
  const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
  lfo.frequency.value = 0.045; lfoG.gain.value = 110; lfo.connect(lfoG); lfoG.connect(filtro.frequency);
  fr.connect(filtro); filtro.connect(rumor); rumor.connect(maestro);
  // brillo de superficie
  const fb = ctx.createBufferSource(); fb.buffer = ruido(ctx, 3, false); fb.loop = true;
  const banda = ctx.createBiquadFilter(); banda.type = "bandpass"; banda.frequency.value = 1500; banda.Q.value = 1.6;
  brillo = ctx.createGain(); brillo.gain.value = 0.018;
  const lfo2 = ctx.createOscillator(), lfo2G = ctx.createGain();
  lfo2.frequency.value = 0.11; lfo2G.gain.value = 0.014; lfo2.connect(lfo2G); lfo2G.connect(brillo.gain);
  fb.connect(banda); banda.connect(brillo); brillo.connect(maestro);
  fr.start(); fb.start(); lfo.start(); lfo2.start();
  return true;
}

/** Una burbuja: un seno corto que sube de tono, suave, en un lado al azar. */
function burbuja(fuerza = 1) {
  if (!ctx || !activo || ctx.state !== "running") return;
  const t = ctx.currentTime + 0.02, f0 = 260 + Math.random() * 420, dur = 0.07 + Math.random() * 0.09;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = "sine"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * (1.8 + Math.random() * 0.9), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22 * fuerza * (noche ? 0.6 : 1), t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let salida = g;
  if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.random() * 1.6 - 0.8; g.connect(p); salida = p; }
  o.connect(g); salida.connect(maestro);
  o.start(t); o.stop(t + dur + 0.05);
}
function programar() {
  clearTimeout(temporizador);
  if (!activo) return;
  temporizador = setTimeout(() => {
    burbuja(0.5 + Math.random() * 0.5);
    if (Math.random() < 0.3) setTimeout(() => burbuja(0.4), 90 + Math.random() * 160);   // a veces suben dos seguidas
    programar();
  }, (noche ? 9000 : 5000) + Math.random() * (noche ? 16000 : 11000));
}

function alGesto() { if (activo && ctx && ctx.state === "suspended") ctx.resume().catch(() => {}); }

export const sonido = {
  get activo() { return activo; },
  /** ¿Suena de verdad? (el navegador puede tenerlo en espera hasta el primer gesto) */
  get sonando() { return !!ctx && activo && ctx.state === "running"; },
  disponible: () => !!(window.AudioContext || window.webkitAudioContext),
  /** Enciende o apaga el ambiente. Entra y sale despacio. */
  activar(si) {
    si = !!si;
    if (si === activo) return activo;
    if (si && !ctx && !montar()) return false;
    activo = si;
    const t = ctx.currentTime;
    maestro.gain.cancelScheduledValues(t);
    maestro.gain.setValueAtTime(maestro.gain.value, t);
    maestro.gain.linearRampToValueAtTime(si ? VOLUMEN * (noche ? 0.6 : 1) : 0, t + (si ? 2.5 : 0.6));
    if (si) {
      ctx.resume().catch(() => {});
      window.addEventListener("pointerdown", alGesto, { passive: true });
      window.addEventListener("keydown", alGesto, { passive: true });
      programar();
    } else {
      clearTimeout(temporizador);
      setTimeout(() => { if (!activo && ctx) ctx.suspend().catch(() => {}); }, 800);
    }
    return activo;
  },
  /** De noche, más bajo y más grave. */
  noche(si) {
    si = !!si;
    if (si === noche) return;
    noche = si;
    if (!ctx || !activo) return;
    const t = ctx.currentTime;
    maestro.gain.linearRampToValueAtTime(VOLUMEN * (noche ? 0.6 : 1), t + 6);
    filtro.frequency.linearRampToValueAtTime(noche ? 260 : 380, t + 6);
  },
  /** Con la ventana oculta no suena. */
  ocultar(si) { if (!ctx || !activo) return; if (si) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); },
  burbuja,
  estado: () => ({ activo, contexto: ctx?.state || null, volumen: maestro ? +maestro.gain.value.toFixed(4) : 0, noche }),
};
