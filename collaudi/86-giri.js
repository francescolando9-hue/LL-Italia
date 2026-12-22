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
//
// Dalla 0.65.0 l'area «Giri» della Home per aree (master DESIGN.md; Francesco,
// 10/12/2026: «1 · tutti i giri, per PC»). PREVISIONE 0.65.0, coi giri finti:
//  1  scheda «Giri», riassunto «6 giri · 3 chiedono attenzione»; in testa
//     «Chiede attenzione · 3»: Archiviazione delle foto (Errore), Guardia
//     notturna e Ordini della settimana (Non è partito: 40 ore con cadenza 24,
//     200 ore con cadenza 168, oltre la cadenza più 30 minuti), ognuno col
//     motivo; sotto «PC non indicato · 6» (la lista non ha il PC) con
//     Conteggi dei fornitori (Con avvisi), Bolle in arrivo, Controllo delle
//     fatture della sera (Gira bene); piede «Esiti scritti dai giri · …»;
//  1b con PC, orario e avvisi aggiunti alla risposta: «PC 24/7 · 5» e «PC di
//     Francesco · 2», «ogni giorno alle 07:30», «Con avvisi · 3»;
//  1c sei giri sullo stesso PC: tre righe e «Altri 3 giri»;
//  3  al telefono la stessa area, sopra le tessere;
//  4  tutti a posto: «nessuno chiede attenzione»; lista vuota: «Nessun giro
//     ha ancora scritto il suo esito.».
//
// Dal 22/12/2026 (Designer, PR 138; previsione scritta alle 17:44, prima del codice):
//  1  «Senza esito» al posto di «Non è partito»; nella scheda aperta prima il motivo
//     («L'esito doveva arrivare entro … e non è arrivato.»), poi i dati senza lo stato;
//  1b i gruppi contano le righe che hanno sotto: «PC 24/7 · 3», «PC di Francesco · 1».
//
// Dalla 0.67.0 (consegna del 16/12, A4) PREVISIONE: con GIRI_ARCHIVIO=database e il
// database irraggiungibile (errore di connessione come quello di tedious) la funzione
// risponde 503 «dato_non_disponibile», la Home mostra la riga «non si legge ora» e né a
// video né nella risposta compare il testo dell'errore (server, porta, causa).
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
  // Dalla 0.66.7 i giri li vede chi ha il modulo Decisioni, non più chi amministra
  // (regola di Francesco del 15/12/2026; scelta del Responsabile App del 16/12).
  { nome: 'Capo Prova', ufficio: '', tipo: 'persona', moduli: ['segnalazioni', 'decisioni'], ruoli: ['apre', 'riceve', 'amministra'] },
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
    const { creaListeGiri, creaDatabaseGiri } = await imp('src/liste-giri.js');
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
    const leva = { righe: corseDiProva(), guasto: null, assente: false, arricchisci: null, database: false, ultima: null };
    const giri = creaGiri({
      identita, token: TOKEN, ora: () => ORA_COLLAUDO,
      liste: creaListeGiri({ sito, chiama: (...a) => creaListaGiriFinta({ righe: leva.righe, guasto: leva.guasto }).chiama(...a) }),
    });
    // 0.67.0: lo stesso stato letto dal database, che qui non si raggiunge (come tedious
    // quando la rete è chiusa). Server inventato.
    const giriDatabase = creaGiri({
      identita, token: TOKEN, ora: () => ORA_COLLAUDO,
      liste: creaDatabaseGiri({
        interroga: async () => {
          const e = new Error('Failed to connect to dati-finti.database.invalid:1433 - getaddrinfo ENOTFOUND dati-finti.database.invalid');
          e.code = 'ESOCKET';
          throw e;
        },
      }),
    });
    const aGiri = [];
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/giri')) {
        aGiri.push(dati && dati.impronta);
        if (leva.assente) return { stato: 404, corpo: {} };
        const esito = await (leva.database ? giriDatabase : giri).gestisci(dati);
        leva.ultima = esito;
        // 1b: la risposta vera, coi campi che la lista non ha ancora (PC, orario, avvisi).
        if (leva.arricchisci && esito.corpo && Array.isArray(esito.corpo.giri)) return { ...esito, corpo: { ...esito.corpo, giri: esito.corpo.giri.map(leva.arricchisci) } };
        return esito;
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
      const scheda = s.closest('.area-scheda');
      const riga = r => ({
        giro: r.querySelector('.rie-titolo').textContent.trim(),
        stato: r.dataset.stato,
        segno: r.querySelector('.gir-segno').textContent.trim(),
        // Dalla 0.73.0 la riga è una sola (nome ed esito): cadenza, ultima corsa e PC stanno nella scheda aperta.
        sotto: (r.closest('details.gir-voce').querySelector('.gir-dettaglio').textContent || '').replace(/\s+/g, ' ').trim(),
        alta: Math.round(r.getBoundingClientRect().height),
        esito: r.querySelector('.gir-esito').textContent.trim(),
        ultima: (r.closest('details.gir-voce').querySelector('.gir-dettaglio').textContent || '').replace(/\s+/g, ' ').trim(),
        apre: Boolean(r.closest('details.gir-voce')),
      });
      return {
        area: scheda ? scheda.dataset.area : '',
        nascosta: scheda ? scheda.hidden : true,
        etichetta: scheda ? scheda.querySelector('.area-etichetta').textContent.trim() : '',
        riassunto: scheda ? scheda.querySelector('.area-riassunto').textContent.trim() : '',
        parti: [...s.querySelectorAll('.gir-parte')].map(p => ({
          titolo: p.querySelector('.gir-parte-testa') ? p.querySelector('.gir-parte-testa').textContent.replace(/\s+/g, ' ').trim() : '',
          righe: [...p.querySelectorAll(':scope > ul > li .gir-riga')].map(riga),
          altri: [...p.querySelectorAll(':scope > details.gir-altri .gir-riga')].map(riga),
          altriTesto: p.querySelector(':scope > details.gir-altri > summary') ? p.querySelector(':scope > details.gir-altri > summary').textContent.replace(/\s+/g, ' ').trim() : '',
        })),
        motivi: [...s.querySelectorAll('.gir-motivo')].map(m => m.textContent.trim()),
        piede: s.querySelector('.gir-piede') ? s.querySelector('.gir-piede').textContent.trim() : '',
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

    // L'ora del collaudo (ORA_COLLAUDO) è quella che la funzione dà in `adesso`:
    // l'app conta «Senza esito» e scrive «oggi/ieri» su quella.
    const nomi = righe => righe.map(r => r.giro);
    registro.titolo('1 · Chi amministra, da PC: la funzione di oggi (senza PC né orario)');
    const capo = await dispositivo('Capo Prova', PC, { amministra: true });
    await apriHome(capo, '#riquadro-giri');
    const h = await leggi(capo);
    registro.dice('giri', h ? h.parti.map(p => `${p.titolo}: ${p.righe.map(r => `${r.giro} [${r.esito}]`).join(', ')}`).join(' | ') : '—');
    registro.controlla('scheda dell\'area «Giri», etichetta e riassunto «6 giri · 3 chiedono attenzione»',
      h && h.area === 'giri' && !h.nascosta && h.etichetta === 'Giri' && h.riassunto === '6 giri · 3 chiedono attenzione', h && `${h.area} ${h.etichetta} «${h.riassunto}»`);
    // 0.73.0 (Designer, n. 43): «PC non indicato» non si scrive mai; il gruppo dei giri senza PC non ha titolo.
    registro.controlla('due parti: «Chiede attenzione · 3» e i giri senza PC, senza titolo (mai «PC non indicato»)',
      h && h.parti.map(p => p.titolo).join(' | ') === 'Chiede attenzione · 3 | ' && !/PC non indicato/.test(h.tutto), h && h.parti.map(p => p.titolo).join(' | '));
    registro.controlla('ogni riga è una sola, alta 56', h && h.parti.every(x => [...x.righe, ...x.altri].every(r => r.alta === 56)), h && JSON.stringify(h.parti.map(x => x.righe.map(r => r.alta))));
    const [att, senzaPc] = h ? h.parti : [];
    registro.controlla('in testa: Archiviazione delle foto (Errore), poi Guardia notturna e Ordini della settimana (Senza esito)',
      att && JSON.stringify(nomi(att.righe)) === JSON.stringify(['Archiviazione delle foto', 'Guardia notturna', 'Ordini della settimana'])
      && JSON.stringify(att.righe.map(r => r.esito)) === JSON.stringify(['Errore', 'Senza esito', 'Senza esito']) && att.righe.every(r => r.segno === '✕'), att && JSON.stringify(att.righe));
    registro.controlla('Ordini della settimana: 200 ore fa con cadenza 168 è oltre la cadenza più 30 minuti', att && att.righe[2] && att.righe[2].stato === 'senzaEsito' && /ogni settimana/.test(att.righe[2].sotto) /* nella scheda */, att && JSON.stringify(att.righe[2]));
    registro.controlla('un motivo per ognuno, in una riga', h && h.motivi.length === 3 && h.motivi[0] === 'Riavviare il giro dopo aver controllato la rete' && /^L'esito doveva arrivare entro (oggi|ieri) alle \d\d:\d\d e non è arrivato\.$/.test(h.motivi[1]), h && h.motivi.join(' | '));
    registro.controlla('prima il motivo, poi «Ultima corsa …», senza ripetere lo stato', att && /^L'esito doveva .*arrivato\.Ultima corsa (ieri|il \d\d\/\d\d) alle \d\d:\d\d · /.test(att.righe[1].ultima) && !/Senza esito/.test(att.righe[1].ultima), att && att.righe[1].ultima);
    registro.controlla('sotto, gli altri tre: Conteggi dei fornitori (Con avvisi), poi Bolle in arrivo e Controllo delle fatture della sera (Gira bene)',
      senzaPc && JSON.stringify(nomi(senzaPc.righe)) === JSON.stringify(['Conteggi dei fornitori', 'Bolle in arrivo', 'Controllo delle fatture della sera'])
      && JSON.stringify(senzaPc.righe.map(r => `${r.segno} ${r.esito}`)) === JSON.stringify(['! Con avvisi', '✓ Gira bene', '✓ Gira bene']), senzaPc && JSON.stringify(senzaPc.righe));
    registro.controlla('cadenze in parole: «ogni 5 minuti», «ogni giorno»', senzaPc && / · ogni 5 minuti/.test(senzaPc.righe[1].sotto) && / · ogni giorno/.test(senzaPc.righe[2].sotto) && !/Gira bene/.test(senzaPc.righe[1].sotto + senzaPc.righe[2].sotto), senzaPc && senzaPc.righe.map(r => r.sotto).join(' | '));
    registro.controlla('chi chiede attenzione non si ripete nel gruppo del suo PC', senzaPc && !senzaPc.righe.some(r => nomi(att.righe).includes(r.giro)));
    registro.controlla('il piede «Esiti scritti dai giri · aggiornato alle …»', h && /^Esiti scritti dai giri · aggiornato alle \d\d:\d\d$/.test(h.piede), h && h.piede);
    registro.controlla('a video niente «Ok», «Fermo» né nomi di lista', h && !/\bOk\b|\bFermo\b|GiriEsiti/.test(h.tutto));
    // La riga col riepilogo si apre: riepilogo e «Da fare».
    await capo.pagina.click('#giri-pc-0 details.gir-voce > summary');
    const aperto = await capo.pagina.evaluate(() => document.querySelector('#giri-pc-0 details.gir-voce').open && document.querySelector('#giri-pc-0 .gir-dettaglio').innerText);
    registro.controlla('Conteggi dei fornitori si apre con riepilogo e «Da fare: …»', /3 conteggi, 1 da guardare/.test(aperto || '') && /Da fare: Un conteggio senza listino/.test(aperto || ''), aperto);
    await capo.pagina.click('#giri-pc-0 details.gir-voce > summary');

    // --- 1b · Il posto lasciato: PC, orario e numero di avvisi ------------------------
    // La lista oggi non ha queste colonne: la funzione dei collaudi le aggiunge alla
    // risposta vera, come farà la funzione quando le avrà. L'app non cambia.
    registro.titolo('1b · Con PC, orario e avvisi (posto lasciato nel codice)');
    const PC_DI = { Fatture: 'PC 24/7', SAL: 'PC 24/7', Magazzino: 'PC 24/7', Acquisti: 'PC 24/7', Sistema: 'PC 24/7', App: 'PC di Francesco' };
    leva.arricchisci = c => ({ ...c, pc: PC_DI[c.area] || '', orario: c.cadenzaOre === 24 ? '07:30' : '', avvisi: c.esito === 'Con avvisi' ? 3 : undefined });
    leva.righe = [...corseDiProva(), {
      ID: 90, Title: 'App|Copia delle fatture leggibili|x', Area: 'App', Giro: 'Copia delle fatture leggibili', Inizio: new Date(ORA_COLLAUDO - 5 * 3600000).toISOString(),
      Fine: new Date(ORA_COLLAUDO - 5 * 3600000 + 60000).toISOString(), Esito: 'Ok', Riepilogo: '', DaFare: '', UltimoAggiornamento: '', CadenzaOre: 24,
    }];
    await apriHome(capo, '#riquadro-giri');
    const p = await leggi(capo);
    registro.dice('giri', p ? p.parti.map(x => `${x.titolo}: ${x.righe.map(r => `${r.giro} [${r.esito}]`).join(', ')}`).join(' | ') : '—');
    registro.controlla('parti: «Chiede attenzione · 3», «PC 24/7 · 3», «PC di Francesco · 1»', p && p.parti.map(x => x.titolo).join(' | ') === 'Chiede attenzione · 3 | PC 24/7 · 3 | PC di Francesco · 1', p && p.parti.map(x => x.titolo).join(' | '));
    registro.controlla('in testa il PC accanto alla cadenza: «PC di Francesco · ogni giorno alle 07:30»', p && /PC di Francesco · ogni giorno alle 07:30/.test(p.parti[0].righe[0].sotto), p && p.parti[0].righe[0].sotto);
    registro.controlla('«Con avvisi · 3» sui Conteggi dei fornitori', p && p.parti[1].righe[0].giro === 'Conteggi dei fornitori' && p.parti[1].righe[0].esito === 'Con avvisi · 3', p && JSON.stringify(p.parti[1].righe[0]));
    registro.controlla('PC di Francesco: la Copia delle fatture leggibili (Gira bene); l\'Archiviazione sta solo in testa', p && JSON.stringify(nomi(p.parti[2].righe)) === JSON.stringify(['Copia delle fatture leggibili']), p && JSON.stringify(p.parti[2]));
    await guarda(capo, 'giri-per-pc', 1920, 1080);
    await guarda(capo, 'giri-per-pc', 1536, 864);
    await guarda(capo, 'giri-per-pc', 360, 780);
    await capo.pagina.setViewportSize(PC.viewport);

    // --- 1c · Più di tre righe in un gruppo: «Altri N giri» ------------------------
    registro.titolo('1c · Più di tre giri in un PC: tre righe, poi «Altri N giri»');
    leva.righe = Array.from({ length: 6 }, (_, k) => ({
      ID: 100 + k, Title: `Prova|Giro ${k + 1}|x`, Area: 'Prova', Giro: `Giro di prova ${k + 1}`, Inizio: new Date(ORA_COLLAUDO - 3600000).toISOString(),
      Fine: '', Esito: 'Ok', Riepilogo: '', DaFare: '', UltimoAggiornamento: '', CadenzaOre: 24,
    }));
    leva.arricchisci = c => ({ ...c, pc: 'PC 24/7' });
    await apriHome(capo, '#riquadro-giri');
    const m = await leggi(capo);
    registro.controlla('«PC 24/7 · 6»: tre righe e «Altri 3 giri» con le altre tre; niente «Chiede attenzione»',
      m && m.parti.length === 1 && m.parti[0].titolo === 'PC 24/7 · 6' && m.parti[0].righe.length === 3 && m.parti[0].altri.length === 3 && /^Altri 3 giri/.test(m.parti[0].altriTesto) && m.riassunto === '6 giri · nessuno chiede attenzione',
      m && JSON.stringify({ t: m.parti.map(x => x.titolo), r: m.parti[0] && m.parti[0].righe.length, a: m.parti[0] && m.parti[0].altriTesto, s: m.riassunto }));
    leva.arricchisci = null;
    leva.righe = corseDiProva();

    registro.titolo('2 · Chi non amministra, da PC');
    const prima = aGiri.length;
    const uno = await dispositivo('Operaio Uno', PC);
    await apriHome(uno);
    registro.controlla('niente area «Giri»', (await leggi(uno)) === null && !(await uno.pagina.$('.area-scheda[data-area="giri"]:not([hidden])')));
    registro.controlla('e nessuna richiesta a /giri dal suo dispositivo', !aGiri.slice(prima).includes(uno.impronta));

    // Dalla 0.66.5 (Francesco, 15/12/2026) la Home per aree è solo da PC: al
    // telefono solo le tessere, quindi niente «Giri» e nessuna richiesta.
    registro.titolo('3 · Chi amministra, al telefono: solo le tessere, nessuna richiesta a /giri');
    await capo.pagina.setViewportSize(TELEFONO.viewport);
    const primaTel = aGiri.length;
    await apriHome(capo, '.griglia-moduli');
    registro.controlla('al telefono niente area «Giri»', (await leggi(capo)) === null && !(await capo.pagina.$('.area-scheda[data-area="giri"]')));
    registro.controlla('e nessuna richiesta a /giri dalla Home del telefono', !aGiri.slice(primaTel).includes(capo.impronta), String(aGiri.length - primaTel));
    await capo.pagina.setViewportSize(PC.viewport);

    registro.titolo('4 · Tutto a posto, e nessun esito');
    // Un minuto fa: anche il giro ogni 5 minuti è a posto (un'ora fa sarebbe «Senza esito»).
    leva.righe = corseDiProva().map(r => ({ ...r, Esito: 'Ok', Inizio: new Date(ORA_COLLAUDO - 60000).toISOString(), DaFare: '' }));
    await apriHome(capo, '#riquadro-giri');
    const ok = await leggi(capo);
    registro.controlla('«6 giri · nessuno chiede attenzione», niente parte «Chiede attenzione», 3 righe e «Altri 3 giri», tutte «Gira bene»',
      ok && ok.riassunto === '6 giri · nessuno chiede attenzione' && ok.parti.length === 1 && ok.parti[0].righe.length === 3 && [...ok.parti[0].righe, ...ok.parti[0].altri].every(r => r.esito === 'Gira bene'),
      ok && JSON.stringify({ r: ok.riassunto, p: ok.parti.map(x => x.titolo) }));
    await guarda(capo, 'giri-tutto-a-posto', 1920, 1080);
    leva.righe = [];
    await apriHome(capo, '#riquadro-giri');
    const vuoto = await leggi(capo);
    registro.controlla('lista vuota: «Nessun giro ha ancora scritto il suo esito.»', vuoto && /^Nessun giro ha ancora scritto il suo esito\.$/.test(vuoto.tutto.trim()) && vuoto.riassunto === 'nessun esito scritto', vuoto && `${vuoto.tutto} «${vuoto.riassunto}»`);
    leva.righe = corseDiProva();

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

    registro.titolo('5b · Database irraggiungibile (0.67.0)');
    leva.guasto = null;
    leva.database = true;
    await apriHome(capo, '#riquadro-giri');
    const senzaDatabase = await leggi(capo);
    const rispostaDb = leva.ultima;
    const visto = `${senzaDatabase && senzaDatabase.tutto} | ${rispostaDb && rispostaDb.stato} ${rispostaDb && JSON.stringify(rispostaDb.corpo)}`;
    registro.dice('database irraggiungibile', visto);
    registro.controlla('database irraggiungibile: 503 «dato_non_disponibile», riga «non si legge ora», nessun testo dell’errore',
      !!rispostaDb && rispostaDb.stato === 503 && rispostaDb.corpo && rispostaDb.corpo.esito === 'dato_non_disponibile'
      && !!senzaDatabase && /non si legge ora/.test(senzaDatabase.tutto)
      && !/ENOTFOUND|1433|database\.invalid|Failed to connect/.test(visto), visto);
    leva.database = false;

    // Il 404, il 502 (lista non ancora creata, 0.64.0) e il 503 del punto 5 sono voluti: il browser li scrive in console.
    const errori = tutti.flatMap(t => t.errori || []).filter(e => !/Failed to load resource.*(404|502|503)/.test(String(e)));
    registro.controlla('nessun errore in console (oltre al 404, al 502 e al 503 voluti)', errori.length === 0, errori.slice(0, 5).join(' | '));
    for (const t of tutti) await t.contesto.close().catch(() => {});
  },
};
