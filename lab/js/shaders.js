// Sombreadores GLSL (WebGL2). Port de kit/shade_ref.py (lit), kit/patterns.py (30 patrones del gen 47)
// y kit/assemble.py (tile_fn: textura de cubierta).

export const PATRONES = [
  "liso", "ribete", "bicolor", "tuxedo", "panda", "máscara", "silla de montar", "rayas horizontales",
  "rayas verticales", "atigrado", "bandas de advertencia", "puntos", "sal y pimienta", "dálmata", "leopardo",
  "jirafa", "reticulado", "laberinto", "marmolado", "mosaico", "perlado", "calicó", "kohaku", "sanke", "showa",
  "tancho", "ojos falsos", "disruptivo", "ombré", "contrasombreado",
  // alelos nuevos (kit/COLOR_GENOMA.md): índices 30–41, mismo orden que patterns.ORDEN
  "franja lateral", "banda única", "banda ocular", "rayas diagonales", "chevrones", "manchas dorsales",
  "ocelo caudal", "mancha humeral", "anillos", "vermiculado", "escamas ribeteadas", "degradado caudal",
];
// genes 103/106 y 107 (mismo orden que patterns.ZONAS y patterns.ALETAS_PATRON)
export const ZONAS = ["todo el cuerpo", "dorso", "flancos", "vientre", "cabeza", "mitad trasera", "pedúnculo y cola", "solo aletas"];
export const ALETAS_PATRON = ["liso", "igual que el cuerpo", "radios marcados", "ribete", "bandas", "puntos", "ocelo", "puntas de color"];
// genes 108, 111 y 113 (kit/COLOR_GENOMA_2.md; mismo orden que patterns.ZONAS_COLOR, ALETAS_SEL y PATRON_EN)
export const ZONAS_COLOR = ["ninguna", "mentón y garganta", "hocico", "coronilla", "cabeza entera", "nuca y lomo", "pedúnculo",
  "mitad trasera", "opérculo"];
export const ALETAS_SEL = ["ninguna", "caudal", "dorsal", "anal", "pectorales", "pélvicas", "impares", "pares"];
export const PATRON_EN = ["todas", "solo la destacada", "caudal", "dorsal", "impares", "pares"];
// efectos por gen (kit/COLOR_GENOMA_3.md, fase 2; mismo orden que patterns.BIOLUM, EFECTOS y EFECTOS_FX)
export const BIOLUM = ["ninguna", "puntos", "líneas", "contorno", "señuelo", "luz roja"];
export const EFECTOS = ["ninguno", "cambio de color", "nubes de cromatóforos", "ultranegro", "polarizado"];
export const EFECTOS_FX = ["ninguno", "holográfico", "galaxia", "glitch", "tinta viva", "arcoíris rotatorio"];

// ---------------------------------------------------------------------------------------------
// Vértices: la malla ya viene colocada (posición estática en unidades de mundo + matriz de normales).
// Aquí solo se anima: onda viajera del cuerpo, giro de pares sobre su pivote y ondulación de aletas
// pesada por a.G (0 base → 1 punta).
export const PIECE_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec2 aPos;     // posición estática (mundo)
layout(location=1) in vec2 aUV;      // coordenada de textura (0..1, y hacia abajo)
layout(location=2) in vec4 aNM;      // matriz 2x2 de normales (columnas)
layout(location=3) in vec2 aLocal;   // coordenadas locales sin deformar de la pieza (unidades)

uniform vec4 uCam;        // (cx, cz, sx, sy): clip = (p - c) * s
uniform float uTime;      // fase animada (radianes de la onda principal)
uniform vec4 uWave;       // (x_hocico, longitud, amplitud, ondas por cuerpo)
uniform int uMode;        // 0 = sigue la onda vértice a vértice, 1 = rígida en su anclaje, 2 = articulada (solo variante MOV)
uniform vec2 uAnchor;
uniform float uPivot;     // giro extra (radianes) alrededor del anclaje
uniform vec4 uFlutter;    // (amplitud, ciclos por unidad, desfase, multiplicador de frecuencia)
uniform int uFlutterDir;  // 0 = vertical, 1 = horizontal
uniform sampler2D uTexA;
// Colocación de la escena entera (vista Tanque). Identidad en las demás vistas: uXf = (0,0,1,1), uXc = 0.
uniform vec4 uXf;         // (x, y) destino, escala, c = escala horizontal con signo (-1 = volteada, mira a la izquierda)
uniform vec3 uXc;         // (x, y) centro local de la escena, cabeceo (radianes)

out vec2 vUV;
out vec2 vLocal;
out vec4 vNM;
out vec2 vWorld;          // posición estática en el mundo (sin animar): patrones de aletas
#ifdef LAT
// ---- batido lateral visto de perfil (kit/NADO.md): la onda va hacia la cámara y hacia el fondo
uniform vec4 uOndaEje;    // (fracción vertical, exponente de la envolvente, amplitud en el hocico, perspectiva)
uniform vec4 uOndaY;      // (altura del eje del cuerpo, resto de aleteo vertical de la caudal, pendiente de la envolvente en la cola, realce de la luz)
out vec2 vYaw;            // (seno, coseno) del giro del tramo alrededor del eje vertical
#endif
#ifdef MOV
// ---- modos de nado con movimiento propio (kit/NADO.md): cuerpo rígido que cabecea, piezas que pivotan en su anclaje
// (aleteo, remo, patas), ala de cuerpo, pulso de chorro y vaivén de sésiles. Todo sale de uTime y de uniformes fijos.
uniform vec4 uMovC;       // (x, y) centro del cuerpo, 1/largo, 1/semialto
uniform vec4 uMovR;       // (cabeceo en radianes, vaivén vertical, avance a lo largo del eje, pulso de escala)
uniform vec4 uMovT;       // (multiplicador de frecuencia, fase, fracción del ciclo que dura el golpe, ángulo del eje)
uniform vec4 uMovW;       // ala de cuerpo: (amplitud, exponente hacia la punta, ondas a lo largo, retraso hacia la punta)
uniform vec4 uMovS;       // (frecuencia propia del ala; negativa = el ala viene hacia la cámara, ondas del pulso a lo largo del eje, vaivén de sésil, ondas del vaivén)
uniform float uMovK;      // ganancia de todo el movimiento (0 = quieta)
uniform vec4 uArt;        // pieza: (giro en radianes, multiplicador de frecuencia, fase, fracción del golpe)
uniform vec4 uArt2;       // (flexión en la punta, 1/largo de la pieza, retraso hacia la punta, acortamiento)
uniform vec4 uArt3;       // rizo de aleta: (amplitud, ondas por unidad local, 1/alto); desfase del acortamiento
uniform vec4 uArt4;       // (dirección del rizo x, y; resto de onda suave; respuesta al ala de cuerpo)
uniform vec4 uArt5;       // batido hacia la cámara: (alto medio, amplitud con signo, retraso de la punta, ángulo del eje del cuerpo); amplitud 0 = no bate
// pieza hija (va sobre otra que gira: anémonas en una pinza, ojo en la cabeza): el movimiento de su padre, evaluado
// en el punto donde va la hija. La hija lo sigue entera, sin deformarse, alrededor del anclaje del padre.
uniform vec4 uPad;        // padre: (giro en radianes, multiplicador de frecuencia, fase, fracción del golpe)
uniform vec4 uPad2;       // padre: (flexión hasta el anclaje de la hija, retraso hasta ahí, acortamiento, desfase del acortamiento)
uniform vec4 uPad3;       // (x, y) anclaje del padre; z = 1 si la pieza tiene padre que se mueve
// Ciclo de golpe y recobro: baja de +1 a −1 en la fracción d del ciclo (golpe) y vuelve despacio (recobro).
// Con d = 0,5 es un coseno.
float golpe(float ph, float d) {
  float f = fract(ph * 0.15915494);
  return f < d ? cos(3.14159265 * f / d) : -cos(3.14159265 * (f - d) / (1.0 - d));
}
#endif

float W(float x) {
  float u = max((uWave.x - x) / uWave.y, 0.0);
  float uu = min(u, 1.7);
  float a = uWave.z * (0.07 + 0.93 * uu * uu);
  return a * sin(6.2831853 * uWave.w * u - uTime);
}
float Wd(float x) { return (W(x + 0.003) - W(x - 0.003)) / 0.006; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
#ifdef LAT
// Onda lateral z(u, t) = A · env(u) · sen(K u − t), con u = 0 en el hocico y 1 en el pedúnculo (o en la punta de
// la cola en los montajes). Detrás de u = 1 la envolvente sigue recta (la aleta caudal pivota en el pedúnculo).
vec2 envL(float u) {      // (envolvente, su derivada respecto a u), sin la amplitud
  float e0 = uOndaEje.z, ex = uOndaEje.y;
  if (u <= 0.0) return vec2(e0, 0.0);
  if (u <= 1.0) { float q = pow(u, ex - 1.0); return vec2(e0 + (1.0 - e0) * q * u, (1.0 - e0) * ex * q); }
  float m = uOndaY.z;
  return u < 1.7 ? vec2(1.0 + m * (u - 1.0), m) : vec2(1.0 + m * 0.7, 0.0);
}
vec2 ondaL(float u) {     // (desplazamiento lateral, pendiente dz/dx = tangente del giro del tramo)
  vec2 e = envL(u);
  float K = 6.2831853 * uWave.w, ph = K * max(u, 0.0) - uTime;
  float sn = sin(ph), cs = cos(ph);
  return vec2(uWave.z * e.x * sn, -(uWave.z / uWave.y) * (e.y * sn + (u > 0.0 ? e.x * K * cs : 0.0)));
}
// Acortamiento acumulado desde el hocico: un tramo girado th ocupa cos(th) de su largo, así que el punto u se
// adelanta la integral de (1 − cos th). Es una función solo de x: todas las piezas la comparten y no se abren
// costuras. Cuadratura de Gauss-Legendre de 8 puntos en [0, u].
const float GX[8] = float[8](0.0198550718, 0.1016667613, 0.2372337950, 0.4082826788, 0.5917173212, 0.7627662050, 0.8983332387, 0.9801449282);
const float GW[8] = float[8](0.0506142681, 0.1111905172, 0.1568533229, 0.1813418917, 0.1813418917, 0.1568533229, 0.1111905172, 0.0506142681);
float acortaL(float u) {
  if (u <= 0.0) return 0.0;
  float sum = 0.0;
  for (int i = 0; i < 8; i++) { float s = ondaL(u * GX[i]).y; sum += GW[i] * (1.0 - inversesqrt(1.0 + s * s)); }
  return uWave.y * u * sum;
}
#endif

void main() {
  vec2 p = aPos;
  float th = 0.0;
  float g = textureLod(uTexA, aUV, 2.0).g;
#ifdef MOV
  float sbB = 1.0;                                   // alto relativo de la pieza que bate hacia la cámara (< 0: al otro lado)
  vec2 axB = vec2(1.0, 0.0);                         // eje del cuerpo
#endif
#ifdef LAT
  // tramo del cuerpo del que cuelga el vértice: el suyo (uMode 0) o el del anclaje (pieza rígida, uMode 1)
  float ur = (uWave.x - (uMode == 1 ? uAnchor.x : p.x)) / uWave.y;
  vec2 wl = ondaL(ur);
  float sl = wl.y;                                   // tangente del giro alrededor del eje vertical
  float thv = atan(uOndaEje.x * sl);                 // resto de onda vertical: giro en el plano
  if (uMode == 1) {
    vec2 d = rot(uPivot) * (p - uAnchor);
    d.x *= inversesqrt(1.0 + sl * sl);               // la pieza rígida gira con su tramo: se acorta
    p = uAnchor + rot(thv) * d;
    th = thv + uPivot;
  } else th = thv;
  p += vec2(acortaL(ur), uOndaEje.x * wl.x);
  if (uFlutter.x != 0.0) {
    float dist = length(aPos - uAnchor);
    float f = uFlutter.x * g * sin(6.2831853 * uFlutter.y * dist - uTime * uFlutter.w + uFlutter.z);
    float tf = f * 6.2831853 * uFlutter.y * 0.5;
    if (uFlutterDir == 0) { p.y += f; th += atan(tf); }
    else if (uFlutterDir == 2) {                     // aleta caudal: su aleteo también es lateral
      p.y += f * uOndaY.y; th += atan(tf * uOndaY.y);
      sl += 2.5 * tf * (1.0 - uOndaY.y);
    } else p.x += f;
  }
  // perspectiva: lo que viene hacia la cámara crece un poco alrededor del eje del cuerpo
  p.y = uOndaY.x + (p.y - uOndaY.x) * (1.0 + uOndaEje.w * wl.x / uWave.y);
  sl *= uOndaY.w;                                    // realce: la luz barre el flanco algo más de lo que gira
  float cy = inversesqrt(1.0 + sl * sl);
  vYaw = vec2(sl * cy * (uXf.w < 0.0 ? -1.0 : 1.0), cy);
#elif defined(MOV)
  float phc = uTime * uMovT.x + uMovT.y;             // fase del ciclo de la criatura
  if (uMode == 2) {                                  // pieza articulada: gira (y se dobla) alrededor de su anclaje
    vec2 d = p - uAnchor;
    float r = min(length(d) * uArt2.y, 1.6);         // 0 en el anclaje, 1 en la punta
    float ph = uTime * uArt.y + uArt.z;
    if (uArt5.y != 0.0) {
      // ala o aleta que bate hacia la cámara (de perfil): sube y baja girando sobre el eje del cuerpo, asi que en
      // pantalla se acorta a lo alto, pasa por el eje (de canto) y sigue al otro lado enseñando su otra cara. La punta
      // va retrasada: el ala se curva durante la batida
      axB = vec2(cos(uArt5.w), sin(uArt5.w));
      sbB = 1.0 + uMovK * (uArt5.x + uArt5.y * golpe(ph - uArt5.z * r, uArt.w) - 1.0);
      vec2 nB = vec2(-axB.y, axB.x);
      d = axB * dot(d, axB) + nB * (dot(d, nB) * sbB);
    }
    float a = uMovK * (uArt.x * golpe(ph, uArt.w) + uArt2.x * r * golpe(ph - uArt2.z * r, uArt.w));
    d = rot(a) * d * (1.0 - uMovK * uArt2.w * (0.5 + 0.5 * sin(ph + uArt3.w)));
    p = uAnchor + d;
    th = a;
    if (uArt3.x != 0.0)                              // rizo que recorre la aleta, nulo en su base
      p += uArt4.xy * (uMovK * uArt3.x * min(abs(aLocal.y) * uArt3.z, 1.0) * sin(6.2831853 * uArt3.y * aLocal.x - ph));
  }
  if (uArt4.z != 0.0) {                              // resto de onda suave (colas de látigo, cuerpos blandos), nula en el anclaje
    p.y += uArt4.z * (W(p.x) - W(uAnchor.x));
    th += atan(uArt4.z * Wd(p.x));
  }
  if (uPad3.z != 0.0) {                              // pieza hija: después de su propio movimiento, el de su padre
    float php = uTime * uPad.y + uPad.z;
    float ap = uMovK * (uPad.x * golpe(php, uPad.w) + uPad2.x * golpe(php - uPad2.y, uPad.w));
    p = uPad3.xy + rot(ap) * (p - uPad3.xy) * (1.0 - uMovK * uPad2.z * (0.5 + 0.5 * sin(php + uPad2.w)));
    th += ap;
  }
  vec2 qm = p - uMovC.xy;
  if (uMovW.x != 0.0 && uArt4.w != 0.0) {            // ala de cuerpo: los bordes suben y bajan (o vienen hacia la cámara)
    float sa = min(abs(qm.y) * uMovC.w, 1.5);
    float ua = (uWave.x - p.x) * uMovC.z;
    float wa = pow(sa, uMovW.y) * golpe(phc * abs(uMovS.x) - 6.2831853 * uMovW.z * ua - uMovW.w * sa, uMovT.z) * uArt4.w * uMovK;
    if (uMovS.x > 0.0) qm.y += uMovW.x * wa;
    else qm.y *= 1.0 - uMovW.x * (0.5 - 0.5 * wa);
  }
  vec2 ej = vec2(cos(uMovT.w), sin(uMovT.w));        // eje del cuerpo (hacia donde avanza)
  if (uMovR.w != 0.0) {                              // pulso de chorro: se estrecha de golpe hacia atrás y se alarga
    float qa = dot(qm, ej), qp = dot(qm, vec2(-ej.y, ej.x));
    float ub = clamp(0.5 - qa * uMovC.z, 0.0, 1.0);  // 0 delante, 1 detrás
    float cn = (0.5 - 0.5 * golpe(phc - 6.2831853 * uMovS.y * ub, uMovT.z)) * uMovR.w * uMovK;
    qp *= 1.0 - cn * smoothstep(0.0, 0.55, ub);
    qa *= 1.0 + 0.45 * cn;
    qm = ej * qa + vec2(-ej.y, ej.x) * qp;
  }
  if (uMovS.z != 0.0) {                              // vaivén de sésil: la base quieta, la copa se mece
    float hs = clamp(0.5 + 0.5 * qm.y * uMovC.w, 0.0, 1.2);
    qm.x += uMovK * uMovS.z * hs * hs * sin(phc - 6.2831853 * uMovS.w * qm.x * uMovC.z);
  }
  float cb = uMovK * uMovR.x * sin(phc + 0.9);       // cuerpo rígido: cabeceo, vaivén y avance
  qm = rot(cb) * qm;
  th += cb;
  qm.y += uMovK * uMovR.y * sin(phc);
  qm += ej * (uMovK * uMovR.z * (0.5 - 0.5 * golpe(phc - 0.7, uMovT.z)));
  p = uMovC.xy + qm;
  if (uFlutter.x != 0.0) {
    float dist = length(aPos - uAnchor);
    float f = uFlutter.x * g * sin(6.2831853 * uFlutter.y * dist - uTime * uFlutter.w + uFlutter.z);
    if (uFlutterDir == 0) { p.y += f; th += atan(f * 6.2831853 * uFlutter.y * 0.5); }
    else p.x += f;
  }
#else
  if (uMode == 1) {
    vec2 d = rot(uPivot) * (p - uAnchor);
    th = atan(Wd(uAnchor.x));
    d = rot(th) * d;
    p = uAnchor + d + vec2(0.0, W(uAnchor.x));
    th += uPivot;
  } else {
    p.y += W(p.x);
    th = atan(Wd(p.x));
  }
  if (uFlutter.x != 0.0) {
    float dist = length(aPos - uAnchor);
    float f = uFlutter.x * g * sin(6.2831853 * uFlutter.y * dist - uTime * uFlutter.w + uFlutter.z);
    if (uFlutterDir == 0) { p.y += f; th += atan(f * 6.2831853 * uFlutter.y * 0.5); }
    else p.x += f;
  }
#endif
  mat2 N = rot(th) * mat2(aNM.xy, aNM.zw);
#ifdef MOV
  if (sbB < 0.0) N = (2.0 * outerProduct(axB, axB) - mat2(1.0)) * N;   // pieza al otro lado del eje: reflejada, con sus normales
#endif
  // colocación: escala, volteo horizontal y cabeceo. Al voltear, la X de las normales cambia de signo
  // (si no, la luz parecería venir del otro lado); el cabeceo gira también las normales.
  vec2 q = (p - uXc.xy) * uXf.z;
  q.x *= uXf.w;
  p = uXf.xy + rot(uXc.z) * q;
  N = rot(uXc.z) * mat2(uXf.w < 0.0 ? -1.0 : 1.0, 0.0, 0.0, 1.0) * N;
  vNM = vec4(N[0], N[1]);
  vUV = aUV;
  vLocal = aLocal;
  vWorld = aPos;
  gl_Position = vec4((p - uCam.xy) * uCam.zw, 0.0, 1.0);
}`;

// ---------------------------------------------------------------------------------------------
const PATTERN_GLSL = /* glsl */ `
const float ASP = 0.30;
float h2(vec2 i, float s) { return fract(sin(i.x * 127.1 + i.y * 311.7 + s * 74.7) * 43758.5453); }
float vnoise(vec2 p, float s) {
  vec2 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  float a = h2(i, s), b = h2(i + vec2(1, 0), s), c = h2(i + vec2(0, 1), s), d = h2(i + vec2(1, 1), s);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p, float s, int oct) {
  float sum = 0.0, a = 0.5, f = 1.0;
  for (int i = 0; i < 4; i++) {
    if (i >= oct) break;
    sum += a * vnoise(p * f, s + float(i) * 13.0);
    a *= 0.5; f *= 2.0;
  }
  return sum / (1.0 - pow(0.5, float(oct)));
}
vec3 cells(vec2 p, float s, float j) {
  vec2 i = floor(p);
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int oy = -1; oy <= 1; oy++) for (int ox = -1; ox <= 1; ox++) {
    vec2 c = i + vec2(ox, oy);
    vec2 q = c + 0.5 + (vec2(h2(c, s), h2(c, s + 7.0)) - 0.5) * j;
    float d = length(p - q);
    if (d < d1) { d2 = d1; d1 = d; id = h2(c, s + 3.0); } else d2 = min(d2, d);
  }
  return vec3(d1, d2, id);
}
float ss(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
const float TAU = 6.2831853;
float manchas(vec2 p, float s, float k, float th) { return ss(th, th + 0.06, fbm(p * k, s, 3)); }
float kohaku(vec2 p, float v, float d, float s) { return manchas(p, s, 1.2 + d, 0.47) * ss(0.25, 0.50, v); }

// coordenada a lo largo del cuerpo girada (gen 104): isolíneas a «ang» grados de la horizontal
float urot(float u, float v, float ang) { float a = radians(ang); return 0.5 + (u - 0.5) * sin(a) - (v - 0.5) * ASP * cos(a); }
float ocelo(float dd, float r) { return clamp(ss(r, r * 0.8, dd) - 0.75 * ss(r * 0.62, r * 0.5, dd) * (1.0 - ss(r * 0.3, r * 0.2, dd)), 0.0, 1.0); }

// ang < 0: orientación propia del alelo; eu: u del ojo; alt: altura de la cubierta (< 0 si no hay);
// zl: altura sobre el centro del ojo en largos de cuerpo (banda ocular, zona destacada)
float patron(int id, float u, float v, float z, float d, float s, float ang, float eu, float alt, float zl) {
  vec2 p = vec2(u / ASP, v);
  float x = p.x, y = p.y;
  switch (id) {
    case 0: return 0.0;
    case 1: return ss(0.90 - 0.05 * d, 0.97, v) + ss(0.10 + 0.05 * d, 0.03, v);
    case 2: return ss(0.42 + 0.2 * d, 0.50 + 0.2 * d, u + 0.03 * sin(v * 9.0 + s));
    case 3: return ss(0.52 - 0.15 * d, 0.60 - 0.15 * d, u + 0.05 * (v - 0.5));
    case 4: {
      float eye = ss(0.55, 0.25, length(vec2((u - 0.10) / 0.09, (v - 0.62) / 0.30)));
      float band = ss(0.10, 0.04, abs(u - 0.45)) + ss(0.10, 0.04, abs(u - 0.90));
      return clamp(eye + band * (0.6 + 0.4 * d), 0.0, 1.0);
    }
    case 5: return clamp(z * ss(0.25 - 0.2 * d, 0.45, v) + ss(0.05 + 0.03 * d, 0.02, abs(u - 0.10 - 0.25 * (v - 0.6))), 0.0, 1.0);
    case 6: {
      float n = 3.0 + floor(d * 4.0 + 0.5);
      float bar = ss(0.55, 0.85, 0.5 + 0.5 * cos(TAU * (u * n + 0.15)));
      return bar * ss(0.45, 0.70, v + 0.08 * cos(TAU * u * n));
    }
    case 7: {
      float n = 2.0 + floor(d * 6.0 + 0.5);
      return ss(0.50, 0.80, 0.5 + 0.5 * cos(TAU * (v * n + 0.02 * sin(u * 20.0 + s)))) * ss(0.02, 0.10, u);
    }
    case 8: {
      float n = 3.0 + floor(d * 9.0 + 0.5);
      return ss(0.45, 0.75, 0.5 + 0.5 * cos(TAU * (u * n + 0.03 * sin(v * 7.0 + s))));
    }
    case 9: {
      float n = 4.0 + floor(d * 8.0 + 0.5);
      float w = 0.10 * (fbm(vec2(x * 2.0, y * 3.0), s, 4) - 0.5) * 2.0 + 0.06 * (v - 0.5);
      float bar = 0.5 + 0.5 * cos(TAU * (((ang >= 0.0 ? urot(u, v, ang) : u) + w) * n));
      return ss(0.55, 0.80, bar) * ss(0.15, 0.45, v + 0.3 * fbm(vec2(x * 3.0, y * 2.0), s + 5.0, 4));
    }
    case 10: {
      float n = 2.0 + floor(d * 4.0 + 0.5);
      return ss(0.47, 0.53, 0.5 + 0.5 * sin(TAU * (ang >= 0.0 ? urot(u, v, ang) : u) * n));
    }
    case 11: { float k = 3.0 + d * 9.0; vec3 c = cells(p * k, s, 0.35); return ss(0.30, 0.22, c.x); }
    case 12: {
      float k = 22.0 + d * 30.0; vec3 c = cells(p * k, s, 1.0);
      return ss(0.38, 0.22, c.x) * (c.z < 0.25 + 0.5 * d ? 1.0 : 0.0);
    }
    case 13: {
      float k = 3.5 + d * 5.0; vec3 c = cells(p * k, s, 1.0);
      float r = 0.16 + 0.22 * c.z;
      return ss(r, r - 0.05, c.x + 0.05 * (fbm(p * 9.0, s, 4) - 0.5)) * (c.z > 0.3 - 0.25 * d ? 1.0 : 0.0);
    }
    case 14: {
      float k = 3.0 + d * 5.0; vec3 c = cells(p * k, s, 0.8);
      float dd = c.x + 0.06 * (fbm(p * 12.0, s, 4) - 0.5);
      float ring = ss(0.34, 0.28, dd) * ss(0.12, 0.20, dd);
      return clamp(ring + 0.35 * ss(0.14, 0.08, dd), 0.0, 1.0);
    }
    case 15: { float k = 2.5 + d * 4.0; vec3 c = cells(p * k, s, 0.9); return ss(0.06, 0.14, c.y - c.x); }
    case 16: { float k = 4.0 + d * 8.0; vec3 c = cells(p * k, s, 0.7); return ss(0.10, 0.03, c.y - c.x); }
    case 17: {
      float k = 5.0 + d * 9.0;
      float n = fbm(p * k, s, 2) - fbm(p * k + vec2(37.2, -11.3), s + 9.0, 2);
      return ss(0.035, 0.0, abs(n) - 0.035);
    }
    case 18: {
      float k = 1.5 + d * 3.0;
      float w = fbm(p * k * 2.0, s + 3.0, 4) * 1.6;
      return ss(0.42, 0.62, 0.5 + 0.5 * sin((x * k + w) * 6.0 + y * 3.0));
    }
    case 19: {
      float k = 5.0 + d * 8.0;
      vec2 q = vec2(x * k, y * k * 0.8);
      return (h2(floor(q), s) > 0.5 ? 1.0 : 0.0) * ss(0.48, 0.42, max(abs(fract(q.x) - 0.5), abs(fract(q.y) - 0.5)));
    }
    case 20: {
      float k = 9.0 + d * 12.0;
      float row = floor(y * k);
      float fx = mod(x * k + 0.5 * mod(row, 2.0), 1.0) - 0.5;
      float fy = fract(y * k) - 0.5;
      return ss(0.26, 0.16, length(vec2(fx, fy)));
    }
    case 21: return clamp(manchas(p, s, 1.6 + d, 0.50) * 0.75 + manchas(p, s + 21.0, 3.0 + 2.0 * d, 0.58), 0.0, 1.0);
    case 22: return kohaku(p, v, d, s);
    case 23: return clamp(kohaku(p, v, d, s) * 0.7 + manchas(p, s + 40.0, 3.5, 0.62) * ss(0.45, 0.65, v), 0.0, 1.0);
    case 24: return ss(0.45, 0.55, fbm(vec2(x * 1.4 + y * 0.6, y * 1.2), s + 60.0, 3) + 0.15 * sin(u * 14.0));
    case 25: { float r = 0.045 + 0.03 * d; return ss(r, r * 0.75, length(vec2(u - 0.13, (v - 0.86) * ASP * 1.2))); }
    case 26: {
      float dd = length(vec2((u - 0.86) / ASP, v - 0.62));
      float r = 0.16 + 0.08 * d;
      return clamp(ss(r, r * 0.8, dd) - 0.75 * ss(r * 0.62, r * 0.5, dd) * (1.0 - ss(r * 0.3, r * 0.2, dd)), 0.0, 1.0);
    }
    case 27: {
      float n = 1.5 + d * 2.5;
      return ss(0.46, 0.54, 0.5 + 0.5 * sin(TAU * (u * n + 0.55 * (v - 0.5)) + 3.0 * (fbm(p * 1.5, s, 4) - 0.5)));
    }
    case 28: return ss(0.15, 0.95 - 0.3 * d, u);
    case 29: return ss(0.38 - 0.15 * d, 0.72, v);
    case 30: {  // franja lateral
      float hw = 0.035 + 0.11 * d;
      float c = 0.55 + 0.015 * sin(u * 7.0 + s);
      return ss(hw + 0.025, hw, abs(v - c)) * ss(0.03, 0.10, u) * ss(0.99, 0.92, u);
    }
    case 31: {  // banda única: su posición sale de la semilla
      float pos = 0.18 + 0.64 * fract(s * 0.618034);
      float wd = 0.035 + 0.09 * d;
      float xx = ang >= 0.0 ? urot(u, v, ang) : u;
      return ss(wd + 0.02, wd, abs(xx - pos + 0.012 * sin(v * 8.0 + s)));
    }
    case 32: { float wd = 0.025 + 0.04 * d; return ss(wd + 0.015, wd, abs(u - eu - 0.22 * zl)); }  // banda ocular: por el ojo
    case 33: {  // rayas diagonales
      float n = 3.0 + floor(d * 9.0 + 0.5);
      float xx = urot(u, v, ang >= 0.0 ? ang : 45.0);
      return ss(0.45, 0.75, 0.5 + 0.5 * cos(TAU * (xx * n + 0.03 * sin(v * 7.0 + s))));
    }
    case 34: {  // chevrones
      float n = 3.0 + floor(d * 7.0 + 0.5);
      float a = radians(clamp(ang >= 0.0 ? ang : 55.0, 10.0, 90.0));
      float c = u - abs(v - 0.5) * ASP * cos(a) / sin(a);
      return ss(0.50, 0.78, 0.5 + 0.5 * cos(TAU * c * n)) * ss(0.04, 0.12, u);
    }
    case 35: {  // manchas dorsales
      float k = 2.5 + d * 6.0; vec3 c = cells(p * k, s, 0.8);
      float r = 0.22 + 0.12 * c.z;
      return ss(r, r - 0.06, c.x + 0.05 * (fbm(p * 8.0, s, 4) - 0.5)) * ss(0.50, 0.64, v);
    }
    case 36: return ocelo(length(vec2((u - 0.92) / ASP, v - 0.52)), 0.15 + 0.10 * d);  // ocelo caudal
    case 37: {  // mancha humeral
      float hu = min(0.45, eu * 2.4 + 0.08); float r = 0.10 + 0.12 * d;
      return ss(r, r * 0.7, length(vec2((u - hu) / ASP, (v - 0.62) * 0.8)));
    }
    case 38: { float k = 3.0 + d * 6.0; vec3 c = cells(p * k, s + 17.0, 0.7); return ss(0.33, 0.27, c.x) * ss(0.15, 0.21, c.x); }  // anillos
    case 39: {  // vermiculado
      float f = 2.0 + 3.0 * d;
      float t = fbm(p * f, s + 31.0, 3) * (5.0 + 5.0 * d);
      return ss(0.28, 0.10, 1.0 - abs(fract(t) - 0.5) * 2.0);
    }
    case 40: {  // escamas ribeteadas: con cubierta, el borde de cada escama (relieve bajo)
      if (alt >= 0.0) return ss(0.30 + 0.08 * d, 0.13, alt);
      float k = 9.0 + d * 10.0;
      float row = floor(y * k);
      float fx = mod(x * k * 0.75 + 0.5 * mod(row, 2.0), 1.0) - 0.5;
      float fy = fract(y * k) - 0.5;
      return ss(0.38, 0.52, length(vec2(fx, fy)));
    }
    case 41: return ss(0.95 - 0.6 * d, 1.05 - 0.45 * d, u + 0.04 * (v - 0.5));  // degradado caudal
  }
  return 0.0;
}

// zona del patrón (genes 103 y 106) sobre un cuerpo
float zonaM(int i, float u, float v, float z, float eu) {
  if (i == 0) return 1.0;
  if (i == 1) return ss(0.52, 0.66, v);
  if (i == 2) return ss(0.16, 0.30, v) * ss(0.88, 0.74, v);
  if (i == 3) return ss(0.46, 0.32, v);
  if (i == 4) { float hu = eu * 2.4 + 0.04; return max(z, ss(hu + 0.03, hu - 0.03, u)); }
  if (i == 5) return ss(0.42, 0.58, u);
  if (i == 6) return ss(0.68, 0.80, u);
  return 0.0;
}

// zona destacada (gen 108): mancha limpia de borde suave; zl altura sobre el ojo, er radio del ojo (largos de cuerpo)
float zonaD(int i, float u, float v, float z, float eu, float zl, float er) {
  if (i <= 0) return 0.0;
  // + 16 (zona_cabeza «pieza»): la cabeza es solo lo que marca la pieza en k.B, sin el corte por u (cuerpos con cuello)
  bool marca = i >= 16;
  if (marca) i -= 16;
  float hu = eu * 2.4 + 0.04;
  float cab = marca ? z : max(z, ss(hu + 0.03, hu - 0.03, u));
  if (i == 1 && marca) return z * ss(-er * 0.9, -er * 2.0, zl);
  if (i == 1) return max(z, ss(hu + 0.07, hu + 0.01, u)) * ss(-er * 0.9, -er * 2.0, zl) * ss(0.46, 0.34, v);
  if (i == 2) return ss(eu - er * 0.6, eu - er * 1.8, u);
  if (i == 3) return cab * ss(er * 0.9, er * 2.0, zl);
  if (i == 4) return cab;
  if (i == 5) return ss(0.56, 0.70, v) * ss(eu + er, eu + er + 0.06, u);
  if (i == 6) return ss(0.74, 0.82, u);
  if (i == 7) return ss(0.42, 0.58, u);
  float cu = eu + (hu - eu) * 0.62, ru = max((hu - eu) * 0.42, er * 1.2), rz = er * 2.8;
  return ss(1.0, 0.8, length(vec2((u - cu) / ru, (zl + er * 0.7) / rz)));
}
// ruido celular con el centro del punto más cercano: (d1, centro)
vec3 cellsC(vec2 p, float s, float j) {
  vec2 i = floor(p);
  float d1 = 9.0; vec2 cc = vec2(0.0);
  for (int oy = -1; oy <= 1; oy++) for (int ox = -1; ox <= 1; ox++) {
    vec2 c = i + vec2(ox, oy);
    vec2 q = c + 0.5 + (vec2(h2(c, s), h2(c, s + 7.0)) - 0.5) * j;
    float d = length(p - q);
    if (d < d1) { d1 = d; cc = q; }
  }
  return vec3(d1, cc);
}
// ¿cabe el círculo (centro cw, radio r, mundo) en la membrana de la aleta? gJ lleva del mundo a la textura
mat2 gJ;
float dentroM(vec2 cw, float r) {
  float ok = 1.0;
  vec2 dd[5] = vec2[5](vec2(0.0), vec2(r, 0.0), vec2(-r, 0.0), vec2(0.0, r), vec2(0.0, -r));
  for (int k = 0; k < 5; k++) ok *= textureLod(uTexN, vUV + gJ * (cw + dd[k] - vWorld), 0.0).a > 0.5 ? 1.0 : 0.0;
  return ok;
}
// patrón de aletas (gen 107): vw 0 base .. 1 punta, tr translucidez (menor en los radios), w posición, oc ocelo
float aletaP(int i, float vw, float tr, vec2 w, float d, float s, vec3 oc) {
  if (i == 2) { float env = 0.85 * ss(0.0, 0.32, vw); return ss(0.78, 0.52, tr / max(env, 0.08)) * ss(0.06, 0.22, vw); }
  if (i == 3) return ss(0.80 - 0.1 * d, 0.93, vw);
  if (i == 4) { float n = 2.0 + floor(d * 3.0 + 0.5); return ss(0.55, 0.80, 0.5 + 0.5 * cos(TAU * vw * n)) * ss(0.08, 0.20, vw); }
  if (i == 5) {  // puntos: solo los que caben enteros en la membrana
    float k = 4.0 + d * 9.0; vec3 c = cellsC(w / 0.28 * k, s + 5.0, 0.5);
    float m = ss(0.30, 0.22, c.x) * ss(0.08, 0.20, vw);
    if (m > 0.0) m *= dentroM(c.yz * 0.28 / k, 0.24 * 0.28 / k);
    return m;
  }
  if (i == 6) return ocelo(length(w - oc.xy) / max(oc.z, 1e-4), 1.0);
  if (i == 7) return ss(0.55, 0.85, vw);
  return 0.0;
}
`;

// ---------------------------------------------------------------------------------------------
// Efectos por gen (genes 50, 51, 52, 53 y 56): port de patterns.py (bio_cuerpo, bio_contorno, cambio_w, nubes_w,
// polar_w, galaxia). q = (mundo − centro del cuerpo) / largo del cuerpo; t en segundos.
const FX_GLSL = /* glsl */ `
vec3 arco(float h) { return 0.5 + 0.5 * cos(TAU * (h + vec3(0.0, 0.33, 0.67))); }
float bioFila(float u, float v, float v0, float N, float off, float ua, float ub) {
  float fx = (fract(u * N + off) - 0.5) / (N * ASP);
  float d = length(vec2(fx, v - v0));
  return (ss(0.030, 0.012, d) + 0.35 * ss(0.075, 0.0, d)) * ss(ua, ua + 0.06, u) * ss(ub, ub - 0.06, u);
}
// gen 51 sobre un cuerpo: 1 puntos (filas de fotóforos), 2 líneas laterales, 5 luz roja (mancha bajo el ojo)
float bioCuerpo(int i, float u, float v, float eu, float zl, float er) {
  if (i == 1) return max(max(bioFila(u, v, 0.13, 28.0, 0.0, 0.10, 0.95), bioFila(u, v, 0.25, 20.0, 0.5, 0.10, 0.95)),
                         bioFila(u, v, 0.40, 11.0, 0.25, 0.22, 0.86));
  if (i == 2) {
    float d1 = abs(v - 0.52), d2 = abs(v - 0.30);
    return max(ss(0.026, 0.008, d1) + 0.3 * ss(0.075, 0.0, d1), 0.7 * ss(0.020, 0.006, d2) + 0.2 * ss(0.06, 0.0, d2))
      * ss(0.05, 0.12, u) * ss(0.98, 0.92, u);
  }
  if (i == 5) {
    float d = length(vec2((u - eu) / (er * 1.3), (zl + er * 1.9) / (er * 0.8)));
    return ss(1.0, 0.6, d) + 0.3 * ss(2.2, 0.8, d);
  }
  return 0.0;
}
// gen 51 «contorno»: borde de la pieza (media de ocho muestras del alfa a distancia r del mundo)
float bioContorno(float r) {
  mat2 jw = mat2(dFdx(vWorld), dFdy(vWorld));
  if (abs(determinant(jw)) < 1e-14) return 0.0;
  mat2 J = mat2(dFdx(vUV), dFdy(vUV)) * inverse(jw);
  const float k = 0.70710678;
  vec2 dd[8] = vec2[8](vec2(1.0, 0.0), vec2(-1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, -1.0), vec2(k, k), vec2(-k, k), vec2(k, -k), vec2(-k, -k));
  float sum = 0.0;
  for (int i = 0; i < 8; i++) sum += textureLod(uTexN, vUV + J * (dd[i] * r), 0.0).a;
  return ss(0.06, 0.42, 1.0 - sum / 8.0);
}
float cambioW(vec2 q, float s, float t) {
  float n = fbm(vec2(q.x * 2.6 + t * 0.045, q.y * 2.6 - t * 0.02), s + 61.0, 3);
  return 0.65 * (0.5 - 0.5 * cos(t * 0.23)) * ss(0.30, 0.70, n);
}
float nubesW(vec2 q, float s, float t) {
  return 0.72 * ss(0.50, 0.68, fbm(vec2(q.x * 5.5 + t * 0.22, q.y * 3.0 - t * 0.05), s + 51.0, 3));
}
float polarW(vec2 q) { return ss(0.35, 0.65, 0.5 + 0.5 * cos(TAU * (q.x * 9.0 + q.y * 4.0))); }
// gen 56 «galaxia»: nebulosa, dos espirales que giran despacio y estrellas → (color reflejado, luz)
void galaxia(vec2 q, float sombra, float t, out vec3 gb, out vec3 gl) {
  vec2 g = vec2(q.x * 3.0 + t * 0.02, q.y * 3.0);
  float neb = fbm(g, 91.0, 4), neb2 = fbm(g * 2.3 + 5.0, 97.0, 3);
  vec3 base = mix(vec3(0.02, 0.02, 0.07), vec3(0.22, 0.08, 0.40), ss(0.35, 0.75, neb)) + vec3(0.10, 0.35, 0.70) * (0.8 * ss(0.55, 0.85, neb2));
  vec3 luz = vec3(0.0);
  const vec4 GA[2] = vec4[2](vec4(-0.12, 0.0, 0.17, 1.0), vec4(0.20, 0.02, 0.085, -1.0));
  for (int i = 0; i < 2; i++) {
    vec2 d = (q - GA[i].xy) / vec2(GA[i].z, GA[i].z * 0.62);
    float r = length(d), th = atan(d.y, d.x);
    float arm = 0.5 + 0.5 * cos(2.0 * th * GA[i].w - 7.0 * log(r + 0.08) + t * 0.12);
    float b = exp(-r * r * 1.5) * (0.12 + 0.88 * ss(0.30, 0.95, arm)) * ss(0.0, 0.25, r + 0.12);
    luz += b * vec3(0.50, 0.68, 1.0) * 0.85 + exp(-r * r * 38.0) * vec3(1.0, 0.93, 0.82);
  }
  vec3 c = cells(vec2(q.x * 46.0 + t * 0.03, q.y * 46.0), 93.0, 0.9);
  float star = ss(0.13, 0.0, c.x) * (c.z > 0.55 ? 1.0 : 0.0) * (0.6 + 0.4 * c.z) * (0.75 + 0.25 * sin(t * 2.0 + c.z * 40.0));
  luz += star * vec3(0.85, 0.92, 1.0);
  gb = base * sombra;
  gl = luz * (0.4 + 0.6 * sombra);
}
`;

// ---------------------------------------------------------------------------------------------
const FX_UNIFORMS = /* glsl */ `
// efectos por gen (genes 50, 51, 52, 53 y 56; kit/COLOR_GENOMA_3.md, fase 2). Con uFxOn = 0 no se ejecuta nada.
uniform int uFxOn;          // 0 nada; 1: la pieza lleva efectos; 2: solo la luz de la escena (actínica); 3: ambos
uniform float uT;           // segundos (lo animado: pulso, vaivén, deriva)
uniform vec4 uAmb;          // luz de la escena: (actínica 0..1, su tinte, lente polarizada, sin uso); la intensidad y la
                            // pérdida de color por canal van en uLuz3
uniform float uIri;         // gen 50: fuerza de la iridiscencia en esta pieza
uniform ivec2 uBio;         // gen 51: (alelo, parte de la pieza: 1 cuerpo, 2 señuelo, 3 punta de la dorsal, 4 pieza de luz, 5 cuerpo más alto que largo)
uniform vec3 uBioCol;       // su color (biolum_color)
uniform ivec3 uFx;          // (gen 53, gen 56, 1 = gen 52 fluorescente)
uniform vec4 uFxBox;        // (x, z) del centro del cuerpo, 1 / largo, semilla
uniform vec3 uFxCol;        // gen 53 «cambio de color»: hacia dónde vira
uniform vec3 uFluo;         // gen 52: color del patrón y las zonas acc
uniform vec4 uFluoB;        // gen 52: color del resto de la pieza y su peso (criaturas sin patrón)
uniform float uFxW;         // peso de la galaxia (gen 56) en esta pieza: cuerpo 1, aletas 0,5, las demás 0,35
`;

// Bloque de efectos de main(): va en el punto «FIN DE LA CADENA DE COLOR».
const FX_MAIN = /* glsl */ `// efecto especial (53) → iridiscencia (50) → luz actínica y fluorescencia (52) →
  // bioluminiscencia (51) → efecto ✦ (56). Mismo cálculo en kit/patterns.py (efectos). La emisión (emi) se suma al
  // final: no la apagan ni uDim, ni la intensidad de la luz, ni el agua.
  vec3 emi = vec3(0.0);
  vec3 flu = vec3(0.0);       // fluorescencia: se suma tras la luz de la escena (uLuz3), que no la apaga
  if (uFxOn != 0) {
    vec2 q = (vWorld - uFxBox.xy) * uFxBox.z;
    float f = 1.0 - clamp(n.z, 0.0, 1.0);
    int ef = uFx.x;
    // genes 53 (color) y 50: cambian el color sin iluminar; la diferencia se ilumina como él
    vec3 coln = col;
    if (ef == 1) coln = mix(coln, uFxCol, cambioW(q, uFxBox.w, uT) * opq);
    else if (ef == 2) coln *= 1.0 - 0.82 * nubesW(q, uFxBox.w, uT) * opq;
    vec3 sheen = vec3(0.0);
    if (uIri > 0.0) {  // película fina: el tono cambia con la normal y con un vaivén lento
      vec3 film = arco(f * 1.4 + n.x * 0.5 + n.y * 0.5 + vw * 0.45 + 0.30 + 0.12 * sin(uT * 0.5));
      float ko = uIri * max(opq, acc);  // también en las zonas de acento de lo translúcido (peines de los ctenóforos)
      coln = mix(coln, coln * (0.62 + 0.76 * film) + 0.06 * film, ko * (0.14 + 0.50 * f));
      sheen = film * (coln * 0.8 + 0.2) * (ko * 0.40 * pow(ndh, 4.0));
    }
    float lf = dif * (0.35 + 0.65 * ao) + tr * 0.22 * clamp(-ndl0 + 0.4, 0.0, 1.0) + uEmis * (0.6 + 0.4 * pw);
    rgb += (coln - col) * lf + sheen;
    if (ef == 3) {  // ultranegro: sin brillo ni borde claro; el tejido duro y las luces propias se quedan
      vec3 g0 = uGlow * acc;
      // con un mínimo de luz de contorno, para que el negro no pierda la silueta sobre un fondo oscuro
      vec3 un = vec3(0.010, 0.010, 0.013) * (0.55 + 0.45 * dif) + vec3(0.050, 0.060, 0.080) * (f * f * f);
      rgb = mix(un, rgb - g0, zone * uZoneCol.w) + g0;
    } else if (ef == 4 && uAmb.z > 0.0) {  // polarizado: solo se ve con la lente
      vec3 pc = mix(vec3(0.10, 0.85, 1.0), vec3(1.0, 0.25, 0.85), polarW(q));
      rgb = mix(rgb, pc * (0.35 + 0.65 * dif), (0.40 + 0.45 * acc) * opq * uAmb.z);
    }
    if (uAmb.x > 0.0) {  // luz actínica: tiñe lo reflejado; lo fluorescente (gen 52) brilla con su color
      rgb *= 1.0 + (vec3(0.22, 0.34, 1.0) - 1.0) * (uAmb.y * uAmb.x);
      if (uFx.z == 1) {
        float m = max(max(pw, fw), acc) * opq;
        float kf = uAmb.x * 0.95 * (0.5 + 0.5 * dif);
        flu = uFluo * (m * kf) + uFluoB.rgb * (uFluoB.w * (1.0 - m) * opq * kf);
      }
    }
    if (uBio.x > 0) {  // gen 51: el alelo dice dónde brilla; el color lo da uBioCol
      int b = uBio.x, parte = uBio.y;
      float bm = 0.0;
      if ((parte == 1 || parte == 5) && (b == 1 || b == 2 || b == 5)) {
        float u = clamp((uURange.x - vLocal.x) / (uURange.x - uURange.y), 0.0, 1.0);
        bm = bioCuerpo(b, u, vw, uPatX.y, zl, uEyeZ.y);
        if (b == 2) {
          if (parte == 5) {  // cuerpo más alto que largo (ctenóforos): las líneas corren a lo largo del eje mayor
            float e1 = abs(u - 0.36), e2 = abs(u - 0.64);
            bm = max(ss(0.040, 0.012, e1) + 0.3 * ss(0.11, 0.0, e1), ss(0.040, 0.012, e2) + 0.3 * ss(0.11, 0.0, e2)) * ss(0.10, 0.24, vw) * ss(0.97, 0.86, vw);
          }
          bm *= 1.0 - zone;  // y no cruzan la cabeza que marca la pieza (k.B)
        }
      } else if (b == 3) bm = bioContorno(0.014 / uFxBox.z);
      else if (b == 4 && parte == 2) bm = max(zone, ss(0.75, 0.95, acc));
      else if (b == 4 && parte == 3) bm = ss(0.80, 0.97, vw);
      if (parte == 4) bm = max(bm, acc);
      emi += (uBioCol * bm + 0.18 * bm * bm * bm) * (0.8 + 0.2 * cos(uT * 1.2));
    }
    int fs = uFx.y;
    if (fs == 1) {  // holográfico
      vec3 rb = arco(f * 2.2 + q.x * 3.0 + q.y * 2.0 + uT * 0.15);
      rgb = mix(rgb, rb * (0.55 + 0.45 * dif) + 0.25 * pow(ndh, 20.0), 0.55 * opq);
    } else if (fs == 2) {  // galaxia
      vec3 gb, gl;
      galaxia(q, (0.35 + 0.65 * dif) * (0.3 + 0.7 * ao), uT, gb, gl);
      float wg = uFxW * 0.88 * opq;
      rgb = mix(rgb, gb + 0.45 * gl, wg);
      // en la cabeza (k.B) las zonas de acento vuelven a pintarse encima (arcos branquiales, labios)
      rgb += uAccCol * (uRibete * acc * zone * 0.7 * uFxW * opq * lf);
      emi += gl * 0.6 * wg;
    } else if (fs == 3) {  // glitch: bloques con los canales cambiados y líneas invertidas (salta con el tiempo)
      float ts = floor(uT * 3.0);
      float hb = h2(vec2(floor(q.x * 14.0) + ts * 7.13, floor(q.y * 28.0)), 77.0);
      float lb = h2(vec2(floor(q.y * 40.0) + ts, 0.0), 79.0);
      vec3 o = hb > 0.80 ? rgb.gbr : rgb;
      if (lb > 0.90) o = 1.0 - o * 0.8;
      rgb = mix(rgb, o, opq);
    } else if (fs == 4) {  // tinta viva: manchas de tinta que fluyen, con el borde del color secundario
      float nn = fbm(vec2(q.x * 4.0 + uT * 0.04, q.y * 4.0 + 0.05 * sin(uT * 0.1)), 83.0, 4);
      rgb = mix(rgb, vec3(0.02, 0.02, 0.05), ss(0.47, 0.53, nn) * 0.85 * opq) + uSecond * (ss(0.04, 0.0, abs(nn - 0.5)) * 0.6 * opq);
    } else if (fs == 5) {  // arcoíris rotatorio alrededor del centro del cuerpo
      vec3 rb = arco(atan(q.y, q.x) / TAU + uT * 0.05);
      rgb = mix(rgb, rgb * 0.35 + rb * (0.45 + 0.4 * dif), 0.6 * opq);
    }
  }
`;

// Tres variantes del mismo sombreador: la base (0: ni una instrucción de más), la de luz de la escena (1: la base
// por uLuz3, para las criaturas sin efectos en un tanque que atenúa o tiñe la luz) y la de efectos por gen (2).
// gl.js compila las dos últimas la primera vez que hacen falta (drawScene).
const pieceFS = (FX) => /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
in vec2 vLocal;
in vec4 vNM;
in vec2 vWorld;
#ifdef LAT
in vec2 vYaw;               // batido lateral: (seno, coseno) del giro del tramo alrededor del eje vertical
#endif
uniform sampler2D uTexN, uTexA, uTexK, uDetail;
uniform int uRole;          // 0 cuerpo, 1 aleta, 2 ojo, 3 otro
uniform int uRaw;           // 0 iluminado, 1 n, 2 a, 3 k
uniform vec3 uBase, uSecond, uIris;
uniform float uBelly, uSpec, uGloss, uRim, uTrans, uRibete, uDim, uAmbient;
uniform vec3 uL;            // dirección de la luz (normalizada)
uniform ivec2 uPat;         // patrón(es); -1 = ninguno
uniform vec3 uPatP;         // (densidad, contraste, semilla)
uniform vec2 uURange;       // x local de u=0 (hocico) y de u=1 (cola)
uniform int uHasDetail;
uniform vec3 uDet;          // (nu, nv, fuerza)
uniform vec3 uSpecCol;      // color del brillo (acabados metálicos)
uniform float uEmis;        // emisión (neón, fluorescente)
uniform vec3 uGlow;         // bioluminiscencia: emisión donde k.R (adorno_luz)
uniform float uIrid;        // nacarado / iridiscencia
uniform float uAlphaMul;    // translúcido
uniform vec3 uBg;           // color medio del fondo (para la translucidez)
uniform vec4 uZoneCol;      // color fijo del tejido duro o de la zona (k.B); w = 0 si no se usa
uniform vec4 uFog;          // agua entre la criatura y el espectador: color, cantidad (0 = nada)
uniform float uTurnN;       // giro sobre el eje vertical al darse la vuelta: inclina las normales
// genoma de color ampliado (genes 96–107); con los valores por defecto todo sale como antes
uniform vec3 uBellyCol;     // gen 102: color hacia el que va el vientre
uniform int uBellyInv;      // contrasombreado invertido
uniform float uBellyK;      // pendiente del vientre: 2 la de siempre, 4 en los vientres de color
uniform vec3 uSecond2;      // color del segundo patrón (acento o secundario oscurecido)
uniform int uPatLegacy;     // 1: «a+b» de siempre (máximo de los dos, un solo color)
uniform ivec2 uZona;        // zonas de los patrones 1 y 2
uniform vec3 uPatX;         // (ángulo gen 104 o -1, u del ojo, 1 = escamas ribeteadas sobre la cubierta)
uniform vec3 uAccCol;       // color de las zonas de acento k.R
uniform ivec2 uFinSpill;    // aletas: el patrón 1 / 2 del cuerpo pasa a esta aleta
uniform vec4 uBodyUV;       // (x hocico, x cola, z centro, alto) del cuerpo, para el patrón en las aletas
uniform int uFinPat;        // gen 107
uniform int uFinDark;       // gen 100 «oscurecido hacia el borde»
uniform vec3 uAccent;       // tercer color
uniform float uTipW;        // gen 99 «puntas de aleta»
uniform vec3 uOcelo;        // ocelo de la aleta: (x, z, radio) en el mundo
uniform int uMaskLocal;     // adornos envolventes de cubierta propia: aLocal.y = opacidad extra (recorte, huecos)
// segunda ampliación (genes 108–115, kit/COLOR_GENOMA_2.md)
uniform int uZonaD;         // gen 108: zona destacada (0 = ninguna)
uniform vec3 uZonaCol;      // genes 109–110: su color
uniform vec2 uPat2P;        // genes 114–115: densidad y contraste del segundo patrón
uniform vec3 uEyeZ;         // ojo: z (local en el cuerpo, mundo en las aletas), radio en largos de cuerpo, 1/largo
${FX ? "uniform vec3 uLuz3;          // luz de la escena sobre lo reflejado: intensidad × pérdida de color por canal (fase 4)\n" : ""}${FX === 2 ? FX_UNIFORMS + PATTERN_GLSL + FX_GLSL : PATTERN_GLSL}
out vec4 outColor;

void main() {
  vec4 tn = texture(uTexN, vUV);
  float alpha = tn.a;
  if (uMaskLocal == 1) alpha *= clamp(vLocal.y, 0.0, 1.0);
  if (alpha < 0.004) discard;
  vec4 ta = texture(uTexA, vUV);
  vec4 tk = texture(uTexK, vUV);
  if (uRaw > 0) {
    vec3 c = uRaw == 1 ? tn.rgb : (uRaw == 2 ? ta.rgb : tk.rgb);
    outColor = vec4(c * alpha * uDim, alpha);
    return;
  }
  float ao = ta.r, vw = ta.g;
  float acc = tk.r, tr = tk.g, zone = tk.b;
  vec3 n = tn.rgb * 2.0 - 1.0;
  n /= max(length(n), 1e-5);
  // textura de cubierta (tile_fn): perturbación en espacio de la pieza, solo cuerpo
  if (uHasDetail == 1) {
    vec2 dc = vec2(vLocal.x * uDet.x, 1.0 - vw * uDet.y);
    vec2 d = texture(uDetail, dc).rg * 2.0 - 1.0;
    n.x += d.x * uDet.z * (1.0 - tr);
    n.y += d.y * uDet.z * (1.0 - tr);
    n /= max(length(n), 1e-5);
  }
  // giro / volteo / escala no uniforme de la pieza (inversa traspuesta normalizada)
  n.xy = mat2(vNM.xy, vNM.zw) * n.xy;
#ifdef LAT
  n.xz = vec2(n.x * vYaw.y - n.z * vYaw.x, n.x * vYaw.x + n.z * vYaw.y);  // el flanco gira con su tramo: la luz lo barre
#endif
  n.x += uTurnN * n.z;
  n /= max(length(n), 1e-5);

  vec3 L = uL;
  float ndl0 = dot(n, L);
  float ndl = clamp(ndl0, 0.0, 1.0);
  float wrap = clamp((ndl0 + 0.35) / 1.35, 0.0, 1.0);
  float dif = uAmbient + (1.0 - uAmbient) * (0.6 * ndl + 0.4 * wrap);
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float ndh = clamp(dot(n, H), 0.0, 1.0);

  if (uRole == 2) {
    // ojo: esclerótica del color base, iris (k.R), pupila (k.B), brillo de córnea
    vec3 col = mix(uBase, uIris, acc);
    col = mix(col, vec3(0.02, 0.02, 0.03), zone);
    float sp = pow(ndh, 60.0) * 0.9;
    float rm = pow(1.0 - clamp(n.z, 0.0, 1.0), 3.0) * 0.05;
    float wcol = 1.0 - 0.18 * clamp((vw - 0.6) * 2.5, 0.0, 1.0);
    vec3 c = clamp(vec3(wcol * dif * (0.35 + 0.65 * ao) + sp + rm * 0.6), 0.0, 1.0);
    vec3 rgb = c * col;
    vec3 Lh = normalize(L + vec3(0.0, -0.05, 0.03));
    float cor = pow(clamp(dot(n, Lh), 0.0, 1.0), 90.0) * ((acc + zone) > 0.3 ? 1.0 : 0.0);
    rgb = clamp(rgb + cor * 0.9, 0.0, 1.0) * uDim;
    ${FX === 2 ? "rgb *= (1.0 + (vec3(0.22, 0.34, 1.0) - 1.0) * (uAmb.y * uAmb.x)) * uLuz3;  // luz de la escena" : FX === 1 ? "rgb *= uLuz3;  // luz de la escena" : ""}
    rgb = mix(rgb, uFog.rgb, uFog.w);
    outColor = vec4(rgb * alpha, alpha);
    return;
  }

  vec3 col = uBase;
  float opq = 1.0 - tr;
  // contrasombreado: vientre claro, dorso algo más oscuro
  float cs = clamp((0.5 - vw) * uBellyK, 0.0, 1.0) * opq;
  col = col * (1.0 - uBelly * cs) + uBelly * cs * uBellyCol;
  if (uBellyInv == 1) {
    float dm = 0.22 * clamp((vw - 0.6) * 2.5, 0.0, 1.0) * opq;
    col = col * (1.0 - dm) + dm * vec3(0.92, 0.90, 0.84);
  } else col *= 1.0 - 0.18 * clamp((vw - 0.6) * 2.5, 0.0, 1.0) * opq;
  float pw = 0.0;
  float fw = 0.0;  // marcas de las aletas con el secundario o el acento (gen 52: lo que fluoresce)
  float ang = uPatX.x, eu = uPatX.y;
  float zl = ((uRole == 1 ? vWorld.y : vLocal.y) - uEyeZ.x) * uEyeZ.z;  // altura sobre el ojo
  if (uRole == 0 && (uPat.x >= 0 || uPat.y >= 0)) {
    float u = clamp((uURange.x - vLocal.x) / (uURange.x - uURange.y), 0.0, 1.0);
    float alt = -1.0;
    if (uPatX.z > 0.5 && uHasDetail == 1) alt = texture(uDetail, vec2(vLocal.x * uDet.x, 1.0 - vw * uDet.y)).a;
    float w = uPat.x >= 0 ? clamp(patron(uPat.x, u, vw, zone, uPatP.x, uPatP.z, ang, eu, alt, zl), 0.0, 1.0) * uPatP.y : 0.0;
    if (uPatLegacy == 1 && uPat.y >= 0) w = max(w, clamp(patron(uPat.y, u, vw, zone, uPat2P.x, uPatP.z, ang, eu, alt, zl), 0.0, 1.0) * uPat2P.y);
    pw = w * zonaM(uZona.x, u, vw, zone, eu) * opq;
    col = mix(col, uSecond, pw);
    if (uPatLegacy == 0 && uPat.y >= 0) {
      float w2 = clamp(patron(uPat.y, u, vw, zone, uPat2P.x, uPatP.z, ang, eu, alt, zl), 0.0, 1.0) * uPat2P.y * zonaM(uZona.y, u, vw, zone, eu) * opq;
      col = mix(col, uSecond2, w2);
      pw = max(pw, w2);
    }
  }
  // gen 108: zona destacada, encima de los patrones y antes de las zonas de acento
  if (uRole == 0 && uZonaD > 0) {
    float u = clamp((uURange.x - vLocal.x) / (uURange.x - uURange.y), 0.0, 1.0);
    col = mix(col, uZonaCol, zonaD(uZonaD, u, vw, zone, uPatX.y, zl, uEyeZ.y) * opq);
  }
  if (uRole == 1 && (uFinSpill.x + uFinSpill.y) > 0) {
    // el patrón del cuerpo sobre la aleta (zona «solo aletas», «pedúnculo y cola» o gen 107 «igual que el cuerpo»)
    float bu = (uBodyUV.x - vWorld.x) / (uBodyUV.x - uBodyUV.y);
    // 2 = pieza «otro» de un montaje que lleva el patrón (patron_en, extremidades): puede sobresalir del cuerpo, sin recortar
    if (uFinSpill.x < 2 && uFinSpill.y < 2) bu = clamp(bu, 0.0, 1.0);
    float bv = 0.5 + (vWorld.y - uBodyUV.z) / max(uBodyUV.w, 1e-3);
    if (uFinSpill.x > 0 && uPat.x >= 0) {
      float w = clamp(patron(uPat.x, bu, bv, 0.0, uPatP.x, uPatP.z, ang, eu, -1.0, zl), 0.0, 1.0) * uPatP.y;
      if (uPatLegacy == 1 && uPat.y >= 0) w = max(w, clamp(patron(uPat.y, bu, bv, 0.0, uPat2P.x, uPatP.z, ang, eu, -1.0, zl), 0.0, 1.0) * uPat2P.y);
      col = mix(col, uSecond, w);
      fw = w;
    }
    if (uFinSpill.y > 0 && uPat.y >= 0) {
      float w2 = clamp(patron(uPat.y, bu, bv, 0.0, uPat2P.x, uPatP.z, ang, eu, -1.0, zl), 0.0, 1.0) * uPat2P.y;
      col = mix(col, uSecond2, w2);
      fw = max(fw, w2);
    }
  }
  col = mix(col, uAccCol, uRibete * acc);
  // color fijo de zona: tejido duro en bocas, dientes y hocicos; tercer color en piezas de montaje
  if (uZoneCol.w > 0.0) col = mix(col, uZoneCol.rgb, zone * uZoneCol.w);
  if (uRole == 1) {
    // del mundo a la textura (puntos del gen 107 dentro de la membrana): derivadas en pantalla
    mat2 jw = mat2(dFdx(vWorld), dFdy(vWorld));
    gJ = abs(determinant(jw)) > 1e-14 ? mat2(dFdx(vUV), dFdy(vUV)) * inverse(jw) : mat2(0.0);
    if (uFinDark == 1) { float p = ss(0.35, 1.0, vw) * 0.85; col *= 1.0 - p + p * 0.15; }
    if (uFinPat >= 2) { float ap = aletaP(uFinPat, vw, tr, vWorld, uPatP.x, uPatP.z, uOcelo) * uPatP.y; col = mix(col, uSecond, ap); fw = max(fw, ap); }
    if (uTipW > 0.0) { float tp = ss(0.62, 0.90, vw) * 0.9; col = mix(col, uAccent, tp); fw = max(fw, tp); }
  }
  // nacarado: el tono se desplaza con el ángulo de visión (n.z)
  if (uIrid > 0.0) {
    float f = 1.0 - clamp(n.z, 0.0, 1.0);
    vec3 rb = 0.55 + 0.45 * cos(6.2831853 * (f * 1.3 + vw * 0.4 + vec3(0.0, 0.33, 0.67)));
    col = mix(col, col * rb * 1.35 + 0.08, uIrid * (0.25 + 0.75 * f) * opq);
  }
  float sp = pow(ndh, uGloss) * uSpec * (1.0 - 0.7 * tr);
  float rm = pow(1.0 - clamp(n.z, 0.0, 1.0), 3.0) * uRim;
  vec3 rgb = col * dif * (0.35 + 0.65 * ao) + sp * uSpecCol + rm * 0.6;
  // luz que atraviesa las membranas (contraluz)
  rgb += col * tr * 0.22 * clamp(-ndl0 + 0.4, 0.0, 1.0);
  rgb += col * uEmis * (0.6 + 0.4 * pw);
  rgb += uGlow * acc;
  // ---- FIN DE LA CADENA DE COLOR (kit/COLOR_GENOMA_2.md): base → vientre → patrones → zona destacada → acento →
  // aletas → acabado (gen 45: brillo de color, emisión, nacarado; translúcido en el alfa de abajo) → pigmentación
  // (gen 46, ya aplicada a los colores en genes.js/montaje.js). Aquí, sobre rgb ya iluminado y antes de recortar,
  // atenuar y añadir el agua, es donde van las capas de efecto (COLOR_GENOMA_3: efectos por gen, libreas, luz).
  // ---- EFECTOS POR GEN (fase 2): solo en la variante de efectos (FX_MAIN): modifica rgb y deja en emi
  // lo que emite luz, que se suma al final (no lo apagan ni uDim, ni la intensidad de la luz, ni el agua).
  ${FX === 2 ? FX_MAIN : ""}
#ifdef BORDE
  // acabado translúcido (uAlphaMul < 1): canto claro (fresnel) para que lo transparente se lea como cristal
  float fb = pow(1.0 - clamp(n.z, 0.0, 1.0), 1.2);
  if (uAlphaMul < 1.0) rgb += 0.8 * fb * vec3(0.82, 0.93, 1.0);
#endif
  rgb = ${FX === 2 ? "clamp(clamp(rgb, 0.0, 1.0) * uLuz3 + flu, 0.0, 1.0) * uDim" : FX === 1 ? "clamp(rgb, 0.0, 1.0) * uDim * uLuz3" : "clamp(rgb, 0.0, 1.0) * uDim"};
  rgb = mix(rgb, uFog.rgb, uFog.w);
  float a = alpha * (1.0 - uTrans * tr) * uAlphaMul;
#ifdef BORDE
  // … y un suelo de opacidad, mayor en el canto: no desaparece sobre un fondo oscuro
  if (uAlphaMul < 1.0) a = alpha * max((1.0 - uTrans * tr) * uAlphaMul, min(1.0, 0.35 + 0.9 * fb));
#endif
  outColor = vec4(rgb * a${FX === 2 ? " + emi * alpha" : ""}, a);
}`;
// Variante LAT (batido lateral visto de perfil, kit/NADO.md) de cualquier sombreador de piezas: el mismo código con
// los bloques #ifdef LAT. gl.js la compila la primera vez que una escena bate de lado a lado; las demás siguen con
// los programas de siempre, sin una instrucción de más.
export const conLat = (src) => src.replace("#version 300 es", "#version 300 es\n#define LAT 1");
// modos de nado con movimiento propio (aleteo, remo, caminar, sésil, chorro…): variante MOV del sombreador de vértices
// acabado translúcido (canto claro y suelo de opacidad): variante BORDE del sombreador de fragmentos; solo la usan las
// escenas con alguna pieza translúcida (Scene.borde), las demás no ejecutan ni una instrucción de más
export const conBorde = (src) => src.replace("#version 300 es", "#version 300 es\n#define BORDE 1");
export const conMov = (src) => src.replace("#version 300 es", "#version 300 es\n#define MOV 1");
export const PIECE_FS = pieceFS(0);
export const PIECE_FS_LUZ = pieceFS(1);   // la base más la luz de la escena (uLuz3): criaturas sin efectos en un tanque con pérdida de color
export const PIECE_FS_FX = pieceFS(2);

// ---------------------------------------------------------------------------------------------
// Fondo: degradado de agua profunda, rayos suaves, viñeteado y motas en suspensión.
export const BG_VS = /* glsl */ `#version 300 es
precision highp float;
const vec2 P[3] = vec2[3](vec2(-1, -1), vec2(3, -1), vec2(-1, 3));
out vec2 vP;
void main() { vP = P[gl_VertexID]; gl_Position = vec4(P[gl_VertexID], 0, 1); }`;

export const BG_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
uniform vec2 uRes;      // tamaño en píxeles del rectángulo
uniform float uT;       // segundos
uniform float uMotes;
uniform vec2 uLxy;      // luz (x, y) para orientar los rayos
uniform vec2 uTank;     // vista Tanque: (borde trasero de la arena, línea de superficie) en fracción de alto; 0 = sin ellos
out vec4 outColor;
float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 uv = vP * 0.5 + 0.5;
  vec3 deep = vec3(0.012, 0.045, 0.075), mid = vec3(0.03, 0.12, 0.17), top = vec3(0.07, 0.22, 0.27);
  vec3 c = mix(deep, mid, smoothstep(0.0, 0.65, uv.y));
  c = mix(c, top, smoothstep(0.55, 1.15, uv.y));
  // rayos de luz desde arriba, inclinados según la luz
  float asp = uRes.x / max(uRes.y, 1.0);
  vec2 q = vec2((uv.x - 0.5) * asp, uv.y);
  float sl = clamp(uLxy.x, -0.8, 0.8) * 0.6;
  float r = q.x + (1.0 - q.y) * sl;
  float rays = 0.5 + 0.5 * sin(r * 9.0 + sin(r * 3.1 + uT * 0.21) * 1.7 + uT * 0.13);
  rays *= 0.5 + 0.5 * sin(r * 23.0 - uT * 0.17);
  c += vec3(0.05, 0.11, 0.12) * rays * smoothstep(0.2, 1.0, uv.y) * 0.55;
  if (uTank.x > 0.0) {
    // suelo de arena sugerido: banda inferior en falsa perspectiva (las filas se juntan hacia el fondo),
    // ondas de arena, grano y cáusticas que se mueven con los rayos
    float edge = uTank.x + 0.010 * sin(q.x * 4.3 + 1.3) + 0.006 * sin(q.x * 11.0 + 0.4);
    float m = smoothstep(edge + 0.012, edge - 0.018, uv.y);
    float dz = clamp(uv.y / max(edge, 0.01), 0.0, 1.0);              // 0 delante .. 1 al fondo
    vec2 sp = vec2(q.x * (1.0 + 2.2 * dz), 1.0 / (0.12 + dz));       // coordenadas del suelo
    float rip = 0.5 + 0.5 * sin(sp.y * 7.0 + sp.x * 1.3 + 2.0 * vn(sp * vec2(1.5, 0.7)));
    float grano = vn(gl_FragCoord.xy * 0.55) * 0.6 + vn(gl_FragCoord.xy * 0.13) * 0.4;
    float man = vn(sp * vec2(2.2, 0.9) + 7.0);
    vec3 arena = mix(vec3(0.36, 0.33, 0.25), vec3(0.47, 0.42, 0.32), man);
    arena *= 0.86 + 0.16 * rip + 0.10 * (grano - 0.5);
    float cau = vn(sp * vec2(3.0, 1.2) + vec2(uT * 0.25, uT * 0.1)) * vn(sp * vec2(2.3, 1.7) - vec2(uT * 0.18, 0.0));
    arena += vec3(0.10, 0.13, 0.11) * smoothstep(0.25, 0.6, cau) * (0.5 + 0.5 * rays);
    arena = mix(arena, c, 0.15 + 0.6 * dz * dz);                    // el agua se come el fondo lejano
    c = mix(c, arena, m);
    c *= 1.0 - 0.18 * smoothstep(0.06, 0.0, abs(uv.y - edge)) * (1.0 - m);  // sombra suave en el borde
  }
  if (uTank.y > 0.0) {
    // superficie vista desde dentro: una línea clara que ondula y algo de aire por encima
    float sl = uTank.y + 0.004 * sin(q.x * 9.0 + uT * 0.9) + 0.003 * sin(q.x * 23.0 - uT * 1.3);
    float air = smoothstep(sl - 0.002, sl + 0.004, uv.y);
    c = mix(c, vec3(0.09, 0.15, 0.17) + 0.04 * rays, air * 0.85);
    c += vec3(0.20, 0.30, 0.30) * smoothstep(0.006, 0.0, abs(uv.y - sl)) * 0.6;
  }
  // motas en suspensión (tres capas con paralaje)
  vec2 px = vec2(uv.x * asp, uv.y);
  float m = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float sc = 9.0 + fi * 7.0;
    vec2 p = px * sc + vec2(uT * 0.015 * (1.0 + fi), uT * 0.03 * (1.0 + fi * 0.6));
    vec2 cell = floor(p);
    vec2 f = fract(p) - 0.5;
    float h = hh(cell + fi * 17.3);
    vec2 o = (vec2(hh(cell + 3.1), hh(cell + 9.7)) - 0.5) * 0.7;
    o += 0.08 * vec2(sin(uT * 0.7 + h * 30.0), cos(uT * 0.5 + h * 20.0));
    float sz = 0.025 + 0.05 * hh(cell + 5.5);
    float d = length(f - o);
    m += smoothstep(sz, sz * 0.2, d) * step(0.72, h) * (0.35 + 0.35 * sin(uT * 0.8 + h * 40.0)) * (0.5 + fi * 0.25);
  }
  c += vec3(0.55, 0.75, 0.75) * m * 0.22 * uMotes;
  // viñeteado (más suave sobre la arena del tanque, que si no se pierde)
  vec2 vq = uv - 0.5;
  float vig = 0.75 * (uTank.x > 0.0 ? 1.0 - 0.45 * smoothstep(uTank.x + 0.02, 0.0, uv.y) : 1.0);
  c *= 1.0 - vig * smoothstep(0.25, 0.95, length(vq * vec2(1.0, 1.15)));
  outColor = vec4(c, 1.0);
}`;
