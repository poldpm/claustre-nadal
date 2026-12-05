// El comandament d'en Pol: encén els mòbils, toca el nom de qui ha donat la llum,
// la porta a la pantalla quan la mestra hi arriba i dispara el final.

import { ordres, darreraAccio } from './canal.js';
import { ordenaNoms } from './util.js';

const TEXTOS_FASE = {
  espera: 'A les fosques',
  llums: 'Mòbils encesos',
  final: 'ESCORIAL a la pantalla',
};

// senyals (opcional): funció que rep un callback i l'avisa amb una llista de { text, alerta, href }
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

    <section class="ma" aria-label="Llums a la mà de la mestra" hidden>
      <p class="ma-titol">A la mà de la mestra <span>· toca quan toqui la pantalla</span></p>
      <div class="ma-botons"></div>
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
        ...items.map(({ text, alerta, href }) => {
          const li = document.createElement('li');
          if (href) {
            const a = document.createElement('a');
            a.href = href;
            a.textContent = text;
            li.append(a);
          } else li.textContent = text;
          if (alerta) li.dataset.alerta = '';
          return li;
        }),
      );
    });
  }

  const nomDe = (llum) => (llum.id ? perId.get(llum.id)?.nom || llum.id : 'Sense nom');

  // Es reaprofiten els botons que ja hi són, perquè un toc no es perdi si arriba un canvi just abans.
  const botonsMa = new Map();
  function pintaMa(llista) {
    const vives = new Set(llista.map((a) => a.k));
    for (const [k, b] of botonsMa) {
      if (!vives.has(k)) {
        b.remove();
        botonsMa.delete(k);
      }
    }
    for (const a of llista) {
      if (botonsMa.has(a.k)) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'boto arriba';
      b.innerHTML = '<span class="arriba-nom"></span><span class="arriba-accio">A la pantalla</span>';
      b.querySelector('.arriba-nom').textContent = nomDe(a);
      b.setAttribute('aria-label', `${nomDe(a)}: ja és a la pantalla`);
      b.addEventListener('click', () => ordres.arriba(canal, a.k));
      $('.ma-botons').append(b);
      botonsMa.set(a.k, b);
    }
  }

  canal.escolta((e) => {
    arrel.removeAttribute('aria-busy');
    arrel.dataset.fase = e.fase;
    $('.fase').textContent = TEXTOS_FASE[e.fase] || '';
    const onEs = new Map(e.agafades.filter((a) => a.id).map((a) => [a.id, a.en]));
    for (const [id, b] of botons) {
      const en = onEs.get(id);
      b.classList.toggle('a-la-ma', en === 'ma');
      b.classList.toggle('agafat', en === 'pantalla');
      b.disabled = Boolean(en) || e.fase !== 'llums';
      b.setAttribute('aria-pressed', en ? 'true' : 'false');
    }
    const senseNom = e.agafades.filter((a) => !a.id).length;
    $('.compte').textContent = `${onEs.size} de ${persones.length}${senseNom ? ` · ${senseNom} sense nom` : ''}`;

    // Llums a la mà: un botó gran per cadascuna, a baix de tot, a l'abast del polze.
    const ma = e.fase === 'llums' ? e.agafades.filter((a) => a.en === 'ma') : [];
    $('.ma').hidden = !ma.length;
    pintaMa(ma);

    const d = darreraAccio(e.agafades);
    const desfes = $('[data-accio="desfes"]');
    desfes.disabled = e.fase !== 'llums' || !d;
    desfes.textContent = !d
      ? "Desfés l'última"
      : d.tipus === 'arriba'
        ? `Torna a la mà: ${nomDe(d.llum)}`
        : `Desfés: ${nomDe(d.llum)}`;

    $('[data-accio="encen"]').hidden = e.fase !== 'espera';
    $('[data-accio="sense-nom"]').disabled = e.fase !== 'llums';
    $('[data-accio="final"]').disabled = e.fase !== 'llums';
    $('.avis').hidden = e.fase !== 'espera';
  });
}
