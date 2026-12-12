// La veu en off, d'aparell a aparell.
//
// L'MP3 es fa al panell d'en Pol i es desa a Firebase per trossos (en base64), perquè
// la pantalla gran el baixi i el faci sonar quan en Pol toca «Comença» al comandament.
// Tot va dins de sales/<sala>/text/, que només pot llegir i escriure el compte de les llums.
//
//   text/veu                 { id, n, mida, durada, font, nom, origen, t }   l'àudio que hi ha ara
//   text/audio/<id>/<i>      trossos de l'MP3 en base64
//   text/veu-pujant          id d'un àudio que s'està desant (per netejar-lo si es queda a mitges)
//   text/sona                { id, t0, pausa }   t0: hora del servidor (ms) en què l'àudio és al segon 0;
//                            pausa: segon on s'ha aturat (si està en pausa)
//   text/pantalla/<connexió> { audio, so, prova, t }   què té cada pantalla: l'àudio baixat, si el so està
//                            desbloquejat i l'última prova de so que hi ha sonat
//   text/prova-so            { id, t }   en Pol demana quatre tocs a la pantalla per provar el so

import { ref, onValue, set, get, update, remove, onDisconnect, serverTimestamp } from '../vendor/firebase.mjs';
import { db } from './fb.js';

const MIDA_TROS = 384 * 1024; // bytes d'MP3 per tros (uns 512 kB en base64)
const MARGE_INICI = 1.2; // segons: l'ordre arriba a la pantalla abans que comenci a sonar
const TARD_PERMES = 1.5; // si la pantalla arriba tard menys que això, comença igualment pel principi

const ctxAudio = () => new (window.AudioContext || window.webkitAudioContext)();

// ---- Base64 sense reventar la memòria ----
function aBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function deBase64(b64) {
  const s = atob(b64);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return bytes;
}

// La durada real d'un MP3, descodificant-lo.
export async function durada(blob) {
  const ctx = ctxAudio();
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    return buf.duration;
  } finally {
    ctx.close?.();
  }
}

// Desa l'àudio a Firebase i, quan hi és sencer, el posa com a veu actual.
export async function desaVeu(sala, blob, info, { progres } = {}) {
  const base = `sales/${sala}/text`;
  const anterior = (await get(ref(db, `${base}/veu`))).val();
  const aMitges = (await get(ref(db, `${base}/veu-pujant`))).val();
  if (aMitges && aMitges !== anterior?.id) await remove(ref(db, `${base}/audio/${aMitges}`));

  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const n = Math.ceil(bytes.length / MIDA_TROS);
  await set(ref(db, `${base}/veu-pujant`), id);
  try {
    for (let i = 0; i < n; i++) {
      progres?.(i / n);
      await set(ref(db, `${base}/audio/${id}/${i}`), aBase64(bytes.subarray(i * MIDA_TROS, (i + 1) * MIDA_TROS)));
    }
    progres?.(1);
    await set(ref(db, `${base}/veu`), {
      id,
      n,
      mida: bytes.length,
      tipus: blob.type || 'audio/mpeg',
      ...info,
      t: serverTimestamp(),
    });
    await remove(ref(db, `${base}/veu-pujant`));
  } catch (err) {
    await remove(ref(db, `${base}/audio/${id}`)).catch(() => {});
    throw err;
  }
  if (anterior?.id && anterior.id !== id) await remove(ref(db, `${base}/audio/${anterior.id}`)).catch(() => {});
  return id;
}

// Baixa l'àudio de Firebase (per escoltar-lo al panell o fer-lo sonar a la pantalla).
export async function baixaVeu(sala, veu, { progres } = {}) {
  const parts = [];
  for (let i = 0; i < veu.n; i++) {
    progres?.(i / veu.n);
    const b64 = (await get(ref(db, `sales/${sala}/text/audio/${veu.id}/${i}`))).val();
    if (typeof b64 !== 'string') throw new Error('Falta un tros de l’àudio');
    parts.push(deBase64(b64));
  }
  progres?.(1);
  return new Blob(parts, { type: veu.tipus || 'audio/mpeg' });
}

export const esborraVeu = (sala) =>
  Promise.all(
    ['veu', 'audio', 'veu-pujant', 'sona', 'prova-so'].map((k) => remove(ref(db, `sales/${sala}/text/${k}`))),
  );

// ---- El comandament: què hi ha i ordres ----
export function escoltaVeu(sala, fn) {
  const estat = { veu: null, sona: null, pantalles: [], desfasament: 0 };
  const avisa = () => fn({ ...estat });
  onValue(ref(db, '.info/serverTimeOffset'), (s) => {
    estat.desfasament = s.val() || 0;
  });
  onValue(ref(db, `sales/${sala}/text/veu`), (s) => {
    estat.veu = s.val();
    avisa();
  }, (err) => console.warn('[veu]', err));
  onValue(ref(db, `sales/${sala}/text/sona`), (s) => {
    estat.sona = s.val();
    avisa();
  }, (err) => console.warn('[veu] sona', err));
  onValue(ref(db, `sales/${sala}/text/pantalla`), (s) => {
    estat.pantalles = Object.values(s.val() || {});
    avisa();
  }, (err) => console.warn('[veu] pantalla', err));
  return {
    ara: () => Date.now() + estat.desfasament,
    estat: () => ({ ...estat }),
  };
}

// Posició de l'àudio (en segons) segons l'ordre que hi ha a Firebase.
export const posicio = (sona, ara) =>
  !sona ? 0 : sona.pausa != null ? sona.pausa : Math.max(0, (ara - sona.t0) / 1000);

export const ordresVeu = {
  comenca: (sala, veu, ara) =>
    set(ref(db, `sales/${sala}/text/sona`), { id: veu.id, t0: Math.round(ara + MARGE_INICI * 1000), pausa: null }),
  pausa: (sala, sona, ara) =>
    update(ref(db, `sales/${sala}/text/sona`), { pausa: Math.round(posicio(sona, ara) * 10) / 10 }),
  continua: (sala, sona, ara) =>
    update(ref(db, `sales/${sala}/text/sona`), {
      t0: Math.round(ara + 500 - (sona.pausa || 0) * 1000),
      pausa: null,
    }),
  atura: (sala) => remove(ref(db, `sales/${sala}/text/sona`)),
  provaSo: (sala, id, ara) => set(ref(db, `sales/${sala}/text/prova-so`), { id, t: Math.round(ara) }),
};

// ---- La pantalla: baixa l'àudio i el fa sonar quan toca ----
export function muntaVeuPantalla(arrel, { sala, canal }) {
  const ctx = ctxAudio();
  let veu = null;
  let buffer = null;
  let bufferId = null;
  let sona = null;
  let fase = 'espera';
  let desfasament = 0;
  let font = null; // l'AudioBufferSourceNode que sona
  let sonant = null; // { id, t0 } de l'ordre que està sonant
  let baixant = null;
  const ara = () => Date.now() + desfasament;

  const avis = document.createElement('p');
  avis.className = 'avis-so';
  avis.hidden = true;
  avis.textContent = 'Toca la pantalla o prem una tecla per activar el so';
  arrel.append(avis);

  // Què té aquesta pantalla, perquè en Pol ho vegi al comandament.
  const connexio = Math.random().toString(36).slice(2, 12);
  const llocEstat = ref(db, `sales/${sala}/text/pantalla/${connexio}`);
  let connectat = false;
  let provaFeta = null; // id de l'última prova de so que ha sonat aquí
  let provaPendent = null; // una prova que ha arribat amb el so bloquejat
  const informa = () => {
    if (!connectat) return;
    set(llocEstat, {
      audio: buffer ? bufferId : null,
      so: ctx.state === 'running',
      prova: provaFeta,
      t: serverTimestamp(),
    }).catch((err) => console.warn('[veu] estat pantalla', err));
  };

  // Prova de so: quatre tocs suaus, perquè en Pol senti que l'àudio surt pels altaveus.
  function tocs() {
    const t = ctx.currentTime + 0.08;
    for (let i = 0; i < 4; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = t + i * 0.7;
      o.type = 'sine';
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.45, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.38);
      o.connect(g).connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + 0.42);
    }
  }
  const provaVigent = (p) => p?.id && p.id !== provaFeta && Math.abs(ara() - (p.t || 0)) < 15_000;
  function fesProva(p) {
    if (!provaVigent(p)) return;
    if (ctx.state !== 'running' || font) {
      provaPendent = ctx.state !== 'running' ? p : null; // si sona la veu, no es fa
      return;
    }
    provaPendent = null;
    tocs();
    provaFeta = p.id;
    informa();
  }
  onValue(ref(db, '.info/connected'), async (s) => {
    connectat = s.val() === true;
    if (!connectat) return;
    try {
      await onDisconnect(llocEstat).remove();
    } catch (err) {
      console.warn('[veu] onDisconnect', err);
    }
    informa();
  });

  const pintaAvis = () => {
    avis.hidden = ctx.state === 'running';
  };

  // El navegador no deixa sonar res fins que algú toca la pàgina: el primer toc ho desbloqueja.
  const desbloqueja = () => {
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  };
  ['pointerdown', 'keydown', 'touchend'].forEach((e) => addEventListener(e, desbloqueja, { capture: true }));
  ctx.addEventListener?.('statechange', () => {
    pintaAvis();
    informa();
    sincronitza();
    if (ctx.state === 'running' && provaPendent) fesProva(provaPendent);
  });

  function atura() {
    if (font) {
      font.onended = null;
      try {
        font.stop();
      } catch {
        /* ja estava aturada */
      }
      font.disconnect();
      font = null;
    }
    sonant = null;
  }

  function sincronitza() {
    const hauria =
      buffer && sona && sona.id === bufferId && sona.pausa == null && fase !== 'espera' && Number.isFinite(sona.t0);
    if (!hauria) return atura();
    if (sonant && sonant.id === sona.id && sonant.t0 === sona.t0) return; // ja sona com toca
    if (ctx.state !== 'running') return; // quan es desbloquegi, es torna a mirar
    atura();
    let pos = (ara() - sona.t0) / 1000;
    if (pos >= buffer.duration) return;
    // Arribar tard una mica (xarxa) no ha de tallar la primera paraula.
    if (pos > 0 && pos < TARD_PERMES) pos = 0;
    const f = ctx.createBufferSource();
    f.buffer = buffer;
    f.connect(ctx.destination);
    if (pos < 0) f.start(ctx.currentTime - pos, 0);
    else f.start(0, pos);
    f.onended = () => {
      if (font === f) font = null;
    };
    font = f;
    sonant = { id: sona.id, t0: sona.t0 };
  }

  async function carrega(v) {
    if (!v?.id || v.id === bufferId || baixant === v.id) return;
    baixant = v.id;
    try {
      const blob = await baixaVeu(sala, v);
      const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      if (veu?.id !== v.id) return; // mentrestant n'ha arribat una altra
      atura();
      buffer = buf;
      bufferId = v.id;
      informa();
      sincronitza();
    } catch (err) {
      console.warn('[veu] no s’ha pogut baixar', err);
      setTimeout(() => {
        if (veu?.id === v.id) carrega(veu);
      }, 5000);
    } finally {
      if (baixant === v.id) baixant = null;
    }
  }

  onValue(ref(db, '.info/serverTimeOffset'), (s) => (desfasament = s.val() || 0));
  onValue(
    ref(db, `sales/${sala}/text/veu`),
    (s) => {
      veu = s.val();
      if (!veu) {
        atura();
        buffer = null;
        bufferId = null;
        informa();
      } else carrega(veu);
      pintaAvis();
    },
    (err) => console.warn('[veu]', err),
  );
  onValue(
    ref(db, `sales/${sala}/text/sona`),
    (s) => {
      sona = s.val();
      sincronitza();
    },
    (err) => console.warn('[veu] sona', err),
  );
  onValue(
    ref(db, `sales/${sala}/text/prova-so`),
    (s) => fesProva(s.val()),
    (err) => console.warn('[veu] prova', err),
  );
  canal.escolta((e) => {
    fase = e.fase;
    sincronitza();
  });
  pintaAvis();

  return { ctx, estat: () => ({ buffer: Boolean(buffer), so: ctx.state, sonant: Boolean(font) }) };
}
