// Collaudo 166 — SAL, «Invia al fornitore»: l'invio perso alla chiusura si completa alla riapertura.
// DATI INVENTATI: le liste finte del SAL (funzioni/collaudi/liste-sal-finte.js), funzione vera.
//
// Il guasto: ricaricando nei 5 secondi di «Annulla» la richiesta parte con `keepalive`, ma il browser a volte la perde
// prima della rete (30/12/2026: Chrome 159 vero, 9 volte su 80). Qui la perdita è messa apposta, sempre: la pagina
// chiama `fetch` con `keepalive` e non parte niente. La riapertura è la ricarica vera della pagina.
//
// PREVISIONE, scritta prima di girarlo (sul codice della 0.79.0 falliscono 1, 6, 7, 11, 12 e le frasi di 5 e 8):
//   1  persa: alla riapertura il SAL è ancora da inviare (non sembra inviato), poi parte UNA richiesta, da sola, e la
//      pagina aperta passa a «Parte …»; sul dispositivo, nell'attesa, né l'identificativo del SAL né il fornitore;
//   2  arrivata: alla riapertura nessuna seconda richiesta;
//   3  un'altra persona l'ha già inviato (mail partita): nessuna seconda richiesta;
//   4  «Annulla» e poi ricarica: nessuna richiesta, niente resta sul dispositivo;
//   5  persa con la nota: non parte senza nota; il riquadro lo dice finché non si preme; la nota non è sul dispositivo;
//   6  persa, due finestre aperte insieme: UNA richiesta;
//   7  persa, e alla riapertura la risposta del server si perde: alla riapertura dopo, sempre UNA;
//   8  premuto da più di 10 minuti: non parte da sé, il riquadro lo dice, e premendo di nuovo parte UNA richiesta;
//      a 9 minuti invece parte;
//   9  un'altra persona l'ha chiesto e poi annullato: nessuna richiesta, anche se il SAL è di nuovo da inviare;
//  10  sul dispositivo è entrata un'altra persona: nessuna richiesta, e a lei il riquadro non dice niente, nemmeno
//      passati i 10 minuti; a quella di prima sì;
//  11  tornata la persona di prima, entro i 10 minuti, parte UNA richiesta;
//  12  lo stato (del SAL, della persona, della posta inviata) non si legge: nessuna richiesta; alla riapertura dopo UNA;
//  13  «Invia di nuovo» (qui il server non ferma un doppione): persa, ne parte UNA; arrivata e lavorata, nessuna;
//  14  la pagina si nasconde e torna senza ricaricarsi: UNA richiesta, e il riquadro non dice «non inviato»;
//  15  si preme «Invia» mentre l'invio in sospeso sta partendo: UNA richiesta, e niente «Annulla» che non annulla;
//  16  due finestre col SAL aperto: UNA chiamata al server, e tutte e due passano a «Parte …»;
//  17  l'orologio torna indietro: non parte da sé, e il riquadro lo dice.
// Dove conta che l'app si astenga si guardano le chiamate `invia` arrivate al server, non solo le righe scritte: il
// server risponde `gia` a una richiesta ripetuta, e le righe da sole non direbbero niente dell'app.
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0166';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const ALFA1 = '202610151200SalProvaAlfa1';
const CHIAVE = 'llitalia.sal.invio-sospeso';

module.exports = {
  nome: 'SAL: l\'invio perso alla chiusura si completa alla riapertura, una volta sola',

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
    let perdiRisposta = false;
    let guasto = ''; // 'emessi', 'accesso' o 'posta': la lettura che non riesce
    let lento = 0; // quanto ci mette il server a scrivere un invio
    let chiamate = 0; // gli `invia` veri arrivati al server
    flow.stato.risposte = async (dati, _n, url) => {
      if (guasto === 'emessi' && url.startsWith('/sal') && dati.azione === 'emessi') return { stato: 502, corpo: { esito: 'errore_lista' } };
      if (guasto === 'accesso' && url.startsWith('/accesso')) return { stato: 502, corpo: { esito: 'errore_lista' } };
      if (url.startsWith('/sal')) {
        const vero = dati.azione === 'invia' && !(dati.parametri || {}).controlla;
        if (vero) {
          chiamate += 1;
          if (lento) await new Promise(fine => { setTimeout(fine, lento); });
        }
        const r = await sal.gestisci(dati, { registra: () => {} });
        if (guasto === 'posta' && dati.azione === 'emessi') return { ...r, corpo: { ...r.corpo, posta: { letta: false } } };
        if (perdiRisposta && dati.azione === 'invia' && !(dati.parametri || {}).controlla) { perdiRisposta = false; return { stato: 502, corpo: { esito: 'errore_lista' } }; }
        return r;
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
      for (const x of Object.values(v)) { x.quando -= n; x.premuto -= n; }
      if (Object.keys(v).length) localStorage.setItem(k, JSON.stringify(v));
    }, [CHIAVE, ms]);
    const attesi = async (n, ms = 6000) => {
      const fine = Date.now() + ms;
      while (invii().length < n && Date.now() < fine) await f.waitForTimeout(100);
      await f.waitForTimeout(2500); // il tempo a una seconda, se ci fosse
      return invii().length;
    };
    const avviso = (ms = 6000) => f.waitForSelector('#sal-invio-avviso', { timeout: ms }).then(x => x.innerText()).catch(() => '');
    // Le schermate delle frasi nuove, solo se si chiede dove metterle.
    const foto = async nome => { if (process.env.FOTO166) await f.screenshot({ path: path.join(process.env.FOTO166, `${nome}.png`) }); };
    const statoAVideo = () => f.$eval('#sal-invio-stato', x => x.dataset.invio).catch(() => '');

    registro.titolo('1 Persa: alla riapertura si completa, una volta sola');
    await chiedi();
    await perdi(true);
    const ricordo = await sulDispositivo();
    registro.controlla('sul dispositivo né l\'identificativo del SAL né il fornitore', !/alfa|SalProva/i.test(ricordo), ricordo);
    await f.reload();
    await f.waitForSelector('#sal-invio-stato', { timeout: 20000 });
    registro.controlla('appena riaperta il SAL è ancora da inviare, e nessuna richiesta', (await statoAVideo()) === 'mai' && invii().length === 0, `${await statoAVideo()} ${invii().length}`);
    registro.controlla('poi parte UNA richiesta, da sola', (await attesi(1, 20000)) === 1 && invii()[0].Stato === 'Nuova', String(invii().length));
    registro.controlla('la pagina aperta passa a «Parte …»', (await statoAVideo()) === 'aperta', await statoAVideo());
    registro.controlla('sul dispositivo non resta niente', (await sulDispositivo()) === '', await sulDispositivo());

    registro.titolo('2 e 3 Arrivata: mai una seconda volta');
    for (const lavorata of [false, true]) {
      await daCapo();
      await perdi(false);
      await chiedi();
      // Arriva di sicuro, ma la pagina si chiude senza saperlo: la richiesta la scrive qui il server.
      await perdi(true);
      richieste.push({ ID: 9001, Title: ALFA1, Tipo: 'InviaSal', Richiesta: new Date().toISOString(), Stato: lavorata ? 'Fatta' : 'Nuova' });
      if (lavorata) Object.assign(emesso, { InviatoIl: new Date().toISOString(), InviatoA: 'prova@alfa.invalid', EsitoInvio: 'Inviato' });
      await invecchia(14000);
      await f.reload();
      registro.controlla(lavorata ? '3 già inviato da un\'altra persona: nessuna seconda richiesta' : '2 arrivata: nessuna seconda richiesta', (await attesi(2)) === 1 && chiamate === 0, `${invii().length} righe, ${chiamate} chiamate`);
      registro.controlla('e sul dispositivo non resta niente', (await sulDispositivo()) === '', await sulDispositivo());
    }

    registro.titolo('4 «Annulla» e poi ricarica: niente');
    await daCapo();
    await chiedi();
    await f.click('#sal-invio-annulla');
    registro.controlla('«Annulla» toglie subito l\'invio dal dispositivo', (await sulDispositivo()) === '', await sulDispositivo());
    await f.reload();
    registro.controlla('nessuna richiesta', (await attesi(1, 17000)) === 0, String(invii().length));

    registro.titolo('5 Persa con la nota: non parte senza, e lo dice');
    await daCapo();
    await chiedi({ nota: 'Nota di prova riservata' });
    const conNota = await sulDispositivo();
    registro.controlla('la nota non è sul dispositivo', !/riservata/i.test(conNota), conNota);
    await invecchia(14000);
    await f.reload();
    const detta = await avviso(12000);
    registro.controlla('il riquadro dice di riscrivere la nota', detta === 'L\'invio non è partito: riscrivi la nota e premi di nuovo.', detta);
    await foto('NonPartitoNota');
    registro.controlla('e nessuna richiesta è partita', (await attesi(1, 2000)) === 0, String(invii().length));
    await f.reload();
    registro.controlla('alla riapertura dopo lo dice ancora', /riscrivi la nota/.test(await avviso()));

    registro.titolo('6 Due finestre aperte insieme: una richiesta');
    await daCapo();
    await chiedi();
    await invecchia(12000);
    const g = await t.contesto.newPage();
    await Promise.all([f.reload(), g.goto(`${app.indirizzo}/index.html#/home`)]);
    registro.controlla('UNA richiesta, chiesta una volta sola', (await attesi(1, 12000)) === 1 && chiamate === 1, `${invii().length} righe, ${chiamate} chiamate`);
    await g.close();

    registro.titolo('7 La risposta si perde mentre si completa: sempre una');
    await daCapo();
    await chiedi();
    await invecchia(14000);
    perdiRisposta = true;
    await f.reload();
    registro.controlla('la richiesta è scritta', (await attesi(1, 8000)) === 1, String(invii().length));
    registro.controlla('la risposta si è persa: resta ricordato', (await sulDispositivo()) !== '');
    await f.reload();
    registro.controlla('alla riapertura dopo resta UNA', (await attesi(2, 5000)) === 1 && chiamate === 1, `${invii().length} righe, ${chiamate} chiamate`);
    registro.controlla('e sul dispositivo non resta niente', (await sulDispositivo()) === '', await sulDispositivo());

    registro.titolo('8 Dieci minuti dalla pressione');
    await daCapo();
    await chiedi();
    await invecchia(9 * 60 * 1000);
    await f.reload();
    registro.controlla('a 9 minuti parte UNA richiesta', (await attesi(1, 8000)) === 1, String(invii().length));
    await daCapo();
    await chiedi();
    await invecchia(10 * 60 * 1000);
    await f.reload();
    const tardi = await avviso();
    registro.controlla('dopo 10 minuti il riquadro dice di premere di nuovo', tardi === 'L\'invio non è partito: premi di nuovo.', tardi);
    await foto('NonPartito');
    registro.controlla('e nessuna richiesta parte da sé', (await attesi(1, 4000)) === 0, String(invii().length));
    await perdi(false);
    await f.click('#sal-manda');
    await f.click('#sal-ant-manda');
    registro.controlla('premendo di nuovo parte UNA richiesta', (await attesi(1, 12000)) === 1, String(invii().length));
    await f.reload();
    await f.waitForSelector('#sal-invio-stato', { timeout: 20000 });
    registro.controlla('la frase non c\'è più, e sul dispositivo non resta niente', (await avviso(2500)) === '' && (await sulDispositivo()) === '', await sulDispositivo());
    await perdi(true);

    registro.titolo('9 Un\'altra persona l\'ha chiesto e poi annullato');
    await daCapo();
    await chiedi();
    richieste.push({ ID: 9002, Title: ALFA1, Tipo: 'InviaSal', Richiesta: new Date().toISOString(), Stato: 'Annullata' });
    await invecchia(14000);
    await f.reload();
    await f.waitForSelector('#sal-invio-stato', { timeout: 20000 });
    registro.controlla('il SAL è di nuovo da inviare', ['mai', 'errore'].includes(await statoAVideo()), await statoAVideo());
    registro.controlla('nessuna richiesta nuova, e niente resta', (await attesi(2)) === 1 && (await sulDispositivo()) === '', `${invii().length} ${await sulDispositivo()}`);

    registro.titolo('10 e 11 Sul dispositivo entra un\'altra persona, poi torna quella di prima');
    await daCapo();
    await chiedi();
    await assegna(idSeconda);
    await invecchia(14000);
    await f.reload();
    await f.waitForSelector('#sal-invio-stato', { timeout: 20000 });
    registro.controlla('10 con un\'altra persona nessuna richiesta', (await attesi(1)) === 0, String(invii().length));
    await assegna(idPersona);
    await f.reload();
    registro.controlla('11 tornata la persona di prima parte UNA richiesta', (await attesi(1, 8000)) === 1, String(invii().length));
    await daCapo();
    await chiedi();
    await assegna(idSeconda);
    await f.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
    await invecchia(11 * 60 * 1000);
    await f.reload();
    await f.waitForSelector('#sal-invio-stato', { timeout: 20000 });
    registro.controlla('10 dopo 10 minuti a un\'altra persona il riquadro non dice niente', (await avviso(3000)) === '');
    await assegna(idPersona);
    await f.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
    await f.reload();
    registro.controlla('e a quella di prima sì', /premi di nuovo/.test(await avviso()));

    registro.titolo('12 Lo stato non si legge: non si manda');
    for (const quale of ['emessi', 'accesso', 'posta']) {
      await daCapo();
      await chiedi();
      await invecchia(14000);
      guasto = quale;
      await f.goto(`${app.indirizzo}/index.html#/home`);
      await f.reload();
      registro.controlla(`${quale}: nessuna richiesta, e resta ricordato`, (await attesi(1)) === 0 && chiamate === 0 && (await sulDispositivo()) !== '', `${invii().length} righe, ${chiamate} chiamate`);
      guasto = '';
      await f.reload();
      registro.controlla(`${quale}: alla riapertura dopo ne parte UNA`, (await attesi(1, 8000)) === 1, String(invii().length));
    }

    registro.titolo('13 «Invia di nuovo»');
    const giaInviato = { InviatoIl: '2026-11-26T08:00:00Z', InviatoA: 'prova@alfa.invalid', EsitoInvio: 'Inviato' };
    for (const arrivata of [false, true]) {
      await daCapo();
      Object.assign(emesso, giaInviato);
      richieste.push({ ID: 8000, Title: ALFA1, Tipo: 'InviaSal', Richiesta: '2026-11-26T07:50:00Z', Stato: 'Fatta' });
      await chiedi();
      if (arrivata) richieste.push({ ID: 9003, Title: ALFA1, Tipo: 'InviaSal', Richiesta: new Date().toISOString(), Stato: 'Fatta' });
      await invecchia(14000);
      await f.reload();
      const righe = await attesi(arrivata ? 3 : 2, 8000);
      registro.controlla(arrivata ? 'arrivata e lavorata: nessuna chiamata' : 'persa: ne parte UNA', righe === 2 && chiamate === (arrivata ? 0 : 1), `${righe} righe, ${chiamate} chiamate`);
    }

    registro.titolo('14 La pagina si nasconde e torna, senza ricaricarsi');
    await daCapo();
    await chiedi();
    const visibile = v => f.evaluate(x => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x });
      document.dispatchEvent(new Event('visibilitychange'));
    }, v);
    await visibile('hidden');
    await f.waitForTimeout(500);
    await visibile('visible');
    registro.controlla('UNA richiesta', (await attesi(1, 22000)) === 1 && chiamate === 1, `${invii().length} righe, ${chiamate} chiamate`);
    await f.waitForTimeout(8000); // oltre i 20 secondi in cui scade la prima richiesta
    registro.controlla('il riquadro dice «Parte …» e nessun errore', (await statoAVideo()) === 'aperta' && (await f.$('#sal-invio-avviso')) === null, await statoAVideo());

    registro.titolo('15 Si preme mentre l\'invio in sospeso sta partendo');
    await daCapo();
    await chiedi();
    await invecchia(14000);
    lento = 4000;
    await f.reload();
    await f.waitForSelector('#sal-manda', { timeout: 20000 });
    await f.click('#sal-manda');
    for (let i = 0; i < 100 && chiamate === 0; i += 1) await f.waitForTimeout(100);
    await f.click('#sal-ant-manda');
    const conAnnulla = await f.waitForSelector('#sal-invio-annullabile', { timeout: 7000 }).then(() => true).catch(() => false);
    lento = 0;
    registro.controlla('niente «Annulla» su un invio già partito', !conAnnulla);
    registro.controlla('UNA richiesta, e il riquadro dice «Parte …»', invii().length === 1 && chiamate === 1 && (await statoAVideo()) === 'aperta', `${invii().length} righe, ${chiamate} chiamate, ${await statoAVideo()}`);

    registro.titolo('16 Due finestre col SAL aperto');
    await daCapo();
    await chiedi();
    await invecchia(8000);
    const h = await t.contesto.newPage();
    await Promise.all([f.reload(), h.goto(scheda)]);
    registro.controlla('UNA chiamata', (await attesi(1, 14000)) === 1 && chiamate === 1, `${invii().length} righe, ${chiamate} chiamate`);
    const nellAltra = await h.$eval('#sal-invio-stato', x => x.dataset.invio).catch(() => '');
    registro.controlla('tutte e due passano a «Parte …»', (await statoAVideo()) === 'aperta' && nellAltra === 'aperta', `${await statoAVideo()} e ${nellAltra}`);
    await h.close();

    registro.titolo('17 L\'orologio torna indietro');
    await daCapo();
    await chiedi();
    await invecchia(-60 * 60 * 1000);
    await f.reload();
    registro.controlla('il riquadro dice di premere di nuovo', /premi di nuovo/.test(await avviso()));
    registro.controlla('e nessuna richiesta parte da sé', (await attesi(1, 3000)) === 0 && chiamate === 0, String(chiamate));
    await t.contesto.close();
  },
};
