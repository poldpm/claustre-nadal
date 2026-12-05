// La llum del mòbil.
//
// Es calcula píxel a píxel a cada fotograma (WebGL), a la resolució real de la pantalla.
// No hi ha cap imatge que s'estiri ni cap degradat que es mogui: per això no es veuen
// vores, quadrats ni esglaons. Un gra finíssim, d'una sola unitat de color, trenca els
// esglaons que fan els vermells foscos a les pantalles dels mòbils.
//
//   creaLlum(contenidor) → { posa(estat, { durada }) }   estat: 'apagat' | 'encesa' | 'agafada' | 'final'
//
// Si el mòbil no té WebGL, torna null i el mòbil fa servir la llum CSS de recanvi.

const VERTEX = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 u_mida;     // mida en píxels
uniform float u_t;       // segons
uniform float u_llum;    // brillantor, de 0 a 1
uniform float u_obre;    // quant s'ha obert el halo, de 0 a 1
uniform float u_recull;  // la mestra se l'emporta: tot es concentra en un punt, de 0 a 1
uniform float u_viu;     // respiració i moviment (0 si el mòbil demana menys moviment)

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float soroll(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x),
             mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - .5 * u_mida) / min(u_mida.x, u_mida.y);
  float lliure = (1. - u_recull) * u_viu;

  // Deriva lenta, com una flama quieta.
  uv -= .025 * lliure * vec2(sin(u_t * .31), cos(u_t * .23));
  vec2 q = uv * vec2(1., .8);                 // una mica allargada, per omplir el mòbil
  float r = length(q);
  float ona = soroll(normalize(q + 1e-4) * 1.7 + u_t * .12) - .5;
  r *= 1. + .07 * ona * lliure;               // la vora no és un cercle perfecte

  float respira = (.5 + .5 * sin(u_t * 1.6535)) * u_viu;   // un cicle cada 3,8 s
  float R = mix(.56, .63, respira) * mix(.08, 1., u_obre) * mix(1., .018, u_recull);
  float halo = exp(-pow(r / R, 1.5) * 1.7);       // la claror que omple el mòbil
  float mig = exp(-pow(r / (R * .55), 2.));        // el vermell viu del voltant del cor
  float nucli = exp(-pow(r / (R * .2), 2.));       // el cor

  float puja = 1. + 7. * u_recull * u_recull; // en recollir-se, la llum es concentra i brilla més
  float eh = u_llum * (halo * mix(1.15, 1.4, respira) + mig * 1.3) * puja;
  float ec = u_llum * nucli * 1.25 * puja;
  vec3 h = 1. - exp(-eh * vec3(1., .06, .14));     // el vermell de l'escola
  vec3 c = vec3(1., .8, .62) * (1. - exp(-ec));    // el cor, càlid
  vec3 col = h + c * (1. - h);

  col += (hash(gl_FragCoord.xy + fract(u_t * 7.) * 61.) - .5) / 255.;
  gl_FragColor = vec4(col, 1.);
}`;

const corbes = {
  surt: (x) => 1 - (1 - x) ** 3,
  entra: (x) => x ** 2.6,
  suau: (x) => 0.5 - Math.cos(Math.PI * x) / 2,
};

export function creaLlum(contenidor) {
  const canvas = document.createElement('canvas');
  canvas.className = 'llum-gl';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  const opcions = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' };
  const gl = canvas.getContext('webgl', opcions) || canvas.getContext('experimental-webgl', opcions);
  if (!gl) return null;

  let u = null;
  let periode = 3800; // segons abans de tornar a zero (múltiple de 3,8 perquè la respiració no salti)

  function prepara() {
    const shader = (tipus, codi) => {
      const s = gl.createShader(tipus);
      gl.shaderSource(s, codi);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    u = Object.fromEntries(
      ['u_mida', 'u_t', 'u_llum', 'u_obre', 'u_recull', 'u_viu'].map((n) => [n, gl.getUniformLocation(prog, n)]),
    );
    // Els mòbils sense precisió alta perden finor amb números grans: el rellotge torna a zero abans.
    const alta = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    periode = alta && alta.precision > 0 ? 3800 : 190;
  }

  try {
    prepara();
  } catch (err) {
    console.warn('[llums] WebGL', err);
    return null;
  }
  contenidor.append(canvas);

  const menysMoviment = matchMedia('(prefers-reduced-motion: reduce)');
  const desfase = Math.random() * 3.8; // cada mòbil respira al seu ritme
  const v = { llum: 0, obre: 0, recull: 0 };
  let animacions = [];
  let estat = 'apagat';
  let raf = 0;
  let perdut = false;
  let darrer = 0;

  function mida() {
    const r = contenidor.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function dibuixa(ara) {
    if (perdut) return;
    mida();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.u_mida, canvas.width, canvas.height);
    gl.uniform1f(u.u_t, ((ara / 1000 + desfase) % periode));
    gl.uniform1f(u.u_llum, v.llum);
    gl.uniform1f(u.u_obre, v.obre);
    gl.uniform1f(u.u_recull, v.recull);
    gl.uniform1f(u.u_viu, menysMoviment.matches ? 0 : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function avança(ara) {
    animacions = animacions.filter((a) => {
      const x = Math.min(1, Math.max(0, (ara - a.inici) / a.durada));
      if (x > 0) v[a.prop] = a.de + (a.a - a.de) * a.corba(x);
      return x < 1;
    });
  }

  function bucle() {
    raf = 0;
    const ara = performance.now(); // el mateix rellotge amb què es programen les animacions
    // Prou amb 60 fotogrames per segon, encara que la pantalla en pugui fer 120.
    if (ara - darrer >= 14) {
      darrer = ara;
      avança(ara);
      dibuixa(ara);
    }
    if (estat === 'encesa' || animacions.length) raf = requestAnimationFrame(bucle);
  }

  const engega = () => {
    if (!raf && !perdut) raf = requestAnimationFrame(bucle);
  };

  function anima(prop, a, durada, corba, retard = 0) {
    animacions.push({ prop, de: v[prop], a, inici: performance.now() + retard, durada, corba });
  }

  // durada (opcional): quant ha de trigar a apagar-se al final, perquè tots els mòbils acabin alhora.
  function posa(nou, { durada = 1400 } = {}) {
    if (nou === estat) return;
    const abans = estat;
    estat = nou;
    // Una animació nova comença des d'on era la llum en aquell moment.
    animacions = [];
    if (nou === 'encesa') {
      if (abans === 'agafada' || v.recull > 0) {
        v.recull = 0;
        v.llum = 0;
        v.obre = 0;
      }
      anima('obre', 1, 2600, corbes.surt);
      anima('llum', 1, 1900, corbes.surt);
    } else if (nou === 'agafada') {
      // Com si el polze se l'endugués: la llum s'encongeix fins a un punt blanc i desapareix.
      anima('recull', 1, 950, corbes.entra);
      anima('llum', 0, 320, corbes.entra, 860);
    } else if (nou === 'final') {
      anima('llum', 0, durada, corbes.suau);
      anima('obre', 0.65, durada, corbes.suau);
    } else {
      anima('llum', 0, 600, corbes.suau);
    }
    engega();
  }

  new ResizeObserver(() => {
    if (!raf) dibuixa(performance.now());
  }).observe(contenidor);

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    perdut = true;
    cancelAnimationFrame(raf);
    raf = 0;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    try {
      prepara();
      perdut = false;
      dibuixa(performance.now());
      engega();
    } catch (err) {
      console.warn('[llums] WebGL', err);
    }
  });

  dibuixa(performance.now());
  return { posa };
}
