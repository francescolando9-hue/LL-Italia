// Collaudo 126 — Giro fatture: proposta di codifica e dubbi (B2, 21/12/2026). Parole di Francesco:
// «le fatture del giro dovrebbero essere portate come i sal, ovvero con già una proposta di codifica e con
// i dubbi segnalati». Fonte dei dati: ritorno delle Fatture del 21/12/2026 17:12 (VistaRigheGiro).
//
// Banco: creaBanco({ giroFatture: true }), archivio finto del giro (DATI INVENTATI). Fatture usate:
//   109/2026 «Da guardare a mano» (Eccezioni), 3 righe: riga 1 senza proposta e gialla («Nessuno storico»),
//            riga 2 rossa («Sopra la mediana», proposta dai SAL), riga 3 verde (proposta dall'ordine);
//   122/2026 «Codifica proposta», 2 righe con proposta: riga 1 rossa, riga 2 verde;
//   106/2026 «Fornitore da classificare», 7 righe senza proposta;
//   117/2026 «Pronte da autorizzare», già registrata, l'ultima delle 4 righe a importo zero e senza codifica;
//   151/2026 «Già codificate», dal consuntivo storico senza lavorazione.
//
// AGGIORNATO il 22/12/2026 (Francesco: la codifica e l'autorizzazione sono due conferme separate). PREVISIONE,
// scritta prima di girarlo; dove è diversa da quella sotto, vale questa:
//   4  la proposta da confermare si prova sulla 122/2026 (la 101/2026 è già codificata), fonte «Proposta del giro
//      dai SAL del fornitore (riga 1), dall'ordine (riga 2).»; il pulsante dice «Conferma la codifica»;
//   6  117/2026: «Già registrata in Matrix: qui scegli solo se autorizzarla.», nessun menù, la riga a importo zero non
//      dice «manca», «Autorizza» acceso; 151/2026: «manca» dove manca la lavorazione, e il dubbio per intero;
//   7  confermata la 122/2026, riaperta è «In registrazione» e «Autorizza» è acceso (23/12/2026, Francesco:
//      «Sì, toglila», l'attesa del giro fra codifica e autorizzazione).
//
// PREVISIONE, riscritta prima di girarlo dopo il ritorno del Designer del 21/12/2026 20:59 (nel riquadro
// solo i dubbi della fattura, 8 parole al massimo; ciò che riguarda una riga sta sulla riga; una frase sola in alto):
//   1  funzioni pure: nessun dubbio con proposta completa e verde; «Nessuna proposta di codifica dal giro.» quando
//      nessuna riga ha proposta; proposta in parte: niente nel riquadro; MotivoBlocco noti corti; un dubbio oltre
//      le 8 parole rimanda a «Per l'ufficio»; un perché che parla di una riga non si ripete;
//   2  109/2026: riquadro senza titolo (aria-label «Da guardare · 1») col solo «In rosso la riga 2, in giallo la
//      riga 1.»; niente «Proposta del giro…» perché la codifica non è arrivata;
//   3  109/2026, sola lettura: in alto la frase sola «La codifica non è ancora arrivata dal giro: puoi solo non
//      autorizzare o rinviare.», niente riquadro giallo in basso; i due modi tolti, menù spenti, niente «Salva»;
//      «Autorizza» spento; «Non autorizzare» e «Rinvia» accesi; N col motivo la registra;
//   4  101/2026 (non Eccezioni): un dubbio solo, «In rosso la riga 1.», fonte con due voci; «Salva» c'è;
//   5  106/2026: «Fornitore non ancora classificato.» e «Nessuna proposta di codifica dal giro.»; ogni dubbio
//      in 8 parole al massimo; console pulita.
// Aggiunta prima di girarlo dopo il ritorno del Designer del 21/12/2026 21:09: un dubbio lungo diventa «Un dubbio del
// giro: leggilo in «Per l'ufficio».», due «2 dubbi del giro: leggili in «Per l'ufficio».» (una voce sola); sulla 109
// (codifica non arrivata) niente menù della codifica né intestazione «Commessa · Fase · …», le 3 righe restano.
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
    registro.controlla('nessuna riga con proposta: «Nessuna proposta di codifica dal giro.»', due.length === 1 && due[0] === 'Nessuna proposta di codifica dal giro.', due.join(' | '));
    const data = m.dubbiDi({ fattura: fattura({ codificata: true }), righe: [riga(1, vuota)] }).map(d => d.testo);
    registro.controlla('codificata nell\'app: niente «Nessuna proposta di codifica dal giro.»', data.length === 0, data.join(' | '));
    const storia = { commessa: 'BOS', fase: 'Strutture', attivita: '', lavorazione: '', fonte: 'StoriaConsuntivo' };
    const parte = m.dubbiDi({ fattura: fattura(), righe: [riga(1, storia)] }).map(d => d.testo);
    // Designer, 21/12/2026 20:59: ciò che riguarda una riga sta sulla riga; nel riquadro solo i dubbi della fattura, 8 parole al massimo.
    registro.controlla('proposta in parte: niente nel riquadro (i menù vuoti stanno sulla riga)', parte.length === 0, parte.join(' | '));
    registro.controlla('MotivoBlocco «aperta, fuori dal giro: …» in parole, corto', m.motivoInParole('aperta, fuori dal giro: senza data di arrivo e codifica dal consuntivo storico')
      === 'Fattura aperta rimasta fuori dai giri di prima.', m.motivoInParole('aperta, fuori dal giro: senza data di arrivo'));
    const lunga = m.dubbiDi({ fattura: fattura({ daGuardare: 'Correzione chiesta dalla contabilità per mail il giorno dopo la registrazione' }), righe: [riga(1, piena, 'verde')] }).map(d => d.testo);
    registro.controlla('un dubbio della fattura oltre le 8 parole: «Un dubbio del giro: leggilo in «Per l\'ufficio».»', lunga.length === 1 && lunga[0] === 'Un dubbio del giro: leggilo in «Per l\'ufficio».', lunga.join(' | '));
    const lunghe = m.dubbiDi({ fattura: fattura({ motivoBlocco: 'Il fornitore ha mandato due volte la stessa fattura con date diverse', daGuardare: 'Correzione chiesta dalla contabilità per mail il giorno dopo la registrazione' }), righe: [riga(1, piena, 'verde')] }).map(d => d.testo);
    registro.controlla('due dubbi lunghi: una voce sola «2 dubbi del giro: leggili in «Per l\'ufficio».»', JSON.stringify(lunghe) === JSON.stringify(['2 dubbi del giro: leggili in «Per l\'ufficio».']), lunghe.join(' | '));
    const suRiga = m.dubbiDi({ fattura: fattura({ motivoBlocco: 'Prezzo sopra la mediana su una riga' }), righe: [riga(1, piena, 'rosso', 'Sopra la mediana')] }).map(d => d.testo);
    registro.controlla('un perché che parla di una riga non si ripete nel riquadro; con una riga sola non serve dire quale', suRiga.length === 0, suRiga.join(' | '));
    const suDue = m.dubbiDi({ fattura: fattura(), righe: [riga(1, piena, 'rosso', 'Sopra la mediana'), riga(2, piena, 'verde')] }).map(d => d.testo);
    registro.controlla('con più righe: «In rosso la riga 1.»', JSON.stringify(suDue) === '["In rosso la riga 1."]', suDue.join(' | '));
    registro.controlla('MotivoBlocco «codificata, autorizzazione da decidere (…)» non si ripete: lo dice già la frase in alto', m.motivoInParole('codificata, autorizzazione da decidere (registro)') === '');
    // La sola lettura non la decide più il blocco, ma la codifica: data e visibile, data e non arrivata, in attesa del giro.
    const gruppo = x => m.gruppoDi({ blocco: 'Eccezioni', stato: 'da-autorizzare', codificaVisibile: true, ...x });
    registro.controlla('Eccezioni: già codificate, codifica non arrivata, da guardare a mano, in attesa del giro',
      JSON.stringify([gruppo({}), gruppo({ codificaVisibile: false }), gruppo({ stato: 'da-codificare' })]) === '["gia","nonvisibile","mano"]');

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
      await p.waitForSelector('.gf-riga', { state: 'attached', timeout: 20000 });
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
      // Quelli a video: «In rosso la riga…» tace quando le righe si vedono già (30/12/2026).
      const dubbi = () => p.$$eval('#gf-dubbi li', x => x.filter(y => y.checkVisibility()).map(y => ({ tipo: y.dataset.tipo, testo: y.textContent.trim() }))).catch(() => []);
      const testo = sel => p.$eval(sel, x => x.textContent.trim()).catch(() => '');

      registro.titolo('2 109/2026, «Da guardare a mano»: i dubbi');
      registro.controlla('109/2026 è nel gruppo Eccezioni', st.coda.find(c => c.Numero === '109/2026').Blocco === 'Eccezioni');
      const k109 = await apri('109/2026');
      const d109 = await dubbi();
      registro.controlla('riquadro senza titolo; le tre righe si vedono coi pallini, quindi «In rosso la riga 2…» tace e il riquadro non c\'è', await p.$('#gf-dubbi h3') === null && d109.length === 0, d109.map(x => x.testo).join(' | '));
      // Nella finestra bassa la riga rossa sta sotto la barra: allora si dice.
      await p.setViewportSize({ width: 1536, height: 440 });
      await attesa(400);
      const basso = await dubbi();
      const etichetta = await p.$eval('#gf-dubbi', x => x.getAttribute('aria-label')).catch(() => '');
      registro.controlla('righe fuori vista: solo «In rosso la riga 2, in giallo la riga 1.» (niente motivi ripetuti), «Da guardare · 1» per la voce',
        basso.length === 1 && basso[0].testo === 'In rosso la riga 2, in giallo la riga 1.' && etichetta === 'Da guardare · 1', `${basso.map(x => x.testo).join(' | ')} · ${etichetta}`);
      await p.setViewportSize(PC.viewport);
      await attesa(400);
      registro.controlla('il motivo del rosso e del giallo sta sulla riga in parole corte, non nel riquadro; il testo del giro in «Per l\'ufficio»',
        !/Sopra la mediana|Nessuno storico|Primo acquisto/.test(await testo('#gf-dubbi')) && /Sopra la mediana/.test(await testo('.gf-righe')) && /Primo acquisto di questo articolo/.test(await testo('.gf-righe')) && /Nessuno storico/.test(await testo('.gf-ufficio')));
      registro.controlla('codifica non arrivata: niente riga «Proposta del giro…»', await p.$('.gf-fonte') === null && !/Proposta del giro/.test(await testo('#gf-dubbi')), await testo('#gf-dubbi'));

      registro.titolo('3 109/2026: sola lettura, si autorizza soltanto');
      registro.controlla('una frase sola in alto, dallo stato vero: «La codifica non è ancora arrivata dal giro: puoi solo non autorizzare o rinviare.»',
        (await testo('#gf-sola-lettura')) === 'La codifica non è ancora arrivata dal giro: puoi solo non autorizzare o rinviare.'
        && await p.$eval('#gf-sola-lettura', x => x.dataset.codifica).catch(() => '') === 'manca' && !/già decisa/.test(await testo('.gf-fattura')), await testo('#gf-sola-lettura'));
      registro.controlla('i due modi non ci sono', await p.$('.gf-fattura .gf-modo') === null && await p.$('input[name="gf-modo"]') === null);
      const menu = await p.$$eval('.gf-fattura .gf-codifica select, .gf-fattura .gf-codifica input', x => x.length).catch(() => -1);
      registro.controlla('codifica non arrivata: nessun menù della codifica', menu === 0, String(menu));
      registro.controlla('niente intestazione «Commessa · Fase · Attività · Lavorazione»', await p.$('.gf-intesta-codifica') === null && await p.$('.gf-riga-codifica') === null && await p.$('.gf-codifica-tutta') === null);
      const righe109 = await p.$$eval('.gf-righe tbody tr[data-linea]', x => x.length).catch(() => 0);
      registro.controlla('le 3 righe restano, col pallino sulle due colorate', righe109 === 3 && (await p.$$('.gf-righe .gf-pallino')).length >= 2, String(righe109));
      registro.controlla('niente «Salva»', await p.$('#gf-salva') === null);
      registro.controlla('«Autorizza» spento: la riga 1 non ha codifica', await p.$('#gf-autorizza[disabled]') !== null);
      registro.controlla('niente riquadro giallo in basso', await p.$('#gf-manca') === null);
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

      registro.titolo('4 122/2026: proposta da confermare, si codifica');
      await apri('122/2026');
      const d122 = await dubbi();
      registro.controlla('nessun dubbio della fattura: al più «In rosso la riga 1.», se la riga non si vede', d122.every(x => x.testo === 'In rosso la riga 1.'), d122.map(x => x.testo).join(' | '));
      registro.controlla('la fonte con due voci', (await testo('.gf-fonte')) === 'Proposta del giro dai SAL del fornitore (riga 1), dall\'ordine (riga 2).', await testo('.gf-fonte'));
      registro.controlla('«Conferma la codifica» acceso e niente «Autorizza»: due conferme separate', /^Conferma la codifica/.test(await testo('#gf-salva:not([disabled])')) && await p.$('#gf-autorizza') === null, await testo('.gf-scelte'));
      registro.controlla('menù accesi, niente frase della sola lettura',
        await p.$('#gf-salva') !== null && await p.$('.gf-fattura .gf-codifica select:not([disabled])') !== null && await p.$('#gf-sola-lettura') === null);

      registro.titolo('5 106/2026: fornitore da classificare');
      await apri('106/2026');
      const d106 = (await dubbi()).map(x => x.testo);
      registro.controlla('fornitore non classificato e nessuna proposta per le 7 righe',
        d106.includes('Fornitore non ancora classificato.') && d106.includes('Nessuna proposta di codifica dal giro.'), d106.join(' | '));
      // La regola delle 8 parole vale per i dubbi della fattura; la frase che richiama rosso e giallo rimanda alle righe.
      registro.controlla('ogni dubbio della fattura nel riquadro sta in 8 parole al massimo', [...d109.map(x => x.testo), ...d106].filter(t => !/^In (rosso|giallo)/.test(t)).every(t => t.split(/\s+/).length <= 8), d106.join(' | '));

      registro.titolo('6 Già codificate: si autorizza soltanto');
      await apri('117/2026');
      registro.controlla('117/2026: «Già registrata in Matrix: qui scegli solo se autorizzarla.», in «Per l\'ufficio»', await p.$('.gf-ufficio #gf-sola-lettura') !== null && (await testo('#gf-sola-lettura')) === 'Già registrata in Matrix: qui scegli solo se autorizzarla.', await testo('#gf-sola-lettura'));
      registro.controlla('nessun menù, niente «Conferma la codifica», «Autorizza» acceso', await p.$('.gf-fattura .gf-codifica') === null && await p.$('#gf-salva') === null && await p.$('#gf-autorizza:not([disabled])') !== null);
      const righe117 = await p.$$eval('.gf-righe tbody tr[data-linea]', x => x.map(r => r.querySelector('.gf-codifica-riga')?.textContent.trim() || '')).catch(() => []);
      registro.controlla('la riga a importo zero non dice «manca»; le altre dicono la loro codifica', righe117.length === 4 && righe117[3] === '' && righe117.slice(0, 3).every(x => / · /.test(x)), righe117.join(' | '));
      await apri('151/2026');
      registro.controlla('151/2026: il dubbio del consuntivo in parole corte, per intero in «Per l\'ufficio», e si può autorizzare', (await dubbi()).some(x => x.testo === 'Manca la lavorazione.') && /codifica dal consuntivo storico senza lavorazione/.test(await testo('.gf-ufficio')) && await p.$('#gf-autorizza:not([disabled])') !== null, (await dubbi()).map(x => x.testo).join(' | '));

      registro.titolo('7 122/2026 confermata: si autorizza subito');
      const k122 = await apri('122/2026');
      const quanti = st.decisioni.length;
      await p.click('#gf-salva');
      for (let i = 0; i < 48 && st.decisioni.length === quanti; i += 1) await attesa(250);
      const conferma = st.decisioni.slice(quanti);
      registro.controlla('due eventi Codifica «Confermata», nessuna autorizzazione', conferma.length === 2 && conferma.every(x => x.Chiave === k122 && x.Tipo === 'Codifica' && x.Origine === 'Confermata'), conferma.map(x => `${x.Tipo} ${x.Origine}`).join('; '));
      await apri('122/2026');
      registro.controlla('riaperta: «In registrazione: …» come informazione e «Autorizza» acceso', /^In registrazione: /.test(await testo('.gf-nota-stato')) && await p.$('#gf-autorizza:not([disabled])') !== null, await testo('.gf-nota-stato'));
      registro.controllaConsole(t.errori);
    } finally {
      for (const x of aperti) await x.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  },
};
