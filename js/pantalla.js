// La pantalla gran: fosca al principi, una llum per cada persona que la mestra
// porta fins aquí, i al final la paraula ESCORIAL feta amb els noms de tothom.
//
// Tot es dibuixa en un escenari fix de 1920×1080 que s'escala a la mida real,
// perquè quedi igual a qualsevol projector.

import { atzar, barreja, espera, pocMoviment } from './util.js';
import { APAGAT_FINAL } from './canal.js';

const W = 1920;
const H = 1080;
const PARAULA = 'ESCORIAL';
const FONT = "'Bricolage', system-ui, sans-serif";
const AMPLADA_PARAULA = 1760;
const MIDA_GRAN = 128; // mida del nom quan arriba al centre

export async function muntaPantalla(
  arrel,
  { canal, persones, llavor = 16, amplada = 'condensed', files = 22 },
) {
  arrel.classList.add('pantalla');
  arrel.innerHTML = `
    <div class="escenari" aria-hidden="true">
      <canvas class="lletres" width="${W}" height="${H}"></canvas>
      <canvas class="halo" width="${W}" height="${H}"></canvas>
      <div class="noms"></div>
      <div class="punts"></div>
      <div class="arribades"></div>
    </div>`;
  const escenari = arrel.querySelector('.escenari');
  const halo = arrel.querySelector('.halo');
  const lletres = arrel.querySelector('.lletres');
  const capaNoms = arrel.querySelector('.noms');
  const capaPunts = arrel.querySelector('.punts');
  const capaArribades = arrel.querySelector('.arribades');

  const ajusta = () => {
    const r = arrel.getBoundingClientRect();
    const s = Math.min(r.width / W, r.height / H) || 0;
    escenari.style.transform = `translate(${(r.width - W * s) / 2}px, ${(r.height - H * s) / 2}px) scale(${s})`;
  };
  new ResizeObserver(ajusta).observe(arrel);
  ajusta();

  await Promise.all([
    document.fonts.load(`${amplada} 700 200px ${FONT}`),
    document.fonts.load(`600 24px ${FONT}`),
  ]);

  const disseny = calculaDisseny(persones, { llavor, amplada, files });
  disseny.dibuixa(halo.getContext('2d'), '#e0003f');
  disseny.dibuixa(lletres.getContext('2d'), '#e0003f');

  const rnd = atzar(llavor + 1);
  for (const p of disseny.placats) {
    const s = document.createElement('span');
    s.className = 'nom';
    s.textContent = p.nom;
    s.style.left = `${p.x}px`;
    s.style.top = `${p.y}px`;
    s.style.fontSize = `${p.f}px`;
    s.style.lineHeight = `${p.alt}px`;
    s.style.setProperty('--d', `${(rnd() * -6).toFixed(2)}s`);
    capaNoms.append(s);
    p.el = s;
  }

  // ---- Estat de la pantalla ----
  const mostrades = new Map(); // clau de l'agafada → element encès
  let cua = [];
  let enCami = null; // la llum que ara mateix fa el viatge fins al seu lloc
  let treballant = false;
  let finalDemanat = false;
  let finalFet = false;
  let primeraVegada = true;
  let reinicis = 0;

  const placatDe = (id) => disseny.placats[disseny.cases.get(id)];
  let vives = new Set(); // les llums que, ara mateix, són a la pantalla segons el comandament
  const segueix = (a, torn) => torn === reinicis && !finalDemanat && vives.has(a.k);

  function encenDirecte(a) {
    if (a.id && disseny.cases.has(a.id)) {
      const p = placatDe(a.id);
      p.el.classList.add('encesa', 'propia');
      mostrades.set(a.k, p.el);
    } else {
      const punt = creaPunt(disseny.puntLliure(a.k));
      mostrades.set(a.k, punt);
    }
  }

  function creaPunt([x, y]) {
    const punt = document.createElement('i');
    punt.className = 'punt';
    punt.style.left = `${x}px`;
    punt.style.top = `${y}px`;
    capaPunts.append(punt);
    return punt;
  }

  function apaga(el) {
    if (el.classList.contains('punt')) el.remove();
    else el.classList.remove('encesa', 'propia', 'arriba');
  }

  function reiniciaTot() {
    reinicis++;
    cua = [];
    mostrades.forEach(apaga);
    mostrades.clear();
    capaArribades.replaceChildren();
    capaPunts.replaceChildren();
    for (const p of disseny.placats) p.el.classList.remove('encesa', 'propia', 'arriba');
    arrel.classList.remove('es-final', 'a-les-fosques');
    halo.classList.remove('visible');
    lletres.classList.remove('visible');
    finalDemanat = false;
    finalFet = false;
  }

  async function arriba(a) {
    const torn = reinicis;
    const rapid = cua.length > 0 || finalDemanat;
    const p = a.id && disseny.cases.has(a.id) ? placatDe(a.id) : null;
    const nom = p ? p.nom : '';
    const desti = p ? [p.x + p.w / 2, p.y + p.alt / 2] : disseny.puntLliure(a.k);
    const escala = p ? p.f / MIDA_GRAN : 0.12;

    const el = document.createElement('div');
    el.className = 'arribada';
    el.innerHTML = `<div class="orbe"></div><div class="nom-gran"></div>`;
    const gran = el.querySelector('.nom-gran');
    [...nom].forEach((c, i) => {
      const s = document.createElement('span');
      s.textContent = c;
      s.style.animationDelay = `${300 + i * 55}ms`;
      gran.append(s);
    });
    capaArribades.append(el);

    if (pocMoviment()) {
      await espera(rapid ? 300 : 1200);
    } else {
      el.querySelector('.orbe').animate(
        [
          { transform: 'scale(0)', opacity: 0 },
          { transform: 'scale(1.5)', opacity: 1, offset: 0.55 },
          { transform: 'scale(1)', opacity: 1 },
        ],
        { duration: 900, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' },
      );
      await espera(300 + nom.length * 55 + (rapid ? 500 : 1700));
    }
    // Si mentrestant s'ha desfet (torna a la mà), no arriba.
    if (!segueix(a, torn)) return el.remove();

    const dx = desti[0] - W / 2;
    const dy = desti[1] - H / 2;
    const viatge = el.animate(
      [
        { transform: 'translate(-50%, -50%) translate(0px, 0px) scale(1)' },
        { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(${escala})` },
      ],
      {
        duration: pocMoviment() ? 1 : rapid ? 700 : 1300,
        easing: 'cubic-bezier(.65,0,.25,1)',
        fill: 'forwards',
      },
    );
    el.querySelector('.orbe').animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: rapid ? 600 : 1100,
      easing: 'ease-in',
      fill: 'forwards',
    });
    await viatge.finished.catch(() => {});
    if (!segueix(a, torn)) return el.remove();

    if (p) {
      // El nom petit s'encén de cop, sense fosa, perquè el relleu sigui invisible.
      p.el.style.transition = 'none';
      p.el.classList.add('encesa', 'propia', 'arriba');
      void p.el.offsetWidth;
      p.el.style.transition = '';
      mostrades.set(a.k, p.el);
    } else {
      mostrades.set(a.k, creaPunt(desti));
    }
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' })
      .finished.then(() => el.remove());
  }

  // ---- El final: primer tota la sala a les fosques, després ESCORIAL ----
  // Tots els mòbils arriben al negre alhora, APAGAT_FINAL després de l'ordre (vegeu mobil.js).
  // Els darrers 200 ms de la fosa ja es veuen negres, i la paraula triga una mica a fer-se veure:
  // així, entre l'últim mòbil apagat i ESCORIAL hi ha menys de mig segon de foscor.
  const INICI_ESCORIAL = APAGAT_FINAL - 200;

  function comencaFinal() {
    const torn = reinicis;
    cua = [];
    arrel.classList.add('a-les-fosques');
    for (const p of disseny.placats) p.el.classList.remove('encesa', 'propia', 'arriba');
    setTimeout(() => {
      if (torn === reinicis) ferFinal(false);
    }, INICI_ESCORIAL);
  }

  function ferFinal(directe) {
    finalFet = true;
    capaPunts.replaceChildren();
    capaArribades.replaceChildren();
    mostrades.clear();
    arrel.classList.remove('a-les-fosques');
    arrel.classList.add('es-final');
    // Al final tothom brilla igual: és una cosa de tots.
    for (const p of disseny.placats) p.el.classList.remove('propia', 'arriba');
    const pendents = disseny.placats.filter((p) => !p.el.classList.contains('encesa'));
    if (directe || pocMoviment()) {
      pendents.forEach((p) => p.el.classList.add('encesa'));
      halo.classList.add('visible');
      lletres.classList.add('visible');
      return;
    }
    // Primer, la forma de la paraula, molt suau. Després, els noms, en una onada d'esquerra a dreta.
    halo.classList.add('visible');
    lletres.classList.add('visible');
    const r = atzar(llavor + 2);
    const torn = reinicis;
    for (const p of pendents) {
      const retard = 300 + (p.x / W) * 2800 + r() * 900;
      setTimeout(() => {
        if (torn === reinicis) p.el.classList.add('encesa');
      }, retard);
    }
  }

  async function processa() {
    if (treballant) return;
    treballant = true;
    while (cua.length) {
      const a = cua.shift();
      enCami = a.k;
      await arriba(a);
      enCami = null;
    }
    treballant = false;
  }

  canal.escolta((estat) => {
    if (estat.fase === 'espera' && (mostrades.size || cua.length || finalFet || finalDemanat)) {
      reiniciaTot();
    }
    // Les llums que encara són a la mà de la mestra no surten a la pantalla.
    const visibles = estat.agafades.filter((a) => a.en !== 'ma');
    const claus = new Set(visibles.map((a) => a.k));
    vives = claus;
    for (const [k, el] of mostrades) {
      if (!claus.has(k)) {
        apaga(el);
        mostrades.delete(k);
      }
    }
    cua = cua.filter((a) => claus.has(a.k));
    for (const a of visibles) {
      // Si ja hi és, si espera torn o si està fent el viatge, no es torna a posar a la cua.
      if (mostrades.has(a.k) || cua.some((c) => c.k === a.k) || enCami === a.k) continue;
      if (primeraVegada) encenDirecte(a);
      else if (estat.fase === 'llums') cua.push(a);
    }
    if (estat.fase === 'final' && !finalDemanat) {
      finalDemanat = true;
      // Si la pantalla s'obre quan ja és el final, ESCORIAL surt directament.
      if (primeraVegada) ferFinal(true);
      else comencaFinal();
    }
    primeraVegada = false;
    processa();
  });

  return { disseny };
}

// ---------------------------------------------------------------------------
// Repartiment dels noms dins de les lletres d'ESCORIAL

function calculaDisseny(persones, { llavor, amplada: estil, files }) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  // Mida de la paraula perquè ocupi AMPLADA_PARAULA
  const separacio = 0.035;
  const font = (m) => `${estil} 700 ${m}px ${FONT}`;
  const amplada = (m) => {
    ctx.font = font(m);
    let w = 0;
    for (const l of PARAULA) w += ctx.measureText(l).width;
    return w + m * separacio * (PARAULA.length - 1);
  };
  const mida = (400 * AMPLADA_PARAULA) / amplada(400);
  ctx.font = font(mida);
  const mesura = ctx.measureText(PARAULA);
  const ascens = mesura.actualBoundingBoxAscent;
  const descens = mesura.actualBoundingBoxDescent;
  const baseY = H / 2 + (ascens - descens) / 2;
  const lletres = [];
  let x = (W - amplada(mida)) / 2;
  ctx.font = font(mida);
  for (const l of PARAULA) {
    lletres.push({ l, x });
    x += ctx.measureText(l).width + mida * separacio;
  }
  const dibuixa = (g, color) => {
    g.clearRect(0, 0, W, H);
    g.font = font(mida);
    g.textBaseline = 'alphabetic';
    g.fillStyle = color;
    for (const { l, x: lx } of lletres) g.fillText(l, lx, baseY);
  };
  dibuixa(ctx, '#fff');
  const px = ctx.getImageData(0, 0, W, H).data;
  const dins = (xx, yy) => px[((yy | 0) * W + (xx | 0)) * 4 + 3] > 150;
  const dalt = Math.floor(baseY - ascens);
  const baix = Math.ceil(baseY + descens);
  const fInicial = Math.round((baix - dalt) / (files * 1.12));

  // Punts de l'interior de les lletres (per a les llums sense nom)
  const rp = atzar(llavor + 3);
  const punts = [];
  for (let i = 0; punts.length < 400 && i < 40000; i++) {
    const xx = 90 + rp() * (W - 180);
    const yy = dalt + rp() * (baix - dalt);
    if (dins(xx, yy) && dins(xx - 6, yy) && dins(xx + 6, yy) && dins(xx, yy - 6) && dins(xx, yy + 6)) {
      punts.push([Math.round(xx), Math.round(yy)]);
    }
  }

  const amplades = new Map();
  const ampladaNom = (nom, f) => {
    const k = `${f}|${nom}`;
    if (!amplades.has(k)) {
      ctx.font = `600 ${f}px ${FONT}`;
      amplades.set(k, ctx.measureText(nom).width);
    }
    return amplades.get(k);
  };

  function omple(f) {
    const alt = Math.round(f * 1.12);
    const marge = f * 0.08;
    const forat = f * 0.45;
    const segments = [];
    for (let y = dalt; y + alt <= baix + 2; y += alt) {
      const ys = [y + alt * 0.1, y + alt * 0.5, y + alt * 0.9];
      let inici = null;
      for (let xx = 0; xx <= W; xx += 2) {
        const ple = xx < W && ys.every((yy) => dins(xx, yy));
        if (ple && inici === null) inici = xx;
        if (!ple && inici !== null) {
          const a = inici + marge;
          const b = xx - marge;
          if (b - a > f * 1.2) segments.push({ a, b, y });
          inici = null;
        }
      }
    }
    const r = atzar(llavor);
    let cua = barreja(persones, r);
    const placats = [];
    for (const s of segments) {
      const fila = [];
      let ocupat = 0;
      const lloc = s.b - s.a;
      for (;;) {
        const extra = fila.length ? forat : 0;
        const i = cua.findIndex((p) => ampladaNom(p.nom, f) + extra <= lloc - ocupat);
        if (i < 0) break;
        const p = cua[i];
        cua = [...cua.slice(0, i), ...cua.slice(i + 1), p];
        const w = ampladaNom(p.nom, f);
        fila.push({ p, w });
        ocupat += w + extra;
      }
      let cx = s.a + (lloc - ocupat) / 2;
      for (const { p, w } of fila) {
        placats.push({ id: p.id, nom: p.nom, x: cx, y: s.y, w, f, alt });
        cx += w + forat;
      }
    }
    return placats;
  }

  // La mida de lletra més gran que fa que cada nom hi surti diverses vegades
  // i les lletres quedin plenes.
  let placats = [];
  for (let f = fInicial; f >= 10; f--) {
    placats = omple(f);
    if (persones.every((p) => placats.some((q) => q.id === p.id))) break;
  }

  // Cada persona té una «casa»: el lloc on arriba la seva llum.
  const rc = atzar(llavor + 4);
  const cases = new Map();
  for (const p of persones) {
    const seus = placats.map((q, i) => (q.id === p.id ? i : -1)).filter((i) => i >= 0);
    if (seus.length) cases.set(p.id, seus[Math.floor(rc() * seus.length)]);
  }

  let usats = 0;
  const puntsAssignats = new Map();
  const puntLliure = (k) => {
    if (!puntsAssignats.has(k)) {
      puntsAssignats.set(k, punts[usats % Math.max(punts.length, 1)] || [W / 2, H / 2]);
      usats += 7;
    }
    return puntsAssignats.get(k);
  };

  return { placats, cases, dibuixa, puntLliure, mida };
}
