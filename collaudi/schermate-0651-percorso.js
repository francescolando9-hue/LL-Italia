// Tavole del percorso unico del SAL (0.65.1, seconda parte) per il Designer:
// Da fare, il passo 1, il passo 4 e i tre casi dopo «Invia» (programmato,
// manca l'indirizzo, partito), più il PDF mandato aperto nella colonna.
//
// NON è un collaudo (il nome non comincia con due cifre). Si usa a mano:
//   DESTINAZIONE=<cartella> COLLAUDI_PORTA=8791 node collaudi/schermate-0651-percorso.js
// Nome delle PNG: AppPercorsoSal0651-[larghezza]-[tema]-[schermata]-[AAAAMMGGhhmm]Claude.png,
// a 1536 e 1920 in chiaro e scuro, a 360 in chiaro.
//
// Funzioni VERE (identità, accesso, SAL) su liste finte con DATI INVENTATI
// (funzioni/collaudi/liste-sal-finte.js), come il collaudo 95, con un
// conteggio per ogni passo:
//   A (Alfa) passo 1, righe 1, 4 e 6 già decise; B (Beta) passo 2; Kappa passo
//   3; Epsilon passo 4 da inviare; Zeta passo 4 programmato; Delta passo 4
//   senza indirizzo; Eta partito; il Sospeso di Gamma e Lambda (lavorazione da
//   scegliere) fra i conteggi da sistemare.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const aiuto = require('./aiuto');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const TOKEN = 'LLI-SEGN-schermate-0651-percorso';
const ALTEZZE = { 1536: 864, 1920: 1080, 360: 780 };
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];
const due = n => String(n).padStart(2, '0');
const ORA = (() => { const g = new Date(); return `${g.getFullYear()}${due(g.getMonth() + 1)}${due(g.getDate())}${due(g.getHours())}${due(g.getMinutes())}`; })();

const percorsoProva = (...parti) => ['X:', 'Archivio di prova', ...parti].join('\\');
const chiave = (nome, n, commessa) => `FornitoreProva${nome}/2026121008${due(n)}ConteggioProva${n}.xlsx|${commessa}`;
const C = {
  epsilon: chiave('Epsilon', 11, 'PRV1'), zeta: chiave('Zeta', 12, 'PRV2'), delta: chiave('Delta', 13, 'PRV1'),
  eta: chiave('Eta', 14, 'PRV3'), kappa: chiave('Kappa', 15, 'PRV2'), lambda: chiave('Lambda', 16, 'PRV3'),
};
const EMESSO = { epsilon: '202612101200SalProvaEpsilon2', zeta: '202612101210SalProvaZeta1', delta: '202612101220SalProvaDelta1', eta: '202612101230SalProvaEta4' };
const PREFISSO = '20261210123000';

async function esegui({ browser, app, flow, registro }) {
  const base = path.join(__dirname, '..', 'funzioni');
  const imp = f => import(pathToFileURL(path.join(base, f)).href);
  const idMod = await imp('src/identita.js');
  const { creaAccesso } = await imp('src/accesso.js');
  const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
  const { creaListeSal } = await imp('src/liste-sal.js');
  const { creaSal, rispostaHttpSal } = await imp('src/sal.js');
  const finteMod = await imp('collaudi/liste-sal-finte.js');
  const regole = await imp('src/regole.js');
  const { creaMemoria } = await imp('src/memoria.js');
  const archivio = creaMemoria();
  const sito = 'https://esempio.sharepoint.invalid/sites/prova';

  // --- I dati -------------------------------------------------------------------------------
  const finte = finteMod.creaListeSalFinte();
  finte.stato.invio = true;
  const { CHIAVE_A, CHIAVE_B } = finteMod;
  const d = finte.dati;
  let id = 9700;
  const aggiungi = (k, campi, extraRighe = () => ({})) => {
    d.ConteggiSalProva.push({ ...d.ConteggiSalProva.find(x => x.Title === CHIAVE_B), ID: id++, Title: k, ...campi });
    for (const r of d.RigheConteggiSalProva.filter(x => x.ChiaveConteggio === CHIAVE_B)) {
      const n = Number(String(r.Title).split('|').pop());
      d.RigheConteggiSalProva.push({ ...r, ID: id++, Title: `${k}|${n}`, ChiaveConteggio: k, ...extraRighe(n) });
    }
  };
  // Dalla correzione dell'11/12 (Designer, punto 9): ogni conteggio col suo
  // file e la sua bozza, coi percorsi interi come nel PDF (unità inventata X:).
  const bozza = (nome, sal) => percorsoProva(`Cantiere di prova ${nome}`, 'Bozze dei nostri SAL', `202612101200BozzaProva${nome}${sal}.xlsx`);
  const fileConteggio = k => percorsoProva(`Cantiere di prova ${k.split('/')[0].replace('FornitoreProva', '')}`, 'Conteggi dei fornitori in arrivo',
    k.split('/')[0].replace('FornitoreProva', 'Fornitore Prova '), k.split('/')[1].split('|')[0]);
  aggiungi(C.epsilon, { Fornitore: 'Fornitore Prova Epsilon', Commessa: 'PRV1', Stato: 'BozzaPronta', NumeroSal: 2, BozzaSal: bozza('Epsilon', 2), FileConteggio: fileConteggio(C.epsilon) });
  aggiungi(C.zeta, { Fornitore: 'Fornitore Prova Zeta', Commessa: 'PRV2', Stato: 'BozzaPronta', NumeroSal: 1, BozzaSal: bozza('Zeta', 1), FileConteggio: fileConteggio(C.zeta) });
  aggiungi(C.delta, { Fornitore: 'Fornitore Prova Delta', Commessa: 'PRV1', Stato: 'BozzaPronta', NumeroSal: 1, BozzaSal: bozza('Delta', 1), FileConteggio: fileConteggio(C.delta) });
  aggiungi(C.eta, { Fornitore: 'Fornitore Prova Eta', Commessa: 'PRV3', Stato: 'Emesso', NumeroSal: 4, BozzaSal: bozza('Eta', 4), FileConteggio: fileConteggio(C.eta) });
  aggiungi(C.kappa, { Fornitore: 'Fornitore Prova Kappa', Commessa: 'PRV2', Stato: 'Verificato', NumeroSal: 7, FileConteggio: fileConteggio(C.kappa) });
  aggiungi(C.lambda, { Fornitore: 'Fornitore Prova Lambda', Commessa: 'PRV3', Stato: 'Verificato', NumeroSal: 2, FileConteggio: fileConteggio(C.lambda) }, n => (n === 2 ? { Lavorazione: 'LAV99999' } : {}));
  for (const k of [CHIAVE_A, CHIAVE_B]) d.ConteggiSalProva.find(x => x.Title === k).FileConteggio = fileConteggio(k);
  const pdf = (nome, titolo) => percorsoProva(`Cantiere di prova ${nome}`, 'SAL emessi dei fornitori', `Fornitore Prova ${nome}`, '2026', `${titolo}.pdf`);
  const emesso = (k, titolo, nome, numero, importo, campi) => d.SalEmessiSalProva.push({
    ID: id++, Title: titolo, Fornitore: `Fornitore Prova ${nome}`, Commessa: k.split('|')[1], SerieSal: 'Serie di prova', Genere: 'Lavori', NumeroSal: numero,
    DataSal: '2026-12-10T12:00:00Z', PeriodoDa: '2026-11-01T12:00:00Z', PeriodoA: '2026-11-30T12:00:00Z', ImportoSal: importo, Credito: importo * 0.95, Ritenuta: importo * 0.05,
    PercorsoPdf: pdf(nome, titolo), EmessoIl: '2026-12-10T15:00:00Z', ChiaveConteggio: k, UltimoGiro: '2026-12-10T15:00:00Z',
    InvioNome: `${nome} Prova srl`, InvioA: `A: ufficio@${nome.toLowerCase()}-prova.invalid`, ...campi,
  });
  emesso(C.epsilon, EMESSO.epsilon, 'Epsilon', 2, 394, {});
  // 394,00 come le sue righe (copiate da B): prima 1.250,00, un dato del
  // collaudo che non tornava col totale della pagina (Designer, punto B).
  emesso(C.zeta, EMESSO.zeta, 'Zeta', 1, 394, {});
  emesso(C.delta, EMESSO.delta, 'Delta', 1, 394, { InvioNome: 'Fornitore Prova Delta', InvioA: '' });
  emesso(C.eta, EMESSO.eta, 'Eta', 4, 394, { EsitoInvio: 'Inviato', InviatoIl: '2026-12-11T06:01:00Z', InviatoA: 'ufficio@eta-prova.invalid' });
  finteMod.aggiungiEmissione(d, PREFISSO, [EMESSO.eta], { Inviata: '2026-12-11T06:01:00+00:00', A: 'ufficio@eta-prova.invalid', Cc: null, Oggetto: 'SAL di prova', IdMessaggio: '<prova0651@posta.invalid>' });
  // Le richieste al giro: la bozza di Kappa chiesta, la mail di Zeta programmata,
  // quelle fatte di Epsilon, Zeta, Delta ed Eta.
  const richiesta = (titolo, tipo, stato, quando) => d.RichiesteGiroSalProva.push({ ID: id++, Title: titolo, Tipo: tipo, Richiesta: quando, Stato: stato, Esito: '' });
  for (const k of [C.epsilon, C.zeta, C.delta, C.eta]) richiesta(k, 'PreparaBozza', 'Fatta', '2026-12-10T08:00:00Z');
  richiesta(C.kappa, 'PreparaBozza', 'Nuova', new Date().toISOString());
  richiesta(EMESSO.zeta, 'InviaSal', 'Nuova', new Date().toISOString());

  const identita = idMod.creaIdentita({
    dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
  });
  const persone = await identita.elencoPersone();
  const idDi = nome => persone.find(p => p.nome === nome).id;
  const valida = (k, n, quando = '2026-12-10T09:00:00Z') => d.ValidazioniSalProva.push({
    ID: id++, Title: `evento-prova-${id}`, ChiaveRiga: `${k}|${n}`, IdPersona: idDi('Amministratore di prova'), Persona: 'Amministratore di prova',
    Esito: 'Va bene', Nota: '', Quando: quando, GiratoDa: '', GiratoIl: '', Dispositivo: 'schermate',
  });
  for (const n of [1, 4, 6]) valida(CHIAVE_A, n);
  for (const k of [CHIAVE_B, C.epsilon, C.zeta, C.delta, C.eta, C.kappa]) for (const n of [1, 2, 3]) valida(k, n);

  // Le decisioni sull'importo ACCESE (Francesco, 11/12: l'impostazione si
  // accende al rilascio, insieme al giro; tavole e prova con l'impostazione
  // accesa). DECISIONI=spente per le tavole della sola rete.
  const decisioniImporto = process.env.DECISIONI !== 'spente';
  finte.stato.pagamento = decisioniImporto;
  const liste = creaListeSal({ sito, chiama: finte.chiama, leggiBinario: finte.leggiFile, ora: () => Date.now(), decisioniImporto });
  const sal = creaSal({ identita, liste, token: TOKEN });
  const acc = creaAccesso({ identita, token: TOKEN });
  const registroFunzioni = [];
  flow.stato.risposte = async (dati, _n, url) => {
    if (url.startsWith('/sal')) {
      const r = await sal.gestisci(dati, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      return r.binario ? { ...r, intestazioni: rispostaHttpSal(r).headers } : r;
    }
    if (url.startsWith('/accesso')) return acc.gestisci(dati);
    if (url.startsWith('/giri')) return { stato: 200, corpo: { esito: 'ok', corse: [] } };
    if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
    if (url.startsWith('/segnalazioni-ricevitore')) return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
    return regole.leggi(dati, archivio, { token: TOKEN, identita });
  };
  const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
  const tutti = [];
  async function dispositivo(nome, opzioni) {
    const t = await aiuto.nuovoTelefono(browser, opzioni);
    tutti.push(t);
    await t.pagina.goto(app.indirizzo + '/index.html');
    await aiuto.attendiInstallazione(t.pagina);
    await t.pagina.evaluate(s => {
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Amministratore di prova' }));
    }, segn);
    const impronta = await t.pagina.evaluate(async n => {
      const a = await import('./core/accesso.js');
      const { idDispositivo } = await import('./core/dispositivo.js');
      await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
      return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
    }, `Dispositivo di prova ${nome}`);
    const riga = await identita.dispositivo(impronta);
    await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi('Amministratore di prova') });
    await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
    await t.pagina.reload();
    return t;
  }
  const scheda = k => `#/sal/scheda?chiave=${encodeURIComponent(k)}`;

  // Una tavola: tema, indirizzo, attesa, preparazione, poi la pagina intera (la
  // vista da PC scorre dentro sé: si allunga la finestra fino al fondo di #vista).
  const scritte = [];
  async function fotografa(t, { larghezza, tema, nome, hash, attesa, prepara, controlla }) {
    const p = t.pagina;
    const altezza = ALTEZZE[larghezza];
    await p.setViewportSize({ width: larghezza, height: altezza });
    await p.evaluate(x => window.temaApp.imposta(x), tema);
    await p.goto(`${app.indirizzo}/index.html${hash}`);
    await p.reload();
    await p.waitForSelector(attesa, { timeout: 20000 });
    await p.waitForTimeout(800);
    if (prepara) await prepara(p, larghezza);
    const dove = `${nome} a ${larghezza}, ${tema}`;
    if (controlla) {
      const tx = (await p.evaluate(() => (document.querySelector('#vista') || document.body).innerText)).replace(/\s+/g, ' ');
      for (const w of controlla) registro.controlla(`${dove}: «${w}»`, tx.includes(w), tx.slice(0, 160));
    }
    const largo = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    registro.controlla(`${dove}: niente scorrimento di lato`, largo <= 0, `${largo} px`);
    const fondo = await p.evaluate(() => {
      const v = document.querySelector('#vista');
      return v ? Math.ceil(v.getBoundingClientRect().top + v.scrollHeight + 24) : 0;
    });
    // La colonna del PDF resta in vista: niente allungamento.
    if (fondo > altezza && nome !== 'pdf-inviato') {
      await p.setViewportSize({ width: larghezza, height: Math.min(fondo, 12000) });
      await p.waitForTimeout(400);
    }
    fs.mkdirSync(DESTINAZIONE, { recursive: true });
    const file = path.join(DESTINAZIONE, `AppPercorsoSal0651-${larghezza}-${tema}-${nome}-${ORA}Claude.png`);
    await p.screenshot({ path: file, fullPage: nome !== 'pdf-inviato' });
    const scritto = fs.existsSync(file) && fs.statSync(file).size > 5000;
    registro.controlla(`${dove}: tavola scritta`, scritto, path.basename(file));
    scritte.push(file);
    await p.setViewportSize({ width: larghezza, height: altezza });
  }

  const PAGINE = [
    { nome: 'dafare', hash: '#/sal', attesa: '#sal-da-fare', controlla: ['Tocca a te', 'Conteggi da sistemare', 'Manca l\'indirizzo email del fornitore'] },
    { nome: 'dafare-tutti', hash: '#/sal', attesa: '#sal-da-fare',
      prepara: async p => { await p.click('[data-filtro="tutti"]'); await p.waitForTimeout(300); },
      controlla: ['4 · Invia: programmato', '3 · Bozza: in preparazione', 'Parte '] },
    { nome: 'passo1', hash: scheda(CHIAVE_A), attesa: '#sal-fascia', controlla: ['Solo da verificare · 2', 'Va bene per la riga che torna','Decise 3 di 6'] },
    { nome: 'passo2', hash: scheda(CHIAVE_B), attesa: '#sal-approva', controlla: ['Righe tutte decise', 'Approva · '] },
    { nome: 'passo4', hash: scheda(C.epsilon), attesa: '#sal-invio-riassunto', controlla: ['La bozza che parte', 'Invia al fornitore', 'Documenti del SAL n. 2'] },
    { nome: 'invia-programmato', hash: scheda(C.zeta), attesa: '#sal-invio', controlla: ['Parte '] },
    { nome: 'invia-senza-indirizzo', hash: scheda(C.delta), attesa: '#sal-invio', controlla: ['Manca l\'indirizzo email del fornitore'] },
    { nome: 'invia-partito', hash: '#/sal/emessi', attesa: '.sal-vista', controlla: ['✓ Inviato il 11/12/2026 alle 07:01'] },
    { nome: 'pdf-inviato', hash: scheda(C.eta), attesa: '#sal-inviato',
      prepara: async (p, larghezza) => {
        if (larghezza < 1024) return;
        await p.click('#sal-documenti [data-documento="pdf"] .sal-apri-pdf');
        await p.waitForSelector('#sal-pdf-colonna', { timeout: 15000 });
        await p.waitForTimeout(1200);
      },
      controlla: ['✓ Inviato il 11/12/2026 alle 07:01'] },
  ];

  registro.titolo('Da PC: 1536 e 1920, chiaro e scuro');
  const F = await dispositivo('F', { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false });
  for (const larghezza of [1536, 1920]) {
    for (const tema of ['chiaro', 'scuro']) for (const pg of PAGINE) await fotografa(F, { larghezza, tema, ...pg });
  }
  registro.titolo('Telefono: 360, chiaro');
  const T = await dispositivo('T', { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
  for (const pg of PAGINE) {
    // Al telefono «Va bene per…» e la barra possono andare a capo: si controlla solo la tavola.
    await fotografa(T, { larghezza: 360, tema: 'chiaro', ...pg, controlla: null });
  }
  registro.dice('tavole', `${scritte.length} in ${DESTINAZIONE}`);
  registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
  registro.controllaConsole(tutti.flatMap(x => x.errori), []);
  for (const x of tutti) await x.contesto.close();
}

async function principale() {
  const app = await aiuto.avviaStatico();
  const flow = await aiuto.avviaFlow();
  const browser = await aiuto.apriBrowser();
  const registro = aiuto.creaRegistro('Tavole 0.65.1 percorso');
  try {
    await esegui({ browser, app, flow, registro });
  } finally {
    await browser.close();
    await flow.chiudi();
    await app.chiudi();
  }
  console.log(registro.falliti ? `\n${registro.falliti} controlli falliti.` : '\nTutto a posto.');
  process.exit(registro.falliti ? 1 : 0);
}
principale().catch(e => { console.error(e); process.exit(1); });
