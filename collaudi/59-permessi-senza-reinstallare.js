// Un permesso cambiato nel gestionale arriva all'app già aperta o installata,
// senza reinstallare (dalla 0.62.1, consegna 0.63.0 §9 A).
//
// Il caso di Francesco del 09/12/2026: acceso il Magazzino all'account della
// riunione, l'app installata non lo mostrava finché non la si disinstallava e
// reinstallava. La causa: fino alla 0.62.0 l'app rileggeva moduli e permessi
// SOLO al caricamento della pagina, e nemmeno sempre (l'ora dell'ultimo
// controllo stava in localStorage: riaprendo entro 5 minuti non chiedeva
// niente); un'app installata che torna dal secondo piano non ricarica la
// pagina, quindi non rileggeva mai.
//
// Il flow finto risponde con le funzioni VERE (identita, accesso, magazzino) su
// tabelle in memoria. Dati inventati.
//
// PREVISIONE, scritta prima di girarlo (rossa sulla 0.62.0, verde dopo):
//  1  una persona di tipo servizio senza Magazzino, con un PC sulla home e un
//     telefono sulla pagina del Magazzino («non attivo per te»);
//  2  acceso il Magazzino lato server, al ritorno in primo piano (senza
//     ricaricare) il PC ha la tessera Magazzino in home e il telefono vede la
//     pagina del Magazzino al posto di «non attivo»;
//  3  spento di nuovo: il PC RIAPERTO subito (ricaricato, meno di 5 minuti
//     dopo l'ultimo controllo) non ha più la tessera; il telefono, al ritorno in
//     primo piano, mostra «non attivo per te»; una chiamata diretta e firmata
//     alla funzione del Magazzino è rifiutata con 403 `modulo_spento`;
//  4  la rilettura periodica: con l'app aperta e visibile, senza nessun evento,
//     un modulo acceso compare entro un giro del timer;
//  5  0 errori in console oltre alle risposte d'errore volute.
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0621';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const PERSONE = [
  { nome: 'Sala di prova', ufficio: '', tipo: 'servizio', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve'] },
];
// Il limite minimo fra due riletture (core/accesso.js, RICONTROLLO_MINIMO_MS)
// più un margine: il ritorno in primo piano si simula dopo.
const OLTRE_IL_MINIMO_MS = 11000;

module.exports = {
  nome: 'Permessi: un modulo acceso o spento arriva all\'app aperta, senza reinstallare',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeMagazzino } = await imp('src/liste-magazzino.js');
    const { creaMagazzino } = await imp('src/magazzino.js');
    const { creaListeMagazzinoFinte } = await imp('collaudi/liste-magazzino-finte.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();

    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const finte = creaListeMagazzinoFinte();
    const liste = creaListeMagazzino({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, attendi: async () => {} });
    const mag = creaMagazzino({ identita, liste, token: TOKEN });
    const acc = creaAccesso({ identita, token: TOKEN });
    let chiamateAccesso = 0;
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/magazzino')) return mag.gestisci(dati, { registra: () => {} });
      if (url.startsWith('/accesso')) { chiamateAccesso += 1; return acc.gestisci(dati); }
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const [sala] = await identita.elencoPersone();
    const cambiaMagazzino = async acceso => identita.salvaPersona({
      ...sala, moduli: acceso ? [...sala.moduli, 'magazzino'] : sala.moduli.filter(m => m !== 'magazzino'),
    });
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, opzioni) {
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
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: sala.id });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      return t;
    }
    // Da PC i moduli stanno nella barra laterale (dalla 0.54.0 la home non ha tessere).
    const tessere = p => p.$$eval('.griglia-moduli .tessera, .voce-moduli[data-modulo]', x => x.map(a => a.getAttribute('href'))).catch(() => []);
    // Il ritorno in primo piano come lo vede la pagina: l'evento, senza ricaricare.
    const primoPiano = p => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    const attendi = async (cond, ms = 10000) => {
      const fine = Date.now() + ms;
      while (Date.now() < fine) {
        if (await cond()) return true;
        await new Promise(r => setTimeout(r, 200));
      }
      return Boolean(await cond());
    };
    const nonAttivo = p => p.$('#modulo-non-attivo').then(Boolean).catch(() => false);

    // --- 1 Partenza -----------------------------------------------------------------
    registro.titolo('1 Persona di servizio senza Magazzino: PC sulla home, telefono sulla pagina del Magazzino');
    const P = await dispositivo('PC', PC);
    const T = await dispositivo('telefono', TELEFONO);
    await P.pagina.goto(`${app.indirizzo}/index.html#/home`);
    await P.pagina.reload();
    await P.pagina.waitForSelector('.voce-moduli[data-modulo]');
    await T.pagina.goto(`${app.indirizzo}/index.html#/magazzino`);
    await T.pagina.reload();
    await T.pagina.waitForSelector('#modulo-non-attivo', { timeout: 15000 }).catch(() => null);
    const t0 = await tessere(P.pagina);
    registro.controlla('PC: barra dei moduli senza Magazzino', t0.length > 0 && !t0.includes('#/magazzino'), t0.join(' '));
    registro.controlla('telefono: pagina del Magazzino «non attivo per te»', await nonAttivo(T.pagina));

    // --- 2 Acceso, ritorno in primo piano ------------------------------------------
    registro.titolo('2 Magazzino acceso nel gestionale: compare al ritorno in primo piano, senza ricaricare');
    await cambiaMagazzino(true);
    await P.pagina.waitForTimeout(OLTRE_IL_MINIMO_MS);
    const primaRichieste = chiamateAccesso;
    await primoPiano(P.pagina);
    await primoPiano(T.pagina);
    const tessera = await attendi(async () => (await tessere(P.pagina)).includes('#/magazzino'));
    registro.controlla('PC: il Magazzino compare nella barra senza ricaricare', tessera, (await tessere(P.pagina)).join(' '));
    const pagina = await attendi(async () => !(await nonAttivo(T.pagina)) && Boolean(await T.pagina.$('.titolo-pagina')));
    registro.controlla('telefono: la pagina del Magazzino si apre al posto di «non attivo»', pagina);
    registro.controlla('due riletture, una per dispositivo (non una raffica)', chiamateAccesso - primaRichieste === 2, String(chiamateAccesso - primaRichieste));

    // --- 3 Spento: riapertura e ritorno in primo piano ------------------------------
    registro.titolo('3 Magazzino spento: sparisce riaprendo e al ritorno in primo piano; il server rifiuta');
    // Senza questa partenza il resto del passo sarebbe verde anche sul guasto.
    registro.controlla('partenza: PC col Magazzino nella barra, telefono sulla sua pagina', (await tessere(P.pagina)).includes('#/magazzino') && !(await nonAttivo(T.pagina)));
    await cambiaMagazzino(false);
    await P.pagina.reload();
    await P.pagina.waitForSelector('.voce-moduli[data-modulo]');
    const sparita = await attendi(async () => !(await tessere(P.pagina)).includes('#/magazzino'));
    registro.controlla('PC riaperto subito (meno di 5 minuti dopo): il Magazzino non è più nella barra', sparita, (await tessere(P.pagina)).join(' '));
    await T.pagina.waitForTimeout(OLTRE_IL_MINIMO_MS);
    await primoPiano(T.pagina);
    registro.controlla('telefono: al ritorno in primo piano la pagina dice «non attivo per te»', await attendi(() => nonAttivo(T.pagina)));
    // La chiamata diretta: firmata come la firma l'app, senza passare dall'interfaccia.
    const diretta = await T.pagina.evaluate(async () => {
      const s = await import('./modules/magazzino/servizio.js');
      try { await s.chiama('riepilogo', { commessa: 'MNG' }); return { esito: 'ok' }; } catch (e) { return { stato: e.stato, esito: e.caso }; }
    });
    registro.controlla('chiamata diretta firmata al Magazzino: 403 modulo_spento', diretta.stato === 403 && diretta.esito === 'modulo_spento', JSON.stringify(diretta));

    // --- 4 Rilettura periodica ------------------------------------------------------
    registro.titolo('4 Con l\'app aperta, senza eventi, la rilettura periodica porta il modulo');
    await P.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      window.__spegniProva = a.avviaRicontrolliAccesso({ ogniMs: 3000, alCambio: () => window.dispatchEvent(new Event('llitalia:prova-cambio')) });
      window.__cambiato = false;
      window.addEventListener('llitalia:prova-cambio', () => { window.__cambiato = true; });
    });
    await cambiaMagazzino(true);
    const periodica = await attendi(() => P.pagina.evaluate(async () => window.__cambiato === true && (await import('./core/accesso.js')).moduloAcceso('magazzino')), 25000);
    registro.controlla('entro un giro del timer il PC sa che il Magazzino è acceso', periodica);
    await P.pagina.evaluate(() => window.__spegniProva && window.__spegniProva());

    // --- 5 Console -----------------------------------------------------------------
    const errori = tutti.flatMap(t => t.errori).filter(e => !/403|Forbidden/i.test(e));
    registro.controlla('0 errori in console (oltre al 403 voluto)', errori.length === 0, errori.slice(0, 3).join(' | '));
    for (const t of tutti) await t.contesto.close().catch(() => {});
  },
};
