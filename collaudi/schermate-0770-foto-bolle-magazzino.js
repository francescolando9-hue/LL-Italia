// Tavole dei ritocchi della terza prova (0.73.0) per Foto, Bolle e Magazzino, per il Designer:
//   1 foto-senza-data   riquadro «Questa foto non ha la data di scatto.» con i due comandi
//   2 foto-ufficio      stesso riquadro per chi amministra, «Per l'ufficio» chiuso con ▸ dopo i comandi
//   3 bolle-testa       «Bolle arrivate in ufficio» come prima cosa della pagina Bolle (con Magazzino)
//   4 magazzino-fornitori  blocco aperto con «In ritardo», «con fase da confermare», «Oltre l'ordinato»
// A 1536 e a 390, in chiaro e in scuro.
//
// NON è un collaudo (il nome non comincia con due cifre). Si usa a mano:
//   DESTINAZIONE=<cartella> node collaudi/schermate-0770-foto-bolle-magazzino.js
// Nome delle PNG: AppRitocchi0770[Schermata][larghezza][Chiaro|Scuro][AAAAMMGGhhmm]Claude.png (PascalCase).
// DATI INVENTATI (stessi del collaudo 75 per il Magazzino).
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const aiuto = require('./aiuto');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const TOKEN = 'LLI-SEGN-tavole-0770';
const ALTEZZE = { 1536: 864, 390: 844 };
const due = n => String(n).padStart(2, '0');
const ORA = (() => { const g = new Date(); return `${g.getFullYear()}${due(g.getMonth() + 1)}${due(g.getDate())}${due(g.getHours())}${due(g.getMinutes())}`; })();
const REGISTRATO = { registrato: true, persona: { id: 1, nome: 'Persona Prova', firma: 'Persona Prova' }, moduli: ['bolle', 'foto', 'magazzino'], ruoli: ['firma'], controllatoIl: new Date().toISOString() };

async function principale() {
  const browser = await aiuto.apriBrowser();
  const registro = aiuto.creaRegistro('Tavole 0.73.0 foto, bolle, magazzino');
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  const statico = await aiuto.avviaStatico();
  const flow = await aiuto.avviaFlow();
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
  const dati = datiInventati();
  // Un carico con la fase solo proposta e un ordine con 12 arrivati su 10, per le due scritte nuove.
  dati.Carichi.push({
    ID: 9100, Title: 'Blocchi cellulari 30 cm', DataConsegna: '2026-12-08T11:00:00Z', FornitoreRif: { Title: 'Alfa Laterizi srl' }, NumeroBolla: '100',
    Quantita: 40, UnitaMisura: 'm²', Commessa: 'MNG', Fase: { Title: 'Bonifica' }, StatoAttribuzione: 'Proposto', IdClient: 'bolla-MNG-0',
  });
  const finte = creaListeMagazzinoFinte({ dati });
  const identita = idMod.creaIdentita({
    dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    personeIniziali: [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['magazzino'], ruoli: ['amministra'] }],
  });
  const mag = creaMagazzino({ identita, liste: creaListeMagazzino({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, attendi: async () => {} }), token: TOKEN });
  const acc = creaAccesso({ identita, token: TOKEN });
  flow.stato.risposte = async (d, _n, url) => {
    if (url.startsWith('/magazzino')) return mag.gestisci(d, { registra: () => {} });
    if (url.startsWith('/accesso')) return acc.gestisci(d);
    return regole.leggi(d, archivio, { token: TOKEN, identita });
  };
  const persone = await identita.elencoPersone();
  const idAmm = persone.find(p => p.nome === 'Amministratore di prova').id;
  const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };

  const nuovo = async (larghezza, tema, accesso) => {
    const t = await aiuto.nuovoTelefono(browser, larghezza === 390
      ? { viewport: { width: 390, height: ALTEZZE[390] }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1536, height: ALTEZZE[1536] }, isMobile: false, hasTouch: false });
    await t.contesto.addInitScript(([tm, acc]) => {
      localStorage.setItem('llitalia.tema', tm);
      if (acc) localStorage.setItem('llitalia.accesso', JSON.stringify(acc));
    }, [tema, accesso || null]);
    await aiuto.configura(t.pagina, statico.indirizzo, { foto: { endpoint: flow.endpoint('foto'), token: 'LLI-FOTO', conservaUltime: 10, limiteMB: 20 }, bolle: { endpoint: flow.endpoint('bolle'), token: 'LLI-BOLLE', conservaUltime: 10, limiteMB: 20 } });
    return t;
  };
  const scatta = async (p, nome, larghezza, tema) => {
    const largo = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    registro.controlla(`${nome} a ${larghezza}, ${tema}: niente scorrimento di lato`, largo <= 0, `${largo} px`);
    const pascal = nome.split('-').map(x => x.charAt(0).toUpperCase() + x.slice(1)).join('');
    const file = path.join(DESTINAZIONE, `AppRitocchi0770${pascal}${larghezza}${tema === 'scuro' ? 'Scuro' : 'Chiaro'}${ORA}Claude.png`);
    await p.screenshot({ path: file, fullPage: false });
    registro.controlla(`${nome} a ${larghezza}, ${tema}: tavola scritta`, fs.existsSync(file) && fs.statSync(file).size > 5000, path.basename(file));
  };
  const foto = async (t, aprireUfficio) => {
    await t.pagina.goto(statico.indirizzo + '/index.html#/foto');
    await t.pagina.waitForSelector('#commessa');
    await t.pagina.selectOption('#commessa', 'SNZ2.2');
    await aiuto.attendiMarcatore(t.pagina, m => m.startsWith('SNZ2.2|'), 'menù della fase pronto');
    await t.pagina.setInputFiles('#input-galleria', [aiuto.materiale('copia-whatsapp.jpg')]);
    await t.pagina.waitForSelector('#senza-data-comunque', { timeout: 60000 });
    if (aprireUfficio) await t.pagina.click('.per-ufficio > summary');
    await t.pagina.evaluate(() => document.querySelector('#avviso-senza-data').scrollIntoView({ block: 'center' }));
    await t.pagina.waitForTimeout(300);
  };

  try {
    for (const larghezza of [1536, 390]) {
      for (const tema of ['chiaro', 'scuro']) {
        registro.titolo(`${larghezza}, ${tema}`);
        let t = await nuovo(larghezza, tema, null);
        await foto(t, false);
        await scatta(t.pagina, 'foto-senza-data', larghezza, tema);
        await t.contesto.close();
        {
          // Chi amministra: «Per l'ufficio» chiuso, con ▸, dopo i due comandi (Designer, PR 135).
          t = await nuovo(larghezza, tema, { amministra: true });
          await foto(t, false);
          await scatta(t.pagina, 'foto-ufficio', larghezza, tema);
          await t.contesto.close();
        }
        t = await nuovo(larghezza, tema, REGISTRATO);
        await t.pagina.goto(statico.indirizzo + '/index.html#/bolle');
        await t.pagina.waitForSelector('#cantiere');
        await t.pagina.waitForTimeout(300);
        await scatta(t.pagina, 'bolle-testa', larghezza, tema);
        await t.contesto.close();

        // Magazzino: dispositivo registrato per l'amministratore di prova, come nel collaudo 75.
        t = await nuovo(larghezza, tema, null);
        await t.pagina.goto(statico.indirizzo + '/index.html');
        await aiuto.attendiInstallazione(t.pagina);
        await t.pagina.evaluate(s => {
          localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
          localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
        }, segn);
        const impronta = await t.pagina.evaluate(async ([n, larg]) => {
          const a = await import('./core/accesso.js');
          const { idDispositivo } = await import('./core/dispositivo.js');
          await a.chiamaAccesso('chiedi', { nome: n, tipo: larg === 390 ? 'telefono' : 'pc', idDispositivo: await idDispositivo() });
          return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
        }, [`Dispositivo tavole ${larghezza}${tema}`, larghezza]);
        const riga = await identita.dispositivo(impronta);
        await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idAmm });
        await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
        await t.pagina.goto(`${statico.indirizzo}/index.html#/magazzino/MNG/fornitori`);
        await t.pagina.reload();
        await t.pagina.waitForSelector(larghezza === 390 ? '.mg-pf-blocco' : '.mg-pf-pc', { timeout: 20000 });
        // Da PC si apre una riga sola: la prima.
        if (larghezza === 390) await t.pagina.evaluate(() => { document.querySelectorAll('.mg-pf-blocco').forEach((b, i) => { b.open = i < 2; }); });
        else await t.pagina.click('tr.mg-tr-fornitore > td:nth-child(2)');
        await t.pagina.waitForTimeout(300);
        await scatta(t.pagina, 'magazzino-fornitori', larghezza, tema);
        await t.contesto.close();
      }
    }
  } finally {
    await browser.close();
    await statico.chiudi();
    await flow.chiudi();
  }
  process.exit(registro.falliti ? 1 : 0);
}

principale().catch(e => { console.error(e); process.exit(1); });
