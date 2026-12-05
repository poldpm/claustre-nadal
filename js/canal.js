// Canal de sincronització entre la pantalla, el comandament i els mòbils.
//
// Tot el que passa es guarda en un sol «estat»:
//   fase:     'espera' (tot fosc) · 'llums' (mòbils encesos) · 'final' (ESCORIAL)
//   agafades: llista ordenada de llums agafades
//             { id: persona o null, k: clau única, en: 'ma' | 'pantalla', a: rev en què es va agafar,
//               p: rev en què va arribar a la pantalla }
//             Quan en Pol toca el nom, el mòbil s'apaga i la llum queda «a la mà» de la mestra.
//             Quan la mestra toca la pantalla, en Pol ho confirma i la llum hi apareix.
//   rev:      número de versió, puja a cada canvi
//
// Modes:
//   'memoria' → tot dins d'una mateixa pàgina (el simulador)
//   'local'   → pestanyes del mateix navegador (proves a l'ordinador)
//   'firebase'→ el dia del claustre, entre aparells diferents (canal-firebase.js)

export const estatInicial = () => ({ fase: 'espera', rev: 0, agafades: [] });

// Quan arriba l'ordre del final, tots els mòbils són negres al cap d'aquest temps (ms),
// i just aleshores la pantalla comença ESCORIAL.
export const APAGAT_FINAL = 1900;

export function creaCanal({ mode = 'local', sala = 'claustre-nadal' } = {}) {
  if (mode === 'memoria') return canalMemoria();
  if (mode === 'local') return canalLocal(sala);
  throw new Error(`Mode de canal desconegut: ${mode}`);
}

function canalMemoria() {
  let estat = estatInicial();
  const oients = new Set();
  return {
    estat: () => estat,
    escolta(fn) {
      oients.add(fn);
      fn(estat);
      return () => oients.delete(fn);
    },
    canvia(fn) {
      const nou = fn(structuredClone(estat));
      if (!nou) return;
      nou.rev = estat.rev + 1;
      estat = nou;
      oients.forEach((o) => o(estat));
    },
  };
}

function canalLocal(sala) {
  const clau = `llums:${sala}`;
  const bc = 'BroadcastChannel' in window ? new BroadcastChannel(clau) : null;
  const llegeix = () => {
    try {
      return JSON.parse(localStorage.getItem(clau)) || null;
    } catch {
      return null;
    }
  };
  let estat = llegeix() || estatInicial();
  const oients = new Set();
  const avisa = () => oients.forEach((o) => o(estat));
  const rep = (nou) => {
    if (nou && nou.rev > estat.rev) {
      estat = nou;
      avisa();
    }
  };
  if (bc) bc.onmessage = (e) => rep(e.data);
  window.addEventListener('storage', (e) => {
    if (e.key === clau) rep(llegeix());
  });
  return {
    estat: () => estat,
    escolta(fn) {
      oients.add(fn);
      fn(estat);
      return () => oients.delete(fn);
    },
    canvia(fn) {
      const base = llegeix() || estat;
      const actual = base.rev >= estat.rev ? base : estat;
      const nou = fn(structuredClone(actual));
      if (!nou) return;
      nou.rev = actual.rev + 1;
      estat = nou;
      localStorage.setItem(clau, JSON.stringify(estat));
      if (bc) bc.postMessage(estat);
      avisa();
    },
  };
}

const clauNova = () => Math.random().toString(36).slice(2, 10);

// L'última cosa que s'ha fet, per poder-la desfer: agafar una llum o portar-la a la pantalla.
export function darreraAccio(agafades) {
  let millor = null;
  for (const a of agafades) {
    if (!millor || a.a > millor.rev) millor = { llum: a, tipus: 'agafa', rev: a.a };
    if (a.en === 'pantalla' && a.p > millor.rev) millor = { llum: a, tipus: 'arriba', rev: a.p };
  }
  return millor;
}

// Les úniques ordres que existeixen. Les fa servir el comandament.
// Si una ordre no canvia res, torna null i no s'envia.
export const ordres = {
  encen: (canal) =>
    canal.canvia((e) => (e.fase === 'espera' ? { ...e, fase: 'llums' } : null)),
  // En Pol toca el nom: el mòbil s'apaga i la llum queda a la mà de la mestra.
  agafa: (canal, id) =>
    canal.canvia((e) => {
      if (e.fase !== 'llums') return null;
      if (id && e.agafades.some((a) => a.id === id)) return null;
      const nova = { id: id || null, k: clauNova(), en: 'ma', a: e.rev + 1 };
      return { ...e, agafades: [...e.agafades, nova] };
    }),
  // La mestra toca la pantalla: la llum hi apareix.
  arriba: (canal, k) =>
    canal.canvia((e) => {
      if (e.fase !== 'llums') return null;
      const i = e.agafades.findIndex((a) => a.k === k && a.en === 'ma');
      if (i < 0) return null;
      const agafades = e.agafades.slice();
      agafades[i] = { ...agafades[i], en: 'pantalla', p: e.rev + 1 };
      return { ...e, agafades };
    }),
  // Desfà l'última cosa: si la llum ja era a la pantalla, torna a la mà; si era a la mà, torna al mòbil.
  desfes: (canal) =>
    canal.canvia((e) => {
      if (e.fase !== 'llums') return null;
      const d = darreraAccio(e.agafades);
      if (!d) return null;
      if (d.tipus === 'arriba') {
        const { p, ...resta } = d.llum;
        return {
          ...e,
          agafades: e.agafades.map((a) => (a.k === d.llum.k ? { ...resta, en: 'ma' } : a)),
        };
      }
      return { ...e, agafades: e.agafades.filter((a) => a.k !== d.llum.k) };
    }),
  final: (canal) =>
    canal.canvia((e) => (e.fase === 'llums' ? { ...e, fase: 'final' } : null)),
  reinicia: (canal) => canal.canvia(() => ({ fase: 'espera', agafades: [] })),
};
