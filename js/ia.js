// La IA que escriu el text: Claude, cridat des del panell d'en Pol amb la seva clau.
//
// La clau només es guarda en l'aparell d'en Pol (localStorage) i va directament d'aquest
// navegador a Anthropic. No passa per Firebase ni és al codi de la pàgina.

import { Anthropic } from '../vendor/anthropic.mjs';
import { MAX_PARAULES } from './util.js';

const MODEL = 'claude-opus-5-5';
const LLOC_CLAU = 'llums:clau-claude';

export const clauClaude = {
  llegeix: () => localStorage.getItem(LLOC_CLAU) || '',
  desa: (clau) => localStorage.setItem(LLOC_CLAU, clau.trim()),
  esborra: () => localStorage.removeItem(LLOC_CLAU),
};

export class ErrorIA extends Error {}

// Com la veu presenta el grup, disfressat de fades. Ho ha escrit en Pol: si lliga tal qual, perfecte;
// si no, la IA l'adapta, però hi han de ser les idees.
export const PRESENTACIO =
  "Les fades de l'Escorial, les que ens mereixem pel pressupost de l'escola: les més barates de totes, tretes del basar de davant i aprofitant totes les ofertes possibles… però, això sí… demanades prèviament a la comanda de material i amb el tiquet entregat a porteria!";

const REGLA_PRESENTACIO = `La presentació de les fades parteix d'aquesta frase d'en Pol:
«${PRESENTACIO}»
Si lliga tal qual amb la resta, fes-la servir així. Si no, adapta-la perquè quedi ben cosida amb el text, però que hi siguin aquestes idees: són les fades de l'Escorial, les que ens mereixem perquè no hi ha pressupost; les més barates, del basar de davant, mirant els preus amb lupa i aprofitant totes les ofertes; però, això sí, demanades abans a la comanda de material i amb el tiquet entregat a porteria. Surt una sola vegada.`;

const SISTEMA = `Escrius el text d'una veu en off per al darrer claustre abans de Nadal de l'escola Vedruna Escorial de Vic. El tema és «Al desembre a l'escola…». Un grup de mestres ha respost unes preguntes al mòbil i, amb les seves respostes, es fa un text de cinc minuts com a màxim (no cal arribar-hi). El llegirà una veu sintètica en català mentre uns quants mestres del grup el representen davant de tot el claustre, disfressats de «les fades de l'Escorial» (disfresses de basar) i amb llums als dits: són les fades qui porten la llum de cada mestre fins a la pantalla. Al final, les llums de tots els mestres formen la paraula ESCORIAL a la pantalla.

El text va de riure a emocionar-se: un inici, la part divertida (feta amb el que han respost els mestres i les bromes del claustre), un gir cap al record i un final emotiu, fet amb el que tothom ha dit sobre per què torna cada dilluns a l'aula. Ha de deixar el claustre recordant per què som mestres.

El text acaba parlant de la llum, just quan les llums formen ESCORIAL. L'últim vers és «entre tots, fem llum a l'escola». No acaba mai amb «Bon Nadal»: la veu ho dirà a part, al final de tot.

És un poema per dir en veu alta, en vers lliure: frases curtes, cadascuna en una línia, amb ritme. La rima, només de tant en tant, quan surti sola (per exemple, per rematar una gràcia).

Com ha de ser:
- Humor de sala de mestres: sàtira afectuosa, bromes que el claustre reconeix. Es riu de les situacions, mai de cap persona.
- Català central, natural i ben escrit, com el parlaria un mestre de Vic. Res de castellanismes ni de frases d'anunci.
- Escrit per ser escoltat un sol cop: cada frase s'ha d'entendre a la primera, amb qui fa què ben clar. Val més clar que enginyós. La gràcia, al final de la frase.
- Cada broma s'ha d'entendre sencera per a qui la sent: no donis per sabut el que només surt a les respostes.
- Cada vers en una línia.
- Mai forcis una rima. Si per rimar has de capgirar una frase, triar una paraula estranya o dir una cosa que no té sentit, no rimis: un text que no rima i s'entén és molt millor que un que rima i no s'entén.
- Per no dir qui ha respost, parla en primera persona del plural (nosaltres, els mestres) o de manera impersonal. Però que mai quedi confús qui fa què.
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

- De 4 a 6 versos curts, en vers lliure. Si una rima surt sola, endavant; si no, res. Uns quinze segons de veu.
- Tria el que faci més riure i lliga-ho en un tros amb sentit. No cal fer servir totes les respostes.
- En primera persona del plural (nosaltres) o impersonal, perquè no se sàpiga qui ha respost. Però que s'entengui sempre qui fa què.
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
- Acaba amb «entre tots, fem llum a l'escola».
${llista('Respostes a «Per què, malgrat tot, el dilluns tornes a entrar a l’aula?»:', perQue)}${llista(
    'Respostes lliures:',
    lliures,
  )}`;
}

// L'inici, a partir del context i de les bromes del claustre.
export function promptInici(trossos = []) {
  return `Escriu l'inici del text. Ha de començar exactament amb «Al desembre a l'escola…».

- De 4 a 8 versos curts, en vers lliure (alguna rima, només si surt sola). El primer vers és «Al desembre a l'escola…».
- Presenta el desembre a l'escola amb humor, a partir del context i de les bromes del claustre.
- Fes servir les bromes que no surten als trossos: el que ja diuen els trossos, no ho avancis.
- Ha de deixar pas als trossos de cada mestre, que vindran just després.
- L'inici acaba presentant les fades: va al final de tot, just abans dels trossos, mai al començament. Els versos d'abans hi han de portar (per exemple, que no hi ha pressupost i que la llum, aquest any, la porten elles).
${REGLA_PRESENTACIO}
${llista('Trossos que vindran després:', trossos)}`;
}

// El que fa que un text soni humà i no de màquina (per cosir-lo i per als canvis).
const HUMA = `- Que soni humà, com si l'hagués escrit un company del claustre amb gràcia: paraules de cada dia, detalls concrets, ritme variat, alguna sorpresa.
- Evita el to de màquina: frases solemnes i buides, abstraccions (màgia, essència, viatge, llum interior), enumeracions de tres coses, adjectius de dos en dos, moralines i finals de pòster.`;

// El text sencer: la IA l'escriu de nou, com una sola peça, amb tot el material.
// Els trossos validats diuen què hi entra; com s'explica, ho decideix la IA.
//   inici:   el que en Pol ha deixat a l'inici (el respecta gairebé tal qual)
//   trossos: [{ text, respostes: [línies] }] els trossos validats, amb les respostes de cada mestre
//   perQue:  les respostes de tothom a «per què tornes el dilluns»
//   lliures: les respostes lliures de tothom
//   final:   l'esborrany del final, si n'hi ha
export function promptSencer({ inici = '', trossos = [], perQue = [], lliures = [], final = '' }, maxParaules = MAX_PARAULES) {
  const material = [
    inici ? `Inici d'en Pol:
${inici}` : '',
    trossos.length
      ? `Trossos que en Pol ha validat, amb les respostes del mestre que els va inspirar:

${trossos
          .map((t, i) => `${i + 1}. Tros:
${t.text}${t.respostes?.length ? `

Respostes:
${t.respostes.join('\n\n')}` : ''}`)
          .join('\n\n')}`
      : '',
    perQue.length ? `Respostes a «Per què, malgrat tot, el dilluns tornes a entrar a l'aula?»:
${perQue.map((r) => `- ${r}`).join('\n')}` : '',
    lliures.length ? `Respostes lliures (si alguna és emotiva, pot anar al gir o al final):
${lliures.map((r) => `- ${r}`).join('\n')}` : '',
    final ? `Esborrany del final (és material, no cal mantenir-lo):
${final}` : '',
  ].filter(Boolean);
  return `Escriu el text sencer de la veu en off. No enganxis els trossos un darrere l'altre: escriu-lo de nou, com una sola peça que es pugui dir de cap a peus, amb tot el material de sota. Els trossos validats diuen què hi ha d'entrar; com s'explica i en quin ordre, ho decideixes tu.

Què ha de fer sentir: riure amb les bromes i les situacions que tothom reconeix, recordar, i acabar emocionats pensant per què som mestres.

L'arc, en aquest ordre (temps orientatius; el màxim són cinc minuts, però no és un objectiu: si hi ha poc material, fes-lo més curt, no l'omplis):
1. Obertura, uns 35 segons amb la presentació de les fades. Comença exactament amb «Al desembre a l'escola…». Si hi ha l'inici d'en Pol, fes-lo servir gairebé tal qual: només en pots retocar el que calgui perquè lligui amb el que ve. L'obertura acaba presentant les fades, just abans de la part divertida, mai al començament: si l'inici d'en Pol ja les presenta, deixa-ho on és; si no, afegeix-ho al final de l'inici, amb un parell de versos que hi portin.
${REGLA_PRESENTACIO}
2. La part divertida, d'un minut i mig a tres minuts, segons el material que hi hagi. Agrupa el material per temes, no per persones. Cada tema, en versos curts amb la gràcia al final; rima només si surt sola. Deixa fora el que sigui fluix o repetit, però no retallis el que és bo només per escurçar: si cal, ja ho retallarà el grup.
3. El gir, uns 25 o 30 segons: un pas cap al record i la nostàlgia, que porti de riure a emocionar-se sense un salt brusc.
4. El final, uns 45 o 60 segons, mentre totes les llums formen ESCORIAL a la pantalla. Fes-lo amb les respostes de «per què tornes el dilluns», com si parlessin moltes veus. Vers lliure: aquí no cal rimar.

- Fil conductor: una tornada curta (pot ser «Al desembre a l'escola…» o una altra frase) que surti a la part divertida i torni transformada al final. És el que fa que tot se senti una sola peça.
- L'últim moment parla de la llum, i l'últim vers és «entre tots, fem llum a l'escola». Mai amb «Bon Nadal».
- Fes servir les paraules dels mestres quan siguin bones, perquè el claustre les reconegui. Però en primera persona del plural (nosaltres) o impersonal: que no se sàpiga qui ha dit cada cosa, i que sempre quedi clar qui fa què.
- Separa les parts amb una línia en blanc.
- Com a màxim ${maxParaules} paraules en total: és la veu de cinc minuts.
${HUMA}
- No t'inventis fets: només el que hi ha al material i al context.
- Abans de donar-lo, rellegeix-lo com si el sentissis un sol cop, sense haver llegit les respostes. Si una frase no s'entén, no té sentit o només hi és per rimar, canvia-la o treu-la.

${material.join('\n\n')}`;
}

// Un canvi que en Pol demana sobre el text sencer.
export function promptCanvi(textSencer, instruccio, maxParaules = MAX_PARAULES) {
  return `Aquest és el text sencer tal com està ara. En Pol hi vol aquest canvi: «${instruccio}»

- Fes aquest canvi. La resta deixa-la igual, tret del que calgui tocar perquè continuï ben lligat i s'entengui.
- Que tot s'entengui a la primera. No forcis cap rima.
- Que continuï acabant amb «entre tots, fem llum a l'escola», sense «Bon Nadal», tret que el canvi sigui precisament aquest.
- Que hi continuïn les idees de la presentació de les fades (no hi ha pressupost, preus mirats amb lupa, comanda de material, tiquet a porteria), tret que el canvi sigui precisament aquest.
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

// Durada aproximada a la veu (és a util.js perquè la pantalla també la fa servir).
export { PARAULES_PER_SEGON, paraules, segons } from './util.js';
