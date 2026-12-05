// El comandament d'en Pol: encén els mòbils, toca el nom de qui ha donat la llum
// i dispara el final.

import { ordres } from './canal.js';
import { ordenaNoms } from './util.js';

const TEXTOS_FASE = {
  espera: 'A les fosques',
  llums: 'Mòbils encesos',
  final: 'ESCORIAL a la pantalla',
};

// senyals (opcional): funció que rep un callback i l'avisa amb una llista de { text, alerta }
// per ensenyar l'estat de la connexió, la pantalla i els mòbils.
export function muntaComandament(arrel, { canal, persones, senyals = null }) {
  const perId = new Map(persones.map((p) => [p.id, p]));
  const uid = Math.random().toString(36).slice(2, 8);
  arrel.classList.add('comandament');
  arrel.setAttribute('aria-busy', 'true');
  arrel.innerHTML = `
    <header class="cap">
      <h1 class="titol">Llums</h1>
      <p class="fase" aria-live="polite"></p>
    </header>
    <ul class="senyals" aria-label="Estat de la sala" hidden></ul>

    <button type="button" class="boto principal" data-accio="encen">Encén els mòbils</button>

    <section class="persones" aria-label="Qui ha donat la llum">
      <div class="barra">
        <label class="visualment-amagat" for="cerca-${uid}">Busca un nom</label>
        <input id="cerca-${uid}" class="cerca" type="search" placeholder="Busca un nom" autocomplete="off" enterkeyhint="done" />
        <p class="compte" aria-live="polite"></p>
      </div>
      <p class="avis">Primer encén els mòbils.</p>
      <div class="graella"></div>
      <p class="buit" hidden>Cap nom coincideix.</p>
      <div class="extres">
        <button type="button" class="boto secundari" data-accio="sense-nom">Llum sense nom</button>
        <button type="button" class="boto secundari" data-accio="desfes">Desfés l'última</button>
      </div>
    </section>

    <footer class="peu">
      <button type="button" class="boto final" data-accio="final">Final: ESCORIAL</button>
      <button type="button" class="boto discret" data-accio="reinicia">Torna a començar</button>
    </footer>`;

  const $ = (s) => arrel.querySelector(s);
  const graella = $('.graella');
  const cerca = $('.cerca');
  const botons = new Map();

  for (const p of ordenaNoms(persones)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nom';
    b.textContent = p.nom;
    b.dataset.id = p.id;
    b.addEventListener('click', () => {
      ordres.agafa(canal, p.id);
      if (cerca.value) {
        cerca.value = '';
        filtra();
      }
    });
    graella.append(b);
    botons.set(p.id, b);
  }

  const normal = (t) =>
    t.toLocaleLowerCase('ca').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/·/g, '');
  function filtra() {
    const q = normal(cerca.value.trim());
    let n = 0;
    for (const [id, b] of botons) {
      const ok = !q || normal(perId.get(id).nom).includes(q);
      b.hidden = !ok;
      if (ok) n++;
    }
    $('.buit').hidden = n > 0;
  }
  cerca.addEventListener('input', filtra);

  // Les ordres delicades demanen un segon toc per confirmar.
  const confirma = (boto, textConfirma, accio) => {
    let t;
    const original = boto.textContent;
    boto.addEventListener('click', () => {
      if (boto.dataset.confirmant) {
        clearTimeout(t);
        delete boto.dataset.confirmant;
        boto.textContent = original;
        accio();
        return;
      }
      boto.dataset.confirmant = '1';
      boto.textContent = textConfirma;
      t = setTimeout(() => {
        delete boto.dataset.confirmant;
        boto.textContent = original;
      }, 3000);
    });
  };

  $('[data-accio="encen"]').addEventListener('click', () => ordres.encen(canal));
  $('[data-accio="sense-nom"]').addEventListener('click', () => ordres.agafa(canal, null));
  $('[data-accio="desfes"]').addEventListener('click', () => ordres.desfes(canal));
  confirma($('[data-accio="final"]'), 'Toca un altre cop per confirmar', () => ordres.final(canal));
  confirma($('[data-accio="reinicia"]'), 'Segur? Toca un altre cop', () => {
    ordres.reinicia(canal);
    cerca.value = '';
    filtra();
  });

  if (senyals) {
    const llista = $('.senyals');
    senyals((items) => {
      llista.hidden = !items.length;
      llista.replaceChildren(
        ...items.map(({ text, alerta }) => {
          const li = document.createElement('li');
          li.textContent = text;
          if (alerta) li.dataset.alerta = '';
          return li;
        }),
      );
    });
  }

  canal.escolta((e) => {
    arrel.removeAttribute('aria-busy');
    arrel.dataset.fase = e.fase;
    $('.fase').textContent = TEXTOS_FASE[e.fase] || '';
    const agafats = new Set(e.agafades.map((a) => a.id).filter(Boolean));
    for (const [id, b] of botons) {
      const ja = agafats.has(id);
      b.classList.toggle('agafat', ja);
      b.disabled = ja || e.fase !== 'llums';
      b.setAttribute('aria-pressed', ja ? 'true' : 'false');
    }
    const senseNom = e.agafades.filter((a) => !a.id).length;
    $('.compte').textContent = `${agafats.size} de ${persones.length}${senseNom ? ` · ${senseNom} sense nom` : ''}`;

    const ultima = e.agafades.at(-1);
    const desfes = $('[data-accio="desfes"]');
    desfes.disabled = e.fase !== 'llums' || !ultima;
    desfes.textContent = ultima
      ? `Desfés: ${ultima.id ? perId.get(ultima.id)?.nom : 'sense nom'}`
      : "Desfés l'última";

    $('[data-accio="encen"]').hidden = e.fase !== 'espera';
    $('[data-accio="sense-nom"]').disabled = e.fase !== 'llums';
    $('[data-accio="final"]').disabled = e.fase !== 'llums';
    $('.avis').hidden = e.fase !== 'espera';
  });
}
