// Canal de sincronització entre la pantalla, el comandament i els mòbils.
//
// Tot el que passa es guarda en un sol «estat»:
//   fase:     'espera' (tot fosc) · 'llums' (mòbils encesos) · 'final' (ESCORIAL)
//   agafades: llista ordenada de llums agafades { id: persona o null, k: clau única }
//   rev:      número de versió, puja a cada canvi
//
// Modes:
//   'memoria' → tot dins d'una mateixa pàgina (el simulador)
//   'local'   → pestanyes del mateix navegador (proves a l'ordinador)
//   'firebase'→ el dia del claustre, entre aparells diferents (pendent de connectar)

export const estatInicial = () => ({ fase: 'espera', rev: 0, agafades: [] });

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

// Les úniques ordres que existeixen. Les fa servir el comandament.
// Si una ordre no canvia res, torna null i no s'envia.
export const ordres = {
  encen: (canal) =>
    canal.canvia((e) => (e.fase === 'espera' ? { ...e, fase: 'llums' } : null)),
  agafa: (canal, id) =>
    canal.canvia((e) => {
      if (e.fase !== 'llums') return null;
      if (id && e.agafades.some((a) => a.id === id)) return null;
      return { ...e, agafades: [...e.agafades, { id: id || null, k: clauNova() }] };
    }),
  desfes: (canal) =>
    canal.canvia((e) =>
      e.fase === 'llums' && e.agafades.length
        ? { ...e, agafades: e.agafades.slice(0, -1) }
        : null,
    ),
  final: (canal) =>
    canal.canvia((e) => (e.fase === 'llums' ? { ...e, fase: 'final' } : null)),
  reinicia: (canal) => canal.canvia(() => ({ fase: 'espera', agafades: [] })),
};
