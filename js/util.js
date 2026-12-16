// Petites eines compartides.

// Atzar amb llavor: el mateix número dona sempre el mateix repartiment.
export function atzar(llavor = 1) {
  let a = llavor >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function barreja(llista, rnd = Math.random) {
  const c = [...llista];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

export const espera = (ms) => new Promise((r) => setTimeout(r, ms));

export const pocMoviment = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Ordena noms en català (accents i l·l inclosos).
export const ordenaNoms = (persones) =>
  [...persones].sort((a, b) => a.nom.localeCompare(b.nom, 'ca'));

// Durada aproximada a la veu: unes 2,6 paraules per segon, i una petita pausa a cada final de vers.
// Durada màxima de la veu en off, i les paraules que hi caben (680 paraules ≈ 5:00 amb les pauses).
// És un sostre, no un objectiu: el grup decideix si retalla.
export const MAXIM_SEGONS = 300;
export const MAX_PARAULES = 680;

export const PARAULES_PER_SEGON = 2.6;
const PAUSA_VERS = 0.3;
export const paraules = (text) => (String(text || '').match(/[\p{L}\p{N}’'·-]+/gu) || []).length;
const salts = (text) => Math.max(0, String(text || '').split('\n').filter((l) => l.trim()).length - 1);
export const segons = (text) => paraules(text) / PARAULES_PER_SEGON + salts(text) * PAUSA_VERS;

export const mmss = (s) => {
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
