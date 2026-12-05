// Canal de sincronització per Firebase: el que es fa servir el dia del claustre,
// entre la pantalla, el comandament i els mòbils, cadascun en un aparell diferent.
//
// Té la mateixa forma que els canals de canal.js (estat, escolta, canvia), més:
//   connexio(fn) → avisa quan l'aparell es connecta o es desconnecta
//   errors(fn)   → avisa si Firebase rebutja alguna cosa (permisos, regles…)
//
// Dades a la base:
//   sales/<sala>/estat       { fase, rev, agafades }      la llegeix tothom, l'escriu en Pol
//   sales/<sala>/persones    { <id>: { id, nom, curt, o } }  només la llegeix en Pol
//   sales/<sala>/presencia   <usuari>/<connexió>: { tipus, p, t }   qui està connectat

import {
  ref,
  onValue,
  runTransaction,
  set,
  get,
  onDisconnect,
  serverTimestamp,
} from '../vendor/firebase.mjs';
import { db } from './fb.js';
import { estatInicial } from './canal.js';

const FASES = ['espera', 'llums', 'final'];

// Firebase guarda les llistes com a objectes i esborra les buides: aquí es torna a la forma de sempre.
export function normalitza(v) {
  if (!v || typeof v !== 'object') return estatInicial();
  const llista = v.agafades && typeof v.agafades === 'object' ? Object.values(v.agafades) : [];
  return {
    fase: FASES.includes(v.fase) ? v.fase : 'espera',
    rev: Number.isFinite(v.rev) ? v.rev : 0,
    agafades: llista
      .filter((a) => a && typeof a.k === 'string')
      .map((a) => {
        const llum = {
          id: typeof a.id === 'string' ? a.id : null,
          k: a.k,
          en: a.en === 'ma' ? 'ma' : 'pantalla',
          a: Number.isFinite(a.a) ? a.a : 0,
        };
        if (llum.en === 'pantalla') llum.p = Number.isFinite(a.p) ? a.p : llum.a;
        return llum;
      }),
  };
}

const perGuardar = (e) => ({
  fase: e.fase,
  rev: e.rev,
  agafades: e.agafades.map((a) => ({
    ...(a.id ? { id: a.id } : {}),
    k: a.k,
    en: a.en,
    a: a.a,
    ...(a.en === 'pantalla' ? { p: a.p } : {}),
  })),
});

export function creaCanalFirebase({ sala }) {
  const refEstat = ref(db, `sales/${sala}/estat`);
  let estat = estatInicial();
  let arribat = false;
  const oients = new Set();
  const oientsError = new Set();
  const avisaError = (err) => {
    console.warn('[llums]', err);
    oientsError.forEach((o) => o(err));
  };

  onValue(
    refEstat,
    (snap) => {
      estat = normalitza(snap.val());
      arribat = true;
      oients.forEach((o) => o(estat));
    },
    avisaError,
  );

  return {
    estat: () => estat,
    // A diferència dels altres canals, no avisa fins que arriba l'estat de debò:
    // així la pantalla sap distingir «m'acabo d'obrir» de «acaba de passar».
    escolta(fn) {
      oients.add(fn);
      if (arribat) fn(estat);
      return () => oients.delete(fn);
    },
    // Transacció: si dos aparells toquen alhora, Firebase les posa en fila i no es perd cap canvi.
    canvia(fn) {
      return runTransaction(refEstat, (actual) => {
        const e = normalitza(actual);
        const nou = fn(structuredClone(e));
        if (!nou) return undefined; // no canvia res: no s'envia
        return perGuardar({ ...nou, rev: e.rev + 1 });
      }).catch(avisaError);
    },
    connexio(fn) {
      return onValue(ref(db, '.info/connected'), (s) => fn(s.val() === true));
    },
    errors(fn) {
      oientsError.add(fn);
      return () => oientsError.delete(fn);
    },
  };
}

// Cada aparell diu que hi és. Quan es desconnecta, Firebase l'esborra sol.
export function anunciaPresencia({ sala, uid, tipus, persona = null }) {
  const connexio = Math.random().toString(36).slice(2, 12);
  const r = ref(db, `sales/${sala}/presencia/${uid}/${connexio}`);
  onValue(ref(db, '.info/connected'), async (s) => {
    if (s.val() !== true) return;
    try {
      await onDisconnect(r).remove();
      await set(r, { tipus, ...(persona ? { p: persona } : {}), t: serverTimestamp() });
    } catch (err) {
      console.warn('[llums] presència', err);
    }
  });
}

// Per al comandament: quants mòbils hi ha i si la pantalla està connectada.
export function escoltaPresencia(sala, fn, enError) {
  return onValue(
    ref(db, `sales/${sala}/presencia`),
    (snap) => {
      const v = snap.val() || {};
      const persones = new Set();
      let sensePersona = 0;
      let pantalles = 0;
      for (const connexions of Object.values(v)) {
        for (const c of Object.values(connexions || {})) {
          if (c?.tipus === 'pantalla') pantalles++;
          else if (c?.tipus === 'mobil') c.p ? persones.add(c.p) : sensePersona++;
        }
      }
      fn({ pantalla: pantalles > 0, mobils: persones.size + sensePersona, persones });
    },
    enError,
  );
}

// Els noms de tot el claustre. Si encara no se n'ha desat cap, es fan servir els de prova.
// Si no es poden llegir, es torna a provar uns quants cops abans de rendir-s'hi.
export async function llegeixPersones(sala, personesDemo) {
  for (let intent = 0; intent < 4; intent++) {
    try {
      const v = (await get(ref(db, `sales/${sala}/persones`))).val();
      const llista = (v ? Object.values(v) : []).filter(
        (p) => p && typeof p.id === 'string' && typeof p.nom === 'string' && p.nom.trim(),
      );
      if (llista.length) return { persones: llista, demo: false };
      break;
    } catch (err) {
      console.warn('[llums] persones', err);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  return { persones: personesDemo, demo: true };
}
