// Collaudo 77 — Chi apre senza nomi nel codice (0.63.0, decisione del
// Responsabile App del 09/12/2026, con la stessa regola della consegna §12):
// `POSSONO_APRIRE` si toglie; chi non è registrato in `Persone` non apre
// segnalazioni e non cambia la data dei to do; apre chi ha il ruolo «apre».
//
// Il flow finto risponde con le funzioni VERE (identita, accesso, regole) su
// tabelle e archivio in memoria. Persone e dati inventati.
//
// PREVISIONE, scritta prima di girarlo (sul codice di d4c8312 l'elenco c'è e il
// dispositivo non registrato col nome di chi apriva apre: rosso):
//  1  né l'app né le funzioni esportano un elenco POSSONO_APRIRE;
//  2  un dispositivo NON registrato col nome di chi ha «apre»: per l'app non
//     apre, «Nuova segnalazione» mostra la frase del dispositivo da registrare
//     e nessun modulo; la sua apertura diretta riceve dal server 403
//     `operatore_non_ammesso` e non scrive niente;
//  3  un dispositivo registrato SENZA il ruolo «apre»: la frase dei permessi,
//     nessun modulo, 403 dal server;
//  4  lo stesso nome del punto 2, da un dispositivo registrato: il modulo c'è e
//     l'apertura è «ok»;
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
  nome: 'Chi apre senza nomi nel codice: chi non è registrato non apre',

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

    async function dispositivo(nome, { registra = true, opzioni = TELEFONO } = {}) {
      const t = await nuovoTelefono(browser, opzioni);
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
    const passo = (p, campi, firmato) => p.evaluate(async ({ c, f }) => {
      const a = await import('./core/accesso.js');
      const s = JSON.parse(localStorage.getItem('llitalia.segnalazioni'));
      const grezzo = {
        token: s.token, passaA: '', titolo: 'Prova senza nomi', testo: 'Prova', commessa: 'MNG', ambito: 'Alloggio', piano: 'P1', unita: '7B', parteComune: '',
        dataIntervento: new Date().toISOString(), idDispositivo: 'dispositivo-prova-0770', versioneApp: '0.63.0', foto: [], ...c,
      };
      const corpo = f ? await a.conFirma(grezzo, 'segnalazioni') : grezzo;
      const r = await fetch(s.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
      let esito = '';
      try { esito = (await r.json()).esito || ''; } catch { esito = ''; }
      return { stato: r.status, esito };
    }, { c: campi, f: firmato });
    let n = 0;
    const idc = () => `cli-0770-${String(++n).padStart(4, '0')}`;
    const esiste = id => [...archivio.segnalazioni.values()].some(r => r.IdSegnalazione === id);
    const apri = (p, id, operatore, firmato) => passo(p, { azione: 'apertura', idClient: idc(), idSegnalazione: id, operatore }, firmato);
    const vistaNuova = async p => {
      await p.evaluate(() => { location.hash = '#/segnalazioni/nuova'; });
      await p.waitForTimeout(400);
      return p.evaluate(async () => {
        const m = await import('./modules/segnalazioni/index.js');
        const v = document.querySelector('#vista');
        const imp = document.querySelector('#segn-apri-impostazioni');
        return {
          modulo: Boolean(document.querySelector('#form-nuova')), testo: v ? v.textContent.replace(/\s+/g, ' ') : '', frasi: m.FRASI_APRIRE,
          impostazioni: imp ? `${imp.textContent.trim()}→${imp.getAttribute('href')}` : '',
        };
      });
    };

    // --- 1 Nessun elenco di nomi ------------------------------------------------------
    registro.titolo('1 Né l\'app né le funzioni hanno un elenco di chi apre');
    const N = await dispositivo('Operaio Uno', { registra: false });
    const nn = N.pagina;
    const nellApp = await nn.evaluate(async () => {
      const imp = await import('./modules/segnalazioni/impostazioni.js');
      const ind = await import('./modules/segnalazioni/index.js');
      return { imp: imp.POSSONO_APRIRE === undefined, ind: ind.POSSONO_APRIRE === undefined };
    });
    registro.controlla('app: nessun POSSONO_APRIRE', nellApp.imp && nellApp.ind, JSON.stringify(nellApp));
    registro.controlla('funzioni: nessun POSSONO_APRIRE', regole.POSSONO_APRIRE === undefined);

    // --- 2 Non registrato, col nome di chi apre ---------------------------------------
    registro.titolo('2 Non registrato, col nome di chi ha «apre»: non apre');
    const puoN = await nn.evaluate(async () => (await import('./modules/segnalazioni/index.js')).puoAprire('Operaio Uno'));
    registro.controlla('per l\'app non apre', puoN === false, String(puoN));
    const vN = await vistaNuova(nn);
    registro.controlla('«Nuova segnalazione»: «Per aprire segnalazioni, registra questo telefono.», «Apri le impostazioni», l\'elenco; niente modulo',
      !vN.modulo && vN.testo.includes('Per aprire segnalazioni, registra questo telefono.') && vN.impostazioni === 'Apri le impostazioni→#/impostazioni'
        && vN.testo.includes('Quelle che toccano a te sono nell\'elenco.') && !vN.testo.includes('Paolo'), `${vN.testo.slice(0, 200)} · ${vN.impostazioni}`);
    const no1 = await apri(nn, 'seg-0770-a', 'Operaio Uno', false);
    registro.controlla('apertura senza firma: 403 operatore_non_ammesso, niente scritto',
      no1.stato === 403 && no1.esito === 'operatore_non_ammesso' && !esiste('seg-0770-a'), JSON.stringify(no1));
    const no1b = await apri(nn, 'seg-0770-b', 'Capo Prova', false);
    registro.controlla('nemmeno col nome di chi amministra', no1b.stato === 403 && !esiste('seg-0770-b'), JSON.stringify(no1b));

    // Dal PC la frase dice «questo PC» (R8, Designer 09/12/2026 22:04).
    const NP = await dispositivo('Operaio Uno', { registra: false, opzioni: { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false } });
    await NP.pagina.evaluate(() => { location.hash = '#/segnalazioni/nuova'; });
    await NP.pagina.waitForSelector('#segn-non-apre', { timeout: 10000 }).catch(() => {});
    const pcN = await NP.pagina.evaluate(() => ({
      frase: (document.querySelector('#segn-non-apre') || {}).textContent || '',
      imp: Boolean(document.querySelector('#segn-apri-impostazioni')),
      modulo: Boolean(document.querySelector('#form-nuova')),
    }));
    registro.controlla('dal PC: «Per aprire segnalazioni, registra questo PC.», con «Apri le impostazioni», niente modulo',
      pcN.frase === 'Per aprire segnalazioni, registra questo PC.' && pcN.imp && !pcN.modulo, JSON.stringify(pcN));

    // --- 3 Registrato senza «apre» ----------------------------------------------------
    registro.titolo('3 Registrato senza il ruolo «apre»: non apre');
    const T = await dispositivo('Operaio Tre');
    const vT = await vistaNuova(T.pagina);
    registro.controlla('«Nuova segnalazione»: «Non puoi aprire segnalazioni: se ti serve, chiedi a Francesco.», senza «Apri le impostazioni»; niente modulo',
      !vT.modulo && vT.testo.includes('Non puoi aprire segnalazioni: se ti serve, chiedi a Francesco.') && !vT.impostazioni, vT.testo.slice(0, 200));
    const no2 = await apri(T.pagina, 'seg-0770-c', 'Operaio Tre', true);
    registro.controlla('apertura firmata senza ruolo: 403', no2.stato === 403 && no2.esito === 'operatore_non_ammesso' && !esiste('seg-0770-c'), JSON.stringify(no2));

    // --- 4 Lo stesso nome, registrato, apre ---------------------------------------------
    registro.titolo('4 Dal dispositivo registrato apre');
    const U = await dispositivo('Operaio Uno');
    const vU = await vistaNuova(U.pagina);
    registro.controlla('«Nuova segnalazione»: il modulo c\'è', vU.modulo, vU.testo.slice(0, 120));
    const si = await apri(U.pagina, 'seg-0770-d', 'Operaio Uno', true);
    registro.controlla('apertura firmata: ok', si.esito === 'ok' && esiste('seg-0770-d'), JSON.stringify(si));

    // --- Console --------------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controllaConsole(tutti.flatMap(x => x.errori), ['status of 403 (Forbidden)']);
    for (const x of tutti) await x.contesto.close();
  },
};
