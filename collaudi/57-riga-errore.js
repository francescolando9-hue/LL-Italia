// Collaudo 57 — la riga in errore della scheda «Oggi» (0.62.0).
//
// Testi decisi dal Designer il 09/12/2026 alle 01:41. Ogni messaggio tecnico
// che un invio di Bolle o Foto può lanciare si costruisce con le stesse
// funzioni e le stesse parole del codice che lo lancia, e deve dare la frase
// decisa e il comando giusto. Due controlli tengono la corrispondenza chiusa:
// - ogni esito del ponte (FRASI_PONTE) ha il suo gruppo;
// - ogni `new Error(…)` dei file di invio ha un caso in questa tabella.
// Un caso nuovo senza la sua frase fa fallire il collaudo.

const path = require('path');
const fs = require('fs');
const { nuovoTelefono } = require('./aiuto');

const RADICE = path.join(__dirname, '..');

// [nome, frase attesa al telefono, comando atteso]
const ATTESI = {
  A1: ['Nessuna rete: riparte da sola.', 'riprova'],
  A2: ['Nessuna risposta: riparte da sola.', 'riprova'],
  A2ponte: ['Nessuna risposta: riparte da sola.', 'riprova'],
  A2ora: ['Non parte da un’ora: avvisa Francesco.', ''],
  A3: ['Nessuna risposta in 2 minuti: riparte da sola.', 'riprova'],
  B1bolle: ['Bolle non è collegato: apri le impostazioni.', 'impostazioni'],
  B1foto: ['Foto cantiere non è collegato: apri le impostazioni.', 'impostazioni'],
  B2: ['Telefono non autorizzato: chiedi a Francesco il QR per collegarlo.', ''],
  B3: ['L’ora del telefono è sbagliata: correggila e riparte.', ''],
  B4: ['Telefono non registrato: registralo dalle impostazioni.', 'impostazioni'],
  B5: ['Registrazione non valida: registra di nuovo il telefono dalle impostazioni.', 'impostazioni'],
  B6bolle: ['Le bolle sono spente per te: chiedi a Francesco.', ''],
  B6foto: ['Le foto sono spente per te: chiedi a Francesco.', ''],
  B7bolle: ['Da questo telefono non puoi inviare bolle: chiedi a Francesco.', ''],
  B7foto: ['Da questo telefono non puoi inviare foto: chiedi a Francesco.', ''],
  C1_500: ['Il servizio non risponde: riparte da sola.', 'riprova'],
  C1_502: ['Il servizio non risponde: riparte da sola.', 'riprova'],
  C1_504: ['Il servizio non risponde: riparte da sola.', 'riprova'],
  C1ponte: ['Il servizio non risponde: riparte da sola.', 'riprova'],
  C2: ['Il servizio non risponde: riparte da sola.', 'riprova'],
  C3: ['Il servizio non l’ha accettata: riparte da sola.', 'riprova'],
  C4: ['Telefono non riconosciuto: riparte da sola.', 'riprova'],
  D1: ['Non accettata: avvisa Francesco.', ''],
  D2_401: ['Telefono non autorizzato: chiedi a Francesco il QR per collegarlo.', ''],
  D2_403: ['Telefono non autorizzato: chiedi a Francesco il QR per collegarlo.', ''],
  D3: ['File troppo grande per l’invio: avvisa Francesco.', ''],
  D4: ['Invio non configurato: avvisa Francesco.', ''],
  D5: ['Non accettata: avvisa Francesco.', ''],
  E1: ['File troppo grande per l’invio: avvisa Francesco.', ''],
  E2_503: ['Il servizio non risponde: riparte da sola.', 'riprova'],
  E2_400: ['Non accettata: avvisa Francesco.', ''],
  E3_502: ['Il servizio non risponde: riparte da sola.', 'riprova'],
  E3_409: ['Non accettata: avvisa Francesco.', ''],
  E4_500: ['Il servizio non risponde: riparte da sola.', 'riprova'],
  E4_404: ['Non accettata: avvisa Francesco.', ''],
  F1: ['Foto illeggibile: rifalla.', ''],
  B3pc: ['L’ora del PC è sbagliata: correggila e riparte.', ''],
  B2pc: ['PC non autorizzato: chiedi a Francesco il QR per collegarlo.', ''],
};

// Parole vietate sullo schermo (R5).
const VIETATE = /server|HTTP|flow|endpoint|token|\b\d{3}\b|CORS/i;

module.exports = {
  nome: 'Riga in errore di «Oggi»: una frase per causa, senza codici (0.62.0)',

  async esegui({ browser, app, registro }) {
    const t = await nuovoTelefono(browser);
    const pagina = t.pagina;
    await pagina.goto(app.indirizzo + '/index.html');

    const esito = await pagina.evaluate(async () => {
      const { rigaErrore, GRUPPO_DEL_CASO } = await import('./core/riga-errore.js');
      const { FRASI_PONTE, errorePonte } = await import('./core/ponte.js');
      const { spiegazioneStato } = await import('./core/errori.js');
      const { messaggioScaduto } = await import('./core/coda-invio.js');
      const ora = Date.now();
      // Un record come lo lascia la coda dopo un errore (core/coda-invio.js).
      const rec = (e, extra = {}) => ({ stato: 'errore', ultimoErrore: e.message, erroreCaso: e.caso || '', erroreStato: e.stato || 0, accodatoIl: ora - 2 * 60000, creatoIl: ora - 3 * 60000, ...extra });
      const server = s => new Error(`Errore del server: ${s}${spiegazioneStato(s)}`);
      const ponte = (caso, stato, servizio = 'bolle') => errorePonte(caso, stato, servizio, false);
      const casi = {
        A1: [rec(new Error('Rete non disponibile')), 'bolle'],
        A2: [rec(new Error('Invio bloccato: nessuna risposta dall’endpoint (rete assente o CORS)')), 'bolle'],
        A2ponte: [rec(new Error('Invio bloccato: nessuna risposta dall’indirizzo delle funzioni (rete assente o CORS)')), 'foto'],
        A2ora: [rec(new Error('Invio bloccato: nessuna risposta dall’endpoint (rete assente o CORS)'), { accodatoIl: ora - 61 * 60000 }), 'bolle'],
        A3: [rec(new Error(messaggioScaduto(120000))), 'foto'],
        B1bolle: [rec(new Error('Endpoint non configurato: apri le impostazioni del modulo')), 'bolle'],
        B1foto: [rec(new Error('Endpoint non configurato: apri le impostazioni del modulo Foto')), 'foto'],
        B2: [rec(ponte('token_non_valido', 401)), 'bolle'],
        B3: [rec(ponte('istante_fuori_finestra', 401)), 'bolle'],
        B4: [rec(ponte('solo_registrati', 403)), 'bolle'],
        B5: [rec(ponte('chiave_non_valida', 401)), 'bolle'],
        B6bolle: [rec(ponte('modulo_spento', 403)), 'bolle'],
        B6foto: [rec(ponte('modulo_spento', 403, 'foto')), 'foto'],
        B7bolle: [rec(ponte('senza_firma', 403)), 'bolle'],
        B7foto: [rec(ponte('senza_firma', 403, 'foto')), 'foto'],
        C1_500: [rec(server(500)), 'bolle'],
        C1_502: [rec(server(502)), 'foto'],
        C1_504: [rec(server(504)), 'bolle'],
        C1ponte: [rec(ponte('', 503)), 'bolle'],
        C2: [rec(ponte('flow_scaduto', 504)), 'foto'],
        C3: [rec(ponte('nonce_ripetuto', 409)), 'bolle'],
        C4: [rec(ponte('telefono_sconosciuto', 401)), 'bolle'],
        D1: [rec(server(400)), 'bolle'],
        D2_401: [rec(server(401)), 'bolle'],
        D2_403: [rec(server(403)), 'foto'],
        D3: [rec(server(413)), 'foto'],
        D4: [rec(ponte('funzione_assente', 404)), 'bolle'],
        D5: [rec(server(422)), 'bolle'],
        E1: [rec(new Error('Il flow non offre il caricamento a blocchi: spegni le due fasi o riducili di peso')), 'foto'],
        E2_503: [rec(new Error('Il flow non ha preparato il caricamento: 503')), 'foto'],
        E2_400: [rec(new Error('Il flow non ha preparato il caricamento: 400')), 'foto'],
        E3_502: [rec(new Error('Blocco rifiutato dal server: 502')), 'foto'],
        E3_409: [rec(new Error('Blocco rifiutato dal server: 409')), 'foto'],
        E4_500: [rec(new Error('Byte caricati, ma il flow non ha scritto i dati: 500')), 'foto'],
        E4_404: [rec(new Error('Byte caricati, ma il flow non ha scritto i dati: 404')), 'foto'],
        F1: [rec(new Error('Lettura della foto non riuscita')), 'foto'],
      };
      const risultati = {};
      for (const [nome, [r, modulo]] of Object.entries(casi)) {
        risultati[nome] = { ...rigaErrore(r, { modulo, ora }), tecnico: r.ultimoErrore };
      }
      risultati.B3pc = { ...rigaErrore(casi.B3[0], { modulo: 'bolle', daPc: true, ora }) };
      risultati.B2pc = { ...rigaErrore(casi.B2[0], { modulo: 'bolle', daPc: true, ora }) };
      const senzaGruppo = Object.keys(FRASI_PONTE).filter(k => !GRUPPO_DEL_CASO[k]);
      const messaggi = Object.values(casi).map(([r]) => r.ultimoErrore);
      return { risultati, senzaGruppo, messaggi };
    });

    registro.titolo('Ogni caso ha la frase decisa e il comando giusto');
    for (const [nome, [frase, comando]] of Object.entries(ATTESI)) {
      const r = esito.risultati[nome];
      registro.controlla(`${nome}: «${frase}»${comando ? ` con ${comando}` : ', senza comando'}`,
        r && r.frase === frase && r.comando === comando && !r.sconosciuto, JSON.stringify(r));
    }
    registro.controlla('nessuna frase dice codici, «server», «HTTP», «flow» o «CORS»',
      Object.values(esito.risultati).every(r => !VIETATE.test(r.frase)),
      Object.values(esito.risultati).filter(r => VIETATE.test(r.frase)).map(r => r.frase).join(' | ') || 'nessuna');
    registro.controlla('il motivo tecnico resta nel record (C1: «Errore del server: 500 …»)',
      /^Errore del server: 500/.test(esito.risultati.C1_500.tecnico), esito.risultati.C1_500.tecnico);

    registro.titolo('La corrispondenza è chiusa');
    registro.controlla('ogni esito del ponte (FRASI_PONTE) ha il suo gruppo', esito.senzaGruppo.length === 0,
      esito.senzaGruppo.join(', ') || 'tutti');
    // Ogni `new Error(` nei file di invio: la parte fissa del messaggio (fino
    // al primo `${`) deve aprire almeno uno dei messaggi provati qui sopra.
    const file = ['modules/bolle/invio.js', 'modules/foto/invio.js', 'modules/foto/caricamento.js', 'core/ponte.js'];
    const scoperti = [];
    let letti = 0;
    for (const f of file) {
      const sorgente = fs.readFileSync(path.join(RADICE, f), 'utf8');
      for (const m of sorgente.matchAll(/new Error\(\s*(?:navigator\.onLine\s*\?\s*)?[`'](.*?)(?:\$\{|[`'])/g)) {
        const fisso = m[1];
        letti += 1;
        if (!esito.messaggi.some(x => x.startsWith(fisso))) scoperti.push(`${f}: «${fisso}»`);
      }
      // L'altro ramo di navigator.onLine in core/ponte.js.
      for (const m of sorgente.matchAll(/:\s*'(Rete non disponibile)'\)/g)) {
        if (!esito.messaggi.includes(m[1])) scoperti.push(`${f}: «${m[1]}»`);
      }
    }
    registro.controlla('ogni errore lanciato dai file di invio ha un caso nella tabella', scoperti.length === 0,
      scoperti.join(' | ') || `${letti} errori letti in ${file.length} file`);

    await t.contesto.close();
  },
};
