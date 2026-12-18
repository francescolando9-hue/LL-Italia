// Passi per una segnalazione tolta in ufficio (dalla 0.49.1).
//
// Il caso vero, 03/12/2026 alle 19:49, sul telefono di Francesco: due
// «Chiusura · MNG» restavano in «Da inviare» con «La segnalazione non è ancora
// arrivata in ufficio: si riprova da sola.», per sempre. La segnalazione era
// stata tolta dalla pulizia delle prove, le funzioni rispondevano 409
// `segnalazione_sconosciuta` e il telefono riprovava all'infinito, senza un
// modo per toglierle.
//
// Regola: il 409 `segnalazione_sconosciuta` è un'attesa SOLO se l'apertura di
// quella segnalazione è ancora nella coda di questo telefono. Altrimenti è un
// rifiuto definitivo, `segnalazione_tolta`, e il passo va fra i «Non
// registrati».
//
// Server vero delle funzioni (regole.js) su un archivio in memoria.
//
// PREVISIONE, scritta prima di girarlo: MNG aperta e arrivata; la scheda si
// apre, la segnalazione si toglie dall'archivio, «Risolto, chiudi» → la
// chiusura arriva al server (409), poi sta fra i «Non registrati» con «la
// segnalazione non c’è più in ufficio», e «Da inviare» non ha nessun
// «Errore», e la segnalazione tolta non compare più in «Tocca a te» né fra
// le aperte. Dopo il primo 409 al server arrivano al massimo 2 tentativi della
// chiusura (nessun giro infinito). `aperturaInCoda`: apertura in coda → vero;
// apertura inviata → falso; apertura di un'altra segnalazione → falso; nessuna
// apertura → falso. Nessun errore in console.
//
// Dalla 0.50.1, il caso vero del 04/12/2026 alle 12:01, sempre sul telefono di
// Francesco: «Ho capito, togli» toglieva la chiusura rifiutata, e con lei
// l'unico segno che la segnalazione era stata tolta; l'app la ricostruiva
// dall'apertura (inviata, tenuta fra gli ultimi passi) e la rimetteva in
// «Tocca a te». Si richiudeva, nuovo 409, di nuovo «Non registrati»: un giro.
// Regola: un'apertura già arrivata al server non ricostruisce la segnalazione
// se l'elenco è stato riletto dopo il suo arrivo (con un margine) e non la
// contiene: per il server non c'è più (tolta in ufficio, o chiusa da più di 30
// giorni).
//
// PREVISIONE 0.50.1, scritta prima di girarlo: sul codice 0.50.0 il collaudo è
// rosso su «dopo “Ho capito, togli” la segnalazione non torna». Dopo la
// correzione: «Ho capito, togli» toglie la riga dai «Non registrati»; la
// segnalazione non torna né in «Tocca a te» in cima all'app, né fra le aperte,
// neanche dopo una rilettura dell'elenco; nessun'altra chiusura arriva al
// server. `segnalazioniDelTelefono`: apertura in coda → c'è; apertura
// arrivata e elenco letto prima → c'è; apertura arrivata ed elenco letto
// dentro il margine → c'è; apertura arrivata ed elenco letto dopo il margine
// senza di lei → non c'è; stessa cosa ma il server la elenca → c'è (quella del
// server).
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { identitaVera, registraTelefono } = require('./persona-registrata');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0491';
const IO = 'Paolo Sanzarello';
const FRASE = 'la segnalazione non c\'è più in ufficio'; // testo del Designer (C19)

async function schermata(pagina, nome) {
  const cartella = path.join(__dirname, 'materiale', 'schermate0491');
  fs.mkdirSync(cartella, { recursive: true });
  await pagina.screenshot({ path: path.join(cartella, `${nome}.png`), fullPage: false });
}

module.exports = {
  nome: 'Segnalazione tolta in ufficio: il passo va fra i «Non registrati», non riprova per sempre',

  async esegui({ browser, app, flow, registro }) {
    const base = path.join(__dirname, '..', 'funzioni', 'src');
    const regole = await import(pathToFileURL(path.join(base, 'regole.js')).href);
    const { creaMemoria } = await import(pathToFileURL(path.join(base, 'memoria.js')).href);
    const archivio = creaMemoria();
    // Dalla 0.63.0 (consegna §12) chiude e riapre solo chi supervisiona da un
    // dispositivo registrato: identità vera e telefono registrato (persona-registrata.js).
    const { identita, accesso } = await identitaVera(TOKEN);
    const chiusure = [];
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/accesso')) return accesso.gestisci(dati);
      if (url.startsWith('/segnalazioni-elenco')) return regole.leggi(dati, archivio, { token: TOKEN, identita });
      const r = await regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
      if (dati && dati.azione === 'chiusura') chiusure.push(r.stato);
      return r;
    };
    const attendi = async (condizione, descrizione, ms = 30000) => {
      const fine = Date.now() + ms;
      while (Date.now() < fine) {
        if (await condizione()) return;
        await new Promise(r => setTimeout(r, 200));
      }
      throw new Error(`Attesa scaduta (${descrizione})`);
    };

    const { pagina: p, errori, contesto } = await nuovoTelefono(browser);
    await p.goto(app.indirizzo + '/index.html');
    await p.evaluate(([nome, segn]) => {
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: nome }));
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
    }, [IO, { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN }]);
    await registraTelefono(p, identita, IO);

    registro.titolo('aperturaInCoda: si aspetta solo se l’apertura è ancora sul telefono');
    const casi = await p.evaluate(async () => {
      const m = await import('/modules/segnalazioni/invio.js');
      const a = { azione: 'apertura', idSegnalazione: 'S1', stato: 'in_coda' };
      return {
        inCoda: m.aperturaInCoda('S1', [a]),
        inErrore: m.aperturaInCoda('S1', [{ ...a, stato: 'errore' }]),
        inviata: m.aperturaInCoda('S1', [{ ...a, stato: 'inviata' }]),
        altra: m.aperturaInCoda('S2', [a]),
        nessuna: m.aperturaInCoda('S1', [{ azione: 'chiusura', idSegnalazione: 'S1', stato: 'in_coda' }]),
        frase: m.RIFIUTI_DEFINITIVI.segnalazione_tolta,
      };
    });
    registro.controlla('apertura in coda → si aspetta', casi.inCoda === true);
    registro.controlla('apertura in errore (non ancora arrivata) → si aspetta', casi.inErrore === true);
    registro.controlla('apertura già inviata → non si aspetta', casi.inviata === false);
    registro.controlla('apertura di un’altra segnalazione → non si aspetta', casi.altra === false);
    registro.controlla('nessuna apertura sul telefono → non si aspetta', casi.nessuna === false);
    registro.controlla('il rifiuto «segnalazione_tolta» ha la sua frase', String(casi.frase || '').includes(FRASE), casi.frase);

    registro.titolo('MNG aperta, poi tolta in ufficio, poi chiusa dal telefono');
    await p.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
    await p.waitForSelector('#commessa');
    await p.selectOption('#commessa', 'MNG');
    await p.check('input[name="ambito"][value="Alloggio"]');
    const scelta = await p.waitForSelector('#unita, #dove-testo');
    if (await scelta.evaluate(e => e.tagName) === 'SELECT') await p.selectOption('#unita', { index: 1 });
    else await p.fill('#dove-testo', 'A1');
    await p.fill('#titolo', 'Prova da togliere');
    await p.fill('#testo', 'Prova da togliere: vedi sul posto');
    await p.click('#invia-segnalazione');
    const seg = () => [...archivio.segnalazioni.entries()].find(([, s]) => s.Titolo === 'Prova da togliere');
    await attendi(() => Boolean(seg()), 'apertura arrivata');
    const idSeg = seg()[1].IdSegnalazione;
    // L'apertura deve risultare «Inviata» sul telefono prima di andare avanti.
    await attendi(() => p.evaluate(async id => {
      const c = await import('/modules/segnalazioni/coda.js');
      return (await c.elenca()).some(r => r.azione === 'apertura' && r.idSegnalazione === id && r.stato === 'inviata');
    }, idSeg), 'apertura inviata sul telefono');

    await p.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${idSeg}&t=1`);
    await p.waitForSelector('#chiudi');
    await p.fill('#a-testo', 'Sistemato');
    // La pulizia in ufficio: la segnalazione non c'è più.
    archivio.segnalazioni.delete(seg()[0]);
    await p.click('#chiudi');

    const statoChiusura = () => p.evaluate(async id => {
      const c = await import('/modules/segnalazioni/coda.js');
      const r = (await c.elenca()).find(x => x.azione === 'chiusura' && x.idSegnalazione === id);
      return r ? `${r.stato}/${r.esitoServer || ''}` : 'assente';
    }, idSeg);
    await attendi(async () => (await statoChiusura()) === 'inviata/segnalazione_tolta', 'chiusura fra i rifiutati');
    registro.controlla('la chiusura è arrivata al server e ha avuto 409', chiusure.length >= 1 && chiusure[0] === 409, chiusure.join(','));
    registro.controlla('sul telefono è «inviata» con esito segnalazione_tolta', (await statoChiusura()) === 'inviata/segnalazione_tolta', await statoChiusura());

    // Da PC, dalla 0.63.1 (S4), «Non accettati · N» è una riga chiusa: la si
    // apre come la apre la persona, poi si legge.
    const conRifiutatiAperti = f => p.evaluate(x => {
      const d = document.querySelector('#segn-rifiutati');
      if (d && !d.open) d.querySelector('summary').click();
      return document.body.innerText.includes(x);
    }, f);
    await p.goto(`${app.indirizzo}/index.html#/segnalazioni?t=2`);
    await attendi(() => conRifiutatiAperti(FRASE), 'frase fra i Non registrati', 10000);
    const testo = await p.evaluate(() => document.body.innerText);
    registro.controlla('la pagina mostra «Non accettati» con la frase (regola 6 del Designer)', /Non accettati/.test(testo) && testo.includes(FRASE));
    registro.controlla('nessun «non è ancora arrivata in ufficio»', !testo.includes('non è ancora arrivata in ufficio'));
    registro.controlla('la segnalazione tolta non resta in «Tocca a te» né fra le aperte', !testo.includes('Prova da togliere'));
    // Con un localizzatore e non con un handle: la pagina si ridisegna quando
    // arriva l'elenco, e l'handle preso prima resta staccato (rosso nella suite
    // intera della 0.57.0, verde da solo). Serve solo alla schermata.
    await p.locator('#segn-rifiutati, h2:text("Non accettati")').first().scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
    await schermata(p, '01-non-registrati-segnalazione-tolta');

    // Nessun giro infinito: lasciamo passare qualche secondo e contiamo.
    const prima = chiusure.length;
    await new Promise(r => setTimeout(r, 4000));
    registro.controlla('nessun altro tentativo della chiusura dopo il rifiuto', chiusure.length === prima, `${prima} → ${chiusure.length}`);
    registro.controlla('al server al massimo 2 tentativi della chiusura', chiusure.length <= 2, String(chiusure.length));

    registro.titolo('«Ho capito, togli»: la segnalazione tolta non torna (0.50.1)');
    // L'elenco va riletto dopo il margine dall'arrivo dell'apertura, come sul
    // telefono vero (ore dopo). Qui si sposta indietro l'arrivo dell'apertura.
    await p.evaluate(async id => {
      const c = await import('/modules/segnalazioni/coda.js');
      for (const r of await c.elenca()) {
        if (r.azione === 'apertura' && r.idSegnalazione === id) { r.inviatoIl = Date.now() - 60 * 60 * 1000; await c.aggiorna(r); }
      }
    }, idSeg);
    await p.goto(`${app.indirizzo}/index.html#/segnalazioni?t=3`);
    await attendi(() => conRifiutatiAperti(FRASE), 'frase fra i Non registrati', 10000);
    // Dalla 0.66.7 (proposta 2A del Designer) «Ho capito, togli» è «Togli la
    // riga» e la riga va via allo scadere dei 5 secondi dell'«Annulla»: si
    // aspetta che sia andata via davvero, non solo l'avviso «Riga tolta».
    await p.click('button[data-togli]');
    await attendi(() => p.evaluate(f => !document.body.innerText.includes(f) && !document.querySelector('[data-tolta]'), FRASE), 'riga tolta dai Non registrati', 12000);
    // Si rilegge l'elenco dal server e si ridisegna, come all'apertura dell'app.
    await p.evaluate(async () => { const m = await import('/modules/segnalazioni/invio.js'); await m.leggiElenco(); });
    await p.goto(`${app.indirizzo}/index.html#/segnalazioni?t=4`);
    await p.waitForSelector('#segn-lettura');
    await new Promise(r => setTimeout(r, 500));
    const dopoTogli = await p.evaluate(() => document.body.innerText);
    registro.controlla('dopo «Ho capito, togli» la segnalazione non torna fra le aperte', !dopoTogli.includes('Prova da togliere'));
    await p.goto(`${app.indirizzo}/index.html#/?t=5`);
    await new Promise(r => setTimeout(r, 1500));
    const home = await p.evaluate(() => document.body.innerText);
    registro.controlla('dopo «Ho capito, togli» la segnalazione non torna in «Tocca a te»', !home.includes('Prova da togliere'));
    await schermata(p, '02-dopo-ho-capito-togli');
    registro.controlla('nessun’altra chiusura al server dopo «Ho capito, togli»', chiusure.length === prima, `${prima} → ${chiusure.length}`);

    registro.titolo('segnalazioniDelTelefono: quando un’apertura ricostruisce la segnalazione');
    const ric = await p.evaluate(async () => {
      const m = await import('/modules/segnalazioni/index.js');
      const ora = Date.now();
      const ap = { azione: 'apertura', idSegnalazione: 'S9', commessa: 'MNG', autore: 'Paolo Sanzarello', testo: 'x', foto: [] };
      const c = (dalServer, el, letto) => m.segnalazioniDelTelefono(dalServer, el, letto).some(s => s.idSegnalazione === 'S9');
      const arrivata = { ...ap, stato: 'inviata', esitoServer: 'ok', inviatoIl: ora - 60 * 60 * 1000 };
      return {
        inCoda: c([], [{ ...ap, stato: 'in_coda' }], ora),
        lettoPrima: c([], [arrivata], ora - 2 * 60 * 60 * 1000),
        mai: c([], [arrivata], 0),
        margine: c([], [{ ...arrivata, inviatoIl: ora - 30 * 1000 }], ora),
        dopo: c([], [arrivata], ora),
        dalServer: c([{ idSegnalazione: 'S9', stato: 'Aperta', toccaA: 'Paolo Sanzarello' }], [arrivata], ora),
      };
    });
    registro.controlla('apertura in coda → c’è', ric.inCoda === true);
    registro.controlla('apertura arrivata, elenco letto prima dell’arrivo → c’è', ric.lettoPrima === true);
    registro.controlla('apertura arrivata, elenco mai letto → c’è', ric.mai === true);
    registro.controlla('apertura arrivata da poco (dentro il margine) → c’è', ric.margine === true);
    registro.controlla('apertura arrivata, elenco letto dopo senza di lei → non c’è', ric.dopo === false);
    registro.controlla('apertura arrivata e il server la elenca → c’è', ric.dalServer === true);

    // Il 409 della chiusura lo scrive il browser in console da sé: è la risposta
    // attesa, non un errore della pagina.
    const veri = errori.filter(e => !/status of 409/.test(e));
    registro.controlla('nessun errore in console (oltre al 409 atteso)', veri.length === 0, veri.join(' | '));
    // Le pagine si chiudono: aperte, continuano a chiamare il server e finiscono nei conti dei collaudi dopo (59).
    await contesto.close();
  },
};
