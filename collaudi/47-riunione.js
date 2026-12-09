// «Riunione» fra le persone (dalla 0.55.0). Regole di Francesco del 06/12/2026,
// passaggio «FotoCantierePassaggioSviluppoApp0550RiunioneDaFotoCantiere…»:
//   1. «Riunione» è una voce dell'elenco delle persone: le si passa una
//      segnalazione, e la si vede nel menù «A chi tocca»;
//   2. un dispositivo si imposta come «Riunione» da ⚙ Impostazioni e con
//      «Tocca a te» vede ciò che le è passato;
//   3. «Riunione» può aprire segnalazioni (non coordina);
//   4. non nasce il to do automatico per un passo che le tocca.
// E non è una persona: non firma bolle né foto, non chiede lo Stato fatture.
//
// Server vero delle funzioni (regole.js) su un archivio in memoria.
//
// (Dalla 0.57.0 i numeri sono 16 nomi, 15 persone e 17 nomi della richiesta,
// con Roberta (Contabilità) e Alessia (Segreteria).)
// PREVISIONE, scritta prima di girarlo: nel menù delle Impostazioni 14 nomi,
// «Riunione» fra «Riccardo Zaccaro» e «Roberto Borinschi»; scelta e salvata, il
// telefono ha autore «Riunione»; in Bolle e in Foto il riquadro «senza firma»,
// 0 campi di scatto e 0 invii ai flow; nello Stato fatture «Riunione» fuori dai
// nomi (15 = 13 persone + 2 uffici); la Riunione apre una segnalazione MAR →
// 1 apertura arrivata, ApertaDa «Riunione», 0 richieste todo, 0 righe Task;
// Paolo apre una MAR (1 to do, -01) e la passa alla Riunione → ToccaA
// «Riunione», 0 richieste todo per il passaggio, righe Task sempre 1; sul
// dispositivo «Riunione» «Tocca a te» conta 2. Nessun errore in console.
const { nuovoTelefono } = require('./aiuto');
const { statoRegistrato } = require('./persona-registrata');
const path = require('path');
const { pathToFileURL } = require('url');

const TOKEN = 'LLI-SEGN-collaudo-0550';

module.exports = {
  nome: 'Riunione fra le persone: passaggio, apertura, niente to do, niente firme',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni', 'src');
    const regole = await import(pathToFileURL(path.join(base, 'regole.js')).href);
    // Dalla 0.63.0 chi non è registrato non apre: i passi portano l'identità
    // finta di una persona registrata coi ruoli di prima (la Riunione apre).
    const DI_PRIMA = (await import(pathToFileURL(path.join(base, '..', 'collaudi', 'identita-di-prima.js')).href)).identitaDiPrima();
    const { creaMemoria } = await import(pathToFileURL(path.join(base, 'memoria.js')).href);
    const archivio = creaMemoria();
    const richiesteTodo = [];
    const passi = new Map();
    // Bolle e foto firmate «Riunione»: richieste senza `azione` (i passi delle
    // segnalazioni ce l'hanno) e senza `notifiche`/`storico`/`foto` (le letture).
    // Contano anche quelle con operatore vuoto: `firma` della Riunione è '', e un
    // invio scappato arriverebbe così (revisore 0.55.0, rilievo 8).
    const inviiFlow = () => flow.stato.ricevuti.filter(r => r && (r.operatore === 'Riunione' || r.operatore === '') && !r.azione
      && r.notifiche === undefined && r.storico === undefined && r.foto === undefined).length;
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/segnalazioni-elenco')) return regole.leggi(dati, archivio, { token: TOKEN });
      if (dati && dati.azione === 'todo') richiesteTodo.push(dati);
      if (dati && ['apertura', 'passaggio', 'chiusura', 'riapertura'].includes(dati.azione) && dati.idClient) passi.set(dati.idClient, dati);
      return regole.riceviPasso(dati, archivio, { token: TOKEN, identita: DI_PRIMA });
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
    const configurazione = {
      segnalazioni: { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN },
      bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 },
      foto: { endpoint: flow.endpoint('foto'), token: 'PROVA', conservaUltime: 10, limiteMB: 20 },
    };
    const prepara = async (pagina, autore) => {
      await pagina.goto(app.indirizzo + '/index.html');
      await pagina.evaluate(([nome, c]) => {
        localStorage.clear();
        if (nome) localStorage.setItem('llitalia.app', JSON.stringify({ autore: nome }));
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(c.segnalazioni));
        localStorage.setItem('llitalia.bolle', JSON.stringify(c.bolle));
        localStorage.setItem('llitalia.foto', JSON.stringify(c.foto));
      }, [autore, configurazione]);
    };
    const apri = async (pagina, titolo, passaA = '') => {
      await pagina.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
      await pagina.waitForSelector('#commessa');
      await pagina.selectOption('#commessa', 'MAR');
      await pagina.check('input[name="ambito"][value="Alloggio"]');
      const scelta = await pagina.waitForSelector('#unita, #dove-testo');
      if (await scelta.evaluate(e => e.tagName) === 'SELECT') await pagina.selectOption('#unita', { index: 1 });
      else await pagina.fill('#dove-testo', 'A1');
      await pagina.fill('#titolo', titolo);
      await pagina.fill('#testo', `${titolo}: vedi sul posto`);
      if (passaA) await pagina.selectOption('#passa-a', passaA);
      await pagina.click('#invia-segnalazione');
    };

    // --- Il dispositivo della sala riunioni -----------------------------------
    const sala = await nuovoTelefono(browser);
    const s = sala.pagina;
    await prepara(s, 'Paolo Sanzarello');

    registro.titolo('Impostazioni: «Riunione» si sceglie come una persona, in ordine alfabetico');
    await s.goto(app.indirizzo + '/index.html#/impostazioni');
    await s.waitForSelector('#autore');
    const nomi = await s.$$eval('#autore option', o => o.filter(e => e.value).map(e => e.value));
    const dove = nomi.indexOf('Riunione');
    registro.dice('nomi del menù', nomi);
    // Dalla 0.57.0 16 nomi: più Roberta (Contabilità) e Alessia (Segreteria).
    registro.controlla('16 nomi, «Riunione» compresa', nomi.length === 16 && dove >= 0, `${nomi.length} nomi`);
    registro.controlla('«Riunione» fra «Riccardo Zaccaro» e «Roberta (Contabilità)»',
      nomi[dove - 1] === 'Riccardo Zaccaro' && nomi[dove + 1] === 'Roberta (Contabilità)', `${nomi[dove - 1]} · ${nomi[dove + 1]}`);
    await s.selectOption('#autore', 'Riunione');
    await s.click('#modulo-impostazioni button[type="submit"]');
    const salvato = await s.evaluate(() => JSON.parse(localStorage.getItem('llitalia.app')).autore);
    registro.controlla('salvato: il dispositivo è «Riunione»', salvato === 'Riunione', salvato);

    registro.titolo('Bolle e Foto: la Riunione non firma');
    const primaFlow = inviiFlow();
    for (const [rotta, cosa, campo] of [['#/bolle', 'bolle', '#cantiere'], ['#/foto', 'foto', '#commessa']]) {
      await s.goto(`${app.indirizzo}/index.html${rotta}`);
      await s.reload();
      await s.waitForSelector('#senza-firma, #cantiere, #commessa, #autore', { timeout: 20000 });
      const letto = await s.evaluate(c => ({
        senzaFirma: Boolean(document.querySelector('#senza-firma')),
        campi: document.querySelectorAll(`${c}, #input-galleria, #input-fotocamera, #invia`).length,
        testo: (document.querySelector('#senza-firma') || {}).innerText || '',
        hash: location.hash,
      }), campo);
      registro.controlla(`${cosa}: il riquadro «non firma», nessun campo di scatto né «Invia»`,
        letto.senzaFirma && letto.campi === 0 && new RegExp(`non firma ${cosa}`).test(letto.testo), `${letto.hash} · ${letto.campi} campi · ${letto.testo.replace(/\s+/g, ' ').slice(0, 90)}`);
    }
    const firme = await s.evaluate(async () => {
      const m = await import('./core/impostazioni.js');
      const o = await import('./core/operatori.js');
      return { firma: m.impostazioniApp.firma, autore: m.impostazioniApp.autore, persone: o.PERSONE.length, riunionePersona: o.ePersona('Riunione') };
    });
    registro.controlla('la firma del dispositivo è vuota, l\'autore resta «Riunione»',
      firme.firma === '' && firme.autore === 'Riunione' && firme.persone === 15 && firme.riunionePersona === false, JSON.stringify(firme));
    await s.goto(`${app.indirizzo}/index.html#/bolle/storico`);
    await s.reload();
    await s.waitForSelector('#senza-firma, #storico, .scheda', { timeout: 20000 });
    registro.controlla('anche lo storico delle bolle (da cui si corregge) dice «non firma»', Boolean(await s.$('#senza-firma')));

    // Il nome cambiato in un'altra scheda mentre Bolle e Foto sono aperte come
    // Paolo: Invia non deve far partire niente (revisore 0.55.0, rilievo 5).
    for (const [rotta, cosa, campo] of [['#/bolle', 'bolle', '#cantiere'], ['#/foto', 'foto', '#commessa']]) {
      await s.evaluate(() => localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Paolo Sanzarello' })));
      await s.goto(`${app.indirizzo}/index.html${rotta}`);
      await s.reload();
      await s.waitForSelector(campo, { timeout: 20000 });
      await s.selectOption(campo, 'MAR');
      if (cosa === 'foto') {
        await aiuto.attendiMarcatore(s, m => m.startsWith('MAR|'), 'menù della fase pronto');
        await s.selectOption('#fase', 'Cantiere');
      }
      await s.setInputFiles('#input-galleria', [require('./aiuto').materiale(cosa === 'bolle' ? 'bolla.jpg' : 'foto-cantiere.jpg')]);
      await aiuto.attendi(s, sel => document.querySelectorAll(sel).length === 1, 'anteprima', 60000, cosa === 'bolle' ? '.bolle-anteprima' : '.foto-anteprima');
      await s.evaluate(() => localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Riunione' })));
      await s.click('#invia');
      await s.waitForSelector('#senza-firma', { timeout: 10000 }).catch(() => null);
      await new Promise(r => setTimeout(r, 2000));
      const inCoda = await s.evaluate(async c => {
        const m = await import(`./modules/${c}/coda.js`);
        return (await m.elenca()).filter(r => r.stato !== 'bozza').length;
      }, cosa);
      registro.controlla(`${cosa}: nome cambiato in «Riunione» in un'altra scheda → Invia non accoda niente`,
        Boolean(await s.$('#senza-firma')) && inCoda === 0, `riquadro ${Boolean(await s.$('#senza-firma'))} · ${inCoda} in coda`);
    }
    registro.controlla('nessun invio ai flow di Bolle e Foto', inviiFlow() === primaFlow, `${inviiFlow() - primaFlow}`);

    registro.titolo('Stato fatture: la Riunione non chiede l\'accesso');
    // Dalla 0.57.0 non si sceglie un nome per chiedere lo Stato fatture: il link
    // porta alla registrazione del dispositivo, e chi legge lo decide Francesco
    // assegnando la persona dal gestionale. Niente tendina dei nomi.
    await s.goto(`${app.indirizzo}/index.html#/stato-fatture`);
    await s.waitForFunction(() => location.hash.startsWith('#/registrazione'), null, { timeout: 10000 }).catch(() => {});
    const dopoLink = await s.evaluate(() => ({ hash: location.hash, tendina: Boolean(document.querySelector('#vista select')) }));
    registro.controlla('«Riunione» che apre il link dello Stato fatture → registrazione, senza scegliere un nome',
      dopoLink.hash === '#/registrazione?da=stato-fatture' && !dopoLink.tendina, `${dopoLink.hash} · tendina ${dopoLink.tendina}`);

    registro.titolo('La Riunione apre una segnalazione, e il to do non nasce');
    const todoDelPasso = await s.evaluate(async () => {
      const t = await import('./modules/segnalazioni/todo.js');
      const i = await import('./modules/segnalazioni/invio.js');
      return {
        riunione: t.todoDelPasso('MAR', 'Riunione'),
        rosario: t.todoDelPasso('MAR', 'Rosario Incarbone'),
        frase: i.RIFIUTI_DEFINITIVI.todo_riunione || '',
        // La risposta delle funzioni diventa il caso giusto, con la frase giusta.
        esiti: [
          i.esitoDa({ esito: 'todo_non_previsto', motivo: 'riunione' }),
          i.esitoDa({ esito: 'todo_non_previsto', motivo: 'commessa_senza_piano' }),
          i.esitoDa({ esito: 'ok' }),
          i.esitoDa(null),
        ],
      };
    });
    registro.controlla('todoDelPasso: niente per la Riunione; a Paolo per conto di Rosario',
      todoDelPasso.riunione === null && todoDelPasso.rosario && todoDelPasso.rosario.perConto === 'Rosario Incarbone'
        && todoDelPasso.rosario.assegnatario === 'paolo.sanzarello@llitalia.com', JSON.stringify(todoDelPasso));
    registro.controlla('il caso todo_riunione ha la sua frase', /Riunione/.test(todoDelPasso.frase), todoDelPasso.frase);
    registro.controlla('motivo riunione → todo_riunione; senza piano → todo_non_previsto; ok → ok; niente → vuoto',
      todoDelPasso.esiti.join('|') === 'todo_riunione|todo_non_previsto|ok|', todoDelPasso.esiti.join('|'));
    // Dalla 0.63.0 apre solo un dispositivo registrato: la Riunione registrata
    // come servizio, coi ruoli «apre» e «riceve» (persone iniziali).
    await statoRegistrato(s, 'Riunione', { tipo: 'servizio', ruoli: ['apre', 'riceve'] });
    await s.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
    await s.waitForSelector('#commessa, .scheda p');
    registro.controlla('la Riunione vede il modulo di apertura', Boolean(await s.$('#form-nuova')));
    await apri(s, 'Ringhiera da fissare');
    await attendiArchivio(() => Boolean(segnalazione('Ringhiera da fissare')), 'apertura della Riunione');
    // Il to do partirebbe subito dopo il passo: si lascia il tempo di arrivare.
    await new Promise(r => setTimeout(r, 2500));
    const daSala = segnalazione('Ringhiera da fissare');
    registro.controlla('arrivata: ApertaDa e ToccaA «Riunione»', daSala.ApertaDa === 'Riunione' && daSala.ToccaA === 'Riunione', `${daSala.ApertaDa} · ${daSala.ToccaA}`);
    registro.controlla('0 richieste todo, 0 righe Task', richiesteTodo.length === 0 && righeTask().length === 0, `${richiesteTodo.length} · ${righeTask().length}`);

    // --- Paolo passa una segnalazione alla Riunione ---------------------------
    registro.titolo('Paolo passa una segnalazione alla Riunione');
    const paolo = await nuovoTelefono(browser);
    const p = paolo.pagina;
    await prepara(p, 'Paolo Sanzarello');
    await statoRegistrato(p, 'Paolo Sanzarello');
    await apri(p, 'Crepa nel cappotto');
    await attendiArchivio(() => righeTask().length === 1, 'to do -01 di Paolo');
    const sua = segnalazione('Crepa nel cappotto');
    await p.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${sua.IdSegnalazione}&t=1`);
    await p.waitForSelector('#a-passa');
    const nelMenu = await p.$$eval('#a-passa option', o => o.map(e => e.value));
    registro.controlla('«Riunione» nel menù «A chi tocca»', nelMenu.includes('Riunione'), `${nelMenu.length - 1} nomi`);
    await p.selectOption('#a-passa', 'Riunione');
    await p.fill('#a-testo', 'Ne parliamo in riunione');
    await p.click('#passa');
    await attendiArchivio(() => segnalazione('Crepa nel cappotto').ToccaA === 'Riunione', 'passaggio alla Riunione');
    await new Promise(r => setTimeout(r, 2500));
    const passaggi = [...passi.values()].filter(d => d.azione === 'passaggio' && d.passaA === 'Riunione');
    registro.controlla('1 passaggio arrivato, ToccaA «Riunione»', passaggi.length === 1, String(passaggi.length));
    registro.controlla('nessuna richiesta todo per il passaggio; righe Task sempre 1 (la -01 di Paolo)',
      richiesteTodo.filter(t => t.idPasso === passaggi[0].idClient).length === 0 && righeTask().length === 1 && richiesteTodo.length === 1,
      `${richiesteTodo.length} richieste · ${righeTask().length} righe`);

    registro.titolo('Sul dispositivo «Riunione», «Tocca a te»');
    await s.goto(`${app.indirizzo}/index.html#/segnalazioni?tocca=me&t=2`);
    await s.reload();
    await aiuto.attendi(s, () => Boolean(document.querySelector('#segn-titolo-scheda, .segn-elenco, .segn-voce, main')), 'elenco', 20000);
    const conti = await s.evaluate(async () => {
      const m = (await import('./modules/segnalazioni/index.js')).default;
      for (let i = 0; i < 40; i += 1) {
        const r = await m.perBarra();
        if (r.numero >= 2) return r.numero;
        await new Promise(x => setTimeout(x, 250));
      }
      return (await m.perBarra()).numero;
    });
    registro.controlla('«Tocca a te» conta 2: quella aperta dalla Riunione e quella passata da Paolo', conti === 2, String(conti));

    registro.controllaConsole(sala.errori);
    registro.controllaConsole(paolo.errori);
    await sala.contesto.close();
    await paolo.contesto.close();
  },
};
