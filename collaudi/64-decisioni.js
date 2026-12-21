// Collaudo 64 — Decisioni (0.64.0, consegna parte A; decisione di Francesco
// del 10/12/2026 10:0x: ognuno vede e risponde solo alle proprie, Francesco
// compreso).
//
// Banco: le funzioni vere (src/decisioni.js, src/liste-decisioni.js,
// src/identita.js, src/accesso.js) su tabelle in memoria e sulla lista finta
// (funzioni/collaudi/lista-decisioni-finta.js). DATI INVENTATI, date contate da
// oggi. Persone: «Amministratore di prova» (amministra; 1 decisione sua),
// «Anna Prova» (5 aperte, 2 chiuse), «Bruno Prova» (2 aperte, una in comune
// con Anna), «Carla Prova» (nessuna). Una decisione di nessuno.
//
// PREVISIONE, scritta prima di girarlo (su 2c3ba2a, la 0.63.1, non c'è
// niente: tutti i casi falliscono):
//   1  da PC Anna ha «Decisioni» come prima voce della barra, col numero 5; in
//      Home il riquadro «Decisioni da prendere» è il primo della colonna, con 5
//      righe; Carla non ha la voce né la tessera e su #/decisioni legge «Questo
//      modulo non è attivo per te.»; l'amministratore ha la voce, col numero 1;
//   2  elenco di Anna: numeri 5 · 2 · 1; 5 righe dalla più vecchia; la prima
//      dice «scaduta il …», la riservata il lucchetto e «Riservata» e
//      basta; «Consigliata: …»; filtro per area con «Tutte 5»; «Decise di
//      recente · 1» chiuso; nella pagina NON c'è nessuna domanda di Bruno,
//      dell'amministratore o di nessuno, e i dati arrivati non le contengono;
//   3  scheda con tre opzioni: la consigliata è la prima, col gettone, e non è
//      scelta; «Se scegli questa: …»; «Altro: scrivo io» in fondo; «Invia la
//      risposta» spento; «Altro» senza nota → «Scrivi la risposta nella nota.»
//      e nessuna richiesta;
//   4  scelta 2 → «Invia la risposta» → elenco con «Risposta inviata a
//      Magazzino: Fornitore di prova 002.» e «Annulla»; «Annulla» →
//      «Annullato: …», nessuna scrittura, la decisione resta fra le aperte;
//      di nuovo, senza annullare: dopo 5 s una scrittura sola, la riga in
//      «Decise di recente» con «Hai scelto: Fornitore di prova 002 · il …»;
//   5  Bruno al telefono, decisione in comune: «Decidono: Anna e Bruno · basta
//      la risposta di uno»; Anna risponde prima; Bruno invia → «Ha già
//      risposto Anna: la tua risposta non è stata registrata.» senza «Riprova»;
//   6  senza rete: «Risposta non inviata: riprova tra poco.» con «Riprova»;
//      con la rete «Riprova» scrive, una volta sola;
//   7  ogni esito che la funzione può dare ha la sua frase;
//   8  a 390 e a 360 niente scorrimento di lato e comandi di almeno 44 × 44;
//      nessun errore in console oltre alle risposte d'errore volute.
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0640';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const STRETTO = { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const GIORNO = 86400000;

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture', 'decisioni'], ruoli: ['amministra'] },
  { nome: 'Anna Prova', ufficio: '', tipo: 'persona', moduli: ['bolle', 'decisioni'], ruoli: [] },
  { nome: 'Bruno Prova', ufficio: '', tipo: 'persona', moduli: ['bolle', 'decisioni'], ruoli: [] },
  { nome: 'Carla Prova', ufficio: '', tipo: 'persona', moduli: ['bolle'], ruoli: [] },
];

// DATI INVENTATI, con le date contate da adesso.
function righe(ora = Date.now()) {
  const fa = g => new Date(ora - g * GIORNO).toISOString();
  const tra = g => `${new Date(ora + g * GIORNO).toISOString().slice(0, 10)}T00:00:00Z`;
  const base = (id, extra) => ({ ID: id, Stato: 'Aperta', Created: fa(1), Modified: fa(1), ...extra });
  return [
    base(1, {
      Title: 'Va bene il fornitore di prova 001 per le ringhiere della scala B?', Argomento: 'Ringhiere',
      Contesto: 'Due preventivi di prova per le ringhiere.\nIl primo costa meno, il secondo consegna prima.\nTutti e due rispettano il capitolato di prova.\nServe la risposta per ordinare.',
      Opzioni: 'Fornitore di prova 001 | Se scegli questa: si ordina oggi, consegna fra tre settimane\nFornitore di prova 002 | si ordina oggi, consegna fra dieci giorni\nAspetta un terzo preventivo | la posa slitta di una settimana',
      Consigliata: 1, Perche: 'Costa meno e i tempi bastano per la posa.', Area: 'Magazzino', ChiDecide: 'Anna Prova',
      Scadenza: tra(1), Sblocca: 'L\'ordine delle ringhiere', Riservata: true, Created: fa(9),
    }),
    base(2, {
      Title: 'Si prova il giro nuovo delle fatture già domani mattina?', Argomento: 'Giro del mattino', Contesto: 'Il giro di prova è pronto.',
      Opzioni: 'Sì, domani\nNo, lunedì | Se scegli questa: si prova lunedì alle 7', Consigliata: 2, Perche: 'Lunedì c\'è chi guarda i risultati.',
      Area: 'Fatture', ChiDecide: 'Anna Prova; Bruno Prova', Created: fa(1),
    }),
    base(3, { Title: 'Domanda di prova solo per Bruno', Opzioni: 'Prima\nSeconda', Consigliata: 1, Area: 'SAL', ChiDecide: 'Bruno Prova', Created: fa(5) }),
    base(4, {
      Title: 'Decisione di prova già presa da Anna', Opzioni: 'Prima scelta\nSeconda scelta', Consigliata: 1, Area: 'App', ChiDecide: 'Anna Prova',
      Stato: 'Risposta', Risposta: 'Prima scelta', Scelta: 1, RispostoDa: 'Anna Prova', RispostoDaId: 'anna-prova', RispostoIl: fa(2),
      IdEvento: '11111111-1111-4111-8111-111111111111', Created: fa(4), Modified: fa(2),
    }),
    base(5, { Title: 'Decisione di prova ritirata', Opzioni: 'Prima\nSeconda', Area: 'SAL', ChiDecide: 'Anna Prova', Stato: 'Ritirata', Created: fa(30), Modified: fa(20) }),
    base(6, { Title: 'Domanda di prova di nessuno', Opzioni: 'Prima\nSeconda', Area: 'Sistema', ChiDecide: 'Nessuno Qui', Created: fa(2) }),
    base(7, { Title: 'Domanda di prova dell\'amministratore', Opzioni: 'Prima\nSeconda', Consigliata: 2, Area: 'App', ChiDecide: 'Amministratore di prova', Created: fa(2) }),
    base(8, {
      Title: 'Il conteggio di prova del fornitore 003 si chiude come doppione?', Opzioni: 'Chiudi come doppione\nTienilo aperto', Consigliata: 1,
      Perche: 'Le righe sono le stesse del conteggio di prova precedente.', Area: 'SAL', ChiDecide: 'anna-prova', Scadenza: tra(-2), Created: fa(40),
    }),
    base(9, { Title: 'Si accende oggi il modulo di prova per tutti?', Opzioni: 'Accendi per tutti\nAccendi solo per l\'ufficio', Consigliata: 2, Area: 'App', ChiDecide: 'Anna Prova', Created: fa(0) }),
    base(10, { Title: 'Si sposta la riunione di prova a giovedì?', Opzioni: 'Sì, a giovedì\nNo, resta mercoledì', Consigliata: 1, Area: 'Sistema', ChiDecide: 'Anna Prova', Created: fa(3) }),
  ];
}

// Il banco: funzioni vere, lista finta, persone di prova. Lo usa anche lo
// script delle schermate (schermate-0640-decisioni.js).
// Dalla 0.68.0 `archivioDecisioni: 'database'` mette al posto della lista il database finto
// (funzioni/collaudi/database-decisioni-finto.js) con le stesse righe: lo usa il banco 106.
async function banco({ browser, app, flow, aiuto, ora = Date.now(), personeDelBanco = PERSONE, archivioDecisioni = 'lista' }) {
  const base = path.join(__dirname, '..', 'funzioni');
  const imp = f => import(pathToFileURL(path.join(base, f)).href);
  const idMod = await imp('src/identita.js');
  const { creaAccesso } = await imp('src/accesso.js');
  const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
  const { creaListeDecisioni } = await imp('src/liste-decisioni.js');
  const { creaDecisioni } = await imp('src/decisioni.js');
  const finteMod = await imp('collaudi/lista-decisioni-finta.js');
  const regole = await imp('src/regole.js');
  const { creaMemoria } = await imp('src/memoria.js');
  const archivio = creaMemoria();

  const finta = finteMod.creaListaDecisioniFinta({ righe: righe(ora) });
  const identita = idMod.creaIdentita({
    dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: personeDelBanco,
  });
  let liste = creaListeDecisioni({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finta.chiama });
  let db = null;
  const leva = { guasto: null };
  if (archivioDecisioni === 'database') {
    const { creaDatabaseDecisioni } = await imp('src/liste-decisioni.js');
    const dbMod = await imp('collaudi/database-decisioni-finto.js');
    db = dbMod.creaDatabaseDecisioniFinto({ righe: dbMod.comeRigheDatabase(righe(ora)), adesso: () => new Date() });
    // `leva.guasto`: il database che non si raggiunge (come tedious), quando lo vuole il banco.
    liste = creaDatabaseDecisioni({ interroga: (t, p) => (leva.guasto ? Promise.reject(leva.guasto) : db.interroga(t, p)) });
  }
  const dec = creaDecisioni({ identita, liste, token: TOKEN });
  const registroFunzioni = [];
  const risposteDecisioni = [];
  const acc = creaAccesso({ identita, token: TOKEN });
  flow.stato.decisioni = async dati => {
    const r = await dec.gestisci(dati, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
    risposteDecisioni.push({ azione: dati && dati.azione, corpo: r.corpo });
    return r;
  };
  flow.stato.risposte = async (dati, _n, url) => {
    if (url.startsWith('/accesso')) return acc.gestisci(dati);
    if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
    if (url.startsWith('/sal')) return { stato: 403, corpo: { esito: 'modulo_spento', modulo: 'sal' } };
    return regole.leggi(dati, archivio, { token: TOKEN, identita });
  };
  const persone = await identita.elencoPersone();
  const idDi = nome => persone.find(p => p.nome === nome).id;
  const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
  const tutti = [];

  async function dispositivo(nome, persona, { opzioni = PC } = {}) {
    const t = await nuovoTelefono(browser, opzioni);
    tutti.push(t);
    await t.pagina.goto(app.indirizzo + '/index.html');
    await aiuto.attendiInstallazione(t.pagina);
    await t.pagina.evaluate(s => {
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
    }, segn);
    const impronta = await t.pagina.evaluate(async n => {
      const a = await import('./core/accesso.js');
      const { idDispositivo } = await import('./core/dispositivo.js');
      await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
      return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
    }, `Dispositivo di prova ${nome}`);
    const riga = await identita.dispositivo(impronta);
    await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(persona) });
    await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
    return t;
  }
  const vai = async (t, hash, sel) => {
    await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
    await t.pagina.reload();
    await t.pagina.waitForSelector(sel, { timeout: 20000 });
    await t.pagina.waitForTimeout(150);
  };
  const conta = (p, sel) => p.$$eval(sel, x => x.length).catch(() => 0);
  const aspetta = (p, fn, arg, ms = 15000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true).catch(() => false);
  const scritture = () => (db ? db.stato.update : finta.stato.richieste.filter(r => r.intestazioni && r.intestazioni['X-HTTP-Method'] === 'MERGE').length);

  return { finta, db, leva, dispositivo, vai, conta, aspetta, scritture, risposteDecisioni, registroFunzioni, tutti, base, identita };
}

module.exports = {
  banco,
  nome: 'Decisioni: solo le proprie, scheda, risposta con Annulla, prima risposta che chiude',
  righe,
  PERSONE,
  TOKEN,

  async esegui({ browser, app, flow, registro, aiuto }) {
    const { finta, dispositivo, vai, conta, aspetta, scritture, risposteDecisioni, registroFunzioni, tutti, base } = await banco({ browser, app, flow, aiuto });

    const F = await dispositivo('F', 'Amministratore di prova');
    const A = await dispositivo('A', 'Anna Prova');
    const C = await dispositivo('C', 'Carla Prova', { opzioni: TELEFONO });
    const a = A.pagina;
    const f = F.pagina;

    // --- 1 Dove si trova -------------------------------------------------------------------
    registro.titolo('1 Barra, Home da PC, chi non ha decisioni, chi amministra');
    await vai(A, '#/home', '#barra-moduli .voce-moduli');
    const voceA = await aspetta(a, () => Boolean(document.querySelector('#barra-moduli .voce-moduli[data-modulo="decisioni"] .voce-numero')));
    const voci = await a.$$eval('#barra-moduli .voce-moduli', x => x.map(e => e.dataset.modulo || ''));
    const moduliVoci = voci.filter(Boolean);
    registro.controlla('«Decisioni» è la prima voce dei moduli nella barra', voceA && moduliVoci[0] === 'decisioni', voci.join(', '));
    registro.controlla('col numero 5', (await testo(a, '#barra-moduli .voce-moduli[data-modulo="decisioni"] .voce-numero')).trim() === '5');
    const riqA = await aspetta(a, () => Boolean(document.querySelector('#dec-home')));
    // Dalla 0.65.0 (Home per aree) le Decisioni sono l'area grigia in testa
    // (Francesco, 10/12/2026 alle 19:2x: «Grigia "Decisioni"»), con tre righe e
    // «Altre N decisioni».
    const primo = await a.$eval('.home-aree', c => { const r = [...c.querySelectorAll('.in-cima')].find(x => x.innerHTML.trim()); return r ? r.dataset.modulo : ''; }).catch(() => '');
    const areaDec = await a.$eval('.area-scheda[data-area="decisioni"]', s => ({ etichetta: s.querySelector('.area-etichetta').textContent.trim(), classe: s.className, dentro: Boolean(s.querySelector('#dec-home')) })).catch(() => null);
    registro.controlla('in Home il riquadro «Decisioni da prendere» è il primo, nell\'area grigia «Decisioni»', riqA && primo === 'decisioni' && areaDec && areaDec.dentro && areaDec.etichetta === 'Decisioni' && /area-neutro/.test(areaDec.classe), `${primo} ${JSON.stringify(areaDec)}`);
    registro.controlla('titolo e 3 righe su 5', /^Decisioni da prendere · 5$/.test(await testo(a, '#dec-home .rie-testa')) && await conta(a, '#dec-home .rie-elenco .rie-riga') === 3, await testo(a, '#dec-home .rie-testa'));
    const righeHome = await a.$$eval('#dec-home .rie-riga', x => x.map(e => ({ attesa: (e.querySelector('.rie-attesa') || {}).innerText || '', livello: e.dataset.attesa, testo: e.innerText })));
    registro.controlla('in Home la scadenza: la prima «⚠ scaduta …» in ambra, la riservata «entro …» col lucchetto e «Riservata»', /^⚠ scaduta (il |l')\d\d\/\d\d$/.test(righeHome[0].attesa) && righeHome[0].livello === 'attenzione' && /^entro (il |l')/.test(righeHome[1].attesa) && /Riservata/.test(righeHome[1].testo) && await conta(a, '#dec-home .rie-lucchetto') === 1, JSON.stringify(righeHome.map(r => r.attesa)));
    registro.controlla('in Home senza scadenza l\'età («da 3 giorni»), sopra area · argomento, poi «Altre 2 decisioni»', righeHome[2].attesa === 'da 3 giorni' && /^Magazzino · Ringhiere/.test(righeHome[1].testo) && /^Altre 2 decisioni\s*›$/.test((await testo(a, '#dec-home .rie-tutte')).trim()));

    await vai(C, '#/home', '.griglia-moduli');
    await C.pagina.waitForTimeout(2500);
    await vai(C, '#/home', '.griglia-moduli');
    registro.controlla('Carla (nessuna decisione) non ha la tessera', await conta(C.pagina, '.griglia-moduli a[href="#/decisioni"]') === 0);
    await vai(C, '#/decisioni', '.titolo-pagina');
    registro.controlla('Carla su #/decisioni legge «Questo modulo non è attivo per te.»', /Questo modulo non è attivo per te\./.test(await testo(C.pagina, '#vista')), await testo(C.pagina, '#vista'));

    await vai(F, '#/home', '#barra-moduli .voce-moduli');
    const voceF = await aspetta(f, () => ((document.querySelector('#barra-moduli .voce-moduli[data-modulo="decisioni"] .voce-numero') || {}).innerText || '').trim() === '1');
    registro.controlla('chi amministra ha la voce, col numero delle SUE (1)', voceF);

    // --- 2 Elenco ------------------------------------------------------------------------------
    registro.titolo('2 Elenco di Anna: numeri, righe, riservata, filtro, decise di recente, niente di altri');
    await vai(A, '#/decisioni', '#dec-aperte .dec-riga');
    const numeri = await a.$$eval('.dec-numero-valore', x => x.map(e => e.innerText.trim()));
    registro.controlla('numeri: 5 da prendere, 2 in scadenza, 1 decisa negli ultimi 7 giorni', numeri.join(' ') === '5 2 1', numeri.join(' '));
    const ids = await a.$$eval('#dec-aperte .dec-riga', x => x.map(e => Number(e.dataset.id)));
    registro.controlla('5 righe dalla più vecchia', ids.join(',') === '8,1,10,2,9', ids.join(','));
    registro.controlla('la più vecchia dice «scaduta il …»', /^⚠?\s*scaduta (il |l')\d\d\/\d\d$/.test((await testo(a, '#dec-aperte .dec-riga[data-id="8"] .dec-quando')).trim()), await testo(a, '#dec-aperte .dec-riga[data-id="8"] .dec-quando'));
    registro.controlla('quella senza scadenza dice i giorni come in Home («da 3 giorni», «da oggi»)', (await testo(a, '.dec-riga[data-id="10"] .dec-quando')).trim() === 'da 3 giorni' && (await testo(a, '.dec-riga[data-id="9"] .dec-quando')).trim() === 'da oggi');
    const r1 = await testo(a, '.dec-riga[data-id="1"]');
    registro.controlla('la riservata col lucchetto e la parola «Riservata», niente altro', /(^|\n)Riservata$/m.test(r1) && !/la vedi|la vedete/.test(r1) && await conta(a, '.dec-riga[data-id="1"] .dec-lucchetto') === 1, r1);
    registro.controlla('«Consigliata: Fornitore di prova 001» e la domanda intera', /Consigliata: Fornitore di prova 001/.test(r1) && /della scala B\?/.test(r1));
    registro.controlla('filtro per area con «Tutte 5»', /Tutte\s*5/.test(await testo(a, '.dec-area-scheda[data-area=""]')));
    await a.click('.dec-area-scheda[data-area="SAL"]');
    await aspetta(a, () => document.querySelectorAll('#dec-aperte .dec-riga').length === 1);
    registro.controlla('«SAL» lascia 1 riga', await conta(a, '#dec-aperte .dec-riga') === 1);
    await vai(A, '#/decisioni', '#dec-aperte .dec-riga');
    // Dalla 0.73.0 (Designer, n. 67) le tre celle in testa sono filtri: «Da prendere» è scelta, e
    // «Decise di recente» al tocco mostra subito le risposte, una riga per decisione.
    registro.controlla('«Da prendere» è la cella scelta; le altre due no', await a.$eval('[data-numero="da-prendere"]', b => b.getAttribute('aria-pressed') === 'true') && await a.$eval('[data-numero="decise"]', b => b.getAttribute('aria-pressed') === 'false'));
    registro.controlla('niente più «Vedi le risposte date» né gruppo «Decise di recente · N» chiuso', await conta(a, '#dec-storico') === 0 && await conta(a, 'details#dec-recenti') === 0);
    await a.click('[data-numero="decise"]');
    registro.controlla('«Decise di recente»: cella scelta, 1 riga con «Hai risposto: … · il GG/MM alle hh:mm» o «Ha risposto …»', await a.$eval('[data-numero="decise"]', b => b.getAttribute('aria-pressed') === 'true') && await conta(a, '#dec-recenti .dec-riga') === 1 && /^(Hai risposto|Ha risposto \S+): .+ · (il |l')\d\d\/\d\d alle \d\d:\d\d$/.test((await testo(a, '#dec-recenti .dec-esito-chiuso')).trim()), await testo(a, '#dec-recenti'));
    await a.click('[data-numero="in-scadenza"]');
    registro.controlla('«In scadenza»: solo le 2 in scadenza', await conta(a, '#dec-aperte .dec-riga') === 2, String(await conta(a, '#dec-aperte .dec-riga')));
    // Verde del Designer (21/12): con «In scadenza» scelta le schede d'area contano solo quelle 2, e
    // un'area a 0 non si mostra.
    const schedeScad = await a.$$eval('.dec-area-scheda', x => x.map(b => ({ area: b.dataset.area, n: Number((b.innerText.match(/\d+/) || ['-1'])[0]) })));
    const tutteScad = schedeScad.find(s => s.area === '');
    const areeScad = schedeScad.filter(s => s.area);
    registro.controlla('«In scadenza»: «Tutte 2», ogni area ≥ 1 e la somma delle aree fa 2 (nessuna area a 0)',
      (!tutteScad && areeScad.length === 0) || (tutteScad && tutteScad.n === 2 && areeScad.every(s => s.n >= 1) && areeScad.reduce((t, s) => t + s.n, 0) === 2), JSON.stringify(schedeScad));
    // Tavola per il Designer (solo con SCHERMATE): le tre celle-filtro con «In scadenza» scelta.
    await require('./tavole-0770').scatta(a, 'RitocchiDecisioniCelleFiltro');
    await a.click('[data-numero="da-prendere"]');
    registro.controlla('di nuovo «Da prendere»: 5 righe', await conta(a, '#dec-aperte .dec-riga') === 5);
    const pagina = await a.content();
    const altrui = ['Domanda di prova solo per Bruno', 'Domanda di prova di nessuno', 'Domanda di prova dell'];
    registro.controlla('nella pagina nessuna domanda di altri', altrui.every(x => !pagina.includes(x)));
    const datiArrivati = JSON.stringify(risposteDecisioni.filter(x => x.azione === 'elenco'));
    registro.controlla('nei dati arrivati al dispositivo di Anna nessuna decisione di altri né «ChiDecide»', !/solo per Bruno|di nessuno|ChiDecide/.test(JSON.stringify(risposteDecisioni.filter(x => x.azione === 'elenco' && x.corpo.persona && x.corpo.persona.id === 'anna-prova'))), datiArrivati.slice(0, 120));
    registro.controlla('nessun codice a video', !/\bD\d{3}\b/.test(await testo(a, '#vista')));

    // --- 3 Scheda -------------------------------------------------------------------------------
    registro.titolo('3 Scheda con tre opzioni');
    await vai(A, '#/decisioni/scheda?id=1', '#dec-opzioni');
    const ops = await a.$$eval('#dec-opzioni .dec-opzione', x => x.map(e => ({ n: e.dataset.n, t: e.innerText })));
    registro.controlla('4 righe: la consigliata per prima, poi le altre, poi «Altro: scrivo io»', ops.length === 4 && ops[0].n === '1' && ops[3].n === '0' && /Altro: scrivo io/.test(ops[3].t), JSON.stringify(ops.map(o => o.n)));
    registro.controlla('la consigliata ha il gettone «Consigliata» e «Perché: …»', /Consigliata/.test(ops[0].t) && /Perché: costa meno/.test(ops[0].t));
    registro.controlla('«Se scegli questa: …» sotto le opzioni', /Se scegli questa: si ordina oggi, consegna fra tre settimane/.test(ops[0].t) && /Se scegli questa: si ordina oggi, consegna fra dieci giorni/.test(ops[1].t));
    registro.controlla('nessuna opzione parte scelta, «Invia la risposta» spento', await conta(a, 'input[name="dec-scelta"]:checked') === 0 && await a.$eval('#dec-invia', b => b.disabled));
    registro.controlla('«Chiesta il …», «Sblocca: …», riservata', /Chiesta (il |l')\d\d\/\d\d\/\d{4}/.test(await testo(a, '.dec-chiesta')) && /Sblocca: l'ordine delle ringhiere/.test(await testo(a, '.dec-scheda')) && /Riservata/.test(await testo(a, '.dec-scheda')));
    registro.controlla('il contesto mostra tre righe e «Leggi tutto»', await a.$eval('#dec-leggi-tutto', b => !b.hidden).catch(() => false));
    const risposte_ = () => risposteDecisioni.filter(x => x.azione === 'rispondi').length;
    const primaAltro = risposte_();
    await a.click('.dec-opzione[data-n="0"]');
    registro.controlla('con «Altro» l\'etichetta diventa «Nota per l\'area»', (await testo(a, '#dec-etichetta-nota')).trim() === 'Nota per l\'area');
    await a.click('#dec-invia');
    registro.controlla('«Altro» senza nota → «Scrivi la risposta nella nota.» e nessuna richiesta', await a.$eval('#dec-errore-nota', x => !x.hidden && x.innerText === 'Scrivi la risposta nella nota.') && risposte_() === primaAltro);

    // --- 4 Risposta, Annulla, risposta -------------------------------------------------------------
    registro.titolo('4 «Invia la risposta», «Annulla», poi la risposta vera');
    await a.click('.dec-opzione[data-n="2"]');
    await a.click('#dec-invia');
    await aspetta(a, () => Boolean(document.querySelector('#conferma-annulla')));
    registro.controlla('conferma «Risposta inviata a Magazzino: Fornitore di prova 002.» con «Annulla»', /Risposta inviata a Magazzino: Fornitore di prova 002\./.test(await testo(a, '#conferma-fatto')), await testo(a, '#conferma-fatto'));
    registro.controlla('si è tornati all\'elenco', a.url().endsWith('#/decisioni'));
    await a.click('#conferma-annulla');
    await aspetta(a, () => /Annullato/.test((document.querySelector('#conferma-fatto') || {}).innerText || ''));
    registro.controlla('«Annullato: la decisione resta da prendere.»', /Annullato: la decisione resta da prendere\./.test(await testo(a, '#conferma-fatto')));
    await a.waitForTimeout(5600);
    registro.controlla('nessuna scrittura dopo «Annulla»', scritture() === 0, String(scritture()));
    await vai(A, '#/decisioni', '#dec-aperte .dec-riga');
    registro.controlla('la decisione resta fra le aperte', await conta(a, '#dec-aperte .dec-riga[data-id="1"]') === 1);
    await vai(A, '#/decisioni/scheda?id=1', '#dec-opzioni');
    await a.click('.dec-opzione[data-n="2"]');
    await a.click('#dec-invia');
    await aspetta(a, () => Boolean(document.querySelector('#conferma-annulla')));
    await a.waitForSelector('#dec-aperte .dec-riga');
    const subito = await conta(a, '#dec-aperte .dec-riga[data-id="1"]');
    await aspetta(a, () => !document.querySelector('#conferma-annulla'), undefined, 8000);
    await a.waitForTimeout(800);
    registro.controlla('nei 5 secondi la decisione resta fra quelle da prendere (passa fra le decise solo a risposta salvata)', subito === 1, String(subito));
    registro.controlla('dopo i 5 secondi è fuori dalle aperte', await conta(a, '#dec-aperte .dec-riga[data-id="1"]') === 0);
    registro.controlla('dopo 5 s una scrittura sola', scritture() === 1, String(scritture()));
    const rigaVera = finta.dati.find(x => x.ID === 1);
    registro.controlla('nella lista: Risposta «Fornitore di prova 002», Scelta 2, da Anna', rigaVera.Stato === 'Risposta' && rigaVera.Risposta === 'Fornitore di prova 002' && rigaVera.Scelta === 2 && rigaVera.RispostoDaId === 'anna-prova');
    await vai(A, '#/decisioni', '.dec-numero');
    await a.click('[data-numero="decise"]');
    await a.waitForSelector('#dec-recenti');
    registro.controlla('in «Decise di recente»: 2 righe, «Hai risposto: Fornitore di prova 002 · il GG/MM alle hh:mm»', await conta(a, '#dec-recenti .dec-riga') === 2 && /Hai risposto: Fornitore di prova 002 · (il |l')\d\d\/\d\d alle \d\d:\d\d/.test(await a.$eval('#dec-recenti', d => d.textContent)), await testo(a, '#dec-recenti'));
    await vai(A, '#/decisioni/storico', '#dec-storico-elenco');
    registro.controlla('lo storico ha le 3 decise (risposta, ritirata, nuova)', await conta(a, '#dec-storico-elenco .dec-riga') === 3 && /Ritirata dall'area/.test(await testo(a, '#dec-storico-elenco')));

    // --- 5 Due persone, la prima chiude ------------------------------------------------------------
    registro.titolo('5 Decisione in comune: basta la risposta di uno');
    const B = await dispositivo('B', 'Bruno Prova', { opzioni: TELEFONO });
    const b = B.pagina;
    await vai(B, '#/decisioni/scheda?id=2', '#dec-opzioni');
    registro.controlla('«Decidono: Anna e Bruno · basta la risposta di uno»', (await testo(b, '[data-decidono]')).trim() === 'Decidono: Anna e Bruno · basta la risposta di uno', await testo(b, '[data-decidono]'));
    // Anna risponde prima, dalla funzione (un altro dispositivo).
    await vai(A, '#/decisioni/scheda?id=2', '#dec-opzioni');
    await a.click('.dec-opzione[data-n="1"]');
    await a.click('#dec-invia');
    await a.waitForTimeout(5800);
    await b.click('.dec-opzione[data-n="2"]');
    await b.click('#dec-invia');
    const gia = await aspetta(b, () => Boolean(document.querySelector('#dec-non-inviata')), undefined, 12000);
    registro.controlla('Bruno legge «Ha già risposto Anna: la tua risposta non è stata registrata.»', gia && /Ha già risposto Anna: la tua risposta non è stata registrata\./.test(await testo(b, '#dec-non-inviata')), await testo(b, '#dec-non-inviata'));
    registro.controlla('senza «Riprova»', await conta(b, '#dec-riprova-invio') === 0);
    registro.controlla('nella lista resta la risposta di Anna', finta.dati.find(x => x.ID === 2).Risposta === 'Sì, domani');
    await vai(B, '#/decisioni', '.dec-numero');
    await b.click('[data-numero="decise"]');
    await b.waitForSelector('#dec-recenti');
    registro.controlla('per Bruno la riga è fra le decise: «Ha risposto Anna: Sì, domani · il …»', /Ha risposto Anna: Sì, domani · (il |l')/.test(await b.$eval('#dec-recenti', d => d.textContent)));

    // --- 6 Senza rete --------------------------------------------------------------------------
    registro.titolo('6 Senza rete: «Risposta non inviata», poi «Riprova»');
    await vai(A, '#/decisioni/scheda?id=9', '#dec-opzioni');
    await a.click('.dec-opzione[data-n="2"]');
    await a.click('#dec-invia');
    await A.contesto.setOffline(true);
    const nonInviata = await aspetta(a, () => Boolean(document.querySelector('#dec-non-inviata')), undefined, 12000);
    registro.controlla('«Risposta non inviata: riprova tra poco.» con «Riprova»', nonInviata && /Risposta non inviata: riprova tra poco\./.test(await testo(a, '#dec-non-inviata')) && await conta(a, '#dec-riprova-invio') === 1, await testo(a, '#dec-non-inviata'));
    const primaRete = scritture();
    await A.contesto.setOffline(false);
    await a.click('#dec-riprova-invio');
    await aspetta(a, () => !document.querySelector('#dec-non-inviata'), undefined, 10000);
    await a.waitForTimeout(500);
    registro.controlla('con la rete «Riprova» scrive, una volta sola', scritture() === primaRete + 1 && finta.dati.find(x => x.ID === 9).Stato === 'Risposta', `${primaRete} → ${scritture()}`);

    // --- 7 Frasi -------------------------------------------------------------------------------
    registro.titolo('7 Ogni esito ha la sua frase');
    const sorgente = f2 => fs.readFileSync(path.join(base, 'src', f2), 'utf8');
    const esitiDi = t => [...t.matchAll(/esito: '([a-z_]+)'/g)].map(m => m[1]);
    const lis = sorgente('liste-decisioni.js');
    const idt = sorgente('identita.js');
    const verifica = idt.slice(idt.indexOf('async function verifica('), idt.indexOf('\n  }\n', idt.indexOf('async function verifica(')));
    const causa = lis.slice(lis.indexOf('export function causaErroreDecisioni'), lis.indexOf('\n}\n', lis.indexOf('export function causaErroreDecisioni')));
    const esiti = [...new Set([...esitiDi(sorgente('decisioni.js')).filter(x => x !== 'ok'), ...[...causa.matchAll(/'([a-z_]+)'/g)].map(m => m[1]), ...esitiDi(verifica)])];
    const frasi = await a.evaluate(async () => Object.keys((await import('./modules/decisioni/servizio.js')).FRASI));
    const senza = esiti.filter(x => !frasi.includes(x));
    registro.dice('esiti della funzione', esiti.length);
    registro.controlla('ogni esito ha la sua frase', esiti.length >= 20 && senza.length === 0, senza.join(', ') || esiti.join(', '));

    // --- 8 Telefono ----------------------------------------------------------------------------
    registro.titolo('8 A 390 e a 360: niente scorrimento di lato, comandi di almeno 44 × 44');
    const T = await dispositivo('T', 'Anna Prova', { opzioni: STRETTO });
    const T390 = await dispositivo('T390', 'Anna Prova', { opzioni: TELEFONO });
    for (const [t, larghezza] of [[T390, 390], [T, 360]]) {
      for (const [hash, sel] of [['#/decisioni', '#dec-aperte .dec-riga'], ['#/decisioni/scheda?id=10', '#dec-opzioni']]) {
        await vai(t, hash, sel);
        const m = await t.pagina.evaluate(() => {
          const largo = document.documentElement.scrollWidth > window.innerWidth + 1;
          const piccoli = [...document.querySelectorAll('#vista a, #vista button, #vista select, #vista summary, #vista label.dec-opzione')]
            .filter(x => x.offsetParent !== null)
            .map(x => { const r = x.getBoundingClientRect(); return { n: (x.innerText || x.getAttribute('aria-label') || x.tagName).trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) }; })
            .filter(r => r.w < 44 || r.h < 44);
          return { largo, piccoli };
        });
        registro.controlla(`${larghezza} ${hash.slice(0, 24)}: niente di lato, nessun comando sotto 44`, !m.largo && m.piccoli.length === 0, JSON.stringify(m.piccoli).slice(0, 200));
      }
    }

    // --- Console -------------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), ['status of 403 (Forbidden)', 'status of 409 (Conflict)', 'ERR_INTERNET_DISCONNECTED']);
    for (const x of tutti) await x.contesto.close();
  },
};
