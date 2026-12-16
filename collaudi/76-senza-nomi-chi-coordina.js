// Collaudo 76 — Chi coordina senza nomi nel codice (0.63.0, consegna §12,
// decisione del Responsabile App del 09/12/2026 alle 20:0x): `COORDINANO` si
// toglie; chi non è registrato in `Persone` non supervisiona niente; se nessuno
// supervisiona, l'unico ripiego è il ruolo amministra.
//
// Il flow finto risponde con le funzioni VERE (identita, accesso, regole) su
// tabelle e archivio in memoria. Persone e dati inventati.
//
// PREVISIONE, scritta prima di girarlo (sul codice di 52fccc6 l'elenco c'è e il
// dispositivo non registrato col nome di chi coordina chiude: rosso):
//  1  né l'app né le funzioni esportano un elenco COORDINANO;
//  2  un dispositivo NON registrato che usa il nome di chi supervisiona: per
//     l'app non coordina e non ha supervisori da mettere in cima a «Passa»;
//     la sua chiusura diretta riceve dal server 403 `chiusura_non_ammessa`, la
//     sua riapertura 403 `operatore_non_ammesso`; la segnalazione resta com'è;
//  3  lo stesso nome da un dispositivo registrato chiude: 200;
//  4  coi livelli salvati e nessuno a Supervisiona sulle Segnalazioni, il
//     dispositivo registrato di un operaio legge come supervisore chi
//     amministra («Capo Prova»), e chi amministra chiude [dalla 0.66.7: nessun
//     supervisore e chi amministra non chiude, regola di Francesco del 15/12]; dato Supervisiona a
//     «Operaio Tre», il ripiego sparisce e chi amministra non chiude più;
//  5  0 errori in console oltre ai 403 voluti.
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0630';
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const PERSONE = [
  { nome: 'Capo Prova', ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve', 'coordina', 'amministra'] },
  { nome: 'Operaio Uno', ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve'] },
  { nome: 'Operaio Tre', ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['riceve'] },
];

module.exports = {
  nome: 'Chi coordina senza nomi nel codice: chi non è registrato non chiude, ripiego su chi amministra',

  async esegui({ browser, app, flow, registro, aiuto }) {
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

    async function dispositivo(nome, { registra = true } = {}) {
      const t = await nuovoTelefono(browser, TELEFONO);
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(({ s, n }) => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: n }));
      }, { s: segn, n: nome });
      if (registra) {
        const impronta = await t.pagina.evaluate(async n => {
          const a = await import('./core/accesso.js');
          const { idDispositivo } = await import('./core/dispositivo.js');
          await a.chiamaAccesso('chiedi', { nome: n, tipo: 'telefono', idDispositivo: await idDispositivo() });
          return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
        }, `Dispositivo di ${nome}`);
        const riga = await identita.dispositivo(impronta);
        await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(nome) });
        await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      }
      await t.pagina.reload();
      await t.pagina.waitForTimeout(300);
      return t;
    }
    // Un passo costruito a mano: firmato come lo firma l'app, o senza firma
    // (come un dispositivo non registrato a interruttore spento).
    const passo = (p, campi, firmato) => p.evaluate(async ({ c, f }) => {
      const a = await import('./core/accesso.js');
      const s = JSON.parse(localStorage.getItem('llitalia.segnalazioni'));
      const grezzo = {
        token: s.token, passaA: '', titolo: 'Prova senza nomi', testo: 'Prova', commessa: 'MNG', ambito: 'Alloggio', piano: 'P1', unita: '7B', parteComune: '',
        dataIntervento: new Date().toISOString(), idDispositivo: 'dispositivo-prova-0760', versioneApp: '0.63.0', foto: [], ...c,
      };
      const corpo = f ? await a.conFirma(grezzo, 'segnalazioni') : grezzo;
      const r = await fetch(s.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
      let esito = '';
      try { esito = (await r.json()).esito || ''; } catch { esito = ''; }
      return { stato: r.status, esito };
    }, { c: campi, f: firmato });
    let n = 0;
    const idc = () => `cli-0760-${String(++n).padStart(4, '0')}`;
    const stato = id => ([...archivio.segnalazioni.values()].find(r => r.IdSegnalazione === id) || {}).Stato;
    const apri = (p, id, operatore) => passo(p, { azione: 'apertura', idClient: idc(), idSegnalazione: id, operatore }, true);
    const chiudi = (p, id, operatore, firmato) => passo(p, { azione: 'chiusura', idClient: idc(), idSegnalazione: id, operatore, testo: 'Fatto' }, firmato);

    // --- 1 Nessun elenco di nomi ------------------------------------------------------
    registro.titolo('1 Né l\'app né le funzioni hanno un elenco di chi coordina');
    const C = await dispositivo('Capo Prova');
    const c = C.pagina;
    const nellApp = await c.evaluate(async () => {
      const imp = await import('./modules/segnalazioni/impostazioni.js');
      const ind = await import('./modules/segnalazioni/index.js');
      return { imp: imp.COORDINANO === undefined, ind: ind.COORDINANO === undefined };
    });
    registro.controlla('app: nessun COORDINANO', nellApp.imp && nellApp.ind, JSON.stringify(nellApp));
    registro.controlla('funzioni: nessun COORDINANO', regole.COORDINANO === undefined);

    // --- 2 Dispositivo non registrato col nome di chi supervisiona -----------------------
    registro.titolo('2 Non registrato, col nome di chi supervisiona: non chiude, non riapre');
    const a1 = await apri(c, 'seg-0760-a', 'Capo Prova');
    registro.controlla('apertura dal dispositivo registrato di chi supervisiona', a1.esito === 'ok', JSON.stringify(a1));
    const N = await dispositivo('Capo Prova', { registra: false });
    const nn = N.pagina;
    const vistaN = await nn.evaluate(async () => {
      const m = await import('./modules/segnalazioni/index.js');
      return { coordina: m.coordina('Capo Prova'), supervisori: m.supervisoriPassaggio() };
    });
    registro.controlla('per l\'app non coordina e non ha supervisori fissi', vistaN.coordina === false && Array.isArray(vistaN.supervisori) && vistaN.supervisori.length === 0, JSON.stringify(vistaN));
    const noChiude = await chiudi(nn, 'seg-0760-a', 'Capo Prova', false);
    registro.controlla('chiusura senza firma: 403 chiusura_non_ammessa, la segnalazione resta aperta',
      noChiude.stato === 403 && noChiude.esito === 'chiusura_non_ammessa' && stato('seg-0760-a') === 'Aperta', `${JSON.stringify(noChiude)} · ${stato('seg-0760-a')}`);

    // --- 3 Lo stesso nome, registrato, chiude ----------------------------------------------
    registro.titolo('3 Dal dispositivo registrato chiude; la riapertura senza firma è rifiutata');
    const si = await chiudi(c, 'seg-0760-a', 'Capo Prova', true);
    registro.controlla('chiusura firmata: ok, chiusa', si.esito === 'ok' && stato('seg-0760-a') === 'Chiusa', `${JSON.stringify(si)} · ${stato('seg-0760-a')}`);
    const noRiapre = await passo(nn, { azione: 'riapertura', idClient: idc(), idSegnalazione: 'seg-0760-a', operatore: 'Capo Prova', testo: 'di nuovo' }, false);
    registro.controlla('riapertura senza firma: 403 operatore_non_ammesso, resta chiusa',
      noRiapre.stato === 403 && noRiapre.esito === 'operatore_non_ammesso' && stato('seg-0760-a') === 'Chiusa', `${JSON.stringify(noRiapre)} · ${stato('seg-0760-a')}`);

    // --- 4 Il ripiego su chi amministra -----------------------------------------------------
    // Dalla 0.66.7 (Francesco, 15/12/2026: «amministra» apre solo persone e
    // dispositivi) il ripiego su chi amministra non c'è più: senza nessuno a
    // Supervisiona non chiude nessuno e non ci sono supervisori da proporre.
    registro.titolo('4 Nessuno a Supervisiona: niente ripiego su chi amministra (0.66.7)');
    for (const p of await identita.elencoPersone()) {
      if (p.livelli.segnalazioni === 'supervisiona') await identita.salvaPersona({ ...p, scriviLivelli: true, livelli: { ...p.livelli, segnalazioni: 'lavora' } });
    }
    const U = await dispositivo('Operaio Uno');
    const sup = await U.pagina.evaluate(async () => {
      await (await import('./modules/segnalazioni/invio.js')).leggiDestinatari();
      return (await import('./modules/segnalazioni/index.js')).supervisoriPassaggio();
    });
    registro.controlla('l\'operaio registrato non legge supervisori (niente ripiego)', JSON.stringify(sup) === '[]', JSON.stringify(sup));
    await apri(c, 'seg-0760-b', 'Capo Prova');
    const ripiego = await chiudi(c, 'seg-0760-b', 'Capo Prova', true);
    registro.controlla('chi amministra non chiude: 403 chiusura_non_ammessa', ripiego.stato === 403 && ripiego.esito === 'chiusura_non_ammessa' && stato('seg-0760-b') === 'Aperta', `${JSON.stringify(ripiego)} · ${stato('seg-0760-b')}`);
    const tre = (await identita.elencoPersone()).find(p => p.nome === 'Operaio Tre');
    await identita.salvaPersona({ ...tre, scriviLivelli: true, livelli: { ...tre.livelli, segnalazioni: 'supervisiona' } });
    await apri(c, 'seg-0760-c', 'Capo Prova');
    const senzaRipiego = await chiudi(c, 'seg-0760-c', 'Capo Prova', true);
    registro.controlla('con un supervisore il ripiego non vale: 403 chiusura_non_ammessa',
      senzaRipiego.stato === 403 && senzaRipiego.esito === 'chiusura_non_ammessa' && stato('seg-0760-c') === 'Aperta', `${JSON.stringify(senzaRipiego)} · ${stato('seg-0760-c')}`);
    registro.controlla('e l\'elenco dei supervisori è «Operaio Tre»', JSON.stringify(await identita.supervisoriSegnalazioni()) === JSON.stringify(['Operaio Tre']));

    // --- Console --------------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controllaConsole(tutti.flatMap(x => x.errori), ['status of 403 (Forbidden)']);
    for (const x of tutti) await x.contesto.close();
  },
};
