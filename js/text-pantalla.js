// A la pantalla gran: el text sencer, en gran, perquè el grup el llegeixi junt mentre l'edita.
// En Pol l'hi posa i l'hi treu des del panell (text/projecta). S'amaga sol quan comença l'espectacle.

import { ref, onValue } from '../vendor/firebase.mjs';
import { db } from './fb.js';
import { segons, mmss, MAXIM_SEGONS } from './util.js';

// Mides de lletra pensades per a una pantalla de 1080 px d'alçada; s'escalen a la de debò.
const MIDA_MAX = 64;
const MIDA_MIN = 18;

export function muntaTextPantalla(arrel, { sala, canal }) {
  const capa = document.createElement('section');
  capa.className = 'text-pantalla';
  capa.setAttribute('aria-label', 'El text sencer');
  capa.innerHTML = `
    <div class="tp-text"></div>
    <p class="tp-peu"></p>`;
  arrel.append(capa);
  const caixa = capa.querySelector('.tp-text');
  const peu = capa.querySelector('.tp-peu');

  let projecta = false;
  let sencer = null;
  let fase = 'espera';
  let pintat = null;

  const visible = () => projecta && Boolean(sencer?.text) && fase === 'espera';

  function pinta() {
    capa.classList.toggle('visible', visible());
    if (!sencer?.text) return;
    if (pintat !== sencer.text) {
      pintat = sencer.text;
      // Cada estrofa, un bloc; cada vers, una línia (si no hi cap, continua sagnat).
      caixa.replaceChildren(
        ...sencer.text
          .split(/\n\s*\n/)
          .map((e) => e.trim())
          .filter(Boolean)
          .map((estrofa) => {
            const p = document.createElement('p');
            p.className = 'tp-estrofa';
            for (const v of estrofa.split('\n')) {
              const s = document.createElement('span');
              s.className = 'tp-vers';
              s.textContent = v.trim();
              p.append(s);
            }
            return p;
          }),
      );
    }
    peu.textContent = `≈ ${mmss(segons(sencer.text))} de ${mmss(MAXIM_SEGONS)} · ${sencer.estat === 'bo' ? 'Validat' : 'Esborrany'}`;
    if (visible()) ajusta();
  }

  // La mida més gran amb què hi cap tot, en una, dues, tres o quatre columnes.
  function ajusta() {
    const escala = innerHeight / 1080;
    const min = Math.max(12, MIDA_MIN * escala);
    let millor = null;
    for (let cols = 1; cols <= 4; cols++) {
      caixa.style.columnCount = cols;
      let lo = min;
      let hi = MIDA_MAX * escala;
      if (!hiCap(lo)) continue;
      while (hi - lo > 0.5) {
        const mig = (lo + hi) / 2;
        if (hiCap(mig)) lo = mig;
        else hi = mig;
      }
      // Una columna més només val la pena si la lletra creix de debò.
      if (!millor || lo > millor.mida * 1.12) millor = { cols, mida: lo };
    }
    millor ||= { cols: 4, mida: min };
    caixa.style.columnCount = millor.cols;
    caixa.style.fontSize = `${millor.mida}px`;
  }
  function hiCap(mida) {
    caixa.style.fontSize = `${mida}px`;
    return caixa.scrollHeight <= caixa.clientHeight + 1 && caixa.scrollWidth <= caixa.clientWidth + 1;
  }

  onValue(
    ref(db, `sales/${sala}/text/projecta`),
    (s) => {
      projecta = s.val() === true;
      pinta();
    },
    (err) => console.warn('[pantalla] projecta', err),
  );
  onValue(
    ref(db, `sales/${sala}/text/sencer`),
    (s) => {
      sencer = s.val();
      pinta();
    },
    (err) => console.warn('[pantalla] text sencer', err),
  );
  canal.escolta((e) => {
    fase = e.fase;
    pinta();
  });
  addEventListener('resize', () => visible() && ajusta());
  document.fonts?.ready.then(() => visible() && ajusta());
}
