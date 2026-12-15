// Il to do automatico (dalla 0.48.2). Decisione 1a di Francesco del
// 03/12/2026: «Quello deve essere automatico mica a vista». Passaggio
// «FotoCantierePassaggioToDoAutomatico202612031557Claude», §5.
//
//   - nei passi di apertura, passaggio e riapertura nessun campo del to do
//     (né «Crea il to do», né «Entro il», né una frase);
//   - su una commessa con piano il to do si accoda a OGNI apertura, passaggio
//     e riapertura, senza scadenza, per chi tocca dopo il passo;
//   - su TN1 (senza piano) nessun to do, e nessuna frase;
//   - nella scheda resta «Cambia la data».
//
// Server vero delle funzioni (regole.js) su un archivio in memoria.
//
// PREVISIONE, scritta prima di girarlo: MAR aperta da Paolo senza «Deve
// passare» → riga -01 a paolo.sanzarello@, senza Scadenza; passaggio a
// Domenico Caminiti → -02 a domenico.caminiti@; chiusa e riaperta «la tengo
// io» → -03 a paolo.sanzarello@; 3 richieste todo per MAR, tutte con
// scadenza vuota; in nessuno dei tre passi un campo o una frase del to do;
// la scheda ha «Cambia la data». TN1 aperta, passata, chiusa e riaperta → 0
// richieste todo, 0 righe Task, nessuna frase. Nessun errore in console.
// Schermate 01 apertura, 02 passaggio, 03 scheda in materiale/schermate0482.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { identitaVera, registraTelefono } = require('./persona-registrata');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0482';
const IO = 'Paolo Sanzarello';
// Tutto ciò che nei passi parlerebbe del to do.
const CAMPI_TODO = '[id$="crea-todo"], [id$="entro"]:not([data-entro]), [id$="todo-no"], [id$="todo-aiuto"], .segn-todo-scelta';

async function schermata(pagina, nome) {
  const cartella = path.join(__dirname, 'materiale', 'schermate0482');
  fs.mkdirSync(cartella, { recursive: true });
  await pagina.screenshot({ path: path.join(cartella, `${nome}.png`), fullPage: false });
}

module.exports = {
  nome: 'To do automatico: nessun campo nei passi, un to do per passo, niente su TN1',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni', 'src');
    const regole = await import(pathToFileURL(path.join(base, 'regole.js')).href);
    const { creaMemoria } = await import(pathToFileURL(path.join(base, 'memoria.js')).href);
    const archivio = creaMemoria();
    // Dalla 0.63.0 (consegna §12) chiude e riapre solo chi supervisiona da un
    // dispositivo registrato: identità vera e telefono registrato (persona-registrata.js).
    const { identita, accesso } = await identitaVera(TOKEN);
    const richiesteTodo = [];
    // I passi distinti arrivati (per idClient: un nuovo tentativo dello
    // stesso passo non conta due volte).
    const passiArrivati = new Map();
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/accesso')) return accesso.gestisci(dati);
      if (url.startsWith('/segnalazioni-elenco')) return regole.leggi(dati, archivio, { token: TOKEN, identita });
      if (dati && dati.azione === 'todo') richiesteTodo.push(dati);
      if (dati && ['apertura', 'passaggio', 'chiusura', 'riapertura'].includes(dati.azione) && dati.idClient) passiArrivati.set(dati.idClient, dati);
      return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
    };
    const righeTask = () => [...archivio.task.values()];
    const segnalazione = titolo => [...archivio.segnalazioni.values()].find(s => s.Titolo === titolo);
    const attendiArchivio = async (condizione, descrizione) => {
      const fine = Date.now() + 30000;
      while (Date.now() < fine) {
        if (condizione()) return;
        await new Promise(r => setTimeout(r, 200));
      }
      throw new Error(`Attesa scaduta (${descrizione})`);
    };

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

    const campiTodoIn = sezione => p.$$eval(`${sezione} :is(${CAMPI_TODO})`, l => l.map(e => e.id || e.className));
    const testoIn = sezione => p.$eval(sezione, e => e.innerText);
    const apri = async (commessa, titolo) => {
      await p.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
      await p.waitForSelector('#commessa');
      await p.selectOption('#commessa', commessa);
      await p.check('input[name="ambito"][value="Alloggio"]');
      const scelta = await p.waitForSelector('#unita, #dove-testo');
      if (await scelta.evaluate(e => e.tagName) === 'SELECT') await p.selectOption('#unita', { index: 1 });
      else await p.fill('#dove-testo', 'A1');
      await p.fill('#titolo', titolo);
      await p.fill('#testo', `${titolo}: vedi sul posto`);
    };
    let giro = 0;
    const scheda = async idSeg => {
      await p.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${idSeg}&t=${++giro}`);
      await p.waitForSelector('#segn-titolo-scheda');
      // To do e Interventi sono a tendina, chiusi (0.51.1): si aprono per leggerli.
      await p.evaluate(() => document.querySelectorAll('details.scheda').forEach(d => { d.open = true; }));
    };
    const passa = async (idSeg, a) => {
      await scheda(idSeg);
      await p.waitForSelector('#a-passa');
      await p.selectOption('#a-passa', a);
      await p.fill('#a-testo', `Passa a ${a}`);
    };
    const chiudi = async idSeg => {
      await scheda(idSeg);
      await p.waitForSelector('#chiudi');
      await p.fill('#a-testo', 'Sistemato');
      await p.click('#chiudi');
      await attendiArchivio(() => [...archivio.segnalazioni.values()].find(s => s.IdSegnalazione === idSeg).Stato === 'Chiusa', 'chiusa');
    };
    const riapri = async idSeg => {
      await scheda(idSeg);
      await p.waitForSelector('#riapri');
      await p.fill('#r-testo', 'Perde ancora');
    };

    registro.titolo('MAR, apertura: nessun campo del to do; il to do parte da solo');
    await apri('MAR', 'Scarico della doccia lento');
    const campiApertura = await campiTodoIn('form');
    const testoApertura = await testoIn('form');
    registro.controlla('nel modulo di apertura nessun campo del to do', campiApertura.length === 0, campiApertura.join(', ') || 'nessuno');
    // Dalla 0.66.6 (Francesco, 15/12/2026) il modulo DICE se nasce un to do: resta automatico, ma non è più muto.
    registro.controlla('e una riga dice che crea un to do per chi apre (nessun «Entro il»)', /Crea un to do per Paolo Sanzarello, senza scadenza/.test(testoApertura) && !/entro il/i.test(testoApertura), testoApertura.slice(0, 0));
    await p.$eval('#passa-a', e => e.scrollIntoView({ block: 'center' }));
    await schermata(p, '01-apertura-senza-to-do-a-vista');
    await p.click('#invia-segnalazione');
    await attendiArchivio(() => righeTask().length === 1, 'riga -01');
    const seg = segnalazione('Scarico della doccia lento');
    const prima = righeTask()[0];
    registro.controlla('-01 a chi apre (paolo.sanzarello@), Pending, senza Scadenza',
      /-01$/.test(prima.IdTask) && prima.Assegnatario === 'paolo.sanzarello@llitalia.com' && prima.Stato === 'Pending' && prima.Scadenza === undefined,
      `${prima.IdTask} · ${prima.Assegnatario} · ${prima.Stato} · ${prima.Scadenza}`);

    registro.titolo('MAR, passaggio a Domenico Caminiti: nessun campo; -02');
    await passa(seg.IdSegnalazione, 'Domenico Caminiti');
    const campiPassaggio = await campiTodoIn('#segn-azioni');
    registro.controlla('nella sezione del passaggio nessun campo del to do', campiPassaggio.length === 0, campiPassaggio.join(', ') || 'nessuno');
    registro.controlla('e nessuna parola «Crea il to do» o «Entro il»', !/crea il to do|entro il/i.test(await testoIn('#segn-azioni')));
    await p.$eval('#passa', e => e.scrollIntoView({ block: 'end' }));
    await schermata(p, '02-passaggio-senza-to-do-a-vista');
    await p.click('#passa');
    await attendiArchivio(() => righeTask().length === 2, 'riga -02');
    const seconda = righeTask()[1];
    registro.controlla('-02 a domenico.caminiti@, senza Scadenza',
      /-02$/.test(seconda.IdTask) && seconda.Assegnatario === 'domenico.caminiti@llitalia.com' && seconda.Scadenza === undefined,
      `${seconda.IdTask} · ${seconda.Assegnatario} · ${seconda.Scadenza}`);

    registro.titolo('MAR, chiusa e riaperta «la tengo io»: nessun campo; -03 a chi riapre');
    await chiudi(seg.IdSegnalazione);
    await riapri(seg.IdSegnalazione);
    const campiRiapri = await campiTodoIn('#segn-riapri');
    registro.controlla('nella sezione «Riapri» nessun campo del to do', campiRiapri.length === 0, campiRiapri.join(', ') || 'nessuno');
    registro.controlla('e nessuna parola «Crea il to do» o «Entro il»', !/crea il to do|entro il/i.test(await testoIn('#segn-riapri')));
    await p.click('#riapri');
    await attendiArchivio(() => righeTask().length === 3, 'riga -03');
    const terza = righeTask()[2];
    registro.controlla('-03 a paolo.sanzarello@, senza Scadenza',
      /-03$/.test(terza.IdTask) && terza.Assegnatario === 'paolo.sanzarello@llitalia.com' && terza.Scadenza === undefined,
      `${terza.IdTask} · ${terza.Assegnatario} · ${terza.Scadenza}`);
    const mar = richiesteTodo.filter(d => d.idSegnalazione === seg.IdSegnalazione);
    const passiMar = new Set(mar.map(d => d.idPasso));
    // Si contano le richieste, non solo i passi: due to do accodati per lo
    // stesso passo il server li ridurrebbe a una riga, e il guasto sparirebbe.
    registro.controlla('3 richieste todo, una per ognuno dei 3 passi, tutte con scadenza vuota',
      mar.length === 3 && passiMar.size === 3 && mar.every(d => d.scadenza === ''),
      `${mar.length} richieste · ${passiMar.size} passi · scadenze ${JSON.stringify([...new Set(mar.map(d => d.scadenza))])}`);

    registro.titolo('La scheda: «Cambia la data» resta');
    await scheda(seg.IdSegnalazione);
    await aiuto.attendi(p, () => document.querySelectorAll('#segn-todo-righe [data-id-task]').length === 3, 'tre to do nella scheda', 30000);
    const cambi = await p.$$('#segn-todo-righe [data-cambia-entro]');
    registro.controlla('nella scheda i tre to do, ognuno con «Cambia la data»', cambi.length === 3, `${cambi.length}`);
    // «Cambia la data» è l'unico posto della scadenza: casella e pulsante si
    // toccano coi guanti (almeno 44 px di altezza).
    const misure = await p.$$eval('#segn-todo-righe :is([data-entro], [data-cambia-entro])', l => l.map(e => Math.round(e.getBoundingClientRect().height * 10) / 10));
    registro.controlla('casella data e «Cambia la data» alte almeno 44 px', misure.length === 6 && misure.every(a => a >= 44), misure.join(' · '));
    await p.$eval('#segn-todo-scheda', e => e.scrollIntoView({ block: 'start' }));
    await schermata(p, '03-scheda-cambia-la-data');

    // Decisione di Francesco del 03/12/2026 («Correggi e rilascia»): un doppio
    // tocco rapido dà un solo passo e un solo to do. PREVISIONE: MAR aperta con
    // doppio tocco su «Invia» → 1 apertura, 1 to do; doppio tocco su «Passa» →
    // 1 passaggio, 1 to do; doppio tocco su «Risolto, chiudi» → 1 chiusura;
    // doppio tocco su «Riapri» → 1 riapertura, 1 to do. In tutto 4 passi e 3
    // righe Task per quella segnalazione.
    registro.titolo('Doppio tocco rapido: un passo e un to do per tocco');
    const passiDi = (idSeg, azione) => [...passiArrivati.values()].filter(d => d.idSegnalazione === idSeg && d.azione === azione).length;
    const righeDi = idSeg => righeTask().filter(r => r.IdTask.startsWith(`Segnalazione${idSeg.slice(0, 8)}`)).length;
    await apri('MAR', 'Persiana del soggiorno bloccata');
    await p.dblclick('#invia-segnalazione');
    await attendiArchivio(() => segnalazione('Persiana del soggiorno bloccata'), 'segnalazione del doppio tocco');
    const doppia = segnalazione('Persiana del soggiorno bloccata');
    await p.waitForTimeout(1500);
    // Una seconda apertura avrebbe un idSegnalazione suo: si contano per titolo.
    const aperture = [...passiArrivati.values()].filter(d => d.azione === 'apertura' && d.titolo === 'Persiana del soggiorno bloccata').length;
    const segnUguali = [...archivio.segnalazioni.values()].filter(s => s.Titolo === 'Persiana del soggiorno bloccata').length;
    registro.controlla('doppio tocco su «Invia»: 1 apertura, 1 segnalazione e 1 to do',
      aperture === 1 && segnUguali === 1 && righeDi(doppia.IdSegnalazione) === 1,
      `${aperture} aperture · ${segnUguali} segnalazioni · ${righeDi(doppia.IdSegnalazione)} righe`);
    await passa(doppia.IdSegnalazione, 'Domenico Caminiti');
    await p.dblclick('#passa');
    await attendiArchivio(() => righeDi(doppia.IdSegnalazione) >= 2, 'to do del passaggio');
    await p.waitForTimeout(1500);
    registro.controlla('doppio tocco su «Passa»: 1 passaggio e 1 to do',
      passiDi(doppia.IdSegnalazione, 'passaggio') === 1 && righeDi(doppia.IdSegnalazione) === 2,
      `${passiDi(doppia.IdSegnalazione, 'passaggio')} passaggi · ${righeDi(doppia.IdSegnalazione)} righe`);
    await scheda(doppia.IdSegnalazione);
    await p.waitForSelector('#chiudi');
    await p.fill('#a-testo', 'Sistemata');
    await p.dblclick('#chiudi');
    await attendiArchivio(() => doppia.Stato === 'Chiusa', 'chiusa col doppio tocco');
    await p.waitForTimeout(1500);
    registro.controlla('doppio tocco su «Risolto, chiudi»: 1 chiusura', passiDi(doppia.IdSegnalazione, 'chiusura') === 1,
      `${passiDi(doppia.IdSegnalazione, 'chiusura')} chiusure`);
    await riapri(doppia.IdSegnalazione);
    await p.dblclick('#riapri');
    await attendiArchivio(() => righeDi(doppia.IdSegnalazione) >= 3, 'to do della riapertura');
    await p.waitForTimeout(1500);
    registro.controlla('doppio tocco su «Riapri»: 1 riapertura e 1 to do',
      passiDi(doppia.IdSegnalazione, 'riapertura') === 1 && righeDi(doppia.IdSegnalazione) === 3,
      `${passiDi(doppia.IdSegnalazione, 'riapertura')} riaperture · ${righeDi(doppia.IdSegnalazione)} righe`);

    registro.titolo('TN1, senza piano: nessun to do in nessun passo, nessuna frase');
    const righePrima = righeTask().length;
    const richiestePrima = richiesteTodo.length;
    await apri('TN1', 'Lampione del cortile spento');
    const campiTn1 = await campiTodoIn('form');
    registro.controlla('TN1, apertura: nessun campo, e una riga dice che non crea un to do',
      campiTn1.length === 0 && /Non crea un to do: .*TN1.* non ha ancora un piano dei lavori/.test(await testoIn('form')), campiTn1.join(', ') || 'nessuno');
    await p.click('#invia-segnalazione');
    await attendiArchivio(() => segnalazione('Lampione del cortile spento'), 'TN1 arrivata');
    const tn1 = segnalazione('Lampione del cortile spento');
    await passa(tn1.IdSegnalazione, 'Domenico Caminiti');
    registro.controlla('TN1, passaggio: la riga dice che non crea un to do', /Non crea un to do: .*TN1/.test(await testoIn('#segn-azioni')));
    await p.click('#passa');
    await attendiArchivio(() => tn1.ToccaA === 'Domenico Caminiti', 'TN1 passata');
    await chiudi(tn1.IdSegnalazione);
    await riapri(tn1.IdSegnalazione);
    registro.controlla('TN1, riapertura: la riga dice che non crea un to do', /Non crea un to do: .*TN1/.test(await testoIn('#segn-riapri')));
    await p.click('#riapri');
    await attendiArchivio(() => tn1.Stato === 'Aperta', 'TN1 riaperta');
    await p.goto(`${app.indirizzo}/index.html#/segnalazioni`);
    await p.waitForTimeout(1500);
    const codaTodo = await p.evaluate(() => new Promise(fatto => {
      const r = indexedDB.open('llitalia-segnalazioni');
      r.onsuccess = () => {
        const db = r.result;
        const nomi = [...db.objectStoreNames];
        if (!nomi.length) return fatto([]);
        const t = db.transaction(nomi, 'readonly');
        const tutti = [];
        let restano = nomi.length;
        nomi.forEach(n => {
          const q = t.objectStore(n).getAll();
          q.onsuccess = () => { tutti.push(...q.result); if (--restano === 0) fatto(tutti.filter(x => x && x.azione === 'todo').map(x => x.commessa || '')); };
          q.onerror = () => { if (--restano === 0) fatto(tutti); };
        });
      };
      r.onerror = () => fatto([]);
    }));
    registro.controlla('TN1: 0 richieste todo e 0 righe Task dopo apertura, passaggio, chiusura e riapertura',
      richiesteTodo.length === richiestePrima && righeTask().length === righePrima,
      `${richiesteTodo.length - richiestePrima} richieste · ${righeTask().length - righePrima} righe`);
    registro.controlla('e sul telefono nessun to do di TN1 in coda', !codaTodo.includes('TN1'), JSON.stringify(codaTodo));

    const veri = errori.filter(e => !/Failed to load resource|net::/.test(e));
    registro.controlla('nessun errore in console', veri.length === 0, veri.join(' | '));
    await contesto.close();
  },
};
