// Collaudo 126 — Giro fatture: proposta di codifica e dubbi (B2, 21/12/2026). Parole di Francesco:
// «le fatture del giro dovrebbero essere portate come i sal, ovvero con già una proposta di codifica e con
// i dubbi segnalati». Fonte dei dati: ritorno delle Fatture del 21/12/2026 17:12 (VistaRigheGiro).
//
// Banco: creaBanco({ giroFatture: true }), archivio finto del giro (DATI INVENTATI). Fatture usate:
//   109/2026 «Da guardare a mano» (Eccezioni), 3 righe: riga 1 senza proposta e gialla («Nessuno storico»),
//            riga 2 rossa («Sopra la mediana», proposta dai SAL), riga 3 verde (proposta dall'ordine);
//   101/2026 «Pronte da autorizzare», 2 righe con proposta: riga 1 rossa, riga 2 verde;
//   106/2026 «Fornitore da classificare», 7 righe senza proposta.
//
// PREVISIONE, scritta prima di girarlo (sul ramo prima di B2 rossi i casi 1, 2, 3 e 4; il 5 verde):
//   1  funzioni pure: dubbiDi e fraseFonte su schede costruite — nessun dubbio con proposta completa e
//      verde; «Nessuna proposta di codifica dal giro per le 2 righe.»; proposta in parte dal consuntivo
//      («manca attività, lavorazione»); i due MotivoBlocco noti in parole;
//   2  109/2026: riquadro senza titolo (aria-label «Da guardare · 3») con, in quest'ordine, il perché,
//      «Nessuna proposta di codifica per una riga: riga 1.», «In rosso la riga 2, in giallo la riga 1.»
//      (rosso e giallo col motivo stanno sulla riga: scelta a del Responsabile, 21/12/2026 20:34);
//      la fonte «Proposta del giro dai SAL del fornitore (riga 2), dall'ordine (riga 3).»;
//   3  109/2026, sola lettura: la frase «Codifica già decisa, in sola lettura…», i due modi tolti, tutti
//      i menù spenti, niente «Salva»; «Autorizza» spento (riga 1 senza codifica) con la frase «La codifica
//      decisa non è ancora arrivata dal giro…»; «Non autorizzare» e «Rinvia» accesi; N col motivo la
//      registra (un evento Autorizzazione NonAutorizzata, nessuna codifica);
//   4  101/2026 (non Eccezioni): un dubbio solo, «In rosso la riga 1.», fonte con due
//      voci; «Salva» c'è, i menù sono accesi, la frase della sola lettura no;
//   5  106/2026: il dubbio del fornitore non classificato e «Nessuna proposta di codifica dal giro per le
//      7 righe.»; console pulita.
const path = require('path');
const { pathToFileURL } = require('url');
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const PORTA = aiuto.PORTA_APP + 40; // +40 app, +41 funzioni
const RADICE = path.resolve(__dirname, '..');
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const attesa = ms => new Promise(r => setTimeout(r, ms));

module.exports = {
  nome: 'Giro fatture: proposta di codifica e dubbi, «Da guardare a mano» in sola lettura (B2)',

  async esegui({ browser, registro }) {
    registro.titolo('1 Funzioni pure');
    const m = await import(pathToFileURL(path.join(RADICE, 'modules', 'giro-fatture', 'index.js')).href);
    const riga = (n, proposta, colore = '', motivo = '') => ({ numeroLinea: n, proposta, colore, motivo });
    const fattura = (x = {}) => ({ famiglia: 'B', motivoBlocco: '', daGuardare: '', ...x });
    const piena = { commessa: 'BOS', fase: 'Strutture', attivita: 'Ferro', lavorazione: 'L001', fonte: 'Ordine' };
    const zero = m.dubbiDi({ fattura: fattura(), righe: [riga(1, piena, 'verde', 'Prezzo a listino')] });
    registro.controlla('proposta completa e verde: nessun dubbio', zero.length === 0, JSON.stringify(zero));
    registro.controlla('fonte: «Proposta del giro dall\'ordine.»', m.fraseFonte({ righe: [riga(1, piena)] }) === 'Proposta del giro dall\'ordine.');
    const vuota = { commessa: '', fase: '', attivita: '', lavorazione: '', fonte: 'Nessuna' };
    const due = m.dubbiDi({ fattura: fattura(), righe: [riga(1, vuota), riga(2, { ...vuota, fonte: '' })] }).map(d => d.testo);
    registro.controlla('«Nessuna proposta di codifica dal giro per le 2 righe.»', due.length === 1 && due[0] === 'Nessuna proposta di codifica dal giro per le 2 righe.', due.join(' | '));
    const storia = { commessa: 'BOS', fase: 'Strutture', attivita: '', lavorazione: '', fonte: 'StoriaConsuntivo' };
    const parte = m.dubbiDi({ fattura: fattura(), righe: [riga(1, storia)] }).map(d => d.testo);
    registro.controlla('proposta in parte dal consuntivo: «… manca attività, lavorazione.»', parte[0] === 'Proposta solo in parte per una riga (riga 1): manca attività, lavorazione.', parte.join(' | '));
    registro.controlla('MotivoBlocco «aperta, fuori dal giro: …» in parole', m.motivoInParole('aperta, fuori dal giro: senza data di arrivo e codifica dal consuntivo storico')
      === 'Fattura aperta rimasta fuori dai giri di prima: senza data di arrivo e codifica dal consuntivo storico.', m.motivoInParole('aperta, fuori dal giro: senza data di arrivo'));
    registro.controlla('MotivoBlocco «codificata, autorizzazione da decidere (…)» in parole', m.motivoInParole('codificata, autorizzazione da decidere (registro)') === 'Già codificata: manca solo l\'autorizzazione.');
    registro.controlla('Eccezioni è il gruppo in sola lettura', JSON.stringify(m.BLOCCHI_SOLO_AUTORIZZA) === '["Eccezioni"]');

    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
    const base = banco.app.indirizzo;
    const aperti = [];
    try {
      const t = await aiuto.nuovoTelefono(browser, PC);
      aperti.push(t);
      const p = t.pagina;
      await p.goto(`${base}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
      await p.waitForURL(/index\.html/, { timeout: 20000 });
      await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
      await p.goto(`${base}/index.html#/giro-fatture`);
      await p.waitForSelector('.gf-riga', { timeout: 20000 });
      await p.waitForSelector('.gf-fattura', { timeout: 20000 });
      const st = banco.archivioGiro.stato;
      const chiaveDi = numero => st.coda.find(c => c.Numero === numero).Chiave;
      const apri = async numero => {
        const k = chiaveDi(numero);
        await aiuto.riapriElenco(p);
        await p.click(`.gf-riga[data-chiave="${k.replace(/"/g, '\\"')}"]`);
        await p.waitForFunction(kk => document.querySelector('.gf-fattura')?.dataset.chiave === kk, k, { timeout: 10000 });
        await attesa(300);
        return k;
      };
      const dubbi = () => p.$$eval('#gf-dubbi li', x => x.map(y => ({ tipo: y.dataset.tipo, testo: y.textContent.trim() }))).catch(() => []);
      const testo = sel => p.$eval(sel, x => x.textContent.trim()).catch(() => '');

      registro.titolo('2 109/2026, «Da guardare a mano»: i dubbi');
      registro.controlla('109/2026 è nel gruppo Eccezioni', st.coda.find(c => c.Numero === '109/2026').Blocco === 'Eccezioni');
      const k109 = await apri('109/2026');
      const d109 = await dubbi();
      const etichetta = await p.$eval('#gf-dubbi', x => x.getAttribute('aria-label')).catch(() => '');
      registro.controlla('riquadro senza titolo, «Da guardare · 3» solo per chi legge con la voce', await p.$('#gf-dubbi h3') === null && etichetta === 'Da guardare · 3', etichetta);
      registro.controlla('i tre dubbi nell\'ordine: perché, senza proposta, la frase dei colori',
        JSON.stringify(d109.map(x => x.tipo)) === '["motivo","senza-proposta","colori"]'
        && d109[1].testo === 'Nessuna proposta di codifica per una riga: riga 1.' && d109[2].testo === 'In rosso la riga 2, in giallo la riga 1.',
        d109.map(x => x.testo).join(' | '));
      registro.controlla('il motivo del rosso e del giallo sta sulla riga, non nel riquadro',
        !/Sopra la mediana|Nessuno storico/.test(await testo('#gf-dubbi')) && /Sopra la mediana/.test(await testo('.gf-righe')) && /Nessuno storico/.test(await testo('.gf-righe')));
      registro.controlla('la fonte: «Proposta del giro dai SAL del fornitore (riga 2), dall\'ordine (riga 3).»',
        (await testo('#gf-dubbi .gf-fonte')) === 'Proposta del giro dai SAL del fornitore (riga 2), dall\'ordine (riga 3).', await testo('#gf-dubbi .gf-fonte'));

      registro.titolo('3 109/2026: sola lettura, si autorizza soltanto');
      registro.controlla('frase della sola lettura', /^Codifica già decisa, in sola lettura/.test(await testo('#gf-sola-lettura')), await testo('#gf-sola-lettura'));
      registro.controlla('i due modi non ci sono', await p.$('.gf-fattura .gf-modo') === null && await p.$('input[name="gf-modo"]') === null);
      const menu = await p.$$eval('.gf-fattura .gf-codifica select, .gf-fattura .gf-codifica input', x => ({ tutti: x.length, spenti: x.filter(y => y.disabled).length })).catch(() => ({}));
      registro.controlla('tutti i menù della codifica spenti', menu.tutti > 0 && menu.tutti === menu.spenti, JSON.stringify(menu));
      registro.controlla('niente «Salva»', await p.$('#gf-salva') === null);
      registro.controlla('«Autorizza» spento: la riga 1 non ha codifica', await p.$('#gf-autorizza[disabled]') !== null);
      registro.controlla('la frase: «La codifica decisa non è ancora arrivata dal giro…»', /^La codifica decisa non è ancora arrivata dal giro/.test(await testo('#gf-manca')), await testo('#gf-manca'));
      registro.controlla('«Non autorizzare» e «Rinvia» accesi', await p.$('#gf-no:not([disabled])') !== null && await p.$('#gf-rinvia:not([disabled])') !== null);
      const prima = st.decisioni.length;
      await p.click('#gf-no');
      await p.waitForSelector('#gf-testo', { timeout: 5000 });
      await p.fill('#gf-testo', 'Prezzo da chiarire col fornitore');
      await p.click('#gf-conferma-testo');
      for (let i = 0; i < 30 && st.decisioni.length === prima; i += 1) await attesa(500);
      const nuovi = st.decisioni.slice(prima).filter(x => x.Chiave === k109);
      registro.controlla('N col motivo: un evento Autorizzazione NonAutorizzata, nessuna codifica',
        nuovi.length === 1 && nuovi[0].Tipo === 'Autorizzazione' && nuovi[0].Decisione === 'NonAutorizzata', JSON.stringify(nuovi.map(x => [x.Tipo, x.Decisione, x.NumeroLinea])));

      registro.titolo('4 101/2026: proposta da confermare, si codifica');
      await apri('101/2026');
      const d101 = await dubbi();
      registro.controlla('un dubbio solo: «In rosso la riga 1.»', d101.length === 1 && d101[0].testo === 'In rosso la riga 1.', d101.map(x => x.testo).join(' | '));
      registro.controlla('la fonte con due voci', (await testo('#gf-dubbi .gf-fonte')) === 'Proposta del giro dall\'ultima codifica dello stesso fornitore (riga 1), dai SAL del fornitore (riga 2).', await testo('#gf-dubbi .gf-fonte'));
      registro.controlla('«Salva» c\'è, menù accesi, niente frase della sola lettura',
        await p.$('#gf-salva') !== null && await p.$('.gf-fattura .gf-codifica select:not([disabled])') !== null && await p.$('#gf-sola-lettura') === null);

      registro.titolo('5 106/2026: fornitore da classificare');
      await apri('106/2026');
      const d106 = (await dubbi()).map(x => x.testo);
      registro.controlla('fornitore non classificato e nessuna proposta per le 7 righe',
        d106.includes('Fornitore non ancora classificato: il giro non sa se aspettarsi SAL o bolle.') && d106.includes('Nessuna proposta di codifica dal giro per le 7 righe.'), d106.join(' | '));
      registro.controllaConsole(t.errori);
    } finally {
      for (const x of aperti) await x.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  },
};
