// L'app d'escriure: cada mestre del grup d'en Pol respon les set preguntes al seu mòbil.
// Una pregunta per pantalla, totes es poden saltar, i cada resposta es desa en passar a la següent.
//
// Rep les funcions que parlen amb Firebase, perquè aquí només hi hagi la pantalla:
//   llegeix()          → { r, fet } del que aquest mòbil ja havia respost
//   desa(canvis)       → desa { q2: 'text' | null, … }
//   envia()            → marca les respostes com a acabades
//   escoltaObert(fn)   → avisa quan en Pol obre o tanca l'escriptura

import { PREGUNTES, MAX_RESPOSTA, MAX_PART } from './preguntes.js';

const ALTRA = 'Una altra…';

export async function muntaEscriure(arrel, { llegeix, desa, envia, escoltaObert, guarda = localStorage, clauLloc = 'escriure' }) {
  arrel.classList.add('escriure');
  const posicio = {
    llegeix: () => Number(guarda.getItem(`${clauLloc}:pos`)) || 0,
    desa: (i) => guarda.setItem(`${clauLloc}:pos`, String(i)),
  };

  let respostes = {};
  let fet = false;
  let obert = null;
  let pantalla = 'carregant';
  let actual = 0;
  let enviant = false;

  // Cada resposta es desa al moment; si falla, es torna a provar en el següent pas.
  let pendents = {};
  let avisError = '';
  async function desaPendents() {
    const canvis = pendents;
    if (!Object.keys(canvis).length) return true;
    pendents = {};
    try {
      await desa(canvis);
      if (avisError) {
        avisError = '';
        pintaAvis();
      }
      return true;
    } catch (err) {
      console.warn('[escriure] desa', err);
      pendents = { ...canvis, ...pendents };
      if (/permission/i.test(String(err?.code || err?.message))) {
        // En Pol ha tancat l'escriptura mentre es responia.
        obert = false;
        mostra();
      } else {
        avisError = 'No s’ha pogut desar. Mira la connexió: es tornarà a provar.';
        pintaAvis();
      }
      return false;
    }
  }

  function pintaAvis() {
    const avis = arrel.querySelector('.avis-desa');
    if (avis) avis.textContent = avisError;
  }

  // ---- Pantalles ----

  function mostra() {
    if (fet) return pinta('fet');
    if (obert === false) return pinta('tancat');
    if (obert === null) return pinta('carregant');
    if (pantalla === 'pregunta') return; // no es torna a pintar: es perdria el que s'està escrivint
    pinta('inici');
  }

  function pinta(quina) {
    const canvia = quina !== pantalla || quina === 'pregunta';
    pantalla = quina;
    if (!canvia && arrel.childElementCount) return;
    arrel.dataset.pantalla = quina;
    if (quina === 'carregant') {
      arrel.innerHTML = `<div class="centrat"><span class="llumeta" aria-hidden="true"></span><p class="suau">Un moment…</p></div>`;
    } else if (quina === 'inici') {
      const comencat = Object.keys(respostes).length > 0;
      arrel.innerHTML = `
        <div class="obertura">
          <span class="llumeta" aria-hidden="true"></span>
          <h1 class="gran">Al desembre a l’escola…</h1>
          <p>Set preguntes ràpides. Les pots saltar totes.</p>
          <p>Amb el que responguis, la IA escriurà un tros del text que sentirem al final. No cal que diguis qui ets.</p>
        </div>
        <div class="accions">
          <button type="button" class="boto principal" data-accio="comenca">${comencat ? 'Continua' : 'Comença'}</button>
        </div>`;
      arrel.querySelector('[data-accio="comenca"]').addEventListener('click', () => {
        // Si no hi ha cap resposta desada (per exemple, després d'esborrar les proves), es comença per la primera.
        actual = comencat ? Math.min(posicio.llegeix(), PREGUNTES.length - 1) : 0;
        pinta('pregunta');
      });
    } else if (quina === 'tancat') {
      const algo = Object.keys(respostes).length > 0;
      arrel.innerHTML = `
        <div class="centrat">
          <span class="llumeta apagada" aria-hidden="true"></span>
          <h1 class="mitja">Ara no s’hi pot escriure</h1>
          <p class="suau">${
            algo
              ? 'S’ha acabat el temps d’escriure. El que ja havies respost s’ha guardat.'
              : 'Quan comenci l’activitat, torna a escanejar el codi.'
          }</p>
        </div>`;
    } else if (quina === 'fet') {
      arrel.innerHTML = `
        <div class="centrat">
          <span class="llumeta" aria-hidden="true"></span>
          <h1 class="gran">Gràcies!</h1>
          <p>Ara toca esperar: el text el sentirem tots junts al final, i serà una sorpresa per a tothom.</p>
          <p class="suau">Ja pots tancar aquesta pàgina.</p>
        </div>`;
    } else if (quina === 'pregunta') {
      pintaPregunta();
    }
  }

  function pintaPregunta() {
    const p = PREGUNTES[actual];
    const ultima = actual === PREGUNTES.length - 1;
    const id = `p-${p.clau}`;
    let camp = '';
    if (p.opcions) {
      const triada = respostes[p.clau] || '';
      const esAltra = triada && !p.opcions.includes(triada);
      camp = `
        <div class="opcions" role="radiogroup" aria-labelledby="${id}">
          ${[...p.opcions, ALTRA]
            .map(
              (o) => `<button type="button" class="opcio" role="radio" data-valor="${esc(o)}"
                aria-checked="${(o === ALTRA ? esAltra : o === triada) ? 'true' : 'false'}">${esc(o)}</button>`,
            )
            .join('')}
        </div>
        <label class="visualment-amagat" for="${id}-altra">Una altra</label>
        <textarea id="${id}-altra" class="camp altra" rows="2" maxlength="${MAX_RESPOSTA}"
          placeholder="Escriu-la aquí" ${esAltra ? '' : 'hidden'}>${esAltra ? esc(triada) : ''}</textarea>`;
    } else if (p.parts) {
      // La frase que es va omplint a mesura que s'escriu, i a sota els tres camps.
      camp = `<p class="parts-frase" aria-hidden="true">${p.parts
        .map((part) => `${part.etiqueta} <span class="parts-forat" data-de="${part.clau}"></span>`)
        .join(' ')}</p>
        <div class="parts">${p.parts
        // Camps d'una línia que creixen si la resposta és llarga (al mòbil estret no es talla res).
        .map(
          (part, i, totes) => `<label class="part">
            <span class="part-etiqueta">${part.etiqueta}…</span>
            <textarea class="camp camp-part" rows="1" data-clau="${part.clau}" maxlength="${MAX_PART}"
              autocomplete="off" placeholder="${esc(part.pista || '')}"
              ${i < totes.length - 1 ? 'enterkeyhint="next"' : ''}>${esc(respostes[part.clau] || '')}</textarea>
          </label>`,
        )
        .join('')}</div>`;
    } else {
      camp = `<label class="visualment-amagat" for="${id}-camp">${esc(p.text)}</label>
        <textarea id="${id}-camp" class="camp" rows="4" maxlength="${MAX_RESPOSTA}"
          placeholder="Escriu aquí">${esc(respostes[p.clau] || '')}</textarea>`;
    }

    arrel.innerHTML = `
      <div class="barra">
        <button type="button" class="enrere" data-accio="enrere" ${actual === 0 ? 'hidden' : ''}>
          <span aria-hidden="true">‹</span> Enrere</button>
        <p class="progres" aria-label="Pregunta ${actual + 1} de ${PREGUNTES.length}">${actual + 1} de ${PREGUNTES.length}</p>
      </div>
      <div class="linia" aria-hidden="true"><span style="width:${((actual + 1) / PREGUNTES.length) * 100}%"></span></div>
      <form class="pregunta" novalidate>
        <h1 class="mitja" id="${id}">${esc(p.text)}</h1>
        ${p.ajuda ? `<p class="ajuda">${esc(p.ajuda)}</p>` : ''}
        ${camp}
        <p class="avis-desa" role="status">${esc(avisError)}</p>
        <div class="accions">
          <button type="submit" class="boto principal" data-accio="endavant"></button>
        </div>
      </form>`;

    const form = arrel.querySelector('form');
    const boto = arrel.querySelector('[data-accio="endavant"]');
    const etiqueta = () => {
      if (ultima) return enviant ? 'Enviant…' : 'Envia';
      return valorsDe(p).buit ? 'Salta' : 'Següent';
    };
    const refresca = () => {
      boto.textContent = etiqueta();
      boto.disabled = enviant;
    };
    refresca();

    if (p.opcions) {
      const altra = arrel.querySelector('.altra');
      for (const b of arrel.querySelectorAll('.opcio')) {
        b.addEventListener('click', () => {
          const ja = b.getAttribute('aria-checked') === 'true';
          for (const c of arrel.querySelectorAll('.opcio')) c.setAttribute('aria-checked', 'false');
          if (!ja) b.setAttribute('aria-checked', 'true');
          const esAltra = !ja && b.dataset.valor === ALTRA;
          altra.hidden = !esAltra;
          if (esAltra) altra.focus();
          refresca();
        });
      }
    }
    for (const c of arrel.querySelectorAll('.camp')) {
      c.addEventListener('input', refresca);
      if (c.tagName === 'TEXTAREA') {
        ajustaAlcada(c);
        c.addEventListener('input', () => ajustaAlcada(c));
      }
    }
    // A la pregunta dels premis, «Intro» passa al camp següent i la frase de dalt es va omplint.
    const parts = [...arrel.querySelectorAll('.parts .camp')];
    const omple = (c) => {
      const forat = arrel.querySelector(`.parts-forat[data-de="${c.dataset.clau}"]`);
      if (forat) {
        forat.textContent = c.value.trim();
        forat.classList.toggle('ple', Boolean(c.value.trim()));
      }
    };
    parts.forEach((c) => {
      omple(c);
      c.addEventListener('input', () => omple(c));
    });
    parts.forEach((c, i) =>
      c.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && i < parts.length - 1) {
          e.preventDefault();
          parts[i + 1].focus();
        }
      }),
    );

    arrel.querySelector('[data-accio="enrere"]').addEventListener('click', () => {
      guardaPregunta(p);
      actual = Math.max(0, actual - 1);
      posicio.desa(actual);
      pinta('pregunta');
      desaPendents();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (enviant) return;
      guardaPregunta(p);
      if (!ultima) {
        actual++;
        posicio.desa(actual);
        pinta('pregunta');
        arrel.querySelector('h1')?.focus({ preventScroll: true });
        window.scrollTo(0, 0);
        desaPendents();
        return;
      }
      enviant = true;
      refresca();
      const lent = setTimeout(() => {
        avisError = 'Sense connexió. S’enviarà sol quan en tornis a tenir: no tanquis la pàgina.';
        pintaAvis();
      }, 6000);
      const ok = await desaPendents();
      try {
        if (!ok) throw new Error('no desat');
        await envia();
        fet = true;
        avisError = '';
      } catch (err) {
        console.warn('[escriure] envia', err);
        if (obert !== false) {
          avisError = 'No s’ha pogut enviar. Torna-ho a provar.';
        }
      } finally {
        clearTimeout(lent);
        enviant = false;
      }
      mostra();
      if (!fet && pantalla === 'pregunta') {
        refresca();
        pintaAvis();
      }
    });

    arrel.querySelector('h1').setAttribute('tabindex', '-1');
  }

  function valorsDe(p) {
    const v = {};
    if (p.opcions) {
      const triat = arrel.querySelector('.opcio[aria-checked="true"]')?.dataset.valor;
      const altra = arrel.querySelector('.altra')?.value.trim() || '';
      v[p.clau] = triat === ALTRA ? altra : triat || '';
    } else if (p.parts) {
      for (const c of arrel.querySelectorAll('.parts .camp')) v[c.dataset.clau] = c.value.trim();
    } else {
      v[p.clau] = arrel.querySelector('.camp')?.value.trim() || '';
    }
    v.buit = Object.values(v).every((x) => !x);
    return v;
  }

  function guardaPregunta(p) {
    const { buit, ...v } = valorsDe(p);
    for (const [clau, valor] of Object.entries(v)) {
      if ((respostes[clau] || '') === valor) continue;
      if (valor) respostes[clau] = valor;
      else delete respostes[clau];
      pendents[clau] = valor || null;
    }
  }

  // ---- Arrencada ----
  pinta('carregant');
  try {
    const previ = await llegeix();
    respostes = previ?.r || {};
    fet = previ?.fet === true;
  } catch (err) {
    console.warn('[escriure] llegeix', err);
  }
  escoltaObert((o) => {
    obert = o;
    mostra();
  });
}

function ajustaAlcada(c) {
  c.style.height = 'auto';
  c.style.height = `${c.scrollHeight + 2}px`;
}

function esc(t) {
  return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
