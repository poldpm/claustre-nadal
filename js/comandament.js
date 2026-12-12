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
// veu (opcional): la veu en off (vegeu veu.js). Si n'hi ha, el botó gran és «Comença»: la veu i els mòbils alhora.
//   { escolta(fn), ara(), comenca(veu), pausa(sona), continua(sona), atura(), provaSo(id), bonNadal(id), apaga(rev) }
//   Després d'ESCORIAL, el botó «Bon Nadal» fa sonar «Bon Nadal!» a la pantalla, i després
//   «Apaga ESCORIAL» ho esvaeix tot fins a negre.
export function muntaComandament(arrel, { canal, persones, senyals = null, veu = null }) {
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

    <section class="veu" aria-label="Veu en off" hidden>
      <div class="veu-fila">
        <p class="veu-estat" aria-live="polite"></p>
        <button type="button" class="boto secundari veu-boto" data-accio="pausa" hidden>Pausa</button>
        <button type="button" class="boto secundari veu-boto" data-accio="prova-so" hidden>Prova el so</button>
      </div>
      <div class="veu-barra" aria-hidden="true"><span></span></div>
      <p class="veu-avis" hidden></p>
      <p class="veu-prova" role="status" hidden></p>
    </section>

    <div class="encen">
      <button type="button" class="boto principal" data-accio="encen">Encén els mòbils</button>
      <p class="encen-ajuda" hidden>La veu i els mòbils alhora</p>
    </div>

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
      <button type="button" class="boto final" data-accio="bon-nadal" hidden>Bon Nadal</button>
      <button type="button" class="boto final" data-accio="apaga" hidden>Apaga ESCORIAL</button>
      <p class="bn-estat" role="status" hidden></p>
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

  // El botó gran: sense veu, encén els mòbils; amb veu, «Comença» (amb un segon toc, perquè no se n'escapi cap).
  const encen = $('[data-accio="encen"]');
  let ev = { veu: null, sona: null, pantalles: [] }; // l'estat de la veu
  let fase = 'espera';
  let tEncen;
  const teVeu = () => Boolean(veu && ev.veu?.id);
  const pintaEncen = () => {
    encen.textContent = !teVeu() ? 'Encén els mòbils' : encen.dataset.confirmant ? 'Toca un altre cop per començar' : 'Comença';
    $('.encen-ajuda').hidden = !teVeu();
  };
  encen.addEventListener('click', () => {
    if (!teVeu()) return ordres.encen(canal);
    if (!encen.dataset.confirmant) {
      encen.dataset.confirmant = '1';
      pintaEncen();
      tEncen = setTimeout(() => {
        delete encen.dataset.confirmant;
        pintaEncen();
      }, 3000);
      return;
    }
    clearTimeout(tEncen);
    delete encen.dataset.confirmant;
    pintaEncen();
    veu.comenca(ev.veu);
    ordres.encen(canal);
  });
  $('[data-accio="sense-nom"]').addEventListener('click', () => ordres.agafa(canal, null));
  $('[data-accio="desfes"]').addEventListener('click', () => ordres.desfes(canal));
  confirma($('[data-accio="final"]'), 'Toca un altre cop per confirmar', () => ordres.final(canal));
  confirma($('[data-accio="reinicia"]'), 'Segur? Toca un altre cop', () => {
    veu?.atura();
    ordres.reinicia(canal);
    cerca.value = '';
    filtra();
  });

  // ---- La veu en off: on és, i pausa per si cal ----
  const caixaVeu = $('.veu');
  const botoPausa = $('[data-accio="pausa"]');
  const fora = (s) => {
    const t = Math.max(0, Math.round(s));
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  };
  // Prova de so: quatre tocs a la pantalla, abans de començar.
  const botoProva = $('[data-accio="prova-so"]');
  let prova = null; // { id, enviada }
  let tProva;
  function pintaVeu() {
    const enEspera = fase === 'espera';
    caixaVeu.hidden = !veu || (!teVeu() && !enEspera);
    pintaEncen();
    pintaBn();
    if (caixaVeu.hidden) return;
    const v = ev.veu;
    const dur = v?.durada || 0;
    const sona = teVeu() && ev.sona?.id === v.id && !enEspera ? ev.sona : null;
    const pos = sona ? (sona.pausa != null ? sona.pausa : Math.max(0, (veu.ara() - sona.t0) / 1000)) : 0;
    const acabada = sona && dur && pos >= dur;
    const enPausa = sona && sona.pausa != null;
    caixaVeu.dataset.estat = !teVeu() ? 'sense' : !sona ? 'a-punt' : acabada ? 'acabada' : enPausa ? 'pausa' : 'sona';
    $('.veu-estat').textContent = !teVeu()
      ? 'Encara no hi ha veu'
      : !sona
        ? `Veu a punt · ${fora(dur)}`
        : acabada
          ? 'La veu ha acabat'
          : `${enPausa ? 'En pausa' : 'Veu'} · ${fora(Math.min(pos, dur))} de ${fora(dur)}`;
    $('.veu-barra').hidden = !sona;
    $('.veu-barra span').style.width = `${dur ? Math.min(100, (pos / dur) * 100) : 0}%`;
    botoPausa.hidden = !sona || acabada;
    botoPausa.textContent = enPausa ? 'Continua' : 'Pausa';
    botoProva.hidden = !enEspera;

    // Què té la pantalla: l'àudio baixat i el so desbloquejat
    const ambAudio = teVeu() ? ev.pantalles.filter((p) => p?.audio === v.id) : ev.pantalles;
    const bloquejat = ev.pantalles.length && !ev.pantalles.some((p) => p?.so);
    const avis = !ev.pantalles.length
      ? ''
      : bloquejat
        ? 'La pantalla té el so bloquejat: toca-la un cop o prem una tecla.'
        : !ambAudio.length
          ? 'La pantalla encara està baixant la veu…'
          : '';
    $('.veu-avis').hidden = !avis;
    $('.veu-avis').textContent = avis;

    // Com ha anat la prova de so
    const linia = $('.veu-prova');
    let textProva = '';
    if (prova && enEspera) {
      const feta = ev.pantalles.some((p) => p?.prova === prova.id);
      const esperant = Date.now() - prova.enviada < 4000;
      textProva = feta
        ? 'Ha sonat a la pantalla. Si no has sentit els quatre tocs, mira el volum i la sortida de so de l’ordinador.'
        : !ev.pantalles.length
          ? 'La pantalla no està connectada.'
          : bloquejat
            ? 'No ha sonat: la pantalla té el so bloquejat. Toca-la un cop i sonarà.'
            : esperant
              ? 'Sonant a la pantalla…'
              : 'La pantalla no ha respost. Torna-ho a provar.';
      linia.dataset.bo = feta ? 'si' : 'no';
    }
    linia.hidden = !textProva;
    linia.textContent = textProva;
    if (textProva && bloquejat) $('.veu-avis').hidden = true; // ja ho diu la prova

  }
  botoProva.addEventListener('click', () => {
    if (fase !== 'espera' || botoProva.disabled) return;
    const id = Math.random().toString(36).slice(2, 10);
    prova = { id, enviada: Date.now() };
    veu.provaSo(id);
    botoProva.disabled = true;
    pintaVeu();
    clearTimeout(tProva);
    setTimeout(() => {
      botoProva.disabled = false;
      pintaVeu();
    }, 3200);
    setTimeout(pintaVeu, 4100); // si la pantalla no ha respost, es diu
    tProva = setTimeout(() => {
      prova = null;
      pintaVeu();
    }, 25_000);
  });
  // «Bon Nadal»: surt al lloc d'ESCORIAL quan ESCORIAL ja és a la pantalla.
  // Quan ha sonat (o si no n'hi ha), al mateix lloc surt «Apaga ESCORIAL».
  const botoBn = $('[data-accio="bon-nadal"]');
  const botoApaga = $('[data-accio="apaga"]');
  let bnOrdre = null; // { id, enviada }
  let finalDes = 0; // quan ha començat ESCORIAL, perquè el toc de confirmar el final no faci sonar el «Bon Nadal»
  let apagaDes = 0; // quan ha sortit «Apaga ESCORIAL», pel mateix motiu
  let rev = 0; // el rev de l'estat: «Apaga» val per a aquest final
  const apagat = () => fase === 'final' && ev.apagat?.rev === rev;
  function pintaFase() {
    $('.fase').textContent = apagat() ? 'Tot apagat' : TEXTOS_FASE[fase] || '';
  }
  function pintaBn() {
    const enFinal = Boolean(veu) && fase === 'final';
    $('[data-accio="final"]').hidden = enFinal;
    pintaFase();
    const linia = $('.bn-estat');
    if (!enFinal) {
      botoBn.hidden = true;
      botoApaga.hidden = true;
      apagaDes = 0;
      linia.hidden = true;
      return;
    }
    const m = ev.bonNadal;
    const bloquejat = ev.pantalles.length && !ev.pantalles.some((p) => p?.so);
    const teLaPantalla = m && ev.pantalles.some((p) => p?.bonNadal === m.id);
    const fet = bnOrdre && ev.pantalles.some((p) => p?.bnSonat === bnOrdre.id);
    const esperant = bnOrdre && Date.now() - bnOrdre.enviada < 4000;
    const fosc = apagat();
    const toca = !fosc && (fet || !m); // ara toca apagar
    botoBn.hidden = fosc || toca;
    botoApaga.hidden = !toca;
    if (toca && !apagaDes) {
      apagaDes = Date.now();
      setTimeout(pintaBn, 1600);
    }
    botoApaga.disabled = toca && Date.now() - apagaDes < 1500;
    let text = '';
    if (fosc) text = 'ESCORIAL apagat. «Torna a començar» ho deixa tot a punt per a un altre cop.';
    else if (!m) text = 'Encara no hi ha el «Bon Nadal!»: fes-lo al panell, a la secció 5.';
    else if (fet) text = 'Ha sonat «Bon Nadal!» a la pantalla.';
    else if (!ev.pantalles.length) text = 'La pantalla no està connectada.';
    else if (bloquejat) text = 'La pantalla té el so bloquejat: toca-la un cop i sonarà.';
    else if (!teLaPantalla) text = 'La pantalla encara està baixant el «Bon Nadal!»…';
    else if (bnOrdre && esperant) text = 'Sonant a la pantalla…';
    else if (bnOrdre) text = 'La pantalla no ha respost. Torna-ho a provar.';
    botoBn.disabled = !m || Date.now() - finalDes < 1500;
    linia.hidden = !text;
    linia.textContent = text;
    linia.dataset.bo = fet ? 'si' : 'no';
  }
  botoBn.addEventListener('click', () => {
    if (botoBn.disabled || fase !== 'final') return;
    const id = Math.random().toString(36).slice(2, 10);
    bnOrdre = { id, enviada: Date.now() };
    veu.bonNadal(id);
    pintaBn();
    setTimeout(pintaBn, 4100); // si la pantalla no ha respost, es diu
  });
  confirma(botoApaga, 'Toca un altre cop per apagar', () => {
    if (fase === 'final') veu.apaga(rev);
  });
  botoPausa.addEventListener('click', () => {
    const s = ev.sona;
    if (!s) return;
    if (s.pausa != null) veu.continua(s);
    else veu.pausa(s);
  });
  if (veu) {
    veu.escolta((e) => {
      ev = e;
      pintaVeu();
    });
    setInterval(() => {
      if (ev.sona && fase !== 'espera') pintaVeu();
    }, 500);
  }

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
    rev = e.rev;
    if (e.fase === 'final' && fase !== 'final') {
      finalDes = Date.now();
      setTimeout(pintaVeu, 1600);
    }
    if (e.fase !== 'final') bnOrdre = null;
    fase = e.fase;
    pintaVeu();
    pintaFase();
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

    $('.encen').hidden = e.fase !== 'espera';
    $('[data-accio="sense-nom"]').disabled = e.fase !== 'llums';
    $('[data-accio="final"]').disabled = e.fase !== 'llums';
    $('.avis').hidden = e.fase !== 'espera';
  });
}
