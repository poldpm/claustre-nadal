// El panell del text d'en Pol: obre les preguntes, la IA escriu un tros per cada mestre que respon,
// en Pol decideix què hi entra (Entra, Treu, Un altre) i veu quant dura el text sencer.
//
// Dades a la base (només les llegeix i escriu en Pol, menys les respostes, que les escriu cada mòbil):
//   sales/<sala>/escriure/obert            si les preguntes estan obertes
//   sales/<sala>/respostes/<usuari>        { r: { q1 … q7 }, fet, t }
//   sales/<sala>/text/context              les bromes del claustre (per a la IA)
//   sales/<sala>/text/fragments/<usuari>   { estat, text, o, t, era, err }   estat: escrivint | nou | si | no | error
//   sales/<sala>/text/inici                { estat, text, t, err }
//   sales/<sala>/text/final                { estat, text, n, t, err }
//   sales/<sala>/text/sencer               { estat, text, anterior, font, t, err }   estat: escrivint | fet | bo | error
//   sales/<sala>/text/veu, audio, sona     la veu en off (vegeu veu.js)

import { ref, onValue, update, set, remove, runTransaction } from '../vendor/firebase.mjs';
import { db } from './fb.js';
import { respostesDelTros, respostaDelFinal, respostaLliure } from './preguntes.js';
import {
  clauClaude,
  escriu,
  provaClau,
  promptTros,
  promptFinal,
  promptInici,
  promptSencer,
  promptCanvi,
  segons,
  ErrorIA,
} from './ia.js';
import { clauEleven, veuTriada, llistaVeus, fesVeu, credits, esNuria, ErrorVeu } from './elevenlabs.js';
import { desaVeu, baixaVeu, durada, esborraVeu } from './veu.js';
import { MAXIM_SEGONS, MAX_PARAULES } from './util.js';
import qrcode from '../vendor/qrcode.mjs';

const MAXIM = MAXIM_SEGONS;
const PAUSA = 0.8; // entre tros i tros
const ENCALLAT = 3 * 60 * 1000; // un tros que fa més de 3 minuts que «s'escriu» s'ha quedat penjat
// De dos en dos: així gairebé sempre la IA veu els trossos anteriors i no repeteix tema.
const A_LA_VEGADA = 2;

const ICONES = {
  entra: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  treu: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  altre: '<path d="M19 12a7 7 0 1 1-2.05-4.95"/><path d="M19 4.5v4h-4"/>',
  puja: '<path d="M12 18V6M6.5 11.5 12 6l5.5 5.5"/>',
  baixa: '<path d="M12 6v12M6.5 12.5 12 18l5.5-5.5"/>',
  edita: '<path d="M14.5 5.5l4 4L9 19H5v-4z"/>',
  recupera: '<path d="M9 7 4.5 11.5 9 16"/><path d="M5 11.5h9a5 5 0 0 1 0 10h-2"/>',
  pantalla: '<rect x="3.5" y="4.5" width="17" height="11.5" rx="1.5"/><path d="M8.5 20h7M12 16v4"/>',
};
const icona = (nom) =>
  !ICONES[nom] ? '' : `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONES[nom]}</svg>`;

export function muntaText(arrel, { sala, enllacEscriure, enllacLlums }) {
  const base = `sales/${sala}`;
  const lloc = (cami) => ref(db, `${base}/${cami}`);

  let obert = false;
  let respostes = {};
  const text = {};
  let desfasament = 0;
  let clau = clauClaude.llegeix();
  let clauVeu = clauEleven.llegeix();
  const escrivintAqui = new Set();
  const ara = () => Date.now() + desfasament;

  arrel.classList.add('text-pol');
  arrel.innerHTML = `
    <header class="cap">
      <h1 class="titol">El text</h1>
      <p class="estat-general" aria-live="polite"></p>
    </header>

    <section class="pas preparacio" aria-labelledby="t-prep">
      <h2 class="pas-titol" id="t-prep">Abans de començar</h2>
      <div class="clau"></div>
      <div class="clau clau-veu"></div>
      <details class="context">
        <summary>Bromes del claustre <span class="context-estat"></span></summary>
        <p class="ajuda">La IA les fa servir per entendre les respostes i per escriure l’inici. Una per línia.</p>
        <label class="visualment-amagat" for="context-${sala}">Bromes del claustre</label>
        <textarea id="context-${sala}" class="camp context-camp" rows="6" spellcheck="true"
          placeholder="Per exemple: el pressupost se’n va en la decoració de Nadal."></textarea>
      </details>
    </section>

    <section class="pas escriptura" aria-labelledby="t-preg">
      <h2 class="pas-titol" id="t-preg"><span class="num">1</span> Les preguntes</h2>
      <div class="escriptura-fila">
        <button type="button" class="boto principal" data-accio="obre"></button>
        <p class="escriptura-compte" aria-live="polite"></p>
      </div>
      <p class="ajuda escriptura-ajuda"></p>
      <details class="qr-aqui">
        <summary>Mostra el codi aquí</summary>
        <div class="qr-aqui-cos">
          <div class="qr-blanc"></div>
          <a class="qr-enllac" target="_blank" rel="noopener"></a>
        </div>
      </details>
    </section>

    <section class="pas revisio" aria-labelledby="t-rev">
      <h2 class="pas-titol" id="t-rev"><span class="num">2</span> Per revisar</h2>
      <p class="buit buit-revisio">Quan algú acabi de respondre, el seu tros sortirà aquí.</p>
      <ol class="targetes llista-revisio"></ol>
    </section>

    <section class="pas guio" aria-labelledby="t-guio">
      <h2 class="pas-titol" id="t-guio"><span class="num">3</span> El text</h2>
      <div class="bloc" data-bloc="inici"></div>
      <ol class="targetes llista-text"></ol>
      <p class="buit buit-text">Els trossos que entrin aniran aquí, per ordre.</p>
      <div class="bloc" data-bloc="final"></div>
    </section>

    <details class="pas reserva">
      <summary class="pas-titol">Reserva <span class="reserva-compte"></span></summary>
      <p class="ajuda">Els trossos que has tret. Si et falta text, els pots tornar a posar.</p>
      <ol class="targetes llista-reserva"></ol>
    </details>

    <section class="pas sencer" aria-labelledby="t-sencer">
      <h2 class="pas-titol" id="t-sencer"><span class="num">4</span> El text sencer</h2>
      <div class="sencer-cos"></div>
    </section>

    <section class="pas veu-off" aria-labelledby="t-veu">
      <h2 class="pas-titol" id="t-veu"><span class="num">5</span> La veu en off</h2>
      <div class="veu-cap"></div>
      <audio class="veu-audio" controls preload="metadata" hidden></audio>
      <div class="veu-peu"></div>
      <div class="bon-nadal" hidden>
        <div class="bn-cos"></div>
        <audio class="bn-audio" controls preload="metadata" hidden></audio>
      </div>
      <input class="veu-fitxer" type="file" accept="audio/*,.mp3,.m4a,.wav" hidden />
    </section>

    <footer class="peu">
      <button type="button" class="boto discret" data-accio="buida">Esborra respostes i trossos</button>
      <p class="ajuda">Per deixar-ho net després de les proves. Les bromes no s’esborren.</p>
    </footer>

    <div class="durada" role="status">
      <p class="durada-text"></p>
      <div class="durada-barra" aria-hidden="true"><span></span></div>
    </div>`;

  const $ = (s) => arrel.querySelector(s);

  // ---- Clau de Claude (només en aquest aparell) ----
  const caixaClau = $('.clau');
  let editantClau = false;
  function pintaClau(missatge = '', error = false) {
    if (clau && !editantClau) {
      caixaClau.innerHTML = `
        <p class="clau-ok"><span class="punt-ok" aria-hidden="true"></span>Claude a punt en aquest aparell</p>
        <button type="button" class="enllac-boto" data-accio="canvia-clau">Canvia la clau</button>`;
      caixaClau.querySelector('[data-accio="canvia-clau"]').addEventListener('click', () => {
        editantClau = true;
        pintaClau();
      });
    } else {
      caixaClau.innerHTML = `
        <form class="clau-form">
          <label for="clau-${sala}">Clau de Claude</label>
          <p class="ajuda">Només es guarda en aquest aparell. Sense clau, la IA no pot escriure els trossos.</p>
          <div class="clau-fila">
            <input id="clau-${sala}" class="camp" type="password" autocomplete="off" spellcheck="false"
              placeholder="sk-ant-…" />
            <button type="submit" class="boto secundari">Desa</button>
          </div>
          <p class="clau-missatge" role="status"></p>
          ${clau ? '<button type="button" class="enllac-boto" data-accio="no-canviis">Deixa la que hi havia</button>' : ''}
        </form>`;
      const form = caixaClau.querySelector('form');
      const msg = caixaClau.querySelector('.clau-missatge');
      msg.textContent = missatge;
      if (error) msg.dataset.error = '';
      caixaClau.querySelector('[data-accio="no-canviis"]')?.addEventListener('click', () => {
        editantClau = false;
        pintaClau();
      });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const nova = form.querySelector('input').value.trim();
        if (!nova) return;
        // A la llista de claus de la consola surt l'identificador («apikey_…»), que no serveix per entrar.
        if (/^apikey_/i.test(nova)) {
          msg.dataset.error = '';
          msg.textContent =
            'Això és el nom de la clau, no la clau. La clau comença per «sk-ant-» i només es veu en crear-la: si no la tens, crea’n una de nova a la consola de Claude.';
          return;
        }
        const boto = form.querySelector('button[type="submit"]');
        boto.disabled = true;
        boto.textContent = 'Provant…';
        delete msg.dataset.error;
        msg.textContent = '';
        try {
          await provaClau(nova);
          clauClaude.desa(nova);
          clau = nova;
          editantClau = false;
          pintaClau();
          motor();
          pinta();
        } catch (err) {
          boto.disabled = false;
          boto.textContent = 'Desa';
          msg.dataset.error = '';
          msg.textContent = err instanceof ErrorIA ? err.message : 'No s’ha pogut provar la clau.';
        }
      });
    }
  }
  pintaClau();

  // ---- Clau d'ElevenLabs (només en aquest aparell) ----
  const caixaClauVeu = $('.clau-veu');
  let editantClauVeu = false;
  let veus = null; // les veus del compte d'en Pol
  let errVeus = '';
  function pintaClauVeu(missatge = '') {
    if (clauVeu && !editantClauVeu) {
      caixaClauVeu.innerHTML = `
        <p class="clau-ok"><span class="punt-ok" aria-hidden="true"></span>ElevenLabs a punt en aquest aparell</p>
        <button type="button" class="enllac-boto" data-accio="canvia-clau-veu">Canvia la clau</button>`;
      caixaClauVeu.querySelector('button').addEventListener('click', () => {
        editantClauVeu = true;
        pintaClauVeu();
      });
      return;
    }
    caixaClauVeu.innerHTML = `
      <form class="clau-form">
        <label for="clau-veu-${sala}">Clau d’ElevenLabs</label>
        <p class="ajuda">Per fer la veu en off. Només es guarda en aquest aparell.</p>
        <div class="clau-fila">
          <input id="clau-veu-${sala}" class="camp" type="password" autocomplete="off" spellcheck="false" placeholder="sk_…" />
          <button type="submit" class="boto secundari">Desa</button>
        </div>
        <p class="clau-missatge" role="status"></p>
        ${clauVeu ? '<button type="button" class="enllac-boto" data-accio="no-canviis-veu">Deixa la que hi havia</button>' : ''}
      </form>`;
    const form = caixaClauVeu.querySelector('form');
    const msg = caixaClauVeu.querySelector('.clau-missatge');
    if (missatge) {
      msg.textContent = missatge;
      msg.dataset.error = '';
    }
    caixaClauVeu.querySelector('[data-accio="no-canviis-veu"]')?.addEventListener('click', () => {
      editantClauVeu = false;
      pintaClauVeu();
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nova = form.querySelector('input').value.trim();
      if (!nova) return;
      if (/^sk-ant-/i.test(nova)) {
        msg.dataset.error = '';
        msg.textContent = 'Aquesta és la clau de Claude. La d’ElevenLabs la trobaràs a ElevenLabs → Developers → API Keys.';
        return;
      }
      const boto = form.querySelector('button[type="submit"]');
      boto.disabled = true;
      boto.textContent = 'Provant…';
      delete msg.dataset.error;
      msg.textContent = '';
      try {
        const llista = await llistaVeus(nova);
        clauEleven.desa(nova);
        clauVeu = nova;
        editantClauVeu = false;
        posaVeus(llista);
        pintaClauVeu();
      } catch (err) {
        boto.disabled = false;
        boto.textContent = 'Desa';
        msg.dataset.error = '';
        msg.textContent = err instanceof ErrorVeu ? err.message : 'No s’ha pogut provar la clau.';
      }
    });
  }
  pintaClauVeu();

  // Les veus del compte: si no n'hi ha cap de triada, la Núria.
  function posaVeus(llista) {
    veus = llista;
    errVeus = '';
    const triada = veuTriada.llegeix();
    if (!triada || !llista.some((v) => v.id === triada.id)) {
      const nuria = llista.find(esNuria);
      if (nuria) veuTriada.desa(nuria);
    }
    pintaVeu();
  }
  async function miraVeus() {
    if (!clauVeu) return;
    try {
      posaVeus(await llistaVeus(clauVeu));
    } catch (err) {
      veus = null;
      errVeus = err instanceof ErrorVeu ? err.message : 'No s’han pogut llegir les veus.';
      pintaVeu();
    }
  }
  const veuActual = () => {
    const t = veuTriada.llegeix();
    return (veus || []).find((v) => v.id === t?.id) || null;
  };

  // ---- Bromes del claustre ----
  const context = $('.context-camp');
  const contextEstat = $('.context-estat');
  let tContext;
  context.addEventListener('input', () => {
    contextEstat.textContent = '· desant…';
    clearTimeout(tContext);
    tContext = setTimeout(async () => {
      try {
        await set(lloc('text/context'), context.value);
        contextEstat.textContent = '· desat';
      } catch {
        contextEstat.textContent = '· no s’ha pogut desar';
      }
      tContext = null;
    }, 700);
  });

  // ---- Obrir i tancar les preguntes ----
  const botoObre = $('[data-accio="obre"]');
  confirma(botoObre, () => (obert ? 'Segur? Toca un altre cop' : null), async () => {
    try {
      await set(lloc('escriure/obert'), !obert);
    } catch (err) {
      console.warn('[text] obert', err);
    }
  });

  const urlEscriure = enllacEscriure();
  const qr = qrcode(0, 'M');
  qr.addData(urlEscriure);
  qr.make();
  $('.qr-blanc').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  $('.qr-blanc svg').setAttribute('role', 'img');
  $('.qr-blanc svg').setAttribute('aria-label', 'Codi QR de les preguntes');
  $('.qr-enllac').href = urlEscriure;
  $('.qr-enllac').textContent = urlEscriure.replace(/^https?:\/\//, '');

  confirma($('[data-accio="buida"]'), () => 'Segur? S’esborra tot. Toca un altre cop', async () => {
    await Promise.all([
      set(lloc('escriure/obert'), false),
      remove(lloc('respostes')),
      remove(lloc('text/fragments')),
      remove(lloc('text/inici')),
      remove(lloc('text/final')),
      remove(lloc('text/sencer')),
      esborraVeu(sala),
    ]).catch((err) => console.warn('[text] buida', err));
  });

  // ---- Dades ----
  onValue(ref(db, '.info/serverTimeOffset'), (s) => (desfasament = s.val() || 0));
  onValue(lloc('escriure/obert'), (s) => {
    obert = s.val() === true;
    pinta();
    motor();
  });
  onValue(lloc('respostes'), (s) => {
    respostes = s.val() || {};
    pinta();
    motor();
  });
  // Cada part del text per separat: així no es baixa l'àudio de la veu cada cop que canvia un tros.
  let primerContext = true;
  for (const k of ['context', 'fragments', 'inici', 'final', 'sencer', 'veu', 'bon-nadal', 'projecta']) {
    onValue(lloc(`text/${k}`), (s) => {
      const v = s.val();
      if (v == null) delete text[k];
      else text[k] = v;
      if (k === 'context') {
        if (document.activeElement !== context && !tContext) context.value = text.context || '';
        if (primerContext && !text.context) $('.context').open = true;
        primerContext = false;
      }
      pinta();
      motor();
    });
  }

  // ---- La IA escriu els trossos sola, en l'aparell que té la clau ----
  const fragments = () => text.fragments || {};
  const teTros = (r) => respostesDelTros(r?.r).length > 0;
  const acabada = (r) => r?.fet === true || !obert;
  const encallat = (f) => f?.estat === 'escrivint' && ara() - (f.t || 0) > ENCALLAT;

  function motor() {
    if (!clau) return;
    for (const [uid, r] of Object.entries(respostes)) {
      if (escrivintAqui.size >= A_LA_VEGADA) return;
      if (escrivintAqui.has(uid) || !acabada(r) || !teTros(r)) continue;
      const f = fragments()[uid];
      if (!f || encallat(f)) escriuTros(uid);
    }
  }
  setInterval(() => {
    motor();
    pinta();
  }, 30_000);

  // Altres trossos ja escrits, perquè la IA no repeteixi acudits.
  const altresTrossos = (menys) =>
    Object.entries(fragments())
      .filter(([k, f]) => k !== menys && (f.estat === 'si' || f.estat === 'nou') && f.text)
      .map(([, f]) => f.text);

  async function escriuTros(uid, { forcat = false } = {}) {
    if (!clau || escrivintAqui.has(uid)) return;
    escrivintAqui.add(uid);
    const llocTros = lloc(`text/fragments/${uid}`);
    try {
      const res = await runTransaction(llocTros, (f) => {
        if (f?.estat === 'escrivint' && !encallat(f)) return undefined; // ja l'escriu algú altre
        if (f && !forcat && !encallat(f)) return undefined;
        return {
          ...(f || {}),
          estat: 'escrivint',
          t: ara(),
          o: f?.o ?? ara(),
          era: f?.estat === 'escrivint' ? (f.era ?? null) : (f?.estat ?? null),
          err: null,
        };
      });
      if (!res.committed) return;
      const anterior = forcat ? res.snapshot.val()?.text || '' : '';
      try {
        const t = await escriu(clau, {
          context: text.context,
          prompt: promptTros(respostesDelTros(respostes[uid]?.r), altresTrossos(uid), anterior),
        });
        // Si mentrestant s'ha esborrat tot (proves), no es torna a crear.
        if (!respostes[uid]) return void (await remove(llocTros));
        await update(llocTros, { estat: 'nou', text: t, t: ara() });
      } catch (err) {
        await update(llocTros, { estat: 'error', err: err instanceof ErrorIA ? err.message : 'No s’ha pogut escriure.', t: ara() });
      }
    } catch (err) {
      console.warn('[text] tros', err);
    } finally {
      escrivintAqui.delete(uid);
      motor();
    }
  }

  async function escriuBloc(quin) {
    if (!clau) return;
    const llocBloc = lloc(`text/${quin}`);
    const totes = Object.values(respostes);
    const perQue = totes.map((r) => respostaDelFinal(r?.r)).filter(Boolean);
    await update(llocBloc, { estat: 'escrivint', t: ara(), err: null });
    try {
      const prompt =
        quin === 'final'
          ? promptFinal(perQue, totes.map((r) => respostaLliure(r?.r)).filter(Boolean))
          : promptInici(trossosAlText().map(([, f]) => f.text));
      const t = await escriu(clau, { context: text.context, prompt });
      await update(llocBloc, { estat: 'fet', text: t, t: ara(), ...(quin === 'final' ? { n: perQue.length } : {}) });
    } catch (err) {
      await update(llocBloc, { estat: 'error', err: err instanceof ErrorIA ? err.message : 'No s’ha pogut escriure.', t: ara() });
    }
  }

  // ---- El text sencer: la IA ho cus tot i en Pol el llegeix, l'edita i el valida ----
  // El material per al text sencer: l'inici, els trossos validats (amb les respostes de qui els va inspirar),
  // les respostes de «per què tornes el dilluns», les lliures i l'esborrany del final.
  const peces = () => {
    const totes = Object.values(respostes);
    return {
      inici: text.inici?.text || '',
      trossos: trossosAlText().map(([uid, f]) => ({ text: f.text, respostes: respostesDelTros(respostes[uid]?.r) })),
      perQue: totes.map((r) => respostaDelFinal(r?.r)).filter(Boolean),
      lliures: totes.map((r) => respostaLliure(r?.r)).filter(Boolean),
      final: text.final?.text || '',
    };
  };
  const hiHaPeces = () => {
    const p = peces();
    return Boolean(p.inici || p.trossos.length || p.final || p.perQue.length);
  };
  // Una empremta de les peces, per saber si han canviat després de cosir el text.
  const empremta = () => hash(JSON.stringify(peces()));

  async function escriuSencer(instruccio = '') {
    if (!clau) return;
    const llocS = lloc('text/sencer');
    const res = await runTransaction(llocS, (s) => {
      if (s?.estat === 'escrivint' && ara() - (s.t || 0) < ENCALLAT) return undefined;
      return { ...(s || {}), estat: 'escrivint', t: ara(), err: null, era: s?.estat === 'escrivint' ? (s.era ?? null) : (s?.estat ?? null) };
    });
    if (!res.committed) return;
    const previ = res.snapshot.val() || {};
    try {
      const prompt = instruccio ? promptCanvi(previ.text, instruccio, MAX_PARAULES) : promptSencer(peces(), MAX_PARAULES);
      const t = await escriu(clau, { context: text.context, prompt });
      await update(llocS, {
        estat: 'fet',
        text: t,
        anterior: previ.text || null,
        font: instruccio ? (previ.font ?? null) : empremta(),
        t: ara(),
        era: null,
      });
    } catch (err) {
      await update(llocS, {
        estat: previ.text ? 'fet' : 'error',
        err: err instanceof ErrorIA ? err.message : 'No s’ha pogut escriure.',
        t: ara(),
        era: null,
      });
    }
  }

  const accionsSencer = {
    desa: (t) => {
      const s = text.sencer || {};
      return update(lloc('text/sencer'), { text: t.trim(), anterior: s.text || null, estat: 'fet', err: null });
    },
    desfes: () => {
      const s = text.sencer || {};
      if (!s.anterior) return;
      return update(lloc('text/sencer'), { text: s.anterior, anterior: s.text || null, estat: 'fet', err: null });
    },
    valida: () => update(lloc('text/sencer'), { estat: 'bo', err: null }),
    desvalida: () => update(lloc('text/sencer'), { estat: 'fet' }),
  };

  const caixaSencer = $('.sencer-cos');
  function pintaSencer() {
    const s = text.sencer;
    // Mentre s'edita o s'escriu un encàrrec per a la IA, no es torna a pintar.
    if (caixaSencer.querySelector('.editor:not([hidden])')) return;
    const demana = caixaSencer.querySelector('.sencer-demana textarea');
    if (demana && (demana.value.trim() || document.activeElement === demana)) return;
    const escrivint = s?.estat === 'escrivint' && ara() - (s.t || 0) < ENCALLAT;
    const canviat = Boolean(s?.text && s.font && s.font !== empremta());
    const firma = JSON.stringify([s, escrivint, canviat, Boolean(clau), hiHaPeces(), Boolean(text.projecta)]);
    if (caixaSencer.dataset.firma === firma) return;
    caixaSencer.dataset.firma = firma;

    if (!s?.text) {
      caixaSencer.innerHTML = `
        <p class="ajuda">Quan tinguis l’inici i els trossos validats, la IA escriu el text sencer de nou, com una sola peça: l’inici, l’humor agrupat per temes, un gir cap al record i el final del dilluns, que acaba amb la llum. Fa servir els trossos, les respostes dels companys i les bromes. Després el llegiu junts i el podeu editar.</p>
        ${escrivint ? '<p class="tros-estat escrivint"><span class="llumeta" aria-hidden="true"></span>La IA està escrivint el text sencer… (pot trigar un minut o dos)</p>' : ''}
        ${s?.estat === 'error' ? '<p class="tros-error" role="alert"></p>' : ''}
        <div class="tros-accions"></div>`;
      if (s?.estat === 'error') caixaSencer.querySelector('.tros-error').textContent = s.err || 'No s’ha pogut escriure.';
      if (!escrivint) {
        caixaSencer
          .querySelector('.tros-accions')
          .append(boto('cus', 'Fes el text sencer', () => escriuSencer(), 'si', !clau || !hiHaPeces()));
      }
      return;
    }

    const bo = s.estat === 'bo';
    caixaSencer.innerHTML = `
      <div class="sencer-cap">
        <p class="sencer-durada"><strong>≈ ${mmss(segons(s.text))}</strong> de ${mmss(MAXIM)}</p>
        ${bo ? '<p class="sencer-validat"><span aria-hidden="true">✓</span> Validat</p>' : ''}
      </div>
      <div class="sencer-pantalla"></div>
      ${canviat ? '<p class="bloc-nota">Han canviat els trossos o les respostes després de fer-lo. Si el tornes a fer, es perden els canvis que hi hagis fet.</p>' : ''}
      ${escrivint ? '<p class="tros-estat escrivint"><span class="llumeta" aria-hidden="true"></span>La IA hi està treballant…</p>' : ''}
      ${s.err ? '<p class="tros-error" role="alert"></p>' : ''}
      <p class="tros-text sencer-text"></p>
      ${editor()}
      ${
        bo || escrivint
          ? ''
          : `<form class="sencer-demana">
        <label for="demana-${sala}">Demana un canvi a la IA</label>
        <textarea id="demana-${sala}" class="camp" rows="2" maxlength="500"
          placeholder="Per exemple: fes més curt el tros de les tisores, o que el final s’entengui millor."></textarea>
        <button type="submit" class="boto secundari">Fes-ho</button>
      </form>`
      }
      <div class="tros-accions sencer-accions"></div>
      ${bo ? '<p class="ajuda sencer-seguent">Ara toca la veu en off, aquí a sota.</p>' : ''}`;
    caixaSencer.querySelector('.sencer-text').textContent = s.text;
    if (s.err) caixaSencer.querySelector('.tros-error').textContent = s.err;
    caixaSencer.classList.toggle('treballant', escrivint);

    // Per llegir-lo tots junts: el text, en gran, a la pantalla (s'amaga sol quan en Pol toca «Comença»).
    const filaPantalla = caixaSencer.querySelector('.sencer-pantalla');
    filaPantalla.append(
      boto('pantalla', text.projecta ? 'Treu-lo de la pantalla' : 'Mostra’l a la pantalla', () =>
        text.projecta ? remove(lloc('text/projecta')) : set(lloc('text/projecta'), true),
      ),
    );
    if (text.projecta) {
      const marca = document.createElement('p');
      marca.className = 'sencer-a-pantalla';
      marca.innerHTML = '<span class="llumeta" aria-hidden="true"></span>Es veu a la pantalla';
      filaPantalla.append(marca);
    }

    const acc = caixaSencer.querySelector('.sencer-accions');
    if (escrivint) return;
    if (bo) {
      acc.append(boto('desvalida', 'Torna a editar-lo', () => accionsSencer.desvalida()));
      return;
    }
    const form = caixaSencer.querySelector('.sencer-demana');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const area = form.querySelector('textarea');
      const instruccio = area.value.trim();
      if (!instruccio || !clau) return;
      area.value = '';
      area.blur();
      await escriuSencer(instruccio);
    });
    form.querySelector('button').disabled = !clau;

    acc.append(
      boto('valida', 'El dono per bo', () => accionsSencer.valida(), 'si'),
      boto('edita', 'Edita', () => obreEditor(caixaSencer, s.text, accionsSencer.desa)),
    );
    if (s.anterior) acc.append(boto('desfes', 'Desfés', () => accionsSencer.desfes()));
    const refes = document.createElement('button');
    refes.type = 'button';
    refes.className = 'accio';
    refes.dataset.accio = 'refes';
    refes.textContent = 'Torna’l a fer';
    refes.disabled = !clau || !hiHaPeces();
    confirma(refes, () => 'Segur? Es perden els canvis. Toca un altre cop', () => escriuSencer());
    acc.append(refes);
  }

  // ---- La veu en off: ElevenLabs la fa amb el text validat i es desa perquè soni a la pantalla ----
  const caixaVeuCap = $('.veu-cap');
  const caixaVeuPeu = $('.veu-peu');
  const reproductor = $('.veu-audio');
  const fitxer = $('.veu-fitxer');
  let feinaVeu = null; // { fase: 'fent' | 'mesurant' | 'desant', p }
  let errVeu = '';
  let pendent = null; // una veu feta que no s'ha pogut desar: es pot tornar a desar sense gastar crèdits
  let audioLocal = { id: null, url: null };
  // «Bon Nadal!»
  const BON_NADAL = 'Bon Nadal!';
  const caixaBn = $('.bon-nadal');
  const cosBn = $('.bn-cos');
  const reproductorBn = $('.bn-audio');
  let feinaBn = false;
  let errBn = '';
  let audioBn = { id: null, url: null };
  let carregantBn = null;
  let carregantAudio = null;
  const MAX_FITXER = 20 * 1024 * 1024;

  const textBo = () => (text.sencer?.estat === 'bo' ? text.sencer.text : '');
  const veuDesfasada = () => {
    const v = text.veu;
    return Boolean(v && v.font && text.sencer?.text && v.font !== hash(text.sencer.text));
  };

  function posaAudioLocal(id, blob) {
    if (audioLocal.url) URL.revokeObjectURL(audioLocal.url);
    audioLocal = { id, url: URL.createObjectURL(blob) };
    reproductor.src = audioLocal.url;
  }

  async function carregaAudio(v) {
    if (!v?.id || audioLocal.id === v.id || carregantAudio === v.id) return;
    carregantAudio = v.id;
    pintaVeu();
    try {
      const blob = await baixaVeu(sala, v);
      if (text.veu?.id === v.id) posaAudioLocal(v.id, blob);
    } catch (err) {
      console.warn('[text] àudio', err);
    } finally {
      carregantAudio = null;
      pintaVeu();
    }
  }

  async function desaLaVeu(blob, info) {
    feinaVeu = { fase: 'desant', p: 0 };
    pintaVeu();
    try {
      const id = await desaVeu(sala, blob, info, {
        progres: (p) => {
          feinaVeu = { fase: 'desant', p };
          pintaVeu();
        },
      });
      pendent = null;
      posaAudioLocal(id, blob);
    } catch (err) {
      console.warn('[text] desa veu', err);
      pendent = { blob, info };
      errVeu = 'La veu està feta, però no s’ha pogut desar. Mira la connexió i torna-ho a provar.';
    }
  }

  async function fesLaVeu() {
    const t = textBo();
    const v = veuActual();
    if (!t || !clauVeu || feinaVeu) return;
    if (!v) {
      errVeu = 'Tria una veu.';
      return pintaVeu();
    }
    errVeu = '';
    pendent = null;
    feinaVeu = { fase: 'fent' };
    pintaVeu();
    try {
      const blob = await fesVeu(clauVeu, v.id, t);
      feinaVeu = { fase: 'mesurant' };
      pintaVeu();
      const d = await durada(blob).catch(() => null);
      await desaLaVeu(blob, { durada: d, font: hash(t), nom: v.nom, origen: 'elevenlabs' });
    } catch (err) {
      console.warn('[text] veu', err);
      errVeu = err instanceof ErrorVeu ? err.message : 'No s’ha pogut fer la veu.';
    } finally {
      feinaVeu = null;
      pintaVeu();
    }
    // «Bon Nadal!», amb la mateixa veu, si encara no hi és (gasta molt poc).
    const bnm = text['bon-nadal'];
    if (!errVeu && !pendent && (!bnm || bnm.nom !== v.nom)) fesBonNadal(bnm?.text || BON_NADAL);
  }

  // ---- «Bon Nadal!»: el que diu la veu quan en Pol toca «Bon Nadal» al comandament ----

  async function fesBonNadal(frase) {
    const v = veuActual();
    frase = (frase || '').trim();
    if (!clauVeu || !v || !frase || feinaBn) return;
    feinaBn = true;
    errBn = '';
    pintaBonNadal(true);
    try {
      const blob = await fesVeu(clauVeu, v.id, frase);
      const d = await durada(blob).catch(() => null);
      const id = await desaVeu(sala, blob, { durada: d, text: frase, nom: v.nom }, { clau: 'bon-nadal' });
      if (audioBn.url) URL.revokeObjectURL(audioBn.url);
      audioBn = { id, url: URL.createObjectURL(blob) };
      reproductorBn.src = audioBn.url;
    } catch (err) {
      console.warn('[text] bon nadal', err);
      errBn = err instanceof ErrorVeu ? err.message : 'No s’ha pogut fer.';
    } finally {
      feinaBn = false;
      pintaBonNadal(true);
    }
  }

  async function carregaBn(m) {
    if (!m?.id || audioBn.id === m.id || carregantBn === m.id) return;
    carregantBn = m.id;
    try {
      const blob = await baixaVeu(sala, m);
      if (text['bon-nadal']?.id !== m.id) return;
      if (audioBn.url) URL.revokeObjectURL(audioBn.url);
      audioBn = { id: m.id, url: URL.createObjectURL(blob) };
      reproductorBn.src = audioBn.url;
    } catch (err) {
      console.warn('[text] àudio bon nadal', err);
    } finally {
      carregantBn = null;
      pintaBonNadal(true);
    }
  }

  function pintaBonNadal(forca = false) {
    const m = text['bon-nadal'];
    caixaBn.hidden = !(text.veu || m);
    if (caixaBn.hidden) return;
    if (m?.id && audioBn.id !== m.id) carregaBn(m);
    if (!m && audioBn.id) {
      if (audioBn.url) URL.revokeObjectURL(audioBn.url);
      audioBn = { id: null, url: null };
      reproductorBn.removeAttribute('src');
    }
    reproductorBn.hidden = !(m && audioBn.id === m.id);
    // Mentre en Pol escriu la frase, no es torna a pintar.
    const camp = cosBn.querySelector('input');
    if (!forca && camp && (document.activeElement === camp || camp.value.trim() !== (m?.text || BON_NADAL))) return;
    const triada = veuActual();
    const firma = JSON.stringify([m, Boolean(clauVeu), triada?.id, feinaBn, errBn]);
    if (!forca && cosBn.dataset.firma === firma) return;
    cosBn.dataset.firma = firma;
    cosBn.innerHTML = `
      <form class="bn-form">
        <label for="bn-${sala}">Quan toquis «Bon Nadal» al comandament, la veu diu</label>
        <div class="clau-fila">
          <input id="bn-${sala}" class="camp" maxlength="80" autocomplete="off" />
          <button type="submit" class="boto secundari"></button>
        </div>
      </form>
      ${feinaBn ? '<p class="tros-estat escrivint"><span class="llumeta" aria-hidden="true"></span>Fent-la…</p>' : ''}
      ${errBn ? '<p class="tros-error" role="alert"></p>' : ''}
      ${!clauVeu ? '<p class="ajuda">Per fer-la cal la clau d’ElevenLabs.</p>' : ''}`;
    if (errBn) cosBn.querySelector('.tros-error').textContent = errBn;
    const form = cosBn.querySelector('form');
    const input = form.querySelector('input');
    const boto = form.querySelector('button');
    input.value = m?.text || BON_NADAL;
    const etiqueta = () => {
      boto.textContent = m && input.value.trim() === m.text ? 'Torna-la a fer' : 'Fes-la';
      boto.disabled = feinaBn || !clauVeu || !triada || !input.value.trim();
    };
    etiqueta();
    input.addEventListener('input', etiqueta);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      input.blur();
      fesBonNadal(input.value);
    });
  }

  fitxer.addEventListener('change', async () => {
    const f = fitxer.files?.[0];
    fitxer.value = '';
    if (!f || feinaVeu) return;
    errVeu = '';
    pendent = null;
    if (f.size > MAX_FITXER) {
      errVeu = 'L’àudio és massa gran. Exporta’l en MP3 i torna-ho a provar.';
      return pintaVeu();
    }
    feinaVeu = { fase: 'mesurant' };
    pintaVeu();
    try {
      const d = await durada(f).catch(() => null);
      if (!d) {
        errVeu = 'Aquest fitxer no es pot llegir com a àudio. Prova amb un MP3.';
        return;
      }
      const t = text.sencer?.text;
      await desaLaVeu(f, { durada: d, font: t ? hash(t) : null, nom: f.name.slice(0, 80), origen: 'pujat' });
    } finally {
      feinaVeu = null;
      pintaVeu();
    }
  });

  function pintaVeu() {
    pintaBonNadal();
    const v = text.veu;
    const t = textBo();
    const desfasada = veuDesfasada();
    if (v?.id && audioLocal.id !== v.id) carregaAudio(v);
    if (!v && audioLocal.id) {
      if (audioLocal.url) URL.revokeObjectURL(audioLocal.url);
      audioLocal = { id: null, url: null };
      reproductor.removeAttribute('src');
      reproductor.load();
    }
    reproductor.hidden = !(v && audioLocal.id === v.id);

    const triada = veuActual();
    const firma = JSON.stringify([
      v,
      Boolean(t),
      t ? credits(t) : 0,
      desfasada,
      Boolean(clauVeu),
      veus?.map((x) => x.id),
      triada?.id,
      errVeus,
      feinaVeu,
      errVeu,
      Boolean(pendent),
      carregantAudio,
      reproductor.hidden,
    ]);
    if (caixaVeuCap.dataset.firma === firma) return;
    caixaVeuCap.dataset.firma = firma;

    // A dalt: l'estat
    const feina = feinaVeu
      ? feinaVeu.fase === 'fent'
        ? 'ElevenLabs està fent la veu… (pot trigar un minut)'
        : feinaVeu.fase === 'mesurant'
          ? 'Preparant l’àudio…'
          : `Desant la veu… ${Math.round((feinaVeu.p || 0) * 100)} %`
      : carregantAudio
        ? 'Carregant l’àudio…'
        : '';
    const sobra = v?.durada && v.durada > MAXIM;
    caixaVeuCap.innerHTML = `
      ${
        v
          ? `<div class="sencer-cap">
              <p class="sencer-durada">${v.durada ? `<strong>${mmss(v.durada)}</strong> de ${mmss(MAXIM)}` : 'Durada desconeguda'}</p>
              <p class="veu-nom"></p>
            </div>`
          : !t
            ? '<p class="ajuda">Quan donis el text sencer per bo, aquí en faràs la veu amb ElevenLabs. Sonarà a la pantalla gran quan toquis «Comença» a Llums.</p>'
            : ''
      }
      ${feina ? `<p class="tros-estat escrivint"><span class="llumeta" aria-hidden="true"></span>${feina}</p>` : ''}
      ${errVeu ? '<p class="tros-error" role="alert"></p>' : ''}`;
    if (v) caixaVeuCap.querySelector('.veu-nom').textContent = v.origen === 'pujat' ? `Àudio pujat · ${v.nom || ''}` : `Veu: ${v.nom || ''}`;
    if (errVeu) caixaVeuCap.querySelector('.tros-error').textContent = errVeu;

    // A baix: avisos i botons
    caixaVeuPeu.innerHTML = '';
    if (feinaVeu) return;
    const afegeix = (html) => {
      const d = document.createElement('div');
      d.innerHTML = html;
      caixaVeuPeu.append(...d.childNodes);
    };
    if (v && desfasada) afegeix('<p class="bloc-nota">Has canviat el text després de fer la veu. Torna-la a fer perquè digui el text d’ara.</p>');
    if (sobra) afegeix(`<p class="bloc-nota">Passa de ${mmss(MAXIM)}. Escurça el text i torna a fer la veu.</p>`);
    if (v && !desfasada && !sobra) afegeix('<p class="ajuda">A punt. Sonarà a la pantalla gran quan toquis «Comença» a Llums.</p>');

    const acc = document.createElement('div');
    acc.className = 'tros-accions sencer-accions';
    if (pendent) {
      acc.append(
        boto('desa-veu', 'Torna a desar la veu', async () => {
          errVeu = '';
          try {
            await desaLaVeu(pendent.blob, pendent.info);
          } finally {
            feinaVeu = null;
            pintaVeu();
          }
        }, 'si'),
      );
    } else if (t) {
      if (!clauVeu) {
        afegeix('<p class="ajuda">Posa la clau d’ElevenLabs a dalt, a «Abans de començar».</p>');
      } else {
        // La veu: la Núria, si hi és
        if (errVeus) afegeix(`<p class="tros-error" role="alert">${esc(errVeus)}</p>`);
        if (veus) {
          const fila = document.createElement('div');
          fila.className = 'veu-tria';
          fila.innerHTML = `<label for="veu-${sala}">Veu</label><select id="veu-${sala}" class="camp"></select>`;
          const sel = fila.querySelector('select');
          if (!triada) sel.append(new Option('Tria una veu…', ''));
          for (const x of veus) sel.append(new Option(x.nom, x.id, false, x.id === triada?.id));
          sel.addEventListener('change', () => {
            const x = veus.find((y) => y.id === sel.value);
            if (x) veuTriada.desa(x);
            pintaVeu();
          });
          caixaVeuPeu.append(fila);
          if (!veus.some(esNuria)) {
            afegeix(
              '<p class="bloc-nota">No trobo la Núria a les teves veus. A ElevenLabs: Voice Library → Núria → Add to my voices. Després toca «Torna a mirar les veus».</p>',
            );
          }
        }
        if (!veus && !errVeus) afegeix('<p class="ajuda">Mirant les teves veus d’ElevenLabs…</p>');
        if (errVeus || (veus && !veus.some(esNuria))) acc.append(boto('mira-veus', 'Torna a mirar les veus', miraVeus));
        if (triada) afegeix(`<p class="ajuda">Gasta uns ${credits(t).toLocaleString('ca')} crèdits d’ElevenLabs.</p>`);
        if (!v) {
          acc.prepend(boto('fes-veu', 'Fes la veu en off', fesLaVeu, 'si', !triada));
        } else {
          const refes = document.createElement('button');
          refes.type = 'button';
          refes.className = `accio${desfasada ? ' accio-si' : ''}`;
          refes.dataset.accio = 'refes-veu';
          refes.textContent = 'Torna a fer la veu';
          refes.disabled = !triada;
          confirma(refes, () => `Segur? Gasta uns ${credits(t).toLocaleString('ca')} crèdits. Toca un altre cop`, fesLaVeu);
          acc.prepend(refes);
        }
      }
    } else if (v) {
      afegeix('<p class="ajuda">Per tornar a fer la veu, dona el text sencer per bo.</p>');
    }
    if (t || v) acc.append(boto('puja-veu', v ? 'Puja un altre àudio' : 'Puja un àudio', () => fitxer.click()));
    if (acc.children.length) caixaVeuPeu.append(acc);
  }

  // ---- Accions sobre els trossos ----
  const trossosAlText = () =>
    Object.entries(fragments())
      .filter(([, f]) => f.estat === 'si')
      .sort(([, a], [, b]) => (a.o || 0) - (b.o || 0));
  const darrerOrdre = () => Math.max(0, ...trossosAlText().map(([, f]) => f.o || 0));

  let focusDesitjat = null;
  const accions = {
    entra: (uid, f) =>
      update(lloc(`text/fragments/${uid}`), { estat: 'si', o: f.era === 'si' ? f.o : darrerOrdre() + 1, era: null }),
    treu: (uid) => update(lloc(`text/fragments/${uid}`), { estat: 'no', era: null }),
    recupera: (uid) => update(lloc(`text/fragments/${uid}`), { estat: 'si', o: darrerOrdre() + 1, era: null }),
    altre: (uid) => escriuTros(uid, { forcat: true }),
    mou: (uid, pas) => {
      const llista = trossosAlText();
      const i = llista.findIndex(([k]) => k === uid);
      const j = i + pas;
      if (i < 0 || j < 0 || j >= llista.length) return;
      const [ka, fa] = llista[i];
      const [kb, fb] = llista[j];
      // Si dos trossos tenen el mateix ordre, se'ls en dona un de nou a tots.
      if ((fa.o || 0) === (fb.o || 0)) {
        const canvis = {};
        llista.forEach(([k], n) => (canvis[`text/fragments/${k}/o`] = n + 1));
        canvis[`text/fragments/${ka}/o`] = j + 1;
        canvis[`text/fragments/${kb}/o`] = i + 1;
        focusDesitjat = { clau: uid, accio: pas < 0 ? 'puja' : 'baixa' };
        return update(ref(db, base), canvis);
      }
      focusDesitjat = { clau: uid, accio: pas < 0 ? 'puja' : 'baixa' };
      return update(ref(db, base), {
        [`text/fragments/${ka}/o`]: fb.o,
        [`text/fragments/${kb}/o`]: fa.o,
      });
    },
    desaText: (cami, t) => update(lloc(cami), { text: t.trim() }),
  };

  // ---- Pintar ----
  const llistaRevisio = $('.llista-revisio');
  const llistaText = $('.llista-text');
  const llistaReserva = $('.llista-reserva');

  function pinta() {
    const frags = fragments();
    const totes = Object.values(respostes);
    const acabades = totes.filter((r) => r?.fet).length;
    const perRevisar = Object.entries(frags)
      .filter(([, f]) => ['escrivint', 'nou', 'error'].includes(f.estat))
      .sort(([, a], [, b]) => (a.o || 0) - (b.o || 0));
    const alText = trossosAlText();
    const reserva = Object.entries(frags)
      .filter(([, f]) => f.estat === 'no')
      .sort(([, a], [, b]) => (a.o || 0) - (b.o || 0));

    // Les preguntes
    if (!botoObre.dataset.confirmant) botoObre.textContent = obert ? 'Tanca les preguntes' : 'Obre les preguntes';
    botoObre.classList.toggle('principal', !obert);
    botoObre.classList.toggle('secundari', obert);
    arrel.dataset.obert = obert ? 'si' : 'no';
    const escrivint = totes.length - acabades;
    $('.escriptura-compte').textContent = totes.length
      ? `${acabades} ${acabades === 1 ? 'ha acabat' : 'han acabat'}${obert && escrivint ? ` · ${escrivint} responent` : ''}`
      : obert
        ? 'Encara no ha entrat ningú'
        : '';
    $('.escriptura-ajuda').textContent = obert
      ? 'El codi surt a la pantalla gran. Quan tothom hagi acabat, tanca-les.'
      : totes.length
        ? 'Tancades. Si algú no havia acabat, la IA fa el tros amb el que hagi respost.'
        : 'Quan les obris, el codi sortirà a la pantalla gran.';

    // Per revisar
    $('.buit-revisio').hidden = perRevisar.length > 0;
    $('.buit-revisio').textContent = clau
      ? 'Quan algú acabi de respondre, el seu tros sortirà aquí.'
      : 'Posa la clau de Claude a dalt perquè la IA pugui escriure els trossos.';
    reconcilia(llistaRevisio, perRevisar, (k, f) => targeta(k, f, 'revisio'));
    reconcilia(llistaText, alText, (k, f, i) => targeta(k, f, 'text', i, alText.length));
    reconcilia(llistaReserva, reserva, (k, f) => targeta(k, f, 'reserva'));
    $('.buit-text').hidden = alText.length > 0;
    $('.reserva-compte').textContent = reserva.length ? `(${reserva.length})` : '';
    $('.reserva').hidden = !reserva.length;

    pintaBloc('inici', text.inici);
    pintaBloc('final', text.final, totes.map((r) => respostaDelFinal(r?.r)).filter(Boolean).length);

    pintaSencer();
    pintaVeu();

    // Durada: la de la veu si ja està feta amb el text d'ara; si no, la del text sencer; si no, la suma dels trossos.
    const sencer = text.sencer?.text;
    const veuReal = text.veu?.durada && !veuDesfasada() ? text.veu.durada : null;
    const llista = [text.inici?.text, ...alText.map(([, f]) => f.text), text.final?.text].filter(Boolean);
    const total =
      veuReal ?? (sencer ? segons(sencer) : llista.reduce((s, t) => s + segons(t), 0) + Math.max(0, llista.length - 1) * PAUSA);
    const sobra = total > MAXIM;
    $('.durada').dataset.sobra = sobra ? 'si' : 'no';
    $('.durada-text').innerHTML = veuReal || sencer || llista.length
      ? `${veuReal ? 'La veu ' : sencer ? 'Text sencer ' : ''}<strong>${veuReal ? '' : '≈ '}${mmss(total)}</strong> de ${mmss(MAXIM)}${
          sobra ? ` · sobren ${mmss(total - MAXIM)}: ${sencer ? 'demana’l més curt' : 'treu algun tros'}` : ''
        }`
      : `El text sencer: màxim ${mmss(MAXIM)}`;
    $('.durada-barra span').style.width = `${Math.min(100, (total / MAXIM) * 100)}%`;

    $('.estat-general').textContent = [
      totes.length ? `${totes.length} ${totes.length === 1 ? 'resposta' : 'respostes'}` : 'Cap resposta',
      `${alText.length} ${alText.length === 1 ? 'tros' : 'trossos'} al text`,
    ].join(' · ');

    // Després de moure un tros, el focus es queda als seus botons (si el de pujar ja no es pot, al de baixar).
    if (focusDesitjat) {
      const card = arrel.querySelector(`.llista-text [data-clau="${focusDesitjat.clau}"]`);
      const b = [focusDesitjat.accio, focusDesitjat.accio === 'puja' ? 'baixa' : 'puja']
        .map((a) => card?.querySelector(`[data-accio="${a}"]`))
        .find((x) => x && !x.disabled);
      if (b) {
        b.focus();
        focusDesitjat = null;
      }
    }
  }

  // Llistes que reaprofiten les targetes: així no es perd el que s'està editant.
  function reconcilia(llista, entrades, crea) {
    const existents = new Map([...llista.children].map((el) => [el.dataset.clau, el]));
    const claus = new Set(entrades.map(([k]) => k));
    for (const [k, el] of existents) if (!claus.has(k)) el.remove();
    let anterior = null;
    entrades.forEach(([k, f], i) => {
      let el = existents.get(k);
      const desitjat = crea(k, f, i);
      if (!el) el = desitjat;
      else if (el.dataset.firma !== desitjat.dataset.firma && !el.querySelector('.editor:not([hidden])')) {
        el.replaceWith(desitjat);
        el = desitjat;
      }
      const posicio = anterior ? anterior.nextElementSibling : llista.firstElementChild;
      if (el !== posicio) llista.insertBefore(el, posicio);
      anterior = el;
    });
  }

  function targeta(uid, f, on, i = 0, n = 0) {
    const li = document.createElement('li');
    li.className = `tros tros-a-${on}`;
    li.dataset.clau = uid;
    li.dataset.estat = f.estat;
    li.dataset.firma = JSON.stringify([on, f.estat, f.text, f.err, i, n, Boolean(clau)]);

    if (f.estat === 'escrivint') {
      li.innerHTML = `<p class="tros-estat escrivint"><span class="llumeta" aria-hidden="true"></span>La IA l’està escrivint…</p>`;
      return li;
    }
    const durada = f.text ? `<span class="tros-durada">≈ ${Math.round(segons(f.text))} s</span>` : '';
    const capcalera = on === 'text' ? `<p class="tros-num">${i + 1}${durada}</p>` : durada ? `<p class="tros-num">${durada}</p>` : '';
    li.innerHTML = `
      ${capcalera}
      ${f.text ? '<p class="tros-text"></p>' : ''}
      ${f.estat === 'error' ? '<p class="tros-error" role="alert"></p>' : ''}
      ${editor()}
      <div class="tros-accions"></div>
      ${on !== 'text' ? fontsDe(uid) : ''}`;
    if (f.text) li.querySelector('.tros-text').textContent = f.text;
    if (f.estat === 'error') li.querySelector('.tros-error').textContent = f.err || 'No s’ha pogut escriure.';
    const acc = li.querySelector('.tros-accions');
    const sense = !clau;

    if (on === 'revisio') {
      if (f.estat === 'nou') {
        acc.append(
          boto('entra', 'Entra', () => accions.entra(uid, f), 'si'),
          boto('treu', 'Treu', () => accions.treu(uid)),
          boto('altre', 'Un altre', () => accions.altre(uid), '', sense),
        );
      } else {
        acc.append(
          boto('altre', 'Torna-ho a provar', () => accions.altre(uid), '', sense),
          boto('treu', 'Treu', () => accions.treu(uid)),
        );
      }
    } else if (on === 'text') {
      acc.classList.add('compactes');
      acc.append(
        boto('puja', 'Puja', () => accions.mou(uid, -1), '', i === 0, true),
        boto('baixa', 'Baixa', () => accions.mou(uid, 1), '', i === n - 1, true),
        boto('edita', 'Edita', () => obreEditor(li, f.text, (t) => accions.desaText(`text/fragments/${uid}`, t)), '', false, true),
        boto('altre', 'Un altre', () => accions.altre(uid), '', sense, true),
        boto('treu', 'Treu', () => accions.treu(uid), '', false, true),
      );
    } else {
      acc.append(boto('recupera', 'Torna’l al text', () => accions.recupera(uid)));
    }
    return li;
  }

  // Les respostes d'on surt el tros, per si en Pol el vol arreglar.
  function fontsDe(uid) {
    const r = respostesDelTros(respostes[uid]?.r);
    if (!r.length) return '';
    return `<details class="tros-fonts"><summary>Respostes</summary>${r
      .map((x) => {
        const [p, ...resp] = x.split('\n');
        return `<p><span>${esc(p)}</span>${esc(resp.join(' '))}</p>`;
      })
      .join('')}</details>`;
  }

  function pintaBloc(quin, b, nFinal = 0) {
    const caixa = arrel.querySelector(`[data-bloc="${quin}"]`);
    if (caixa.querySelector('.editor:not([hidden])')) return;
    const firma = JSON.stringify([b, nFinal, Boolean(clau), Boolean(text.context)]);
    if (caixa.dataset.firma === firma) return;
    caixa.dataset.firma = firma;
    const etiqueta = quin === 'inici' ? 'Inici' : 'Final';
    const escrivint = b?.estat === 'escrivint' && ara() - (b.t || 0) < ENCALLAT;
    caixa.innerHTML = `
      <p class="bloc-etiqueta">${etiqueta}${b?.text ? ` <span class="tros-durada">≈ ${Math.round(segons(b.text))} s</span>` : ''}</p>
      ${b?.text ? '<p class="tros-text"></p>' : `<p class="bloc-buit"></p>`}
      ${escrivint ? '<p class="tros-estat escrivint"><span class="llumeta" aria-hidden="true"></span>La IA l’està escrivint…</p>' : ''}
      ${b?.estat === 'error' ? '<p class="tros-error" role="alert"></p>' : ''}
      ${editor()}
      <div class="tros-accions"></div>`;
    if (b?.text) caixa.querySelector('.tros-text').textContent = b.text;
    if (b?.estat === 'error') caixa.querySelector('.tros-error').textContent = b.err || 'No s’ha pogut escriure.';
    const buit = caixa.querySelector('.bloc-buit');
    if (buit) {
      buit.textContent =
        quin === 'inici'
          ? text.context
            ? 'Comença amb «Al desembre a l’escola…». La IA el pot escriure amb les bromes del claustre.'
            : 'Comença amb «Al desembre a l’escola…». Posa abans les bromes del claustre, a dalt.'
          : nFinal
            ? `Es fa amb les respostes de «per què tornes el dilluns». Ara n’hi ha ${nFinal}.`
            : 'Es fa amb les respostes de «per què tornes el dilluns». Encara no n’hi ha cap.';
    }
    const acc = caixa.querySelector('.tros-accions');
    const desa = (t) => accions.desaText(`text/${quin}`, t);
    if (escrivint) return;
    if (b?.text) {
      if (quin === 'final' && b.n != null && nFinal > b.n) {
        const nota = document.createElement('p');
        nota.className = 'bloc-nota';
        nota.textContent = `Hi ha ${nFinal - b.n} ${nFinal - b.n === 1 ? 'resposta nova' : 'respostes noves'}. Torna’l a escriure per incloure-les.`;
        caixa.insertBefore(nota, acc);
      }
      acc.append(
        boto('altre', 'Un altre', () => escriuBloc(quin), '', !clau),
        boto('edita', 'Edita', () => obreEditor(caixa, b.text, desa)),
      );
    } else {
      acc.append(
        boto('escriu', quin === 'inici' ? 'Escriu-lo amb la IA' : 'Escriu el final', () => escriuBloc(quin), 'si', !clau || (quin === 'final' && !nFinal)),
      );
      if (quin === 'inici') acc.append(boto('edita', 'Escriu-lo tu', () => obreEditor(caixa, 'Al desembre a l’escola… ', desa)));
    }
  }

  function obreEditor(caixa, valor, desa) {
    const ed = caixa.querySelector('.editor');
    const area = ed.querySelector('textarea');
    const visibles = caixa.querySelectorAll('.tros-text, .tros-accions, .bloc-buit, .sencer-demana');
    visibles.forEach((e) => (e.hidden = true));
    ed.hidden = false;
    area.value = valor;
    ajustaAlcada(area);
    area.focus();
    area.setSelectionRange(area.value.length, area.value.length);
    const tanca = () => {
      ed.hidden = true;
      visibles.forEach((e) => (e.hidden = false));
      delete caixa.dataset.firma;
      pinta();
    };
    ed.querySelector('[data-accio="desa"]').onclick = async () => {
      const t = area.value.trim();
      if (t) await desa(t).catch((err) => console.warn('[text] desa', err));
      tanca();
    };
    ed.querySelector('[data-accio="cancel"]').onclick = tanca;
    area.oninput = () => ajustaAlcada(area);
  }

  pinta();
  miraVeus();
  return { pinta };
}

// ---- Petites peces ----

function editor() {
  return `<div class="editor" hidden>
    <label><span class="visualment-amagat">Text del tros</span><textarea class="camp" rows="4"></textarea></label>
    <div class="editor-botons">
      <button type="button" class="boto secundari" data-accio="desa">Desa</button>
      <button type="button" class="boto discret" data-accio="cancel">Cancel·la</button>
    </div>
  </div>`;
}

function boto(nom, etiqueta, fer, tipus = '', desactivat = false, nomesIcona = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `accio${tipus ? ` accio-${tipus}` : ''}${nomesIcona ? ' accio-icona' : ''}`;
  b.dataset.accio = nom;
  b.disabled = desactivat;
  b.innerHTML = `${icona(nom === 'recupera' ? 'recupera' : nom)}${nomesIcona ? '' : `<span>${etiqueta}</span>`}`;
  if (nomesIcona) {
    b.setAttribute('aria-label', etiqueta);
    b.title = etiqueta;
  }
  b.addEventListener('click', async () => {
    if (b.disabled) return;
    b.disabled = true;
    try {
      await fer();
    } catch (err) {
      console.warn('[text]', err);
    } finally {
      if (b.isConnected) b.disabled = desactivat;
    }
  });
  return b;
}

// Les ordres delicades demanen un segon toc.
function confirma(boto, textConfirma, accio) {
  let t;
  let original = '';
  boto.addEventListener('click', () => {
    const demana = textConfirma();
    if (demana && !boto.dataset.confirmant) {
      original = boto.textContent;
      boto.dataset.confirmant = '1';
      boto.textContent = demana;
      t = setTimeout(() => {
        delete boto.dataset.confirmant;
        boto.textContent = original;
      }, 3000);
      return;
    }
    clearTimeout(t);
    if (boto.dataset.confirmant) {
      delete boto.dataset.confirmant;
      boto.textContent = original;
    }
    accio();
  });
}

function ajustaAlcada(c) {
  c.style.height = 'auto';
  c.style.height = `${c.scrollHeight + 2}px`;
}

function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return String(h >>> 0);
}

const mmss = (s) => {
  const t = Math.round(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

function esc(t) {
  return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
