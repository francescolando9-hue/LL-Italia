// Segnalazioni: un solo «Passa» (0.66.5; Francesco, 15/12/2026: «Ok un solo Passa»).
//
// Funzioni VERE (identità, accesso, regole) su tabelle e archivio in memoria,
// come il collaudo 60; i passaggi si fanno coi pulsanti dell'app, non a mano.
// Persone e dati inventati.
//
// PREVISIONE, scritta prima di girarlo (sulla 0.66.4 c'è «Lavoro finito» col
// suo menù e l'elenco di «Passa» non ha gruppi: rosso ai punti 1, 2 e 4):
//  1  Operaio Prova (non supervisiona) apre la scheda: solo «Passa», niente
//     «Risolto, chiudi» né «Lavoro finito»; un elenco solo, coi due supervisori
//     in cima nel gruppo «Possono chiudere» e gli altri in «Altri», ogni
//     nome una volta; l'etichetta del campo è «A chi la passi»; quando
//     «Passa» è da solo nella barra va a tutta larghezza; in fondo alla pagina
//     niente resta sotto la barra fissa;
//  2  la passa dall'elenco a Capo Cantiere Prova: «Passata a Capo Cantiere
//     Prova.», sul server tocca a lui;
//  3  Capo Cantiere Prova (supervisiona) vede «Risolto, chiudi» e «Passa»; la
//     passa a Idraulico Prova;
//  4  Idraulico Prova non vede «Risolto, chiudi»; la passa a Titolare Prova;
//  5  Titolare Prova (supervisiona) la chiude: sul server chiusa da lui;
//  6  schermate del pannello «Passa» a 390 (telefono) e a 1536 (PC), in
//     chiaro e in scuro, nel materiale (mai nel repository);
//  7  0 errori in console.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0665';
// Browser in italiano: il campo della data si legge gg/mm/aaaa come su un
// telefono in italiano (la pagina dichiara lang="it").
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false, locale: 'it-IT' };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'it-IT' };
const CAPO = 'Capo Cantiere Prova';
const TITOLARE = 'Titolare Prova';
const OPERAIO = 'Operaio Prova';
const IDRAULICO = 'Idraulico Prova';
const PERSONE = [
  { nome: TITOLARE, ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve', 'coordina', 'amministra'] },
  { nome: CAPO, ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve', 'coordina'] },
  { nome: OPERAIO, ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve'] },
  { nome: IDRAULICO, ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['riceve'] },
];
const SEG = 'seg-passa-0665';
const CARTELLA = path.join(__dirname, 'materiale', 'schermate0665-passa');

module.exports = {
  nome: 'Segnalazioni: un solo «Passa», supervisori in cima, chiude solo chi supervisiona',

  async esegui({ browser, app, flow, registro, aiuto }) {
    fs.mkdirSync(CARTELLA, { recursive: true });
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/segnalazioni-ricevitore')) return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const iniziali = await identita.elencoPersone();
    const idDi = nome => iniziali.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, opzioni) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(({ s, n }) => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: n }));
      }, { s: segn, n: nome });
      const impronta = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di ${nome}`);
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(nome) });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      await t.pagina.reload();
      return t;
    }
    // L'apertura si fa a mano, firmata come la firma l'app: qui conta il passaggio.
    const passoFirmato = (p, campi) => p.evaluate(async c => {
      const a = await import('./core/accesso.js');
      const s = JSON.parse(localStorage.getItem('llitalia.segnalazioni'));
      const corpo = await a.conFirma({
        token: s.token, passaA: '', titolo: 'Scarico doccia lento', testo: 'Prova', commessa: 'MNG', ambito: 'Alloggio', piano: 'P1', unita: '7B', parteComune: '',
        dataIntervento: new Date().toISOString(), idDispositivo: 'dispositivo-prova-0665', versioneApp: '0.66.5', foto: [], ...c,
      }, 'segnalazioni');
      const r = await fetch(s.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
      let esito = '';
      try { esito = (await r.json()).esito || ''; } catch { esito = ''; }
      return { stato: r.status, esito };
    }, campi);
    const riga = () => [...archivio.segnalazioni.values()].find(r => r.IdSegnalazione === SEG) || {};
    const attendi = async (cond, ms = 15000) => {
      const fine = Date.now() + ms;
      while (Date.now() < fine) {
        if (await cond()) return true;
        await new Promise(r => setTimeout(r, 200));
      }
      return Boolean(await cond());
    };
    // Apre la scheda dopo aver letto l'elenco (destinatari e supervisori arrivano con lui).
    const apriScheda = async p => {
      await p.goto(`${app.indirizzo}/index.html#/segnalazioni`);
      await aiuto.attendi(p, () => /aggiornato/.test((document.querySelector('#segn-lettura') || {}).innerText || ''), 'elenco letto', 20000);
      await p.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${SEG}`);
      await p.waitForSelector('#segn-titolo-scheda', { timeout: 15000 });
      await p.waitForTimeout(300);
    };
    const comandi = p => p.evaluate(() => ({
      passa: Boolean(document.querySelector('#passa')),
      chiudi: Boolean(document.querySelector('#chiudi')),
      finito: Boolean(document.querySelector('#finito')),
      supervisore: Boolean(document.querySelector('#a-supervisore')),
    }));
    const elenco = p => p.evaluate(() => {
      const s = document.querySelector('#a-passa');
      if (!s) return null;
      return {
        gruppi: [...s.querySelectorAll('optgroup')].map(g => ({ g: g.label, n: [...g.querySelectorAll('option')].map(o => o.value) })),
        tutti: [...s.options].map(o => o.value).filter(Boolean),
        primo: (s.querySelector('option[value]:not([value=""])') || {}).value || '',
      };
    });
    const passa = async (p, a, testo) => {
      await p.fill('#a-testo', testo);
      await p.selectOption('#a-passa', a);
      await p.click('#passa');
    };

    // --- Apertura: tocca all'operaio ---------------------------------------------
    const T = await dispositivo(TITOLARE, PC);
    const t = T.pagina;
    const aperta = await passoFirmato(t, { azione: 'apertura', idClient: 'cli-passa-apre', idSegnalazione: SEG, operatore: TITOLARE, passaA: OPERAIO });
    registro.controlla('aperta e passata a Operaio Prova', aperta.stato === 200 && riga().ToccaA === OPERAIO, JSON.stringify(aperta));

    // --- 1 L'operaio: un solo «Passa», supervisori in cima -----------------------
    registro.titolo('1 Operaio Prova (non supervisiona): solo «Passa», un elenco solo coi responsabili in cima');
    const O = await dispositivo(OPERAIO, TELEFONO);
    const o = O.pagina;
    await apriScheda(o);
    const cO = await comandi(o);
    registro.controlla('solo «Passa»: niente «Risolto, chiudi», niente «Lavoro finito» né il suo menù',
      cO.passa && !cO.chiudi && !cO.finito && !cO.supervisore, JSON.stringify(cO));
    const eO = await elenco(o);
    registro.dice('elenco di «Passa»', JSON.stringify(eO && eO.gruppi));
    const doppi = eO ? eO.tutti.filter((n, i) => eO.tutti.indexOf(n) !== i) : ['?'];
    registro.controlla('in cima «Possono chiudere» coi due supervisori, poi «Altri» con gli altri',
      Boolean(eO) && eO.gruppi.length === 2 && eO.gruppi[0].g === 'Possono chiudere'
      && [...eO.gruppi[0].n].sort().join('|') === [CAPO, TITOLARE].sort().join('|')
      && eO.gruppi[1].g === 'Altri' && eO.gruppi[1].n.includes(OPERAIO) && eO.gruppi[1].n.includes(IDRAULICO),
      JSON.stringify(eO && eO.gruppi));
    const vuota = await o.$eval('#a-passa', s => ({ testo: s.options[0].textContent, valore: s.options[0].value })).catch(() => null);
    registro.controlla('il menu parte da «Scegli…», senza un valore', !!vuota && vuota.testo === 'Scegli…' && vuota.valore === '', JSON.stringify(vuota));
    registro.controlla('ogni nome compare una volta sola, e il primo dopo «Scegli…» è un responsabile',
      doppi.length === 0 && Boolean(eO) && [CAPO, TITOLARE].includes(eO.primo), `doppi ${doppi.join(',')} · primo ${eO && eO.primo}`);

    // --- 6 Schermate del pannello (telefono) -------------------------------------
    // Il menù a tendina vero non si fotografa: per la seconda schermata la tendina
    // si mostra come elenco aperto (size), solo per la foto.
    const fotoTelefono = async tema => {
      await o.evaluate(x => window.temaApp.imposta(x), tema);
      await o.waitForTimeout(250);
      await o.evaluate(() => document.querySelector('#segn-azioni').scrollIntoView({ block: 'start' }));
      await o.waitForTimeout(150);
      const nome = tema === 'scuro' ? 'Scuro' : 'Chiaro';
      await o.screenshot({ path: path.join(CARTELLA, `App0665PannelloPassa390${nome}.png`) });
      await o.evaluate(() => { const s = document.querySelector('#a-passa'); s.size = Math.min(s.options.length + s.querySelectorAll('optgroup').length, 10); });
      await o.waitForTimeout(150);
      await o.evaluate(() => document.querySelector('#a-passa').scrollIntoView({ block: 'center' }));
      await o.screenshot({ path: path.join(CARTELLA, `App0665PannelloPassaElenco390${nome}.png`) });
      await o.evaluate(() => { document.querySelector('#a-passa').size = 0; });
    };
    await fotoTelefono('chiaro');
    await fotoTelefono('scuro');
    await o.evaluate(() => window.temaApp.imposta('chiaro'));

    // Correzioni del Designer (15/12/2026): etichetta, «Passa» da solo a tutta
    // larghezza, niente sotto la barra fissa in fondo alla pagina.
    registro.titolo('1b Testi e barra al telefono: «A chi la passi», «Passa» a tutta larghezza, fondo libero');
    const barra = await o.evaluate(() => {
      const passa = document.querySelector('#passa').getBoundingClientRect();
      const b = document.querySelector('#barra-scheda').getBoundingClientRect();
      return { etichetta: (document.querySelector('label[for="a-passa"]') || {}).textContent || '', passa: Math.round(passa.width), barra: Math.round(b.width) };
    });
    registro.controlla('etichetta del campo «A chi la passi»', barra.etichetta === 'A chi la passi', barra.etichetta);
    registro.controlla('«Passa» da solo: a tutta larghezza della barra (meno i 12 px per lato)', barra.passa >= barra.barra - 24 - 2, JSON.stringify(barra));
    const fondo = async tema => {
      await o.evaluate(x => window.temaApp.imposta(x), tema);
      await o.waitForTimeout(250);
      await o.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await o.waitForTimeout(250);
      const m = await o.evaluate(() => {
        const cima = document.querySelector('#barra-scheda').getBoundingClientRect().top;
        const pulsanti = [...document.querySelectorAll('#vista a.btn, #vista button.btn')].filter(x => !x.closest('#barra-scheda') && x.offsetParent);
        const ultimo = pulsanti.at(-1);
        const r = ultimo.getBoundingClientRect();
        return { ultimo: ultimo.textContent.trim(), fondo: Math.round(r.bottom), cima: Math.round(cima), coperti: pulsanti.filter(x => { const q = x.getBoundingClientRect(); return q.bottom > cima && q.top < window.innerHeight; }).map(x => x.textContent.trim()) };
      });
      await o.screenshot({ path: path.join(CARTELLA, `App0665PannelloPassaFondo390${tema === 'scuro' ? 'Scuro' : 'Chiaro'}.png`) });
      return m;
    };
    const fondoChiaro = await fondo('chiaro');
    await fondo('scuro');
    await o.evaluate(() => window.temaApp.imposta('chiaro'));
    registro.controlla('scorsa fino in fondo, nessun pulsante della pagina resta sotto la barra fissa (l\'ultimo è «Torna a [cantiere]»: con un cantiere «Torna alle segnalazioni» non c\'è più, ritocco n. 66)',
      fondoChiaro.coperti.length === 0 && fondoChiaro.fondo <= fondoChiaro.cima && /^Torna a /.test(fondoChiaro.ultimo) && fondoChiaro.ultimo !== 'Torna alle segnalazioni', JSON.stringify(fondoChiaro));

    // --- 2 L'operaio passa al capo cantiere --------------------------------------
    registro.titolo('2 Operaio Prova la passa dall\'elenco a Capo Cantiere Prova');
    await apriScheda(o);
    await passa(o, CAPO, 'Fatta la mia parte, controlla tu');
    await o.waitForSelector('.conferma-fatto, [role="status"]', { timeout: 5000 }).catch(() => {});
    const conferma = (await o.innerText('body')).match(/Passata a Capo Cantiere Prova\./);
    registro.controlla('conferma «Passata a Capo Cantiere Prova.» (con «Annulla»)', Boolean(conferma));
    const alCapo = await attendi(() => riga().ToccaA === CAPO, 30000);
    registro.controlla('sul server tocca a Capo Cantiere Prova, e resta aperta', alCapo && riga().Stato !== 'Chiusa', JSON.stringify({ tocca: riga().ToccaA, stato: riga().Stato }));

    // --- 3 Il capo cantiere: chiude o passa ---------------------------------------
    registro.titolo('3 Capo Cantiere Prova (supervisiona): «Risolto, chiudi» e «Passa»; la passa all\'idraulico');
    const K = await dispositivo(CAPO, TELEFONO);
    const k = K.pagina;
    await apriScheda(k);
    const cK = await comandi(k);
    registro.controlla('Capo Cantiere Prova vede «Risolto, chiudi» e «Passa», niente «Lavoro finito»', cK.passa && cK.chiudi && !cK.finito, JSON.stringify(cK));
    await passa(k, IDRAULICO, 'Serve l\'idraulico');
    const allIdraulico = await attendi(() => riga().ToccaA === IDRAULICO, 30000);
    registro.controlla('sul server tocca a Idraulico Prova', allIdraulico, riga().ToccaA);

    // --- 4 L'idraulico passa al titolare ------------------------------------------
    registro.titolo('4 Idraulico Prova (non supervisiona): niente «Risolto, chiudi»; la passa a Titolare Prova');
    const I = await dispositivo(IDRAULICO, TELEFONO);
    const i = I.pagina;
    await apriScheda(i);
    const cI = await comandi(i);
    registro.controlla('Idraulico Prova: solo «Passa»', cI.passa && !cI.chiudi && !cI.finito, JSON.stringify(cI));
    await passa(i, TITOLARE, 'Scarico rifatto');
    const alTitolare = await attendi(() => riga().ToccaA === TITOLARE, 30000);
    registro.controlla('sul server tocca a Titolare Prova', alTitolare, riga().ToccaA);

    // --- 5 Il titolare chiude (da PC) e schermate a 1536 ---------------------------
    registro.titolo('5 Titolare Prova (supervisiona, da PC) la chiude');
    await apriScheda(t);
    const cT = await comandi(t);
    registro.controlla('Titolare Prova vede «Risolto, chiudi» e «Passa»', cT.passa && cT.chiudi && !cT.finito, JSON.stringify(cT));
    for (const tema of ['chiaro', 'scuro']) {
      await t.evaluate(x => window.temaApp.imposta(x), tema);
      await t.waitForTimeout(250);
      await t.evaluate(() => document.querySelector('#segn-azioni').scrollIntoView({ block: 'center' }));
      await t.waitForTimeout(150);
      await t.screenshot({ path: path.join(CARTELLA, `App0665PannelloPassa1536${tema === 'scuro' ? 'Scuro' : 'Chiaro'}.png`) });
    }
    await t.evaluate(() => window.temaApp.imposta('chiaro'));
    await t.click('#chiudi');
    const chiusa = await attendi(() => riga().Stato === 'Chiusa', 30000);
    registro.controlla('sul server chiusa, chiusa da Titolare Prova', chiusa && riga().ChiusaDa === TITOLARE, JSON.stringify({ stato: riga().Stato, da: riga().ChiusaDa }));
    registro.dice('schermate', fs.readdirSync(CARTELLA).join(', '));

    // --- 7 Console -----------------------------------------------------------------
    const errori = tutti.flatMap(x => x.errori);
    registro.controlla('0 errori in console', errori.length === 0, errori.slice(0, 3).join(' | '));
    for (const x of tutti) await x.contesto.close().catch(() => {});
  },
};
