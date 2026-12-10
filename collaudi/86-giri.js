// Il riquadro «Giri» della Home da PC, per chi amministra (0.64.0, parte B §1).
//
// Il flow finto risponde con le funzioni VERE (identità, accesso, giri) e la
// lista GiriEsiti finta di funzioni/collaudi/lista-giri-finta.js. Persone e
// giri inventati.
//
// PREVISIONE, scritta prima di girarlo:
//  1  chi amministra, da PC a 1920: riquadro «Giri · 3 da guardare» nella
//     colonna di destra, 6 righe in quest'ordine: Archiviazione delle foto
//     (Fermo), Guardia notturna (Fermo, «non è ripartito: previsto una volta
//     al giorno»), Conteggi dei fornitori (Da guardare, con «Da fare: …»),
//     poi Ordini della settimana, Controllo delle fatture della sera, Bolle in
//     arrivo (Andato bene). Ogni stato ha icona e parola; a video nessun
//     «Con avvisi», nessun nome di lista;
//  2  chi non amministra, da PC: niente riquadro e nessuna richiesta a /giri;
//  3  chi amministra, al telefono: niente riquadro, nessuna richiesta a /giri;
//  4  tutti i giri a posto: «Giri · tutto a posto», 6 righe «Andato bene»;
//  5  funzione non ancora distribuita (404): niente riquadro e niente errori
//     a video; lista che non risponde: la riga «non si legge ora»;
//  6  schermate a 1920 e 1536, chiaro e scuro: testi ≥ 4,5:1, niente sotto i
//     14 px, nessuno scorrimento orizzontale;
//  7  0 errori in console (tranne il 404 voluto del punto 5).
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');
const { SCANSIONE_TESTI } = require('./scansioni');

const TOKEN = 'LLI-SEGN-collaudo-0640-giri';
const CARTELLA = path.join(__dirname, 'materiale', 'schermate0640-giri');
const PC = { viewport: { width: 1920, height: 1080 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const PERSONE = [
  { nome: 'Capo Prova', ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve', 'amministra'] },
  { nome: 'Operaio Uno', ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve'] },
];

module.exports = {
  nome: 'Giri: il riquadro dello stato dei giri per chi amministra (0.64.0)',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeGiri } = await imp('src/liste-giri.js');
    const { creaGiri } = await imp('src/giri.js');
    const { creaListaGiriFinta, corseDiProva, ORA_COLLAUDO } = await imp('collaudi/lista-giri-finta.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const sito = 'https://esempio.sharepoint.invalid/sites/prova';
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const acc = creaAccesso({ identita, token: TOKEN });
    // La lista si può cambiare a metà collaudo (tutto a posto, guasto).
    const leva = { righe: corseDiProva(), guasto: null, assente: false };
    const giri = creaGiri({
      identita, token: TOKEN, ora: () => ORA_COLLAUDO,
      liste: creaListeGiri({ sito, chiama: (...a) => creaListaGiriFinta({ righe: leva.righe, guasto: leva.guasto }).chiama(...a) }),
    });
    const aGiri = [];
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/giri')) {
        aGiri.push(dati && dati.impronta);
        if (leva.assente) return { stato: 404, corpo: {} };
        return giri.gestisci(dati);
      }
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/segnalazioni-ricevitore')) return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const iniziali = await identita.elencoPersone();
    const idDi = nome => iniziali.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, opzioni, { amministra = false } = {}) {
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
      if (amministra) identita.scorta.add(impronta);
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      await t.pagina.reload();
      t.impronta = impronta;
      return t;
    }
    const apriHome = async (t, attesa = '') => {
      await t.pagina.goto(`${app.indirizzo}/index.html#/home`);
      await t.pagina.reload();
      if (attesa) await t.pagina.waitForSelector(attesa, { timeout: 20000 });
      await t.pagina.waitForTimeout(1200);
    };
    const leggi = t => t.pagina.evaluate(() => {
      const s = document.querySelector('#riquadro-giri');
      if (!s) return null;
      return {
        titolo: s.querySelector('h2').textContent.replace(/\s+/g, ' ').trim(),
        colonna: s.closest('.home-colonna-altro') ? 'destra' : (s.closest('.home-colonna-tocca') ? 'sinistra' : ''),
        righe: [...s.querySelectorAll('.gir-riga')].map(r => ({
          giro: r.querySelector('.rie-titolo').textContent.trim(),
          stato: r.dataset.stato,
          parola: r.querySelector('.gir-stato').textContent.trim(),
          icona: Boolean(r.querySelector('.gir-stato svg')),
          testo: r.innerText.replace(/\s+/g, ' ').trim(),
        })),
        tutto: s.innerText,
      };
    });
    async function guarda(t, nome, larghezza, altezza) {
      await t.pagina.setViewportSize({ width: larghezza, height: altezza });
      await t.pagina.waitForTimeout(300);
      for (const tema of ['chiaro', 'scuro']) {
        await t.pagina.evaluate(x => window.temaApp.imposta(x), tema);
        await t.pagina.waitForTimeout(200);
        const tx = await t.pagina.evaluate(SCANSIONE_TESTI);
        const largo = await t.pagina.evaluate(l => Math.max(document.documentElement.scrollWidth, window.innerWidth) - l, larghezza);
        const dove = `${nome} a ${larghezza}, tema ${tema}`;
        registro.controlla(`${dove}: ogni testo (${tx.misurati}) ≥ 4,5:1 (3:1 se grande)`, tx.misurati > 0 && tx.guasti.length === 0, tx.guasti.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.rapporto}`).join(' | '));
        registro.controlla(`${dove}: nessun testo sotto i 14 px`, tx.piccoli.length === 0, tx.piccoli.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.px}`).join(' | '));
        registro.controlla(`${dove}: nessuno scorrimento orizzontale`, largo <= 0, `${largo} px in più`);
        fs.mkdirSync(CARTELLA, { recursive: true });
        await t.pagina.screenshot({ path: path.join(CARTELLA, `${nome}-${larghezza}-${tema}.png`), fullPage: true });
      }
      await t.pagina.evaluate(() => window.temaApp.imposta('chiaro'));
    }

    registro.titolo('1 · Chi amministra, da PC');
    const capo = await dispositivo('Capo Prova', PC, { amministra: true });
    await apriHome(capo, '#riquadro-giri');
    const h = await leggi(capo);
    registro.dice('righe', h ? h.righe.map(r => `${r.giro} [${r.parola}]`).join(' · ') : '—');
    registro.controlla('titolo «Giri · 3 da guardare», nella colonna di destra', h && h.titolo === 'Giri · 3 da guardare' && h.colonna === 'destra', h && `${h.titolo} · ${h.colonna}`);
    registro.controlla('6 righe, i fermi e da guardare per primi',
      h && JSON.stringify(h.righe.map(r => r.giro)) === JSON.stringify(['Archiviazione delle foto', 'Guardia notturna', 'Conteggi dei fornitori', 'Ordini della settimana', 'Controllo delle fatture della sera', 'Bolle in arrivo']));
    registro.controlla('stati a video: Fermo, Fermo, Da guardare, poi Andato bene; ognuno con icona',
      h && JSON.stringify(h.righe.map(r => r.parola)) === JSON.stringify(['Fermo', 'Fermo', 'Da guardare', 'Andato bene', 'Andato bene', 'Andato bene']) && h.righe.every(r => r.icona));
    registro.controlla('il giro non partito dice perché', h && /non è ripartito: previsto una volta al giorno/.test(h.righe[1].testo), h && h.righe[1].testo);
    registro.controlla('«Da fare: …» sul giro che ha lasciato qualcosa', h && /Da fare: Un conteggio senza listino/.test(h.righe[2].testo));
    registro.controlla('a video niente «Con avvisi», «Ok» né nomi di lista', h && !/Con avvisi|\bOk\b|GiriEsiti/.test(h.tutto));
    await guarda(capo, 'giri-da-guardare', 1920, 1080);
    await guarda(capo, 'giri-da-guardare', 1536, 864);

    registro.titolo('2 · Chi non amministra, da PC');
    const prima = aGiri.length;
    const uno = await dispositivo('Operaio Uno', PC);
    await apriHome(uno);
    registro.controlla('niente riquadro', (await leggi(uno)) === null);
    registro.controlla('e nessuna richiesta a /giri dal suo dispositivo', !aGiri.slice(prima).includes(uno.impronta));

    registro.titolo('3 · Chi amministra, al telefono');
    await capo.pagina.setViewportSize(TELEFONO.viewport);
    const primaTel = aGiri.length;
    await capo.pagina.goto(`${app.indirizzo}/index.html#/home`);
    await capo.pagina.reload();
    await capo.pagina.waitForTimeout(1200);
    registro.controlla('al telefono niente riquadro e nessuna richiesta', (await leggi(capo)) === null && aGiri.length === primaTel);
    await capo.pagina.setViewportSize(PC.viewport);

    registro.titolo('4 · Tutto a posto');
    leva.righe = corseDiProva().map(r => ({ ...r, Esito: 'Ok', Inizio: new Date(ORA_COLLAUDO - 3600000).toISOString(), DaFare: '' }));
    await apriHome(capo, '#riquadro-giri');
    const ok = await leggi(capo);
    registro.controlla('«Giri · tutto a posto», 6 righe «Andato bene»', ok && ok.titolo === 'Giri · tutto a posto' && ok.righe.length === 6 && ok.righe.every(r => r.parola === 'Andato bene'), ok && ok.titolo);
    await guarda(capo, 'giri-tutto-a-posto', 1920, 1080);

    registro.titolo('5 · Funzione assente, lista che non risponde');
    leva.assente = true;
    await apriHome(capo);
    registro.controlla('funzione non distribuita (404): niente riquadro', (await leggi(capo)) === null);
    leva.assente = false;
    leva.guasto = 404;
    await apriHome(capo);
    registro.controlla('lista non ancora creata (404 della lista): niente riquadro', (await leggi(capo)) === null);
    leva.guasto = 503;
    await apriHome(capo, '#riquadro-giri');
    const guasto = await leggi(capo);
    registro.controlla('lista che non risponde: «non si legge ora»', guasto && /non si legge ora/.test(guasto.tutto), guasto && guasto.tutto);

    // Il 404, il 502 (lista non ancora creata, 0.64.0) e il 503 del punto 5 sono voluti: il browser li scrive in console.
    const errori = tutti.flatMap(t => t.errori || []).filter(e => !/Failed to load resource.*(404|502|503)/.test(String(e)));
    registro.controlla('nessun errore in console (oltre al 404, al 502 e al 503 voluti)', errori.length === 0, errori.slice(0, 5).join(' | '));
    for (const t of tutti) await t.contesto.close().catch(() => {});
  },
};
