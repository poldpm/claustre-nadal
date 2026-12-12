// La IA que escriu el text: Claude, cridat des del panell d'en Pol amb la seva clau.
//
// La clau només es guarda en l'aparell d'en Pol (localStorage) i va directament d'aquest
// navegador a Anthropic. No passa per Firebase ni és al codi de la pàgina.

import { Anthropic } from '../vendor/anthropic.mjs';

const MODEL = 'claude-opus-5-5';
const LLOC_CLAU = 'llums:clau-claude';

export const clauClaude = {
  llegeix: () => localStorage.getItem(LLOC_CLAU) || '',
  desa: (clau) => localStorage.setItem(LLOC_CLAU, clau.trim()),
  esborra: () => localStorage.removeItem(LLOC_CLAU),
};

export class ErrorIA extends Error {}

const SISTEMA = `Escrius el text d'una veu en off per al darrer claustre abans de Nadal de l'escola Vedruna Escorial de Vic. El tema és «Al desembre a l'escola…». Un grup de mestres ha respost unes preguntes al mòbil i, amb les seves respostes, es fa un text de tres minuts com a màxim. El llegirà una veu sintètica en català mentre una mestra el representa davant de tot el claustre. Al final, les llums de tots els mestres formen la paraula ESCORIAL a la pantalla.

El text té tres parts: un inici, la part divertida (un tros per cada mestre que ha respost) i un final emotiu, fet amb el que tothom ha dit sobre per què torna cada dilluns a l'aula.

És un poema per dir en veu alta, com els versos de Nadal que la canalla recita dalt de la cadira.

Com ha de ser:
- Humor de sala de mestres: sàtira afectuosa, bromes que el claustre reconeix. Es riu de les situacions, mai de cap persona.
- Català central, natural i ben escrit, com el parlaria un mestre de Vic. Res de castellanismes ni de frases d'anunci.
- Escrit per ser escoltat: versos curts i clars, amb ritme. La gràcia, a l'últim vers.
- Cada vers en una línia.
- La rima ha de sonar bé en català central, a l'oïda i no a l'escriptura. Si per rimar has de forçar una paraula o capgirar l'ordre de la frase, canvia la frase: val més una rima assonant natural que una consonant forçada.
- Només el text que es llegirà: sense títols, acotacions, emojis, llistes, cometes per decorar ni explicacions.
- Xifres i sigles escrites tal com es diuen.
- Mai noms d'alumnes ni res que permeti saber qui són. Noms de mestres només si surten a les respostes, i sempre amb estima.
- No t'inventis fets de l'escola: fes servir només el que diuen les respostes i el context.`;

function sistema(context) {
  const c = (context || '').trim();
  return c
    ? `${SISTEMA}\n\nContext de l'escola i bromes del claustre (serveix per entendre les respostes; no cal fer-lo servir tot):\n${c}`
    : SISTEMA;
}

const llista = (titol, elements) =>
  elements.length ? `\n${titol}\n${elements.map((e) => `- ${e}`).join('\n')}\n` : '';

// El tros d'un mestre (part divertida).
export function promptTros(respostes, altres = [], anterior = '') {
  return `Escriu el tros d'un mestre per a la part divertida, a partir de les seves respostes.

- De 4 a 6 versos d'unes set o vuit síl·labes, rimats de dos en dos (AABB). Uns quinze segons de veu.
- Tria el que faci més riure i lliga-ho en un tros amb sentit. No cal fer servir totes les respostes.
- En tercera persona o impersonal: que no es pugui saber qui ha respost.
- El text sencer ja comença amb «Al desembre a l'escola…»: no ho repeteixis.
- La situació amb alumnes pot ser de qualsevol moment, no cal que sigui al desembre.
- Si la resposta lliure és emotiva i no fa riure, no la facis servir aquí: anirà al final.
- Les bromes del context, fes-les servir només si les respostes d'aquest mestre hi apunten. No n'afegeixis pel teu compte.
- Cada tros ha de parlar d'una cosa diferent. Si un tema, una broma, un objecte o una persona ja surt als altres trossos, no en facis el centre d'aquest: tria una altra resposta o un altre angle. Com a molt, una picada d'ullet.
${llista('Altres trossos que ja hi són:', altres)}${
    anterior ? `\nAquest tros ja s'havia escrit així i se'n vol un altre de diferent:\n${anterior}\n` : ''
  }
Respostes:

${respostes.join('\n\n')}`;
}

// El final: totes les respostes de «per què tornes el dilluns» juntes.
export function promptFinal(perQue, lliures = []) {
  return `Escriu el final del text: el moment emotiu, mentre totes les llums del claustre formen la paraula ESCORIAL a la pantalla.

- Fes-lo amb les respostes de tot el grup a «Per què, malgrat tot, el dilluns tornes a entrar a l'aula?». Teixeix-les en un sol text, com si parlessin moltes veus, sense dir de qui és cada cosa.
- Si alguna de les respostes lliures és emotiva i hi encaixa, també la pots fer servir. Les que són de riure, no.
- Vers lliure, de 8 a 14 versos curts, entre 50 i 100 paraules. Aquí no cal rimar: una rima a cada vers sonaria a felicitació de Nadal. Fes que el ritme vingui d'una repetició que torni com una tornada.
- Comença amb una transició breu des de la part divertida.
- Emoció de debò, concreta, amb imatges de l'aula. Res d'ensucrat ni de frases de pòster.
- La idea de fons: entre tots fem llum a l'escola.
- Acaba amb dos versos curts que rimin, perquè tanqui rodó.
${llista('Respostes a «Per què, malgrat tot, el dilluns tornes a entrar a l’aula?»:', perQue)}${llista(
    'Respostes lliures:',
    lliures,
  )}`;
}

// L'inici, a partir del context i de les bromes del claustre.
export function promptInici(trossos = []) {
  return `Escriu l'inici del text. Ha de començar exactament amb «Al desembre a l'escola…».

- De 4 a 8 versos rimats de dos en dos (AABB). El primer vers és «Al desembre a l'escola…».
- Presenta el desembre a l'escola amb humor, a partir del context i de les bromes del claustre.
- Fes servir les bromes que no surten als trossos: el que ja diuen els trossos, no ho avancis.
- Ha de deixar pas als trossos de cada mestre, que vindran just després.
${llista('Trossos que vindran després:', trossos)}`;
}

// El que fa que un text soni humà i no de màquina (per cosir-lo i per als canvis).
const HUMA = `- Que soni humà, com si l'hagués escrit un company del claustre amb gràcia: paraules de cada dia, detalls concrets, ritme variat, alguna sorpresa.
- Evita el to de màquina: frases solemnes i buides, abstraccions (màgia, essència, viatge, llum interior), enumeracions de tres coses, adjectius de dos en dos, moralines i finals de pòster.`;

// El text sencer: la IA ho cus tot en un sol poema ben lligat.
export function promptSencer({ inici = '', trossos = [], final = '' }, maxParaules = 400) {
  return `Cus el text sencer. Tens l'inici, els trossos de cada mestre en l'ordre en què aniran i el final. Reescriu el que calgui perquè sigui un sol poema ben lligat, que es pugui dir de cap a peus.

- Mantén l'ordre i el que fa gràcia de cada tros. Pots canviar paraules, versos i rimes, ajuntar dos trossos que parlin del mateix i treure el que es repeteixi.
- Afegeix les transicions que calguin perquè d'un tros es passi a l'altre amb naturalitat.
- Comença exactament amb «Al desembre a l'escola…».
- La part divertida, en rodolins (versos rimats de dos en dos). El final és el moment emotiu, mentre les llums formen ESCORIAL: vers lliure, que en conservi l'emoció i acabi amb dos versos rimats.
- Separa les parts amb una línia en blanc.
- Com a màxim ${maxParaules} paraules en total: és la veu de tres minuts.
${HUMA}
- No t'inventis fets: només el que hi ha a l'inici, als trossos, al final i al context.
${inici ? `\nInici:\n${inici}\n` : ''}${
    trossos.length ? `\nTrossos, per ordre:\n${trossos.map((t, i) => `${i + 1}.\n${t}`).join('\n\n')}\n` : ''
  }${final ? `\nFinal:\n${final}\n` : ''}`;
}

// Un canvi que en Pol demana sobre el text sencer.
export function promptCanvi(textSencer, instruccio, maxParaules = 400) {
  return `Aquest és el text sencer tal com està ara. En Pol hi vol aquest canvi: «${instruccio}»

- Fes aquest canvi. La resta deixa-la igual, tret del que calgui tocar perquè continuï ben lligat i rimant.
- Torna el text sencer, sense cap explicació.
- Com a màxim ${maxParaules} paraules.
${HUMA}

Text sencer:
${textSencer}`;
}

export async function escriu(clau, { context, prompt }) {
  const r = await crida(clau, {
    system: sistema(context),
    messages: [{ role: 'user', content: prompt }],
    output_config: { effort: 'high' },
  });
  if (r.stop_reason === 'refusal') throw new ErrorIA('Claude no ho ha volgut escriure. Torna-ho a provar.');
  if (r.stop_reason === 'max_tokens') throw new ErrorIA('La resposta s’ha tallat. Torna-ho a provar.');
  const text = neteja(
    r.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join(''),
  );
  if (!text) throw new ErrorIA('Claude no ha escrit res. Torna-ho a provar.');
  return text;
}

// Una crida mínima per saber si la clau funciona.
export async function provaClau(clau) {
  await crida(clau, {
    messages: [{ role: 'user', content: 'Respon només: d’acord' }],
    output_config: { effort: 'low' },
  });
}

async function crida(clau, cos) {
  if (!clau) throw new ErrorIA('Falta la clau de Claude en aquest aparell.');
  const client = new Anthropic({ apiKey: clau, dangerouslyAllowBrowser: true, timeout: 180_000 });
  try {
    return await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      // Si Claude declina la petició, el servidor la torna a provar amb el model que recomana Anthropic.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      ...cos,
    });
  } catch (err) {
    throw new ErrorIA(motiu(err));
  }
}

function motiu(err) {
  console.warn('[ia]', err);
  if (err instanceof Anthropic.AuthenticationError) return 'La clau de Claude no és correcta. Ha de començar per «sk-ant-».';
  if (err instanceof Anthropic.PaymentRequiredError) return 'No queda crèdit al compte de Claude (console.anthropic.com → Billing).';
  if (err instanceof Anthropic.PermissionDeniedError) return 'Aquesta clau no té permís per fer servir Claude.';
  if (err instanceof Anthropic.RateLimitError)
    return 'Massa peticions seguides o s’ha arribat al límit de despesa. Espera un moment i torna-ho a provar.';
  if (err instanceof Anthropic.InternalServerError) return 'Claude està saturat. Torna-ho a provar d’aquí a un moment.';
  if (err instanceof Anthropic.APIConnectionError) return 'No hi ha connexió amb Claude. Mira internet.';
  if (err instanceof Anthropic.APIError) return `Claude no ha acceptat la petició (${err.status ?? 'error'}).`;
  return 'No s’ha pogut parlar amb Claude.';
}

// Deixa només el text que es llegirà.
export function neteja(text) {
  let t = String(text || '')
    .replace(/\r/g, '')
    .replace(/[*_#`]+/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  // Si tot el text ve entre cometes, se'n treuen.
  const parells = [
    ['«', '»'],
    ['"', '"'],
    ['“', '”'],
  ];
  for (const [a, b] of parells) {
    if (t.startsWith(a) && t.endsWith(b) && t.indexOf(b, 1) === t.length - 1) t = t.slice(1, -1).trim();
  }
  return t;
}

// Durada aproximada a la veu: unes 2,6 paraules per segon, i una petita pausa a cada final de vers.
export const PARAULES_PER_SEGON = 2.6;
const PAUSA_VERS = 0.3;
export const paraules = (text) => (String(text || '').match(/[\p{L}\p{N}’'·-]+/gu) || []).length;
const salts = (text) => Math.max(0, String(text || '').split('\n').filter((l) => l.trim()).length - 1);
export const segons = (text) => paraules(text) / PARAULES_PER_SEGON + salts(text) * PAUSA_VERS;
