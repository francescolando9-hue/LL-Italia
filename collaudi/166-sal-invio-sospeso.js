// Collaudo 166 — SAL, «Invia al fornitore»: l'invio perso alla chiusura si dice alla riapertura.
// DATI INVENTATI: le liste finte del SAL (funzioni/collaudi/liste-sal-finte.js), funzione vera.
//
// Il guasto: ricaricando nei 5 secondi di «Annulla» la richiesta parte con `keepalive`, ma il browser a volte la perde
// prima della rete (30/12/2026: Chrome 159 vero, 9 volte su 80). Qui la perdita è messa apposta, sempre: la pagina
// chiama `fetch` con `keepalive` e non parte niente. La riapertura è la ricarica vera della pagina.
//
// PREVISIONE, scritta prima di girarlo (sul codice della 0.79.0 manca la frase: falliscono 1, 3b, 3c, 5, 6, 7 e 9).
// L'app non manda mai senza un tocco: si contano le chiamate `invia` arrivate al server, non solo le righe scritte.
//   1  persa: alla riapertura il SAL è da inviare; passati i 15 secondi il riquadro dice che non è partito, anche alla
//      riapertura dopo; nessuna chiamata; al tocco ne parte UNA; sul dispositivo né il SAL né il fornitore;
//   2  arrivata, e già lavorata: tace e dimentica;
//   3  arrivata in ritardo: a) entro i 15 secondi tace e mostra «Parte …»; b) dopo la frase, il tocco non ne manda
//      un'altra; c) lo stesso con «Invia di nuovo», dove il server non ferma un doppione;
//   4  «Annulla» e poi ricarica: niente sul dispositivo, nessuna frase;
//   5  persa con la nota: il riquadro dice di riscriverla; la nota non è sul dispositivo;
//   6  sul dispositivo c'è un'altra persona: a lei niente, a quella di prima sì;
//   7  lo stato non si legge: nessuna frase, resta ricordato; alla lettura dopo lo dice;
//   8  dopo un giorno si dimentica;
//   9  la pagina si nasconde e torna senza ricaricarsi: lo dice, e nessuna chiamata;
//  10  una nota che si sta scrivendo quando passano i 15 secondi non si perde, anche se la richiesta era arrivata;
//  11  «Invia di nuovo» scritto, risposta persa a pagina aperta, il giro la lavora: il tocco dopo non ne manda un'altra;
//  12  come il 9, ma lo stato non si rilegge: il riquadro dice «PDF non inviato», non tace (rosso su 818e13f);
//  13  il cursore nella nota ancora vuota resta lì quando compare la frase (rosso su 818e13f);
//  14  passo 4, persa con la nota: si apre l'anteprima col campo vuoto, senza il verde che manda subito (Designer,
//      30/12/2026; rosso su 97dfdc2, dove il tocco sul verde mandava la mail senza la nota);
//  15  passo 4, persa con la nota, e il verde premuto prima dei 15 secondi (rosso su 7e4777d): non c'è → l'anteprima
//      con la frase, ma solo passati i 15 secondi; è arrivata → «Parte …»; non si legge → lo dice, e al tocco dopo
//      dice della nota. In nessun caso parte una mail. Rosso su 7e4777d il primo, su d2b007c il primo e il terzo;
//  16  scheda, persa con la nota, anteprima aperta e «Invia il PDF» prima dei 15 secondi: lo dice; solo il tocco dopo
//      manda senza nota (rosso su d2b007c);
//  17  uscita e rientro nei 5 secondi, poi il verde: l'invio di prima parte con la sua nota, e nessuna frase falsa
//      (rosso su d2b007c);
//  18  memoria del dispositivo piena, pagina nascosta, invio perso: dice «PDF non inviato» (rosso su d2b007c);
//  19  passo 4, risposta persa ma richiesta arrivata, e il verde premuto a ridosso dei 15 secondi con la rete lenta: si
//      passa a «Parte …» senza dire «PDF non inviato» (rosso su 7776d3c).
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0166';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const ALFA1 = '202610151200SalProvaAlfa1';
const CHIAVE = 'llitalia.sal.invio-sospeso';

module.exports = {
  nome: 'SAL: l\'invio perso alla chiusura si dice alla riapertura, e niente parte senza un tocco',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeSal } = await imp('src/liste-sal.js');
    const { creaSal } = await imp('src/sal.js');
    const finteMod = await imp('collaudi/liste-sal-finte.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const finte = finteMod.creaListeSalFinte();
    const emesso = finte.dati.SalEmessiSalProva.find(r => r.Title === ALFA1);
    emesso.EmessoIl = '2026-11-25T15:00:00Z';
    const pulito = { ...emesso };
    finte.stato.invio = true;
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
      personeIniziali: [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] },
        { nome: 'Seconda persona di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }],
    });
    const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, ora: () => Date.now() + 11 * 60 * 1000 });
    const sal = creaSal({ identita, liste, token: TOKEN });
    const acc = creaAccesso({ identita, token: TOKEN });
    let letture = 0; // quelle non riuscite
    let perdiRisposta = false; // l'invio si scrive, la risposta no
    let guasto = false; // la lettura dei SAL emessi non riesce
    let chiamate = 0; // gli `invia` veri arrivati al server
    let lento = 0; // millisecondi in più per ogni risposta del SAL
    flow.stato.risposte = async (dati, _n, url) => {
      if (lento && url.startsWith('/sal')) await new Promise(ok => { setTimeout(ok, lento); });
      if (guasto && url.startsWith('/sal') && dati.azione === 'emessi') { letture += 1; return { stato: 502, corpo: { esito: 'errore_lista' } }; }
      if (url.startsWith('/sal')) {
        if (dati.azione === 'invia' && !(dati.parametri || {}).controlla) {
          chiamate += 1;
          if (perdiRisposta) { await sal.gestisci(dati, { registra: () => {} }); return { stato: 502, corpo: { esito: 'errore_lista' } }; }
        }
        return sal.gestisci(dati, { registra: () => {} });
      }
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idPersona = persone.find(p => p.nome === 'Amministratore di prova').id;
    const idSeconda = persone.find(p => p.nome === 'Seconda persona di prova').id;
    const t = await nuovoTelefono(browser, PC);
    const f = t.pagina;
    await f.goto(`${app.indirizzo}/index.html`);
    await aiuto.attendiInstallazione(f);
    await f.evaluate(s => {
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
    }, { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN });
    const impronta = await f.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const { idDispositivo } = await import('./core/dispositivo.js');
      await a.chiamaAccesso('chiedi', { nome: 'Dispositivo di prova S', tipo: 'pc', idDispositivo: await idDispositivo() });
      return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
    });
    const assegna = async id => identita.dispositivi.sposta(await identita.dispositivo(impronta), 'abilitati', { Abilitato: new Date().toISOString(), Persona: id });
    await assegna(idPersona);
    await f.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());

    // La perdita del browser, messa apposta: la richiesta con `keepalive` non parte e non risponde.
    await t.contesto.addInitScript(() => {
      const vera = window.fetch;
      window.fetch = (u, o) => (o && o.keepalive && localStorage.getItem('prova.perdi') === 'si'
        ? new Promise((_, no) => { if (o.signal) o.signal.addEventListener('abort', () => no(new DOMException('persa', 'AbortError'))); }) : vera(u, o));
    });
    const perdi = si => f.evaluate(v => localStorage.setItem('prova.perdi', v), si ? 'si' : 'no');
    const richieste = finte.dati.RichiesteGiroSalProva;
    const invii = () => richieste.filter(x => x.Tipo === 'InviaSal');
    const sulDispositivo = () => f.evaluate(k => localStorage.getItem(k) || '', CHIAVE);
    const daCapo = async () => {
      for (let i = richieste.length - 1; i >= 0; i -= 1) if (richieste[i].Tipo === 'InviaSal') richieste.splice(i, 1);
      for (const k of Object.keys(emesso)) delete emesso[k];
      Object.assign(emesso, pulito);
      chiamate = 0;
      await f.evaluate(k => localStorage.removeItem(k), CHIAVE);
    };
    const scheda = `${app.indirizzo}/index.html#/sal/emesso?id=${ALFA1}`;
    // Fino a «Parte … · Annulla».
    const chiedi = async ({ nota = '' } = {}) => {
      await f.goto(scheda);
      await f.reload();
      await f.waitForSelector('#sal-manda', { timeout: 20000 });
      await f.click('#sal-manda');
      await f.waitForSelector('#sal-ant-manda', { timeout: 15000 });
      if (nota) await f.fill('#sal-invio-nota', nota);
      await f.click('#sal-ant-manda');
      await f.waitForSelector('#sal-invio-annullabile', { timeout: 15000 });
      await f.waitForTimeout(400);
    };
    // L'invio in sospeso invecchia di `ms`, per non aspettare ogni volta i 15 secondi.
    const invecchia = ms => f.evaluate(([k, n]) => {
      const v = JSON.parse(localStorage.getItem(k) || '{}');
      for (const x of Object.values(v)) x.quando -= n;
      if (Object.keys(v).length) localStorage.setItem(k, JSON.stringify(v));
    }, [CHIAVE, ms]);
    const avviso = (ms = 6000) => f.waitForSelector('#sal-invio-avviso', { timeout: ms }).then(x => x.innerText()).catch(() => '');
    // Le schermate delle frasi nuove, solo se si chiede dove metterle.
    const foto = async nome => { if (process.env.FOTO166) await f.screenshot({ path: path.join(process.env.FOTO166, `${nome}.png`) }); };
    const statoAVideo = () => f.$eval('#sal-invio-stato', x => x.dataset.invio).catch(() => '');

    const NON_PARTITO = 'L\'invio non è partito: premi di nuovo.';
    const CON_NOTA = 'L\'invio non è partito e la nota si è persa: riscrivila e premi di nuovo.';
    const apri = async () => { await f.reload(); await f.waitForSelector('#sal-invio-stato', { timeout: 20000 }); };
    const arriva = (ID, stato = 'Nuova') => richieste.push({ ID, Title: ALFA1, Tipo: 'InviaSal', Richiesta: new Date().toISOString(), Stato: stato });
    const conti = () => `${invii().length} righe, ${chiamate} chiamate`;
    const premi = async () => { await f.click('#sal-manda'); await f.click('#sal-ant-manda'); };
    const attendiStato = (quale, ms = 12000) => f.waitForFunction(q => document.querySelector('#sal-invio-stato')?.dataset.invio === q, quale, { timeout: ms }).then(() => true).catch(() => false);

    registro.titolo('1 Persa: il riquadro lo dice, e parte solo al tocco');
    await chiedi();
    await perdi(true);
    const ricordo = await sulDispositivo();
    registro.controlla('sul dispositivo né l\'identificativo del SAL né il fornitore', !/alfa|SalProva/i.test(ricordo), ricordo);
    await apri();
    registro.controlla('appena riaperta il SAL è da inviare, ancora senza la frase', (await statoAVideo()) === 'mai' && (await avviso(3000)) === '', await statoAVideo());
    const frase = await avviso(20000);
    registro.controlla('passati i 15 secondi dice che non è partito', frase === NON_PARTITO, frase);
    await foto('NonPartito');
    await apri();
    registro.controlla('e lo dice anche alla riapertura dopo', (await avviso()) === NON_PARTITO);
    registro.controlla('nessuna chiamata senza tocco', chiamate === 0 && invii().length === 0, conti());
    await perdi(false);
    await premi();
    registro.controlla('al tocco parte UNA richiesta', (await attendiStato('aperta')) && chiamate === 1 && invii().length === 1, conti());
    registro.controlla('e sul dispositivo non resta niente', (await sulDispositivo()) === '', await sulDispositivo());
    await perdi(true);

    registro.titolo('2 Arrivata: tace e dimentica');
    for (const lavorata of [false, true]) {
      await daCapo();
      await chiedi();
      arriva(9001, lavorata ? 'Fatta' : 'Nuova');
      if (lavorata) Object.assign(emesso, { InviatoIl: new Date().toISOString(), InviatoA: 'prova@alfa.invalid', EsitoInvio: 'Inviato' });
      await invecchia(16000);
      await apri();
      registro.controlla(`${lavorata ? 'già lavorata' : 'arrivata'}: nessuna frase, nessuna chiamata, niente resta`, (await avviso(3000)) === '' && chiamate === 0 && (await sulDispositivo()) === '', conti());
    }

    registro.titolo('3 Arrivata in ritardo');
    await daCapo();
    await chiedi();
    await invecchia(8000);
    await apri();
    arriva(9002);
    registro.controlla('a) entro i 15 secondi il riquadro passa a «Parte …», senza la frase', (await attendiStato('aperta')) && (await f.$('#sal-invio-avviso')) === null && chiamate === 0, conti());
    for (const diNuovo of [false, true]) {
      await daCapo();
      if (diNuovo) {
        Object.assign(emesso, { InviatoIl: '2026-11-26T08:00:00Z', InviatoA: 'prova@alfa.invalid', EsitoInvio: 'Inviato' });
        richieste.push({ ID: 8000, Title: ALFA1, Tipo: 'InviaSal', Richiesta: '2026-11-26T07:50:00Z', Stato: 'Fatta' });
      }
      await chiedi();
      await invecchia(16000);
      await apri();
      const detta = await avviso();
      const righe = invii().length + 1;
      arriva(9003, diNuovo ? 'Fatta' : 'Nuova');
      await perdi(false);
      await premi();
      await f.waitForTimeout(8000); // oltre i 5 secondi di «Annulla»
      registro.controlla(`${diNuovo ? 'c) «Invia di nuovo»' : 'b) dopo la frase'}: il tocco non ne manda un'altra`, detta === NON_PARTITO && chiamate === 0 && invii().length === righe, `${detta} ${conti()}`);
      await perdi(true);
    }

    registro.titolo('4 «Annulla» e poi ricarica');
    await daCapo();
    await chiedi();
    await f.click('#sal-invio-annulla');
    registro.controlla('«Annulla» toglie subito l\'invio dal dispositivo', (await sulDispositivo()) === '', await sulDispositivo());
    await apri();
    await f.waitForTimeout(16000);
    registro.controlla('nessuna frase e nessuna chiamata', (await f.$('#sal-invio-avviso')) === null && chiamate === 0, conti());

    registro.titolo('5 Persa con la nota');
    await daCapo();
    await chiedi({ nota: 'Nota di prova riservata' });
    const conNota = await sulDispositivo();
    registro.controlla('la nota non è sul dispositivo', !/riservata/i.test(conNota), conNota);
    await invecchia(16000);
    await apri();
    const dettaNota = await avviso();
    registro.controlla('il riquadro dice di riscrivere la nota', dettaNota === CON_NOTA, dettaNota);
    registro.controlla('e apre l\'anteprima col campo vuoto', (await f.$eval('#sal-invio-nota', x => x.value).catch(() => null)) === '');
    await foto('NonPartitoNota');
    registro.controlla('nessuna chiamata', chiamate === 0, conti());

    registro.titolo('6 Sul dispositivo c\'è un\'altra persona');
    const passaA = async id => { await assegna(id); await f.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso()); };
    await daCapo();
    await chiedi();
    await invecchia(16000);
    await passaA(idSeconda);
    await apri();
    registro.controlla('a lei il riquadro non dice niente', (await avviso(3000)) === '');
    await passaA(idPersona);
    await apri();
    registro.controlla('a quella di prima sì, e nessuna chiamata', (await avviso()) === NON_PARTITO && chiamate === 0, conti());

    registro.titolo('7 Lo stato non si legge');
    await daCapo();
    await chiedi();
    await invecchia(8000);
    await apri(); // il riquadro si disegna; la rilettura, dopo i 15 secondi, non riesce
    guasto = true;
    letture = 0;
    registro.controlla('nessuna frase, e resta ricordato', (await avviso(12000)) === '' && letture > 0 && (await sulDispositivo()) !== '', `${letture} letture non riuscite`);
    guasto = false;
    await apri();
    registro.controlla('alla lettura dopo lo dice, e nessuna chiamata', (await avviso()) === NON_PARTITO && chiamate === 0, conti());

    registro.titolo('8 Dopo un giorno');
    await daCapo();
    await chiedi();
    await invecchia(25 * 60 * 60 * 1000);
    await apri();
    registro.controlla('nessuna frase, niente resta, nessuna chiamata', (await avviso(3000)) === '' && (await sulDispositivo()) === '' && chiamate === 0, await sulDispositivo());

    registro.titolo('9 La pagina si nasconde e torna, senza ricaricarsi');
    await daCapo();
    await chiedi();
    const visibile = v => f.evaluate(x => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x });
      document.dispatchEvent(new Event('visibilitychange'));
    }, v);
    await visibile('hidden');
    await f.waitForTimeout(500);
    await visibile('visible');
    const tornata = await f.waitForFunction(x => document.querySelector('#sal-invio-avviso')?.innerText.trim() === x, NON_PARTITO, { timeout: 35000 }).then(() => true).catch(() => false);
    registro.controlla('lo dice, e nessuna chiamata', tornata && chiamate === 0, conti());

    registro.titolo('10 Una nota a metà quando passano i 15 secondi');
    await daCapo();
    await chiedi();
    await invecchia(9000);
    await apri();
    await f.click('#sal-manda');
    await f.fill('#sal-invio-nota', 'Nota a metà');
    arriva(9004);
    await f.waitForTimeout(9000);
    registro.controlla('la nota è ancora lì', (await f.$eval('#sal-invio-nota', x => x.value).catch(() => '')) === 'Nota a metà');

    registro.titolo('11 «Invia di nuovo», risposta persa a pagina aperta');
    await daCapo();
    Object.assign(emesso, { InviatoIl: '2026-11-26T08:00:00Z', InviatoA: 'prova@alfa.invalid', EsitoInvio: 'Inviato' });
    richieste.push({ ID: 8000, Title: ALFA1, Tipo: 'InviaSal', Richiesta: '2026-11-26T07:50:00Z', Stato: 'Fatta' });
    await perdi(false);
    perdiRisposta = true;
    await chiedi();
    const errore11 = await avviso(9000);
    perdiRisposta = false;
    invii().forEach(x => { x.Stato = 'Fatta'; });
    await f.click('#sal-ant-manda');
    await f.waitForTimeout(8000);
    registro.controlla('una richiesta sola, anche ripremendo', /non inviato/.test(errore11) && chiamate === 1 && invii().length === 2, `${errore11} ${conti()}`);

    registro.titolo('12 La pagina si nasconde e torna, e lo stato non si rilegge');
    await daCapo();
    await perdi(true);
    await chiedi();
    guasto = true;
    letture = 0;
    await visibile('hidden');
    await f.waitForTimeout(500);
    await visibile('visible');
    const errore12 = await avviso(40000);
    registro.controlla('dice che il PDF non è inviato, resta ricordato, nessuna chiamata', /non inviato/.test(errore12) && letture > 0 && (await sulDispositivo()) !== '' && chiamate === 0, `${errore12} ${conti()}`);
    guasto = false;

    registro.titolo('13 Il cursore nella nota ancora vuota');
    await daCapo();
    await chiedi();
    await invecchia(9000);
    await apri();
    await f.click('#sal-manda');
    await f.click('#sal-invio-nota');
    const detta13 = await avviso(12000);
    await f.keyboard.type('Nota');
    const nota13 = await f.$eval('#sal-invio-nota', x => x.value).catch(() => '');
    registro.controlla('compare la frase e si continua a scrivere', detta13 === NON_PARTITO && nota13 === 'Nota', `${detta13} «${nota13}»`);

    registro.titolo('14 Passo 4, persa con la nota');
    await daCapo();
    const alfa3 = '202612111200SalProvaAlfa3';
    const oggi = new Date().toISOString();
    Object.assign(finte.dati.ConteggiSalProva.find(x => x.Title === finteMod.CHIAVE_A), { Stato: 'Emesso' });
    finte.dati.SalEmessiSalProva.push({ ...pulito, ID: 9700, Title: alfa3, NumeroSal: 3, DataSal: oggi, EmessoIl: oggi, UltimoGiro: oggi, ChiaveConteggio: finteMod.CHIAVE_A, PercorsoPdf: `Archivio/SL/${alfa3}.pdf` });
    // Al passo 4: si chiede l'invio con la nota, si perde ricaricando, e la pagina è di nuovo lì col verde.
    const perdiAlPasso4 = async (ms = 0) => {
      await f.goto(`${app.indirizzo}/index.html#/sal/scheda?chiave=${encodeURIComponent(finteMod.CHIAVE_A)}`);
      await f.reload();
      await f.waitForSelector('#sal-manda-subito', { timeout: 20000 });
      await f.click('#sal-manda');
      await f.fill('#sal-invio-nota', 'Nota di prova riservata');
      await f.click('#sal-ant-manda');
      await f.waitForSelector('#sal-invio-annullabile', { timeout: 15000 });
      await f.waitForTimeout(400);
      if (ms) await invecchia(ms);
      await f.reload();
      await f.waitForSelector('#sal-manda-subito', { timeout: 20000 });
    };
    await perdiAlPasso4(9000);
    const detta14 = await avviso(12000);
    const aVideo = await f.evaluate(() => ({ nota: document.querySelector('#sal-invio-nota')?.value, verde: Boolean(document.querySelector('#sal-manda-subito')), fuoco: document.activeElement.id }));
    registro.controlla('la frase, l\'anteprima aperta col campo vuoto, senza «Invia al fornitore»; il cursore non si sposta', detta14 === CON_NOTA && aVideo.nota === '' && !aVideo.verde && aVideo.fuoco !== 'sal-invio-nota', `${detta14} ${JSON.stringify(aVideo)}`);
    await foto('Passo4NotaChiaro');
    await f.waitForTimeout(6000);
    registro.controlla('nessuna richiesta partita da sola', chiamate === 0 && invii().length === 0, conti());
    await perdi(false);
    await f.fill('#sal-invio-nota', 'Nota riscritta').catch(() => {});
    await f.click('#sal-ant-manda', { timeout: 3000 }).catch(() => {});
    await attendiStato('aperta');
    registro.controlla('riscritta la nota, al tocco parte UNA richiesta con la nota', chiamate === 1 && invii().length === 1 && invii()[0].Nota === 'Nota riscritta', `${conti()} «${(invii()[0] || {}).Nota}»`);

    registro.titolo('15 Passo 4, persa con la nota: il verde premuto subito');
    for (const caso of ['non c\'è', 'arrivata', 'non si legge']) {
      await daCapo();
      await perdi(true);
      await perdiAlPasso4();
      await perdi(false);
      if (caso === 'arrivata') richieste.push({ ID: 9701, Title: alfa3, Tipo: 'InviaSal', Richiesta: new Date().toISOString(), Stato: 'Nuova' });
      guasto = caso === 'non si legge';
      const righe = invii().length;
      const premuto = await f.evaluate(k => Object.values(JSON.parse(localStorage.getItem(k)))[0].quando, CHIAVE);
      await f.click('#sal-manda-subito');
      let detta = caso === 'arrivata' ? String(await attendiStato('aperta')) : await avviso(20000);
      const secondi = (Date.now() - premuto) / 1000;
      if (caso === 'non si legge' && /non inviato/.test(detta)) {
        guasto = false;
        await f.click('#sal-ant-manda');
        detta = await f.waitForFunction(x => document.querySelector('#sal-invio-avviso')?.innerText.trim() === x, CON_NOTA, { timeout: 20000 }).then(() => CON_NOTA).catch(() => 'nota persa non detta');
      }
      const campo = await f.$eval('#sal-invio-nota', x => x.value).catch(() => null);
      await f.waitForTimeout(6000); // oltre i 5 secondi di «Annulla»
      const atteso = caso === 'arrivata' ? detta === 'true' : detta === CON_NOTA && campo === '' && (caso !== 'non c\'è' || secondi >= 15);
      registro.controlla(`${caso}: lo dice, e non parte niente`, atteso && chiamate === 0 && invii().length === righe, `${detta} dopo ${secondi.toFixed(1)} s, campo ${JSON.stringify(campo)} ${conti()}`);
      guasto = false;
    }
    registro.titolo('16 Scheda: anteprima e «Invia il PDF» prima dei 15 secondi, con la nota persa');
    await daCapo();
    await perdi(true);
    await chiedi({ nota: 'Nota di prova riservata' });
    await apri();
    await perdi(false);
    await premi();
    const detta16 = await avviso(20000);
    await f.waitForTimeout(6000);
    registro.controlla('dice che la nota si è persa, e non parte niente', detta16 === CON_NOTA && chiamate === 0, `${detta16} ${conti()}`);
    await f.click('#sal-ant-manda', { timeout: 3000 }).catch(() => {});
    registro.controlla('saputo, il tocco dopo manda', (await attendiStato('aperta')) && chiamate === 1, conti());

    registro.titolo('17 Passo 4: uscita e rientro nei 5 secondi, poi il verde');
    await daCapo();
    const passo4 = `${app.indirizzo}/index.html#/sal/scheda?chiave=${encodeURIComponent(finteMod.CHIAVE_A)}`;
    await f.goto(passo4);
    await f.reload();
    await f.waitForSelector('#sal-manda-subito', { timeout: 20000 });
    await f.click('#sal-manda');
    await f.fill('#sal-invio-nota', 'Nota che parte');
    await f.click('#sal-ant-manda');
    await f.waitForSelector('#sal-invio-annullabile', { timeout: 15000 });
    await f.evaluate(() => { window.location.hash = '#/sal'; });
    await f.waitForSelector('#sal-da-fare', { timeout: 15000 });
    await f.evaluate(h => { window.location.hash = h; }, new URL(passo4).hash);
    await f.waitForSelector('#sal-manda-subito', { timeout: 15000 });
    const prima17 = chiamate;
    await f.click('#sal-manda-subito');
    const detta17 = await avviso(3000);
    const partita17 = await attendiStato('aperta', 20000);
    registro.controlla('parte la nota di prima, una volta, senza dire che si è persa', prima17 === 0 && detta17 === '' && partita17 && chiamate === 1 && invii()[0].Nota === 'Nota che parte', `prima ${prima17}, «${detta17}» ${conti()} «${(invii()[0] || {}).Nota}»`);

    registro.titolo('18 Memoria del dispositivo piena, e la pagina si nasconde');
    await daCapo();
    await perdi(true);
    await f.goto(scheda);
    await f.reload();
    await f.waitForSelector('#sal-manda', { timeout: 20000 });
    await f.evaluate(k => {
      const vera = Storage.prototype.setItem;
      Storage.prototype.setItem = function (c, v) { if (c === k) throw new DOMException('piena', 'QuotaExceededError'); return vera.call(this, c, v); };
    }, CHIAVE);
    await premi();
    await f.waitForSelector('#sal-invio-annullabile', { timeout: 15000 });
    await f.waitForTimeout(400);
    await visibile('hidden');
    await f.waitForTimeout(500);
    await visibile('visible');
    const detta18 = await avviso(40000);
    registro.controlla('dice che il PDF non è inviato, e nessuna chiamata', /non inviato/.test(detta18) && chiamate === 0, `${detta18} ${conti()}`);
    registro.titolo('19 Passo 4: risposta persa, richiesta arrivata, tocco a ridosso dei 15 secondi');
    await daCapo();
    await f.goto(passo4);
    await f.reload();
    await f.waitForSelector('#sal-manda-subito', { timeout: 20000 });
    await f.click('#sal-manda-subito');
    await f.waitForSelector('#sal-invio-annullabile', { timeout: 15000 });
    await f.waitForTimeout(400);
    const premuto19 = await f.evaluate(k => Object.values(JSON.parse(localStorage.getItem(k)))[0].quando, CHIAVE);
    await f.evaluate(() => {
      const vera = window.fetch;
      window.fetch = (u, o) => (o && o.keepalive ? Promise.reject(new TypeError('persa')) : vera(u, o));
      window.frasiViste = [];
      new MutationObserver(() => { const a = document.querySelector('#sal-invio-avviso'); if (a) window.frasiViste.push(a.innerText); }).observe(document.body, { childList: true, subtree: true });
    });
    await visibile('hidden');
    richieste.push({ ID: 9702, Title: alfa3, Tipo: 'InviaSal', Richiesta: new Date().toISOString(), Stato: 'Nuova' });
    await visibile('visible');
    lento = 1500;
    await f.waitForTimeout(Math.max(0, premuto19 + 14300 - Date.now()));
    await f.click('#sal-manda-subito');
    const partita19 = await attendiStato('aperta', 20000);
    lento = 0;
    const viste19 = await f.evaluate(() => window.frasiViste);
    registro.controlla('passa a «Parte …», nessuna frase falsa, nessuna chiamata', partita19 && viste19.length === 0 && chiamate === 0, `${JSON.stringify([...new Set(viste19)])} ${conti()}`);
    await t.contesto.close();
  },
};
