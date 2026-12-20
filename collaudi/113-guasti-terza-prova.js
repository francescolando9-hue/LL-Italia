// Collaudo 112 — i guasti della terza prova dei percorsi (0.71.2, n. 45, 46, 47, 48).
// DATI INVENTATI. Banchi di prima: Decisioni (64, sul database finto), SAL (63, liste finte con un SAL
// inviabile: Alfa 1) e Bolle (16: flow finto che registra i file).
//
// PREVISIONE, scritta prima di girarlo (sul codice di main a564be3 i casi 1, 2, 3 e 4 falliscono):
//   1  Decisioni (n. 45): Anna sceglie la risposta alla decisione 9 e «Invia la risposta»; compare «Annulla»;
//      la pagina si RICARICA entro i 5 secondi: nel database un UPDATE solo (Stato Risposta, Scelta 2),
//      mai due, anche dopo i 5 secondi che ripartono dalla pagina nuova;
//   2  SAL (n. 46): l'amministratore apre Alfa 1, «Invia al fornitore» → «Invia il PDF» → «Parte … · Annulla»;
//      la pagina si ricarica entro i 5 secondi: UNA richiesta InviaSal / Nuova nella lista, non due;
//      senza ricarica (controllo) dopo i 5 secondi arriva comunque una richiesta sola, e «Annulla»
//      dentro i 5 secondi non ne scrive nessuna;
//   3  Bolle (n. 47): una bolla di 2 pagine su MAR (n. 1–2); «Correggi» su una pagina e cantiere MNG:
//      arrivano due file nuovi, tutti e due su MNG, con lo stesso idBolla dell'originale, pagine 1/2 e 2/2 e
//      progressivi 3 e 4; il contatore resta «2 scattate · 2 inviate» (una correzione non è una bolla in
//      più); in «Oggi» le righe NON portano il «n.» del progressivo (Designer, 20/12/2026: 0.72.2) e le due vecchie dicono
//      «Già corretta: rimandata su MNG.»; la frase del riquadro è «Le 2 pagine vanno insieme sul cantiere nuovo.» per tutti,
//      e solo con il Magazzino compare anche «La bolla già mandata resta in magazzino: va annullata.»;
//      «Correggi» non c'è più sulle vecchie e c'è sulle nuove; in Storico due righe (MNG «n. 3–4 · 2 pagine»
//      e MAR «n. 1–2 · 2 pagine»), mai una pagina di qua e una di là;
//   4  SAL (n. 48): il conto delle righe decise è uno solo. Funzione vera su liste finte con correzioni:
//      conteggio A di 6 righe; riga 3 corretta, riga 6 tolta, le altre 4 «Va bene»: l'elenco dà
//      totale 6, validate 6, nonDecise 0, daVerificareRighe 0, conCorrezioni vero; la scheda dice
//      «Decise 6 di 6»; il passo è «2 · Righe tutte decise» senza «Approva», con la frase dello script.
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono, configura, materiale } = require('./aiuto');
const { banco: bancoDecisioni } = require('./64-decisioni');
const { statoRegistrato } = require('./persona-registrata');

const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

module.exports = {
  nome: 'Guasti della terza prova: Decisioni e SAL al pagehide, bolla corretta intera, SAL contato una volta',

  async esegui({ browser, app, flow, registro, aiuto }) {
    // --- 1 Decisioni: la ricarica entro i 5 secondi -------------------------------------------
    registro.titolo('1 Decisioni: la risposta non si perde se la pagina si ricarica entro i 5 secondi (n. 45)');
    {
      const { db, dispositivo, vai, aspetta, scritture, tutti } = await bancoDecisioni({ browser, app, flow, aiuto, archivioDecisioni: 'database' });
      const A = await dispositivo('A', 'Anna Prova');
      const a = A.pagina;
      await vai(A, '#/decisioni/scheda?id=9', '#dec-opzioni');
      await a.click('.dec-opzione[data-n="2"]');
      await a.click('#dec-invia');
      await aspetta(a, () => Boolean(document.querySelector('#conferma-annulla')));
      registro.controlla('prima della ricarica nessuna scrittura', scritture() === 0, String(scritture()));
      await a.waitForTimeout(1500); // la firma della richiesta è pronta (nei 5 secondi di «Annulla»)
      // La chiusura è l'evento `pagehide` lanciato dalla pagina: la ricarica vera, in Chromium senza testa, a volte non
      // consegna la richiesta `keepalive` al server finto (fenomeno del browser, non del codice: a mano la richiesta
      // parte sempre, una volta sola, con `keepalive` vero). La consegna a pagina chiusa è da provare sul telefono vero.
      await a.evaluate(() => {
        window.__richieste = [];
        const f = window.fetch;
        window.fetch = (...x) => { if (String((x[1] || {}).body).includes('"azione":"rispondi"')) window.__richieste.push(JSON.stringify((x[1] || {}).keepalive)); return f(...x); };
        window.dispatchEvent(new Event('pagehide'));
      });
      await a.waitForTimeout(3000);
      const inviate = await a.evaluate(() => window.__richieste);
      registro.controlla('alla chiusura parte una sola richiesta «rispondi», con keepalive', inviate.length === 1 && inviate[0] === 'true', inviate.join(','));
      await a.waitForTimeout(5000);
      const r9 = db.dati.find(x => x.ID === 9);
      registro.controlla('dopo la ricarica la risposta c\'è: Risposta, Scelta 2, da Anna', r9.Stato === 'Risposta' && r9.Scelta === 2 && r9.RispostoDaId === 'anna-prova', JSON.stringify({ ...r9, Contesto: undefined }));
      registro.controlla('una scrittura sola', scritture() === 1, String(scritture()));
      for (const t of tutti) await t.contesto.close().catch(() => {});
    }

    // --- 2 SAL: l'invio al fornitore ----------------------------------------------------------
    registro.titolo('2 SAL «Invia al fornitore»: la ricarica entro i 5 secondi non perde l\'invio (n. 46)');
    {
      const TOKEN = 'LLI-SEGN-collaudo-0712';
      const ALFA1 = '202610151200SalProvaAlfa1';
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
      for (const r of finte.dati.SalEmessiSalProva || []) if (r.Title === ALFA1) r.EmessoIl = '2026-11-25T15:00:00Z';
      finte.stato.invio = true;
      const identita = idMod.creaIdentita({
        dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
        personeIniziali: [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }],
      });
      const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, ora: () => Date.now() + 11 * 60 * 1000 });
      const sal = creaSal({ identita, liste, token: TOKEN });
      const acc = creaAccesso({ identita, token: TOKEN });
      flow.stato.risposte = async (dati, _n, url) => {
        if (url.startsWith('/sal')) return sal.gestisci(dati, { registra: () => {} });
        if (url.startsWith('/accesso')) return acc.gestisci(dati);
        if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
        return regole.leggi(dati, archivio, { token: TOKEN, identita });
      };
      const persone = await identita.elencoPersone();
      const idPersona = persone.find(p => p.nome === 'Amministratore di prova').id;
      const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
      const t = await nuovoTelefono(browser, PC);
      const f = t.pagina;
      await f.goto(`${app.indirizzo}/index.html`);
      await aiuto.attendiInstallazione(f);
      await f.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
      }, segn);
      const impronta = await f.evaluate(async () => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: 'Dispositivo di prova F', tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      });
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idPersona });
      await f.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      const invii = () => finte.dati.RichiesteGiroSalProva.filter(x => x.Tipo === 'InviaSal');
      const portaAlConto = async () => {
        await f.goto(`${app.indirizzo}/index.html#/sal/emesso?id=${ALFA1}`);
        await f.reload();
        await f.waitForSelector('#sal-manda', { timeout: 20000 });
        await f.click('#sal-manda');
        await f.waitForSelector('#sal-ant-manda', { timeout: 15000 });
        await f.click('#sal-ant-manda');
        await f.waitForSelector('#sal-invio-annullabile', { timeout: 15000 });
        // Il tempo della firma: a richiesta già firmata la ricarica la manda con `keepalive`.
        await f.waitForTimeout(400);
      };
      // a) Annulla dentro i 5 secondi: niente.
      await portaAlConto();
      await f.click('#sal-invio-annulla');
      await f.waitForTimeout(6500);
      registro.controlla('«Annulla» entro i 5 secondi: nessuna richiesta', invii().length === 0, String(invii().length));
      // b) Ricarica entro i 5 secondi: una richiesta.
      await portaAlConto();
      registro.controlla('prima della ricarica nessuna richiesta', invii().length === 0, String(invii().length));
      await f.reload();
      await f.waitForTimeout(8000);
      registro.controlla('dopo la ricarica UNA richiesta InviaSal / Nuova', invii().length === 1 && invii()[0].Stato === 'Nuova', JSON.stringify(invii().map(x => x.Stato)));
      await t.contesto.close();
    }

    // --- 3 Bolle: la correzione è della bolla intera ------------------------------------------
    registro.titolo('3 Bolle: «Correggi» una pagina corregge tutta la bolla (n. 47)');
    {
      flow.stato.risposte = null;
      const { contesto, pagina, errori } = await nuovoTelefono(browser);
      await configura(pagina, app.indirizzo, { bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 } });
      await pagina.goto(`${app.indirizzo}/index.html#/bolle`);
      await pagina.waitForSelector('#cantiere');
      const prima = flow.stato.ricevuti.length;
      await pagina.setInputFiles('#input-galleria', [materiale('bolla.jpg')]);
      await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-anteprima').length === 1, 'prima pagina', 60000);
      await pagina.click('#aggiungi-pagina');
      await pagina.setInputFiles('#input-galleria', [materiale('bolla2.jpg')]);
      await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-anteprima').length === 2, 'seconda pagina', 60000);
      await pagina.selectOption('#cantiere', 'MAR');
      await pagina.click('#invia');
      await aiuto.attendi(pagina, () => document.querySelector('#bolle-contatori .bolle-chip:nth-child(2) .valore').textContent === '2', 'bolla inviata', 60000);
      // Sotto carico (serie intera) il contatore dell'app può dire «2 inviate» prima che
      // il flow finto abbia registrato tutti e due i file: si aspetta che ci siano.
      const aspettaRicevuti = async (quanti, ms) => {
        const fine = Date.now() + ms;
        while (flow.stato.ricevuti.length < quanti && Date.now() < fine) await new Promise(r => setTimeout(r, 200));
      };
      await aspettaRicevuti(prima + 2, 20000);
      const originali = flow.stato.ricevuti.slice(prima, prima + 2);
      // «Correggi» sulla PAGINA 2 (l'ultima riga della coda, in alto): cantiere MNG.
      await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-rimanda').length === 2, 'due «Correggi»', 20000);
      await pagina.click('.bolle-voce:has-text("pag. 2/2") .bolle-rimanda');
      await pagina.waitForSelector('#r-manda');
      await pagina.selectOption('#r-cantiere', 'MNG');
      await aiuto.attendi(pagina, () => !document.querySelector('#r-manda').disabled, 'Manda corretta acceso', 10000);
      const spiega = await testo(pagina, '#r-spiegazione');
      registro.controlla('la frase dice «Le 2 pagine vanno insieme sul cantiere nuovo.», senza l\'azione per l\'ufficio', spiega === 'Le 2 pagine vanno insieme sul cantiere nuovo.', spiega);
      registro.controlla('a chi non ha il Magazzino non si dice dell\'ufficio: «r-ufficio» nascosto', await pagina.$eval('#r-ufficio', e => e.hidden), await testo(pagina, '#r-ufficio'));
      await pagina.click('#r-manda');
      await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-voce').length === 4, 'quattro righe in Oggi', 20000);
      await aspettaRicevuti(prima + 4, 20000);
      await pagina.waitForTimeout(3000);
      const nuovi = flow.stato.ricevuti.slice(prima + 2);
      registro.controlla('arrivano 2 file nuovi, non 1', nuovi.length === 2, String(nuovi.length));
      registro.controlla('tutti e due sul cantiere nuovo (MNG)', nuovi.every(r => r.commessa === 'MNG'), JSON.stringify(nuovi.map(r => r.commessa)));
      registro.controlla('con lo stesso idBolla dell\'originale', nuovi.every(r => r.idBolla === originali[0].idBolla), JSON.stringify(nuovi.map(r => r.idBolla)));
      registro.controlla('pagine 1/2 e 2/2, progressivi consecutivi',
        nuovi.map(r => `${r.pagina}/${r.pagine}`).join(',') === '1/2,2/2' && nuovi[1].progressivo === nuovi[0].progressivo + 1 && nuovi[0].progressivo === originali[1].progressivo + 1,
        JSON.stringify(nuovi.map(r => [r.pagina, r.pagine, r.progressivo])));
      registro.controlla('la pagina 1 non è rimasta sul cantiere vecchio: nessun file nuovo su MAR', nuovi.every(r => r.commessa !== 'MAR'));
      const contatori = await pagina.$eval('#bolle-contatori', e => e.innerText.replace(/\s+/g, ' ').trim());
      registro.controlla('il contatore non conta la correzione: 2 scattate · 2 inviate', /^2 scattate 2 inviate/.test(contatori), contatori);
      const righe = await pagina.$$eval('.bolle-voce', e => e.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
      registro.controlla('in «Oggi» nessuna riga porta il «n.» del progressivo; restano «pag. 1/2» e «pag. 2/2»', righe.length === 4 && righe.every(r => !/\bn\.\s*\d/.test(r)) && righe.filter(r => /pag\. 1\/2/.test(r)).length === 2 && righe.filter(r => /pag\. 2\/2/.test(r)).length === 2, righe.join(' | '));
      registro.controlla('le due vecchie dicono «Già corretta: rimandata su MNG.»', righe.filter(r => /Già corretta: rimandata su MNG\./.test(r)).length === 2, righe.join(' | '));
      await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-rimanda').length === 2, 'Correggi solo sulle nuove', 20000);
      registro.controlla('«Correggi» c\'è solo sulle due nuove', (await pagina.$$('.bolle-voce .bolle-rimanda')).length === 2);
      await pagina.goto(`${app.indirizzo}/index.html#/bolle/storico`);
      await pagina.waitForSelector('#elenco-storico .bolle-riga', { timeout: 20000 });
      const storico = await pagina.$$eval('#elenco-storico .bolle-riga', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
      registro.controlla('Storico: due righe, ognuna di 2 pagine (MNG e MAR), mai una pagina di qua e una di là',
        storico.length === 2 && storico.every(r => /2 pagine/.test(r)) && storico.some(r => /MNG/.test(r)) && storico.some(r => /MAR/.test(r)), storico.join(' | '));
      registro.controllaConsole(errori);
      await contesto.close();
    }
    // Chi ha il Magazzino (l'ufficio) vede anche la riga per l'ufficio, che a chi è in cantiere non si mostra.
    {
      flow.stato.risposte = null;
      const { contesto, pagina } = await nuovoTelefono(browser);
      await configura(pagina, app.indirizzo, { app: { autore: 'Operaio Uno' }, bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 } });
      await statoRegistrato(pagina, 'Operaio Uno', { moduli: ['bolle', 'magazzino'] });
      await pagina.goto(`${app.indirizzo}/index.html#/bolle`);
      await pagina.waitForSelector('#cantiere');
      await pagina.setInputFiles('#input-galleria', [materiale('bolla.jpg')]);
      await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-anteprima').length === 1, 'prima pagina (ufficio)', 60000);
      await pagina.click('#aggiungi-pagina');
      await pagina.setInputFiles('#input-galleria', [materiale('bolla2.jpg')]);
      await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-anteprima').length === 2, 'seconda pagina (ufficio)', 60000);
      await pagina.selectOption('#cantiere', 'MAR');
      await pagina.click('#invia');
      await aiuto.attendi(pagina, () => document.querySelector('#bolle-contatori .bolle-chip:nth-child(2) .valore').textContent === '2', 'bolla inviata (ufficio)', 60000);
      await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-rimanda').length === 2, 'due «Correggi» (ufficio)', 20000);
      await pagina.click('.bolle-voce:has-text("pag. 2/2") .bolle-rimanda');
      await pagina.waitForSelector('#r-manda');
      await pagina.selectOption('#r-cantiere', 'MNG');
      await aiuto.attendi(pagina, () => !document.querySelector('#r-manda').disabled, 'Manda corretta acceso (ufficio)', 10000);
      registro.controlla('con il Magazzino: la frase per tutti e, sotto, quella per l\'ufficio',
        (await testo(pagina, '#r-spiegazione')) === 'Le 2 pagine vanno insieme sul cantiere nuovo.'
        && !(await pagina.$eval('#r-ufficio', e => e.hidden)) && (await testo(pagina, '#r-ufficio')) === 'La bolla già mandata resta in magazzino: va annullata.',
        `${await testo(pagina, '#r-spiegazione')} | ${await testo(pagina, '#r-ufficio')}`);
      await contesto.close();
    }

    // --- 4 SAL: un solo conto delle righe decise ----------------------------------------------
    registro.titolo('4 SAL: «decise», «da verificare» e «validate» contano allo stesso modo (n. 48)');
    {
      const base = path.join(__dirname, '..', 'funzioni');
      const { contaRighe } = await import(pathToFileURL(path.join(base, 'src/correzioni-sal.js')).href);
      const esiti = ['Va bene', 'Non va bene', 'Rimandata'];
      const riga = (n, esito) => ({ chiave: `K/${n}`, n, esito, sospesa: false });
      const grezze = [riga(1, 'Verde'), riga(2, 'Giallo'), riga(3, 'Giallo'), riga(4, 'Verde'), riga(5, 'Giallo'), riga(6, 'Rosso')];
      const ultime = new Map([['K/1', { esito: 'Va bene' }], ['K/2', { esito: 'Va bene' }], ['K/4', { esito: 'Va bene' }], ['K/5', { esito: 'Va bene' }]]);
      // Senza correzioni: 2 righe non decise (3 e 6), tutte e due da verificare.
      const senza = contaRighe(grezze, ultime, esiti);
      registro.controlla('senza correzioni: 6 righe, 4 validate, 2 da verificare (come sempre)', senza.totale === 6 && senza.validate === 4 && senza.nonDecise === 2 && senza.daVerificareRighe === 2 && senza.daDecidere === 2, JSON.stringify({ ...senza, daDecidereRighe: undefined }));
      // Con la riga 3 corretta e la 6 tolta: tutte decise.
      const con = grezze.map(r => (r.n === 3 ? { ...r, daPagare: { corretta: true, tolta: false } } : r.n === 6 ? { ...r, daPagare: { corretta: true, tolta: true } } : { ...r, daPagare: { corretta: false, tolta: false } }));
      const dopo = contaRighe(con, ultime, esiti);
      registro.controlla('con una riga corretta e una tolta: 6 di 6, nessuna da verificare', dopo.totale === 6 && dopo.validate === 6 && dopo.nonDecise === 0 && dopo.daVerificareRighe === 0 && dopo.daDecidere === 0, JSON.stringify({ ...dopo, daDecidereRighe: undefined }));
    }
  },
};
