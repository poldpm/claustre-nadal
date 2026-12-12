// Les set preguntes de l'app d'escriure (validades per en Pol). Totes es poden saltar.
//
// Cada resposta es desa amb la seva clau: q1 … q7, i la 5 en tres trossos (q5a, q5b, q5c).
// Les de la 1 a la 5 i la 7 fan el tros de cada mestre; les de la 6 van totes juntes al final.

export const PREGUNTES = [
  {
    clau: 'q1',
    text: 'Al desembre, el que més se sent pels passadissos és…',
    opcions: [
      '«On són les pistoles de silicona?»',
      '«Ja he acabat els informes!»',
      '«Quant falta per a les vacances?»',
      '«Algú ha vist les tisores?»',
    ],
  },
  {
    clau: 'q2',
    text: 'La missió impossible del desembre a l’escola és…',
    ajuda: 'En broma.',
  },
  {
    clau: 'q3',
    text: 'Una frase o una situació amb alumnes que t’hagi fet riure',
    ajuda: 'Sense dir qui era. De qualsevol moment dels teus anys de mestre: no cal que sigui al desembre.',
  },
  {
    clau: 'q4',
    text: 'Una broma del claustre que tothom entén',
  },
  {
    clau: 'q5',
    text: 'Inventa un premi i dona’l a qui se’l mereixi',
    ajuda: 'Completa les tres parts de la frase.',
    parts: [
      { clau: 'q5a', etiqueta: 'Premi', pista: 'a la… / al…' },
      { clau: 'q5b', etiqueta: 'per a', pista: 'qui se l’emporta' },
      { clau: 'q5c', etiqueta: 'perquè', pista: 'què ha fet per guanyar-lo' },
    ],
  },
  {
    clau: 'q6',
    text: 'Per què, malgrat tot, el dilluns tornes a entrar a l’aula?',
  },
  {
    clau: 'q7',
    text: 'Vols afegir-hi alguna cosa més?',
    ajuda: 'Una frase, un record, alguna cosa que tenies pensada per dir…',
  },
];

export const CLAUS = ['q1', 'q2', 'q3', 'q4', 'q5a', 'q5b', 'q5c', 'q6', 'q7'];
export const MAX_RESPOSTA = 400;
export const MAX_PART = 120;

const net = (t) => (typeof t === 'string' ? t.trim() : '');

// Les respostes que fan el tros de cada mestre, ja en text per a la IA.
export function respostesDelTros(r = {}) {
  const linies = [];
  const afegeix = (pregunta, resposta) => {
    if (resposta) linies.push(`${pregunta}\n${resposta}`);
  };
  afegeix(PREGUNTES[0].text, net(r.q1));
  afegeix(PREGUNTES[1].text, net(r.q2));
  afegeix(PREGUNTES[2].text, net(r.q3));
  afegeix(PREGUNTES[3].text, net(r.q4));
  const [a, b, c] = [net(r.q5a), net(r.q5b), net(r.q5c)];
  if (a || b || c) afegeix('Un premi inventat (Premi ___ per a ___ perquè ___)', `Premi ${a || '…'} per a ${b || '…'} perquè ${c || '…'}`);
  afegeix(PREGUNTES[6].text, net(r.q7));
  return linies;
}

export const respostaDelFinal = (r = {}) => net(r.q6);
export const respostaLliure = (r = {}) => net(r.q7);
