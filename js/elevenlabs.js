// La veu en off: ElevenLabs, cridat des del panell d'en Pol amb la seva clau.
//
// Com la de Claude, la clau només es guarda en l'aparell d'en Pol (localStorage) i va
// directament d'aquest navegador a ElevenLabs. No passa per Firebase ni és al codi.
// En Pol la crea amb permisos mínims (Text to Speech i Voices: Read) i un límit de crèdits.

const API = 'https://api.elevenlabs.io';
const MODEL = 'eleven_v3'; // el que parla català
const FORMAT = 'mp3_44100_128';
const MAX_CARACTERS = 4500; // Eleven v3 n'admet 5.000 per petició; es deixa marge

const LLOC_CLAU = 'llums:clau-elevenlabs';
const LLOC_VEU = 'llums:veu-elevenlabs';

export const clauEleven = {
  llegeix: () => localStorage.getItem(LLOC_CLAU) || '',
  desa: (clau) => localStorage.setItem(LLOC_CLAU, clau.trim()),
  esborra: () => localStorage.removeItem(LLOC_CLAU),
};

// La veu triada (no és secreta): també en aquest aparell.
export const veuTriada = {
  llegeix: () => {
    try {
      return JSON.parse(localStorage.getItem(LLOC_VEU)) || null;
    } catch {
      return null;
    }
  },
  desa: (v) => localStorage.setItem(LLOC_VEU, JSON.stringify({ id: v.id, nom: v.nom })),
};

export class ErrorVeu extends Error {}

const sensePermis = (m) =>
  /voices_read|voices/i.test(m)
    ? 'A la clau d’ElevenLabs li falta el permís «Voices: Read». Fes-ne una de nova amb aquest permís.'
    : /text_to_speech|speech/i.test(m)
      ? 'A la clau d’ElevenLabs li falta el permís «Text to Speech: Access». Fes-ne una de nova amb aquest permís.'
      : 'A la clau d’ElevenLabs li falta algun permís: ha de tenir «Text to Speech» i «Voices: Read».';

function missatgeError(status, cos) {
  const d = cos?.detail;
  const codi = String((typeof d === 'object' && (d?.status || d?.code || d?.type)) || '');
  const text = String((typeof d === 'object' ? d?.message : d) || cos?.message || '');
  const tot = `${codi} ${text}`;
  if (/missing_permission/i.test(tot)) return sensePermis(tot);
  if (/library|free.?(tier|users)|subscription/i.test(tot) && status !== 401)
    return 'Amb el pla gratuït, la Núria no es pot fer servir des de l’app. Activa el pla Starter i torna-ho a provar.';
  if (/quota|credit|payment/i.test(tot) || status === 402)
    return 'No queden prou crèdits a ElevenLabs, o la clau té un límit massa baix.';
  if (/voice_not_found|voice.*not.*found/i.test(tot) || status === 404)
    return 'No trobo aquesta veu al teu compte. A ElevenLabs, afegeix-la a «My voices».';
  if (status === 401 || /api_key|unauthori/i.test(tot)) return 'La clau d’ElevenLabs no és correcta.';
  if (status === 429) return 'ElevenLabs va saturat ara mateix. Torna-ho a provar d’aquí a un moment.';
  if (/max_character|too.?long/i.test(tot)) return 'El text és massa llarg per a ElevenLabs. Escurça’l.';
  if (status >= 500) return 'ElevenLabs ha fallat. Torna-ho a provar.';
  return `ElevenLabs no ho ha acceptat${text ? `: ${text}` : ` (error ${status})`}.`;
}

async function crida(clau, cami, opcions = {}) {
  let res;
  try {
    res = await fetch(`${API}${cami}`, {
      ...opcions,
      headers: { 'xi-api-key': clau, ...(opcions.headers || {}) },
    });
  } catch {
    throw new ErrorVeu(
      'No s’ha pogut connectar amb ElevenLabs. Mira la connexió i torna-ho a provar. Si no hi ha manera, fes la veu a la web d’ElevenLabs i puja l’àudio aquí.',
    );
  }
  if (!res.ok) {
    let cos = null;
    try {
      cos = await res.json();
    } catch {
      /* sense cos */
    }
    throw new ErrorVeu(missatgeError(res.status, cos));
  }
  return res;
}

const normal = (t) => t.toLocaleLowerCase('ca').normalize('NFD').replace(/[̀-ͯ]/g, '');
export const esNuria = (v) => /nuria/.test(normal(v.nom));

// Les veus del compte d'en Pol (també serveix per provar la clau). La Núria, la primera.
export async function llistaVeus(clau) {
  const res = await crida(clau, '/v1/voices');
  const { voices = [] } = await res.json();
  return voices
    .map((v) => ({ id: v.voice_id, nom: v.name || v.voice_id, categoria: v.category || '' }))
    .sort((a, b) => esNuria(b) - esNuria(a) || a.nom.localeCompare(b.nom, 'ca'));
}

// Parteix el text per paràgrafs si passa del màxim d'una petició (680 paraules són uns 4.300 caràcters, i el màxim d'una petició és de 4.500).
export function parts(text, max = MAX_CARACTERS) {
  const net = text.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  if (net.length <= max) return [net];
  const sortida = [];
  let actual = '';
  for (const p of net.split(/\n\n/)) {
    const nou = actual ? `${actual}\n\n${p}` : p;
    if (nou.length <= max) actual = nou;
    else {
      if (actual) sortida.push(actual);
      // Un paràgraf sol massa llarg (no hauria de passar): es talla per línies.
      if (p.length > max) {
        let tros = '';
        for (const l of p.split('\n')) {
          const n = tros ? `${tros}\n${l}` : l;
          if (n.length <= max) tros = n;
          else {
            if (tros) sortida.push(tros);
            tros = l.slice(0, max);
          }
        }
        actual = tros;
      } else actual = p;
    }
  }
  if (actual) sortida.push(actual);
  return sortida;
}

// Fa la veu del text sencer i torna l'MP3. Si el text va en més d'una petició, s'enganxen els MP3.
export async function fesVeu(clau, veuId, text, { enCadaPart } = {}) {
  const trossos = parts(text);
  const buffers = [];
  for (let i = 0; i < trossos.length; i++) {
    enCadaPart?.(i, trossos.length);
    const res = await crida(clau, `/v1/text-to-speech/${encodeURIComponent(veuId)}?output_format=${FORMAT}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({ text: trossos[i], model_id: MODEL }),
    });
    buffers.push(await res.arrayBuffer());
  }
  const blob = new Blob(buffers, { type: 'audio/mpeg' });
  if (blob.size < 1000) throw new ErrorVeu('ElevenLabs ha tornat un àudio buit. Torna-ho a provar.');
  return blob;
}

// Caràcters que gastarà (Eleven v3: un crèdit per caràcter).
export const credits = (text) => parts(text).reduce((s, p) => s + p.length, 0);
