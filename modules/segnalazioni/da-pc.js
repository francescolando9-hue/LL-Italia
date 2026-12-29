// Segnalazioni da PC (dalla 0.53.0): l'alternativa B scelta da Francesco il
// 06/12/2026, secondo il blocco «Da PC» del capitolo «App di cantiere».
//
// Sopra i 1024 px la pagina ha due colonne a destra della barra dei moduli:
//   - a sinistra l'ELENCO, con in testa «Tocca a te» e «+ Nuova segnalazione»,
//     i quattro filtri (cantiere, stato, a chi tocca, alloggio) in una griglia
//     2×2, poi le segnalazioni raggruppate per cantiere;
//   - a destra la SCHEDA aperta (quella di sempre, con la barra d'azione in
//     fondo), che scorre per conto suo.
// «Nuova segnalazione» è un pannello di 560 px che entra da destra; Esc lo chiude.
//
// Questo file non conosce il modulo: riceve da `index.js` ciò che gli serve
// (`c`), così non c'è un import circolare e la parte del telefono non cambia.
// Sotto i 1024 px nessuna di queste funzioni viene chiamata.
import { scappaHtml } from '../../core/impostazioni.js';
import { naviga } from '../../core/router.js';
import { esterno } from '../../core/accesso.js';
import { fraseMemoriaInvio, fraseMemoriaSegnalazioni } from '../../core/errori.js';

// Il motore fermo per la memoria piena: quante segnalazioni non partono, o quante foto quando la segnalazione è già
// arrivata e mancano solo quelle (parole del Designer, 29/12/2026).
function fraseMemoria(inCoda, invio) {
  if (!invio.fermoPerMemoria()) return '';
  const ferme = inCoda.filter(p => p.stato === 'in_coda' || p.stato === 'invio');
  return ferme.length > 0 && ferme.every(invio.eFoto)
    ? fraseMemoriaInvio(0, ferme.length)
    : fraseMemoriaSegnalazioni(new Set(ferme.map(p => p.idSegnalazione)).size);
}

const STATI = [
  { valore: 'Aperta', testo: 'Stato: aperte' },
  { valore: 'Chiusa', testo: 'Stato: chiuse' },
  { valore: 'Tutte', testo: 'Stato: tutte' },
];

// Elenco vuoto: con il solo filtro dello stato si dice lo stato, non «questi
// filtri» (prova, rilievo 48: dopo l'ultima chiusura, coi filtri di partenza).
const VUOTO_PER_STATO = {
  Aperta: 'Nessuna segnalazione aperta.',
  Chiusa: 'Nessuna segnalazione chiusa.',
  Tutte: 'Nessuna segnalazione.',
};
export function fraseVuoto(f) {
  if (f.passate) return 'Nessuna segnalazione aperta passata da te.';
  const soloStato = !f.commessa && !f.tocca && !f.alloggio;
  return (soloStato && VUOTO_PER_STATO[f.stato]) || 'Nessuna segnalazione con questi filtri.';
}

// «Non accettati» aperto dalla persona (0.63.1, S4): resta aperto ai ridisegni.
let rifiutatiAperti = false;

export function creaVistaPc(c) {
  // I filtri restano finché si resta nella pagina: si apre una scheda, e
  // l'elenco a sinistra è filtrato come prima.
  // `passate` (dalla 0.63.0): solo le segnalazioni che hai passato tu e ce
  // l'ha un altro — le stesse di «Segnalazioni che hai passato» in Home da PC
  // (`passateDa`, una verità sola). Si accende con «Passate da te» o con
  // `passate=me` nell'indirizzo, ed esclude «Tocca a te».
  let filtri = { commessa: '', stato: 'Aperta', tocca: '', alloggio: '', passate: '' };
  let scorrimento = 0;
  let radice = null;
  let ascoltoEsc = null;
  const togliEsc = () => {
    if (ascoltoEsc) document.removeEventListener('keydown', ascoltoEsc);
    window.removeEventListener('hashchange', togliEsc);
    ascoltoEsc = null;
  };

  const idSelezionato = () => new URLSearchParams((location.hash.split('?')[1]) || '').get('id') || '';

  // La riga di una segnalazione chiusa: stessa forma di quella delle aperte,
  // ma la pillola dice «chiusa»: «ferma da N giorni» per una chiusa mentirebbe.
  const rigaChiusa = s => `
    <li>
      <a class="segn-riga segn-urgenza-chiusa" href="${c.ROTTA}/scheda?id=${encodeURIComponent(s.idSegnalazione)}" data-urgenza="chiusa">
        <span class="segn-riga-dati">
          <span class="segn-riga-corpo">
            <span class="segn-titolo">${scappaHtml(c.titoloDi(s))}</span>
            <span class="segn-meta tenue">${scappaHtml(c.luogo(s))}${s.chiusaDa ? ` · ${scappaHtml(s.chiusaDa)}` : ''}</span>
          </span>
          <span class="segn-attesa">chiusa</span>
        </span>
        <span class="segn-freccia" aria-hidden="true">›</span>
      </a>
    </li>`;

  // Il titolo porta al solo cantiere; quando l'elenco è già il suo, è testo.
  const gruppo = g => `
    <div class="segn-tocca-cantiere" data-commessa="${scappaHtml(g.commessa)}">
      <h3>${filtri.commessa || !g.commessa ? `<span class="segn-tocca-nome">${scappaHtml(c.etichettaCantiere(g.commessa))}</span>`
    : `<a class="segn-tocca-nome segn-legame" href="${c.ROTTA}/cantiere?c=${encodeURIComponent(g.commessa)}">${scappaHtml(c.etichettaCantiere(g.commessa))}</a>`}<span class="segn-tocca-numero">${g.elenco.length}</span></h3>
      <ul class="segn-elenco">${g.elenco.map(s => (s.stato === 'Chiusa' ? rigaChiusa(s) : c.rigaSegnalazione(s))).join('')}</ul>
    </div>`;

  const menu = (id, etichetta, opzioni, scelta, primo) => `
    <select id="${id}" data-pc-filtro="${id.replace('pc-f-', '')}" aria-label="${etichetta}" title="${scappaHtml((opzioni.find(o => o.valore === scelta) || { testo: primo || '' }).testo)}">
      ${primo === null ? '' : `<option value="">${primo}</option>`}
      ${opzioni.map(o => `<option value="${scappaHtml(o.valore)}"${o.valore === scelta ? ' selected' : ''}>${scappaHtml(o.testo)}</option>`).join('')}
    </select>`;

  // --- L'elenco, a sinistra ------------------------------------------------------
  // forza: lo chiedono i filtri stessi (ridisegnare è ciò che devono fare). Una
  // rilettura in background invece non ricostruisce l'elenco mentre il fuoco è su un
  // menù: lo chiuderebbe sotto il dito. Si rifà appena il menù perde il fuoco.
  async function ridisegnaElenco(forza = false) {
    const pane = radice && radice.querySelector('#pc-elenco');
    if (!pane || !pane.isConnected) return;
    const { passi, elenco, segnalazioni } = await c.statoAttuale();
    if (!pane.isConnected) return;
    const attivo = document.activeElement;
    if (forza !== true && attivo && attivo.tagName === 'SELECT' && pane.contains(attivo)) {
      attivo.addEventListener('blur', () => { ridisegnaElenco(); }, { once: true });
      return;
    }
    const nome = c.io();
    const mie = c.toccanoA(segnalazioni, nome);
    const passate = c.passateDa(segnalazioni, nome);
    const idPassate = new Set(passate.map(s => s.idSegnalazione));
    // To do e foto di un passo rifiutato non stanno in «Da inviare»: li dice la
    // riga del passo fra i «Non accettati» (0.66.7), finché il motore li scarta.
    const inCoda = passi.filter(p => p.stato !== 'inviata' && c.invio.attesaDelPasso(p, passi) !== 'rifiutato');
    const rifiutati = passi.filter(p => p.stato === 'inviata' && c.invio.RIFIUTI_DEFINITIVI[p.esitoServer]);
    const righeRifiutati = c.righeRifiutati(rifiutati, passi);
    const memoria = fraseMemoria(inCoda, c.invio);

    // Le opzioni di ogni filtro vengono dalle segnalazioni dello stato scelto
    // (e, per l'alloggio, del cantiere scelto). Una scelta rimasta da un
    // elenco precedente che non ha più righe resta nel menù: non sparisce da
    // sotto il dito.
    const perStato = segnalazioni.filter(s => filtri.stato === 'Tutte' || s.stato === filtri.stato);
    const commesse = [...new Set(perStato.map(s => s.commessa))].sort((a, b) => String(a).localeCompare(String(b)));
    const perCantiere = perStato.filter(s => !filtri.commessa || s.commessa === filtri.commessa);
    const fTocca = c.FILTRI.find(f => f.chiave === 'tocca');
    const fAlloggio = c.FILTRI.find(f => f.chiave === 'alloggio');
    const comprendi = (opzioni, scelta, testo) => {
      if (scelta && !opzioni.some(o => o.valore === scelta)) opzioni.push({ valore: scelta, testo: testo(scelta) });
      return opzioni;
    };
    // Il menù dice sempre di cosa si tratta, anche chiuso; «a te» è il filtro di «Tocca a te».
    const opzTocca = comprendi(fTocca.opzioni(perCantiere, nome), filtri.tocca, v => v)
      .map(o => ({ valore: o.valore, testo: `Tocca a: ${o.valore === nome ? 'te' : o.valore}` }));
    const opzAlloggio = comprendi(fAlloggio.opzioni(perCantiere), filtri.alloggio, v => c.ETICHETTE_ZONA[v] || v.slice(2));
    const opzCantieri = comprendi(commesse.map(x => ({ valore: x, testo: c.etichettaCantiere(x) })), filtri.commessa, v => v);

    const visibili = perCantiere
      .filter(s => !filtri.tocca || fTocca.passa(s, filtri.tocca))
      .filter(s => !filtri.alloggio || fAlloggio.passa(s, filtri.alloggio))
      .filter(s => !filtri.passate || idPassate.has(s.idSegnalazione));
    const aperte = visibili.filter(s => s.stato !== 'Chiusa');
    const chiuse = visibili.filter(s => s.stato === 'Chiusa');
    const gruppi = [...c.gruppiToccaATe(aperte), ...c.gruppiToccaATe(chiuse)];
    const soloMie = Boolean(nome) && filtri.tocca === nome;
    const soloPassate = Boolean(nome) && filtri.passate === nome;
    // Il pulsante c'è da PC, e solo se ce n'è almeno una o il filtro è acceso.
    const pulsantePassate = c.daPc() && (soloPassate || passate.length > 0)
      ? `<button type="button" class="btn btn-secondario pc-tocca pc-passate" id="pc-passate" aria-pressed="${soloPassate}">${soloPassate ? '<span class="pc-tocca-spunta" aria-hidden="true">✓</span>' : ''}Passate da te <span class="segn-conta">${passate.length}</span></button>` : '';

    pane.innerHTML = `
      <div class="pc-elenco-testa">
        <div class="pc-testa-riga">
          <button type="button" class="btn btn-secondario pc-tocca" id="pc-tocca" aria-pressed="${soloMie}">${soloMie ? '<span class="pc-tocca-spunta" aria-hidden="true">✓</span>' : ''}Tocca a te <span class="segn-conta">${mie.length}</span></button>
          ${pulsantePassate}
          ${c.puoAprire(nome) ? `<a class="btn btn-primario" id="nuova" href="${c.ROTTA}/nuova">＋ Nuova segnalazione</a>` : ''}
        </div>
        <div class="pc-filtri">
          ${menu('pc-f-commessa', 'Cantiere', opzCantieri, filtri.commessa, 'Cantiere: tutti')}
          ${menu('pc-f-stato', 'Stato', STATI.map(s => ({ valore: s.valore, testo: s.testo })), filtri.stato, null)}
          ${menu('pc-f-tocca', 'Tocca a', opzTocca, filtri.tocca, 'Tocca a: tutti')}
          ${menu('pc-f-alloggio', 'Alloggio', opzAlloggio, filtri.alloggio, 'Alloggio: tutti')}
        </div>
      </div>
      <div class="pc-righe">
        ${inCoda.length > 0 ? `
          <section class="scheda" id="segn-coda">
            <h2>Da inviare</h2>
            ${memoria ? `<p class="avviso avviso-errore" id="memoria-invio" role="status">${scappaHtml(memoria)}</p>` : ''}
            <ul class="segn-elenco">${c.righeCoda(inCoda, new Set(segnalazioni.map(s => s.idSegnalazione))).join('')}</ul>
          </section>` : ''}
        ${rifiutati.length > 0 ? `
          <details class="scheda segn-rifiutati" id="segn-rifiutati"${rifiutatiAperti ? ' open' : ''}>
            <summary class="segn-rifiutati-riga"><span class="segn-rifiutati-segno" aria-hidden="true"></span><span class="segn-rifiutati-titolo">${esterno() ? 'Non inviati' : 'Non accettati'} · ${righeRifiutati.filter(r => !r.includes('data-tolta')).length}</span><span class="segn-rifiutati-freccia" aria-hidden="true">›</span></summary>
            <ul class="segn-elenco">${righeRifiutati.join('')}</ul>
          </details>` : ''}
        ${gruppi.length > 0
    ? `<div class="segn-tocca pc-gruppi" id="pc-gruppi">${gruppi.map(gruppo).join('')}</div>`
    : `<p class="tenue pc-vuoto" id="segn-nessuna">${fraseVuoto(filtri)}</p>`}
      </div>
      <div class="pc-piede">
        <p class="tenue" id="segn-lettura">${elenco.lettoIl ? c.fraseElencoAggiornato(elenco.lettoIl) : 'Elenco non ancora letto'}</p>
        <button class="btn btn-secondario" id="aggiorna" type="button">Aggiorna l'elenco</button>
        ${c.sezioneNotifiche(nome)}
        <a class="btn btn-secondario" href="${c.ROTTA}/impostazioni">Impostazioni</a>
      </div>`;

    const scelta = idSelezionato();
    if (scelta) {
      const riga = [...pane.querySelectorAll('a.segn-riga')].find(a => a.getAttribute('href').endsWith(`id=${encodeURIComponent(scelta)}`));
      if (riga) riga.setAttribute('aria-current', 'true');
    }
    pane.scrollTop = scorrimento;
    // «Non accettati» chiuso in una riga (0.63.1, S4): aperto, resta aperto ai
    // ridisegni («Togli la riga» e «Annulla» ridisegnano l'elenco). Le righe tolte
    // da poco, che aspettano i 5 secondi, non si contano nel numero.
    const rifiutatiEl = pane.querySelector('#segn-rifiutati');
    if (rifiutatiEl) rifiutatiEl.addEventListener('toggle', () => { rifiutatiAperti = rifiutatiEl.open; });

    pane.querySelectorAll('[data-pc-filtro]').forEach(s => s.addEventListener('change', () => {
      filtri[s.dataset.pcFiltro] = s.value;
      // Cambiando cantiere l'alloggio scelto non vale più.
      if (s.dataset.pcFiltro === 'commessa') filtri.alloggio = '';
      ridisegnaElenco(true).then(() => { const dopo = pane.querySelector(`#${s.id}`); if (dopo) dopo.focus(); });
    }));
    // Gli altri filtri restano: `vistaCantiere` riparte da capo solo se il cantiere cambia.
    pane.querySelectorAll('.segn-tocca-cantiere h3 a').forEach(a => a.addEventListener('click', evento => {
      if (evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
      filtri.commessa = a.closest('.segn-tocca-cantiere').dataset.commessa;
      filtri.alloggio = '';
      // Se l'indirizzo è già quello, il browser non ridisegna.
      if (a.getAttribute('href') === location.hash) { evento.preventDefault(); ridisegnaElenco(true); }
    }));
    const bottonePassate = pane.querySelector('#pc-passate');
    if (bottonePassate) bottonePassate.addEventListener('click', () => {
      filtri.passate = soloPassate ? '' : nome;
      if (filtri.passate) filtri.tocca = '';
      ridisegnaElenco(true).then(() => { const dopo = pane.querySelector('#pc-passate'); if (dopo) dopo.focus(); });
    });
    pane.querySelector('#pc-tocca').addEventListener('click', () => {
      filtri.tocca = soloMie ? '' : nome;
      if (filtri.tocca) filtri.passate = '';
      ridisegnaElenco(true).then(() => { const dopo = pane.querySelector('#pc-tocca'); if (dopo) dopo.focus(); });
    });
    c.collegaElenco(pane, nome, ridisegnaElenco);
  }

  // --- Lo scheletro a due colonne ----------------------------------------------------
  function scheletro(el, { dettaglio = '', pannello = false } = {}) {
    c.assicuraStile();
    // Al telefono (P15, Francesco 08/12/2026: «subito in questa versione»): lo
    // stesso elenco coi quattro filtri, in una colonna sola; la scheda si apre
    // nella sua pagina, come prima. Sparisce il passo della scelta del cantiere.
    if (!c.daPc()) {
      el.classList.remove('vista-larga');
      el.innerHTML = '<section class="pc-elenco segn-una-colonna" id="pc-elenco" aria-label="Elenco delle segnalazioni"></section>';
      radice = el;
      return;
    }
    el.classList.add('vista-larga');
    el.innerHTML = `
      <div class="pc-segn">
        <aside class="pc-elenco" id="pc-elenco" aria-label="Elenco delle segnalazioni"></aside>
        <section class="pc-scheda" id="pc-scheda" aria-label="Scheda della segnalazione">${dettaglio}</section>
      </div>
      ${pannello ? `
      <div class="pc-pannello" id="pc-pannello" role="dialog" aria-modal="false" aria-label="Nuova segnalazione">
        <div id="pc-nuova"></div>
      </div>` : ''}`;
    radice = el;
    const pane = el.querySelector('#pc-elenco');
    pane.addEventListener('scroll', () => { scorrimento = pane.scrollTop; }, { passive: true });
  }

  const vuoto = (titolo, frase) => `
    <section class="scheda pc-vuoto-scheda">
      <h2>${titolo}</h2>
      ${frase ? `<p class="tenue">${frase}</p>` : ''}
    </section>`;

  // #/segnalazioni
  async function vistaElenco(el) {
    scheletro(el, { dettaglio: vuoto('Scegli una segnalazione dall\'elenco', '') });
    await ridisegnaElenco();
  }

  // #/segnalazioni/cantiere?c=MNG[&tocca=me]: l'elenco già filtrato.
  async function vistaCantiere(el, parametri) {
    const commessa = parametri.get('c') || '';
    // Lo stesso cantiere di prima (si torna dalla sua scheda): i filtri restano. Un
    // cantiere diverso riparte dalle aperte (revisione B, osservazione 2).
    if (filtri.commessa !== commessa) filtri = { commessa, stato: 'Aperta', tocca: '', alloggio: '', passate: '' };
    if (parametri.get('tocca') === 'me' && c.io()) { filtri.tocca = c.io(); filtri.passate = ''; }
    // Da «Vedi tutte» delle segnalazioni passate, in Home da PC (0.63.0).
    if (parametri.get('passate') === 'me' && c.io()) { filtri = { ...filtri, stato: 'Aperta', tocca: '', passate: c.io() }; }
    scorrimento = 0;
    await vistaElenco(el);
  }

  // #/segnalazioni/scheda?id=…
  async function vistaScheda(el, sotto, parametri) {
    scheletro(el);
    await Promise.all([ridisegnaElenco(), c.vistaScheda(radice.querySelector('#pc-scheda'), sotto, parametri)]);
  }

  // #/segnalazioni/nuova: l'elenco resta, il pannello entra da destra. Esc lo chiude.
  async function vistaNuova(el) {
    scheletro(el, { dettaglio: vuoto('Nuova segnalazione', 'Compila il pannello a destra.'), pannello: true });
    // Esc chiude il pannello solo se il fuoco non è su un campo o un menù (lì Esc
    // chiude il menù) e se non c'è niente scritto: una bozza non si butta per sbaglio.
    // Un solo ascoltatore alla volta; esce con la pagina.
    togliEsc();
    const bozza = () => [...radice.querySelectorAll('#pc-nuova textarea, #pc-nuova input[type="text"], #pc-nuova input:not([type])')].some(campo => campo.value.trim() !== '');
    const chiudi = evento => {
      if (evento.key !== 'Escape' || evento.defaultPrevented) return;
      if (evento.target && evento.target.closest && evento.target.closest('select, input, textarea')) return;
      if (bozza()) return;
      togliEsc();
      naviga(c.ROTTA);
    };
    ascoltoEsc = chiudi;
    document.addEventListener('keydown', chiudi);
    window.addEventListener('hashchange', togliEsc);
    c.vistaNuova(radice.querySelector('#pc-nuova'));
    const primo = radice.querySelector('#pc-nuova select, #pc-nuova input, #pc-nuova textarea');
    if (primo) primo.focus();
    await ridisegnaElenco();
  }

  return { vistaElenco, vistaCantiere, vistaScheda, vistaNuova, ridisegnaElenco };
}
