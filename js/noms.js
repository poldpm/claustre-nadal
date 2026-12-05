// Noms i targetes: en Pol enganxa la llista del claustre, la desa al seu Firebase
// (només la pot llegir ell) i n'imprimeix les targetes amb el QR de cada mòbil.
//
// Cada persona té un identificador que no canvia mai, encara que la llista es torni a desar:
// és el que porta el QR de la seva targeta (mobil.html?p=<id>).

import qrcode from '../vendor/qrcode.mjs';
import { ordenaNoms } from './util.js';

const MAX_NOM = 60;
const MAX_CURT = 24;
const PARTICULES = new Set(['de', 'del', 'dels', 'la', 'les', 'i', 'el']);

const net = (t) => t.replace(/\s+/g, ' ').trim();
const clau = (nom) => net(nom).toLocaleLowerCase('ca');

// Una línia per nom. S'hi accepten llistes numerades o amb pics, i columnes d'un full de càlcul.
export function llegeixLlista(text) {
  const vistos = new Set();
  const noms = [];
  let repetits = 0;
  for (const linia of text.split(/\r?\n/)) {
    const nom = net(linia.replace(/\t+/g, ' ').replace(/^\s*(?:[-•*·–]|\d+[.)])\s+/, ''));
    if (!nom) continue;
    if (vistos.has(clau(nom))) {
      repetits++;
      continue;
    }
    vistos.add(clau(nom));
    noms.push(nom);
  }
  return { noms, repetits };
}

// «Maria del Mar Puig»  → { nom: 'Maria del Mar', cognoms: 'Puig' }
// «Joan de la Torre»    → { nom: 'Joan', cognoms: 'de la Torre' }
export function parts(complet) {
  const t = net(complet).split(' ');
  let n = 1;
  // Els noms compostos amb partícula gairebé sempre comencen per Maria.
  if (/^maria$/i.test(t[0]) && t.length > 2 && PARTICULES.has(t[1].toLowerCase())) {
    n = 2;
    while (n < t.length - 1 && PARTICULES.has(t[n].toLowerCase())) n++;
    n++;
  }
  return { nom: t.slice(0, n).join(' '), cognoms: t.slice(n).join(' ') };
}

// El nom que surt a la pantalla: el nom de pila. Si n'hi ha dos d'iguals,
// s'hi afegeix la inicial del cognom («Marta P.»), o el cognom sencer si també coincideix.
export function nomsCurts(complets) {
  const ps = complets.map(parts);
  const primerCognom = (p) => p.cognoms.split(' ').find((w) => !PARTICULES.has(w.toLowerCase())) || '';
  const inicial = (p) => primerCognom(p).charAt(0).toLocaleUpperCase('ca');
  const quants = (f) => (p) => ps.filter((q) => f(q) === f(p)).length;
  const perNom = quants((p) => p.nom.toLocaleLowerCase('ca'));
  const perInicial = quants((p) => `${p.nom.toLocaleLowerCase('ca')}|${inicial(p)}`);
  return ps.map((p) => {
    if (perNom(p) === 1 || !primerCognom(p)) return p.nom;
    if (perInicial(p) === 1) return `${p.nom} ${inicial(p)}.`;
    return `${p.nom} ${primerCognom(p)}`;
  });
}

const LLETRES = 'abcdefghjkmnpqrstuvwxyz23456789';
function nouId(usats) {
  for (;;) {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    const id = Array.from(bytes, (b) => LLETRES[b % LLETRES.length]).join('');
    if (!usats.has(id)) return id;
  }
}

// ---------------------------------------------------------------------------

// desa(persones) → Promise. persones: { [id]: { id, nom, curt, o } }
// enllacMobil(id) → adreça del mòbil d'aquella persona
export function muntaNoms(arrel, { desades, desa, enllacMobil }) {
  arrel.classList.add('noms');
  arrel.innerHTML = `
    <header class="cap">
      <h1 class="titol">Noms i targetes</h1>
      <p class="estat-general" aria-live="polite"></p>
    </header>

    <section class="pas" aria-labelledby="t-llista">
      <h2 class="pas-titol" id="t-llista"><span class="num" aria-hidden="true">1</span>La llista</h2>
      <p class="ajuda" id="ajuda-llista">Enganxa els noms del claustre, un per línia: nom i cognom.</p>
      <textarea id="llista" class="llista" rows="9" spellcheck="false" autocomplete="off" autocapitalize="words"
        aria-labelledby="t-llista" aria-describedby="ajuda-llista resum-llista"
        placeholder="Marta Puig&#10;Jordi Soler&#10;…"></textarea>
      <p class="resum" id="resum-llista" aria-live="polite"></p>
    </section>

    <section class="pas" aria-labelledby="t-pantalla">
      <h2 class="pas-titol" id="t-pantalla"><span class="num" aria-hidden="true">2</span>A la pantalla</h2>
      <p class="ajuda">Al comandament hi surt el nom sencer. A la pantalla, el nom curt. Si n’hi ha dos d’iguals, s’hi afegeix la inicial del cognom. Els pots canviar.</p>
      <ol class="taula"></ol>
      <p class="buit">Encara no hi ha cap nom.</p>
      <button type="button" class="boto principal" data-accio="desa">Desa els noms</button>
      <p class="desat" role="status"></p>
    </section>

    <section class="pas pas-targetes" aria-labelledby="t-targetes">
      <h2 class="pas-titol" id="t-targetes"><span class="num" aria-hidden="true">3</span>Targetes</h2>
      <p class="ajuda ajuda-targetes"></p>
      <button type="button" class="boto principal" data-accio="imprimeix">Imprimeix</button>
      <p class="avis-targetes"></p>
      <div class="previa"><div class="fulls" aria-label="Vista prèvia de les targetes"></div></div>
    </section>`;

  const $ = (s) => arrel.querySelector(s);
  const llista = $('.llista');
  const taula = $('.taula');
  const botoDesa = $('[data-accio="desa"]');
  const botoImprimeix = $('[data-accio="imprimeix"]');

  // Estat
  let desat = Object.values(desades || {})
    .filter((p) => p && typeof p.id === 'string' && typeof p.nom === 'string')
    .sort((a, b) => (a.o ?? 0) - (b.o ?? 0));
  const idPerNom = new Map(desat.map((p) => [clau(p.nom), p.id]));
  const editats = new Map(); // clau del nom complet → nom curt escrit a mà
  {
    const auto = nomsCurts(desat.map((p) => p.nom));
    desat.forEach((p, i) => {
      if (p.curt && p.curt !== auto[i]) editats.set(clau(p.nom), p.curt);
    });
  }
  let esborrany = [];
  let repetits = 0;
  let desant = false;

  llista.value = desat.map((p) => p.nom).join('\n');

  function calcula() {
    const r = llegeixLlista(llista.value);
    repetits = r.repetits;
    const auto = nomsCurts(r.noms);
    const usats = new Set([...idPerNom.values()]);
    esborrany = r.noms.map((nom, o) => {
      const k = clau(nom);
      if (!idPerNom.has(k)) {
        const id = nouId(usats);
        usats.add(id);
        idPerNom.set(k, id);
      }
      return { id: idPerNom.get(k), nom, curt: editats.get(k) || auto[o], o, auto: auto[o] };
    });
  }

  const problemes = () => {
    const llargs = esborrany.filter((p) => p.nom.length > MAX_NOM);
    const perCurt = new Map();
    for (const p of esborrany) {
      const k = clau(p.curt);
      perCurt.set(k, [...(perCurt.get(k) || []), p]);
    }
    const iguals = [...perCurt.values()].filter((g) => g.length > 1).flat();
    return { llargs, iguals };
  };

  const igual = (a, b) =>
    a.length === b.length && a.every((p, i) => p.id === b[i].id && p.nom === b[i].nom && p.curt === b[i].curt);
  const hiHaCanvis = () => !igual(esborrany, desat);

  function pintaTaula() {
    taula.replaceChildren(
      ...esborrany.map((p) => {
        const li = document.createElement('li');
        li.dataset.clau = clau(p.nom);
        const complet = document.createElement('span');
        complet.className = 'complet';
        complet.textContent = p.nom;
        const input = document.createElement('input');
        input.className = 'curt';
        input.value = p.curt;
        input.maxLength = MAX_CURT;
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.setAttribute('aria-label', `Nom a la pantalla de ${p.nom}`);
        input.addEventListener('input', () => {
          const v = net(input.value);
          if (v && v !== p.auto) editats.set(li.dataset.clau, v);
          else editats.delete(li.dataset.clau);
          calcula();
          pintaEstat();
        });
        input.addEventListener('change', () => {
          if (!net(input.value)) input.value = p.auto;
        });
        li.append(complet, input);
        return li;
      }),
    );
    $('.buit').hidden = esborrany.length > 0;
  }

  function pintaEstat() {
    const { llargs, iguals } = problemes();
    const n = esborrany.length;
    $('.resum').textContent = !n
      ? ''
      : [
          `${n} ${n === 1 ? 'nom' : 'noms'}`,
          repetits ? `${repetits} ${repetits === 1 ? 'repetit' : 'repetits'}, no ${repetits === 1 ? 'compta' : 'compten'}` : '',
        ]
          .filter(Boolean)
          .join(' · ');

    const malament = new Set([...llargs, ...iguals].map((p) => clau(p.nom)));
    for (const li of taula.children) {
      const input = li.querySelector('input');
      const k = li.dataset.clau;
      const p = esborrany.find((q) => clau(q.nom) === k);
      if (p && document.activeElement !== input) input.value = p.curt;
      li.toggleAttribute('data-alerta', malament.has(k));
      input.setAttribute('aria-invalid', malament.has(k) ? 'true' : 'false');
    }

    const canvis = hiHaCanvis();
    let missatge = '';
    if (llargs.length) missatge = `Hi ha un nom massa llarg (més de ${MAX_NOM} lletres).`;
    else if (iguals.length) missatge = `A la pantalla sortirien igual: ${[...new Set(iguals.map((p) => p.curt))].map((c) => `«${c}»`).join(', ')}.`;
    botoDesa.disabled = desant || !n || !canvis || Boolean(llargs.length || iguals.length);
    botoDesa.textContent = desant ? 'Desant…' : canvis || !desat.length ? 'Desa els noms' : 'Desats';
    if (missatge) $('.desat').textContent = missatge;
    $('.desat').toggleAttribute('data-alerta', Boolean(missatge));
    if (!missatge && $('.desat').hasAttribute('data-error')) $('.desat').textContent = '';

    $('.estat-general').textContent = !desat.length
      ? 'Sense noms desats'
      : canvis
        ? 'Canvis sense desar'
        : `${desat.length} noms desats`;
    arrel.dataset.estat = !desat.length ? 'buit' : canvis ? 'canvis' : 'desat';

    botoImprimeix.disabled = !desat.length || canvis;
    $('.avis-targetes').textContent =
      desat.length && canvis ? 'Desa els noms abans d’imprimir: les targetes surten de la llista desada.' : '';
    $('.avis-targetes').hidden = !$('.avis-targetes').textContent;
  }

  llista.addEventListener('input', () => {
    calcula();
    pintaTaula();
    pintaEstat();
    $('.desat').textContent = '';
  });

  botoDesa.addEventListener('click', async () => {
    if (botoDesa.disabled) return;
    const abans = new Set(desat.map((p) => p.id));
    const persones = Object.fromEntries(
      esborrany.map(({ id, nom, curt, o }) => [id, { id, nom, curt, o }]),
    );
    desant = true;
    pintaEstat();
    const estat = $('.desat');
    estat.removeAttribute('data-error');
    try {
      await desa(persones);
      const nous = desat.length ? esborrany.filter((p) => !abans.has(p.id)) : [];
      desat = esborrany.map(({ id, nom, curt, o }) => ({ id, nom, curt, o }));
      estat.textContent =
        'Desats. Si el comandament o la pantalla eren oberts, torna’ls a carregar.' +
        (nous.length
          ? ` Targetes noves: ${nous.map((p) => p.nom).join(', ')}.`
          : '');
      pintaTargetes();
    } catch (err) {
      estat.dataset.error = '';
      estat.textContent = /permission/i.test(String(err?.code || err?.message))
        ? 'Firebase no deixa desar-ho. Entra amb el compte de les llums.'
        : 'No s’ha pogut desar. Mira la connexió i torna-ho a provar.';
    } finally {
      desant = false;
      pintaEstat();
    }
  });

  botoImprimeix.addEventListener('click', () => window.print());

  // ---- Targetes ----
  async function pintaTargetes() {
    const persones = ordenaNoms(desat);
    const n = persones.length;
    const fulls = Math.ceil(n / 9);
    $('.ajuda-targetes').textContent = n
      ? `${n} ${n === 1 ? 'targeta' : 'targetes'} en ${fulls} ${fulls === 1 ? 'full' : 'fulls'} A4. Retalla-les per les línies. Cada codi encén el mòbil d’aquella persona.`
      : 'Quan hagis desat els noms, aquí hi sortiran les targetes.';

    const mida = await midaDelsNoms(persones);
    const contenidor = $('.fulls');
    contenidor.style.setProperty('--mida-nom', `${mida}px`);
    const fragments = [];
    for (let f = 0; f < fulls; f++) {
      const full = document.createElement('div');
      full.className = 'full';
      for (const p of persones.slice(f * 9, f * 9 + 9)) full.append(targeta(p));
      fragments.push(full);
    }
    contenidor.replaceChildren(...fragments);
    escala();
  }

  // Una sola mida de nom per a totes les targetes: la més gran que hi cap (46 mm, sense tocar el punt).
  // Es mesura amb el text de debò, fora de la vista prèvia: la lletra canvia de forma segons la mida.
  async function midaDelsNoms(persones) {
    await document.fonts.load('700 26px Bricolage').catch(() => {});
    if (!persones.length) return 30;
    const mesura = document.createElement('div');
    mesura.className = 'full';
    mesura.setAttribute('aria-hidden', 'true');
    mesura.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;height:auto';
    const caixa = document.createElement('div');
    caixa.className = 'targeta';
    // Com a les targetes: el nom en negreta i els cognoms més fins.
    for (const p of persones) {
      const nom = document.createElement('p');
      nom.className = 't-nom';
      for (const l of Object.values(parts(p.nom)).filter(Boolean)) {
        const s = document.createElement('span');
        s.textContent = l;
        nom.append(s);
      }
      caixa.append(nom);
    }
    mesura.append(caixa);
    document.body.append(mesura);
    const spans = [...mesura.querySelectorAll('span')];
    const columna = (46 * 96) / 25.4;
    let mida = 30;
    for (let i = 0; i < 6; i++) {
      mesura.style.setProperty('--mida-nom', `${mida}px`);
      const ample = Math.max(...spans.map((s) => s.getBoundingClientRect().width));
      if (ample <= columna) break;
      mida = Math.max(16, Math.floor(mida * (columna / ample) * 10) / 10 - 0.1);
    }
    mesura.remove();
    return mida;
  }

  function targeta(p) {
    const qr = qrcode(0, 'M');
    qr.addData(enllacMobil(p.id));
    qr.make();
    const { nom, cognoms } = parts(p.nom);
    const t = document.createElement('article');
    t.className = 'targeta';
    t.innerHTML = `
      <span class="punt" aria-hidden="true"></span>
      <h3 class="t-nom"><span></span><span></span></h3>
      <div class="t-qr">${qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div>
      <p class="t-text">Escaneja el codi amb la càmera. Apuja la brillantor al màxim i deixa el mòbil a la taula, amb la pantalla cap amunt.</p>
      <p class="t-nota">La pantalla es quedarà negra. És normal.</p>`;
    const [a, b] = t.querySelectorAll('.t-nom span');
    a.textContent = nom;
    b.textContent = cognoms;
    if (!cognoms) b.remove();
    const svg = t.querySelector('svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Codi QR del mòbil de ${p.nom}`);
    svg.querySelector('title')?.remove();
    return t;
  }

  // La vista prèvia: els fulls a mida real, reduïts perquè hi càpiguen.
  const previa = $('.previa');
  function escala() {
    const ample = previa.clientWidth;
    const full = (210 * 96) / 25.4;
    previa.style.setProperty('--escala', String(Math.min(1, ample / full)));
  }
  new ResizeObserver(escala).observe(previa);

  calcula();
  pintaTaula();
  pintaEstat();
  pintaTargetes();
}
