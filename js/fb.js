// Connexió amb el Firebase personal d'en Pol (projecte «claustre-nadal», base de dades a Bèlgica).
//
// Aquesta configuració no és cap secret: Firebase la fa pública per disseny i
// qualsevol web que el fa servir la porta a dins. El que protegeix les dades són
// les regles de la base de dades (database.rules.json).

import {
  initializeApp,
  getDatabase,
  connectDatabaseEmulator,
  initializeAuth,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  onAuthStateChanged,
} from '../vendor/firebase.mjs';

const config = {
  apiKey: 'AIzaSyCfZ_a75n0DWkfa6MFhLYfzq6Rk1HTM8H0',
  authDomain: 'claustre-nadal.firebaseapp.com',
  databaseURL: 'https://claustre-nadal-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'claustre-nadal',
  storageBucket: 'claustre-nadal.firebasestorage.app',
  messagingSenderId: '905008520253',
  appId: '1:905008520253:web:b0338b63969b64e3b01e54',
};

const params = new URLSearchParams(location.search);

// Només a l'ordinador de proves (localhost amb ?emulador) es fa servir un Firebase simulat.
const ambEmulador =
  params.has('emulador') && ['localhost', '127.0.0.1'].includes(location.hostname);

const app = initializeApp(config);
export const db = getDatabase(app);
if (ambEmulador) connectDatabaseEmulator(db, location.hostname, 9000);

// La sala permet fer proves sense tocar la del dia (?sala=proves). Per defecte, la de debò.
export const sala = netejaId(params.get('sala')) || 'claustre-nadal';

export function netejaId(text) {
  return (text || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
}

// Afegeix ?emulador i ?sala a un enllaç intern, si la pàgina actual els porta.
export function enllac(pagina, extra = {}) {
  const url = new URL(pagina, location.href);
  for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v);
  if (sala !== 'claustre-nadal') url.searchParams.set('sala', sala);
  if (ambEmulador) url.searchParams.set('emulador', '1');
  return url.href;
}

// L'autenticació es prepara un sol cop per pàgina.
// Els mòbils del públic no carreguen res de Google: només una sessió anònima.
let auth = null;
export function preparaAuth({ ambGoogle = false } = {}) {
  if (auth) return auth;
  auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence],
    ...(ambGoogle ? { popupRedirectResolver: browserPopupRedirectResolver } : {}),
  });
  if (ambEmulador) connectAuthEmulator(auth, `http://${location.hostname}:9099`, { disableWarnings: true });
  return auth;
}

// Espera que Firebase sàpiga si ja hi ha algú connectat en aquest aparell.
export function usuariActual(a) {
  return new Promise((resolve) => {
    const atura = onAuthStateChanged(a, (u) => {
      atura();
      resolve(u);
    });
  });
}
