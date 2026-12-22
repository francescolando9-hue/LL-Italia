// Il to do si capisce: se nasce, per chi, quando, e se non nasce perché
// (0.66.6; Francesco, 15/12/2026: «rendere più chiaro quando e se parte il to
// do e la sua generazione»). Il to do resta automatico (decisione del
// 03/12/2026): nessun campo nei passi. Cambia che l'app lo DICE.
//
// PREVISIONE, scritta prima di girarlo:
//  1. `previsioneTodo` e `todoDelPasso` dicono la stessa cosa su tutte le
//     combinazioni: 8 cantieri × 5 destinatari × 3 passi × 2 «a chi tocca» =
//     240 casi, 0 differenze; il passaggio a chi ce l'ha già non crea un to do.
//  2. Apertura su MAR: prima di premere la riga «Nasce un to do per Paolo
//     Sanzarello, senza scadenza.»; con «Enzo Santovito» (senza indirizzo)
//     «a nome di Enzo Santovito: lo riceve Paolo Sanzarello»; con la Riunione
//     «tocca alla Riunione»; con TN1 «non ha ancora un piano dei lavori»;
//     senza cantiere «Scegli il cantiere». Nessun campo del to do.
//  3. Scheda su MAR: «Passa» a Domenico → «Nasce un to do per Domenico
//     Caminiti» + «Se la chiudi, nessun to do.»; a chi ce l'ha già → «ce l'ha
//     già»; «Riapri» → «Nasce un to do per Paolo Sanzarello».
//  4. Senza rete: il to do è in coda e la scheda dice «In attesa di invio:
//     parte con il passo»; col ritorno della rete la riga `Task` c'è e la
//     scheda dice «Creato, in arrivo in Planner».
//  5. I momenti del telefono: in coda, invio in corso, inviato (lista letta
//     senza quel to do), inviato senza lettura, rifiutato col suo motivo.
//  6. Dopo «Passa» la conferma dice che il to do parte con il passo; dopo il
//     «Segnalazione inviata.» dice che parte adesso.
//  7. Nessun errore in console, a 390 e a 1536 px.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { identitaVera, registraTelefono } = require('./persona-registrata');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0666';
const IO = 'Paolo Sanzarello';

async function schermata(pagina, nome) {
  const cartella = path.join(__dirname, 'materiale', 'schermate0666');
  fs.mkdirSync(cartella, { recursive: true });
  await pagina.screenshot({ path: path.join(cartella, `${nome}.png`), fullPage: true });
}

module.exports = {
  nome: 'To do: si dice se nasce, per chi e a che punto è',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni', 'src');
    const regole = await import(pathToFileURL(path.join(base, 'regole.js')).href);
    const { creaMemoria } = await import(pathToFileURL(path.join(base, 'memoria.js')).href);
    const archivio = creaMemoria();
    const { identita, accesso } = await identitaVera(TOKEN);
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/accesso')) return accesso.gestisci(dati);
      if (url.startsWith('/segnalazioni-elenco')) return regole.leggi(dati, archivio, { token: TOKEN, identita });
      return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
    };
    const righeTask = () => [...archivio.task.values()];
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
      localStorage.setItem('llitalia.accesso', JSON.stringify({ amministra: true }));
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
    }, [IO, { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN }]);
    await registraTelefono(p, identita, IO);

    // --- 1. Le due funzioni dicono la stessa cosa ------------------------------------
    registro.titolo('previsioneTodo e todoDelPasso: 240 casi, nessuna differenza');
    const confronto = await p.evaluate(async indirizzo => {
      const m = await import(`${indirizzo}/modules/segnalazioni/todo.js`);
      const differenze = [];
      let casi = 0;
      for (const commessa of ['MAR', 'MNG', 'BRU', 'SNZ2.1', 'SNZ2.2', 'SNU', 'TN1', 'XXX']) {
        for (const destinatario of ['Paolo Sanzarello', 'Domenico Caminiti', 'Enzo Santovito', 'Riunione', '']) {
          for (const azione of ['apertura', 'passaggio', 'riapertura']) {
            for (const toccaA of ['', 'Domenico Caminiti']) {
              casi += 1;
              const ripasso = azione === 'passaggio' && destinatario === toccaA;
              const atteso = ripasso ? false : Boolean(m.todoDelPasso(commessa, destinatario));
              const p = m.previsioneTodo({ azione, commessa, destinatario, toccaA });
              if (destinatario && p.nasce !== atteso) differenze.push(`${commessa}/${destinatario}/${azione}/${toccaA}`);
              if (p.nasce === false && destinatario && !/^(Nessun to do|Se la chiudi)/.test(p.frase)) differenze.push(`frase ${commessa}/${destinatario}/${azione}`);
              if (p.nasce === true && !/^Nasce un to do/.test(p.frase)) differenze.push(`frase nasce ${commessa}/${destinatario}/${azione}`);
            }
          }
        }
      }
      return { casi, differenze };
    }, app.indirizzo);
    registro.controlla('240 casi e nessuna differenza', confronto.casi === 240 && confronto.differenze.length === 0, `${confronto.casi} casi · ${confronto.differenze.slice(0, 5).join(', ') || 'nessuna differenza'}`);

    // --- 5. I momenti del telefono ---------------------------------------------------
    registro.titolo('I momenti del to do sul telefono');
    const momenti = await p.evaluate(async indirizzo => {
      const m = await import(`${indirizzo}/modules/segnalazioni/todo.js`);
      const el = (stato, extra = {}) => ({ id: stato, idSegnalazione: 's', azione: 'todo', destinatario: 'Domenico Caminiti', assegnatario: 'domenico.caminiti@llitalia.com', commessa: 'MAR', stato, ...extra });
      const rifiuti = { todo_non_previsto: 'To do non creato: il cantiere non ha ancora un cronoprogramma. Avvisa Francesco Lando, ufficio.' };
      const dire = (locali, letti) => m.todoDelTelefono(locali, letti, e => rifiuti[e] || '').map(x => `${x.momento}|${x.frase}`);
      return {
        coda: dire([el('in_coda')], []),
        invio: dire([el('invio')], []),
        inviatoLetto: dire([el('inviata', { idTask: 'T-01' })], []),
        inviatoSenzaLettura: dire([el('inviata', { idTask: 'T-01' })], null),
        giaLetto: dire([el('inviata', { idTask: 'T-01' })], [{ idTask: 'T-01' }]),
        rifiutato: dire([el('inviata', { esitoServer: 'todo_non_previsto' })], []),
        errore: [...m.todoDelTelefono([el('errore', { ultimoErrore: 'Rete assente' })], [], () => '', 'ATTESA').map(x => `${x.momento}|${x.errore}`), ...m.todoDelTelefono([el('errore', { ultimoErrore: 'Rete assente' })], [], () => '', 'ATTESA').map(x => `${x.momento}|${x.frase}`), ...m.todoDelTelefono([el('errore', { ultimoErrore: 'ATTESA' })], [], () => '', 'ATTESA').map(x => `in attesa del passo → ${x.momento}`)],
      };
    }, app.indirizzo);
    registro.controlla('in coda: «In attesa di invio»', /^in_coda\|In attesa di invio/.test(momenti.coda[0]), momenti.coda[0]);
    registro.controlla('in invio: «Invio in corso»', /^invio\|Invio in corso/.test(momenti.invio[0]), momenti.invio[0]);
    registro.controlla('inviato e non ancora letto dalla lista: «Inviato»', /^inviato\|Inviato:/.test(momenti.inviatoLetto[0]), momenti.inviatoLetto[0]);
    registro.controlla('inviato senza poter leggere la lista: lo dice', /^inviato_senza_lettura\|Inviato\. Per vedere/.test(momenti.inviatoSenzaLettura[0]), momenti.inviatoSenzaLettura[0]);
    registro.controlla('già letto dalla lista: la riga del telefono sparisce (resta quella del server)', momenti.giaLetto.length === 0, JSON.stringify(momenti.giaLetto));
    registro.controlla('rifiutato: «non creato» col motivo e cosa fare', /^non_creato\|To do non creato: .* Avvisa Francesco/.test(momenti.rifiutato[0]), momenti.rifiutato[0]);
    registro.controlla('in errore: «Non ancora inviato: riprova da sola» col motivo dell\'ultimo tentativo', /^riprova\|Rete assente/.test(momenti.errore[0]) && /^riprova\|Non ancora inviato/.test(momenti.errore[1]) && momenti.errore[2] === 'in attesa del passo → in_coda', momenti.errore.join(' // '));

    // --- 2. Il modulo di apertura ----------------------------------------------------
    const riga = id => p.$eval(id, e => e.innerText.replace(/\s+/g, ' ').trim());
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
    registro.titolo('Apertura: la riga prima di premere «Invia»');
    await p.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
    await p.waitForSelector('#todo-previsto');
    registro.controlla('senza cantiere: «Scegli il cantiere»', /^Scegli il cantiere/.test(await riga('#todo-previsto')), await riga('#todo-previsto'));
    await apri('MAR', 'Scarico della doccia lento');
    registro.controlla('MAR, la tengo io: «Nasce un to do per Paolo Sanzarello, senza scadenza.»', (await riga('#todo-previsto')) === 'Nasce un to do per Paolo Sanzarello, senza scadenza.', await riga('#todo-previsto'));
    await p.selectOption('#passa-a', 'Domenico Caminiti');
    registro.controlla('passa a Domenico: la riga cambia', (await riga('#todo-previsto')) === 'Nasce un to do per Domenico Caminiti, senza scadenza.', await riga('#todo-previsto'));
    await p.selectOption('#passa-a', 'Enzo Santovito');
    registro.controlla('passa a chi non ha un indirizzo: «a nome di … lo riceve Paolo Sanzarello»', /a nome di Enzo Santovito.*lo riceve Paolo Sanzarello/.test(await riga('#todo-previsto')), await riga('#todo-previsto'));
    const haRiunione = await p.$('#passa-a option[value="Riunione"]');
    if (haRiunione) {
      await p.selectOption('#passa-a', 'Riunione');
      registro.controlla('passa alla Riunione: «tocca alla Riunione»', /Nessun to do: tocca alla Riunione/.test(await riga('#todo-previsto')), await riga('#todo-previsto'));
    } else {
      registro.dice('Riunione', 'non è fra le scelte di «Deve passare»: il caso resta provato dal confronto delle 240 combinazioni');
    }
    await p.selectOption('#passa-a', '');
    await p.selectOption('#commessa', 'TN1');
    registro.controlla('TN1: «non ha ancora un cronoprogramma»', /Nessun to do: .*TN1.* non ha ancora un cronoprogramma/.test(await riga('#todo-previsto')), await riga('#todo-previsto'));
    const campi = await p.$$eval('form :is([id$="crea-todo"], [id$="entro"]:not([data-entro]), .segn-todo-scelta)', l => l.length);
    registro.controlla('nessun campo del to do nel modulo (resta automatico)', campi === 0, String(campi));

    // --- Conferma dopo l'invio: apertura su MAR con to do ----------------------------
    registro.titolo('Dopo «Invia»: la conferma dice del to do');
    await apri('MAR', 'Rubinetto che gocciola');
    await p.click('#invia-segnalazione');
    await aiuto.attendi(p, () => /Segnalazione inviata/.test((document.querySelector('#conferma-fatto') || {}).textContent || ''), 'conferma di invio', 30000);
    const confermaApertura = await riga('#conferma-fatto');
    registro.controlla('«Segnalazione inviata. Il to do per Paolo Sanzarello parte adesso.»', /Segnalazione inviata\. Il to do per Paolo Sanzarello parte adesso\./.test(confermaApertura), confermaApertura);
    await attendiArchivio(() => righeTask().length === 1, 'la riga Task');
    const segn = [...archivio.segnalazioni.values()][0];

    // --- 3. La scheda: Passa, Riapri, Chiudi -----------------------------------------
    registro.titolo('Scheda: «Passa», «Risolto, chiudi» e «Riapri»');
    let giro = 0;
    const scheda = async idSeg => {
      await p.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${idSeg}&t=${++giro}`);
      await p.waitForSelector('#segn-titolo-scheda');
      await p.evaluate(() => document.querySelectorAll('details.scheda').forEach(d => { d.open = true; }));
    };
    await scheda(segn.IdSegnalazione);
    await p.waitForSelector('#a-passa');
    registro.controlla('prima di scegliere chi: nessuna frase del to do', (await riga('#a-todo-previsto')) === '', await riga('#a-todo-previsto'));
    await p.selectOption('#a-passa', 'Domenico Caminiti');
    const dettaglio = await riga('#a-todo-previsto');
    registro.controlla('Passa a Domenico: crea il to do; chiudere non lo crea', /Nasce un to do per Domenico Caminiti, senza scadenza\. Se la chiudi, nessun to do\./.test(dettaglio), dettaglio);
    await schermata(p, 'scheda-passa');
    await p.selectOption('#a-passa', 'Paolo Sanzarello');
    registro.controlla('Passa a chi ce l\'ha già (Paolo): «ce l\'ha già»', /Nessun to do nuovo: ce l'ha già Paolo Sanzarello/.test(await riga('#a-todo-previsto')), await riga('#a-todo-previsto'));
    await p.selectOption('#a-passa', 'Domenico Caminiti');
    await p.fill('#a-testo', 'Passa a Domenico');
    await p.click('#passa');
    await aiuto.attendi(p, () => /Passata/.test((document.querySelector('#conferma-fatto') || {}).textContent || ''), 'conferma di passaggio', 15000);
    registro.controlla('dopo «Passa»: «Il to do per Domenico Caminiti parte con il passaggio.»', /Passata a Domenico Caminiti\. Il to do per Domenico Caminiti parte con il passaggio\./.test(await riga('#conferma-fatto')), await riga('#conferma-fatto'));
    await attendiArchivio(() => righeTask().length === 2, 'seconda riga Task');
    await attendiArchivio(() => segn.ToccaA === 'Domenico Caminiti', 'passata a Domenico');

    // --- 4. Lo stato nella scheda: creato ------------------------------------------
    registro.titolo('Scheda: il to do creato, con la sua frase');
    await scheda(segn.IdSegnalazione);
    await aiuto.attendi(p, () => document.querySelectorAll('#segn-todo-righe [data-id-task]').length === 2, 'due to do nella scheda', 30000);
    const todoScheda = await riga('#segn-todo-righe');
    registro.controlla('la scheda legge le righe `Task`: «Creato, in arrivo in Planner» (Pending)', /Creato, in arrivo in Planner/.test(todoScheda) && !/In attesa di invio/.test(todoScheda), todoScheda.slice(0, 200));
    await p.selectOption('#a-passa', 'Domenico Caminiti');
    registro.controlla('ripasso a chi ce l\'ha già (Domenico): niente to do nuovo', /Nessun to do nuovo: ce l'ha già Domenico Caminiti/.test(await riga('#a-todo-previsto')), await riga('#a-todo-previsto'));

    // --- Riapri ------------------------------------------------------------------------
    await p.fill('#a-testo', 'Sistemato');
    await p.click('#chiudi');
    await attendiArchivio(() => segn.Stato === 'Chiusa', 'chiusa');
    await scheda(segn.IdSegnalazione);
    await p.waitForSelector('#riapri');
    registro.controlla('Riapri, la tengo io: «Nasce un to do per Paolo Sanzarello»', /Nasce un to do per Paolo Sanzarello, senza scadenza/.test(await riga('#r-todo-previsto')), await riga('#r-todo-previsto'));

    // --- 4. Senza rete: il to do in coda -----------------------------------------------
    registro.titolo('Senza rete: il to do aspetta, e la scheda lo dice');
    await contesto.setOffline(true);
    await apri('MAR', 'Citofono muto');
    await p.click('#invia-segnalazione');
    await p.waitForSelector('#segn-coda');
    // Dalla 0.66.7 (proposta 2A del Designer, 15/12/2026) il to do in coda è la
    // seconda riga del suo passo, con la frase della 0.66.6 e il primo due punti
    // fatto virgola: sostituisce la riga sua con «Poi lo trovi nella scheda».
    await aiuto.attendi(p, () => document.querySelector('#segn-coda .segn-todo-passo'), 'to do in «Da inviare»', 10000);
    const rigaCoda = await riga('#segn-coda .segn-todo-passo');
    registro.controlla('in coda: nella riga del passo «To do per …: in attesa di invio, parte con il passaggio.»', /^To do per (te|Paolo Sanzarello): in attesa di invio, parte con il passaggio\.$/.test(rigaCoda), rigaCoda);
    const idLocale = await p.evaluate(() => new Promise(fatto => {
      const r = indexedDB.open('llitalia-segnalazioni');
      r.onsuccess = () => {
        const q = r.result.transaction('passi', 'readonly').objectStore('passi').getAll();
        q.onsuccess = () => fatto((q.result.find(x => x.azione === 'apertura' && x.titolo === 'Citofono muto') || {}).idSegnalazione || '');
      };
    }));
    await scheda(idLocale);
    const localiVisti = await riga('#segn-todo-righe');
    registro.controlla('la scheda della segnalazione ancora sul telefono mostra il to do «In attesa di invio»', /To do per Paolo Sanzarello/.test(localiVisti) && /In attesa di invio: parte con il passaggio/.test(localiVisti), localiVisti);
    await schermata(p, 'scheda-todo-in-attesa');
    await p.evaluate(() => window.temaApp.imposta('scuro'));
    registro.controlla('lo scuro si vede davvero: data-tema=scuro', (await p.evaluate(() => document.documentElement.getAttribute('data-tema'))) === 'scuro');
    await schermata(p, 'scheda-todo-in-attesa-scuro');
    await p.setViewportSize({ width: 1536, height: 900 });
    await schermata(p, 'scheda-todo-in-attesa-1536-scuro');
    await p.evaluate(() => window.temaApp.imposta('chiaro'));
    await schermata(p, 'scheda-todo-in-attesa-1536');
    await p.setViewportSize({ width: 390, height: 844 });
    await contesto.setOffline(false);
    await attendiArchivio(() => righeTask().length === 3, 'to do partito al ritorno della rete');
    await scheda(idLocale);
    await aiuto.attendi(p, () => document.querySelectorAll('#segn-todo-righe [data-id-task]').length === 1, 'to do letto', 30000);
    registro.controlla('tornata la rete: la scheda lo legge «Creato, in arrivo in Planner»', /Creato, in arrivo in Planner/.test(await riga('#segn-todo-righe')), await riga('#segn-todo-righe'));

    // --- 7. Le due larghezze ----------------------------------------------------------
    registro.titolo('Le due larghezze: 390 e 1536 px');
    for (const [larghezza, altezza] of [[390, 844], [1536, 900]]) {
      await p.setViewportSize({ width: larghezza, height: altezza });
      await apri('MAR', `Prova larghezza ${larghezza}`);
      const sfora = await p.$eval('#todo-previsto', e => e.scrollWidth > e.clientWidth + 1);
      registro.controlla(`a ${larghezza} px la riga del to do non esce dalla pagina`, !sfora && (await riga('#todo-previsto')) !== '', await riga('#todo-previsto'));
      await schermata(p, `apertura-${larghezza}`);
      await p.evaluate(() => window.temaApp.imposta('scuro'));
      await schermata(p, `apertura-${larghezza}-scuro`);
      await p.evaluate(() => window.temaApp.imposta('chiaro'));
    }

    const veri = errori.filter(e => !/Failed to load resource|net::/.test(e));
    registro.controlla('nessun errore in console', veri.length === 0, veri.join(' | '));
    await contesto.close();
  },
};
