// A la pantalla gran: mentre les preguntes estan obertes (i abans d'encendre els mòbils),
// hi surt el codi QR de l'app d'escriure i quanta gent ja ha acabat.

import { ref, onValue } from '../vendor/firebase.mjs';
import { db } from './fb.js';
import qrcode from '../vendor/qrcode.mjs';

export function muntaCodiEscriure(arrel, { sala, canal, url }) {
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();

  const capa = document.createElement('section');
  capa.className = 'codi-escriure';
  capa.setAttribute('aria-label', 'Codi per respondre les preguntes');
  capa.innerHTML = `
    <div class="codi-caixa">
      <div class="codi-qr">${qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div>
      <div class="codi-text">
        <span class="codi-llum" aria-hidden="true"></span>
        <h1>Al desembre a l’escola…</h1>
        <p>Escaneja el codi i respon. Totes les preguntes es poden saltar.</p>
        <p class="codi-compte" aria-live="polite"></p>
      </div>
    </div>`;
  capa.querySelector('svg').setAttribute('role', 'img');
  capa.querySelector('svg').setAttribute('aria-label', 'Codi QR de les preguntes');
  arrel.append(capa);

  let obert = false;
  let fase = 'espera';
  const pinta = () => capa.classList.toggle('visible', obert && fase === 'espera');

  onValue(ref(db, `sales/${sala}/escriure/obert`), (s) => {
    obert = s.val() === true;
    pinta();
  });
  canal.escolta((e) => {
    fase = e.fase;
    pinta();
  });
  onValue(
    ref(db, `sales/${sala}/respostes`),
    (s) => {
      const n = Object.values(s.val() || {}).filter((r) => r?.fet).length;
      capa.querySelector('.codi-compte').textContent = n ? (n === 1 ? '1 ja ha acabat' : `${n} ja han acabat`) : '';
    },
    (err) => console.warn('[pantalla] respostes', err),
  );
}
