// Il to do dalle segnalazioni (dalla 0.48.0, specifica 0.48.0 §2).
//
// Dalla 0.48.2 il to do è automatico (decisione 1a di Francesco del
// 03/12/2026): niente «Crea il to do» né «Entro il» nei passi; si accoda
// sempre, senza scadenza; la data si mette nella scheda («Cambia la data»).
// Il collaudo dei passi senza campi è il 39; questo prova la riga `Task`.
//
//   - la riga `Task` nasce Pending, con IdTask, Origine, Commessa, Assegnatario
//     dalla tabella unica, senza Scadenza; poi `TaskRif`;
//   - chi non ha un indirizzo: il task va a Paolo, col nome nel titolo;
//   - al passaggio un secondo task, -02; alla riapertura -03 e seguenti;
//   - SNU (senza piano in Planner): niente riga e nessuna frase;
//   - la scheda mostra il to do, l'Esito di una riga in Errore, e mette la
//     data con «Cambia la data» (testo AAAAMMGG) controllando il valore di prima;
//   - guasto fra riga e TaskRif: il nuovo tentativo non scrive la riga due volte.
//
// Il server è quello vero delle funzioni (regole.js) su un archivio in memoria
// che imita SharePoint (IdTask a valori unici, scelte, etag).
//
// PREVISIONE (riscritta per la 0.48.2): apertura MNG 7B passata a Enzo
// Santovito (senza indirizzo) → 1 riga Task: IdTask Segnalazione+8+12
// cifre+«-01», Pending, MNG, paolo.sanzarello@, titolo «… — per Enzo
// Santovito», senza Scadenza, Origine «Segnalazione AAAAMMGGHHMM»; scritture
// nell'ordine crea, taskrif; TaskRif = [1]. Scheda: «in preparazione» (dalla 0.49.1) e
// «Cambia la data». Data messa a 20/12 → Scadenza 20261220, 1 scrittura
// «scadenza» del solo campo. Data cambiata da un altro → frase «Qualcuno ha
// cambiato la data», valore invariato. Riga in Errore → l'Esito a video e
// niente «Cambia la data». Passaggio a Domenico Caminiti → seconda riga -02,
// domenico.caminiti@, titolo senza «per», senza Scadenza; TaskRif = [1, 2].
// Senza rete: «To do per …» in «Da inviare», poi la riga senza Scadenza. SNU:
// nessun campo né frase, 0 righe nuove, 0 richieste todo. Guasto su
// collegaTask: 1 errore, poi nuovo tentativo → la riga c'è una volta sola
// (1 «crea»), TaskRif scritto. Nessun errore in console.
//
// Riapertura (decisione di Francesco del 03/12/2026 sul ritorno 0.48.0: «il to
// do si passa e si evolve»). PREVISIONE: chiusa da Paolo, poi riaperta da Paolo
// passandola a Giovanni Lippolis → terza riga -03 a giovanni.lippolis@,
// Pending, senza Scadenza, titolo senza «per»; TaskRif = [1, 2, 3]; le righe
// -01 e -02 restano Creato. Riaperta una seconda volta «la tengo io» → riga
// -04 a paolo.sanzarello@ (chi riapre).
const path = require('path');
const { pathToFileURL } = require('url');
const { identitaVera, registraTelefono } = require('./persona-registrata');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0480';
const IO = 'Paolo Sanzarello';


module.exports = {
  nome: 'To do dalle segnalazioni: riga Task, TaskRif, scadenza, SNU, guasti',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni', 'src');
    const regole = await import(pathToFileURL(path.join(base, 'regole.js')).href);
    const { creaMemoria } = await import(pathToFileURL(path.join(base, 'memoria.js')).href);
    const archivio = creaMemoria();
    // Dalla 0.63.0 (consegna §12) chiude e riapre solo chi supervisiona da un
    // dispositivo registrato: identità vera e telefono registrato (persona-registrata.js).
    const { identita, accesso } = await identitaVera(TOKEN);
    const richiesteTodo = [];
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/accesso')) return accesso.gestisci(dati);
      if (url.startsWith('/segnalazioni-elenco')) return regole.leggi(dati, archivio, { token: TOKEN, identita });
      if (dati && dati.azione === 'todo') richiesteTodo.push(dati);
      return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
    };
    const righeTask = () => [...archivio.task.values()];
    const segnalazione = idSeg => [...archivio.segnalazioni.values()].find(s => s.IdSegnalazione === idSeg);

    const { pagina: p, contesto, errori } = await nuovoTelefono(browser);
    await p.goto(app.indirizzo + '/index.html');
    await p.evaluate(([nome, segn]) => {
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: nome }));
      // Dalla 0.62.0 «Risolto, chiudi» lo vede solo chi la tiene o chi amministra:
      // qui chiude il telefono di chi amministra (le chiusure del collaudo non sono di chi la tiene).
      localStorage.setItem('llitalia.accesso', JSON.stringify({ amministra: true }));
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
    }, [IO, { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN }]);
    await registraTelefono(p, identita, IO);

    const apri = async ({ commessa, unita, titolo, passaA = '' }) => {
      await p.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
      await p.waitForSelector('#commessa');
      await p.selectOption('#commessa', commessa);
      await p.check('input[name="ambito"][value="Alloggio"]');
      const scelta = await p.waitForSelector('#unita, #dove-testo');
      // `unita` null: il primo alloggio del menù (gli alloggi cambiano da un cantiere all'altro).
      if (await scelta.evaluate(e => e.tagName) === 'SELECT') await p.selectOption('#unita', unita === null ? { index: 1 } : unita);
      else await p.fill('#dove-testo', unita || 'A1');
      await p.fill('#titolo', titolo);
      await p.fill('#testo', `${titolo}: vedi sul posto`);
      if (passaA) await p.selectOption('#passa-a', passaA);
    };
    const attendiArchivio = async (condizione, descrizione) => {
      const fine = Date.now() + 30000;
      while (Date.now() < fine) {
        if (condizione()) return;
        await new Promise(r => setTimeout(r, 200));
      }
      throw new Error(`Attesa scaduta (${descrizione})`);
    };
    const scheda = async (idSeg, giro) => {
      await p.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${idSeg}&t=${giro}`);
      await p.waitForSelector('#segn-titolo-scheda');
      // To do e Interventi sono a tendina, chiusi (0.51.1): si aprono per leggerli.
      await p.evaluate(() => document.querySelectorAll('details.scheda').forEach(d => { d.open = true; }));
    };

    registro.titolo('Apertura: il to do parte da solo, a Paolo per Enzo');
    await apri({ commessa: 'MNG', unita: '7B', titolo: 'Sifone del lavello che perde', passaA: 'Enzo Santovito' });
    await p.click('#invia-segnalazione');
    await attendiArchivio(() => righeTask().length === 1 && archivio.stato.scrittureTask.some(s => s.op === 'taskrif'), 'riga Task e TaskRif');
    const [prima] = righeTask();
    const seg1 = [...archivio.segnalazioni.values()][0];
    registro.dice('riga Task', JSON.stringify({ ...prima, Descrizione: undefined }));
    registro.controlla('IdTask = Segnalazione + 8 caratteri dell’id + 12 cifre della segnalazione + -01',
      prima.IdTask === `Segnalazione${seg1.IdSegnalazione.replace(/[^A-Za-z0-9]/g, '').slice(0, 8)}${String(seg1.ApertaIl).slice(0, 12)}-01`, prima.IdTask);
    registro.controlla('Pending, MNG, Origine «Segnalazione AAAAMMGGHHMM», Bucket vuoto',
      prima.Stato === 'Pending' && prima.Commessa === 'MNG' && prima.Origine === `Segnalazione ${String(seg1.ApertaIl).slice(0, 12)}` && !prima.Bucket,
      `${prima.Stato} · ${prima.Commessa} · ${prima.Origine} · ${prima.Bucket || '(vuoto)'}`);
    registro.controlla('Enzo non ha un indirizzo: assegnatario Paolo, «— per Enzo Santovito» nel titolo',
      prima.Assegnatario === 'paolo.sanzarello@llitalia.com' && prima.Title === 'Sifone del lavello che perde — per Enzo Santovito', `${prima.Assegnatario} · ${prima.Title}`);
    // Dalla 0.66.7 (Francesco, 15/12/2026, che sostituisce la scelta del 03/12
    // «nessuna scadenza alla nascita»): la data prevista, se c'è, è la scadenza
    // del to do. Qui la data non c'è: la Scadenza resta vuota (collaudo 103).
    registro.controlla('senza data prevista nessuna Scadenza alla nascita', prima.Scadenza === undefined, String(prima.Scadenza));
    registro.controlla('descrizione = luogo e testo', /7B/.test(prima.Descrizione) && /vedi sul posto/.test(prima.Descrizione), prima.Descrizione);
    const ordine = archivio.stato.scrittureTask.map(s => s.op).join(',');
    registro.controlla('prima la riga, poi TaskRif: crea,taskrif; TaskRif = [1]', ordine === 'crea,taskrif' && JSON.stringify(seg1.TaskRifId) === '[1]', `${ordine} · ${JSON.stringify(seg1.TaskRifId)}`);

    // Le date sono relative a oggi (la pagina rifiuta una data passata): +10, +12 e +20 giorni. Prima erano 20, 22 e 28/12/2026,
    // e il collaudo cadde il 21/12/2026 (riallineamento a 0.72.3, 21/12/2026).
    const dopoGiorni = n => { const d = new Date(); d.setDate(d.getDate() + n); const z = x => String(x).padStart(2, '0'); return { iso: `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`, comp: `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}`, it: `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()}` }; };
    const D1 = dopoGiorni(10); const D2 = dopoGiorni(12); const D3 = dopoGiorni(20);
    registro.titolo('La scheda col to do; la data messa con «Cambia la data»');
    await scheda(seg1.IdSegnalazione, 1);
    await aiuto.attendi(p, () => document.querySelector('#segn-todo-righe [data-id-task]'), 'to do nella scheda', 30000);
    const rigaVista = await p.$eval('#segn-todo-righe [data-id-task]', li => li.innerText.replace(/\s+/g, ' '));
    registro.controlla('la scheda dice per chi e lo stato, e ha «Cambia la data»', /To do per Paolo Sanzarello/.test(rigaVista) && /Creato, in arrivo in Planner/.test(rigaVista) && (await p.$('#segn-todo-righe [data-cambia-entro]')) !== null, rigaVista);
    const scrittePrima = archivio.stato.scrittureTask.length;
    await p.fill('#segn-todo-righe [data-entro]', D1.iso);
    await p.click('#segn-todo-righe [data-cambia-entro]');
    await aiuto.attendi(p, () => /Data cambiata/.test((document.querySelector('.segn-todo-cambio') || {}).textContent || ''), 'data cambiata', 30000);
    const dopo = archivio.stato.scrittureTask.slice(scrittePrima);
    registro.controlla(`Scadenza ${D1.comp}, con una scrittura del solo campo`, righeTask()[0].Scadenza === D1.comp && dopo.length === 1 && dopo[0].op === 'scadenza' && dopo[0].campi.join() === 'Scadenza', JSON.stringify(dopo));
    await aiuto.attendi(p, it => document.querySelector('.segn-todo-data').textContent.includes(it), 'data nuova a video', 10000, D1.it);
    registro.controlla('a video la data nuova, riletta dal server', (await p.textContent('.segn-todo-data')).includes(D1.it));

    // Un altro cambia la data intanto (Planner o un altro telefono).
    righeTask()[0].Scadenza = D2.comp;
    righeTask()[0].versione += 1;
    await p.fill('#segn-todo-righe [data-entro]', D3.iso);
    await p.click('#segn-todo-righe [data-cambia-entro]');
    await aiuto.attendi(p, () => (document.querySelector('.segn-todo-cambio') || {}).dataset?.caso === 'scadenza_cambiata', 'scadenza cambiata da un altro', 30000);
    registro.controlla('data cambiata da un altro: la frase, e il valore sul server resta quello', righeTask()[0].Scadenza === D2.comp && /Qualcuno ha cambiato la data/.test(await p.textContent('.segn-todo-cambio')),
      `${righeTask()[0].Scadenza} · ${await p.textContent('.segn-todo-cambio')}`);

    registro.titolo('Riga in Errore: l’Esito nella scheda');
    righeTask()[0].Stato = 'Errore';
    righeTask()[0].Esito = 'Planner: piano non trovato per la commessa';
    await scheda(seg1.IdSegnalazione, 2);
    await aiuto.attendi(p, () => document.querySelector('.segn-todo-esito'), 'esito a video', 30000);
    registro.controlla('l’Esito si legge accanto al to do, senza «Cambia la data»',
      /piano non trovato/.test(await p.textContent('.segn-todo-esito')) && (await p.$('[data-cambia-entro]')) === null, await p.textContent('.segn-todo-esito'));
    righeTask()[0].Stato = 'Creato';
    righeTask()[0].Esito = '';

    registro.titolo('Passaggio a Domenico Caminiti: secondo task -02');
    await scheda(seg1.IdSegnalazione, 3);
    await p.waitForSelector('#a-passa');
    await p.selectOption('#a-passa', 'Domenico Caminiti');
    await p.fill('#a-testo', 'Sentito l’idraulico, passa Domenico');
    await p.click('#passa');
    await attendiArchivio(() => righeTask().length === 2 && segnalazione(seg1.IdSegnalazione).TaskRifId.length === 2, 'seconda riga');
    const seconda = righeTask()[1];
    registro.controlla('IdTask -02, stessa radice della prima', seconda.IdTask === prima.IdTask.replace(/-01$/, '-02'), seconda.IdTask);
    registro.controlla('domenico.caminiti@, titolo senza «per», nessuna Scadenza', seconda.Assegnatario === 'domenico.caminiti@llitalia.com' && seconda.Title === 'Sifone del lavello che perde' && seconda.Scadenza === undefined,
      `${seconda.Assegnatario} · ${seconda.Title} · ${seconda.Scadenza}`);
    registro.controlla('TaskRif = [1, 2]', JSON.stringify(segnalazione(seg1.IdSegnalazione).TaskRifId) === '[1,2]', JSON.stringify(segnalazione(seg1.IdSegnalazione).TaskRifId));

    registro.titolo('Riapertura: un to do nuovo, a chi tocca adesso; quelli di prima non si toccano');
    righeTask()[1].Stato = 'Creato';
    const chiudi = async giro => {
      await scheda(seg1.IdSegnalazione, giro);
      await p.waitForSelector('#chiudi');
      await p.fill('#a-testo', 'Sistemato');
      await p.click('#chiudi');
      await attendiArchivio(() => segnalazione(seg1.IdSegnalazione).Stato === 'Chiusa', 'segnalazione chiusa');
    };
    await chiudi(4);
    await scheda(seg1.IdSegnalazione, 5);
    await p.waitForSelector('#riapri');
    await p.fill('#r-testo', 'Il cliente dice che perde ancora');
    await p.selectOption('#r-passa', 'Giovanni Lippolis');
    await p.click('#riapri');
    await attendiArchivio(() => righeTask().length === 3, 'terza riga dalla riapertura');
    const terza = righeTask()[2];
    registro.controlla('riapertura passata a Giovanni: IdTask -03, giovanni.lippolis@, Pending, senza Scadenza',
      terza.IdTask === prima.IdTask.replace(/-01$/, '-03') && terza.Assegnatario === 'giovanni.lippolis@llitalia.com' && terza.Stato === 'Pending' && terza.Scadenza === undefined && terza.Title === 'Sifone del lavello che perde',
      `${terza.IdTask} · ${terza.Assegnatario} · ${terza.Stato} · ${terza.Scadenza} · ${terza.Title}`);
    await attendiArchivio(() => segnalazione(seg1.IdSegnalazione).TaskRifId.length === 3, 'TaskRif con tre valori');
    registro.controlla('TaskRif = [1, 2, 3]; le righe di prima restano Creato',
      JSON.stringify(segnalazione(seg1.IdSegnalazione).TaskRifId) === '[1,2,3]' && righeTask()[0].Stato === 'Creato' && righeTask()[1].Stato === 'Creato',
      `${JSON.stringify(segnalazione(seg1.IdSegnalazione).TaskRifId)} · ${righeTask()[0].Stato} · ${righeTask()[1].Stato}`);
    await chiudi(6);
    await scheda(seg1.IdSegnalazione, 7);
    await p.waitForSelector('#riapri');
    await p.fill('#r-testo', 'Ancora una goccia');
    await p.click('#riapri');
    await attendiArchivio(() => righeTask().length === 4, 'quarta riga, «la tengo io»');
    const quarta = righeTask()[3];
    registro.controlla('riaperta «la tengo io»: -04 a chi riapre (paolo.sanzarello@)',
      quarta.IdTask === prima.IdTask.replace(/-01$/, '-04') && quarta.Assegnatario === 'paolo.sanzarello@llitalia.com' && quarta.Title === 'Sifone del lavello che perde',
      `${quarta.IdTask} · ${quarta.Assegnatario} · ${quarta.Title}`);

    registro.titolo('Senza rete: il to do resta in coda col suo passo e parte dopo');
    await contesto.setOffline(true);
    const righeOffline = righeTask().length;
    await apri({ commessa: 'MNG', unita: null, titolo: 'Citofono muto' });
    await p.click('#invia-segnalazione');
    await p.waitForSelector('#segn-coda');
    // Dalla 0.66.7 (proposta 2A del Designer) il to do non ha una riga sua in
    // «Da inviare»: è la seconda riga del suo passo, «To do per te: …» quando
    // tocca a chi usa il telefono. Sostituisce la riga `.segn-todo-coda`.
    await aiuto.attendi(p, () => document.querySelector('#segn-coda .segn-todo-passo'), 'to do in «Da inviare»', 10000);
    const rigaCoda = (await p.textContent('#segn-coda .segn-todo-passo')).replace(/\s+/g, ' ').trim();
    registro.controlla('senza rete: in «Da inviare» la riga del passo dice del to do, nessuna riga Task',
      /^To do per (te|Paolo Sanzarello): in attesa di invio, parte con il passaggio\.$/.test(rigaCoda) && (await p.$$('#segn-coda .segn-todo-coda')).length === 0 && righeTask().length === righeOffline, rigaCoda);
    await contesto.setOffline(false);
    await attendiArchivio(() => righeTask().length === righeOffline + 1, 'to do partito al ritorno della rete');
    registro.controlla('tornata la rete: la riga c’è, senza Scadenza', righeTask()[righeOffline].Scadenza === undefined, String(righeTask()[righeOffline].Scadenza));

    registro.titolo('SNU, senza piano in Planner: niente riga e nessuna frase');
    const righePrima = righeTask().length;
    const todoPrima = richiesteTodo.length;
    await apri({ commessa: 'SNU', unita: 'Lotto 2', titolo: 'Cancello che non chiude' });
    registro.controlla('nessun campo e nessuna frase del to do nel modulo', (await p.$('#crea-todo, #entro, #todo-no, #todo')) === null);
    await p.click('#invia-segnalazione');
    await attendiArchivio(() => [...archivio.segnalazioni.values()].some(s => s.Commessa === 'SNU'), 'segnalazione SNU arrivata');
    await p.waitForTimeout(800);
    registro.controlla('nessuna riga Task e nessuna richiesta todo', righeTask().length === righePrima && richiesteTodo.length === todoPrima, `${righeTask().length - righePrima} righe · ${richiesteTodo.length - todoPrima} richieste`);

    registro.titolo('Guasto fra la riga e TaskRif: la riga non si scrive due volte');
    archivio.stato.guasto = 'collegaTask';
    const scritture = archivio.stato.scrittureTask.length;
    await apri({ commessa: 'MAR', unita: null, titolo: 'Infiltrazione al balcone' });
    await p.click('#invia-segnalazione');
    await attendiArchivio(() => righeTask().length === righePrima + 1, 'riga scritta prima del guasto');
    // Il motore ritenta da solo (il guasto della memoria vale una volta): se il
    // to do è ancora in errore a video, si tocca «Riprova» come farebbe chi ha
    // il telefono.
    const seg3 = [...archivio.segnalazioni.values()].find(s => s.Titolo === 'Infiltrazione al balcone');
    const fine = Date.now() + 30000;
    let erroreVisto = '';
    while (Date.now() < fine && (seg3.TaskRifId || []).length === 0) {
      const riga = await p.$('.segn-todo-coda');
      if (riga) {
        const testo = (await riga.innerText()).replace(/\s+/g, ' ');
        if (/collegato/.test(testo)) erroreVisto = testo;
        const riprova = await riga.$('[data-riprova]');
        if (riprova) await riprova.click().catch(() => {});
      }
      await p.waitForTimeout(300);
    }
    registro.dice('il to do in coda, durante il guasto', erroreVisto || '(non visto: ritentato prima del ridisegno)');
    registro.controlla('TaskRif scritto dopo il nuovo tentativo', (seg3.TaskRifId || []).length === 1, JSON.stringify(seg3.TaskRifId));
    const nuove = archivio.stato.scrittureTask.slice(scritture).map(s => s.op).join(',');
    const stesse = righeTask().filter(r => r.IdTask.startsWith(`Segnalazione${seg3.IdSegnalazione.replace(/[^A-Za-z0-9]/g, '').slice(0, 8)}`));
    registro.controlla('una riga sola, scritta una volta; poi TaskRif: crea,taskrif', stesse.length === 1 && nuove === 'crea,taskrif', `${stesse.length} righe · ${nuove}`);
    registro.controlla('le richieste todo per quella segnalazione sono 2 (il guasto e il nuovo tentativo)', richiesteTodo.filter(d => d.idSegnalazione === seg3.IdSegnalazione).length === 2);

    registro.titolo('Stessi elenchi di commesse nell’app e nelle funzioni');
    const todoServer = await import(pathToFileURL(path.join(base, 'todo.js')).href);
    const todoApp = await p.evaluate(async () => {
      const m = await import('./core/indirizzi.js');
      return { con: m.COMMESSE_CON_PIANO, senza: m.COMMESSE_SENZA_PIANO };
    });
    registro.controlla('COMMESSE_CON_PIANO e COMMESSE_SENZA_PIANO uguali',
      JSON.stringify(todoApp.con) === JSON.stringify(todoServer.COMMESSE_CON_PIANO) && JSON.stringify(todoApp.senza) === JSON.stringify(todoServer.COMMESSE_SENZA_PIANO),
      `${todoApp.con.join(',')} / ${todoApp.senza.join(',')}`);

    const veri = errori.filter(e => !/Failed to load resource|net::/.test(e));
    registro.controlla('nessun errore in console', veri.length === 0, veri.join(' | '));
    await contesto.close();
  },
};
