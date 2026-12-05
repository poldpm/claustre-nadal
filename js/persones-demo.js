// Noms inventats per provar-ho. El dia de debò, la llista sortirà de la base de l'escola.
const noms = [
  'Anna', 'Jordi', 'Montse', 'Marta', 'Núria', 'Laia', 'Pere', 'Sílvia', 'Elena',
  'Mireia', 'Joan', 'Carme', 'Rosa', 'Glòria', 'Pilar', 'Teresa', 'Neus', 'Roser',
  'Gemma', 'Judit', 'Sara', 'Clara', 'Mercè', 'Eulàlia', 'Txell', 'Albert', 'Xavier',
  'Dolors', 'Imma', 'Isabel', 'Lourdes', 'Esther', 'Maria José', 'Olga', 'Queralt', 'Ramon',
];

export const personesDemo = noms.map((nom, i) => ({
  id: `p${String(i + 1).padStart(2, '0')}`,
  nom,
}));
