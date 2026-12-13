// Collaudo 96 — Correzione degli accessi, 0.66.0 (decisione di Francesco del
// 12/12/2026: «Correggere adesso»). Lato app, con le funzioni VERE
// (identita.js, accesso.js, regole.js) su tabelle e archivio in memoria;
// dispositivi = browser veri. Persone INVENTATE: «Bruno Collaudo» (servizio, solo
// Bolle, come il Telefono aziendale) ed «Elena Collaudo» (Bolle, Foto,
// Segnalazioni). Il riscatto dell'invito lo prova il 51.
//
// PREVISIONE, scritta prima di girarlo:
//  1  B, già collegato come prima della 0.66.0 (indirizzo con la chiave e codice
//     salvati in Impostazioni, nessun invito rifatto) e registrato a nome di
//     Bruno: home con la sola tessera Bolle; il SUO storico delle bolle dal
//     server → 2 righe (la riga di un altro dispositivo non torna);
//  2  B chiede lo storico delle foto → «Le foto di cantiere sono spente per te:
//     chiedi a Francesco.»; le ultime foto del cantiere → la stessa frase;
//     l'elenco delle segnalazioni → «Le segnalazioni sono spente per te: chiedi a
//     Francesco.»; al server: 3 risposte 403 `modulo_spento`;
//  3  E, collegato e registrato come prima, con tutti e tre i moduli: elenco 200
//     con la segnalazione di prova, storico delle bolle 200, ultime foto del
//     cantiere 200; nessuna richiesta ad `accesso-invito` da B né da E: chi è già
//     registrato non rifà niente;
//  4  interruttore acceso: P, non registrato e collegato come prima, non legge
//     lo storico (frase «Serve un dispositivo registrato…»), e l'elenco al
//     server risponde 401 `solo_registrati`;
//  5  0 errori in console (tolti quelli delle risorse rifiutate, che sono il
//     risultato atteso).
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0660-app';

module.exports = {
  nome: 'Accessi 0.66.0: ogni lettura col suo modulo, lo storico solo del proprio dispositivo, i telefoni già registrati senza rifare niente',

  async esegui({ browser, app, flow, registro }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const identita = idMod.creaIdentita({
      personeIniziali: [], dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    });
    const accesso = creaAccesso({ identita, token: TOKEN, collegamento: { chiave: 'chiave-funzioni-collaudo-0660' } });
    const risposte = [];
    flow.stato.risposte = async (dati, _n, url) => {
      let r;
      if (url.startsWith('/accesso-invito')) r = await accesso.riscatta(dati);
      else if (url.startsWith('/accesso')) r = await accesso.gestisci(dati);
      else if (url.startsWith('/segnalazioni-ricevitore')) r = await regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
      else r = await regole.leggi(dati, archivio, { token: TOKEN, identita });
      risposte.push({ url: url.split('?')[0], stato: r.stato, esito: r.corpo && r.corpo.esito, modulo: r.corpo && r.corpo.modulo });
      return r;
    };
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    await identita.salvaPersona({ id: 'bruno-collaudo', nome: 'Bruno Collaudo', ufficio: '', tipo: 'servizio', moduli: ['bolle'], ruoli: ['firma'], attiva: true });
    await identita.salvaPersona({ id: 'elena-collaudo', nome: 'Elena Collaudo', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto', 'segnalazioni'], ruoli: ['firma', 'apre', 'riceve'], attiva: true });
    await archivio.creaSegnalazione({ IdSegnalazione: 'seg-prova-0660', Commessa: 'MNG', Testo: 'Prova', Titolo: 'Prova', Stato: 'Aperta', ApertaDa: 'Elena Collaudo', ToccaA: 'Elena Collaudo' });
    const tutti = [];

    // Un telefono collegato come prima della 0.66.0 (indirizzi e codice salvati),
    // e registrato per `persona`: chiede, chi amministra lo abilita.
    async function telefono(nome, persona) {
      const t = await nuovoTelefono(browser);
      tutti.push(t);
      t.richieste = [];
      t.pagina.on('request', r => t.richieste.push(new URL(r.url()).pathname));
      await t.pagina.goto(app.indirizzo + '/index.html');
      await t.pagina.evaluate(s => localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s)), segn);
      if (!persona) return t;
      const { impronta, id } = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        const idD = await idDispositivo();
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'telefono', idDispositivo: idD });
        return { impronta: (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta, id: idD };
      }, `Telefono di ${nome}`);
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: persona });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      t.id = id;
      return t;
    }
    const tessere = async t => {
      await t.pagina.goto(app.indirizzo + '/index.html#/home');
      await t.pagina.reload();
      await t.pagina.waitForSelector('.griglia-moduli');
      return t.pagina.$$eval('.griglia-moduli .tessera', x => x.map(a => a.getAttribute('href')));
    };
    // Le tre letture dall'app, ognuna con la frase o il numero che restituisce.
    const letture = t => t.pagina.evaluate(async () => {
      const fuori = async f => { try { return await f(); } catch (e) { return { errore: e.message.replace(/\s*\(.*\)$/, ''), caso: e.caso || '' }; } };
      const s = await import('./core/storico-server.js');
      const f = await import('./core/foto-server.js');
      const el = await import('./modules/segnalazioni/invio.js');
      return {
        bolle: await fuori(async () => (await s.leggiInviiDalServer('bolle')).righe.length),
        foto: await fuori(async () => (await s.leggiInviiDalServer('foto')).righe.length),
        ultime: await fuori(async () => (await f.ultimeFotoCantiere('MNG')).totale),
        elenco: await fuori(async () => (await el.leggiElenco()).segnalazioni.length),
      };
    });

    // --- 1 B: solo Bolle ---------------------------------------------------------------
    registro.titolo('1 B, collegato e registrato come prima, solo Bolle: rilegge il SUO storico');
    const B = await telefono('Bruno', 'bruno-collaudo');
    const ieri = new Date(Date.now() - 86400000);
    archivio.invii.bolle.push(
      { IdDispositivo: B.id, IdClient: 'bolla-b-1', Commessa: 'MNG', Created: ieri },
      { IdDispositivo: B.id, IdClient: 'bolla-b-2', Commessa: 'MNG', Created: ieri },
      { IdDispositivo: 'dispositivo-altrui-0660', IdClient: 'bolla-x-1', Commessa: 'MNG', Created: ieri },
    );
    archivio.invii.foto.push({ IdDispositivo: 'dispositivo-altrui-0660', IdClient: 'foto-x-1', Commessa: 'MNG', Operatore: 'Elena Collaudo', Created: ieri });
    const tB = await tessere(B);
    registro.controlla('home di B: la sola tessera Bolle', tB.length === 1 && tB[0] === '#/bolle', tB.join(' '));
    risposte.length = 0;
    const lB = await letture(B);
    registro.controlla('B: il suo storico delle bolle dal server, 2 righe', lB.bolle === 2, JSON.stringify(lB.bolle));

    // --- 2 B: il resto è spento --------------------------------------------------------
    registro.titolo('2 B: foto e segnalazioni spente, ognuna con la sua frase');
    registro.controlla('storico delle foto: «Le foto di cantiere sono spente per te: chiedi a Francesco.»', lB.foto.errore === 'Le foto di cantiere sono spente per te: chiedi a Francesco.', JSON.stringify(lB.foto));
    registro.controlla('ultime foto del cantiere: la stessa frase', lB.ultime.errore === 'Le foto di cantiere sono spente per te: chiedi a Francesco.', JSON.stringify(lB.ultime));
    registro.controlla('elenco delle segnalazioni: «Le segnalazioni sono spente per te: chiedi a Francesco.»', lB.elenco.errore === 'Le segnalazioni sono spente per te: chiedi a Francesco.', JSON.stringify(lB.elenco));
    const rifiutiB = risposte.filter(r => r.stato === 403 && r.esito === 'modulo_spento').map(r => r.modulo).sort();
    registro.controlla('al server: 3 risposte 403 modulo_spento (foto, foto, segnalazioni)', JSON.stringify(rifiutiB) === JSON.stringify(['foto', 'foto', 'segnalazioni']), JSON.stringify(risposte));
    registro.controlla('B ancora registrato dopo i rifiuti (un modulo spento non è una revoca)', await B.pagina.evaluate(async () => (await import('./core/accesso.js')).registrato()));

    // --- 3 E: tutti i moduli, già registrata -------------------------------------------
    registro.titolo('3 E, collegata e registrata come prima, con Bolle, Foto e Segnalazioni');
    const E = await telefono('Elena', 'elena-collaudo');
    archivio.invii.bolle.push({ IdDispositivo: E.id, IdClient: 'bolla-e-1', Commessa: 'MNG', Created: ieri });
    const lE = await letture(E);
    registro.controlla('E: elenco 1, storico delle bolle 1, storico delle foto 0, ultime foto del cantiere 1 (la sola di MNG; dalla 0.66.2 di tutti, collaudo 97)',
      lE.elenco === 1 && lE.bolle === 1 && lE.foto === 0 && lE.ultime === 1, JSON.stringify(lE));
    const riscattiDaRegistrati = [...B.richieste, ...E.richieste].filter(p => p === '/accesso-invito').length;
    registro.controlla('nessuna richiesta di riscatto da B né da E: i registrati non rifanno l\'invito', riscattiDaRegistrati === 0, String(riscattiDaRegistrati));

    // --- 4 Interruttore acceso, P senza registrazione -----------------------------------
    registro.titolo('4 Interruttore acceso: senza registrazione non si legge');
    await identita.impostaInterruttore(true);
    const P = await telefono('Pietro', null);
    risposte.length = 0;
    const lP = await P.pagina.evaluate(async () => {
      try { await (await import('./core/storico-server.js')).leggiInviiDalServer('bolle'); return 'letto'; } catch (e) { return e.message.replace(/\s*\(.*\)$/, ''); }
    });
    registro.controlla('P: storico → «Serve un dispositivo registrato: registralo dalle impostazioni.»', lP === 'Serve un dispositivo registrato: registralo dalle impostazioni.', lP);
    const elencoP = await P.pagina.evaluate(async s => (await fetch(s.endpointElenco, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: s.token, operatore: 'Pietro' }) })).status, segn);
    registro.controlla('P: elenco senza firma → 401 solo_registrati', elencoP === 401 && risposte.some(r => r.esito === 'solo_registrati'), JSON.stringify(risposte));
    await identita.impostaInterruttore(false);

    registro.titolo('5 Console');
    const errori = tutti.flatMap(t => t.errori).filter(e => !/Failed to load resource|net::ERR/.test(e));
    registro.controlla('0 errori in console', errori.length === 0, errori.slice(0, 3).join(' | '));
    for (const t of tutti) await t.contesto.close().catch(() => {});
  },
};
