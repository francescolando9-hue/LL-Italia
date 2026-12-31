// Stato fatture da PC (dalla 0.54.0): il layout B del blocco «Da PC» del
// capitolo «App di cantiere» del master grafico (Francesco, 06/12/2026:
// «Stato fatture B»).
//
// Sopra i 1024 px la ricerca e i risultati stanno nella stessa pagina:
//   - in alto la fascia della ricerca: «Cantiere: …» e «Stato: …» col segno ▾,
//     il campo «Fornitore» (almeno 3 lettere), «Cerca» pieno blu; sotto, dopo una ricerca che ha
//     guardato solo il cantiere principale, «Una fattura su più cantieri si trova sotto…»;
//   - poi il conteggio e la riga su dove si aprono le fatture (dalla 0.56.0
//     dipende dai link: `fraseApertura` in index.js);
//   - poi la tabella: Fornitore (al massimo 34 ch), Numero, Data, Importo (a
//     destra, cifre tabellari), Stato (la pillola coi segni), Pagata il, e la
//     colonna azione da 186 px con «Apri la fattura», secondario. Le
//     intestazioni ordinano al clic; «—» dove manca un valore; senza copia
//     leggibile nella colonna azione non c'è niente.
// Invio nel campo fa partire la ricerca (è un modulo HTML: lo fa il browser).
//
// Stessi dati, stessa chiamata e stesse regole della 0.52.0: la richiesta è
// `chiama('cerca', filtri)`, «Altre» continua con il `continua` del server.
// L'ordinamento al clic riordina solo le righe già arrivate, sul dispositivo:
// non è una ricerca nuova e non cambia cosa chiede l'app al server.
//
// Questo file non conosce il modulo: riceve da `index.js` ciò che gli serve
// (`c`), così non c'è un import circolare. Sotto i 1024 px non è chiamato.

import { creaColonnaPdf } from './validazione.js';
import { comandoScheda, clicSemplice, cercaDelFornitore, scadutePrima } from './servizio.js';
import { creaManiglia } from '../../core/larghezze.js';
import { chiediPaginaMinima } from '../../core/barra-moduli.js';

// La pagina divisa, coi margini: quella che c'è a 1.280 con la barra di partenza. Tabella e PDF tengono le loro minime.
const PAGINA_DIVISA = 1064;

// Le colonne che si ordinano. `verso` è l'ordine della colonna al clic (segno ↓,
// «ordinata per questa»): il testo dalla A alla Z, date e importi dal più
// recente o dal più alto. Come il master («col segno ↕ o ↓») c'è un verso solo:
// un clic sulla colonna già ordinata non cambia niente. Il verso rovesciato
// (segno ↑) è una proposta al Designer, non è nell'app.
// La lista arriva dal server già per data, la più recente prima: è l'ordine di
// partenza, e l'intestazione «Data» lo dice col segno ↓.
export const COLONNE = [
  { chiave: 'fornitore', titolo: 'Fornitore', tipo: 'testo', verso: 1 },
  { chiave: 'numero', titolo: 'Numero', tipo: 'testo', verso: 1 },
  { chiave: 'data', titolo: 'Data', tipo: 'data', verso: -1 },
  // «Importo €» (P10): il «€» nell'intestazione, nelle celle solo la cifra.
  { chiave: 'totale', titolo: 'Importo €', tipo: 'numero', verso: -1 },
  { chiave: 'stato', titolo: 'Stato', tipo: 'testo', verso: 1 },
  { chiave: 'pagataIl', titolo: 'Pagata il', tipo: 'data', verso: -1 },
];
export const ORDINE_INIZIALE = 'data';
// Arrivando dalla pagina «Fornitore»: le scadute prima, come nel suo riquadro. Non è una colonna.
const SCADUTE = 'scadute';

// Le minime delle colonne quando si trascinano (Designer, 08/12/2026 20:34).
// Importo e Stato non hanno un numero: la minima è la cifra e la pillola più
// larghe della pagina, perché non si troncano mai. Le date non vanno a capo:
// la loro minima è anche la data scritta intera. PDF accanto: almeno 420.
export const MINIME_COLONNE = { fornitore: 120, numero: 90, data: 100, pagataIl: 100 };
export const MINIMA_PDF = 420;
const STACCO_DIVISA = 24;

// Vuoto è ciò che a video diventa «—»: per le date anche una data che non è
// ISO (la tabella non la sa scrivere, quindi non la può nemmeno ordinare).
const DATA_ISO = /^\d{4}-\d{2}-\d{2}/;
const vuoto = (v, tipo) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '')
  || (typeof v === 'number' && !Number.isFinite(v))
  || (tipo === 'data' && !DATA_ISO.test(String(v)));

// Ordina una copia delle righe. Le righe senza il valore stanno sempre in fondo:
// un «—» in cima non dice niente. A parità resta l'ordine di arrivo
// (l'ordinamento di JavaScript è stabile).
export function ordinaRighe(righe, chiave) {
  if (chiave === SCADUTE) return scadutePrima(righe);
  const colonna = COLONNE.find(x => x.chiave === chiave) || COLONNE[2];
  const { verso } = colonna;
  const confronta = (a, b) => {
    if (colonna.tipo === 'numero') return a - b;
    // Le date arrivano ISO (AAAA-MM-GG…): l'ordine del testo è quello del tempo.
    if (colonna.tipo === 'data') return String(a).localeCompare(String(b));
    return String(a).localeCompare(String(b), 'it', { numeric: true, sensitivity: 'base' });
  };
  return righe.map((r, i) => ({ r, i })).sort((x, y) => {
    const a = x.r[colonna.chiave];
    const b = y.r[colonna.chiave];
    if (vuoto(a, colonna.tipo) && vuoto(b, colonna.tipo)) return x.i - y.i;
    if (vuoto(a, colonna.tipo)) return 1;
    if (vuoto(b, colonna.tipo)) return -1;
    return confronta(a, b) * verso || x.i - y.i;
  }).map(x => x.r);
}

// La nota sotto la tabella: una frase sola, al massimo 72 ch, con l'ora come
// nella Home («alle 21:00»), senza «estratto» né la descrizione della lista
// (master, 06/12). La funzione manda `aggiornata` come «GG/MM/AAAA HH:MM».
// Un valore in altra forma si mostra com'è, tagliato: non si inventa una data.
export function fraseAggiornata(valore) {
  const testo = String(valore === null || valore === undefined ? '' : valore).trim();
  if (!testo) return 'Data dell\'aggiornamento non indicata dalla lista.';
  const m = /^(\d{2}\/\d{2}\/\d{4}) (\d{2}:\d{2})$/.exec(testo);
  if (m) return `Stato dei pagamenti aggiornato il ${m[1]} alle ${m[2]}.`;
  return `Stato dei pagamenti aggiornato: ${testo.length > 36 ? `${testo.slice(0, 35)}…` : `${testo}.`}`;
}

export function vistaRicercaPc(el, info, c, { filtri: iniziali = null } = {}) {
  // Dalla 0.58.1 le stesse scelte del telefono (servizio.js, STATI_FILTRO).
  const delMenu = c.statiDelMenu(info);
  let filtri = iniziali;
  // Lo stato arrivato con l'indirizzo («Ancora da pagare», dalla pagina «Fornitore») si vede nel menù.
  const stati = filtri && filtri.stato && !delMenu.includes(filtri.stato) ? [filtri.stato, ...delMenu] : delMenu;
  let nomeCercato = filtri && filtri.idFornitore ? c.FORNITORE_SCELTO : ''; // il nome del fornitore cercato per numero, dalla risposta
  let righe = [];
  let ordine = filtri && filtri.idFornitore ? SCADUTE : ORDINE_INIZIALE;
  let aggiornata = null;
  const T = '—';
  // Dalla 0.62.0 (rinnovo V8, Francesco 08/12/2026 alle 23:26): la scheda
  // aperta da qui ha nella barra i risultati di questa ricerca, nell'ordine
  // della tabella, col filtro in breve in testa; Precedente e Successiva li
  // scorrono. Solo in memoria, come i filtri (niente copie).
  let mostrate = [];
  let ceNeSonoAltre = false;
  const listaPerLaBarra = () => {
    const f = filtri || {};
    const cantiere = f.cantiere ? (c.CANTIERI.find(x => x.codice === f.cantiere) || {}).etichetta || f.cantiere : '';
    const parti = [f.stato || 'tutti gli stati', cantiere || 'tutti i cantieri', f.fornitore || nomeCercato ? `«${f.fornitore || nomeCercato}»` : ''].filter(Boolean);
    const breve = parti.join(' · ');
    return {
      breve: breve.charAt(0).toUpperCase() + breve.slice(1),
      righe: mostrate.map(r => ({ chiave: r.chiave || '', fornitore: r.fornitore || '', totale: r.totale, stato: r.stato || '' })),
      altre: ceNeSonoAltre,
    };
  };

  el.classList.add('vista-larga', 'vista-scorre');
  const opzioni = (prima, voci, scelta) => `<option value="">${prima}</option>${voci.map(v => `<option value="${c.scappaHtml(v.valore)}"${v.valore === scelta ? ' selected' : ''}>${c.scappaHtml(v.testo)}</option>`).join('')}`;
  el.innerHTML = `
    <div class="sf-pc" id="sf-ricerca">${c.testa || ''}
      <form class="scheda sf-pc-fascia" id="sf-modulo">
        <div class="sf-pc-fila">
          <label class="sf-pc-chip">
            <select id="sf-cantiere" aria-label="Cantiere">${opzioni('Cantiere: tutti', c.CANTIERI.map(x => ({ valore: x.codice, testo: `Cantiere: ${x.etichetta}` })), filtri && filtri.cantiere)}</select>
            <span class="sf-pc-giu" aria-hidden="true">&#9662;</span>
          </label>
          <label class="sf-pc-chip">
            <select id="sf-stato" aria-label="Stato">${opzioni('Stato: tutti', stati.map(s => ({ valore: s, testo: `Stato: ${s}` })), filtri && filtri.stato)}</select>
            <span class="sf-pc-giu" aria-hidden="true">&#9662;</span>
          </label>
          <input id="sf-fornitore" class="sf-pc-fornitore" type="search" autocomplete="off" aria-label="Fornitore" placeholder="Fornitore: almeno 3 lettere del nome" value="${c.scappaHtml((filtri && filtri.fornitore) || nomeCercato)}">
          <button class="btn btn-primario sf-pc-cerca" id="sf-cerca" type="submit">Cerca</button>
        </div>
        <p class="tenue sf-pc-nota nascosto" id="sf-principale">${c.scappaHtml(c.FRASE_PRINCIPALE)}</p>
      </form>
      <div id="sf-esito"></div>
      <div id="sf-risultati" class="nascosto" aria-live="polite">
        <div class="sf-pc-meta">
          <p id="sf-conta" class="sf-conta"></p>
          <p id="sf-prime" class="sf-prime tenue nascosto"></p>
          <p id="sf-solo-ufficio" class="sf-solo-ufficio nascosto"></p>
        </div>
        <div class="sf-pc-corpo" id="sf-corpo">
          <div class="sf-pc-sinistra">
            <section class="scheda sf-pc-tabella-scheda">
              <table class="sf-tabella" id="sf-tabella">
                <thead><tr id="sf-intestazioni"></tr></thead>
                <tbody id="sf-elenco"></tbody>
              </table>
            </section>
            <div id="sf-coda"></div>
            <p class="tenue" id="sf-aggiornata"></p>
          </div>
          <section class="sf-pc-pdf nascosto" id="sf-pc-pdf" aria-label="La fattura">
            <button type="button" class="btn btn-secondario sf-pc-torna" id="sf-pc-torna">‹ Torna ai risultati</button>
            <div class="sf-v-fattura" id="sf-pc-pdf-colonna"></div>
          </section>
        </div>
      </div>
    </div>`;

  const pagina = el.querySelector('#sf-ricerca');
  const ancora = () => el.contains(pagina);

  // --- Il PDF dentro l'app (dalla 0.61.0) ---------------------------------------------
  // Francesco, 08/12/2026: «voglio rimanere nell'app»; indicazioni del Designer
  // delle 20:05 (punto 2). «Apri la fattura» divide la pagina: a sinistra la
  // tabella (760 da 1900 px, 580 sotto, senza «Pagata il» né la colonna azione,
  // e sotto i 1900 senza «Data»), a destra la colonna del PDF, ferma mentre la
  // tabella scorre. Con la pagina divisa si apre toccando la riga intera; anche
  // le righe senza copia, che mostrano il caso. Sotto i 1280 px il PDF prende
  // tutta l'area, con «‹ Torna ai risultati». «Chiudi la fattura» ed Esc tornano
  // alla tabella intera allo stesso punto di scorrimento.
  // Il PDF arriva dalla funzione (azione `copia`): dalla 0.61.0 lo dà a chiunque
  // ha Stato fatture («Tutti dovrebbero poterle vedere», Francesco, 08/12).
  const corpo = el.querySelector('#sf-corpo');
  const zonaPdf = el.querySelector('#sf-pc-pdf');
  let aperta = '';
  // «Apri la scheda» nella riga del titolo, per chi lo ha nella tabella intera
  // (Designer, 08/12 20:29): il giro di Francesco è cerca, guarda, gira.
  const pdf = creaColonnaPdf(el.querySelector('#sf-pc-pdf-colonna'), c, {
    amministra: Boolean(c.amministra), diretto: true, chiudi: () => chiudiPdf(),
    apriScheda: c.amministra ? chiave => c.apriScheda(chiave, listaPerLaBarra()) : null,
  });
  el.querySelector('#sf-pc-torna').addEventListener('click', () => chiudiPdf());

  // --- Le larghezze a trascinamento (dalla 0.61.0) --------------------------------------
  // Francesco, 08/12/2026: «devo poter gestire la larghezza delle varie colonne a
  // piacimento con un drag molto semplice». Due posti: lo stacco fra la tabella e
  // il PDF (pagina divisa) e le intestazioni (tabella intera). Le misure stanno
  // nel browser; i massimi lasciano alle altre la loro minima: mai scorrimento
  // orizzontale.
  const sinistra = el.querySelector('.sf-pc-sinistra');
  const tabella = el.querySelector('#sf-tabella');
  const w = x => x.getBoundingClientRect().width;
  const visibili = sel => [...el.querySelectorAll(sel)].filter(x => x.getClientRects().length > 0);
  const diviso = () => corpo.classList.contains('sf-pc-diviso');
  // La misura naturale del contenuto più largo di una colonna, con l'imbottitura.
  const naturale = chiave => {
    const r = document.createRange();
    let max = 0;
    for (const x of visibili(`#sf-tabella .sf-col-${chiave}`)) {
      const dentro = x.querySelector('.sf-ordina') || x;
      r.selectNodeContents(dentro);
      const pad = e => {
        const s = getComputedStyle(e);
        return parseFloat(s.paddingLeft) + parseFloat(s.paddingRight) + parseFloat(s.borderLeftWidth) + parseFloat(s.borderRightWidth);
      };
      // Il segno d'ordine di sinistra (0.79.0, Tabella Centrata Rule) è uno ::before: l'intervallo del testo non lo conta, la colonna sì.
      let spazio = 0;
      if (dentro !== x) {
        const prima = getComputedStyle(dentro, '::before');
        if (prima.display !== 'none' && prima.content !== 'none') spazio = (parseFloat(prima.width) || 0) + (parseFloat(getComputedStyle(dentro).columnGap) || 0);
      }
      max = Math.max(max, r.getBoundingClientRect().width + spazio + pad(dentro) + (dentro === x ? 0 : pad(x)));
    }
    return Math.ceil(max);
  };
  const minimaColonna = chiave => {
    if (chiave === 'totale' || chiave === 'stato' || chiave === 'azione') return naturale(chiave);
    const m = MINIME_COLONNE[chiave] || 90;
    return chiave === 'data' || chiave === 'pagataIl' ? Math.max(m, naturale(chiave)) : m;
  };
  const chiaveDi = th => (th.className.match(/sf-col-([A-Za-z]+)/) || [])[1];
  // La tabella divisa: la somma delle minime delle sue colonne, con l'imbottitura.
  const minimaTabella = () => {
    const th = visibili('#sf-intestazioni th');
    const colonne = th.reduce((t, x) => t + w(x), 0);
    return Math.ceil(th.reduce((t, x) => t + minimaColonna(chiaveDi(x)), 0) + (w(sinistra) - colonne));
  };
  corpo.style.position = 'relative';
  creaManiglia(corpo, {
    vista: 'cerca-divisa', nome: 'tabella', colonna: () => sinistra,
    applica: px => (px === null ? corpo.style.removeProperty('--sf-larg-tabella') : corpo.style.setProperty('--sf-larg-tabella', `${Math.round(px)}px`)),
    bordo: () => (diviso() && sinistra.getClientRects().length > 0 && w(sinistra) > 0 && zonaPdf.getClientRects().length > 0
      ? sinistra.getBoundingClientRect().right - corpo.getBoundingClientRect().left + STACCO_DIVISA / 2 : null),
    minimo: minimaTabella,
    massimo: () => w(corpo) - STACCO_DIVISA - MINIMA_PDF,
    osserva: [sinistra, zonaPdf], scorre: el, classe: 'sf-maniglia-stacco',
  });
  // Le intestazioni: la maniglia sul bordo destro, solo al passaggio; la colonna
  // azione non ce l'ha. Con la pagina divisa no: lì conta lo stacco.
  // Appena una colonna ha una misura scelta, la tabella passa a misure fisse
  // (disponi): una colonna trascinata di 100 px si allarga di 100 px, e non di
  // una parte decisa dal browser.
  let testate = [];
  const misure = {};
  const intestazioniVisibili = () => visibili('#sf-intestazioni th');
  function disponi() {
    const th = [...el.querySelectorAll('#sf-intestazioni th')];
    for (const x of th) x.style.width = '';
    tabella.classList.remove('sf-tabella-misurata', 'sf-fornitore-largo');
    if (diviso() || !Object.keys(misure).length) return;
    // Le misure del browser, poi quelle scelte; ciò che manca o avanza lo danno
    // o lo prendono le colonne senza misura scelta, mai sotto la loro minima.
    const vis = intestazioniVisibili();
    const fin = new Map(vis.map(x => [x, misure[chiaveDi(x)] || w(x)]));
    const libere = vis.filter(x => !misure[chiaveDi(x)]);
    let resto = w(tabella) - [...fin.values()].reduce((t, v) => t + v, 0);
    if (resto < 0) {
      for (const x of libere) {
        const giu = Math.min(-resto, fin.get(x) - minimaColonna(chiaveDi(x)));
        if (giu > 0) {
          fin.set(x, fin.get(x) - giu);
          resto += giu;
        }
        if (resto >= 0) break;
      }
    } else if (resto > 0) {
      const prende = libere.find(x => chiaveDi(x) === 'fornitore') || libere.find(x => chiaveDi(x) === 'azione') || vis[vis.length - 1];
      if (prende) fin.set(prende, fin.get(prende) + resto);
    }
    tabella.classList.add('sf-tabella-misurata');
    if (misure.fornitore) tabella.classList.add('sf-fornitore-largo');
    for (const [x, v] of fin) x.style.width = `${Math.floor(v)}px`;
  }
  function maniglieIntestazioni() {
    for (const m of testate) m.togli();
    testate = [];
    for (const th of el.querySelectorAll('#sf-intestazioni th')) {
      const chiave = chiaveDi(th);
      if (!chiave || chiave === 'azione') continue;
      testate.push(creaManiglia(th, {
        vista: 'cerca-tabella', nome: chiave, colonna: () => th, classe: 'sf-maniglia-testa', suggerimento: '',
        applica: px => {
          if (px === null) delete misure[chiave];
          else misure[chiave] = Math.round(px);
          disponi();
        },
        bordo: () => (diviso() || !th.getClientRects().length ? null : w(th)),
        minimo: () => minimaColonna(chiave),
        // Le altre colonne scendono fino alla loro minima; quelle con una misura
        // scelta la tengono.
        massimo: () => w(tabella) - intestazioniVisibili().filter(x => x !== th)
          .reduce((t, x) => t + (misure[chiaveDi(x)] || minimaColonna(chiaveDi(x))), 0),
      }));
    }
  }
  // Con la pagina divisa le misure della tabella intera non valgono; si
  // rimettono alla chiusura.
  function intestazioniDivise(si) {
    // Le maniglie delle intestazioni si tolgono subito: quella dell'ultima
    // colonna visibile uscirebbe dalla tabella.
    if (si) {
      disponi();
      for (const m of testate) m.posa();
    } else for (const m of testate) m.riadatta();
  }
  const scorrimento = () => el.scrollTop;
  function evidenzia() {
    for (const tr of el.querySelectorAll('#sf-elenco tr')) {
      if (tr.dataset.chiave) tr.tabIndex = aperta ? 0 : -1;
      const questa = Boolean(aperta) && tr.dataset.chiave === aperta;
      tr.classList.toggle('sf-pc-riga-aperta', questa);
      if (questa) tr.setAttribute('aria-current', 'true');
      else tr.removeAttribute('aria-current');
    }
  }
  function apriPdf(r) {
    if (!r || !r.chiave) return;
    if (aperta === r.chiave) return;
    const primaVolta = !aperta;
    if (primaVolta) tornaA = scorrimento();
    aperta = r.chiave;
    corpo.classList.add('sf-pc-diviso');
    // Sotto i 1.280 il PDF prende tutta l'area e non serve altro spazio.
    chiediPaginaMinima(window.innerWidth >= 1280 ? PAGINA_DIVISA : null);
    zonaPdf.classList.remove('nascosto');
    intestazioniDivise(true);
    evidenzia();
    const fornitore = r.fornitore ? `<span class="sf-pc-pdf-fornitore"> · ${c.scappaHtml(r.fornitore)}</span>` : '';
    pdf.mostra(r.chiave, r.chiave, `Fattura ${c.scappaHtml(r.numero || '—')}${fornitore}`, {
      id: r.id,
      collegamento: r.fattura, senzaCopia: !c.copiaApribile(r.fattura),
    });
    if (primaVolta) document.addEventListener('keydown', esc);
  }
  let tornaA = 0;
  function chiudiPdf() {
    if (!aperta) return;
    const riga = aperta;
    aperta = '';
    pdf.libera();
    corpo.classList.remove('sf-pc-diviso');
    chiediPaginaMinima(null);
    zonaPdf.classList.add('nascosto');
    intestazioniDivise(false);
    document.removeEventListener('keydown', esc);
    evidenzia();
    el.scrollTop = tornaA;
    const tr = [...el.querySelectorAll('#sf-elenco tr')].find(x => x.dataset.chiave === riga);
    const fuoco = tr && (tr.querySelector('.sf-apri-pdf') || tr);
    if (fuoco) fuoco.focus({ preventScroll: true });
  }
  function esc(e) {
    if (!ancora()) {
      document.removeEventListener('keydown', esc);
      return;
    }
    if (e.key === 'Escape' && aperta) chiudiPdf();
  }

  // --- Intestazioni: un pulsante per colonna, col segno dell'ordine
  function disegnaIntestazioni() {
    el.querySelector('#sf-intestazioni').innerHTML = `${COLONNE.map(col => {
      const attiva = ordine === col.chiave;
      const aria = attiva ? ` aria-sort="${col.verso === 1 ? 'ascending' : 'descending'}"` : '';
      const segno = attiva ? '↓' : '↕';
      return `<th scope="col" class="sf-col-${col.chiave}"${aria}><button type="button" class="sf-ordina" data-colonna="${col.chiave}">${col.titolo} <span class="sf-segno-ordine" aria-hidden="true">${segno}</span></button></th>`;
    }).join('')}<th scope="col" class="sf-col-azione" aria-label="Fattura"></th>`;
    for (const b of el.querySelectorAll('.sf-ordina')) {
      b.addEventListener('click', () => {
        const chiave = b.dataset.colonna;
        if (ordine === chiave) return;
        ordine = chiave;
        disegnaTabella();
        const dopo = el.querySelector(`.sf-ordina[data-colonna="${chiave}"]`);
        if (dopo) dopo.focus();
      });
    }
    maniglieIntestazioni();
    if (diviso()) intestazioniDivise(true);
  }

  const cella = (classe, testo) => `<td class="${classe}">${testo || T}</td>`;
  function disegnaTabella() {
    disegnaIntestazioni();
    const ordinate = ordinaRighe(righe, ordine);
    mostrate = ordinate;
    el.querySelector('#sf-elenco').innerHTML = ordinate.map((r, i) => {
      const copia = c.copiaApribile(r.fattura);
      // Dalla 0.61.0 «Apri la fattura» apre il PDF dentro l'app (dalla funzione,
      // per chiave). Una riga senza chiave tiene il collegamento di prima.
      const apri = !copia ? ''
        : r.chiave ? `<button type="button" class="btn btn-secondario sf-apri sf-apri-pdf" data-i="${i}">Apri la fattura</button>`
          : `<a class="btn btn-secondario sf-apri" href="${c.scappaHtml(copia)}" target="_blank" rel="noopener noreferrer">Apri la fattura</a>`;
      return `
      <tr class="sf-pc-riga"${r.chiave ? ` data-chiave="${c.scappaHtml(r.chiave)}" data-i="${i}"` : ''}>
        ${cella('sf-col-fornitore', `${r.fornitore ? `<span class="sf-fornitore-testo">${c.nomeFornitore(r)}</span>` : T}<span class="sf-pc-sotto">${c.scappaHtml(r.numero || T)}${r.data ? ` · ${c.dataIt(r.data)}` : ''}</span>`)}
        ${cella('sf-col-numero', c.scappaHtml(r.numero || ''))}
        ${cella('sf-col-data', c.dataIt(r.data))}
        <td class="sf-col-totale">${c.cifra(r.totale)}</td>
        ${cella('sf-col-stato', r.stato ? `<span class="sf-stato ${c.classeStato(r.stato)}">${c.segnoStato(r.stato)}${c.scappaHtml(r.stato)}</span>` : '')}
        ${cella('sf-col-pagataIl', c.dataIt(r.pagataIl))}
        <td class="sf-col-azione">${apri}${c.amministra && r.chiave ? `<${comandoScheda(r.id).apre} class="btn btn-secondario sf-apri sf-apri-scheda" data-chiave="${c.scappaHtml(r.chiave)}">Apri la scheda</${comandoScheda(r.id).chiude}>` : ''}</td>
      </tr>`;
    }).join('');
    // Dalla 0.60.0, per chi amministra: la scheda della fattura (gira, valida).
    for (const b of el.querySelectorAll('.sf-apri-scheda')) {
      b.addEventListener('click', ev => {
        if (!clicSemplice(ev)) return;
        ev.preventDefault();
        c.apriScheda(b.dataset.chiave, listaPerLaBarra());
      });
    }
    for (const b of el.querySelectorAll('.sf-apri-pdf')) b.addEventListener('click', () => apriPdf(ordinate[Number(b.dataset.i)]));
    // Con la pagina divisa si apre toccando la riga intera (anche da tastiera).
    for (const tr of el.querySelectorAll('#sf-elenco tr[data-chiave]')) {
      const r = ordinate[Number(tr.dataset.i)];
      tr.addEventListener('click', e => {
        if (!corpo.classList.contains('sf-pc-diviso') || e.target.closest('button, a')) return;
        apriPdf(r);
      });
      tr.addEventListener('keydown', e => {
        if (corpo.classList.contains('sf-pc-diviso') && (e.key === 'Enter' || e.key === ' ') && e.target === tr) {
          e.preventDefault();
          apriPdf(r);
        }
      });
    }
    evidenzia();
  }

  async function carica(continua) {
    const esito = el.querySelector('#sf-esito');
    const pulsante = continua ? el.querySelector('#sf-altre') : el.querySelector('#sf-cerca');
    if (pulsante) pulsante.disabled = true;
    c.avviso(esito, '');
    try {
      const r = await (filtri.idFornitore ? cercaDelFornitore : c.cercaFatture)({ ...filtri, ...(continua ? { continua } : {}) });
      if (!ancora()) return;
      nomeCercato = filtri.idFornitore ? r.fornitore.nome || c.FORNITORE_SCELTO : '';
      if (nomeCercato && !continua) el.querySelector('#sf-fornitore').value = nomeCercato;
      el.querySelector('#sf-principale').classList.toggle('nascosto', !c.soloPrincipale(filtri, r));
      righe = continua ? [...righe, ...r.righe] : [...r.righe];
      ceNeSonoAltre = Boolean(r.continua);
      if (!continua) aggiornata = r;
      if (ordine === SCADUTE && !filtri.idFornitore) ordine = ORDINE_INIZIALE;
      el.querySelector('#sf-risultati').classList.remove('nascosto');
      disegnaTabella();
      el.querySelector('#sf-tabella').classList.toggle('nascosto', righe.length === 0);
      c.scriviConteggio(el, righe.length, r.continua);
      // Dalla 0.61.0 da PC le fatture si aprono dentro l'app, dalla funzione: la
      // riga su dove si aprono (ufficio, account) non serve più. Resta al telefono.
      // Si scrive (o si toglie) solo per le righe che tengono il collegamento.
      c.scriviFraseApertura(el, righe.filter(r => !r.chiave));
      el.querySelector('#sf-coda').innerHTML = r.continua
        ? '<button class="btn btn-secondario sf-pc-altre" id="sf-altre" type="button">Altre</button>' : '';
      const altre = el.querySelector('#sf-altre');
      if (altre) altre.addEventListener('click', () => carica(r.continua));
      const a = aggiornata || {};
      el.querySelector('#sf-aggiornata').textContent = fraseAggiornata(a.aggiornata);
    } catch (e) {
      // Una ricerca nuova non riuscita lascia la fascia com'è, con la frase del
      // caso; su «Altre» le righe già mostrate restano, perché sono di quei filtri.
      if (['non_abilitato', 'telefono_sconosciuto'].includes(e.caso)) {
        c.salvaStatoLocale({ abilitato: false, amministratore: false });
      }
      if (!ancora()) return;
      c.avviso(el.querySelector('#sf-esito'), c.fraseDi(e), c.tipoAvviso(e.caso));
    } finally {
      if (pulsante && pulsante.isConnected) pulsante.disabled = false;
    }
  }

  el.querySelector('#sf-modulo').addEventListener('submit', evento => {
    evento.preventDefault();
    const esito = el.querySelector('#sf-esito');
    const cantiere = el.querySelector('#sf-cantiere').value;
    const stato = el.querySelector('#sf-stato').value;
    const fornitore = el.querySelector('#sf-fornitore').value.trim();
    if (fornitore && fornitore.length < 3) {
      c.avviso(esito, c.FRASI.fornitore_corto, 'attenzione');
      return;
    }
    const nuovi = { ...(cantiere ? { cantiere } : {}), ...(stato ? { stato } : {}), ...c.filtroFornitore(fornitore, filtri, nomeCercato) };
    if (Object.keys(nuovi).length === 0) {
      c.avviso(esito, c.FRASI.filtro_mancante, 'attenzione');
      return;
    }
    filtri = nuovi;
    // Una ricerca nuova chiude la fattura aperta: le righe cambiano.
    chiudiPdf();
    tornaA = 0;
    if (c.ricorda) c.ricorda(filtri);
    carica('');
  });
  // Tornando dalla scheda (rilievo 59) i filtri ci sono già: la ricerca si rifà.
  if (filtri) carica('');
}
