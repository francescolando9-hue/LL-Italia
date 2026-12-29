// La sera del passaggio delle segnalazioni al database: l'interruttore delle
// funzioni sta su «fermo» (SEGNALAZIONI_ARCHIVIO, funzioni/src/archivio-segnalazioni.js)
// e i telefoni devono tenere tutto in coda e riprovare da soli. Le app già installate
// non si aggiornano, quindi conta cosa fa QUESTA app con la risposta del server.
//
// Server vero delle funzioni (regole.js) su un archivio in memoria.
//
// PREVISIONE, scritta prima di girarlo (C4 e C5 della previsione del 29/12/2026): con
// «fermo» un'apertura con due foto e la chiusura di una vecchia restano sul telefono
// (0 fra i «Non accettati»), il server risponde 503 e non scrive niente, l'elenco letto prima
// resta. Riaperto l'interruttore, al tentativo dopo arriva tutto: 1 segnalazione,
// 2 foto, 3 righe di storia, coda vuota, niente di doppio.
// Rottura provata: un «fermo» che risponde 409 `segnalazione_sconosciuta` fa perdere i
// passi, e questo collaudo diventa rosso (variabile FERMO_GUASTO=1).
const path = require('path');
const { pathToFileURL } = require('url');
const { identitaVera, registraTelefono } = require('./persona-registrata');
const { nuovoTelefono, materiale } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0150';

module.exports = {
  nome: 'Segnalazioni ferme per il passaggio al database: i telefoni tengono tutto in coda',

  async esegui({ browser, app, flow, registro }) {
    const base = path.join(__dirname, '..', 'funzioni', 'src');
    const daSrc = file => import(pathToFileURL(path.join(base, file)).href);
    const regole = await daSrc('regole.js');
    const { creaMemoria } = await daSrc('memoria.js');
    const { creaArchivioSegnalazioni } = await daSrc('archivio-segnalazioni.js');
    const lista = creaMemoria();
    let posizione = 'lista';
    const archivio = () => creaArchivioSegnalazioni({ posizione, lista: () => lista });
    const { identita, accesso } = await identitaVera(TOKEN);
    // Una persona qualunque fra quelle dei collaudi che apre e chiude: nessun nome scritto qui.
    // L'ultima, perché la prima amministra e la sua home chiama anche gli altri moduli.
    const IO = (await identita.elencoPersone()).filter(x => (x.ruoli || []).includes('coordina') && (x.ruoli || []).includes('apre')).pop().nome;
    const risposte = [];
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/accesso')) return accesso.gestisci(dati);
      if (url.startsWith('/segnalazioni-elenco')) return regole.leggi(dati, archivio(), { token: TOKEN, identita });
      let r = await regole.riceviPasso(dati, archivio(), { token: TOKEN, identita });
      if (process.env.FERMO_GUASTO && posizione === 'fermo') r = { stato: 409, corpo: { esito: 'segnalazione_sconosciuta' } };
      risposte.push(`${posizione} ${dati && dati.azione} ${r.stato} ${r.corpo && r.corpo.esito}`);
      return r;
    };
    const attendi = async (condizione, descrizione, ms = 30000) => {
      const fine = Date.now() + ms;
      while (Date.now() < fine) {
        if (await condizione()) return true;
        await new Promise(r => setTimeout(r, 200));
      }
      registro.controlla(`atteso: ${descrizione}`, false, 'tempo scaduto');
      return false;
    };

    const { pagina: p, errori, contesto } = await nuovoTelefono(browser);
    await p.goto(app.indirizzo + '/index.html');
    await p.evaluate(([nome, segn]) => {
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: nome }));
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
    }, [IO, { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN }]);
    await registraTelefono(p, identita, IO);

    const elementi = () => p.evaluate(async () => {
      const c = await import('/modules/segnalazioni/coda.js');
      return (await c.elenca()).map(r => ({ azione: r.azione, stato: r.stato, esito: r.esitoServer || '' }));
    });
    const apri = async (titolo, foto) => {
      await p.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova?t=${Date.now()}`);
      await p.waitForSelector('#commessa');
      await p.selectOption('#commessa', 'MNG');
      await p.check('input[name="ambito"][value="Alloggio"]');
      const scelta = await p.waitForSelector('#unita, #dove-testo');
      if (await scelta.evaluate(e => e.tagName) === 'SELECT') await p.selectOption('#unita', { index: 1 });
      else await p.fill('#dove-testo', 'A1');
      await p.fill('#titolo', titolo);
      await p.fill('#testo', `${titolo}: vedi sul posto`);
      if (foto > 0) {
        await p.setInputFiles('#galleria', Array.from({ length: foto }, () => materiale('foto-cantiere.jpg')));
        await attendi(() => p.evaluate(n => document.querySelectorAll('#anteprime img').length === n, foto), 'anteprime delle foto', 60000);
      }
      await p.click('#invia-segnalazione');
    };

    registro.titolo('Prima della sera: una segnalazione arriva, l’elenco è sul telefono');
    await apri('Prima della sera', 0);
    await attendi(() => lista.segnalazioni.size === 1, 'prima segnalazione arrivata');
    await attendi(async () => (await elementi()).filter(e => e.azione === 'apertura').every(e => e.stato === 'inviata'), 'prima segnalazione inviata');
    await p.evaluate(async () => { const m = await import('/modules/segnalazioni/invio.js'); await m.leggiElenco(); });

    registro.titolo('«fermo»: un’apertura con due foto resta sul telefono');
    posizione = 'fermo';
    const prima = { segnalazioni: lista.segnalazioni.size, interventi: lista.interventi.length };
    await apri('Durante il passaggio', 2);
    await attendi(() => risposte.some(r => r.startsWith('fermo apertura')), 'l’apertura ha bussato al server');
    await new Promise(r => setTimeout(r, 3000));
    // Il caso che si perderebbe con un 409: un passo su una segnalazione già arrivata.
    const vecchia = [...lista.segnalazioni.values()][0].IdSegnalazione;
    await p.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${vecchia}&t=1`);
    await p.waitForSelector('#chiudi');
    await p.fill('#a-testo', 'Sistemato');
    await p.click('#chiudi');
    await attendi(() => risposte.some(r => r.startsWith('fermo chiusura')), 'la chiusura ha bussato al server');
    await new Promise(r => setTimeout(r, 1500));
    const ferme = await elementi();
    const nuove = ferme.filter(e => e.stato !== 'inviata');
    registro.controlla('il server risponde 503, mai un esito definitivo', risposte.filter(r => r.startsWith('fermo')).every(r => r.endsWith('503 archivio_fermo')), risposte.filter(r => r.startsWith('fermo')).join(' | '));
    registro.controlla('l’apertura è ancora sul telefono', nuove.filter(e => e.azione === 'apertura').length === 1, JSON.stringify(ferme));
    registro.controlla('le due foto sono ancora sul telefono', nuove.filter(e => e.azione === 'foto').length === 2);
    registro.controlla('la chiusura di una segnalazione già arrivata è ancora sul telefono', nuove.filter(e => e.azione === 'chiusura').length === 1);
    registro.controlla('niente fra i «Non accettati»', ferme.every(e => ['', 'ok', 'gia_presente'].includes(e.esito)), JSON.stringify(ferme.map(e => e.esito)));
    registro.controlla('sulla lista non si è scritto niente', lista.segnalazioni.size === prima.segnalazioni && lista.interventi.length === prima.interventi);
    await p.goto(`${app.indirizzo}/index.html#/segnalazioni?t=2`);
    await attendi(() => p.evaluate(() => document.body.innerText.includes('Durante il passaggio')), 'elenco ancora visibile');
    const testo = await p.evaluate(() => document.body.innerText);
    registro.controlla('la segnalazione nuova si vede', testo.includes('Durante il passaggio'));
    const letto = await p.evaluate(async () => { const m = await import('/modules/segnalazioni/invio.js'); await m.leggiElenco(); return (await import('/modules/segnalazioni/impostazioni.js')).elencoSalvato(); });
    registro.controlla('l’elenco si legge ancora dalla lista', JSON.stringify(letto).includes('Prima della sera'));
    registro.controlla('nessun «non c’è più in ufficio»', !testo.includes('non c\'è più in ufficio'));

    registro.titolo('L’interruttore riapre: parte tutto da solo');
    posizione = 'lista';
    const seg = () => [...lista.segnalazioni.values()].find(s => s.Titolo === 'Durante il passaggio');
    await attendi(async () => (await elementi()).every(e => e.stato === 'inviata'), 'coda vuota senza toccare niente', 60000);
    const righe = lista.interventi.filter(i => seg() && i.IdSegnalazione === seg().IdSegnalazione);
    registro.controlla('una segnalazione sola, con due foto', [...lista.segnalazioni.values()].filter(s => s.Titolo === 'Durante il passaggio').length === 1 && seg().NumeroFoto === 2, seg() && String(seg().NumeroFoto));
    registro.controlla('tre righe di storia: apertura e due foto', righe.length === 3 && new Set(righe.map(i => i.IdClient)).size === 3, righe.map(i => i.Azione).join(','));
    registro.controlla('la chiusura è arrivata, una volta sola', [...lista.segnalazioni.values()][0].Stato === 'Chiusa' && lista.interventi.filter(i => i.Azione === 'chiusura').length === 1);
    registro.controlla('niente fra i «Non accettati» alla fine', (await elementi()).every(e => ['ok', 'gia_presente'].includes(e.esito)));

    // Il 503 lo scrive il browser in console da sé: è la risposta attesa.
    const veri = errori.filter(e => !/status of 503/.test(e));
    registro.controlla('nessun errore in console (oltre ai 503 attesi)', veri.length === 0, veri.join(' | '));
    await contesto.close();
  },
};
