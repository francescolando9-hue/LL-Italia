// Collaudo 93 — i mesi del contributo magazzino nella scheda del conteggio
// (0.65.1, punto 9 della consegna; funzione `sal`, azione `scheda`, commit
// 7b4e2ed). Funzioni VERE (identità, accesso, SAL) su liste finte con DATI
// INVENTATI: quattro fornitori di prova.
//   - «Nu»: due SAL che pagano entrambi il contributo di novembre 2026: Nu 2
//     (SNZ2.2, SAL n. 2, arrivato il 02/12, riga 2) e Nu 3 (MAR, SAL n. 3,
//     arrivato il 10/12, riga 1, verde);
//   - «Xi»: il contributo senza mese nella voce (si deduce dall'arrivo) e un
//     altro SAL dello stesso fornitore, che il collaudo fa non leggere;
//   - «Omicron»: un SAL col contributo e altri 21 dello stesso fornitore, oltre
//     i 20 che la funzione confronta.
//
// Cosa cambia dalla 0.65.1, seconda parte («percorso unico del SAL»): la
// scheda del conteggio è la pagina del SAL (pagina.js). Le righe sono un
// elenco solo (#sal-righe-elenco, article#sal-riga-N) con un sommario
// (pillola del controllo e del contributo) e un dettaglio che si apre al tocco;
// le righe da verificare e quelle col mese doppio si aprono da sole, le altre
// si aprono qui toccando il sommario. «Va bene per le N righe che tornano»
// porta l'importo e dice quali verdi esclude (#sal-verdi-escluse); l'esito è
// «N righe che tornano: pago il dichiarato.». Il titolo della pagina
// (#sal-titolo) prende il posto delle meta del conteggio.
//
// PREVISIONE:
//   1  Nu 3: in testa l'avviso rosso «1 mese del contributo magazzino già
//      pagato in un altro SAL (riga 1).»; la riga 1 (verde del giro) è «Da
//      verificare» con la pillola «Mese già pagato», aperta da sola, con
//      «Contributo magazzino: Novembre 2026» e l'avviso rosso «Novembre 2026 è
//      già nel SAL n. 2 Serie di prova di SNZ2.2 (riga 2).» col link alla
//      pagina di Nu 2;
//   2  «Va bene per le 3 righe che tornano · …» (2, 4, 6), non 4, con «Esclusa
//      la riga 1: mese del contributo già pagato.»: dopo il clic la riga 1
//      resta senza validazione;
//   3  il link apre la pagina di Nu 2 (titolo con «SAL n. 2»), che dice
//      «Novembre 2026 è anche nel SAL n. 3 Serie di prova di MAR (riga 1),
//      arrivato dopo questo.»;
//   4  Xi con le liste dell'altro SAL non lette: «Controllo dei mesi del
//      contributo magazzino non fatto: riprova» (giallo) e «Riprova»; dopo
//      «Riprova» con le liste a posto l'avviso sparisce, la riga 1 (aperta col
//      sommario) dice «Novembre 2026 · mese non scritto nella voce, dedotto
//      dall'arrivo» e nessun avviso rosso;
//   5  Omicron: «Controllati solo i 20 SAL più recenti dello stesso
//      fornitore …», nessun mese doppio;
//   6  nessun errore in console; nel registro delle funzioni solo la lettura
//      fallita apposta (scheda contributo).
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0651-contributo';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const tutto = (p, sel) => p.$eval(sel, e => e.textContent).catch(() => '');
const spazi = t => String(t || '').replace(/\s+/g, ' ').trim();
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];

const CHIAVE_NU2 = 'FornitoreProvaNu/202612021000ConteggioProva21.xlsx|SNZ2.2';
const CHIAVE_NU3 = 'FornitoreProvaNu/202612101000ConteggioProva22.xlsx|MAR';
const CHIAVE_XI = 'FornitoreProvaXi/202612101030ConteggioProva23.xlsx|MNG';
const CHIAVE_XI0 = 'FornitoreProvaXi/202612031030ConteggioProva24.xlsx|MNG';
const CHIAVE_OM = 'FornitoreProvaOmicron/202612101100ConteggioProva25.xlsx|TN1';
const chiaveOm = k => `FornitoreProvaOmicron/2026120${1 + (k % 9)}${String(1000 + k).padStart(4, '0')}ConteggioProvaOm${k}.xlsx|TN1`;

module.exports = {
  nome: 'I mesi del contributo magazzino nella scheda del SAL (0.65.1, punto 9)',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeSal } = await imp('src/liste-sal.js');
    const { creaSal } = await imp('src/sal.js');
    const finteMod = await imp('collaudi/liste-sal-finte.js');
    const { creaListeGiri } = await imp('src/liste-giri.js');
    const { creaGiri } = await imp('src/giri.js');
    const { creaListaGiriFinta, corseDiProva, ORA_COLLAUDO } = await imp('collaudi/lista-giri-finta.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const sito = 'https://esempio.sharepoint.invalid/sites/prova';

    // --- I dati -------------------------------------------------------------------------------
    const finte = finteMod.creaListeSalFinte();
    const { CHIAVE_A, CHIAVE_B } = finteMod;
    const conteggi = finte.dati.ConteggiSalProva;
    const righe = finte.dati.RigheConteggiSalProva;
    const modelloA = conteggi.find(x => x.Title === CHIAVE_A);
    const modelloB = conteggi.find(x => x.Title === CHIAVE_B);
    let id = 9500;
    // Un conteggio nuovo con le righe del modello (A: 6 righe, 1 2 4 6 verdi; B: 3 verdi).
    const aggiungi = (chiave, da, campi, extraRighe = () => ({})) => {
      const modello = da === CHIAVE_A ? modelloA : modelloB;
      conteggi.push({ ...modello, ID: id++, Title: chiave, Commessa: chiave.split('|')[1], ...campi });
      if (!da) return;
      for (const r of righe.filter(x => x.ChiaveConteggio === da)) {
        const n = Number(String(r.Title).split('|').pop());
        righe.push({ ...r, ID: id++, Title: `${chiave}|${n}`, ChiaveConteggio: chiave, ...extraRighe(n) });
      }
    };
    const contributo = voce => ({ VoceFornitore: voce, Lavorazione: 'LAV01240', Esito: 'Verde', MotivoEsito: '' });
    // Le testate uguali alle righe: nessun altro avviso nella scheda.
    const totaliA = { TotaleDichiarato: 3535, TotaleRicalcolato: 3455 };
    aggiungi(CHIAVE_NU2, CHIAVE_B, { Fornitore: 'Fornitore Prova Nu', Stato: 'Emesso', NumeroSal: 2, Arrivato: '2026-12-02T09:00:00Z' },
      n => (n === 2 ? contributo('Contributo magazzino Nu/LL Novembre 2026') : {}));
    aggiungi(CHIAVE_NU3, CHIAVE_A, { Fornitore: 'Fornitore Prova Nu', Stato: 'Verificato', NumeroSal: 3, Arrivato: '2026-12-10T09:00:00Z', ...totaliA },
      n => (n === 1 ? contributo('Contributo magazzino Nu/LL (novembre 2026)') : {}));
    aggiungi(CHIAVE_XI, CHIAVE_B, { Fornitore: 'Fornitore Prova Xi', Stato: 'Verificato', NumeroSal: 4, Arrivato: '2026-12-10T09:30:00Z' },
      n => (n === 1 ? contributo('Contributo magazzino') : {}));
    aggiungi(CHIAVE_XI0, null, { Fornitore: 'Fornitore Prova Xi', Stato: 'Emesso', NumeroSal: 3, Arrivato: '2026-12-03T09:30:00Z', RigheVerdi: 0, RigheGialle: 0, RigheRosse: 0 });
    aggiungi(CHIAVE_OM, CHIAVE_B, { Fornitore: 'Fornitore Prova Omicron', Stato: 'Verificato', NumeroSal: 30, Arrivato: '2026-12-10T10:00:00Z' },
      n => (n === 1 ? contributo('Contributo magazzino Omicron dicembre 2026') : {}));
    for (let k = 1; k <= 21; k++) {
      aggiungi(chiaveOm(k), null, {
        Fornitore: 'Fornitore Prova Omicron', Stato: 'Emesso', NumeroSal: k, Arrivato: `2026-11-${String(k + 1).padStart(2, '0')}T10:00:00Z`, RigheVerdi: 0, RigheGialle: 0, RigheRosse: 0,
      });
    }

    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;

    // Le liste vere sulle finte; le righe di Xi 3 si possono far fallire (caso 4).
    const listeVere = creaListeSal({ sito, chiama: finte.chiama, ora: () => Date.now() });
    let xiNonLetto = false;
    const liste = {
      ...listeVere,
      righeDi: async chiave => {
        if (xiNonLetto && chiave === CHIAVE_XI0) throw Object.assign(new Error('SharePoint GET 503 (di prova)'), { stato: 503 });
        return listeVere.righeDi(chiave);
      },
    };
    const sal = creaSal({ identita, liste, token: TOKEN });
    const giri = creaGiri({
      identita, token: TOKEN, ora: () => ORA_COLLAUDO,
      liste: creaListeGiri({ sito, chiama: (...a) => creaListaGiriFinta({ righe: corseDiProva() }).chiama(...a) }),
    });
    const registroFunzioni = [];
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/sal')) return sal.gestisci(dati, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      if (url.startsWith('/giri')) return giri.gestisci(dati);
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      if (url.startsWith('/segnalazioni-ricevitore')) return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, persona, opzioni) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Amministratore di prova' }));
      }, segn);
      const impronta = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di prova ${nome}`);
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(persona) });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      await t.pagina.reload();
      return t;
    }
    const scheda = chiave => `#/sal/scheda?chiave=${encodeURIComponent(chiave)}`;
    const vai = async (p, hash, sel) => {
      await p.goto(`${app.indirizzo}/index.html${hash}`);
      await p.reload();
      await p.waitForSelector(sel, { timeout: 20000 });
      await p.waitForTimeout(500);
    };

    const F = await dispositivo('F', 'Amministratore di prova', PC);
    const f = F.pagina;
    // Apre una riga chiusa toccando il suo sommario (con «Tutte» se il filtro la nasconde).
    const apriRiga = async n => {
      if (!(await f.$(`#sal-riga-${n}`))) await f.click('[data-filtro-righe="tutte"]').catch(() => {});
      if (!(await f.$(`#sal-riga-${n} .sal-rt-dettaglio`))) await f.click(`#sal-riga-${n} .sal-rt-sommario`).catch(() => {});
      await f.waitForSelector(`#sal-riga-${n} .sal-rt-dettaglio`, { timeout: 5000 }).catch(() => {});
    };

    // --- 1 Il mese doppio, ben visibile -------------------------------------------------------
    registro.titolo('1 Nu 3: il contributo di novembre è già nel SAL n. 2');
    await vai(f, scheda(CHIAVE_NU3), '#sal-righe-elenco');
    const testa = spazi(await testo(f, '#sal-contributo-doppi'));
    registro.controlla('in testa l\'avviso rosso «1 mese del contributo magazzino già pagato in un altro SAL (riga 1).»',
      testa.startsWith('1 mese del contributo magazzino già pagato in un altro SAL (riga 1).')
      && await f.$eval('#sal-contributo-doppi', x => x.classList.contains('avviso-errore') && x.getAttribute('role') === 'alert').catch(() => false), testa);
    const pillole = await f.$$eval('#sal-riga-1 .sal-rt-sommario .sal-pillola', x => x.map(p => p.innerText.replace(/\s+/g, ' ').trim()));
    const controllo1 = await f.$eval('#sal-riga-1 .sal-rt-sommario [data-controllo]', x => x.dataset.controllo).catch(() => '');
    registro.controlla('la riga 1 (verde del giro) è «Da verificare» con «Mese già pagato»',
      controllo1 === 'Giallo' && /Da verificare$/.test(pillole[0] || '') && pillole.includes('Mese già pagato'), `${controllo1} | ${pillole.join(' | ')}`);
    registro.controlla('la riga 1 si apre da sola', await f.$eval('#sal-riga-1', a => a.classList.contains('sal-rt-aperta') && Boolean(a.querySelector('.sal-rt-dettaglio'))).catch(() => false));
    const mesi1 = spazi(await testo(f, '[data-riga="1"] [data-contributo-mesi]'));
    registro.controlla('«Contributo magazzino: Novembre 2026», senza «dedotto» (il mese è nella voce)', mesi1 === 'Contributo magazzino: Novembre 2026', mesi1);
    const avviso1 = spazi(await testo(f, '[data-riga="1"] [data-mese-doppio="2026-11"]'));
    registro.controlla('l\'avviso della riga: «Novembre 2026 è già nel SAL n. 2 Serie di prova di SNZ2.2 (riga 2).» e «Apri l\'altro SAL»',
      avviso1 === 'Novembre 2026 è già nel SAL n. 2 Serie di prova di SNZ2.2 (riga 2). Apri l\'altro SAL'
      && await f.$eval('[data-riga="1"] [data-mese-doppio="2026-11"]', x => x.classList.contains('avviso-errore')).catch(() => false), avviso1);
    const href = await f.$eval('[data-riga="1"] [data-altro-sal]', a => a.getAttribute('href')).catch(() => '');
    registro.controlla('il link porta alla scheda di Nu 2', href === scheda(CHIAVE_NU2), href);
    const altre = await f.$$eval('[data-mese-doppio]', x => x.length);
    registro.controlla('nessun altro avviso di mese doppio', altre === 1, String(altre));

    // --- 2 Fuori da «Va bene per le N righe» -------------------------------------------------
    registro.titolo('2 «Va bene per le N righe che tornano» lascia la riga 1');
    const tutteVerdi = spazi(await testo(f, '#sal-tutte-verdi'));
    const escluse = spazi(await testo(f, '#sal-verdi-escluse'));
    registro.controlla('«Va bene per le 3 righe che tornano · …» (2, 4, 6), non 4, con «Esclusa la riga 1: mese del contributo già pagato.»',
      /^Va bene per le 3 righe che tornano · /.test(tutteVerdi) && escluse === 'Esclusa la riga 1: mese del contributo già pagato.', `${tutteVerdi} | ${escluse}`);
    await f.click('#sal-tutte-verdi');
    await f.waitForFunction(() => /righe che tornano: pago il dichiarato/.test((document.querySelector('#sal-esito') || {}).innerText || ''), null, { timeout: 15000 }).catch(() => {});
    const esitoVerdi = spazi(await testo(f, '#sal-esito'));
    registro.controlla('l\'esito: «3 righe che tornano: pago il dichiarato.»', esitoVerdi === '3 righe che tornano: pago il dichiarato.', esitoVerdi);
    const validate = finte.dati.ValidazioniSalProva.filter(v => String(v.ChiaveRiga).startsWith(`${CHIAVE_NU3}|`)).map(v => Number(String(v.ChiaveRiga).split('|').pop())).sort();
    registro.controlla('validate le righe 2, 4 e 6; la riga 1 no', validate.join(',') === '2,4,6', validate.join(','));

    // --- 3 Il link e l'altro verso -------------------------------------------------------------
    registro.titolo('3 Dalla riga al SAL n. 2, che dice il doppio dall\'altra parte');
    await f.waitForSelector('[data-riga="1"] [data-altro-sal]', { timeout: 10000 });
    await f.click('[data-riga="1"] [data-altro-sal]');
    await f.waitForFunction(() => /SAL n\. 2/.test((document.querySelector('#sal-titolo') || {}).innerText || ''), null, { timeout: 15000 }).catch(() => {});
    const meta = spazi(await testo(f, '#sal-titolo'));
    registro.controlla('si apre la pagina di Nu 2 (SAL n. 2)', /SAL n\. 2/.test(meta) && f.url().includes(encodeURIComponent(CHIAVE_NU2)), `${meta} | ${f.url()}`);
    await f.waitForSelector('[data-riga="2"] [data-mese-doppio]', { timeout: 10000 }).catch(() => {});
    const avviso2 = spazi(await testo(f, '[data-riga="2"] [data-mese-doppio="2026-11"]'));
    registro.controlla('«Novembre 2026 è anche nel SAL n. 3 Serie di prova di MAR (riga 1), arrivato dopo questo.»',
      avviso2.startsWith('Novembre 2026 è anche nel SAL n. 3 Serie di prova di MAR (riga 1), arrivato dopo questo.'), avviso2);

    // --- 4 Liste non lette, e «Riprova» ------------------------------------------------------
    registro.titolo('4 Xi: controllo non fatto, «Riprova», poi il mese dedotto dall\'arrivo');
    xiNonLetto = true;
    await vai(f, scheda(CHIAVE_XI), '#sal-righe-elenco');
    const nonLetto = spazi(await testo(f, '#sal-contributo-non-letto'));
    registro.controlla('«Controllo dei mesi del contributo magazzino non fatto: riprova» col pulsante «Riprova»',
      nonLetto === 'Controllo dei mesi del contributo magazzino non fatto: riprova Riprova'
      && await f.$eval('#sal-contributo-non-letto', x => x.classList.contains('avviso-attenzione')).catch(() => false), nonLetto);
    registro.controlla('nessun avviso rosso di mese doppio', !(await f.$('#sal-contributo-doppi')) && !(await f.$('[data-mese-doppio]')));
    xiNonLetto = false;
    await f.click('.sal-riprova-contributo');
    await f.waitForFunction(() => !document.querySelector('#sal-contributo-non-letto') && document.querySelector('#sal-righe-elenco'), null, { timeout: 15000 }).catch(() => {});
    registro.controlla('dopo «Riprova» l\'avviso sparisce', !(await f.$('#sal-contributo-non-letto')));
    // Xi non ha righe da verificare: l'elenco parte da «Tutte», la riga 1 si apre col sommario.
    await apriRiga(1);
    const mesiXi = spazi(await tutto(f, '[data-riga="1"] [data-contributo-mesi]'));
    registro.controlla('riga 1: «Contributo magazzino: Novembre 2026 · mese non scritto nella voce, dedotto dall\'arrivo»',
      mesiXi === 'Contributo magazzino: Novembre 2026 · mese non scritto nella voce, dedotto dall\'arrivo', mesiXi);
    registro.controlla('nessun mese doppio, nessun avviso in testa', !(await f.$('#sal-contributo-doppi')) && !(await f.$('[data-mese-doppio]')) && !(await f.$('#sal-contributo-incompleto')));
    const verdiXi = spazi(await testo(f, '#sal-tutte-verdi'));
    registro.controlla('la riga del contributo senza doppi resta fra quelle che tornano: «Va bene per le 3 righe che tornano · …», nessuna esclusa',
      /^Va bene per le 3 righe che tornano · /.test(verdiXi) && !(await f.$('#sal-verdi-escluse')), verdiXi);

    // --- 5 Confronto incompleto ----------------------------------------------------------------
    registro.titolo('5 Omicron: confrontati solo i 20 SAL più recenti');
    await vai(f, scheda(CHIAVE_OM), '#sal-righe-elenco');
    await apriRiga(1);
    const incompleto = spazi(await testo(f, '#sal-contributo-incompleto'));
    registro.controlla('«Controllati solo i 20 SAL più recenti dello stesso fornitore …»', incompleto.startsWith('Controllati solo i 20 SAL più recenti dello stesso fornitore'), incompleto);
    registro.controlla('nessun mese doppio', !(await f.$('#sal-contributo-doppi')) && !(await f.$('[data-mese-doppio]')));
    const mesiOm = spazi(await tutto(f, '[data-riga="1"] [data-contributo-mesi]'));
    registro.controlla('riga 1: «Contributo magazzino: Dicembre 2026»', mesiOm === 'Contributo magazzino: Dicembre 2026', mesiOm);

    registro.titolo('Console');
    registro.controlla('nel registro delle funzioni solo la lettura fallita apposta',
      registroFunzioni.length >= 1 && registroFunzioni.every(x => /^scheda contributo: SharePoint GET 503/.test(x)), registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), []);
    for (const x of tutti) await x.contesto.close();
  },
};
