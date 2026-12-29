// Il modulo Segnalazioni (dalla 0.43.0): apertura, passaggio, chiusura,
// riapertura, «Tocca a te» in cima all'app, e il contratto con le due
// funzioni (Azure Functions, decisione di Francesco del 20/11/2026).
//
// Il flow finto qui risponde con le REGOLE VERE delle funzioni
// (funzioni/src/regole.js) su un archivio in memoria: guardia sui doppioni,
// chi apre, chi riapre, «già chiusa», «segnalazione sconosciuta», e dalla
// 0.44.0 le foto una per richiesta, senza limite, dopo il loro passo. Senza un
// server che ricorda, un collaudo di questo modulo
// proverebbe solo che le richieste partono, e il modulo è il primo che LEGGE:
// quello che legge deve essere quello che si è scritto. E con le regole vere,
// app e server si provano insieme.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono, materiale } = require('./aiuto');

// Almeno 16 caratteri: le regole rifiutano un codice più corto.
const TOKEN = 'LLI-SEGN-collaudo-0430';

const CAMPI_ATTESI = [
  'token', 'azione', 'idClient', 'idSegnalazione', 'operatore', 'passaA', 'titolo', 'testo',
  'commessa', 'ambito', 'piano', 'unita', 'parteComune', 'dataIntervento',
  'idDispositivo', 'versioneApp', 'foto',
];
// Dalla 0.44.0: una foto per richiesta, con operatore e data del passo.
const CAMPI_FOTO = [
  'token', 'azione', 'idClient', 'idSegnalazione', 'idPasso', 'operatore', 'dataIntervento',
  'idDispositivo', 'versioneApp', 'foto',
];
const richiesteFoto = (flow, idPasso) => flow.stato.ricevuti
  .map((r, indice) => ({ r, indice }))
  .filter(x => x.r && x.r.azione === 'foto' && (!idPasso || x.r.idPasso === idPasso));

// Il server: le REGOLE VERE delle funzioni (funzioni/src/regole.js) su un
// archivio in memoria (funzioni/src/memoria.js). Fino al 20/11/2026 pomeriggio
// qui c'era una copia delle regole scritta a mano per il collaudo: due copie
// della stessa regola divergono, e la copia rimasta indietro è quella che dice
// verde.
async function serverVero() {
  const base = path.join(__dirname, '..', 'funzioni', 'src');
  const regole = await import(pathToFileURL(path.join(base, 'regole.js')).href);
  const { creaMemoria } = await import(pathToFileURL(path.join(base, 'memoria.js')).href);
  const archivio = creaMemoria();
  // Dalla 0.63.0 (consegna §12) chiude e riapre solo chi supervisiona da un
  // dispositivo registrato: niente più elenco di nomi. Le funzioni vere di
  // identità e accesso, su tabelle in memoria con le persone iniziali; i
  // telefoni di chi chiude e riapre si registrano (`telefono(…, { registra })`),
  // gli altri restano non registrati, come prima.
  const idMod = await import(pathToFileURL(path.join(base, 'identita.js')).href);
  const { creaAccesso } = await import(pathToFileURL(path.join(base, 'accesso.js')).href);
  const { creaTelefoniInMemoria, creaTabellaInMemoria } = await import(pathToFileURL(path.join(base, 'tabelle.js')).href);
  const identita = idMod.creaIdentita({
    personeIniziali: (await import(require('url').pathToFileURL(require('path').join(__dirname, '..', 'funzioni', 'collaudi', 'persone-della-semina.js')).href)).PERSONE_DELLA_SEMINA,
    dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
  });
  const accesso = creaAccesso({ identita, token: TOKEN });
  const s = {
    regole,
    archivio,
    identita,
    interventi: archivio.interventi,
    forza: null,
    letture: 0,
    segnalazione: idSegnalazione => [...archivio.segnalazioni.values()].find(x => x.IdSegnalazione === idSegnalazione),
  };
  s.risposte = (dati, _n, url) => {
    if (url.startsWith('/accesso')) return accesso.gestisci(dati);
    if (url.startsWith('/segnalazioni-elenco')) {
      s.letture += 1;
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    }
    if (s.forza) { const f = s.forza; s.forza = null; return f; }
    return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
  };  return s;
}

async function telefono(browser, app, flow, autore, { conDettatura = 'finta', registra = null } = {}) {
  const t = await nuovoTelefono(browser);
  if (conDettatura === 'finta') {
    await t.contesto.addInitScript(() => {
      window.SpeechRecognition = class {
        start() {
          setTimeout(() => {
            const risultato = [{ transcript: 'perde il sifone sotto il lavello' }];
            risultato.isFinal = true;
            if (this.onresult) this.onresult({ results: [risultato] });
          }, 50);
        }
        stop() { if (this.onend) this.onend(); }
      };
    });
  } else {
    await t.contesto.addInitScript(() => {
      Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true });
      Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined, configurable: true });
    });
  }
  await t.pagina.goto(app.indirizzo + '/index.html');
  await t.pagina.evaluate(({ autore: nome, segn }) => {
    localStorage.setItem('llitalia.app', JSON.stringify({ autore: nome }));
    if (segn) localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
  }, {
    autore,
    segn: { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN },
  });
  // `registra`: l'identità del server. Il telefono chiede la registrazione e
  // si abilita per la persona con quel nome, come fa chi amministra.
  if (registra) {
    const impronta = await t.pagina.evaluate(async n => {
      const a = await import('./core/accesso.js');
      const { idDispositivo } = await import('./core/dispositivo.js');
      await a.chiamaAccesso('chiedi', { nome: n, tipo: 'telefono', idDispositivo: await idDispositivo() });
      return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
    }, `Telefono di ${autore}`);
    const persona = (await registra.elencoPersone()).find(x => x.nome === autore);
    const riga = await registra.dispositivo(impronta);
    await registra.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: persona.id });
    await t.pagina.evaluate(async () => {
      await (await import('./core/accesso.js')).aggiornaAccesso();
      await (await import('./modules/segnalazioni/invio.js')).leggiDestinatari();
    });
  }
  return t;
}

// Schermate del telefono emulato (dalla 0.46.0): servono al ritorno della
// sessione di sviluppo. Stanno in `collaudi/materiale/`, che non va nel repo.
async function schermata(pagina, nome) {
  const cartella = path.join(__dirname, 'materiale', 'schermate0460');
  fs.mkdirSync(cartella, { recursive: true });
  await pagina.screenshot({ path: path.join(cartella, `${nome}.png`), fullPage: true });
}

async function attendiServer(condizione, descrizione, limite = 60000) {
  const fine = Date.now() + limite;
  while (Date.now() < fine) {
    if (condizione()) return true;
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error(`Attesa scaduta (${descrizione})`);
}

module.exports = {
  nome: 'Segnalazioni: apre, passa, chiude, riapre; «Tocca a te» in cima all’app',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const server = await serverVero();
    flow.stato.risposte = server.risposte;
    const telefoni = [];
    const errori = [];

    try {
      registro.titolo('Configurazione col codice: i due indirizzi viaggiano insieme');
      const nuovo = await nuovoTelefono(browser);
      telefoni.push(nuovo);
      await nuovo.pagina.goto(app.indirizzo + '/index.html');
      await nuovo.pagina.evaluate(() => localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Enzo Santovito' })));
      const b64 = t => Buffer.from(t, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const ric = flow.endpoint('segnalazioni-ricevitore');
      const ele = flow.endpoint('segnalazioni-elenco');
      await nuovo.pagina.goto(`${app.indirizzo}/index.html#/segnalazioni/configura?e=${b64(ric)}&t=${b64(TOKEN)}`);
      await nuovo.pagina.waitForSelector('h2');
      registro.controlla('un link senza l’indirizzo dell’elenco si rifiuta',
        (await nuovo.pagina.textContent('h2')).includes('non valida'),
        'configurerebbe un telefono che manda e non vede niente');
      await nuovo.pagina.goto(`${app.indirizzo}/index.html#/segnalazioni/configura?e=${b64(ric)}&t=${b64(TOKEN)}&l=${b64(ele)}`);
      await nuovo.pagina.waitForSelector('#applica');
      await nuovo.pagina.click('#applica');
      const salvate = await nuovo.pagina.evaluate(() => JSON.parse(localStorage.getItem('llitalia.segnalazioni')));
      registro.controlla('col link completo si salvano invio, elenco e codice',
        salvate.endpoint.includes('segnalazioni-ricevitore') && salvate.endpointElenco.includes('segnalazioni-elenco') && salvate.token === TOKEN);
      registro.controlla('e la versione API si corregge su tutti e due',
        /api-version=2024-10-01/.test(salvate.endpoint) && /api-version=2024-10-01/.test(salvate.endpointElenco));
      await nuovo.pagina.goto(`${app.indirizzo}/index.html#/segnalazioni/condividi`);
      await aiuto.attendi(nuovo.pagina, () => Boolean(document.querySelector('#qr svg') || document.querySelector('#qr .avviso')), 'codice da condividere');
      registro.controlla('e da qui si può configurare un altro telefono', (await nuovo.pagina.$$('#qr svg')).length === 1);

      registro.titolo('Home senza niente che tocchi a te: identica a prima');
      // Dalla 0.66.5 al telefono la Home ha solo le tessere: non chiama inCima,
      // quindi non legge l'elenco dal server.
      const lettureHome = server.letture;
      await nuovo.pagina.goto(`${app.indirizzo}/index.html#/home`);
      await nuovo.pagina.waitForSelector('.griglia-moduli');
      await nuovo.pagina.waitForTimeout(1500);
      registro.controlla('al telefono la Home non legge l’elenco delle segnalazioni', server.letture === lettureHome,
        `${lettureHome} → ${server.letture}`);
      registro.controlla('nessuna banda «Tocca a te»', (await nuovo.pagina.$$('#tocca-a-te')).length === 0);
      registro.controlla('la tessera Segnalazioni c’è', (await nuovo.pagina.$$('a.tessera[href="#/segnalazioni"]')).length === 1);
      errori.push(...nuovo.errori);

      registro.titolo('Paolo apre una segnalazione sul 7B di MNG, con una foto, e la passa a Enzo');
      const paolo = await telefono(browser, app, flow, 'Paolo Sanzarello', { registra: server.identita });
      telefoni.push(paolo);
      const p = paolo.pagina;
      await p.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
      await p.waitForSelector('#commessa');
      await p.selectOption('#commessa', 'MNG');
      await p.check('input[name="ambito"][value="Alloggio"]');
      await p.waitForSelector('#unita');
      await p.selectOption('#unita', '7B');
      await p.click('#detta');
      await aiuto.attendi(p, () => document.querySelector('#testo').value.length > 0, 'testo dettato');
      const dettato = await p.$eval('#testo', e => e.value);
      registro.controlla('«Detta» scrive nel campo, e il testo si può correggere', dettato === 'perde il sifone sotto il lavello', dettato);
      await p.fill('#testo', `${dettato}, sentiti gli idraulici`);
      await p.setInputFiles('#galleria', [materiale('foto-cantiere.jpg')]);
      await aiuto.attendi(p, () => document.querySelectorAll('#anteprime img').length === 1, 'anteprima della foto', 60000);
      await p.selectOption('#passa-a', 'Enzo Santovito');
      const prima = server.interventi.length;
      // Dalla 0.46.0 il titolo è obbligatorio, fino a 40 caratteri, sopra il testo.
      const posizioni = await p.evaluate(() => ({
        titolo: document.querySelector('#titolo').getBoundingClientRect().top,
        testo: document.querySelector('#testo').getBoundingClientRect().top,
        massimo: document.querySelector('#titolo').maxLength,
      }));
      registro.controlla('il campo «Titolo» sta sopra il testo, al massimo 40 caratteri',
        posizioni.titolo < posizioni.testo && posizioni.massimo === 40, JSON.stringify(posizioni));
      // Dalla 0.66.7 (tavola 4A, «Sì, tutte le A», Francesco, 15/12/2026;
      // Responsabile App, 16/12/2026: come in Foto) senza titolo «Invia» è
      // spento e la frase lo dice già, senza toccarlo. Sostituisce «si tocca
      // Invia e l'errore dice il titolo».
      await aiuto.attendi(p, () => !document.querySelector('#errore-nuova').classList.contains('nascosto'), 'frase senza titolo');
      await p.waitForTimeout(300);
      registro.controlla('senza titolo «Invia» è spento, non parte, e lo dice',
        (await p.$eval('#invia-segnalazione', b => b.disabled)) && /titolo/i.test(await p.textContent('#errore-nuova')) && server.interventi.length === prima,
        await p.textContent('#errore-nuova'));
      await p.fill('#titolo', 'Sifone del lavello che perde, cucina');
      await aiuto.attendi(p, () => !document.querySelector('#invia-segnalazione').disabled, 'Invia acceso col titolo', 5000);
      await schermata(p, '03-apertura-con-titolo');
      await p.click('#invia-segnalazione');
      await attendiServer(() => server.interventi.length === prima + 2, 'apertura e la sua foto arrivate');
      const apertura = flow.stato.ricevuti.find(r => r && r.azione === 'apertura');
      registro.dice('campi', Object.keys(apertura));
      registro.controlla('ci sono tutti i campi del contratto', CAMPI_ATTESI.every(c => c in apertura),
        CAMPI_ATTESI.filter(c => !(c in apertura)).join(', ') || 'nessuno mancante');
      // Dalla 0.63.0 (§12) il telefono di Paolo è registrato: in più c'è solo la
      // firma del dispositivo.
      const FIRMATO = [...CAMPI_ATTESI, 'firmaDispositivo'];
      registro.controlla('e nessuno in più (oltre alla firma del dispositivo registrato)', Object.keys(apertura).every(c => FIRMATO.includes(c)) && 'firmaDispositivo' in apertura,
        Object.keys(apertura).filter(c => !CAMPI_ATTESI.includes(c)).join(', ') || 'nessuno');
      registro.controlla('luogo dall’anagrafica: alloggio 7B, piano P7',
        apertura.commessa === 'MNG' && apertura.ambito === 'Alloggio' && apertura.unita === '7B' && apertura.piano === 'P7',
        JSON.stringify({ c: apertura.commessa, a: apertura.ambito, u: apertura.unita, p: apertura.piano }));
      registro.controlla('nessuna fase né attività nel payload: le propone il giro delle 20', !('fase' in apertura) && !('attivita' in apertura));
      registro.controlla('dataIntervento è ISO con fuso (il flow ne prende 19 caratteri)',
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/.test(apertura.dataIntervento), apertura.dataIntervento);
      // Dalla 0.44.0 il passo parte senza foto, e la foto è una richiesta sua.
      registro.controlla('l’apertura parte senza foto', Array.isArray(apertura.foto) && apertura.foto.length === 0,
        String((apertura.foto || []).length));
      const [{ r: richiestaFoto, indice: indiceFoto }] = richiesteFoto(flow, apertura.idClient);
      const indiceApertura = flow.stato.ricevuti.indexOf(apertura);
      registro.dice('campi della foto', Object.keys(richiestaFoto));
      registro.controlla('la foto ha esattamente i campi del contratto delle foto',
        CAMPI_FOTO.every(c => c in richiestaFoto) && Object.keys(richiestaFoto).every(c => [...CAMPI_FOTO, 'firmaDispositivo'].includes(c)),
        Object.keys(richiestaFoto).join(','));
      registro.controlla('azione foto, idPasso = idClient dell’apertura, idClient suo',
        richiestaFoto.azione === 'foto' && richiestaFoto.idPasso === apertura.idClient
        && richiestaFoto.idClient !== apertura.idClient && richiestaFoto.idSegnalazione === apertura.idSegnalazione);
      registro.controlla('operatore e data sono quelli del passo',
        richiestaFoto.operatore === apertura.operatore && richiestaFoto.dataIntervento === apertura.dataIntervento,
        `${richiestaFoto.operatore} ${richiestaFoto.dataIntervento}`);
      registro.controlla('e parte dopo il passo', indiceFoto > indiceApertura, `${indiceApertura} → ${indiceFoto}`);
      const foto = richiestaFoto.foto[0];
      const jpeg = Buffer.from(foto.contenutoBase64, 'base64');
      registro.controlla('una foto, JPEG, col nome = il suo idClient intero',
        richiestaFoto.foto.length === 1 && jpeg[0] === 0xFF && jpeg[1] === 0xD8 && foto.nome === richiestaFoto.idClient, foto.nome);
      registro.controlla('ridotta (lato lungo 1600 px): più leggera dell’originale',
        jpeg.length < fs.statSync(materiale('foto-cantiere.jpg')).size, `${jpeg.length} byte`);
      const segP = server.segnalazione(apertura.idSegnalazione);
      registro.controlla('sul server: NumeroFoto 1, un allegato col nome della foto, riga foto col suo passo',
        segP.NumeroFoto === 1 && [...server.archivio.allegati.get(segP.ID).keys()].join() === `${richiestaFoto.idClient}.jpg`
        && server.interventi.at(-1).Azione === 'foto' && server.interventi.at(-1).Testo === apertura.idClient);
      registro.controlla('passaA = Enzo, operatore = Paolo', apertura.passaA === 'Enzo Santovito' && apertura.operatore === 'Paolo Sanzarello');
      registro.controlla('il titolo viaggia in «titolo» e sta nella colonna Titolo; Title resta commessa e luogo',
        apertura.titolo === 'Sifone del lavello che perde, cucina'
        && server.segnalazione(apertura.idSegnalazione).Titolo === 'Sifone del lavello che perde, cucina'
        && /MNG/.test(server.segnalazione(apertura.idSegnalazione).Title || ''),
        JSON.stringify({ t: apertura.titolo, col: server.segnalazione(apertura.idSegnalazione).Titolo, title: server.segnalazione(apertura.idSegnalazione).Title }));
      const idSegnalazione = apertura.idSegnalazione;
      registro.controlla('sul server tocca a Enzo', server.segnalazione(idSegnalazione).ToccaA === 'Enzo Santovito');

      registro.titolo('Enzo apre l’app: al telefono la Home ha solo i moduli, la trova nelle Segnalazioni');
      // Dalla 0.63.0 apre solo un dispositivo registrato col ruolo «apre».
      // Dalla 0.66.5 (Francesco, 15/12) la Home per aree c'è solo da PC: al
      // telefono «Tocca a te» non sta più in Home, sta nell'elenco del modulo.
      const enzo = await telefono(browser, app, flow, 'Enzo Santovito', { registra: server.identita });
      telefoni.push(enzo);
      const e = enzo.pagina;
      await e.goto(`${app.indirizzo}/index.html#/home`);
      await e.waitForSelector('.griglia-moduli', { timeout: 30000 });
      await e.waitForTimeout(500);
      registro.controlla('al telefono la Home non ha «Tocca a te»: solo le tessere dei moduli',
        (await e.$$('#tocca-a-te')).length === 0 && (await e.$$('.home-aree')).length === 0);
      await e.goto(`${app.indirizzo}/index.html#/segnalazioni`);
      await aiuto.attendi(e, () => /aggiornato/.test((document.querySelector('#segn-lettura') || {}).innerText || ''), 'elenco di Enzo letto');
      const rigaEnzo = `a.segn-riga[href$="id=${encodeURIComponent(idSegnalazione)}"]`;
      await e.waitForSelector(rigaEnzo, { timeout: 15000 });
      const testoRiga = await e.$eval(rigaEnzo, x => x.textContent.replace(/\s+/g, ' '));
      registro.controlla('nell’elenco delle Segnalazioni c’è la sua, con alloggio, nel gruppo di MNG', /7B/.test(testoRiga) && await e.$eval(rigaEnzo, x => /MNG/.test((x.closest('section, details, .segn-gruppo') || document.body).textContent)), testoRiga);

      registro.titolo('Enzo fa la sua parte e la passa a Rosario');
      await e.click(rigaEnzo);
      await e.waitForSelector('#segn-azioni');
      // Dalla 0.66.7 (proposta 1A del Designer, 15/12/2026) la storia è aperta
      // all'ingresso e dice «Paolo Sanzarello la apre …»: sostituisce la tendina
      // chiusa della 0.51.1 e le righe «Apertura · Paolo Sanzarello».
      if (!(await e.$eval('#segn-interventi', x => x.open))) await e.click('#segn-interventi > summary');
      await aiuto.attendi(e, () => /la apre/.test(document.querySelector('#segn-storia').innerText), 'storia letta dal server');
      registro.controlla('la storia mostra l’apertura di Paolo', /Paolo Sanzarello la apre/.test(await e.innerText('#segn-storia')));
      const storiaE = await e.innerText('#segn-storia');
      registro.controlla('la foto sta nell’apertura («1 foto»), non in una riga a sé',
        (await e.$$('#segn-storia > li')).length === 1 && /1 foto/.test(storiaE) && !/^\s*Foto\b/m.test(storiaE),
        storiaE.replace(/\s+/g, ' '));
      await e.fill('#a-testo', 'Collegamenti elettrici a posto, deve vedere l’idraulico');
      await e.selectOption('#a-passa', 'Rosario Incarbone');
      // Due foto col passaggio, e il passaggio che al primo tentativo trova il
      // server in errore: le foto devono aspettarlo, non arrivare prima di lui.
      await e.setInputFiles('#a-galleria', [materiale('foto-cantiere.jpg'), materiale('foto-cantiere.jpg')]);
      await aiuto.attendi(e, () => document.querySelectorAll('#a-anteprime img').length === 2, 'anteprime delle due foto', 60000);
      server.forza = { stato: 500, corpo: { esito: 'errore_scrittura_segnalazione' } };
      const primaE = server.interventi.length;
      const richiestePrimaE = flow.stato.ricevuti.length;
      await e.click('#passa');
      // Dopo «Passa» l'app torna da sola all'elenco: si aspetta che ci sia
      // arrivata e l'abbia disegnato, altrimenti il ritorno arriva DOPO la
      // navigazione del collaudo e la sovrascrive.
      await e.waitForFunction(() => location.hash === '#/segnalazioni');
      await e.waitForSelector('#aggiorna', { timeout: 15000 });
      await e.goto(`${app.indirizzo}/index.html#/home`);
      try {
        await e.waitForSelector('.griglia-moduli', { timeout: 15000 });
      } catch (errore) {
        registro.dice('DIAGNOSI url', e.url());
        registro.dice('DIAGNOSI vista', (await e.evaluate(() => document.body.innerText)).slice(0, 400));
        registro.dice('DIAGNOSI errori', enzo.errori.join(' | ').slice(0, 600));
        throw errore;
      }
      // Dalla 0.66.5 al telefono «Tocca a te» non è in Home: si guarda l'elenco
      // «tocca a me» del modulo, che si disegna dal telefono senza il server.
      await e.goto(`${app.indirizzo}/index.html#/segnalazioni/cantiere?c=&tocca=me`);
      await e.waitForSelector('#pc-gruppi, #segn-nessuna', { timeout: 15000 });
      await e.waitForTimeout(300);
      registro.controlla('dal suo «tocca a me» sparisce subito, anche prima che il server risponda',
        (await e.$$(rigaEnzo)).length === 0);
      await attendiServer(() => server.interventi.length === primaE + 3, 'passaggio e due foto arrivati', 90000);
      const passaggio = server.interventi.slice(primaE).find(i => i.Azione === 'passaggio');
      registro.controlla('al server arriva un passaggio a Rosario, sulla stessa segnalazione',
        Boolean(passaggio) && passaggio.PassaA === 'Rosario Incarbone' && passaggio.IdSegnalazione === idSegnalazione);
      const dopoE = flow.stato.ricevuti.slice(richiestePrimaE).map((x, n) => ({ x, n }));
      const tentativiPassaggio = dopoE.filter(({ x }) => x && x.azione === 'passaggio');
      const fotoE = dopoE.filter(({ x }) => x && x.azione === 'foto');
      registro.dice('ordine delle richieste', dopoE.map(({ x }) => x && x.azione).join(' → '));
      registro.controlla('il passaggio è partito due volte (la prima il server era in errore)', tentativiPassaggio.length === 2,
        String(tentativiPassaggio.length));
      registro.controlla('nessuna foto è partita prima che il passaggio arrivasse',
        fotoE.length === 2 && fotoE.every(({ n }) => n > tentativiPassaggio.at(-1).n),
        fotoE.map(({ n }) => n).join(','));
      registro.controlla('le due foto hanno il passaggio come passo, e operatore e data sue',
        fotoE.every(({ x }) => x.idPasso === tentativiPassaggio[0].x.idClient && x.operatore === 'Enzo Santovito'
          && x.dataIntervento === tentativiPassaggio[0].x.dataIntervento));
      registro.controlla('sul server la segnalazione ha 3 foto, e ToccaA, UltimoOperatore restano del passaggio',
        server.segnalazione(idSegnalazione).NumeroFoto === 3 && server.segnalazione(idSegnalazione).ToccaA === 'Rosario Incarbone'
        && server.segnalazione(idSegnalazione).UltimoOperatore === 'Enzo Santovito');
      registro.controlla('Enzo, che è fra i cinque, vede «Nuova segnalazione»',
        await (async () => { await e.goto(`${app.indirizzo}/index.html#/segnalazioni`); await e.waitForSelector('#aggiorna'); return (await e.$$('#nuova')).length === 1; })());

      // Dalla 0.63.0 (consegna §8) chiude solo chi supervisiona: Rosario non ha
      // «Risolto, chiudi». Dalla 0.66.5 un solo «Passa»: Rosario sceglie Paolo
      // fra i responsabili in cima all'elenco, e chiude Paolo.
      registro.titolo('Rosario: «Passa» a Paolo, che chiude; Rosario non può riaprire');
      const rosario = await telefono(browser, app, flow, 'Rosario Incarbone', { registra: server.identita });
      telefoni.push(rosario);
      const r = rosario.pagina;
      await r.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${idSegnalazione}`);
      await r.waitForSelector('#segn-azioni, h2');
      if ((await r.$$('#segn-azioni')).length === 0) {
        // L'elenco non era ancora sul telefono: si legge dalla tessera, poi si torna.
        await r.goto(`${app.indirizzo}/index.html#/segnalazioni`);
        await aiuto.attendi(r, () => /aggiornato/.test((document.querySelector('#segn-lettura') || {}).innerText || ''), 'elenco letto');
        await r.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${idSegnalazione}`);
      }
      await r.waitForSelector('#segn-azioni');
      registro.controlla('Rosario non ha «Risolto, chiudi», ha solo «Passa»',
        (await r.$$('#chiudi')).length === 0 && (await r.$$('#finito')).length === 0 && /Passa/.test(await r.innerText('#passa')));
      await r.fill('#a-testo', 'Sifone sostituito');
      const primaR = server.interventi.length;
      await r.selectOption('#a-passa', 'Paolo Sanzarello');
      await r.click('#passa');
      await attendiServer(() => server.interventi.length === primaR + 1, 'passaggio a Paolo arrivato', 30000);
      registro.controlla('al server arriva un passaggio a Paolo, la segnalazione resta aperta',
        server.interventi.at(-1).Azione === 'passaggio' && server.interventi.at(-1).PassaA === 'Paolo Sanzarello'
        && server.segnalazione(idSegnalazione).Stato !== 'Chiusa');
      await p.goto(`${app.indirizzo}/index.html#/segnalazioni`);
      await aiuto.attendi(p, () => /aggiornato/.test((document.querySelector('#segn-lettura') || {}).innerText || ''), 'elenco di Paolo prima della chiusura');
      await p.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${idSegnalazione}`);
      await p.waitForSelector('#chiudi');
      const primaChiusura = server.interventi.length;
      await p.click('#chiudi');
      await attendiServer(() => server.interventi.length === primaChiusura + 1, 'chiusura arrivata');
      registro.controlla('sul server è chiusa, chiusa da Paolo, e non tocca più a nessuno',
        server.segnalazione(idSegnalazione).Stato === 'Chiusa'
        && server.segnalazione(idSegnalazione).ChiusaDa === 'Paolo Sanzarello'
        && !server.segnalazione(idSegnalazione).ToccaA);
      await r.goto(`${app.indirizzo}/index.html#/segnalazioni`);
      await aiuto.attendi(r, () => /aggiornato/.test((document.querySelector('#segn-lettura') || {}).innerText || ''), 'elenco riletto');
      await r.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${idSegnalazione}`);
      await r.waitForSelector('#segn-stato');
      // Dalla 0.63.0 la scheda di Rosario si rilegge dopo la chiusura di Paolo: si aspetta.
      await aiuto.attendi(r, () => /Chiusa/.test(document.querySelector('#segn-stato').innerText), 'scheda di Rosario chiusa', 15000).catch(() => {});
      registro.controlla('Rosario la vede chiusa e senza «Riapri»',
        /Chiusa/.test(await r.innerText('#segn-stato')) && (await r.$$('#segn-riapri')).length === 0,
        `stato «${await r.innerText('#segn-stato')}» · riapri ${(await r.$$('#segn-riapri')).length}`);

      registro.titolo('Paolo la riapre e la ripassa a Rosario');
      await p.goto(`${app.indirizzo}/index.html#/segnalazioni`);
      await aiuto.attendi(p, () => /aggiornato/.test((document.querySelector('#segn-lettura') || {}).innerText || ''), 'elenco di Paolo');
      await p.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${idSegnalazione}`);
      await p.waitForSelector('#segn-riapri');
      await p.click('#riapri');
      registro.controlla('senza un perché non si riapre', !(await p.$eval('#errore-riapri', x => x.classList.contains('nascosto'))));
      await p.fill('#r-testo', 'Il cliente dice che perde ancora');
      await p.selectOption('#r-passa', 'Rosario Incarbone');
      const primaP = server.interventi.length;
      await p.click('#riapri');
      await attendiServer(() => server.interventi.length === primaP + 1, 'riapertura arrivata');
      registro.controlla('sul server è di nuovo aperta, e tocca a Rosario',
        server.segnalazione(idSegnalazione).Stato === 'Aperta' && server.segnalazione(idSegnalazione).ToccaA === 'Rosario Incarbone');

      registro.titolo('Chi non è fra gli otto non apre');
      const giovanni = await telefono(browser, app, flow, 'Giovanni Lippolis');
      telefoni.push(giovanni);
      await giovanni.pagina.goto(`${app.indirizzo}/index.html#/segnalazioni`);
      await giovanni.pagina.waitForSelector('#aggiorna');
      registro.controlla('nessun «Nuova segnalazione» per Giovanni', (await giovanni.pagina.$$('#nuova')).length === 0);
      await giovanni.pagina.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
      await giovanni.pagina.waitForSelector('h2');
      // Dalla 0.63.0 nessun elenco di nomi: Giovanni, non registrato, legge
      // che le segnalazioni si aprono da un dispositivo registrato (collaudo 77).
      registro.controlla('e la pagina dice di registrare il telefono, con «Apri le impostazioni», senza nomi',
        await (async () => { const b = await giovanni.pagina.innerText('body'); return b.includes('Per aprire segnalazioni, registra questo telefono.') && b.includes('Apri le impostazioni') && !/le aprono Paolo/i.test(b); })());

      // Correzione di Francesco del 20/11/2026 (0.43.1): «No le segnalazioni
      // devo poterle aprire anche io» e «Aggiungi anche Florin e Roberto
      // Borinschi a quelli che possono aprire segnalazioni». Fino alla 0.43.0
      // niente pulsante per loro, e il server avrebbe risposto 403.
      registro.titolo('Florin e Roberto: il pulsante c’è');
      for (const nome of ['Florin Zaharia', 'Roberto Borinschi']) {
        const t = await telefono(browser, app, flow, nome, { registra: server.identita });
        telefoni.push(t);
        await t.pagina.goto(`${app.indirizzo}/index.html#/segnalazioni`);
        await t.pagina.waitForSelector('#aggiorna');
        registro.controlla(`«Nuova segnalazione» c’è per ${nome}`, (await t.pagina.$$('#nuova')).length === 1);
      }

      registro.titolo('Francesco apre: il pulsante c’è e il server accetta');
      const francesco = await telefono(browser, app, flow, 'Francesco Lando', { registra: server.identita });
      telefoni.push(francesco);
      const f = francesco.pagina;
      await f.goto(`${app.indirizzo}/index.html#/segnalazioni`);
      await f.waitForSelector('#aggiorna');
      registro.controlla('«Nuova segnalazione» c’è per Francesco', (await f.$$('#nuova')).length === 1);
      await f.click('#nuova');
      await f.waitForSelector('#commessa');
      // Dalla 0.44.0 (master 202611202113) SNZ2.1 e MRS hanno l'anagrafica:
      // alloggio e piano dal menù, non più scritti a parole.
      await f.selectOption('#commessa', 'MRS');
      await f.check('input[name="ambito"][value="Alloggio"]');
      await f.waitForSelector('#unita');
      const unitaMRS = await f.$$eval('#unita option', o => o.filter(x => x.value).map(x => `${x.value}|${x.dataset.piano}`));
      registro.controlla('MRS · alloggio: menù con 65 alloggi, piano dalla mappa (2.10B → P10), niente testo libero',
        unitaMRS.length === 65 && unitaMRS.includes('2.10B|P10') && unitaMRS.includes('3.0C|P0')
        && (await f.$$('#dove-testo')).length === 0, `${unitaMRS.length} voci`);
      await f.selectOption('#commessa', 'SNZ2.1');
      await f.check('input[name="ambito"][value="Parte comune"]');
      await f.waitForSelector('#piano');
      const pianiSNZ21 = await f.$$eval('#piano option', o => o.map(x => x.value));
      registro.controlla('SNZ2.1 · parti comuni: piano dal menù (P-1…P11 e Tetto), senza palazzina',
        pianiSNZ21.join(',') === ',P-1,P0,P1,P2,P3,P4,P5,P6,P7,P8,P9,P10,P11,Tetto'
        && (await f.$$('#scala')).length === 0 && (await f.$$('#dove-testo')).length === 0, pianiSNZ21.join(' '));
      await f.check('input[name="ambito"][value="Alloggio"]');
      await f.waitForSelector('#unita');
      registro.controlla('SNZ2.1 · alloggio: 52 alloggi',
        (await f.$$eval('#unita option', o => o.filter(x => x.value).length)) === 52);
      await f.selectOption('#commessa', 'MNG');
      await f.check('input[name="ambito"][value="Alloggio"]');
      await f.waitForSelector('#unita');
      await f.selectOption('#unita', '7B');
      await f.fill('#titolo', 'Maniglia porta finestra');
      await f.fill('#testo', 'Maniglia della porta finestra da registrare');
      const primaF = server.interventi.length;
      await f.click('#invia-segnalazione');
      await attendiServer(() => server.interventi.length === primaF + 1, 'apertura di Francesco arrivata');
      const aperturaF = server.interventi[server.interventi.length - 1];
      registro.controlla('sul server c’è l’apertura di Francesco, e la tiene lui',
        aperturaF.Azione === 'apertura' && aperturaF.Operatore === 'Francesco Lando'
        && server.segnalazione(aperturaF.IdSegnalazione).ToccaA === 'Francesco Lando',
        JSON.stringify({ a: aperturaF.Azione, o: aperturaF.Operatore }));
      registro.controlla('nessun rifiuto in coda', (await f.$$('#segn-rifiutati')).length === 0);
      // Chi apre sta scritto in due posti: nell'app, per non mostrare un
      // pulsante che porta a un rifiuto, e nelle funzioni, dove è la regola.
      // Una correzione fatta in un posto solo deve dare rosso. Chi riapre e
      // chiude non ha più un elenco di nomi (0.63.0, consegna §12): né l'app
      // né le funzioni devono averlo.
      const nellApp = await f.evaluate(async () => {
        const m = await import('./modules/segnalazioni/impostazioni.js');
        return { aprono: m.POSSONO_APRIRE, coordinano: m.COORDINANO };
      });
      registro.controlla('né l\'app né le funzioni hanno un elenco di chi apre o di chi coordina (0.63.0)',
        nellApp.aprono === undefined && server.regole.POSSONO_APRIRE === undefined
        && nellApp.coordinano === undefined && server.regole.COORDINANO === undefined,
        JSON.stringify(nellApp.aprono));

      registro.titolo('Foto senza limite (12); senza «Detta» resta la tastiera');
      const domenico = await telefono(browser, app, flow, 'Domenico Caminiti', { conDettatura: 'assente', registra: server.identita });
      telefoni.push(domenico);
      const d = domenico.pagina;
      await d.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
      await d.waitForSelector('#commessa');
      registro.controlla('senza riconoscimento vocale il pulsante sparisce e lo si dice',
        await d.$eval('#detta', x => x.classList.contains('nascosto'))
        && /microfono della tastiera/.test(await d.innerText('#avviso-detta')));
      registro.controlla('l’etichetta delle foto non parla più di un massimo',
        !/al massimo/i.test(await d.innerText('#form-nuova')));
      const dodici = Array(12).fill(materiale('foto-cantiere.jpg'));
      await d.setInputFiles('#galleria', dodici);
      await aiuto.attendi(d, () => document.querySelectorAll('#anteprime img').length === 12, 'dodici anteprime', 180000);
      registro.controlla('entrano tutte e 12, senza avvisi',
        (await d.$$eval('#anteprime img', x => x.length)) === 12 && await d.$eval('#avviso-foto', x => x.classList.contains('nascosto')));

      registro.titolo('Parte comune su TN1 con 12 foto, e senza rete resta in coda');
      await d.selectOption('#commessa', 'TN1');
      await d.check('input[name="ambito"][value="Parte comune"]');
      await d.waitForSelector('#piano');
      await d.selectOption('#scala', '4');
      await d.selectOption('#piano', 'P0');
      await d.fill('#titolo', 'Portone scala 4 non si chiude');
      await d.fill('#testo', 'Portone della scala che non si chiude');
      await flow.sospendi();
      const primaD = server.interventi.length;
      await d.click('#invia-segnalazione');
      await d.waitForSelector('#segn-coda');
      const codaD = await d.innerText('#segn-coda');
      registro.dice('coda', codaD.replace(/\s+/g, ' '));
      registro.controlla('senza rete la segnalazione resta «Da inviare»', /Apertura/.test(codaD));
      registro.controlla('e le 12 foto stanno in una riga sola, «Foto dell’apertura · TN1 · 12 foto»',
        (await d.$$('#segn-coda .segn-foto-coda')).length === 1 && /Foto dell'apertura · TN1/.test(codaD)
        && (await d.$eval('#segn-coda .segn-foto-coda .segn-quante', x => x.textContent)) === '12');
      const elementiD = await d.evaluate(async () => (await import('./modules/segnalazioni/coda.js')).elenca());
      registro.controlla('in coda 13 elementi: il passo senza foto e 12 foto da una ciascuna',
        elementiD.length === 13 && elementiD.filter(x => x.azione === 'foto').length === 12
        && elementiD.find(x => x.azione === 'apertura').foto.length === 0
        && elementiD.filter(x => x.azione === 'foto').every(x => x.foto.length === 1),
        `${elementiD.length} elementi`);
      await d.goto(`${app.indirizzo}/index.html#/informazioni`);
      await aiuto.attendi(d, () => /Foto in coda/i.test(document.body.innerText), 'numeri del modulo');
      const infoD = await d.innerText('body');
      registro.controlla('Informazioni: «Foto in coda 12», e oggi «1 passaggi fatti … 12 foto» (0.73.0: «passaggi», non «passi»)',
        /Foto in coda\s*12/i.test(infoD) && /1 passaggi fatti, 0 arrivati · 12 foto, 0 arrivate/i.test(infoD),
        (infoD.match(/FOTO IN CODA[^\n]*\n?[^\n]*/i) || [''])[0] + ' | ' + (infoD.match(/[^\n]*passaggi fatti[^\n]*/i) || [''])[0]);
      await flow.riprendi();
      await attendiServer(() => server.interventi.length === primaD + 13, 'apertura e 12 foto partite al ritorno della rete', 180000);
      const comune = server.interventi.slice(primaD).find(i => i.Azione === 'apertura');
      const segComune = server.segnalazione(comune.IdSegnalazione);
      registro.controlla('arriva con «Lotto 4 · Piano terra», piano P0, nessuna unità, nessuna foto nel passo',
        segComune.Ambito === 'Parte comune' && segComune.ParteComune === 'Lotto 4 · Piano terra'
        && segComune.Piano === 'P0' && segComune.Unita === '' && comune.NumeroFoto === 0,
        JSON.stringify({ a: segComune.Ambito, pc: segComune.ParteComune, p: segComune.Piano, u: segComune.Unita }));
      registro.controlla('sul server 12 foto: NumeroFoto 12, 12 allegati diversi, 12 righe foto col passo dell’apertura',
        segComune.NumeroFoto === 12 && server.archivio.allegati.get(segComune.ID).size === 12
        && server.interventi.slice(primaD).filter(i => i.Azione === 'foto' && i.Testo === comune.IdClient).length === 12,
        `${segComune.NumeroFoto} · ${server.archivio.allegati.get(segComune.ID).size}`);
      registro.controlla('chi apre senza scegliere un nome la tiene lui', segComune.ToccaA === 'Domenico Caminiti');
      await d.goto(`${app.indirizzo}/index.html#/segnalazioni`);
      await d.waitForSelector('#aggiorna');
      await d.waitForTimeout(500);
      const rimasti = await d.evaluate(async () => (await import('./modules/segnalazioni/coda.js')).elenca());
      registro.controlla('sul telefono le foto arrivate non restano: resta solo il passo',
        rimasti.filter(x => x.azione === 'foto').length === 0 && (await d.$$('#segn-coda')).length === 0, `${rimasti.length} elementi`);

      registro.titolo('Un rifiuto definitivo non si ritenta all’infinito');
      server.forza = { stato: 409, corpo: { esito: 'gia_chiusa' } };
      await d.goto(`${app.indirizzo}/index.html#/segnalazioni`);
      await aiuto.attendi(d, () => /aggiornato/.test((document.querySelector('#segn-lettura') || {}).innerText || ''), 'elenco di Domenico');
      await d.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${comune.IdSegnalazione}`);
      await d.waitForSelector('#segn-azioni');
      // Con una foto. Decisione di Francesco del 20/11/2026 («Sì, i consigli»): con
      // «già chiusa» la segnalazione esiste, e la foto di chi ha lavorato si manda
      // lo stesso; fino a questa correzione restava fra i «Non registrati».
      await d.setInputFiles('#a-galleria', [materiale('foto-cantiere.jpg')]);
      await aiuto.attendi(d, () => document.querySelectorAll('#a-anteprime img').length === 1, 'anteprima della foto della chiusura', 60000);
      const richiestePrimaRifiuto = flow.stato.ricevuti.length;
      const fotoPrimaRifiuto = server.segnalazione(comune.IdSegnalazione).NumeroFoto;
      // Dalla 0.63.0 Domenico non chiude: non supervisiona (consegna §8). È
      // registrato, perché apre (chi non è registrato non apre più); il rifiuto
      // si prova su «Passa».
      registro.controlla('Domenico, registrato senza Supervisiona, non ha «Risolto, chiudi»',
        (await d.$$('#chiudi')).length === 0);
      await d.selectOption('#a-passa', 'Paolo Sanzarello');
      await d.click('#passa');
      await d.waitForSelector('#segn-rifiutati', { timeout: 60000 });
      // Con un guasto la foto non arriva: l'attesa scade e lo dicono i controlli qui sotto,
      // invece di fermare il collaudo.
      await attendiServer(() => server.interventi.at(-1).Azione === 'foto' && server.segnalazione(comune.IdSegnalazione).NumeroFoto === fotoPrimaRifiuto + 1,
        'la foto della chiusura rifiutata arrivata', 20000).catch(() => {});
      await d.goto(`${app.indirizzo}/index.html#/home`);
      await d.waitForSelector('.griglia-moduli');
      await d.goto(`${app.indirizzo}/index.html#/segnalazioni`);
      await d.waitForSelector('#segn-rifiutati');
      // Dalla 0.63.1 «Non accettati» è una riga chiusa che si apre al tocco (S4).
      await d.click('#segn-rifiutati > summary');
      const rifiutati = await d.innerText('#segn-rifiutati');
      const dopoRifiuto = flow.stato.ricevuti.slice(richiestePrimaRifiuto).filter(x => x && x.azione);
      const chiusuraRifiutata = dopoRifiuto.find(x => x.azione === 'passaggio');
      registro.controlla('il passo va fra i «Non registrati», con la frase giusta, e non in errore',
        /la segnalazione era già chiusa/.test(rifiutati) && (await d.$$('#segn-coda .badge-errore')).length === 0);
      registro.controlla('«già chiusa»: la segnalazione esiste, e la foto del passo parte lo stesso, dopo il passo, col suo idPasso',
        dopoRifiuto.map(x => x.azione).join(',') === 'passaggio,foto' && dopoRifiuto[1].idPasso === chiusuraRifiutata.idClient
        && server.interventi.at(-1).Testo === chiusuraRifiutata.idClient, dopoRifiuto.map(x => x.azione).join(' → '));
      registro.controlla('fra i «Non registrati» resta solo il passo, non la foto',
        (await d.$$('#segn-rifiutati li')).length === 1 && !/Foto non mandata/.test(rifiutati), rifiutati.replace(/\s+/g, ' '));
      // Dalla 0.66.7 (proposta 2A) «Ho capito, togli» è «Togli la riga», e la
      // riga va via allo scadere dei 5 secondi dell'«Annulla».
      await d.click('[data-togli]');
      await aiuto.attendi(d, () => !document.querySelector('#segn-rifiutati'), 'riga tolta dopo i 5 secondi', 10000).catch(() => {});
      registro.controlla('«Togli la riga» lo toglie', (await d.$$('#segn-rifiutati')).length === 0);

      registro.titolo('Foto in errore e rifiutate: una riga per passo, non una per foto (rilievo del revisore)');
      const righe = await d.evaluate(async () => {
        const m = await import('./modules/segnalazioni/index.js');
        const base = { idSegnalazione: 'seg-x', commessa: 'MNG', azionePasso: 'passaggio', idPasso: 'passo-0000001', autore: 'Enzo Santovito' };
        const passo = { ...base, id: 'passo-0000001', azione: 'passaggio', passaA: 'Rosario Incarbone', stato: 'errore', ultimoErrore: 'Errore del server: 500', foto: [] };
        const { MESSAGGIO_ATTESA_PASSO } = await import('./modules/segnalazioni/invio.js');
        // 12 foto che aspettano il passo, parte già segnate in errore dal motore e parte ancora in coda,
        // e 3 con un errore vero.
        const foto = Array.from({ length: 12 }, (_, i) => ({ ...base, id: `foto-${String(i).padStart(7, '0')}`, azione: 'foto', stato: i < 7 ? 'errore' : 'in_coda', ultimoErrore: i < 7 ? MESSAGGIO_ATTESA_PASSO : '', foto: [] }));
        const guaste = Array.from({ length: 3 }, (_, i) => ({ ...base, id: `guasta-${String(i).padStart(6, '0')}`, azione: 'foto', stato: 'errore', ultimoErrore: 'Errore del server: 500', foto: [] }));
        const html = m.righeCoda([passo, ...foto, ...guaste]).join('');
        const rif = m.righeRifiutati(foto.slice(0, 3).map(f => ({ ...f, stato: 'inviata', esitoServer: 'passo_non_registrato' }))).join('');
        const div = document.createElement('div');
        div.innerHTML = `<ul>${html}</ul>`;
        const div2 = document.createElement('div');
        div2.innerHTML = `<ul>${rif}</ul>`;
        const righeFoto = [...div.querySelectorAll('.segn-foto-coda')];
        return {
          righe: div.querySelectorAll('li').length,
          quante: righeFoto.map(r => r.querySelector('.segn-quante').textContent).join(','),
          riprovaAttesa: righeFoto[0].querySelectorAll('[data-riprova]').length,
          testoAttesa: righeFoto[0].innerText,
          riprovaGuaste: righeFoto[1].querySelector('[data-riprova]').dataset.riprova.split(',').length,
          rifiutate: div2.querySelectorAll('li').length,
          togli: div2.querySelector('[data-togli]').dataset.togli.split(',').length,
        };
      });
      registro.controlla('passo in errore, 12 foto in attesa (7 segnate in errore, 5 in coda) e 3 con un errore vero: 3 righe',
        righe.righe === 3 && righe.quante === '12,3', JSON.stringify(righe));
      registro.controlla('le 12 in attesa dicono «Si invia appena c’è rete» e non hanno «Riprova»; le 3 guaste hanno un «Riprova» per 3',
        righe.riprovaAttesa === 0 && /Si invia appena c’è rete/.test(righe.testoAttesa) && !/In coda/.test(righe.testoAttesa) && !/Errore/.test(righe.testoAttesa) && righe.riprovaGuaste === 3);
      registro.controlla('3 foto rifiutate dello stesso passo: una riga, e «togli» le toglie tutte e 3',
        righe.rifiutate === 1 && righe.togli === 3);

      registro.titolo('«Ho capito, togli» su un’apertura rifiutata si porta dietro le sue foto ancora in coda');
      // Un'apertura rifiutata («nome non ammesso»): la segnalazione non esiste, e le
      // sue foto non devono partire nemmeno dopo che il passo è stato tolto.
      await d.context().setOffline(true);
      const idRifiutato = await d.evaluate(async () => {
        const m = await import('./modules/segnalazioni/coda.js');
        const ora = Date.now();
        const comune = { idSegnalazione: crypto.randomUUID(), autore: 'Domenico Caminiti', commessa: 'TN1', dataIntervento: '2026-11-21T10:00:00+01:00', tentativi: 0, ultimoErrore: '', idRiga: null, creatoIl: ora, accodatoIl: ora };
        const passo = { ...comune, id: crypto.randomUUID(), azione: 'apertura', passaA: '', testo: 'mai registrata', ambito: 'Alloggio', piano: 'P3', unita: '431', parteComune: '', foto: [], stato: 'inviata', esitoServer: 'operatore_non_ammesso', inviatoIl: ora };
        await m.aggiorna(passo);
        const jpeg = new Blob([new Uint8Array([0xFF, 0xD8, 0xFF, 0xD9])], { type: 'image/jpeg' });
        for (let i = 0; i < 2; i += 1) {
          await m.aggiorna({ ...comune, id: crypto.randomUUID(), azione: 'foto', idPasso: passo.id, azionePasso: 'apertura', foto: [jpeg], stato: 'in_coda', esitoServer: '', inviatoIl: null, creatoIl: ora + i + 1 });
        }
        // Una seconda apertura rifiutata, con una foto, che nessuno toglie: al
        // ritorno della rete è il motore a non farla partire.
        const altra = { ...comune, idSegnalazione: crypto.randomUUID(), id: crypto.randomUUID(), azione: 'apertura', passaA: '', testo: 'nemmeno questa', ambito: 'Alloggio', piano: 'P3', unita: '431', parteComune: '', foto: [], stato: 'inviata', esitoServer: 'operatore_non_ammesso', inviatoIl: ora };
        await m.aggiorna(altra);
        await m.aggiorna({ ...comune, idSegnalazione: altra.idSegnalazione, id: crypto.randomUUID(), azione: 'foto', idPasso: altra.id, azionePasso: 'apertura', foto: [jpeg], stato: 'in_coda', esitoServer: '', inviatoIl: null, creatoIl: ora + 5 });
        window.aperturaNonTolta = altra.id;
        return passo.id;
      });
      const richiestePrimaTogli = flow.stato.ricevuti.length;
      // Un goto allo stesso indirizzo non ridisegna (trappola 6): si passa dalla home.
      await d.goto(`${app.indirizzo}/index.html#/home`);
      await d.waitForSelector('.griglia-moduli');
      await d.goto(`${app.indirizzo}/index.html#/segnalazioni`);
      await d.waitForSelector('#segn-rifiutati');
      if (!(await d.$eval('#segn-rifiutati', x => x.open))) await d.click('#segn-rifiutati > summary');
      await d.click(`[data-togli="${idRifiutato}"]`);
      // I 5 secondi dell'«Annulla» (0.66.7).
      await d.waitForTimeout(5800);
      const dopoTogli = await d.evaluate(async idP => (await import('./modules/segnalazioni/coda.js')).elenca()
        .then(e => e.filter(x => x.id === idP || x.idPasso === idP).map(x => `${x.azione}:${x.stato}:${x.esitoServer}`)), idRifiutato);
      registro.controlla('il passo è tolto, le sue 2 foto passano fra i «Non registrati» e non in coda',
        dopoTogli.join(',') === 'foto:inviata:passo_non_registrato,foto:inviata:passo_non_registrato', dopoTogli.join(' '));
      await d.context().setOffline(false);
      await d.evaluate(() => window.dispatchEvent(new Event('online')));
      await d.waitForTimeout(1500);
      registro.controlla('e tornata la rete non parte nessuna foto', flow.stato.ricevuti.slice(richiestePrimaTogli).filter(x => x && x.azione === 'foto').length === 0);
      const nonTolta = await d.evaluate(async () => (await import('./modules/segnalazioni/coda.js')).elenca()
        .then(e => e.filter(x => x.idPasso === window.aperturaNonTolta).map(x => `${x.stato}:${x.esitoServer}`)));
      registro.controlla('l’altra apertura rifiutata, non tolta: la sua foto la ferma il motore, fra i «Non registrati»',
        nonTolta.join(',') === 'inviata:passo_non_registrato', nonTolta.join(' '));
      // In «Non accettati»: l'apertura non tolta, con la sua foto detta nella sua
      // riga, e le 2 foto della prima. Fino alla 0.66.6 le righe erano tre (la
      // foto dell'apertura aveva una riga sua); dalla 0.66.7 (proposta 2A, una
      // riga per passo) sono due.
      await aiuto.attendi(d, () => document.querySelectorAll('#segn-rifiutati li').length === 2, 'due righe fra i non accettati', 20000);
      registro.controlla('l’apertura non tolta dice nella sua riga la foto che non parte',
        /Con il passaggio non parte 1 foto\./.test(await d.innerText('#segn-rifiutati')), (await d.innerText('#segn-rifiutati')).replace(/\s+/g, ' '));
      for (let i = 0; i < 2; i += 1) {
        await d.click('#segn-rifiutati [data-togli]');
        await d.waitForTimeout(300);
      }
      await aiuto.attendi(d, () => !document.querySelector('#segn-rifiutati'), '«Non accettati» vuoto dopo i 5 secondi', 10000).catch(() => {});

      registro.titolo('Un passo rimasto in coda da una 0.43.x parte con le sue foto dentro, come allora');
      const idVecchio = await d.evaluate(async idSeg => {
        const m = await import('./modules/segnalazioni/coda.js');
        const jpeg = new Blob([new Uint8Array([0xFF, 0xD8, 0xFF, 0xD9])], { type: 'image/jpeg' });
        const ora = Date.now();
        const record = {
          id: crypto.randomUUID(), idSegnalazione: idSeg, azione: 'passaggio', autore: 'Domenico Caminiti',
          passaA: 'Paolo Sanzarello', testo: 'dalla 0.43.1', commessa: 'TN1', ambito: '', piano: '', unita: '', parteComune: '',
          foto: [jpeg, jpeg], dataIntervento: '2026-11-20T21:00:00+01:00', stato: 'in_coda', creatoIl: ora, accodatoIl: ora,
          tentativi: 0, ultimoErrore: '', inviatoIl: null, idRiga: null, esitoServer: '',
        };
        await m.aggiorna(record);
        return record.id;
      }, comune.IdSegnalazione);
      const primaV = server.interventi.length;
      await d.reload();
      await d.goto(`${app.indirizzo}/index.html#/segnalazioni`);
      await attendiServer(() => server.interventi.length === primaV + 1, 'passo della 0.43.x arrivato', 60000);
      const vecchio = flow.stato.ricevuti.filter(x => x && x.idClient === idVecchio).at(-1);
      // 12 dell'apertura, 1 della chiusura rifiutata con «già chiusa», e queste 2.
      registro.controlla('2 foto dentro il passo, coi nomi «idClient8-1» e «-2», e il server le accetta (NumeroFoto 15)',
        vecchio.foto.length === 2 && vecchio.foto[0].nome === `${idVecchio.slice(0, 8)}-1` && vecchio.foto[1].nome === `${idVecchio.slice(0, 8)}-2`
        && server.segnalazione(comune.IdSegnalazione).NumeroFoto === 15,
        `${vecchio.foto.map(x => x.nome).join(',')} · NumeroFoto ${server.segnalazione(comune.IdSegnalazione).NumeroFoto}`);

      // ===================================================================
      // Dalla 0.46.0 (specifica §4 e §6): prima il cantiere, poi l'elenco per
      // titolo, coi due filtri. Una segnalazione aperta da una 0.45.0, senza
      // titolo, entra dalle regole vere come la manderebbe quell'app.
      registro.titolo('P15: elenco unico coi quattro filtri anche al telefono');
      const vecchiaApp = await server.regole.riceviPasso({
        token: TOKEN, azione: 'apertura', idClient: '0b1c2d3e-0000-4000-8000-000000000045', idSegnalazione: '0b1c2d3e-0000-4000-8000-000000000046',
        operatore: 'Paolo Sanzarello', passaA: 'Francesco Lando',
        testo: 'Infiltrazione dal terrazzo condominiale sopra il vano scala, da verificare con la pioggia',
        commessa: 'MNG', ambito: 'Parte comune', piano: '', unita: '', parteComune: 'Tutto l\'edificio',
        dataIntervento: '2026-12-01T09:00:00+01:00', idDispositivo: 'dispositivo-045', versioneApp: '0.45.0', foto: [],
      // Dalla 0.63.0 un telefono non registrato non apre: qui l'identità finta
      // di un Paolo registrato (funzioni/collaudi/identita-di-prima.js), perché
      // si prova la regola del titolo, non chi apre.
      }, server.archivio, { token: TOKEN, identita: (await import(pathToFileURL(path.join(__dirname, '..', 'funzioni', 'collaudi', 'identita-di-prima.js')).href)).identitaDiPrima() });
      registro.controlla('un’apertura di una 0.45.0, senza titolo, il server la accetta', vecchiaApp.stato === 200, JSON.stringify(vecchiaApp));
      const aperteServer = [...server.archivio.segnalazioni.values()].filter(x => x.Stato === 'Aperta');
      const attesiCantieri = {};
      for (const x of aperteServer) {
        attesiCantieri[x.Commessa] = attesiCantieri[x.Commessa] || { aperte: 0, mie: 0 };
        attesiCantieri[x.Commessa].aperte += 1;
        if (x.ToccaA === 'Francesco Lando') attesiCantieri[x.Commessa].mie += 1;
      }
      await f.goto(`${app.indirizzo}/index.html#/segnalazioni`);
      await f.waitForSelector('#pc-elenco [data-pc-filtro]');
      const lettePrima = server.letture;
      await f.click('#aggiorna');
      await attendiServer(() => server.letture > lettePrima, 'elenco riletto');
      await f.waitForTimeout(1000);
      await f.waitForSelector('#pc-elenco [data-pc-filtro]');
      // P15 (Francesco, 08/12/2026: «subito in questa versione»): al telefono non c'è più il
      // passo della scelta del cantiere; c'è l'elenco unico coi quattro filtri, raggruppato
      // per cantiere, come da PC.
      const filtriAVideo = await f.$$eval('#pc-elenco [data-pc-filtro]', l => l.map(x => x.dataset.pcFiltro));
      registro.controlla('P15: al telefono i quattro filtri (cantiere, stato, tocca a, alloggio) e niente passo del cantiere',
        filtriAVideo.join(',') === 'commessa,stato,tocca,alloggio' && (await f.$$('#segn-cantieri, .segn-cantiere')).length === 0, filtriAVideo.join(','));
      const righeCantieri = await f.$$eval('#pc-gruppi .segn-tocca-cantiere', r => r.map(x => ({
        c: x.dataset.commessa, aperte: Number(x.querySelector('.segn-tocca-numero')?.textContent || '0'),
      })));
      registro.dice('cantieri a video', JSON.stringify(righeCantieri));
      registro.dice('cantieri sul server', JSON.stringify(attesiCantieri));
      registro.controlla('un gruppo per cantiere col numero delle aperte, come sul server',
        righeCantieri.length === Object.keys(attesiCantieri).length
        && righeCantieri.every(r => attesiCantieri[r.c] && attesiCantieri[r.c].aperte === r.aperte));
      const opzioniCantiere = await f.$$eval('#pc-f-commessa option', o => o.map(x => x.value).filter(Boolean));
      registro.controlla('il menù «Cantiere» ha i cantieri delle aperte', opzioniCantiere.sort().join(',') === Object.keys(attesiCantieri).sort().join(','), opzioniCantiere.join(','));
      // Collaudo mobile sullo stato unito (09/12): a 360 «Cantiere: tutti» e
      // «Alloggio: tutti» si leggevano «tutt». Il testo scelto deve entrare
      // nello spazio fra l'imbottitura sinistra e la freccia.
      {
        const prima = f.viewportSize();
        await f.setViewportSize({ width: 360, height: 800 });
        await f.waitForTimeout(300);
        const menu = await f.evaluate(() => ['#pc-f-commessa', '#pc-f-alloggio'].map(sel => {
          const s = document.querySelector(sel);
          const st = getComputedStyle(s);
          const c = document.createElement('canvas').getContext('2d');
          c.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
          const testo = s.options[s.selectedIndex].text;
          const spazio = s.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
          return { sel, testo, largo: Math.ceil(c.measureText(testo).width), spazio: Math.floor(spazio) };
        }));
        await f.setViewportSize(prima);
        await f.waitForTimeout(300);
        registro.controlla('a 360 «Cantiere: tutti» e «Alloggio: tutti» entrano interi nel menù',
          menu.every(m => m.largo <= m.spazio), JSON.stringify(menu));
      }
      await schermata(f, '01-elenco-coi-quattro-filtri');

      await f.selectOption('#pc-f-commessa', 'MNG');
      await aiuto.attendi(f, () => document.querySelector('#pc-f-commessa').value === 'MNG', 'cantiere scelto');
      const titoliMng = async () => f.$$eval('#pc-gruppi .segn-titolo', t => t.map(x => x.textContent.trim()));
      const tuttiMng = await titoliMng();
      registro.dice('titoli di MNG', JSON.stringify(tuttiMng));
      registro.controlla('una riga per ogni aperta di MNG', tuttiMng.length === attesiCantieri.MNG.aperte, String(tuttiMng.length));
      registro.controlla('la riga porta il titolo', tuttiMng.includes('Maniglia porta finestra'));
      registro.controlla('una segnalazione senza titolo mostra le prime parole del testo, fino a 40 caratteri',
        tuttiMng.includes('Infiltrazione dal terrazzo condominiale…') && tuttiMng.every(t => t.replace('…', '').length <= 40),
        tuttiMng.join(' | '));
      const metaRiga = await f.$$eval('#pc-gruppi .segn-meta', t => t.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
      registro.controlla('sotto il titolo il luogo breve', metaRiga.some(m => /^alloggio 7B/.test(m)), metaRiga.join(' | '));
      const opzioniTocca = await f.$$eval('#pc-f-tocca option', o => o.map(x => x.textContent.trim()));
      const opzioniAlloggio = await f.$$eval('#pc-f-alloggio option', o => o.map(x => x.textContent.trim()));
      registro.dice('filtri', `${opzioniTocca.join(', ')} || ${opzioniAlloggio.join(', ')}`);
      registro.controlla('«Tocca a»: «tutti» più le persone di ToccaA fra le aperte di MNG, «te» per chi ha il telefono (testo deciso S3)',
        opzioniTocca[0] === 'Tocca a: tutti' && opzioniTocca.includes('Tocca a: te'), opzioniTocca.join(' | '));
      registro.controlla('«Alloggio»: «tutti», gli alloggi presenti e «Parti comuni»; niente «Tutto il cantiere» se nei dati non c’è',
        opzioniAlloggio[0] === 'Alloggio: tutti' && opzioniAlloggio.includes('7B') && opzioniAlloggio.includes('Parti comuni') && !opzioniAlloggio.includes('Tutto il cantiere'));
      await f.selectOption('#pc-f-alloggio', 'pc');
      await aiuto.attendi(f, () => document.querySelector('#pc-f-alloggio').value === 'pc', 'filtro alloggio scelto');
      const soloComuni = await titoliMng();
      registro.controlla('filtro «Parti comuni»: solo la segnalazione della scala', soloComuni.length === 1 && soloComuni[0].startsWith('Infiltrazione'), soloComuni.join(' | '));
      await f.selectOption('#pc-f-alloggio', 'u:7B');
      await aiuto.attendi(f, () => document.querySelector('#pc-f-alloggio').value === 'u:7B', 'filtro alloggio 7B');
      await f.selectOption('#pc-f-tocca', 'Francesco Lando');
      await aiuto.attendi(f, () => document.querySelector('#pc-f-tocca').value === 'Francesco Lando', 'filtro tocca scelto');
      const combinati = await titoliMng();
      const attesiCombinati = aperteServer.filter(x => x.Commessa === 'MNG' && x.Unita === '7B' && x.ToccaA === 'Francesco Lando').length;
      registro.controlla('i filtri si combinano: MNG, alloggio 7B e tocca a Francesco', combinati.length === attesiCombinati && combinati.includes('Maniglia porta finestra'),
        `${combinati.join(' | ')} (attesi ${attesiCombinati})`);
      await schermata(f, '02-elenco-coi-filtri-combinati');
      await f.selectOption('#pc-f-alloggio', 'pc');
      await aiuto.attendi(f, () => document.querySelector('#pc-f-alloggio').value === 'pc', 'filtri ricombinati');
      const nessuna = await f.$$('#segn-nessuna');
      const quanteVisibili = (await titoliMng()).length;
      const attesePc = aperteServer.filter(x => x.Commessa === 'MNG' && x.Ambito !== 'Alloggio' && x.ToccaA === 'Francesco Lando').length;
      registro.controlla('una combinazione senza righe lo dice', attesePc === quanteVisibili && (quanteVisibili > 0 || nessuna.length === 1),
        `${quanteVisibili} righe, attese ${attesePc}`);
      await f.goto(`${app.indirizzo}/index.html#/segnalazioni/cantiere?c=MNG`);
      await f.waitForSelector('#pc-gruppi a.segn-riga');
      registro.controlla('#/segnalazioni/cantiere?c=MNG: l\'elenco unico già filtrato su MNG', (await f.$eval('#pc-f-commessa', s => s.value)) === 'MNG');
      await f.selectOption('#pc-f-alloggio', 'u:7B');
      await aiuto.attendi(f, () => document.querySelector('#pc-f-alloggio').value === 'u:7B', 'alloggio 7B prima della scheda');
      await f.click('#pc-gruppi a.segn-riga');
      await f.waitForSelector('#segn-titolo-scheda');
      registro.controlla('il tocco apre la scheda, col titolo in testa', (await f.textContent('#segn-titolo-scheda')).trim().length > 0
        && (await f.$$('#torna-cantiere')).length === 1);
      // Revisione B, osservazione 2: tornando dalla scheda allo stesso cantiere i filtri restano.
      await f.click('#torna-cantiere');
      await f.waitForSelector('#pc-f-alloggio');
      const tornati = await f.evaluate(() => ({ c: document.querySelector('#pc-f-commessa').value, a: document.querySelector('#pc-f-alloggio').value }));
      registro.controlla('«Torna» dalla scheda: cantiere MNG e alloggio 7B ancora scelti', tornati.c === 'MNG' && tornati.a === 'u:7B', JSON.stringify(tornati));
      // Dalla 0.66.5 al telefono la Home ha solo i moduli: «tocca a me» è
      // l'elenco del modulo già filtrato, e le righe hanno il titolo.
      await f.goto(`${app.indirizzo}/index.html#/segnalazioni/cantiere?c=&tocca=me`);
      await f.waitForSelector('#pc-gruppi a.segn-riga', { timeout: 30000 });
      const bandaF = await f.$eval('#pc-gruppi', x => x.textContent.replace(/\s+/g, ' '));
      registro.controlla('«tocca a me» nell’elenco del modulo, e le righe hanno il titolo',
        /Maniglia porta finestra/.test(bandaF), bandaF);

      registro.titolo('Pagina Informazioni');
      await p.goto(`${app.indirizzo}/index.html#/informazioni`);
      try {
        // innerText restituisce le etichette in maiuscolo, come le disegna il CSS.
        await aiuto.attendi(p, () => /Segnalazioni/.test(document.body.innerText) && /Elenco letto/i.test(document.body.innerText), 'numeri del modulo', 20000);
      } catch (errore) {
        registro.dice('DIAGNOSI url', p.url());
        registro.dice('DIAGNOSI vista', (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 900));
        throw errore;
      }
      const informazioni = await p.innerText('body');
      registro.controlla('il modulo dichiara i suoi numeri', /Segnalazioni che toccano a te/i.test(informazioni));
      registro.controlla('e la riga di oggi parla di passaggi, non di foto scattate',
        /passaggi fatti/i.test(informazioni), informazioni.match(/OGGI[^\n]*\n?[^\n]*passaggi[^\n]*/i)?.[0] || '');

      for (const t of telefoni.slice(1)) errori.push(...t.errori);
      registro.controllaConsole(errori, ['Failed to load resource', 'ERR_CONNECTION_REFUSED']);
    } finally {
      for (const t of telefoni) await t.contesto.close().catch(() => {});
    }
  },
};
