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
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0491';
const IO = 'Paolo Sanzarello';
const FRASE = 'la segnalazione non c’è più in ufficio';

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
    const chiusure = [];
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/segnalazioni-elenco')) return regole.leggi(dati, archivio, { token: TOKEN });
      const r = await regole.riceviPasso(dati, archivio, { token: TOKEN });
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

    const { pagina: p, errori } = await nuovoTelefono(browser);
    await p.goto(app.indirizzo + '/index.html');
    await p.evaluate(([nome, segn]) => {
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: nome }));
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
    }, [IO, { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN }]);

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

    await p.goto(`${app.indirizzo}/index.html#/segnalazioni?t=2`);
    await attendi(() => p.evaluate(f => document.body.innerText.includes(f), FRASE), 'frase fra i Non registrati', 10000);
    const testo = await p.evaluate(() => document.body.innerText);
    registro.controlla('la pagina mostra «Non registrati» con la frase', /Non registrati/.test(testo) && testo.includes(FRASE));
    registro.controlla('nessun «non è ancora arrivata in ufficio»', !testo.includes('non è ancora arrivata in ufficio'));
    registro.controlla('la segnalazione tolta non resta in «Tocca a te» né fra le aperte', !testo.includes('Prova da togliere'));
    const sezioneNonReg = await p.$('h2:text("Non registrati")');
    if (sezioneNonReg) await sezioneNonReg.scrollIntoViewIfNeeded();
    await schermata(p, '01-non-registrati-segnalazione-tolta');

    // Nessun giro infinito: lasciamo passare qualche secondo e contiamo.
    const prima = chiusure.length;
    await new Promise(r => setTimeout(r, 4000));
    registro.controlla('nessun altro tentativo della chiusura dopo il rifiuto', chiusure.length === prima, `${prima} → ${chiusure.length}`);
    registro.controlla('al server al massimo 2 tentativi della chiusura', chiusure.length <= 2, String(chiusure.length));

    // Il 409 della chiusura lo scrive il browser in console da sé: è la risposta
    // attesa, non un errore della pagina.
    const veri = errori.filter(e => !/status of 409/.test(e));
    registro.controlla('nessun errore in console (oltre al 409 atteso)', veri.length === 0, veri.join(' | '));
  },
};
