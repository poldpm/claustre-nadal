// El mòbil de cada mestre del públic: negre, s'encén quan comença la veu,
// s'apaga quan la mestra n'agafa la llum, i s'apaga del tot al final.

import { creaLlum } from './llum.js';
import { APAGAT_FINAL } from './canal.js';

export function muntaMobil(arrel, { canal, persona = null }) {
  arrel.classList.add('mobil');

  // La llum de debò (WebGL). Si el mòbil no en té, una de recanvi feta amb CSS.
  const llum = creaLlum(arrel);
  if (!llum) {
    arrel.classList.add('sense-gl');
    arrel.innerHTML = '<div class="llum" aria-hidden="true"></div>';
    arrel.querySelector('.llum').style.setProperty('--fase', `${(-Math.random() * 4).toFixed(2)}s`);
  }

  let actual = null;
  let rellotge;

  canal.escolta((e) => {
    const agafada = persona && e.agafades.some((a) => a.id === persona);
    let vol = 'apagat';
    if (e.fase === 'llums') vol = agafada ? 'agafada' : 'encesa';
    if (e.fase === 'final') vol = 'final';
    if (vol === actual) return;

    // Retards perquè no s'encenguin tots alhora, com un cel que s'omple d'estrelles.
    // Al final comencen a apagar-se escalonats, però tots arriben al negre en el mateix moment
    // (APAGAT_FINAL després d'arribar l'ordre), i just aleshores la pantalla comença ESCORIAL.
    let retard = 0;
    let durada;
    if (actual !== null) {
      if (vol === 'encesa' && actual === 'apagat') retard = Math.random() * 4500;
      if (vol === 'final') {
        retard = Math.random() * 600;
        durada = APAGAT_FINAL - retard;
      }
    }
    actual = vol;
    clearTimeout(rellotge);
    rellotge = setTimeout(() => {
      if (durada) arrel.style.setProperty('--fosa', `${durada}ms`);
      arrel.dataset.llum = vol;
      llum?.posa(vol, { durada });
    }, retard);
  });
}
