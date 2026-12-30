// Collaudo 57 — Magazzino (0.62.0, consegna §B): bolle per commessa, ordini
// aperti, arrivato in cantiere. SOLA LETTURA.
//
// Banco: le funzioni vere (src/magazzino.js, src/liste-magazzino.js,
// src/identita.js, src/accesso.js) su tabelle in memoria e sulle liste finte
// del Magazzino (funzioni/collaudi/liste-magazzino-finte.js). DATI INVENTATI:
// per MNG e SNZ2.2 quattro ordini (l'ultimo evaso) di tre righe (consegnato
// pieno, metà, niente), cinque bolle negli stati Nuova, Proposta, Lavorata,
// Scartata, Nuova, sei carichi di cui il primo «Proposto». Persone inventate:
// «Amministratore di prova» (amministra, Magazzino acceso), «Lettore
// Magazzino» (Magazzino acceso), «Senza Magazzino» (spento).
//
// PREVISIONE, scritta prima di girarlo (sul codice di 84d476d non c'è niente:
// tutti i casi falliscono):
//   1  barra da PC: «Magazzino» subito dopo «Stato fatture»; al telefono la
//      tessera dopo quella dello Stato fatture, l'ultima; chi ha il modulo spento
//      non ha la tessera e su #/magazzino legge «Questo modulo non è attivo per
//      te.»; un dispositivo non registrato legge che serve la registrazione e
//      la funzione non riceve niente;
//   2  scelta del cantiere: 8 righe (i cantieri dell'anagrafica); MNG e SNZ2.2
//      dicono «3 ordini aperti · 5 bolle a dicembre»;
//   3  Bolle di MNG da PC: 5 righe; pillole 2 «Arrivata», 1 «In lavorazione», 1
//      «Registrata», 1 «Scartata»; a video mai le parole della lista («Nuova»,
//      «Proposta», «Lavorata»); toccando «Da» l'ordine cambia; al telefono 5
//      righe con la pillola;
//   4  Ordini aperti di MNG da PC: 3 ordini in tabella, «1 di 3
//      arrivati»; la tabella dice Manca 0, 10, 30; al telefono il tocco apre 3
//      sottorighe sotto l'ordine e un secondo tocco le chiude;
//   5  Arrivato: il 09/12 «L'arrivato in cantiere si vede dal 10/12/2026.» e la
//      scritta delle uscite; il 10/12 6 righe, la scritta delle uscite sopra, una
//      sola «da confermare»;
//   6  guasti: due 429 → «Elenco non aggiornato. Riprova tra poco.» con
//      «Riprova», che poi mostra le righe; lettura negata su Carichi → frase che
//      nomina «i carichi» (Designer, C19); ogni esito che la funzione può dare ha la
//      sua frase (si leggono i sorgenti delle funzioni);
//   7  gestionale: la persona ha l'interruttore «Magazzino»; acceso a «Senza
//      Magazzino», il suo dispositivo dopo il ricontrollo ha la tessera;
//   8  a 390 e a 360 niente scorrimento orizzontale e i comandi misurano almeno
//      44 × 44; nessun errore in console oltre alle risposte d'errore volute.
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0620';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const STRETTO = { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const PRIMA = Date.UTC(2026, 11, 9, 10, 0, 0);
const DOPO = Date.UTC(2026, 11, 10, 9, 0, 0);

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture', 'magazzino'], ruoli: ['amministra'] },
  { nome: 'Lettore Magazzino', ufficio: '', tipo: 'persona', moduli: ['bolle', 'magazzino'], ruoli: ['firma'] },
  { nome: 'Senza Magazzino', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto'], ruoli: ['firma'] },
];

module.exports = {
  nome: 'Magazzino: bolle per commessa, ordini aperti, arrivato in cantiere',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeMagazzino } = await imp('src/liste-magazzino.js');
    const { creaMagazzino } = await imp('src/magazzino.js');
    const { creaListeMagazzinoFinte } = await imp('collaudi/liste-magazzino-finte.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();

    const sito = 'https://esempio.sharepoint.invalid/sites/prova';
    const finte = creaListeMagazzinoFinte();
    let orologioServer = PRIMA;
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    // L'orologio della funzione è finto solo per la data di Carichi: la firma
    // usa quello vero (la finestra di 2 minuti).
    const liste = creaListeMagazzino({ sito, chiama: finte.chiama, attendi: async () => {} });
    const magVero = creaMagazzino({ identita, liste, token: TOKEN });
    const magFinto = creaMagazzino({ identita, liste, token: TOKEN, ora: () => orologioServer + (Date.now() % 1000) });
    const registroFunzioni = [];
    let chiamateMagazzino = 0;
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/magazzino')) {
        chiamateMagazzino += 1;
        // La firma la verifica la funzione con l'ora vera; la data di Carichi
        // con quella finta: si chiede a quella giusta per l'azione.
        const mag = dati && dati.azione === 'arrivato' ? magFinto : magVero;
        return mag.gestisci(dati, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      }
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, persona, { opzioni = PC, amministra = false, registra = true } = {}) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
      }, segn);
      if (!registra) return t;
      const impronta = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di prova ${nome}`);
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(persona) });
      if (amministra) identita.scorta.add(impronta);
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      return t;
    }
    // Dalla 0.66.7 (proposta 3A del Designer, 15/12/2026) le Bolle si aprono sul
    // filtro «Ultimi 7 giorni», contato dal giorno vero: le bolle del banco sono
    // ferme all'01–05/12, quindi qui si sceglie «Tutte» (sostituisce l'apertura
    // su tutte le bolle della 0.62.0). Il filtro lo prova il collaudo 101.
    const tutteLeBolle = async p => {
      await p.waitForSelector('#mg-giorno', { timeout: 20000 });
      await p.selectOption('#mg-giorno', 'tutte');
    };
    const vai = async (t, hash, sel) => {
      await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
      await t.pagina.reload();
      if (/\/bolle(\?|$)/.test(hash) && !/avviso/.test(sel)) await tutteLeBolle(t.pagina);
      await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(150);
    };
    const conta = (p, sel) => p.$$eval(sel, x => x.length).catch(() => 0);
    const parole = (p, sel) => p.$$eval(sel, x => x.map(e => e.innerText.trim())).catch(() => []);

    // «Tutti tutto» (dalla 0.62.0): la tabella seminata ha il Magazzino acceso
    // per ogni persona; «Senza Magazzino» lo spegne chi amministra, qui.
    const seminate = await identita.elencoPersone();
    registro.controlla('dalla semina, Magazzino acceso per tutte le persone attive',
      seminate.filter(p => p.tipo === 'persona' && p.attiva).every(p => p.moduli.includes('magazzino')), seminate.map(p => `${p.nome}: ${p.moduli.join(',')}`).join('; '));
    const daSpegnere = seminate.find(p => p.nome === 'Senza Magazzino');
    await identita.salvaPersona({ ...daSpegnere, moduli: daSpegnere.moduli.filter(m => m !== 'magazzino') });

    const F = await dispositivo('F', 'Amministratore di prova', { amministra: true });
    const L = await dispositivo('L', 'Lettore Magazzino', { opzioni: TELEFONO });
    const S = await dispositivo('S', 'Senza Magazzino', { opzioni: TELEFONO });
    const f = F.pagina;
    const l = L.pagina;

    // --- 1 Dove si trova -------------------------------------------------------------------
    registro.titolo('1 Barra, tessere, modulo spento, dispositivo non registrato');
    await vai(F, '#/home', '#barra-moduli .voce-moduli');
    const voci = await f.$$eval('#barra-moduli .voce-moduli', x => x.map(e => e.dataset.modulo || ''));
    registro.dice('voci della barra', voci.join(', '));
    registro.controlla('da PC «Magazzino» subito dopo «Stato fatture»', voci.indexOf('magazzino') === voci.indexOf('stato-fatture') + 1 && voci.indexOf('magazzino') > 0, voci.join(', '));
    await vai(L, '#/home', '.tessera');
    const tessere = await l.$$eval('.tessera', x => x.map(e => e.getAttribute('href')));
    registro.controlla('al telefono la tessera del Magazzino è l\'ultima', tessere[tessere.length - 1] === '#/magazzino', tessere.join(', '));
    await vai(S, '#/home', '.tessera');
    const tessereS = await S.pagina.$$eval('.tessera', x => x.map(e => e.getAttribute('href')));
    registro.controlla('chi ha il modulo spento non ha la tessera', !tessereS.includes('#/magazzino'), tessereS.join(', '));
    await vai(S, '#/magazzino', '#modulo-non-attivo');
    registro.controlla('e su #/magazzino legge «Questo modulo non è attivo per te.»', /Questo modulo non è attivo per te\./.test(await testo(S.pagina, '#modulo-non-attivo')));
    const N = await dispositivo('N', '', { opzioni: TELEFONO, registra: false });
    const primaN = chiamateMagazzino;
    await vai(N, '#/magazzino', '.mg-avviso');
    registro.controlla('non registrato: «… da un dispositivo registrato …» e nessuna richiesta alla funzione',
      /dispositivo registrato/.test(await testo(N.pagina, '.mg-avviso')) && chiamateMagazzino === primaN, await testo(N.pagina, '.mg-avviso'));

    // --- 2 Scelta del cantiere ---------------------------------------------------------------
    registro.titolo('2 Scegli il cantiere: 8 cantieri, ordini aperti e bolle del mese');
    await vai(L, '#/magazzino', '.mg-riga .mg-sec');
    const nRighe = await conta(l, '.mg-righe .mg-riga');
    const mng = (await testo(l, '.mg-riga[data-commessa="MNG"]')).replace(/\s+/g, ' ');
    const snz = (await testo(l, '.mg-riga[data-commessa="SNZ2.2"]')).replace(/\s+/g, ' ');
    registro.dice('MNG', mng);
    registro.controlla('8 righe', nRighe === 8, String(nRighe));
    registro.controlla('MNG e SNZ2.2: «3 ordini aperti · 5 bolle a dicembre»', /3 ordini aperti · 5 bolle a dicembre/.test(mng) && /3 ordini aperti · 5 bolle a dicembre/.test(snz), `${mng} | ${snz}`);

    // --- 3 Bolle ----------------------------------------------------------------------------
    registro.titolo('3 Bolle di MNG: stati in parole da cantiere (P9)');
    await vai(F, '#/magazzino/MNG/bolle', '.mg-tabella tbody tr');
    const nBolle = await conta(f, '.mg-tabella tbody tr');
    // Da PC, dal 30/12/2026, «Registrata» non ha la pillola: la parola resta nella cella, nascosta alla vista.
    const pill = await f.$$eval('.mg-tabella td.mg-bol-stato', x => x.map(td => td.textContent.trim()));
    const conteggio = pill.reduce((m, p) => ({ ...m, [p]: (m[p] || 0) + 1 }), {});
    registro.dice('stati', JSON.stringify(conteggio));
    registro.controlla('5 righe', nBolle === 5, String(nBolle));
    registro.controlla('2 Arrivata, 1 In lavorazione, 1 Registrata, 1 Scartata',
      conteggio.Arrivata === 2 && conteggio['In lavorazione'] === 1 && conteggio.Registrata === 1 && conteggio.Scartata === 1, JSON.stringify(conteggio));
    registro.controlla('la pillola su quattro, non su «Registrata»', (await conta(f, '.mg-tabella .mg-pillola')) === 4 && (await conta(f, '.mg-tabella .mg-pillola[data-stato="Lavorata"]')) === 0);
    const annullata = await f.evaluate(async () => {
      const m = await import('./modules/magazzino/stati.js');
      const box = document.createElement('div');
      box.innerHTML = m.pillolaStato('Annullata');
      const p = box.querySelector('.mg-pillola');
      return p ? { parola: p.textContent, neutro: p.classList.contains('mg-stato-neutro'), linee: p.querySelectorAll('svg circle, svg path, svg line').length, inventato: m.pillolaStato('Inventato') } : null;
    });
    registro.controlla('«Annullata»: grigia (neutro), cerchio barrato disegnato; un valore sconosciuto senza pillola',
      Boolean(annullata) && annullata.parola === 'Annullata' && annullata.neutro && annullata.linee >= 2 && annullata.inventato === '', JSON.stringify(annullata));
    const tuttoF = await testo(f, '#mg-corpo');
    registro.controlla('a video mai «Nuova», «Proposta», «Lavorata»', !/\b(Nuova|Proposta|Lavorata)\b/.test(tuttoF));
    const segmento = (await testo(f, '.mg-segmento[aria-current="page"]')).trim();
    registro.controlla('segmento corrente «Bolle»', segmento === 'Bolle', segmento);
    // Dal 30/12/2026 la colonna «Da» non c'è più: l'ordine dalle intestazioni si prova su «Stato».
    const statiOra = () => f.$$eval('.mg-tabella td.mg-bol-stato', x => x.map(td => td.textContent.trim()));
    const primaStati = await statiOra();
    await f.click('.mg-ordina[data-chiave="statoOrdine"]');
    const dopoStati = await statiOra();
    registro.controlla('toccando «Stato» le eccezioni vanno insieme in cima, le registrate in fondo',
      dopoStati.join('|') === 'Arrivata|Arrivata|In lavorazione|Scartata|Registrata' && dopoStati.join() !== primaStati.join(), `${primaStati.join(',')} → ${dopoStati.join(',')}`);
    await vai(L, '#/magazzino/MNG/bolle', '.mg-righe .mg-riga');
    registro.controlla('al telefono 5 righe, ognuna con la pillola', (await conta(l, '.mg-righe .mg-riga')) === 5 && (await conta(l, '.mg-righe .mg-pillola')) === 5);

    // --- 4 Ordini aperti ------------------------------------------------------------------------
    registro.titolo('4 Ordini aperti di MNG: ordinato, arrivato, quanto manca');
    await vai(F, '#/magazzino/MNG/ordini', '.mg-ordini-pc tbody tr');
    const nOrdini = await conta(f, 'tr.mg-tr-ordine');
    registro.controlla('3 ordini (l\'evaso no), nessuno aperto', nOrdini === 3 && (await conta(f, 'tr.mg-arr-dentro')) === 0, String(nOrdini));
    const parziale = f.locator('tr.mg-tr-ordine:has(.mg-ord-complete)').first();
    const misura = (await parziale.locator('.mg-ord-complete').textContent()).trim();
    registro.controlla('«1 di 3 arrivati» accanto a «Che cosa»', misura === '1 di 3 arrivati', misura);
    await parziale.locator('.mg-apri').click();
    const manca = await parole(f, 'tr.mg-arr-dentro .mg-arr-articoli tbody tr td:nth-child(4)');
    registro.controlla('Manca: 0, 10, 30', manca.join(',') === '0,10,30', manca.join(','));
    await vai(L, '#/magazzino/MNG/ordini', '.mg-riga-ordine');
    await l.click('.mg-riga-ordine');
    await l.waitForSelector('.mg-sotto-righe', { timeout: 5000 }).catch(() => {});
    const sotto = await conta(l, '.mg-sotto-righe .mg-sottoriga');
    const espanso = await l.$eval('.mg-riga-ordine', b => b.getAttribute('aria-expanded'));
    await l.click('.mg-riga-ordine');
    const chiuso = await conta(l, '.mg-sotto-righe');
    registro.controlla('al telefono il tocco apre 3 sottorighe e il secondo le chiude', sotto === 3 && espanso === 'true' && chiuso === 0, `${sotto}, ${espanso}, ${chiuso}`);

    // Consegnato oltre l'ordinato (29/12/2026): la stessa pillola del Magazzino per fornitore, anche negli ordini.
    const prime = finte.dati.OrdiniRighe.filter(r => r.Quantita === 10);
    for (const r of prime) r.QuantitaConsegnata = 12;
    const pillole = p => p.$$eval('.mg-eccesso', x => x.map(e => `${e.textContent.trim()} ${e.classList.contains('mg-in-ritardo')} ${getComputedStyle(e).borderTopWidth}`));
    await vai(F, '#/magazzino/MNG/ordini', '.mg-ordini-pc tbody tr');
    const oltreF = await pillole(f);
    await vai(L, '#/magazzino/MNG/ordini', '.mg-riga-ordine');
    await l.click('.mg-riga-ordine');
    await l.waitForSelector('.mg-sotto-righe', { timeout: 5000 }).catch(() => {});
    const oltreL = await pillole(l);
    registro.controlla('negli ordini, da PC e al telefono, 12 arrivati su 10 dicono la pillola «Oltre l’ordinato»',
      oltreL.length === 1 && oltreF.length === 3 && [...oltreF, ...oltreL].every(x => x === 'Oltre l’ordinato true 2px'), JSON.stringify([oltreF, oltreL]));
    for (const r of prime) r.QuantitaConsegnata = 10;

    // --- 5 Arrivato ------------------------------------------------------------------------------
    // Dal 09/12/2026 (Responsabile, 08:5x) niente blocco del 10/12: «Arrivato»
    // legge Carichi da subito. Il caso che può fallire è il 09/12.
    // Frasi delle liste con parole da cantiere, al singolare giusto; oltre la
    // soglia si dice che l'elenco non è completo (Responsabile App, 09/12/2026).
    const frasiListe = await f.evaluate(async () => {
      const m = await import('./modules/magazzino/servizio.js');
      return {
        soglia: m.fraseDi({ caso: 'soglia', lista: 'bolle' }),
        nonTrovata: m.fraseDi({ caso: 'lista_non_trovata', lista: 'carichi' }),
        cambiata: m.fraseDi({ caso: 'campi_mancanti', lista: 'ordini' }),
        permesso: m.fraseDi({ caso: 'lettura_negata', lista: 'bolle' }),
        senzaLista: m.fraseDi({ caso: 'soglia' }),
      };
    });
    registro.controlla('soglia: «L\'elenco delle bolle in arrivo di questo cantiere è troppo lungo: non si mostra, perché non sarebbe completo. Avvisa Francesco.»',
      frasiListe.soglia === 'L\'elenco delle bolle in arrivo di questo cantiere è troppo lungo: non si mostra, perché non sarebbe completo. Avvisa Francesco.', frasiListe.soglia);
    registro.controlla('«L\'elenco dei carichi non si trova», «L\'elenco degli ordini è cambiato…», «…di leggere le bolle in arrivo»; senza lista «L\'elenco»',
      frasiListe.nonTrovata === 'L\'elenco dei carichi non si trova: avvisa Francesco.'
      && frasiListe.cambiata === 'L\'elenco degli ordini è cambiato e non si legge più: avvisa Francesco.'
      && frasiListe.permesso === 'Manca il permesso di leggere le bolle in arrivo: avvisa Francesco.'
      && /^L'elenco di questo cantiere è troppo lungo/.test(frasiListe.senzaLista), JSON.stringify(frasiListe));

    registro.titolo('5 Arrivato in cantiere: si legge già il 09/12');
    orologioServer = PRIMA;
    await vai(F, '#/magazzino/MNG/arrivato', '.mg-tabella tbody tr, .mg-vuoto');
    const scrittaPrima = await testo(f, '#mg-scritta-arrivato');
    registro.controlla('il 09/12: le righe, non l\'attesa, e sopra «È il materiale arrivato, non la giacenza…»',
      (await conta(f, '.mg-tabella tbody tr')) === 6 && (await conta(f, '.mg-vuoto')) === 0 && scrittaPrima === 'È il materiale arrivato, non la giacenza: ciò che è stato usato, reso o spostato non è tolto.', scrittaPrima);
    registro.controlla('e Carichi è stata letta', finte.stato.richieste.filter(i => i.includes("getbytitle('Carichi')")).length >= 1);
    orologioServer = DOPO;
    await vai(F, '#/magazzino/MNG/arrivato', '.mg-tabella tbody tr');
    const nCarichi = await conta(f, '.mg-tabella tbody tr');
    const sopra = await f.evaluate(() => {
      const s = document.querySelector('#mg-scritta-arrivato');
      const t = document.querySelector('.mg-tabella');
      // Dal 30/12/2026 la scritta sta di nuovo in testa, nelle due viste (decisione del Designer).
      return Boolean(s && t && (t.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_PRECEDING));
    });
    registro.controlla('il 10/12: 6 righe con la scritta in testa', nCarichi === 6 && sopra, `${nCarichi}, in testa ${sopra}`);
    registro.controlla('una sola «da confermare»', (await conta(f, '.mg-tabella .mg-da-confermare')) === 1);
    await vai(L, '#/magazzino/MNG/arrivato', '.mg-righe .mg-riga');
    registro.controlla('al telefono 6 righe divise per giorno', (await conta(l, '.mg-righe .mg-riga')) === 6 && (await conta(l, '.mg-gruppo-testa')) >= 2);
    // Collaudo da telefono del 09/12: «da confermare» e il numero di bolla
    // finivano tagliati dai puntini. Niente di tagliato, il marcatore intero.
    const tagli = await l.evaluate(() => {
      const fuori = [];
      for (const s of document.querySelectorAll('.mg-righe .mg-riga .mg-corpo-riga > span')) {
        if (s.scrollWidth > s.clientWidth + 1) fuori.push(s.textContent.trim());
      }
      const m = document.querySelector('.mg-righe .mg-da-confermare');
      const r = m && m.getBoundingClientRect();
      const riga = m && m.closest('.mg-riga').getBoundingClientRect();
      return { fuori, marcatore: Boolean(m && r.width > 40 && r.right <= riga.right) };
    });
    registro.controlla('al telefono nessuna riga tagliata e «da confermare» intera', tagli.fuori.length === 0 && tagli.marcatore, JSON.stringify(tagli));

    // --- 6 Guasti ----------------------------------------------------------------------------------
    registro.titolo('6 Guasti: SharePoint occupato, lettura negata, una frase per esito');
    // Una lettura sola (`vai` ricarica, e la seconda lettura consumerebbe i 429).
    finte.stato.troppe = 2;
    await f.evaluate(() => { location.hash = '#/magazzino/MNG/bolle'; });
    await f.waitForSelector('.mg-avviso', { timeout: 20000 });
    const occupato = await testo(f, '.mg-avviso');
    registro.controlla('due 429: «Elenco non aggiornato. Riprova tra poco.» con «Riprova»', /^Elenco non aggiornato\. Riprova tra poco\./.test(occupato) && (await conta(f, '.mg-riprova')) === 1, occupato);
    await f.click('.mg-riprova');
    await tutteLeBolle(f).catch(() => {});
    await f.waitForSelector('.mg-tabella tbody tr', { timeout: 8000 }).catch(() => {});
    registro.controlla('«Riprova» mostra le 5 righe', (await conta(f, '.mg-tabella tbody tr')) === 5);
    finte.stato.negata = 'Carichi';
    await vai(F, '#/magazzino/MNG/arrivato', '.mg-avviso');
    const negata = await testo(f, '.mg-avviso');
    registro.controlla('lettura negata: la frase nomina «i carichi», mai il nome della lista', /permesso di leggere i carichi/.test(negata) && !/Carichi/.test(negata), negata);
    // Regola 7 del Designer (revisore 0.62.0, punto 7): con «avvisa Francesco» nessun comando.
    // Collaudo mobile 0.62.0 (N1 della prova): un titolo «Magazzino» solo, quello della shell.
    const titoli = await f.$$eval('#vista h1', x => x.map(h => h.textContent.trim()));
    registro.controlla('un titolo di pagina solo', titoli.length === 1 && titoli[0] === 'Magazzino', titoli.join(' | '));
    registro.controlla('lettura negata («avvisa Francesco»): niente «Riprova»', (await conta(f, '.mg-riprova')) === 0, `${await conta(f, '.mg-riprova')} pulsanti`);
    finte.stato.negata = '';
    // Punto 8 (testo del Designer, 09/12 10:09): riepilogo troncato.
    await f.route(u => /magazzino/i.test(String(u)), async (route) => {
      const req = route.request();
      if (req.method() !== 'POST' || !/"azione":"riepilogo"/.test(req.postData() || '')) return route.continue();
      const r = await route.fetch();
      const j = await r.json();
      await route.fulfill({ response: r, json: { ...j, troncato: true } });
    });
    await vai(F, '#/magazzino', '.mg-righe');
    await f.waitForSelector('.mg-piede', { timeout: 8000 }).catch(() => {});
    const piede = await testo(f, '.mg-piede');
    registro.controlla('riepilogo troncato: «Conteggi parziali: l\'elenco è più lungo di quanto l\'app legge. Avvisa Francesco.»',
      piede.trim() === 'Conteggi parziali: l\'elenco è più lungo di quanto l\'app legge. Avvisa Francesco.', piede);
    await f.unroute(u => /magazzino/i.test(String(u))).catch(() => {});
    await f.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
    // Gli esiti che la funzione può dare: quelli scritti in src/magazzino.js,
    // quelli delle liste (causaErroreMagazzino) e quelli della firma (verifica
    // in src/identita.js).
    const sorgente = f2 => fs.readFileSync(path.join(base, 'src', f2), 'utf8');
    const esitiDi = t => [...t.matchAll(/esito: '([a-z_]+)'/g)].map(m => m[1]);
    const mag = sorgente('magazzino.js');
    const lis = sorgente('liste-magazzino.js');
    const idt = sorgente('identita.js');
    const verifica = idt.slice(idt.indexOf('async function verifica('), idt.indexOf('\n  }\n', idt.indexOf('async function verifica(')));
    const causa = lis.slice(lis.indexOf('export function causaErroreMagazzino'), lis.indexOf('\n}\n', lis.indexOf('export function causaErroreMagazzino')));
    const esiti = [...new Set([...esitiDi(mag).filter(x => x !== 'ok'), ...[...causa.matchAll(/return '([a-z_]+)'/g)].map(m => m[1]), ...esitiDi(verifica)])];
    const frasi = await f.evaluate(async () => Object.keys((await import('./modules/magazzino/servizio.js')).FRASI));
    const senza = esiti.filter(x => !frasi.includes(x));
    registro.dice('esiti della funzione', esiti.length);
    registro.controlla('ogni esito ha la sua frase', esiti.length >= 15 && senza.length === 0, senza.join(', ') || esiti.join(', '));
    // «Mai una frase unica per cause diverse»: due esiti, due frasi.
    const vociFrasi = await f.evaluate(async () => Object.entries((await import('./modules/magazzino/servizio.js')).FRASI));
    const perFrase = new Map();
    for (const [k, v] of vociFrasi) perFrase.set(v, [...(perFrase.get(v) || []), k]);
    // Eccezione decisa (Francesco, C19, 09/12/2026): server occupato e lista in
    // errore dicono entrambi «Elenco non aggiornato. Riprova tra poco.»; il caso
    // si distingue dal codice nel title e in console.
    const DECISE = ['occupato = errore_lista'];
    const doppie = [...perFrase.values()].filter(x => x.length > 1 && !DECISE.includes(x.join(' = ')));
    registro.controlla('nessuna frase vale per due esiti (salvo «Elenco non aggiornato», deciso)', doppie.length === 0, doppie.map(x => x.join(' = ')).join('; '));

    // --- 7 Gestionale ------------------------------------------------------------------------------
    registro.titolo('7 Il gestionale ha l\'interruttore «Magazzino»');
    await vai(F, '#/gestione', '#gestione');
    const idS = idDi('Senza Magazzino');
    await f.click(`button[data-apri="${idS}"]`);
    const box = `.g-persona[data-persona="${idS}"]`;
    await f.waitForSelector(box, { timeout: 20000 });
    const interruttore = `${box} input[data-gruppo="moduli"][data-chiave="magazzino"]`;
    const primaAcceso = await f.$eval(interruttore, i => i.checked).catch(() => null);
    registro.controlla('nella persona «Magazzino», spento', /Magazzino/.test(await testo(f, box)) && primaAcceso === false, String(primaAcceso));
    await f.click(interruttore).catch(() => f.$eval(interruttore, i => i.closest('label').click()));
    const salva = await f.$(`${box} .g-salva, ${box} button[data-salva]`);
    if (salva) await salva.click();
    await f.waitForTimeout(1200);
    const dopoPersona = (await identita.elencoPersone()).find(p => p.id === idS);
    registro.controlla('sul server la persona ha il Magazzino acceso', dopoPersona.moduli.includes('magazzino'), dopoPersona.moduli.join(','));
    await S.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
    await vai(S, '#/home', '.tessera');
    const tessereS2 = await S.pagina.$$eval('.tessera', x => x.map(e => e.getAttribute('href')));
    registro.controlla('e il suo telefono, ricontrollato, ha la tessera', tessereS2.includes('#/magazzino'), tessereS2.join(', '));

    // --- 8 Telefono: niente scorrimento orizzontale, bersagli di 44 ---------------------------------
    registro.titolo('8 A 390 e a 360: niente scorrimento di lato, comandi di almeno 44 × 44');
    const T = await dispositivo('T', 'Lettore Magazzino', { opzioni: STRETTO });
    orologioServer = DOPO;
    for (const [t, larghezza] of [[L, 390], [T, 360]]) {
      for (const [hash, sel] of [['#/magazzino', '.mg-riga .mg-sec'], ['#/magazzino/MNG/bolle', '.mg-righe .mg-riga'], ['#/magazzino/MNG/ordini', '.mg-riga-ordine'], ['#/magazzino/MNG/arrivato', '.mg-righe .mg-riga']]) {
        await vai(t, hash, sel);
        const m = await t.pagina.evaluate(() => {
          const largo = document.documentElement.scrollWidth > window.innerWidth + 1;
          const piccoli = [...document.querySelectorAll('#vista a, #vista button, #vista select')]
            .filter(x => x.offsetParent !== null)
            .map(x => { const r = x.getBoundingClientRect(); return { n: (x.innerText || x.getAttribute('aria-label') || x.tagName).trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) }; })
            .filter(r => r.w < 44 || r.h < 44);
          return { largo, piccoli };
        });
        registro.controlla(`${larghezza} ${hash}: niente di lato, nessun comando sotto 44`, !m.largo && m.piccoli.length === 0, JSON.stringify(m.piccoli).slice(0, 200));
      }
    }

    // --- Console ---------------------------------------------------------------------------------------
    registro.titolo('Console');
    registro.dice('registro delle funzioni', registroFunzioni.length);
    registro.controlla('registro delle funzioni: solo i guasti voluti', registroFunzioni.every(r => /^(bolle|arrivato): SharePoint GET (429|403)/.test(r)), registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), ['status of 403 (Forbidden)', 'status of 502 (Bad Gateway)', 'status of 503 (Service Unavailable)']);
    for (const x of tutti) await x.contesto.close();
  },
};
