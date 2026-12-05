// La porta d'en Pol: el comandament i la pantalla només s'obren amb el seu compte de Google.
//
// El primer compte que hi entra després de posar les regles queda com a «compte de les llums».
// Des d'aleshores, cap altre compte pot controlar res.

import { ref, get, set, GoogleAuthProvider, signInWithPopup, signOut } from '../vendor/firebase.mjs';
import { db, preparaAuth, usuariActual } from './fb.js';

const ERRORS = {
  'auth/popup-blocked': "El navegador ha bloquejat la finestra de Google. Torna-ho a provar.",
  'auth/unauthorized-domain':
    'Falta autoritzar aquesta adreça a Firebase (Authentication → Settings → Authorized domains).',
  'auth/operation-not-allowed': "Falta activar l'entrada amb Google a Firebase (Authentication → Sign-in method).",
  'auth/network-request-failed': "No hi ha connexió a internet. Torna-ho a provar.",
};
const SILENCIOSOS = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled']);

export async function portaPol(arrel) {
  const auth = preparaAuth({ ambGoogle: true });

  const capa = document.createElement('div');
  capa.className = 'porta';
  capa.innerHTML = `
    <div class="porta-caixa">
      <span class="porta-llum" aria-hidden="true"></span>
      <h1 class="porta-titol">Llums</h1>
      <p class="porta-text" aria-live="polite">Un moment…</p>
      <button type="button" class="porta-boto" hidden></button>
      <p class="porta-error" role="alert"></p>
    </div>`;
  arrel.append(capa);
  const text = capa.querySelector('.porta-text');
  const boto = capa.querySelector('.porta-boto');
  const error = capa.querySelector('.porta-error');

  const mostra = (t, etiqueta = null, err = '') => {
    text.textContent = t;
    boto.hidden = !etiqueta;
    if (etiqueta) boto.textContent = etiqueta;
    error.textContent = err;
  };
  const toc = () =>
    new Promise((resolve) => boto.addEventListener('click', resolve, { once: true }));

  let usuari = await usuariActual(auth);
  let avis = '';

  for (;;) {
    if (usuari && !usuari.isAnonymous) {
      mostra('Comprovant el compte…');
      const resposta = await esDeLesLlums(usuari);
      if (resposta === 'si') {
        capa.remove();
        return usuari;
      }
      if (resposta === 'sense-regles') {
        mostra(
          'Firebase encara té les regles de fàbrica.',
          'Torna-ho a provar',
          'Enganxa les regles de database.rules.json a Realtime Database → Rules i torna-ho a provar.',
        );
        await toc();
        continue;
      }
      if (resposta === 'sense-connexio') {
        mostra('No hi ha connexió a internet.', 'Torna-ho a provar');
        await toc();
        continue;
      }
      mostra(
        `El compte ${usuari.email || ''} no és el de les llums. Entra amb el mateix compte de Google que la primera vegada.`,
        'Canvia de compte',
      );
      await toc();
      await signOut(auth);
      usuari = null;
      avis = '';
      continue;
    }

    mostra('Entra amb el teu compte de Google. Només tu podràs controlar les llums.', 'Entra amb Google', avis);
    await toc();
    try {
      const proveidor = new GoogleAuthProvider();
      proveidor.setCustomParameters({ prompt: 'select_account' });
      usuari = (await signInWithPopup(auth, proveidor)).user;
      avis = '';
    } catch (err) {
      avis = SILENCIOSOS.has(err?.code) ? '' : ERRORS[err?.code] || `No s'ha pogut entrar (${err?.code || err}).`;
    }
  }
}

async function esDeLesLlums(usuari) {
  const r = ref(db, `admins/${usuari.uid}`);
  try {
    if ((await get(r)).val() === true) return 'si';
  } catch (err) {
    // Llegir el propi compte sempre està permès: si es rebutja, és que no hi ha les regles.
    if (/permission/i.test(String(err?.code || err?.message))) return 'sense-regles';
    return 'sense-connexio';
  }
  try {
    await set(r, true); // només funciona si encara no hi ha cap compte de les llums
    return 'si';
  } catch {
    return 'no';
  }
}
