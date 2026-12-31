// Collaudo 101 — Magazzino › Bolle (0.66.7): la proposta 3A del Designer
// (ritorno del 15/12/2026, Percorso 3) e la foto della bolla dal Magazzino
// (decisione di Francesco del 15/12/2026). SOLA LETTURA.
//
// Banco: le funzioni vere (src/magazzino.js, src/liste-magazzino.js,
// src/identita.js, src/accesso.js) su tabelle in memoria e sulle liste finte
// del Magazzino (funzioni/collaudi/liste-magazzino-finte.js), con le date di
// scatto riportate a OGGI (il filtro «Giorno» conta dal giorno vero): DATI
// INVENTATI. Per MNG sei bolle:
//   bolla-MNG-0  3 giorni fa   carichi di Alfa (n. 100) e Beta (n. 105)
//   bolla-MNG-1  ieri          Beta, n. 101
//   bolla-MNG-2  oggi 09:14    Gamma, n. 102, Operaio Uno, Bonifica
//   bolla-MNG-3  10 giorni fa  Delta (spa), n. 103
//   bolla-MNG-4  20 giorni fa  Alfa, n. 104
//   bolla-MNG-9  oggi 08:05    senza carichi; il suo file non c'è più
// Lo scarico dei file è finto: un JPEG vero dei collaudi delle funzioni.
//
// PREVISIONE, scritta prima di girarlo (sul codice della 0.66.6 il filtro, il
// fornitore, le colonne nuove, l'apertura da PC e la foto non ci sono: falliscono
// tutti i casi tranne il permesso, che il server già rifiuta per l'azione):
//   1  al telefono (390) il menù «Giorno» ha Oggi, Ieri, Ultimi 7 giorni, Tutte e
//      si apre su «Ultimi 7 giorni»: 4 bolle; Oggi 2, Ieri 1, Tutte 6;
//   2  la riga: in alto «Gamma Idraulica · n. 102»; sotto «scattata il GG/MM alle
//      09:14 · Operaio Uno · Bonifica» (nessun «righe»); poi la pillola; due
//      carichi: «Beta Edilizia, Alfa Laterizi · n. 105, n. 100»; senza carichi
//      «Fornitore non ancora letto» nel colore di app-testo-2; «Delta
//      Elettroforniture · n. 103» senza «spa»;
//   3  il segno dei menù «Cantiere» e «Giorno» è la freccia disegnata degli altri
//      menù (due triangoli di sfondo), non più la «⌄» di testo;
//   4  la riga si apre come prima («Da Gamma Idraulica srl», l'articolo) e dentro
//      c'è «Apri la foto»: la foto si apre nel visore unico, letta con l'azione
//      `foto` della funzione del Magazzino; quella che non c'è più lo dice;
//   5  da PC (1536), dalla forma del 30/12/2026, le colonne sono Scattata, Fornitore,
//      Bolla, Che cosa, Fase, Stato e la freccia; la riga si apre al clic e sotto ha gli
//      articoli, «Mandata da», gli ordini e «Apri la foto»; un secondo clic la chiude; l'ordinamento scelto
//      resta aprendo una riga; la foto si apre nel visore;
//   6  la bolla chiesta da un collegamento (`?bolla=`) fuori dagli ultimi 7
//      giorni apre il filtro su «Tutte», in evidenza;
//   7  chi non ha il Magazzino non vede la tessera e la funzione gli rifiuta la
//      foto (`modulo_spento`): nessun file scaricato;
//   8  a 390 niente scorrimento di lato e comandi di almeno 44 × 44 con la bolla
//      aperta; in console solo gli errori voluti (404 della foto sparita, 403 del
//      permesso).
//
// Ritocchi del Designer sulle schermate (ritorno del 16/12/2026 01:48, «Da
// correggere prima del rilascio», confermati dal Responsabile App):
//   9  (punto 3) in scuro «Ordine del …» e «Bolla del …» (`.mg-vai-ordine`,
//      `.mg-vai-bolla`, `.mg-link-cella`) hanno il colore dei collegamenti del
//      tema scuro (`--blu`, cioè app-bordo-azione), non app-azione: contrasto
//      calcolato ≥ 4,5 su app-scheda e su app-tenue (riga aperta), al telefono
//      e da PC; in chiaro il colore non cambia (app-azione = app-bordo-azione);
//   10 (punto 4) al telefono le righe che si aprono (Bolle, Ordini aperti, Per
//      fornitore) hanno la freccia dell'app «›» di «Non accettati», girata di 90°
//      quando la riga è aperta: niente «⌄»/«⌃» di testo;
//   11 (punto 5) al telefono le bolle vanno per data di scatto, dalla più
//      recente, in ogni filtro, come da PC.
// PREVISIONE sul codice di 79f873c: 9 falliscono i controlli in scuro (circa
// 3:1 su scheda, meno su tenue); passa quello in chiaro. 10 falliscono tutti i
// controlli sul segno (oggi «⌄»/«⌃»). 11 falliscono «Tutte» e «Ultimi 7 giorni»
// (l'ordine è quello del server); «Oggi» con due bolle e «Ieri» con una possono
// passare per caso.
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0620';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['magazzino'], ruoli: ['amministra'] },
  { nome: 'Lettore Magazzino', ufficio: '', tipo: 'persona', moduli: ['bolle', 'magazzino'], ruoli: ['firma'] },
  { nome: 'Senza Magazzino', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto'], ruoli: ['firma'] },
];

// Il giorno a Roma, «AAAA-MM-GG», `n` giorni fa.
const GIORNO_ROMA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
const giornoFa = n => GIORNO_ROMA.format(new Date(Date.now() - n * 86400000));
const giornoMese = g => `${g.slice(8, 10)}/${g.slice(5, 7)}`;

module.exports = {
  nome: 'Magazzino › Bolle 0.66.7: filtro Giorno, fornitore e numero, riga che si apre da PC, foto nel visore',

  async esegui({ browser, app, flow, registro, aiuto }) {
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

    // --- Il banco: le bolle di MNG con le date di adesso -----------------------------------
    const dati = datiInventati({ commesse: ['MNG'] });
    const quando = { 0: [3, '10:02'], 1: [1, '11:30'], 2: [0, '09:14'], 3: [10, '08:40'], 4: [20, '07:55'] };
    for (const b of dati.BolleInArrivo) {
      const i = Number(b.IdClient.split('-').pop());
      const [fa, ora] = quando[i];
      b.DataScatto = `${giornoFa(fa)}T${ora}:00+01:00`;
      b.Created = `${giornoFa(fa)}T${ora}:30+01:00`;
    }
    const gamma = dati.BolleInArrivo.find(b => b.IdClient === 'bolla-MNG-2');
    Object.assign(gamma, { Operatore: 'Operaio Uno', Fase: 'Bonifica', FaseCorretta: null });
    const senzaCarichi = {
      ID: 9900, IdClient: 'bolla-MNG-9', Commessa: 'MNG', Operatore: 'Operaio Due', DataScatto: `${giornoFa(0)}T08:05:00+01:00`, Stato: 'Nuova',
      Fase: 'Bonifica', FaseProposta: 'Bonifica', FaseCorretta: null, RigheGenerate: null, Created: `${giornoFa(0)}T08:06:00+01:00`,
      FileRef: '/sites/prova/BolleInArrivo/BollaSparita.jpg', File: { Length: '11173' },
    };
    dati.BolleInArrivo.push(senzaCarichi);
    const idDi = ic => dati.BolleInArrivo.find(b => b.IdClient === ic).ID;

    const jpeg = fs.readFileSync(path.join(base, 'collaudi', 'jpeg', 'base420.jpg'));
    const scaricati = [];
    const scarica = async fileRef => {
      scaricati.push(fileRef);
      return fileRef === senzaCarichi.FileRef ? null : jpeg;
    };
    const sito = 'https://esempio.sharepoint.invalid/sites/prova';
    const finte = creaListeMagazzinoFinte({ dati });
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const mag = creaMagazzino({ identita, liste: creaListeMagazzino({ sito, chiama: finte.chiama, attendi: async () => {}, scarica }), token: TOKEN });
    const azioni = [];
    const registroFunzioni = [];
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (d, _n, url) => {
      if (url.startsWith('/magazzino')) {
        azioni.push({ azione: d && d.azione, parametri: d && d.parametri });
        return mag.gestisci(d, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      }
      if (url.startsWith('/accesso')) return acc.gestisci(d);
      return regole.leggi(d, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const personaDi = nome => persone.find(p => p.nome === nome).id;
    // «Tutti tutto» (dalla 0.62.0): la semina accende il Magazzino a tutti; a
    // «Senza Magazzino» lo spegne chi amministra, come nel collaudo 57.
    const daSpegnere = persone.find(p => p.nome === 'Senza Magazzino');
    await identita.salvaPersona({ ...daSpegnere, moduli: daSpegnere.moduli.filter(m => m !== 'magazzino') });
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, persona, { opzioni = PC } = {}) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
      }, segn);
      const impronta = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di prova ${nome}`);
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: personaDi(persona) });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      return t;
    }
    const vai = async (t, hash, sel) => {
      await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
      await t.pagina.reload();
      await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(150);
    };
    // I legami (fornitore e numero) arrivano con la seconda lettura: si aspetta
    // che nessuna riga dica più «…».
    const legamiLetti = p => p.waitForFunction(() => document.querySelector('#mg-bolle-elenco')
      && ![...document.querySelectorAll('#mg-bolle-elenco .mg-non-letto, #mg-bolle-elenco td')].some(x => x.textContent.trim() === '…'), null, { timeout: 15000 }).catch(() => {});
    const scegliGiorno = async (p, valore) => {
      await p.selectOption('#mg-giorno', valore, { timeout: 3000 }).catch(() => {});
      await p.waitForTimeout(120);
    };
    const righeTelefono = p => p.$$eval('.mg-riga-bolla', x => x.map(b => ({
      id: Number(b.dataset.bolla),
      tit: ((b.querySelector('.mg-tit') || {}).textContent || '').replace(/\u00a0/g, ' '),
      sotto: (b.querySelector('.mg-sec') || {}).textContent || '',
      pillola: Boolean(b.querySelector('.mg-sotto-pill .mg-pillola')),
    }))).catch(() => []);
    // Il segno del menù: niente «⌄» di testo dopo il riquadro, due triangoli di sfondo nel menù.
    const segnoMenu = (p, sel) => p.$eval(sel, s => {
      const etichetta = s.closest('.mg-filtro');
      const dopo = getComputedStyle(etichetta, '::after').content;
      const sfondo = getComputedStyle(s).backgroundImage;
      return { dopo, triangoli: (sfondo.match(/linear-gradient/g) || []).length };
    }).catch(() => null);
    // La freccia sta dove sta negli altri menù (ritocco obbligatorio del Designer,
    // 15/12/2026): il menù arriva al bordo del suo riquadro e la freccia ha la
    // stessa posizione di un menù comune.
    const posizioneFreccia = (p, sel) => p.$eval(sel, s => {
      const etichetta = s.closest('.mg-filtro');
      const st = getComputedStyle(etichetta);
      const bordoInterno = etichetta.getBoundingClientRect().right - parseFloat(st.borderRightWidth);
      const comune = document.createElement('select');
      document.body.appendChild(comune);
      const attesa = getComputedStyle(comune).backgroundPosition;
      comune.remove();
      return { scarto: Math.round(bordoInterno - s.getBoundingClientRect().right), posizione: getComputedStyle(s).backgroundPosition, attesa };
    }).catch(() => null);
    const fotoNelVisore = async p => {
      await p.waitForFunction(() => {
        const img = document.querySelector('#segn-intera img.segn-intera-foto');
        return (img && img.complete && img.naturalWidth > 0) || document.querySelector('#segn-intera .avviso');
      }, null, { timeout: 15000 }).catch(() => {});
      return p.evaluate(() => {
        const v = document.querySelector('#segn-intera');
        const img = v && v.querySelector('img.segn-intera-foto');
        const esito = v && v.querySelector('#intera-esito');
        return {
          aperto: Boolean(v), larga: img ? img.naturalWidth : 0, titolo: v ? v.querySelector('#intera-titolo').textContent : '',
          esito: esito ? esito.textContent : '', caso: esito ? esito.dataset.caso || '' : '',
        };
      });
    };
    const chiudiVisore = async p => {
      await p.click('#intera-chiudi').catch(() => {});
      await p.waitForSelector('#segn-intera', { state: 'detached', timeout: 5000 }).catch(() => {});
    };

    // --- 1 Telefono: filtro «Giorno» ------------------------------------------------------
    registro.titolo('1 Al telefono il filtro «Giorno»: si apre su «Ultimi 7 giorni»');
    const L = await dispositivo('L', 'Lettore Magazzino', { opzioni: TELEFONO });
    const l = L.pagina;
    await vai(L, '#/magazzino/MNG/bolle', '#mg-corpo .mg-scheda');
    await legamiLetti(l);
    const menu = await l.$eval('#mg-giorno', s => ({ voci: [...s.options].map(o => o.textContent), scelta: s.options[s.selectedIndex].textContent, etichetta: s.closest('label').querySelector('.mg-k').textContent })).catch(() => null);
    registro.controlla('menù «Giorno»: Oggi, Ieri, Ultimi 7 giorni, Tutte; scelto «Ultimi 7 giorni»',
      Boolean(menu) && menu.etichetta === 'Giorno' && menu.voci.join('|') === 'Oggi|Ieri|Ultimi 7 giorni|Tutte' && menu.scelta === 'Ultimi 7 giorni', JSON.stringify(menu));
    const sette = (await righeTelefono(l)).map(r => r.id).sort((a, b) => a - b);
    const attesiSette = ['bolla-MNG-0', 'bolla-MNG-1', 'bolla-MNG-2', 'bolla-MNG-9'].map(idDi).sort((a, b) => a - b);
    registro.controlla('ultimi 7 giorni: le 4 bolle da 3 giorni fa a oggi', JSON.stringify(sette) === JSON.stringify(attesiSette), JSON.stringify(sette));
    const conteggi = {};
    for (const v of ['oggi', 'ieri', 'tutte']) {
      await scegliGiorno(l, v);
      conteggi[v] = (await righeTelefono(l)).length;
    }
    registro.controlla('Oggi 2, Ieri 1, Tutte 6', conteggi.oggi === 2 && conteggi.ieri === 1 && conteggi.tutte === 6, JSON.stringify(conteggi));

    // --- 2 Telefono: la riga ----------------------------------------------------------------
    registro.titolo('2 La riga al telefono: fornitore e numero, poi scattata, chi e fase, poi lo stato');
    const righe = await righeTelefono(l);
    const di = ic => righe.find(r => r.id === idDi(ic)) || {};
    const g = di('bolla-MNG-2');
    registro.controlla('in alto «Gamma Idraulica · n. 102»', g.tit === 'Gamma Idraulica · n. 102', g.tit);
    const sottoAtteso = `scattata il ${giornoMese(giornoFa(0))} alle 09:14 · Operaio Uno · Bonifica`;
    registro.controlla(`sotto «${sottoAtteso}», senza il numero di righe`, g.sotto === sottoAtteso && !/rig/.test(g.sotto), g.sotto);
    registro.controlla('poi la pillola dello stato, su ogni riga', righe.length === 6 && righe.every(r => r.pillola), String(righe.filter(r => r.pillola).length));
    registro.controlla('due carichi: «Beta Edilizia, Alfa Laterizi · n. 105, n. 100»', di('bolla-MNG-0').tit === 'Beta Edilizia, Alfa Laterizi · n. 105, n. 100', di('bolla-MNG-0').tit);
    registro.controlla('«Delta Elettroforniture · n. 103»: anche «spa» tolto', di('bolla-MNG-3').tit === 'Delta Elettroforniture · n. 103', di('bolla-MNG-3').tit);
    // A 390 la fase e l'ultimo numero si leggono: niente puntini (schermate del 16/12/2026).
    const tagliate = await l.$$eval('.mg-riga-bolla .mg-tit, .mg-riga-bolla .mg-sec', x => x
      .filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.textContent.trim())).catch(() => ['errore']);
    registro.controlla('390: fornitore, numeri, chi e fase si leggono interi, senza puntini', tagliate.length === 0, tagliate.join(' | '));
    const nonLetto = await l.evaluate(id => {
      const t = document.querySelector(`.mg-riga-bolla[data-bolla="${id}"] .mg-tit`);
      const sec = document.querySelector(`.mg-riga-bolla[data-bolla="${id}"] .mg-sec`);
      const prova = document.createElement('span');
      prova.style.color = 'var(--app-testo-2)';
      document.body.appendChild(prova);
      const atteso = getComputedStyle(prova).color;
      prova.remove();
      return t ? { testo: t.textContent, colore: getComputedStyle(t).color, atteso, sec: getComputedStyle(sec).color } : null;
    }, senzaCarichi.ID);
    registro.controlla('senza carichi: «Fornitore da leggere» (0.73.0, n. 36) in app-testo-2',
      Boolean(nonLetto) && nonLetto.testo === 'Fornitore da leggere' && nonLetto.colore === nonLetto.atteso, JSON.stringify(nonLetto));

    // --- 3 Il segno dei menù ----------------------------------------------------------------
    registro.titolo('3 Il segno dei menù «Cantiere» e «Giorno»: la freccia degli altri menù');
    for (const [t, forma] of [[l, '390']]) {
      for (const sel of ['#mg-cantiere', '#mg-giorno']) {
        const s = await segnoMenu(t, sel);
        registro.controlla(`${forma} ${sel}: niente «⌄» di testo, due triangoli di sfondo`, Boolean(s) && s.dopo === 'none' && s.triangoli === 2, JSON.stringify(s));
        const f = await posizioneFreccia(t, sel);
        registro.controlla(`${forma} ${sel}: il menù arriva al bordo e la freccia sta dove negli altri menù`,
          Boolean(f) && Math.abs(f.scarto) <= 1 && f.posizione === f.attesa, JSON.stringify(f));
      }
    }

    // --- 4 Telefono: la riga si apre, la foto nel visore -----------------------------------
    registro.titolo('4 Al telefono la riga si apre come prima, e dentro «Apri la foto» nel visore unico');
    await l.click(`.mg-riga-bolla[data-bolla="${gamma.ID}"]`);
    await l.waitForSelector('.mg-bolla-dentro', { timeout: 5000 }).catch(() => {});
    // «Apri la foto» sta in un blocco suo, subito sotto il dettaglio della bolla.
    const dentro = `${await testo(l, '.mg-bolla-dentro')} ${await testo(l, '.mg-bolla-dentro + .mg-foto-riga')}`.replace(/\s+/g, ' ');
    const aperta = await l.$eval(`.mg-riga-bolla[data-bolla="${gamma.ID}"]`, b => b.getAttribute('aria-expanded')).catch(() => '');
    registro.controlla('aperta: «Da Gamma Idraulica srl», «Tubo multistrato 20 mm», «Apri la foto»',
      aperta === 'true' && /Da Gamma Idraulica srl/.test(dentro) && /Tubo multistrato 20 mm/.test(dentro) && /Apri la foto/.test(dentro), `${aperta} · ${dentro.slice(0, 200)}`);
    const misure = await l.evaluate(() => {
      const largo = document.documentElement.scrollWidth > window.innerWidth + 1;
      const piccoli = [...document.querySelectorAll('#vista a, #vista button, #vista select')]
        .filter(x => x.offsetParent !== null)
        .map(x => { const r = x.getBoundingClientRect(); return { n: (x.innerText || x.getAttribute('aria-label') || x.tagName).trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) }; })
        .filter(r => r.w < 44 || r.h < 44);
      return { largo, piccoli };
    });
    registro.controlla('390 con la bolla aperta: niente di lato, nessun comando sotto 44', !misure.largo && misure.piccoli.length === 0, JSON.stringify(misure).slice(0, 200));
    const primaFoto = azioni.length;
    await l.click('.mg-foto-riga .mg-foto-bolla').catch(() => {});
    const vista390 = await fotoNelVisore(l);
    const chiestaFoto = azioni.slice(primaFoto).find(a => a.azione === 'foto');
    registro.controlla('390: la foto si apre nel visore unico, intera', vista390.aperto && vista390.larga > 0, JSON.stringify(vista390));
    registro.controlla('letta con l\'azione `foto` della funzione del Magazzino, per commessa e id',
      Boolean(chiestaFoto) && chiestaFoto.parametri.commessa === 'MNG' && Number(chiestaFoto.parametri.id) === gamma.ID && scaricati.includes(gamma.FileRef), JSON.stringify(chiestaFoto));
    registro.controlla('il titolo del visore dice la bolla', /^Bolla del \d{2}\/\d{2}\/\d{4} alle 09:14$/.test(vista390.titolo), vista390.titolo);
    await chiudiVisore(l);
    await l.click(`.mg-riga-bolla[data-bolla="${senzaCarichi.ID}"]`);
    await l.waitForSelector('.mg-foto-riga .mg-foto-bolla', { timeout: 5000 }).catch(() => {});
    await l.click('.mg-foto-riga .mg-foto-bolla').catch(() => {});
    const sparita = await fotoNelVisore(l);
    registro.controlla('la foto che non c\'è più: «Questa foto non c\'è più.» nel visore', sparita.esito === 'Questa foto non c\'è più.' && sparita.caso === 'allegato_sparito', JSON.stringify(sparita));
    await chiudiVisore(l);

    // --- 5 Da PC ------------------------------------------------------------------------------
    registro.titolo('5 Da PC: colonne nuove, la riga si apre al clic, la foto nel visore');
    const P = await dispositivo('P', 'Lettore Magazzino', { opzioni: PC });
    const p = P.pagina;
    await vai(P, '#/magazzino/MNG/bolle', '#mg-corpo .mg-scheda');
    await legamiLetti(p);
    const teste = await p.$$eval('.mg-tabella thead th', x => x.map(th => th.textContent.replace(/[↕↑↓]/g, '').trim())).catch(() => []);
    registro.controlla('colonne: Scattata, Fornitore, Bolla, Che cosa, Fase, Stato e la freccia',
      teste.join('|') === 'Scattata|Fornitore|Bolla|Che cosa|Fase|Stato|', teste.join('|'));
    const nPc = await p.$$eval('.mg-tabella tbody tr.mg-tr-bolla, .mg-tabella tbody tr[data-bolla]', x => x.length).catch(() => 0);
    registro.controlla('si apre su «Ultimi 7 giorni»: 4 righe', nPc === 4, String(nPc));
    const cella = async (id, n) => p.$eval(`.mg-tabella tr[data-bolla="${id}"] td:nth-child(${n})`, td => td.textContent.replace(/\u00a0/g, ' ').trim()).catch(() => '');
    const gammaPc = [await cella(gamma.ID, 2), await cella(gamma.ID, 3)];
    const zeroPc = [await cella(idDi('bolla-MNG-0'), 2), await cella(idDi('bolla-MNG-0'), 3)];
    registro.controlla('Fornitore «Gamma Idraulica ›», Bolla «102»', gammaPc.join('|') === 'Gamma Idraulica ›|102', gammaPc.join('|'));
    registro.controlla('due carichi: «Beta Edilizia ›» e «Alfa Laterizi ›», e «105, 100»', zeroPc.join('|') === 'Beta Edilizia ›Alfa Laterizi ›|105, 100', zeroPc.join('|'));
    for (const sel of ['#mg-cantiere', '#mg-giorno']) {
      const s = await segnoMenu(p, sel);
      registro.controlla(`1536 ${sel}: niente «⌄» di testo, due triangoli di sfondo`, Boolean(s) && s.dopo === 'none' && s.triangoli === 2, JSON.stringify(s));
      const f = await posizioneFreccia(p, sel);
      registro.controlla(`1536 ${sel}: il menù arriva al bordo e la freccia sta dove negli altri menù`,
        Boolean(f) && Math.abs(f.scarto) <= 1 && f.posizione === f.attesa, JSON.stringify(f));
    }
    await p.click('.mg-ordina[data-chiave="faseTesto"]').catch(() => {});
    await p.click(`.mg-tabella tr[data-bolla="${gamma.ID}"] td:nth-child(4)`).catch(() => {});
    await p.waitForSelector('.mg-tr-dentro', { timeout: 5000 }).catch(() => {});
    const apertoPc = await p.evaluate(id => {
      const d = document.querySelector('.mg-tr-dentro');
      const r = document.querySelector(`.mg-tabella tr[data-bolla="${id}"]`);
      return {
        mandata: d ? (d.querySelector('.mg-bol-mandata') || {}).textContent : '',
        dentro: d ? d.innerText.replace(/\s+/g, ' ') : '', sotto: Boolean(d && r && r.nextElementSibling === d), espansa: r ? r.querySelector('.mg-apri').getAttribute('aria-expanded') : '',
        ordinata: document.querySelector('.mg-tabella th[aria-sort]')?.textContent.replace(/[↕↑↓]/g, '').trim(),
      };
    }, gamma.ID);
    registro.controlla('il clic apre la riga: sotto, «Tubo multistrato 20 mm» e «Apri la foto»',
      apertoPc.sotto && apertoPc.espansa === 'true' && /Tubo multistrato 20 mm/.test(apertoPc.dentro) && /Apri la foto/.test(apertoPc.dentro) && apertoPc.mandata === 'Mandata da Operaio Uno', JSON.stringify(apertoPc));
    registro.controlla('aprendo la riga l\'ordinamento scelto («Fase») resta', apertoPc.ordinata === 'Fase', String(apertoPc.ordinata));
    // La riga aperta resta in colonna: ogni cella sotto la sua testata (schermate del 16/12/2026).
    const colonne = await p.evaluate(id => {
      const th = [...document.querySelectorAll('.mg-tabella > thead th')].map(c => Math.round(c.getBoundingClientRect().left));
      const td = [...document.querySelectorAll(`.mg-tabella tr[data-bolla="${id}"] > td`)].map(c => Math.round(c.getBoundingClientRect().left));
      const r = document.querySelector(`.mg-tabella tr[data-bolla="${id}"]`);
      return { th, td, prima: r ? getComputedStyle(r, '::before').content : '' };
    }, gamma.ID);
    registro.controlla('1536: la riga aperta resta in colonna, ogni cella sotto la sua testata',
      colonne.th.length > 0 && colonne.td.length === colonne.th.length && colonne.td.every((x, i) => Math.abs(x - colonne.th[i]) <= 1), JSON.stringify(colonne));
    const primaPc = azioni.length;
    await p.click('.mg-tr-dentro .mg-foto-bolla').catch(() => {});
    const vistaPc = await fotoNelVisore(p);
    registro.controlla('1536: la foto si apre nel visore unico, intera', vistaPc.aperto && vistaPc.larga > 0 && azioni.slice(primaPc).some(a => a.azione === 'foto'), JSON.stringify(vistaPc));
    await chiudiVisore(p);
    await p.click(`.mg-tabella tr[data-bolla="${gamma.ID}"] td:nth-child(4)`).catch(() => {});
    await p.waitForTimeout(150);
    registro.controlla('un secondo clic la chiude', (await p.$$('.mg-tr-dentro')).length === 0);
    await scegliGiorno(p, 'tutte');
    registro.controlla('da PC «Tutte»: 6 righe', (await p.$$eval('.mg-tabella tr[data-bolla]', x => x.length).catch(() => 0)) === 6);

    // --- 6 La bolla chiesta da un collegamento ------------------------------------------------
    registro.titolo('6 La bolla chiesta da un collegamento, oltre gli ultimi 7 giorni');
    const vecchia = idDi('bolla-MNG-4');
    await vai(P, `#/magazzino/MNG/bolle?bolla=${vecchia}`, '#mg-corpo .mg-scheda');
    await p.waitForSelector(`.mg-tabella tr.mg-evidenza[data-bolla="${vecchia}"]`, { timeout: 8000 }).catch(() => {});
    const coll = await p.evaluate(id => ({
      filtro: document.querySelector('#mg-giorno')?.value, evid: [...document.querySelectorAll('tr.mg-evidenza')].map(r => Number(r.dataset.bolla)), id,
    }), vecchia);
    registro.controlla('il filtro si apre su «Tutte» e la bolla è in evidenza', coll.filtro === 'tutte' && coll.evid.join() === String(vecchia), JSON.stringify(coll));

    // --- 7 Permesso --------------------------------------------------------------------------------
    registro.titolo('7 Chi non ha il Magazzino non vede la foto');
    const S = await dispositivo('S', 'Senza Magazzino', { opzioni: TELEFONO });
    await vai(S, '#/home', '#vista');
    const tessere = await S.pagina.$$eval('a[href^="#/"]', x => x.map(a => a.getAttribute('href'))).catch(() => []);
    const primaS = scaricati.length;
    const rifiuto = await S.pagina.evaluate(async id => {
      try {
        await (await import('./modules/magazzino/servizio.js')).fotoBolla('MNG', id);
        return 'foto ricevuta';
      } catch (e) {
        return e.caso || e.message;
      }
    }, gamma.ID);
    registro.controlla('nessuna tessera del Magazzino', !tessere.includes('#/magazzino'), tessere.join(', '));
    registro.controlla('la funzione rifiuta la foto: «modulo_spento», nessun file scaricato', rifiuto === 'modulo_spento' && scaricati.length === primaS, `${rifiuto} · ${scaricati.length - primaS}`);

    // --- 9 Contrasto dei collegamenti in scuro (Designer, 16/12/2026, punto 3) -------------------------
    registro.titolo('9 In scuro «Ordine del …» e «Bolla del …» si leggono: contrasto ≥ 4,5 su app-scheda e su app-tenue');
    const scuro = async t => { await t.evaluate(() => { document.documentElement.dataset.tema = 'scuro'; }); await t.waitForTimeout(150); };
    const contrastiLink = t => t.evaluate(() => {
      const rgb = s => (String(s).match(/[\d.]+/g) || []).slice(0, 3).map(Number);
      const lum = c => {
        const [r, g, b] = c.map(v => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const rapporto = (a, b) => { const x = lum(rgb(a)); const y = lum(rgb(b)); return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100; };
      const gettone = n => { const c = document.createElement('span'); c.style.color = `var(${n})`; document.body.append(c); const v = getComputedStyle(c).color; c.remove(); return v; };
      const fondoDi = e => {
        for (let x = e; x; x = x.parentElement) {
          const c = getComputedStyle(x).backgroundColor;
          if (c && c !== 'transparent' && !/rgba\(\d+, \d+, \d+, 0\)/.test(c)) return c;
        }
        return gettone('--app-pagina');
      };
      const scheda = gettone('--app-scheda'); const tenue = gettone('--app-tenue');
      return [...document.querySelectorAll('.mg-vai-ordine, .mg-vai-bolla, .mg-link-cella')].filter(e => e.offsetParent !== null).map(e => {
        const c = getComputedStyle(e).color;
        return { testo: e.textContent.trim().slice(0, 28), colore: c, azione: gettone('--app-azione'), suScheda: rapporto(c, scheda), suTenue: rapporto(c, tenue), suFondo: rapporto(c, fondoDi(e)) };
      });
    });
    const leggibili = l9 => l9.length > 0 && l9.every(x => x.suScheda >= 4.5 && x.suTenue >= 4.5 && x.suFondo >= 4.5);
    // Apre, una dopo l'altra, le righe finché dentro compare il collegamento cercato.
    const apriFinoA = async (t, righe, cercato) => {
      const ids = await t.$$eval(righe, x => x.map(r => r.dataset.bolla || r.dataset.ordine));
      for (const id of ids) {
        await t.click(`${righe}[data-${righe.includes('ordine') ? 'ordine' : 'bolla'}="${id}"]`).catch(() => {});
        await t.waitForTimeout(200);
        if (await t.$(cercato)) return true;
      }
      return false;
    };
    await vai(L, '#/magazzino/MNG/bolle', '#mg-corpo .mg-scheda');
    await legamiLetti(l);
    await scuro(l);
    await apriFinoA(l, '.mg-riga-bolla', '.mg-bolla-dentro .mg-vai-ordine');
    const c390b = await contrastiLink(l);
    registro.dice('390 Bolle, bolla aperta', c390b);
    registro.controlla('390 in scuro, «Ordine del …» nella bolla aperta: ≥ 4,5 su scheda, su tenue e sul suo fondo', leggibili(c390b), JSON.stringify(c390b).slice(0, 300));
    await vai(L, '#/magazzino/MNG/ordini', '#mg-corpo .mg-scheda');
    await scuro(l);
    await l.waitForSelector('.mg-riga-ordine', { timeout: 10000 }).catch(() => {});
    // I legami degli ordini arrivano con la seconda lettura.
    await l.waitForTimeout(1500);
    await apriFinoA(l, '.mg-riga-ordine', '.mg-sotto-righe .mg-vai-bolla');
    const c390o = await contrastiLink(l);
    registro.dice('390 Ordini aperti, ordine aperto', c390o);
    registro.controlla('390 in scuro, «Bolla del …» nell\'ordine aperto: ≥ 4,5 su scheda, su tenue e sul suo fondo', leggibili(c390o), JSON.stringify(c390o).slice(0, 300));
    await vai(P, '#/magazzino/MNG/bolle', '#mg-corpo .mg-scheda');
    await legamiLetti(p);
    await p.click(`.mg-tabella tr[data-bolla="${gamma.ID}"] td:nth-child(4)`).catch(() => {});
    await p.waitForSelector('.mg-tr-dentro .mg-vai-ordine', { timeout: 5000 }).catch(() => {});
    const chiaroPc = await contrastiLink(p);
    registro.controlla('1536 in chiaro il colore di «Ordine del …» nella riga aperta resta app-azione', chiaroPc.length > 0 && chiaroPc.every(x => x.colore === x.azione), JSON.stringify(chiaroPc.slice(0, 2)));
    await scuro(p);
    await p.waitForSelector('.mg-tr-dentro', { timeout: 5000 }).catch(() => {});
    const scuroPc = await contrastiLink(p);
    registro.dice('1536 ordini nella riga aperta', scuroPc.slice(0, 3));
    registro.controlla('1536 in scuro, «Ordine del …» nella riga aperta: ≥ 4,5 su scheda, su tenue e sul suo fondo', leggibili(scuroPc), JSON.stringify(scuroPc).slice(0, 300));

    // --- 10 La freccia delle righe che si aprono, al telefono (punto 4) ------------------------------
    registro.titolo('10 Al telefono le righe che si aprono hanno la freccia dell\'app «›», girata quando la riga è aperta');
    const segni = (t, righe) => t.$$eval(righe, x => x.map(r => {
      const v = r.querySelector('.mg-va');
      const m = ((v ? getComputedStyle(v).transform : '').match(/matrix\(([^)]+)\)/) || [])[1];
      const sen = m ? Number(m.split(',')[1]) : 0;
      const dettagli = r.closest('details');
      return {
        segno: v ? v.textContent.trim() : '', colore: v ? getComputedStyle(v).color : '',
        aperta: r.getAttribute('aria-expanded') === 'true' || Boolean(dettagli && r.parentElement === dettagli && dettagli.open),
        giro: Math.round(Math.asin(Math.max(-1, Math.min(1, sen))) * 180 / Math.PI),
      };
    })).catch(() => []);
    const senzaSegniDiTesto = t => t.$eval('#vista', v => !/[⌄⌃]/.test(v.textContent)).catch(() => false);
    const frecceGiuste = s => s.length > 0 && s.some(x => x.aperta) && s.every(x => x.segno === '›' && x.giro === (x.aperta ? 90 : 0));
    for (const [pagina, righe, apri] of [
      ['bolle', '.mg-riga-bolla', `.mg-riga-bolla[data-bolla="${gamma.ID}"]`],
      ['ordini', '.mg-riga-ordine', '.mg-riga-ordine'],
      ['fornitori', '.mg-pf-testa', '.mg-pf-blocco:not([open]) > .mg-pf-testa'],
    ]) {
      await vai(L, `#/magazzino/MNG/${pagina}`, '#mg-corpo .mg-scheda');
      await l.waitForSelector(righe, { timeout: 10000 }).catch(() => {});
      if (pagina === 'bolle') await legamiLetti(l); else await l.waitForTimeout(800);
      await l.click(apri).catch(() => {});
      await l.waitForTimeout(400);
      const s = await segni(l, righe);
      registro.dice(`390 ${pagina}`, s.slice(0, 4));
      registro.controlla(`390 ${pagina}: ogni riga ha «›»; girata di 90° solo quella aperta`, frecceGiuste(s), JSON.stringify(s.slice(0, 4)));
      registro.controlla(`390 ${pagina}: nessun «⌄» o «⌃» di testo nella pagina`, await senzaSegniDiTesto(l));
    }

    // --- 11 Al telefono l'ordine per data di scatto (punto 5) ----------------------------------------
    registro.titolo('11 Al telefono le bolle vanno per data di scatto, dalla più recente, in ogni filtro, come da PC');
    const perScatto = ['bolla-MNG-2', 'bolla-MNG-9', 'bolla-MNG-1', 'bolla-MNG-0', 'bolla-MNG-3', 'bolla-MNG-4'].map(idDi);
    await vai(L, '#/magazzino/MNG/bolle', '#mg-corpo .mg-scheda');
    await legamiLetti(l);
    let tutteTelefono = [];
    for (const v of ['oggi', 'ieri', 'settimana', 'tutte']) {
      await scegliGiorno(l, v);
      const ids = (await righeTelefono(l)).map(r => r.id);
      if (v === 'tutte') tutteTelefono = ids;
      const atteso = perScatto.filter(id => ids.includes(id));
      registro.controlla(`390 «${v}»: dalla più recente per data di scatto`, ids.length > 0 && JSON.stringify(ids) === JSON.stringify(atteso), `${JSON.stringify(ids)} invece di ${JSON.stringify(atteso)}`);
    }
    await vai(P, '#/magazzino/MNG/bolle', '#mg-corpo .mg-scheda');
    await legamiLetti(p);
    await scegliGiorno(p, 'tutte');
    const tuttePc = await p.$$eval('.mg-tabella tr[data-bolla]', x => x.map(r => Number(r.dataset.bolla))).catch(() => []);
    registro.controlla('«Tutte»: 6 bolle, nello stesso ordine al telefono e da PC', tutteTelefono.length === 6 && JSON.stringify(tutteTelefono) === JSON.stringify(tuttePc),
      `${JSON.stringify(tutteTelefono)} · PC ${JSON.stringify(tuttePc)}`);

    // --- Console ---------------------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), ['status of 404 (Not Found)', 'status of 403 (Forbidden)']);
    for (const x of tutti) await x.contesto.close();
  },
};
