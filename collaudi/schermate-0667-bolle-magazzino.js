// Le schermate della 0.66.7 per il Designer: Bolle (riquadro «Oggi», due foto,
// campo mancante, visore) e Magazzino › Bolle (riga, colonne, menù, foto della
// bolla, filtro Giorno vuoto), a 390 e a 1536 px, in chiaro e in scuro, più un
// PC da 1700 px (solo chiaro). Non è un collaudo (non comincia con un numero):
// si lancia a mano.
//
//   NODE_PATH=…/collaudi/node_modules COLLAUDI_PORTA=8151 node collaudi/schermate-0667-bolle-magazzino.js
//
// Banco come i collaudi 100 (Bolle) e 101 (Magazzino): funzioni vere su
// tabelle in memoria e liste finte del Magazzino. DATI INVENTATI. La bolla di
// Gamma Idraulica è scattata il 05/12/2026 alle 09:14 da Operaio Uno, fase
// Bonifica; oggi non c'è nessuna bolla, così «Oggi» mostra l'elenco vuoto.
// L'app e la funzione girano con l'ora vera (la firma delle richieste vuole
// l'istante giusto): il 05/12 cade fuori da «Ultimi 7 giorni», quindi gli
// elenchi si fotografano su «Tutte».
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

process.env.COLLAUDI_PORTA = process.env.COLLAUDI_PORTA || '8151';
const aiuto = require('./aiuto');
const { statoRegistrato } = require('./persona-registrata');

const USCITA = path.join(__dirname, 'materiale', 'schermate0667-bolle-magazzino');
const TOKEN = 'LLI-SEGN-schermate-0667';
const FORME = {
  // 360 (ritorno del Designer del 16/12/2026, punto 2): solo il campo mancante
  // delle Bolle, per «Invia 1 bolla» su una riga.
  360: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true },
  390: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  1536: { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false },
  1700: { viewport: { width: 1700, height: 950 }, isMobile: false, hasTouch: false },
};
const TEMI = ['chiaro', 'scuro'];
const Maiusc = s => s.charAt(0).toUpperCase() + s.slice(1);
const prodotte = [];
const note = [];

const GIORNO_ROMA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
const giornoFa = n => GIORNO_ROMA.format(new Date(Date.now() - n * 86400000));

// A pagina intera la finestra si allunga quanto la pagina prima dello scatto:
// così la barra dei comandi (fissa in fondo) sta in fondo, e non a metà della
// pagina come farebbe lo scatto «fullPage» da solo. Poi si rimette com'era.
async function scatta(pagina, nome, larghezza, tema, opzioni = {}) {
  await pagina.waitForTimeout(400);
  const file = path.join(USCITA, `${nome}${larghezza}${Maiusc(tema)}.png`);
  const finestra = pagina.viewportSize();
  const intera = opzioni.fullPage !== false;
  if (intera) {
    // Da PC scorre la colonna della vista, non il documento: conta anche quella.
    for (let i = 0; i < 4; i += 1) {
      const alta = await pagina.evaluate(() => {
        let extra = 0;
        for (const e of document.querySelectorAll('body *')) {
          const oy = getComputedStyle(e).overflowY;
          if ((oy === 'auto' || oy === 'scroll') && e.clientHeight > 200) extra = Math.max(extra, e.scrollHeight - e.clientHeight);
        }
        return Math.max(document.documentElement.scrollHeight, document.body.scrollHeight, innerHeight + extra);
      });
      if (alta <= pagina.viewportSize().height) break;
      await pagina.setViewportSize({ width: finestra.width, height: alta });
      await pagina.waitForTimeout(300);
    }
  }
  await pagina.screenshot({ path: file, fullPage: true, ...opzioni });
  if (intera) await pagina.setViewportSize(finestra);
  prodotte.push(file);
  console.log('  ', path.basename(file));
  return file;
}

// Un contesto col tema già scelto prima di ogni caricamento della pagina.
async function contestoConTema(browser, larghezza, tema, extra = {}) {
  const t = await aiuto.nuovoTelefono(browser, { ...FORME[larghezza], ...extra });
  await t.contesto.addInitScript(s => { try { localStorage.setItem('llitalia.tema', s); } catch { /* niente */ } }, tema);
  return t;
}

// --- Bolle ------------------------------------------------------------------------------
const RIGHE_STORICO = [
  { id: '01', giorno: '2026-12-12', ora: '10:30', commessa: 'MNG', progressivo: 203 },
  { id: '02', giorno: '2026-12-11', ora: '09:15', commessa: 'MAR', progressivo: 202 },
  { id: '03', giorno: '2026-12-10', ora: '08:00', commessa: 'MNG', progressivo: 201 },
];
const idStorico = id => `00000000-0000-4000-8000-0000000100${id}`;

async function seminaStorico(pagina, b64) {
  await pagina.evaluate(async ({ righe, b64 }) => {
    const blob = new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/jpeg' });
    const db = await new Promise((ok, ko) => { const r = indexedDB.open('llitalia-bolle'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    const metti = (store, valore) => new Promise((ok, ko) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(valore);
      tx.oncomplete = ok;
      tx.onerror = () => ko(tx.error);
    });
    for (const r of righe) {
      const dataInvio = `${r.giorno}T${r.ora}:00+01:00`;
      const inviatoIl = Date.parse(dataInvio);
      await metti('storico', {
        idClient: r.idClient, commessa: r.commessa, fase: '', operatore: 'Operaio Uno', dataInvio, inviatoIl,
        impronta: '', progressivo: r.progressivo, idBolla: r.idClient, pagina: 1, pagine: 1,
      });
      await metti('miniature', { idClient: r.idClient, blob, inviatoIl });
    }
    db.close();
  }, { righe: RIGHE_STORICO.map(r => ({ ...r, idClient: idStorico(r.id) })), b64 });
}

async function apriBolle(browser, app, flow, larghezza, tema) {
  const t = await contestoConTema(browser, larghezza, tema);
  await aiuto.configura(t.pagina, app.indirizzo, {
    app: { autore: 'Operaio Uno' },
    bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 },
  });
  await statoRegistrato(t.pagina, 'Operaio Uno', { moduli: ['bolle', 'magazzino'] });
  await t.pagina.goto(app.indirizzo + '/index.html#/bolle');
  await t.pagina.waitForSelector('#sezione-coda .oggi-righe');
  await aiuto.attendi(t.pagina, () => document.querySelector('#bolle-contatori').textContent.length > 0, 'riquadro Oggi', 10000);
  return t;
}

async function schermateBolle(browser, app, flow, larghezza, tema, { soloOggi = false, soloCampoMancante = false } = {}) {
  const b64 = fs.readFileSync(aiuto.materiale('bolla.jpg')).toString('base64');

  // 1. Riquadro «Oggi» con «Bolle arrivate in ufficio ›».
  if (!soloCampoMancante) {
    const { contesto, pagina } = await apriBolle(browser, app, flow, larghezza, tema);
    const riga = await pagina.$eval('#sezione-coda .oggi-righe a', a => a.textContent.trim()).catch(() => '');
    if (!/Bolle arrivate in ufficio/.test(riga)) note.push(`${larghezza} ${tema}: la prima riga di «Oggi» è «${riga}»`);
    await scatta(pagina, 'BolleOggi', larghezza, tema);
    await contesto.close();
  }
  if (soloOggi) return;

  // 2. Due foto scelte, cantiere MAR: la domanda sopra le miniature, Invia spento.
  if (!soloCampoMancante) {
    const { contesto, pagina } = await apriBolle(browser, app, flow, larghezza, tema);
    await pagina.setInputFiles('#input-galleria', [aiuto.materiale('bolla.jpg'), aiuto.materiale('bolla2.jpg')]);
    await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-anteprima').length === 2, 'due anteprime', 60000);
    await pagina.selectOption('#cantiere', 'MAR');
    await pagina.waitForTimeout(300);
    const stato = await pagina.evaluate(() => ({
      spento: document.querySelector('#invia').disabled,
      barra: document.querySelector('#avviso-cantiere').textContent.trim(),
    }));
    note.push(`BolleDueFoto ${larghezza} ${tema}: Invia ${stato.spento ? 'spento' : 'ACCESO'} · barra «${stato.barra}»`);
    await pagina.evaluate(() => window.scrollTo(0, 0));
    await scatta(pagina, 'BolleDueFoto', larghezza, tema);
    await contesto.close();
  }

  // 3. Campo mancante: una foto, nessun cantiere, tocco su Invia, poi tocco sul
  // motivo nella barra (dal ritorno del 16/12/2026): il cantiere prende il
  // fuoco, e si vedono insieme il bordo «manca» e l'anello del fuoco (punto 6).
  {
    const { contesto, pagina } = await apriBolle(browser, app, flow, larghezza, tema);
    await pagina.setInputFiles('#input-galleria', [aiuto.materiale('bolla.jpg')]);
    await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-anteprima').length === 1, 'una anteprima', 60000);
    await pagina.click('#invia', { force: true, timeout: 3000 }).catch(() => {});
    await pagina.click('#avviso-cantiere [data-va]', { timeout: 3000 }).catch(() => {});
    await pagina.waitForTimeout(500);
    const stato = await pagina.evaluate(() => ({
      spento: document.querySelector('#invia').disabled,
      barra: document.querySelector('#avviso-cantiere').textContent.trim(),
      fuoco: (document.activeElement || {}).id || '',
    }));
    note.push(`BolleCampoMancante ${larghezza} ${tema}: Invia ${stato.spento ? 'spento' : 'acceso'} · barra «${stato.barra}» · fuoco su «${stato.fuoco}»`);
    await scatta(pagina, 'BolleCampoMancante', larghezza, tema);
    await contesto.close();
  }
  if (soloCampoMancante) return;

  // 3bis. Lo stesso in Foto cantiere, dove «Per inviare mancano: …» e il salto ci sono.
  {
    const { contesto, pagina } = await contestoConTema(browser, larghezza, tema);
    await aiuto.configura(pagina, app.indirizzo, {
      app: { autore: 'Operaio Uno' },
      foto: { endpoint: flow.endpoint('foto'), token: 'PROVA', conservaUltime: 10, limiteMB: 20 },
    });
    await statoRegistrato(pagina, 'Operaio Uno', { moduli: ['bolle', 'foto', 'magazzino'] });
    await pagina.goto(app.indirizzo + '/index.html#/foto');
    await pagina.waitForSelector('#fase');
    await aiuto.attendiMarcatore(pagina, m => m === '|', 'menù pronti');
    await pagina.selectOption('#commessa', 'SNZ2.2');
    await aiuto.attendiMarcatore(pagina, m => m === 'SNZ2.2|', 'menù di SNZ2.2');
    await pagina.setInputFiles('#input-galleria', [aiuto.materiale('foto-cantiere.jpg')]);
    await aiuto.attendi(pagina, () => document.querySelectorAll('.foto-anteprima').length === 1, 'anteprima', 90000);
    await aiuto.attendi(pagina, () => /Per inviare mancano/.test(document.querySelector('#avviso-invio').textContent), 'motivo', 10000).catch(() => {});
    await pagina.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await pagina.click('#avviso-invio .avviso', { timeout: 3000 }).catch(() => {});
    await pagina.waitForTimeout(500);
    const stato = await pagina.evaluate(() => ({
      barra: document.querySelector('#avviso-invio').textContent.replace(/\s+/g, ' ').trim(),
      fuoco: (document.activeElement || {}).id || '',
    }));
    note.push(`FotoCampoMancante ${larghezza} ${tema}: barra «${stato.barra}» · fuoco su «${stato.fuoco}»`);
    await scatta(pagina, 'FotoCampoMancante', larghezza, tema);
    // Anche la sola finestra, dove si vede dove è saltata l'app.
    await scatta(pagina, 'FotoCampoMancanteFinestra', larghezza, tema, { fullPage: false });
    await contesto.close();
  }

  // 4. Visore delle Bolle inviate.
  {
    const { contesto, pagina } = await apriBolle(browser, app, flow, larghezza, tema);
    await seminaStorico(pagina, b64);
    await pagina.evaluate(() => { location.hash = '#/bolle/storico'; });
    await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-riga[data-id]').length === 3, 'elenco', 15000);
    const attendiPosizione = p => aiuto.attendi(pagina, atteso => {
      const e = document.querySelector('.bolle-visore-posizione');
      return e && e.textContent.trim() === atteso && !/Apertura/.test(document.querySelector('#visore-contenuto').textContent);
    }, `posizione ${p}`, 10000, p).catch(() => false);
    await pagina.click(`.bolle-riga[data-id="${idStorico('01')}"]`);
    await attendiPosizione('1 di 3');
    if (larghezza !== 390) {
      await pagina.click('#visore button[aria-label="Bolla successiva"]').catch(() => {});
      await attendiPosizione('2 di 3');
    }
    await aiuto.attendi(pagina, () => { const i = document.querySelector('#visore-contenuto img'); return i && i.complete && i.naturalWidth > 0; }, 'foto nel visore', 10000).catch(() => {});
    // Il visore è fisso sopra la pagina: la pagina intera è la finestra.
    await scatta(pagina, 'BolleVisore', larghezza, tema, { fullPage: false });
    await contesto.close();
  }
}

// --- Magazzino ---------------------------------------------------------------------------
async function bancoMagazzino(flow) {
  const base = path.join(__dirname, '..', 'funzioni');
  const imp = f => import(pathToFileURL(path.join(base, f)).href);
  const idMod = await imp('src/identita.js');
  const { creaAccesso } = await imp('src/accesso.js');
  const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
  const { creaListeMagazzino } = await imp('src/liste-magazzino.js');
  const { creaMagazzino } = await imp('src/magazzino.js');
  const { creaListeMagazzinoFinte, datiInventati } = await imp('collaudi/liste-magazzino-finte.js');
  const regole = await imp('src/regole.js');
  const { creaMemoria } = await imp('src/memoria.js');
  const archivio = creaMemoria();

  const dati = datiInventati({ commesse: ['MNG'] });
  // Nessuna bolla oggi: «Oggi» resta vuoto. La 2 (Gamma) è del 05/12/2026 alle 09:14.
  const quando = { 0: `${giornoFa(3)}T10:02`, 1: `${giornoFa(1)}T11:30`, 2: '2026-12-05T09:14', 3: `${giornoFa(10)}T08:40`, 4: `${giornoFa(20)}T07:55` };
  for (const b of dati.BolleInArrivo) {
    const i = Number(b.IdClient.split('-').pop());
    b.DataScatto = `${quando[i]}:00+01:00`;
    b.Created = `${quando[i]}:30+01:00`;
  }
  const gamma = dati.BolleInArrivo.find(b => b.IdClient === 'bolla-MNG-2');
  Object.assign(gamma, { Operatore: 'Operaio Uno', Fase: 'Bonifica', FaseCorretta: null });
  const senzaCarichi = {
    ID: 9900, IdClient: 'bolla-MNG-9', Commessa: 'MNG', Operatore: 'Operaio Due', DataScatto: `${giornoFa(2)}T08:05:00+01:00`, Stato: 'Nuova',
    Fase: 'Bonifica', FaseProposta: 'Bonifica', FaseCorretta: null, RigheGenerate: null, Created: `${giornoFa(2)}T08:06:00+01:00`,
    FileRef: '/sites/prova/BolleInArrivo/BollaSparita.jpg', File: { Length: '11173' },
  };
  dati.BolleInArrivo.push(senzaCarichi);

  const jpeg = fs.readFileSync(path.join(base, 'collaudi', 'jpeg', 'base420.jpg'));
  const scarica = async fileRef => (fileRef === senzaCarichi.FileRef ? null : jpeg);
  const finte = creaListeMagazzinoFinte({ dati });
  const identita = idMod.creaIdentita({
    dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    personeIniziali: [{ nome: 'Lettore Magazzino', ufficio: '', tipo: 'persona', moduli: ['bolle', 'magazzino'], ruoli: ['firma'] }],
  });
  const mag = creaMagazzino({ identita, liste: creaListeMagazzino({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, attendi: async () => {}, scarica }), token: TOKEN });
  const acc = creaAccesso({ identita, token: TOKEN });
  flow.stato.risposte = async (d, _n, url) => {
    if (url.startsWith('/magazzino')) return mag.gestisci(d, { registra: () => {} });
    if (url.startsWith('/accesso')) return acc.gestisci(d);
    return regole.leggi(d, archivio, { token: TOKEN, identita });
  };
  const persona = (await identita.elencoPersone()).find(p => p.nome === 'Lettore Magazzino');
  return { identita, persona, gamma };
}

async function dispositivoMagazzino(browser, app, flow, banco, larghezza, extra = {}) {
  const t = await aiuto.nuovoTelefono(browser, { ...FORME[larghezza], ...extra });
  await t.pagina.goto(app.indirizzo + '/index.html');
  await aiuto.attendiInstallazione(t.pagina);
  await t.pagina.evaluate(s => {
    localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
    localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
  }, { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN });
  const impronta = await t.pagina.evaluate(async n => {
    const a = await import('./core/accesso.js');
    const { idDispositivo } = await import('./core/dispositivo.js');
    await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
    return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
  }, `Dispositivo di prova ${larghezza}`);
  const riga = await banco.identita.dispositivo(impronta);
  await banco.identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: banco.persona.id });
  await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
  return t;
}

async function apriMagazzinoBolle(pagina, app, tema) {
  await pagina.evaluate(s => localStorage.setItem('llitalia.tema', s), tema);
  await pagina.goto(`${app.indirizzo}/index.html#/magazzino/MNG/bolle`);
  await pagina.reload();
  await pagina.waitForSelector('#mg-corpo .mg-scheda', { timeout: 20000 });
  await pagina.waitForFunction(() => document.querySelector('#mg-bolle-elenco')
    && ![...document.querySelectorAll('#mg-bolle-elenco .mg-non-letto, #mg-bolle-elenco td')].some(x => x.textContent.trim() === '…'), null, { timeout: 15000 }).catch(() => {});
  await pagina.waitForTimeout(200);
}
const scegliGiorno = async (pagina, valore) => {
  await pagina.selectOption('#mg-giorno', valore, { timeout: 3000 }).catch(() => {});
  await pagina.waitForTimeout(300);
};
const chiudiVisore = async pagina => {
  await pagina.click('#intera-chiudi').catch(() => {});
  await pagina.waitForSelector('#segn-intera', { state: 'detached', timeout: 5000 }).catch(() => {});
};
const attendiFoto = pagina => pagina.waitForFunction(() => {
  const img = document.querySelector('#segn-intera img.segn-intera-foto');
  return (img && img.complete && img.naturalWidth > 0) || document.querySelector('#segn-intera .avviso');
}, null, { timeout: 15000 }).catch(() => {});

// Lo stile dei menù: la freccia del Magazzino e quella di un menù comune.
const segnoMenu = (pagina, sel) => pagina.$eval(sel, s => {
  const cs = getComputedStyle(s);
  const etichetta = s.closest('label');
  return {
    sfondo: cs.backgroundImage, posizione: cs.backgroundPosition, misura: cs.backgroundSize, ripeti: cs.backgroundRepeat,
    dopo: etichetta ? getComputedStyle(etichetta, '::after').content : '', apparenza: cs.appearance,
  };
}).catch(e => ({ errore: String(e) }));

async function schermateMagazzino(browser, app, flow, banco, larghezza) {
  const { contesto, pagina } = await dispositivoMagazzino(browser, app, flow, banco, larghezza);
  for (const tema of TEMI) {
    await apriMagazzinoBolle(pagina, app, tema);
    await scegliGiorno(pagina, 'tutte');
    if (larghezza === 390) {
      const g = await pagina.$eval(`.mg-riga-bolla[data-bolla="${banco.gamma.ID}"]`, b => `${(b.querySelector('.mg-tit') || {}).textContent} | ${(b.querySelector('.mg-sec') || {}).textContent}`).catch(() => 'riga non trovata');
      note.push(`Magazzino 390 ${tema}, riga di Gamma: ${g}`);
      await scatta(pagina, 'MagazzinoBolle', larghezza, tema);
      // 6. La foto della bolla aperta.
      await pagina.click(`.mg-riga-bolla[data-bolla="${banco.gamma.ID}"]`);
      await pagina.waitForSelector('.mg-foto-riga .mg-foto-bolla', { timeout: 5000 }).catch(() => {});
      await scatta(pagina, 'MagazzinoBollaAperta', larghezza, tema);
      await pagina.click('.mg-foto-riga .mg-foto-bolla').catch(() => {});
    } else {
      const teste = await pagina.$$eval('.mg-tabella thead th', x => x.map(th => th.textContent.replace(/[↕↑↓]/g, '').trim())).catch(() => []);
      note.push(`Magazzino ${larghezza} ${tema}, colonne: ${teste.join(' | ')}`);
      await pagina.click(`.mg-tabella tr[data-bolla="${banco.gamma.ID}"] td:nth-child(4)`).catch(() => {});
      await pagina.waitForSelector('.mg-tr-dentro', { timeout: 5000 }).catch(() => {});
      await scatta(pagina, 'MagazzinoBolle', larghezza, tema);
      await pagina.click('.mg-tr-dentro .mg-foto-bolla').catch(() => {});
    }
    await attendiFoto(pagina);
    await scatta(pagina, 'MagazzinoFotoBolla', larghezza, tema, { fullPage: false });
    await chiudiVisore(pagina);
    for (const sel of ['#mg-cantiere', '#mg-giorno']) note.push(`menù ${sel} ${larghezza} ${tema}: ${JSON.stringify(await segnoMenu(pagina, sel))}`);
    // 8. Il filtro che non trova bolle.
    if (larghezza === 390 && tema === 'chiaro') {
      await scegliGiorno(pagina, 'oggi');
      const vuoto = await pagina.$eval('#mg-bolle-elenco', e => e.innerText.trim()).catch(() => '');
      note.push(`Giorno «Oggi» 390: «${vuoto}»`);
      await scatta(pagina, 'MagazzinoGiornoVuoto', larghezza, tema);
    }
  }
  await contesto.close();
}

// Lo zoom dei menù (tre volte la densità): Magazzino e un menù comune (Bolle).
async function zoomMenu(browser, app, flow, banco, larghezza) {
  const { contesto, pagina } = await dispositivoMagazzino(browser, app, flow, banco, larghezza, { deviceScaleFactor: 3 });
  for (const tema of TEMI) {
    await apriMagazzinoBolle(pagina, app, tema);
    const file = path.join(USCITA, `MagazzinoMenuZoom${larghezza}${Maiusc(tema)}.png`);
    await pagina.locator('.mg-testa').screenshot({ path: file });
    prodotte.push(file);
    console.log('  ', path.basename(file));
    await pagina.goto(`${app.indirizzo}/index.html#/bolle`);
    await pagina.waitForSelector('#cantiere', { timeout: 15000 }).catch(() => {});
    await pagina.waitForTimeout(300);
    const fileB = path.join(USCITA, `BolleMenuZoom${larghezza}${Maiusc(tema)}.png`);
    await pagina.locator('#cantiere').screenshot({ path: fileB }).catch(e => note.push(`zoom Bolle: ${e.message}`));
    if (fs.existsSync(fileB)) { prodotte.push(fileB); console.log('  ', path.basename(fileB)); }
    note.push(`menù comune #cantiere (Bolle) ${larghezza} ${tema}: ${JSON.stringify(await segnoMenu(pagina, '#cantiere'))}`);
  }
  await contesto.close();
}

async function principale() {
  fs.mkdirSync(USCITA, { recursive: true });
  const app = await aiuto.avviaStatico();
  const flow = await aiuto.avviaFlow();
  const browser = await aiuto.apriBrowser();
  try {
    const banco = await bancoMagazzino(flow);
    for (const tema of TEMI) {
      for (const larghezza of [390, 1536]) {
        console.log(`Bolle ${larghezza} ${tema}`);
        await schermateBolle(browser, app, flow, larghezza, tema);
      }
      console.log(`Bolle 360 ${tema}, solo il campo mancante`);
      await schermateBolle(browser, app, flow, 360, tema, { soloCampoMancante: true });
    }
    for (const larghezza of [390, 1536]) {
      console.log(`Magazzino ${larghezza}`);
      await schermateMagazzino(browser, app, flow, banco, larghezza);
      await zoomMenu(browser, app, flow, banco, larghezza);
    }
    // 7. PC sopra i 1620 px: solo chiaro.
    console.log('PC 1700');
    await schermateBolle(browser, app, flow, 1700, 'chiaro', { soloOggi: true });
    {
      const { contesto, pagina } = await dispositivoMagazzino(browser, app, flow, banco, 1700);
      await apriMagazzinoBolle(pagina, app, 'chiaro');
      await scegliGiorno(pagina, 'tutte');
      await pagina.click(`.mg-tabella tr[data-bolla="${banco.gamma.ID}"] td:nth-child(4)`).catch(() => {});
      await pagina.waitForSelector('.mg-tr-dentro', { timeout: 5000 }).catch(() => {});
      await scatta(pagina, 'MagazzinoBolle', 1700, 'chiaro');
      await contesto.close();
    }
  } finally {
    await browser.close();
    await flow.chiudi();
    await app.chiudi();
  }
  console.log('\nNote:');
  for (const n of note) console.log(' -', n);
  console.log(`\n${prodotte.length} file in ${USCITA}`);
}

principale().catch(e => { console.error(e && e.stack ? e.stack : e); process.exit(1); });
