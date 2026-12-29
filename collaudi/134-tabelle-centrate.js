// Collaudo 134 (era 130 nel ramo lavoro-tabelle-centrate: il 130 di lavoro-autorizza-subito è un altro) — Tabella Centrata Rule: in ogni tabella dell'app intestazione e dati stanno
// centrati nella colonna (0.79.0; Francesco Lando, 19/12/2026: «i dati dei record devono stare
// centrati come la scritta della colonna altrimenti non si capisce nulla. E questo ovunque»;
// master Grafica DESIGN.md, «The Tabella Centrata Rule»).
//
// COSA MISURA. Apre ogni tabella da PC dell'app (fuori dal Giro fatture, che ha il suo lavoro) con
// dati INVENTATI e, per ogni cella con un contenuto, confronta il centro del testo (o del
// controllo: pulsante, pillola, campo) con il centro della cella meno le sue imbottiture:
// centrata se lo scarto è al massimo 2 px. Il segno dell'ordinamento (aria-hidden) non conta:
// si misura la scritta. Una cella con un campo di testo conta anche per il suo allineamento
// interno (text-align: center). Le tabelle fatte senza <table> (le «Righe del SAL») si misurano
// con la stessa regola, colonna per colonna, fra la testata e ogni riga.
// Esclusi, e dichiarati: i titoli di gruppo (th scope="rowgroup": non intestano una colonna),
// le celle di una tabella dentro un'altra (si misura la tabella interna), i testi che il
// puntini troncano (il troncamento comincia a sinistra: non c'è un centro da misurare).
// NON si misurano: elenchi etichetta-valore, schede, menu, elenchi del telefono (senza
// intestazioni) e il Giro fatture.
//
// PREVISIONE, scritta prima di girarlo sul codice di 9b22bc2 (0.72.1 + 0.73.0 in corso altrove):
//   SAL «Righe del SAL» (#/sal/scheda, griglia .sal-rt), «Il nostro SAL», «Correzioni» (.sal-tc),
//   «Conteggi da sistemare»/«Da fare» (.sal-df-tabella): già centrate (0.72.1) → verdi, salvo
//   ciò che il collaudo scopre di diverso (lo si dice nel ritorno);
//   SAL elenco dei conteggi (#sal-tabella, #/sal/storico) e SAL emessi (#sal-tabella-emessi):
//   `.sal-tabella th/td` stanno a sinistra, `.sal-num` a destra → ROSSI;
//   Stato fatture da PC (.sf-tabella), Magazzino (bolle, ordini, arrivato, per fornitore: .mg-tabella),
//   Persone e dispositivi (.g-tabellina «Ancora senza registrazione»): tutti a sinistra,
//   con «.mg-num», «.g-num» a destra → ROSSI.
//   Dopo la correzione: tutti verdi; stesso numero di tabelle e di celle misurate (nessuna
//   tabella sparisce dal conteggio: ogni scena dichiara il minimo di tabelle e di celle).
// Con SCHERMATE=<cartella> salva le tavole per il Designer (1536, chiaro e scuro), nome
//   AppTabelleCentrate[Scena]1536[Chiaro|Scuro][FASE][TIMBRO]Claude.png, FASE = Prima | Dopo.
const path = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs');
const { nuovoTelefono } = require('./aiuto');
const aiutoGlobale = require('./aiuto');
const { creaPagina } = require('./pagina-giro-fatture');

const SCHERMATE = process.env.SCHERMATE || '';
const TIMBRO = process.env.TIMBRO || '';
const FASE = process.env.FASE || 'Dopo';
const TOKEN = 'LLI-SEGN-collaudo-tabelle-centrate';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TOLLERANZA = 2;
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture', 'magazzino', 'bolle', 'sal'], ruoli: ['amministra'] }];

// --- Misura, dentro la pagina ---------------------------------------------------------------
// Restituisce, per ogni tabella visibile (e per ogni griglia dichiarata), quante celle ha misurato
// e quali non sono centrate. Funzione sola, senza dipendenze: la serializza Playwright.
function misuraNellaPagina({ tolleranza, griglie }) {
  const CONTROLLI = 'input, select, textarea';
  const MARCATORI = '.sal-punti';
  // Una pillola, un pulsante o un pallino col suo segno (disegnato da ::before/::after o da un'icona): il segno fa parte di ciò che si legge, si misura l'elemento intero.
  const conSegno = el => {
    const s = getComputedStyle(el);
    // Un elemento in linea, o un elemento di un contenitore flex/grid che non lo allarga (la pillola in una fila di pillole).
    const dentroFlex = el.parentElement && /flex|grid/.test(getComputedStyle(el.parentElement).display) && el.getBoundingClientRect().width < el.parentElement.getBoundingClientRect().width - 1;
    if (!/^inline/.test(s.display) && !dentroFlex) return false;
    const fondo = s.backgroundColor, riquadro = parseFloat(s.borderLeftWidth) > 0 && s.borderLeftStyle !== 'none';
    const sfondato = fondo && !/rgba\(0, 0, 0, 0\)|transparent/.test(fondo);
    const segno = ['::before', '::after'].some(q => { const p = getComputedStyle(el, q); return p.content !== 'none' && p.content !== 'normal' && p.display !== 'none'; });
    return sfondato || riquadro || segno;
  };
  const visibile = el => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden') return false;
    }
    return true;
  };
  // L'ingombro orizzontale di ciò che si legge nella cella: testo (non aria-hidden), campi, immagini.
  const ingombro = cella => {
    let sx = Infinity, dx = -Infinity;
    const unisci = r => { if (r.width > 0 && r.height > 0) { sx = Math.min(sx, r.left); dx = Math.max(dx, r.right); } };
    const giu = nodo => {
      for (const f of nodo.childNodes) {
        if (f.nodeType === 3) {
          if (!f.nodeValue.trim()) continue;
          const g = document.createRange(); g.selectNodeContents(f);
          for (const r of g.getClientRects()) unisci(r);
        } else if (f.nodeType === 1) {
          if (!visibile(f)) continue;
          // Fuori dal flusso (maniglia per ridimensionare la colonna, segni in posizione assoluta): non è ciò che si legge.
          if (['absolute', 'fixed'].includes(getComputedStyle(f).position)) continue;
          // I quattro punti del passo (aria-hidden) fanno parte di ciò che si legge: il gruppo punti + parola sta centrato.
          if (f.matches(MARCATORI) || conSegno(f)) { unisci(f.getBoundingClientRect()); continue; }
          if (f.getAttribute('aria-hidden') === 'true') continue;
          if (f.matches(CONTROLLI) || f.matches('img, svg, canvas')) unisci(f.getBoundingClientRect());
          else giu(f);
        }
      }
    };
    giu(cella);
    return sx === Infinity ? null : { sx, dx };
  };
  const scarto = (cella, ing) => {
    const r = cella.getBoundingClientRect(), s = getComputedStyle(cella);
    const sx = r.left + parseFloat(s.borderLeftWidth) + parseFloat(s.paddingLeft);
    const dx = r.right - parseFloat(s.borderRightWidth) - parseFloat(s.paddingRight);
    return (ing.sx + ing.dx) / 2 - (sx + dx) / 2;
  };
  const etichetta = c => (c.innerText || c.value || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  // Il testo troncato dai puntini comincia a sinistra: niente da centrare (si dichiara).
  const troncata = cella => [cella, ...cella.querySelectorAll('*')].some(x => x.scrollWidth > x.clientWidth + 1 && ['hidden', 'clip'].includes(getComputedStyle(x).overflowX) && getComputedStyle(x).textOverflow === 'ellipsis');
  const misuraCella = (cella, dove, esito) => {
    const ing = ingombro(cella);
    if (!ing) { esito.vuote += 1; return; }
    if (troncata(cella)) { esito.troncate += 1; return; }
    esito.celle += 1;
    const d = scarto(cella, ing);
    const campi = [...cella.querySelectorAll(CONTROLLI)].filter(visibile);
    const campoSbagliato = campi.find(c => c.type !== 'checkbox' && c.type !== 'radio' && getComputedStyle(c).textAlign !== 'center');
    if (Math.abs(d) > tolleranza || campoSbagliato) {
      esito.non.push(`${dove} «${etichetta(cella)}» ${Math.abs(d) > tolleranza ? `scarto ${d.toFixed(1)} px` : 'campo non centrato'}`);
    }
  };

  const risultato = [];
  // 1. Le <table> visibili.
  const tabelle = [...document.querySelectorAll('table')].filter(visibile);
  tabelle.forEach((tab, i) => {
    const esito = { nome: tab.id || tab.className || `tabella-${i + 1}`, tipo: 'table', celle: 0, vuote: 0, troncate: 0, gruppi: 0, annidate: 0, non: [] };
    const righe = [...tab.rows].filter(tr => tr.closest('table') === tab);
    righe.forEach((tr, ir) => {
      if (!visibile(tr)) return;
      [...tr.cells].forEach((cella, ic) => {
        if (cella.matches('th[scope="rowgroup"]')) { esito.gruppi += 1; return; }
        if (cella.querySelector('table')) { esito.annidate += 1; return; }
        if (tr.classList.contains('mg-tr-dentro') || tr.classList.contains('gf-riga-codifica') || tr.classList.contains('gf-intesta-codifica')) { esito.gruppi += 1; return; }
        if (!visibile(cella)) return;
        misuraCella(cella, `${tr.parentElement.tagName === 'THEAD' ? 'testa' : `riga ${ir}`}/col ${ic + 1}`, esito);
      });
    });
    risultato.push(esito);
  });
  // 2. Le tabelle senza <table>: una testata e delle righe che dividono la stessa griglia.
  for (const g of griglie) {
    for (const testa of [...document.querySelectorAll(g.testa)].filter(visibile)) {
      const contenitore = testa.parentElement;
      const esito = { nome: g.nome, tipo: 'griglia', celle: 0, vuote: 0, troncate: 0, gruppi: 0, annidate: 0, non: [] };
      [...testa.children].forEach((c, ic) => visibile(c) && misuraCella(c, `testa/col ${ic + 1}`, esito));
      [...contenitore.querySelectorAll(g.riga)].filter(visibile).forEach((riga, ir) => {
        [...riga.children].forEach((c, ic) => visibile(c) && misuraCella(c, `riga ${ir + 1}/col ${ic + 1}`, esito));
      });
      risultato.push(esito);
    }
  }
  return risultato;
}

const GRIGLIE = [{ nome: 'righe-del-sal', testa: '.sal-rt-testa', riga: '.sal-rt-sommario' }];

// --- Dati dei casi ------------------------------------------------------------------------
const FORNITORE = 'Fornitore Prova Tabelle';
const chiaveDi = (n, commessa) => `FornitoreProvaTabelle/20261222100${n}ConteggioCaso${n}.xlsx|${commessa}`;
const CASI = {
  1: {
    commessa: 'MAR',
    righe: [
      ['1', 'P0', '0.01', 'Murature', 'Tramezzi', 'Tramezzo in blocchi di prova da 10 cm', 10, 20],
      ['1', 'P1', '1.01', 'Murature', 'Tramezzi', 'Tramezzo in blocchi di prova da 10 cm', 8, 20],
      ['2', 'P2', '2.02', 'Finitura alloggi', 'Intonaci', 'Intonaco di prova su tramezzi e pareti perimetrali, compresi spigoli', 4, 50],
      ['Tutti', 'Tutti', 'Tutti', 'Cantiere', 'Pulizie', 'Pulizia di prova di fine lavorazione', 1, 150],
    ],
  },
};
function aggiungiCasi(dati) {
  let id = 5000;
  for (const [n, caso] of Object.entries(CASI)) {
    const chiave = chiaveDi(n, caso.commessa);
    const totale = caso.righe.reduce((s, r) => s + r[6] * r[7], 0);
    dati.ConteggiSalProva.push({
      ID: id++, Title: chiave, Fornitore: FORNITORE, Commessa: caso.commessa, SerieSal: 'Serie di prova', NumeroSal: Number(n), Stato: 'Verificato', MotivoStato: '',
      PeriodoDa: '2026-11-01T12:00:00Z', PeriodoA: '2026-11-30T12:00:00Z', Arrivato: '2026-12-22T12:00:00Z', FileConteggio: `Archivio/FornitoreProvaTabelle/caso${n}.xlsx`,
      BozzaSal: '', UltimoGiro: '2026-12-22T12:05:00Z', TotaleDichiarato: totale, TotaleRicalcolato: totale, RigheVerdi: caso.righe.length, RigheGialle: 0, RigheRosse: 0,
    });
    caso.righe.forEach(([scala, piano, unita, fase, attivita, lavorazione, q, p], i) => dati.RigheConteggiSalProva.push({
      ID: id++, Title: `${chiave}|${i + 1}`, ChiaveConteggio: chiave, VoceFornitore: `Voce di prova ${i + 1}: ${lavorazione}`, VoceDizionario: lavorazione,
      Fase: fase, Attivita: attivita, Lavorazione: lavorazione, Posizione: '', Scala: scala, Piano: piano, Unita: unita, UM: 'm²',
      QuantitaDichiarata: q, QuantitaGiaContabilizzata: 0, QuantitaProgetto: null, FonteQuantita: '', PrezzoDichiarato: p, PrezzoRiferimento: p,
      FontePrezzo: 'SchedaFornitore', DocumentoPrezzo: 'Scheda di prova', ImportoDichiarato: q * p, ImportoRicalcolato: q * p, Esito: 'Verde', MotivoEsito: '', RigaSospesa: '',
    }));
  }
}

const URL_FATTURA = n => `https://esempio.invalid/fatture/prova-${n}.pdf`;
const FATTURE = [
  { fornitore: 'Alfa Laterizi Srl', numero: '156/A', data: '2026-11-18', commessa: 'MNG', commesse: 'MNG', totale: 4180.5, stato: 'Pagata', pagataIl: '2026-11-30', scadenza: '', fattura: URL_FATTURA(156) },
  { fornitore: 'Beta Impianti Srl', numero: '9/A', data: '2026-11-14', commessa: 'MNG', commesse: 'MNG', totale: -142.8, stato: 'Scaduta', pagataIl: '', scadenza: '', fattura: '' },
  { fornitore: 'Gamma Serramenti Snc', numero: '12/B', data: '2026-11-10', commessa: 'MNG', commesse: 'MNG', totale: 1250, stato: 'Da pagare', pagataIl: '', scadenza: '', fattura: URL_FATTURA(12) },
  { fornitore: 'Delta Noleggi Spa', numero: '', data: '', commessa: 'MNG', commesse: 'MNG', totale: null, stato: '', pagataIl: '', scadenza: '', fattura: URL_FATTURA(7) },
];
const STATI = ['Pagata', 'Autorizzata, ancora da pagare', 'Da pagare', 'Scaduta', 'Scaduta, autorizzata', 'Fuori da Matrix', 'Chiedere a Contabilità', 'Nota di credito'];

module.exports = {
  nome: 'Tabella Centrata Rule: intestazione e dati centrati in ogni tabella da PC',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeSal } = await imp('src/liste-sal.js');
    const { creaSal } = await imp('src/sal.js');
    const { creaDatabaseCorrezioni } = await imp('src/correzioni-sal.js');
    const { creaListeMagazzino } = await imp('src/liste-magazzino.js');
    const { creaMagazzino } = await imp('src/magazzino.js');
    const salFinte = await imp('collaudi/liste-sal-finte.js');
    const magFinte = await imp('collaudi/liste-magazzino-finte.js');
    const dbMod = await imp('collaudi/database-sal-finto.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();

    // SAL: i dati di sempre più un conteggio con scala, piano e alloggio.
    const datiSal = salFinte.datiSalInventati();
    aggiungiCasi(datiSal);
    const finteSal = salFinte.creaListeSalFinte({ dati: datiSal });
    finteSal.stato.pagamento = true;
    const { CHIAVE_A } = salFinte;
    const db = dbMod.creaDatabaseSalFinto({ adesso: () => new Date() });
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const sito = 'https://esempio.sharepoint.invalid/sites/prova';
    const liste = creaListeSal({ sito, chiama: finteSal.chiama, decisioniImporto: true });
    const spenta = creaSal({ identita, liste, token: TOKEN });
    const accesa = creaSal({ identita, liste, token: TOKEN, correzioni: creaDatabaseCorrezioni({ interroga: db.interroga }) });
    let sal = spenta; // «Righe del SAL» a griglia con le correzioni spente, a <table> (.sal-tc) con le correzioni accese
    // Magazzino: i dati di sempre.
    const finteMag = magFinte.creaListeMagazzinoFinte({ dati: magFinte.datiInventati() });
    const mag = creaMagazzino({ identita, liste: creaListeMagazzino({ sito, chiama: finteMag.chiama, attendi: async () => {} }), token: TOKEN });
    const registroFunzioni = [];
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (d, _n, url) => {
      const log = { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) };
      if (url.startsWith('/sal')) return sal.gestisci(d, log);
      if (url.startsWith('/magazzino')) return mag.gestisci(d, log);
      if (url.startsWith('/accesso')) return acc.gestisci(d);
      return regole.leggi(d, archivio, { token: TOKEN, identita });
    };
    // Tre persone che usano l'app senza registrazione, per «Ancora senza registrazione».
    for (const nome of ['Operaio Prova Uno', 'Operaio Prova Due', 'Fornitore Prova Tre']) await identita.segnaSenzaRegistrazione(nome, '', 'bolle');

    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const t = await nuovoTelefono(browser, PC);
    await t.pagina.goto(app.indirizzo + '/index.html');
    await aiuto.attendiInstallazione(t.pagina);
    await t.pagina.evaluate(s => {
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
    }, segn);
    const impronta = await t.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const { idDispositivo } = await import('./core/dispositivo.js');
      await a.chiamaAccesso('chiedi', { nome: 'Dispositivo di prova tabelle', tipo: 'pc', idDispositivo: await idDispositivo() });
      return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
    });
    await identita.dispositivi.sposta(await identita.dispositivo(impronta), 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi('Amministratore di prova') });
    identita.scorta.add(impronta);
    await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
    const f = t.pagina;

    const vai = async (hash, sel, { apriTutto = false } = {}) => {
      await f.goto(`${app.indirizzo}/index.html${hash}`);
      await f.reload();
      await f.waitForSelector(sel, { timeout: 20000, state: apriTutto ? 'attached' : 'visible' }).catch(async e => {
        registro.dice('a video', (await f.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 600)); registro.dice('righe', (await f.evaluate(() => (document.querySelector('#sal-righe') || document.body).outerHTML)).replace(/\s+/g, ' ').slice(0, 1500));
        throw e;
      });
      if (apriTutto) await f.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
      await f.waitForTimeout(250);
    };
    const scheda = chiave => `#/sal/scheda?chiave=${encodeURIComponent(chiave)}`;

    // Le tavole: la pagina intera a 1536, in chiaro e in scuro.
    const scatta = async nome => {
      if (!SCHERMATE) return;
      fs.mkdirSync(SCHERMATE, { recursive: true });
      for (const tema of ['chiaro', 'scuro']) {
        await f.evaluate(x => window.temaApp && window.temaApp.imposta(x), tema);
        await f.waitForTimeout(200);
        const alto = await f.evaluate(() => {
          const ultimo = [...document.querySelectorAll('table, .sal-rt')].filter(x => x.getBoundingClientRect().height > 0).pop();
          return ultimo ? Math.ceil(ultimo.getBoundingClientRect().bottom + window.scrollY + 120) : 864;
        });
        await f.setViewportSize({ width: 1536, height: Math.min(2600, Math.max(864, alto)) });
        await f.waitForTimeout(250);
        await f.screenshot({ path: path.join(SCHERMATE, `AppTabelleCentrate0790${nome}1536${tema === 'chiaro' ? 'Chiaro' : 'Scuro'}${FASE}${TIMBRO}Claude.png`) });
        await f.setViewportSize({ width: 1536, height: 864 });
      }
      await f.evaluate(() => window.temaApp && window.temaApp.imposta('chiaro'));
    };

    // Misura la pagina aperta e dice, tabella per tabella, quante celle e quali non tornano.
    const collauda = async (pagina, titolo, { tabelle, celle, nome }) => {
      registro.titolo(titolo);
      const esiti = await pagina.evaluate(misuraNellaPagina, { tolleranza: TOLLERANZA, griglie: GRIGLIE });
      const nTab = esiti.length;
      const nCelle = esiti.reduce((s, x) => s + x.celle, 0);
      const non = esiti.flatMap(x => x.non.map(m => `${x.nome}: ${m}`));
      registro.dice('tabelle', esiti.map(x => `${x.nome}[${x.tipo}] celle ${x.celle}, vuote ${x.vuote}, troncate ${x.troncate}, gruppi ${x.gruppi}, annidate ${x.annidate}, NON ${x.non.length}`).join(' · '));
      registro.controlla(`ne ha trovate almeno ${tabelle} e ha misurato almeno ${celle} celle (se no non misura niente)`, nTab >= tabelle && nCelle >= celle, `tabelle ${nTab}, celle ${nCelle}`);
      registro.controlla('intestazioni e dati centrati nella colonna (scarto ≤ 2 px; campi con text-align center)', non.length === 0,
        `${non.length} non centrate su ${nCelle}: ${non.slice(0, 12).join(' | ')}${non.length > 12 ? ' …' : ''}`);
      await scatta(nome);
    };

    // --- Telefono (390): non è un collaudo, serve alle tavole per il Designer: TELEFONO=1 ---------
    if (process.env.TELEFONO) {
      await f.setViewportSize({ width: 390, height: 844 });
      const pagine = [['DaFare', '#/sal?filtro=tutti', '#sal-da-fare'], ['SalConteggi', '#/sal/storico', '#sal-tabella'], ['SalEmessi', '#/sal/emessi', '#sal-tabella-emessi'],
        ['MagazzinoBolle', '#/magazzino/MNG/bolle', '#mg-giorno'], ['MagazzinoArrivato', '#/magazzino/MNG/arrivato', '#mg-giorno'], ['Gestione', '#/gestione', '#g-senza-registrazione']];
      pagine.push(['SalNostro', scheda(chiaveDi(1, 'MAR')), '#sal-nostro-blocco']);
      for (const [nome, hash, sel] of pagine) {
        await f.goto(`${app.indirizzo}/index.html${hash}`); await f.reload();
        await f.waitForSelector(sel, { timeout: 8000 }).catch(() => {});
        if (nome === 'SalNostro') await f.evaluate(() => { const d = document.querySelector('#sal-nostro-blocco'); if (d) d.open = true; });
        await f.waitForTimeout(400);
        if (nome.startsWith('Magazzino') && await f.$('#mg-giorno')) { await f.selectOption('#mg-giorno', 'tutte'); await f.waitForTimeout(300); }
        const info = await f.evaluate(() => ({
          tabelle: [...document.querySelectorAll('table')].filter(t => t.getBoundingClientRect().height > 0).map(t => ({ id: t.id || t.className, colonne: Math.max(...[...t.rows].map(r => r.cells.length)), larga: Math.round(t.scrollWidth), contenitore: Math.round(t.parentElement.clientWidth) })),
          pagina: document.documentElement.scrollWidth,
        }));
        registro.dice(nome, JSON.stringify(info));
        if (info.tabelle.length === 0) continue;
        if (SCHERMATE) {
          fs.mkdirSync(SCHERMATE, { recursive: true });
          await f.screenshot({ path: path.join(SCHERMATE, `AppTabelleCentrate0790${nome}390Chiaro${FASE}${TIMBRO}Claude.png`), fullPage: true });
        }
      }
      await t.contesto.close();
      return;
    }
    // --- SAL ----------------------------------------------------------------------------------
    await vai('#/sal?filtro=tutti', '#sal-df-tabella');
    await collauda(f, '1 SAL, «Da fare» (e «Conteggi da sistemare»)', { tabelle: 1, celle: 10, nome: 'SalDaFare' });
    await vai('#/sal/storico', '#sal-tabella tbody tr');
    await collauda(f, '2 SAL, elenco dei conteggi', { tabelle: 1, celle: 20, nome: 'SalConteggi' });
    await vai('#/sal/emessi', '#sal-tabella-emessi');
    await collauda(f, '3 SAL emessi', { tabelle: 1, celle: 10, nome: 'SalEmessi' });
    // Correzioni spente: «Righe del SAL» a griglia, «Il nostro SAL» nella colonna.
    await vai(scheda(CHIAVE_A), '[data-filtro-righe="tutte"]', { apriTutto: true });
    await f.click('[data-filtro-righe="tutte"]');
    await f.waitForSelector('.sal-rt-sommario', { timeout: 5000 });
    await f.waitForTimeout(200);
    await collauda(f, '4 SAL, «Righe del SAL» (griglia senza <table>)', { tabelle: 1, celle: 10, nome: 'SalRighe' });
    await vai(scheda(chiaveDi(1, 'MAR')), '#sal-nostro-blocco');
    await f.evaluate(() => { document.querySelector('#sal-nostro-blocco').open = true; });
    await f.waitForSelector('#sal-nostro');
    await f.waitForTimeout(200);
    await collauda(f, '5 SAL, «Il nostro SAL» (totali compresi), correzioni spente', { tabelle: 1, celle: 30, nome: 'SalNostro' });
    // Correzioni accese: «Righe del SAL» diventa la tabella delle correzioni; «Il nostro SAL» va a tutta larghezza.
    sal = accesa;
    await vai(scheda(CHIAVE_A), '#sal-tabella');
    await collauda(f, '6 SAL, «Righe del SAL» con le correzioni accese (campi compresi)', { tabelle: 2, celle: 30, nome: 'SalCorrezioni' });
    await vai(scheda(chiaveDi(1, 'MAR')), '#sal-nostro-blocco');
    await f.evaluate(() => { document.querySelector('#sal-nostro-blocco').open = true; });
    await f.waitForSelector('#sal-nostro');
    await f.waitForTimeout(200);
    await collauda(f, '7 SAL, «Il nostro SAL» a tutta larghezza, correzioni accese', { tabelle: 2, celle: 30, nome: 'SalNostroLargo' });
    sal = spenta;

    // --- Correzioni del Designer del 22/12/2026 22:24 (verdetto §1, §2, §4) ------------------------
    // §4.1: a 390 la scritta di ogni totale di «Il nostro SAL» sta dentro la parte visibile della tabella (la tabella scorre di lato e la cella del totale prende più colonne: centrata, la scritta esce dallo schermo).
    // §4.2: a 1536, in «Da fare», in ogni riga i quattro punti stanno sopra la parola.
    // §2.1: con le correzioni accese la cella «Fase · attività · lavorazione» riempie l'altezza della riga (il filo fra le righe non si spezza).
    // §2.2: la lavorazione tagliata ha i puntini in fondo e il testo intero al passaggio del puntatore.
    // §2.3: «Totale scala» e «Totale del SAL» hanno la stessa forma: le due scritte sono centrate sullo stesso punto.
    registro.titolo('14 Correzioni del Designer: totali a 390, punti sopra la parola, filo fra le righe, puntini, totali sulla stessa larghezza');
    {
      await f.setViewportSize({ width: 390, height: 844 });
      sal = spenta;
      await vai(scheda(chiaveDi(1, 'MAR')), '#sal-nostro-blocco');
      await f.evaluate(() => { document.querySelector('#sal-nostro-blocco').open = true; });
      await f.waitForSelector('#sal-nostro');
      await f.waitForTimeout(300);
      const tot = await f.evaluate(() => {
        const tab = document.querySelector('#sal-nostro');
        let scorri = tab.parentElement;
        while (scorri && scorri !== document.body && !['auto', 'scroll'].includes(getComputedStyle(scorri).overflowX)) scorri = scorri.parentElement;
        const v = (scorri || document.documentElement).getBoundingClientRect();
        const vis = { sx: Math.max(0, v.left), dx: Math.min(innerWidth, v.right) };
        return [...tab.querySelectorAll('.sal-totale-riga')].map(tr => {
          const cella = [...tr.cells].find(c => c.colSpan > 1);
          const g = document.createRange(); g.selectNodeContents(cella);
          const r = [...g.getClientRects()].filter(x => x.width > 0);
          const sx = Math.min(...r.map(x => x.left)), dx = Math.max(...r.map(x => x.right));
          return { testo: cella.innerText.trim().slice(0, 30), sx, dx, dentro: sx >= vis.sx - 1 && dx <= vis.dx + 1, visibile: vis };
        });
      });
      registro.dice('totali a 390', JSON.stringify(tot));
      registro.controlla('«Il nostro SAL» a 390: ha i due totali con la scritta su più colonne (scala, SAL)', tot.length >= 2, `totali ${tot.length}`);
      registro.controlla('a 390 la scritta di ogni totale è dentro la parte visibile della tabella', tot.length > 0 && tot.every(x => x.dentro),
        tot.filter(x => !x.dentro).map(x => `«${x.testo}» ${x.sx.toFixed(0)}–${x.dx.toFixed(0)} fuori da ${x.visibile.sx.toFixed(0)}–${x.visibile.dx.toFixed(0)}`).join(' | '));
      await f.setViewportSize({ width: 1536, height: 864 });
      await f.waitForTimeout(250);

      // §2.3, a 1536, correzioni accese: la scritta di «Totale scala» e quella di «Totale del SAL» stanno centrate sullo stesso punto.
      sal = accesa;
      await vai(scheda(chiaveDi(1, 'MAR')), '#sal-nostro-blocco');
      await f.evaluate(() => { document.querySelector('#sal-nostro-blocco').open = true; });
      await f.waitForSelector('#sal-nostro');
      await f.waitForTimeout(250);
      const centri = await f.evaluate(() => {
        const centro = tr => { const c = [...tr.cells].find(x => x.colSpan > 1); const g = document.createRange(); g.selectNodeContents(c); const r = [...g.getClientRects()].filter(x => x.width > 0); return (Math.min(...r.map(x => x.left)) + Math.max(...r.map(x => x.right))) / 2; };
        const scala = document.querySelector('#sal-nostro .sal-totale-corpo'), totSal = document.querySelector('#sal-nostro .sal-totale-sal');
        return scala && totSal ? { scala: centro(scala), sal: centro(totSal) } : null;
      });
      registro.controlla('«Totale scala» e «Totale del SAL» hanno le scritte centrate sullo stesso punto (scarto ≤ 2 px)', !!centri && Math.abs(centri.scala - centri.sal) <= TOLLERANZA, centri ? `scala ${centri.scala.toFixed(1)}, SAL ${centri.sal.toFixed(1)}` : 'totali non trovati');

      // §2.1 e §2.2, correzioni accese a 1536.
      await vai(scheda(CHIAVE_A), '#sal-tabella');
      // Una lavorazione lunga, scritta come la scriverebbe chi corregge (evento «input»), perché il campo si tagli: «Tramezzo … da 1» non deve sembrare un numero.
      await f.evaluate(() => {
        const i = [...document.querySelectorAll('.sal-tc-codifica > input.sal-cella')].pop();
        i.value = 'Tramezzo in blocchi di prova da 10 cm con sovrapposizione e rasatura su entrambe le facce, compresi gli spigoli';
        i.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const tc = await f.evaluate(() => {
        const righe = [...document.querySelectorAll('.sal-tc tbody tr.sal-tc-riga')].filter(r => r.getBoundingClientRect().height > 0);
        const filo = righe.map(r => {
          const c = r.querySelector('.sal-tc-codifica'); if (!c) return null;
          const rr = r.getBoundingClientRect(), cr = c.getBoundingClientRect();
          return { alto: Math.abs(cr.top - rr.top), basso: Math.abs(cr.bottom - rr.bottom) };
        }).filter(Boolean);
        const lav = [...document.querySelectorAll('.sal-tc-codifica > input, .sal-tc-codifica > .sal-cella')].filter(i => i.getBoundingClientRect().height > 0);
        const tagliati = lav.filter(i => i.scrollWidth > i.clientWidth + 1);
        return { righe: righe.length, filo, campi: lav.length, tagliati: tagliati.length,
          senzaPuntini: tagliati.filter(i => getComputedStyle(i).textOverflow !== 'ellipsis').length,
          senzaTitolo: tagliati.filter(i => !i.title).length };
      });
      registro.dice('correzioni accese', JSON.stringify(tc));
      registro.controlla('§2.1 con le correzioni accese la cella «Fase · attività · lavorazione» occupa tutta l\'altezza della riga (scarto ≤ 1 px)', tc.filo.length >= 3 && tc.filo.every(x => x.alto <= 1 && x.basso <= 1),
        `righe ${tc.filo.length}: ${tc.filo.map(x => `${x.alto.toFixed(0)}/${x.basso.toFixed(0)}`).join(' ')}`);
      registro.controlla('§2.2 la lavorazione tagliata ha i puntini in fondo e il testo intero al passaggio del puntatore', tc.tagliati >= 1 && tc.senzaPuntini === 0 && tc.senzaTitolo === 0,
        `campi ${tc.campi}, tagliati ${tc.tagliati}, senza puntini ${tc.senzaPuntini}, senza testo intero ${tc.senzaTitolo}`);
      sal = spenta;

      // §4.2, «Da fare» a 1536: i quattro punti sopra la parola in tutte le righe.
      await vai('#/sal?filtro=tutti', '#sal-df-tabella');
      const pt = await f.evaluate(() => [...document.querySelectorAll('#sal-df-tabella .sal-df-passo')].filter(p => p.getBoundingClientRect().height > 0).map(p => {
        const a = p.querySelector('.sal-punti').getBoundingClientRect(), b = p.querySelector('.sal-df-parola').getBoundingClientRect();
        return { sopra: a.bottom <= b.top + 1, riga: p.closest('tr') && p.closest('tr').getBoundingClientRect().height };
      }));
      registro.dice('Da fare, punti', JSON.stringify(pt));
      registro.controlla('§4.2 «Da fare» a 1536: in ogni riga i quattro punti stanno sopra la parola', pt.length >= 3 && pt.every(x => x.sopra), `righe ${pt.length}, sopra ${pt.filter(x => x.sopra).length}`);
      registro.controlla('«Da fare»: le righe restano alte uguali (scarto ≤ 1 px)', pt.length >= 3 && Math.max(...pt.map(x => x.riga)) - Math.min(...pt.map(x => x.riga)) <= 1, pt.map(x => x.riga && x.riga.toFixed(0)).join(' '));
    }

    // --- Giro fatture e «Da pagare» (parte 2, punto 1, 23/12/2026) ---------------------------------
    // Le tabelle del Giro fatture (.gf-righe nella scheda, .gf-riepilogo nel riquadro di chiusura) e «Da pagare» (.dp-elenco) stanno centrate come le altre.
    // Escluse e dichiarate: la riga dei menù della codifica (.gf-riga-codifica) e la sua intestazione (.gf-intesta-codifica) sono un modulo, non dati.
    // PREVISIONE sul codice di 736a3b1: ROSSE tutte e tre (th e td a sinistra, numeri a destra); poi verdi.
    // Le due etichette «Non registrata» e «Già pagata» stanno sulla stessa riga a 1536 (a 1366 possono andare a capo).
    {
      const { conPagina, daAltri } = creaPagina({ browser, registro, porta: aiutoGlobale.PORTA_APP + 66 }); // +66 app, +67 funzioni
      const misura = async (pagina, titolo, { tabelle, celle }) => {
        registro.titolo(titolo);
        const esiti = await pagina.evaluate(misuraNellaPagina, { tolleranza: TOLLERANZA, griglie: [] });
        const nCelle = esiti.reduce((acc2, x) => acc2 + x.celle, 0);
        const non = esiti.flatMap(x => x.non.map(m => `${x.nome}: ${m}`));
        registro.dice('tabelle', esiti.map(x => `${x.nome}[${x.tipo}] celle ${x.celle}, vuote ${x.vuote}, troncate ${x.troncate}, gruppi ${x.gruppi}, NON ${x.non.length}`).join(' · '));
        registro.controlla(`ne ha trovate almeno ${tabelle} e ha misurato almeno ${celle} celle`, esiti.length >= tabelle && nCelle >= celle, `tabelle ${esiti.length}, celle ${nCelle}`);
        registro.controlla('intestazioni e dati centrati nella colonna (scarto ≤ 2 px)', non.length === 0, `${non.length} non centrate su ${nCelle}: ${non.slice(0, 12).join(' | ')}${non.length > 12 ? ' …' : ''}`);
      };
      await conPagina(async ({ p, premi }) => {
        await premi('.gf-riga');
        await p.waitForSelector('.gf-righe', { timeout: 15000 });
        await misura(p, '15 Giro fatture, righe della scheda', { tabelle: 1, celle: 6 });
        const pallini = await p.evaluate(() => [...document.querySelectorAll('.gf-righe .gf-pallino')].filter(x => x.getBoundingClientRect().height > 0).map(x => { const c = x.closest('td'), cr = c.getBoundingClientRect(), r = x.getBoundingClientRect(), s = getComputedStyle(c); return { sx: r.left - cr.left, giu: r.top - cr.top, pl: parseFloat(s.paddingLeft), pr: parseFloat(s.paddingRight) }; }));
        registro.dice('pallini', JSON.stringify(pallini));
        registro.controlla('i pallini sono tutti sullo stesso punto, a sinistra, all\'altezza della prima riga', pallini.length >= 2 && pallini.every(x => Math.abs(x.sx - pallini[0].sx) <= 1 && x.sx <= 12 && x.giu >= 4 && x.giu <= 22), JSON.stringify(pallini));
        registro.controlla('la cella ha lo stesso margine ai due lati (circa 22 px), il testo resta centrato', pallini.length >= 2 && pallini.every(x => Math.abs(x.pl - x.pr) <= 1 && Math.abs(x.pl - 22) <= 2), JSON.stringify(pallini.map(x => [x.pl, x.pr])));
        await p.click('#gf-chiudi');
        await p.waitForSelector('.gf-riepilogo', { timeout: 15000 });
        await misura(p, '16 Giro fatture, riepilogo prima di chiudere', { tabelle: 2, celle: 16 });
      }, { width: 1536, height: 864 });
      await conPagina(async ({ p }) => {
        await p.goto(`${p.url().split('#')[0]}#/da-pagare`);
        await p.waitForSelector('.dp-elenco tbody tr', { timeout: 15000 });
        await p.waitForTimeout(300);
        await misura(p, '17 «Da pagare»', { tabelle: 1, celle: 20 });
      }, { width: 1536, height: 864 });
      registro.titolo('18 Etichette «Non registrata» e «Già pagata» sulla stessa riga a 1536');
      await conPagina(async ({ p, archivio }) => {
        await p.selectOption('#gf-filtro', 'tutte').catch(() => {});
        await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
        const k = await p.$$eval('.gf-riga', x => x.filter(y => (y.querySelector('.gf-stato') || {}).innerText.replace(/\s+/g, ' ').trim() === 'Da codificare').map(y => y.dataset.chiave)[0]);
        Object.assign(archivio.stato.coda.find(c => c.Chiave === k), { StatoFattura: 'Pagata', StatoPagamento: 'pagata' });
        const riga0 = archivio.stato.righe.find(x => x.Chiave === k);
        archivio.transazione([daAltri(archivio.stato, k, { IdEvento: '00000000-0000-4000-8000-000000013492', Tipo: 'Codifica', Commessa: riga0.Commessa, Fase: riga0.Fase, Attivita: riga0.Attivita, Lavorazione: riga0.Lavorazione, Origine: 'Corretta' })]);
        for (const d of archivio.stato.decisioni.filter(x => x.Chiave === k)) Object.assign(d, { Recepimento: 'Rifiutata', MotivoRifiuto: 'Commessa chiusa per questa società' });
        await p.reload(); await p.waitForSelector('.gf-riga', { state: 'attached', timeout: 20000 });
        await p.selectOption('#gf-filtro', 'tutte').catch(() => {});
        await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
        await aiutoGlobale.riapriElenco(p);
        await p.waitForTimeout(300);
        const e = await p.$eval(`.gf-riga[data-chiave="${k}"]`, r => [...r.querySelectorAll('.gf-rif')].map(x => { const b = x.getBoundingClientRect(); return { t: x.innerText.trim(), top: b.top, bottom: b.bottom, left: b.left, right: b.right }; }));
        registro.dice('etichette', JSON.stringify(e));
        registro.controlla('ci sono le due etichette', e.length === 2, JSON.stringify(e.map(x => x.t)));
        registro.controlla('a 1536 stanno sulla stessa riga (stessa altezza, una accanto all\'altra)', e.length === 2 && Math.abs(e[0].top - e[1].top) <= 2 && (e[0].right <= e[1].left + 1 || e[1].right <= e[0].left + 1), JSON.stringify(e));
      }, { width: 1536, height: 864 });
      // 19 (23/12/2026): in «Una codifica per riga» la riga dei menù è un modulo, non una tabella di dati: ogni scritta (Commessa, Fase, Attività, Lavorazione) comincia dove comincia il suo menù (scarto ≤ 1 px).
      // PREVISIONE sul codice di 06caebf: ROSSA (`.gf-righe th:first-child` dà 16 px di margine in più all'intestazione dei menù); dopo la correzione verde.
      registro.titolo('19 Giro fatture, «Una codifica per riga»: ogni scritta comincia allo stesso punto del suo menù (1366)');
      await conPagina(async ({ p, premi }) => {
        await p.waitForSelector('.gf-riga', { state: 'attached', timeout: 15000 });
        const chiavi = await p.$$eval('.gf-riga', x => x.map(y => y.dataset.chiave));
        const n = chiavi.length;
        let trovata = false;
        for (const k of chiavi) {
          await premi(`.gf-riga[data-chiave="${k}"]`);
          await p.waitForFunction(kk => document.querySelector('.gf-fattura')?.dataset.chiave === kk, k, { timeout: 8000 }).catch(() => {});
          trovata = await p.evaluate(() => { const r = document.querySelector('input[name="gf-modo"][value="riga"]'); return !!r && !r.disabled; });
          if (trovata) break;
        }
        registro.controlla('c\'è una scheda con almeno due righe e la scelta «Una codifica per riga» attiva', trovata, `fatture ${n}`);
        if (!trovata) return;
        await p.click('input[name="gf-modo"][value="riga"]');
        await p.waitForSelector('.gf-intesta-codifica .gf-etichetta', { timeout: 5000 });
        await p.waitForTimeout(300);
        const m = await p.evaluate(() => {
          const et = [...document.querySelectorAll('.gf-intesta-codifica .gf-etichetta')].filter(x => x.getBoundingClientRect().width > 0);
          const menu = [...document.querySelectorAll('.gf-riga-codifica')][0];
          const campi = menu ? [...menu.querySelectorAll('select, input')].filter(x => x.getBoundingClientRect().width > 0) : [];
          const righe = document.querySelectorAll('.gf-riga-codifica').length;
          return { righe, et: et.map(x => ({ t: x.innerText.replace(/\s+/g, ' ').trim().slice(0, 20), sx: x.getBoundingClientRect().left })), campi: campi.map(x => x.getBoundingClientRect().left) };
        });
        registro.dice('scritte e menù', JSON.stringify(m));
        registro.controlla('ci sono almeno 2 righe di menù e 4 scritte con i loro 4 menù', m.righe >= 2 && m.et.length === 4 && m.campi.length >= 4, `righe ${m.righe}, scritte ${m.et.length}, menù ${m.campi.length}`);
        registro.controlla('ogni scritta comincia allo stesso punto del suo menù (scarto ≤ 1 px)', m.et.length === 4 && m.campi.length >= 4 && m.et.every((x, i) => Math.abs(x.sx - m.campi[i]) <= 1),
          m.et.map((x, i) => `${x.t} ${x.sx.toFixed(1)} / menù ${m.campi[i] === undefined ? '?' : m.campi[i].toFixed(1)}`).join(' | '));
        if (SCHERMATE) {
          fs.mkdirSync(SCHERMATE, { recursive: true });
          await p.evaluate(() => { document.querySelector('.gf-intesta-codifica')?.scrollIntoView({ block: 'center' }); });
          await p.waitForTimeout(200);
          await p.screenshot({ path: path.join(SCHERMATE, `AppTabelleCentrate0790GiroFattureUnaCodificaPerRiga1366Chiaro${FASE}${TIMBRO}Claude.png`) });
        }
      }, { width: 1366, height: 900 });
    }

    // --- Magazzino ----------------------------------------------------------------------------
    await vai('#/magazzino/MNG/bolle', '#mg-giorno');
    await f.selectOption('#mg-giorno', 'tutte');
    await f.waitForSelector('.mg-tabella tbody tr', { timeout: 10000 });
    await f.waitForTimeout(200);
    await collauda(f, '8 Magazzino, bolle', { tabelle: 1, celle: 10, nome: 'MagazzinoBolle' });
    await vai('#/magazzino/MNG/ordini', '.mg-due .mg-tabella tbody tr');
    await collauda(f, '9 Magazzino, ordini aperti', { tabelle: 1, celle: 10, nome: 'MagazzinoOrdini' });
    await vai('#/magazzino/MNG/arrivato', '.mg-tabella tbody tr');
    await collauda(f, '10 Magazzino, arrivato', { tabelle: 1, celle: 10, nome: 'MagazzinoArrivato' });
    await vai('#/magazzino/MNG/fornitori', '.mg-pf-blocco');
    await f.evaluate(() => document.querySelectorAll('.mg-pf-blocco').forEach(d => { d.open = true; }));
    await f.waitForTimeout(250);
    await collauda(f, '11 Magazzino, per fornitore (blocchi aperti)', { tabelle: 4, celle: 30, nome: 'MagazzinoFornitori' });

    // --- Persone e dispositivi ---------------------------------------------------------------
    await vai('#/gestione', '#g-senza-registrazione');
    await collauda(f, '12 Persone e dispositivi, «Ancora senza registrazione»', { tabelle: 1, celle: 9, nome: 'Gestione' });

    // --- Stato fatture da PC ----------------------------------------------------------------
    registro.titolo('13 Stato fatture da PC (pagina a parte, funzione finta)');
    {
      const s = await nuovoTelefono(browser, PC);
      await s.contesto.route(u => u.port === '18999' && u.pathname === '/stato-fatture', async rotta => {
        const corpo = JSON.parse(rotta.request().postData() || '{}');
        let risposta = { esito: 'inatteso' };
        if (corpo.azione === 'stato') risposta = { esito: 'ok', abilitato: true, amministratore: false, partizione: 'abilitati', nome: 'Paolo Sanzarello', codice: '', stati: STATI };
        if (corpo.azione === 'cerca') risposta = { esito: 'ok', righe: FATTURE, continua: '', nota: 'Lista di prova.', aggiornata: '22/12/2026 21:00' };
        await rotta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(risposta) });
      });
      await s.contesto.route(u => u.port === '18999' && u.pathname === '/accesso', rotta => rotta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ esito: 'ok', registrato: false, abilitato: true, amministra: false }) }));
      await s.contesto.route(u => u.port === '18999' && u.pathname === '/segnalazioni-elenco', rotta => rotta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ esito: 'ok', modalita: 'elenco', segnalazioni: [] }) }));
      await s.pagina.goto(app.indirizzo + '/index.html');
      await s.pagina.evaluate(async () => {
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Paolo Sanzarello' }));
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify({ endpoint: 'http://127.0.0.1:18999/segnalazioni-ricevitore', endpointElenco: 'http://127.0.0.1:18999/segnalazioni-elenco', token: 'PROVA' }));
        localStorage.setItem('llitalia.segnalazioni.elenco', JSON.stringify({ lettoIl: Date.now(), segnalazioni: [] }));
        localStorage.setItem('llitalia.statoFatture', JSON.stringify({ chiesto: true, abilitato: true }));
        const { chiaveTelefono } = await import('/core/chiave-telefono.js');
        await chiaveTelefono({ crea: true });
      });
      await s.pagina.reload();
      await s.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
      await s.pagina.waitForSelector('#sf-modulo .sf-pc-fila', { timeout: 15000 });
      await s.pagina.fill('#sf-fornitore', 'Alfa');
      await s.pagina.press('#sf-fornitore', 'Enter');
      await s.pagina.waitForSelector('#sf-elenco tr', { timeout: 15000 });
      await s.pagina.waitForTimeout(300);
      // Le tavole di questa pagina le scatta `scatta`, che lavora sulla pagina `f`: qui si scambiano i ruoli.
      const eraF = f;
      const saltaTavole = SCHERMATE;
      const esiti = await s.pagina.evaluate(misuraNellaPagina, { tolleranza: TOLLERANZA, griglie: GRIGLIE });
      const nCelle = esiti.reduce((acc2, x) => acc2 + x.celle, 0);
      const non = esiti.flatMap(x => x.non.map(m => `${x.nome}: ${m}`));
      registro.dice('tabelle', esiti.map(x => `${x.nome}[${x.tipo}] celle ${x.celle}, vuote ${x.vuote}, troncate ${x.troncate}, NON ${x.non.length}`).join(' · '));
      registro.controlla('ne ha trovata almeno 1 e ha misurato almeno 20 celle', esiti.length >= 1 && nCelle >= 20, `tabelle ${esiti.length}, celle ${nCelle}`);
      registro.controlla('intestazioni e dati centrati nella colonna (scarto ≤ 2 px)', non.length === 0, `${non.length} non centrate su ${nCelle}: ${non.slice(0, 12).join(' | ')}${non.length > 12 ? ' …' : ''}`);
      if (saltaTavole) {
        for (const tema of ['chiaro', 'scuro']) {
          await s.pagina.evaluate(x => window.temaApp && window.temaApp.imposta(x), tema);
          await s.pagina.waitForTimeout(200);
          await s.pagina.screenshot({ path: path.join(saltaTavole, `AppTabelleCentrate0790StatoFatture1536${tema === 'chiaro' ? 'Chiaro' : 'Scuro'}${FASE}${TIMBRO}Claude.png`) });
        }
      }
      void eraF;
      registro.controlla('nessun errore in console nelle pagine', s.errori.length === 0 && t.errori.length === 0, [...s.errori, ...t.errori].slice(0, 3).join(' | '));
      await s.contesto.close();
    }
    await t.contesto.close();
  },
};
