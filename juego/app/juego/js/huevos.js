// Puestas: lo único que el dibujo del Laboratorio no trae. Huevos (esferas pequeñas y translúcidas con su embrión),
// burbujas del nido de burbujas y el hoyo de un nido en la arena, dibujados como puntos en el mismo contexto WebGL2,
// entre las criaturas y el primer plano del tanque (gancho `entreCapas` del Tanque).

const VS = `#version 300 es
layout(location=0) in vec4 aH;   // x (pantalla, 0..aspecto), y (0..1), radio (alto del tanque = 1), fase
layout(location=1) in vec4 aC;   // color y opacidad
layout(location=2) in float aK;  // clase: 0 huevo · 1 burbuja (nido de burbujas) · 2 hoyo del nido (sombra achatada)
uniform vec2 uRes;
uniform float uAsp;
out vec4 vC; out float vF; out float vK;
void main() {
  gl_Position = vec4((aH.x / uAsp) * 2.0 - 1.0, aH.y * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = max(3.0, aH.z * 2.0 * uRes.y);
  vC = aC; vF = aH.w; vK = aK;
}`;
const FS = `#version 300 es
precision mediump float;
in vec4 vC; in float vF; in float vK; out vec4 o;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0; p.y = -p.y;
  if (vK > 1.5) {
    // hoyo del nido: una sombra ovalada y blanda sobre la arena, con el borde algo más claro (arena removida)
    float r = length(vec2(p.x, p.y * 3.2));
    if (r > 1.0) discard;
    float hondo = smoothstep(1.0, 0.25, r);
    float borde = smoothstep(0.62, 0.9, r) * smoothstep(1.0, 0.9, r);
    vec3 col = mix(vC.rgb * 0.35, vC.rgb * 1.25, borde);
    float a = (hondo * 0.5 + borde * 0.35) * vC.a;
    o = vec4(col * a, a);
    return;
  }
  float r = length(p);
  if (r > 1.0) discard;
  float borde = smoothstep(1.0, 0.82, r);
  if (vK > 0.5) {
    // burbuja: casi vacía, con el aro y un brillo
    float aro = smoothstep(0.55, 0.95, r);
    float brillo = smoothstep(0.34, 0.0, length(p - vec2(-0.38, 0.42)));
    float a = clamp(0.10 + aro * 0.42 + brillo * 0.75, 0.0, 1.0) * borde * vC.a;
    o = vec4(mix(vC.rgb, vec3(1.0), 0.35 + 0.65 * brillo) * a, a);
    return;
  }
  float cascara = mix(0.30, 0.78, smoothstep(0.35, 1.0, r));           // translúcida: más densa hacia el borde
  float embrion = smoothstep(0.46, 0.18, length(p - 0.26 * vec2(cos(vF), sin(vF))));
  vec3 col = mix(vC.rgb, vC.rgb * 0.22, embrion * 0.85);
  col += vec3(0.95) * smoothstep(0.38, 0.0, length(p - vec2(-0.36, 0.42))) * 0.55;   // brillo
  float a = clamp(cascara + embrion * 0.35, 0.0, 1.0) * borde * vC.a;
  o = vec4(col * a, a);
}`;

function programa(gl) {
  const sh = (tipo, src) => {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("Huevos: " + gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("Huevos: " + gl.getProgramInfoLog(p));
  return { p, uRes: gl.getUniformLocation(p, "uRes"), uAsp: gl.getUniformLocation(p, "uAsp") };
}

export class Huevos {
  constructor(glw) {
    this.gl = glw.gl;
    this.P = null;
    this.n = 0;
    this.datos = new Float32Array(64 * 9);
  }

  /** lista: [{x, y, r, fase, col: [r, g, b], a, k}] con x ya en coordenadas de pantalla (0..aspecto); k = clase
   *  (0 huevo, 1 burbuja, 2 hoyo de nido). Se pintan en el orden de la lista. */
  pintar(lista, W, H, aspecto, vp = null) {
    if (!lista.length) return;
    const gl = this.gl;
    if (!this.P) {
      this.P = programa(gl);
      this.vao = gl.createVertexArray();
      this.vb = gl.createBuffer();
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 36, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 36, 16);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 36, 32);
      gl.bindVertexArray(null);
    }
    if (lista.length * 9 > this.datos.length) this.datos = new Float32Array(lista.length * 18);
    const D = this.datos;
    lista.forEach((h, i) => { D.set([h.x, h.y, h.r, h.fase, h.col[0], h.col[1], h.col[2], h.a, h.k || 0], i * 9); });
    gl.viewport(vp ? vp[0] : 0, vp ? vp[1] : 0, W, H);
    gl.scissor(vp ? vp[0] : 0, vp ? vp[1] : 0, W, H);
    gl.useProgram(this.P.p);
    gl.uniform2f(this.P.uRes, W, H);
    gl.uniform1f(this.P.uAsp, aspecto);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
    gl.bufferData(gl.ARRAY_BUFFER, D.subarray(0, lista.length * 9), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.POINTS, 0, lista.length);
    gl.bindVertexArray(null);
  }
}
