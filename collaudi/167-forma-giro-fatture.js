// Collaudo 167 — Giro fatture da PC, la pagina che si segue (Francesco, 29/12/2026: «schermate piene di scritte […] non
// riesco a seguire a guardarli»; regola di pagina del Designer, 30/12/2026). DATI INVENTATI.
//
// Banco: creaBanco({ giroFatture: true }), archivio finto del giro; alcune righe si preparano qui coi motivi che scrive il giro.
//
// PREVISIONE, scritta prima di girarlo (sul codice di 244858b sono rossi 1-8, verde 9):
//   1  le parole: i motivi noti tradotti, uno sconosciuto com'è, gli accenti; la scadenza breve; il dubbio sulla codifica;
//   2  testa: titolo, una riga di numeri coi due pulsanti, una di filtri, al massimo 160 px; gli zeri tacciono; un solo
//      pulsante pieno in pagina, la decisione; quando è aperto il giro sta in fondo all'elenco, in testa se è vecchio;
//   3  elenco: due righe per fattura, lo stato tace solo nel suo gruppo, la scaduta si vede; il resto nel suggerimento;
//   4  scheda: riquadro dei dubbi subito sotto la testa, codifica su una riga, «Per l'ufficio» dopo le righe con tutto ciò
//      che è uscito dal primo sguardo;
//   5  righe: il motivo in parole corte solo su rosse e gialle, il testo del giro nel suggerimento e in «Per l'ufficio»;
//   6  «In rosso la riga…» solo se la riga non si vede;
//   7  «Altri filtri»: chiuso all'inizio, si apre col tasto, non si chiude con un filtro acceso;
//   8  la copia che manca: un avviso piccolo in alto;
//   9  al telefono resta il riepilogo di prima, con gli zeri.
const { creaPagina, apriFiltri, STATO_RIGA } = require('./pagina-giro-fatture');
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const PORTA = aiuto.PORTA_APP + 82; // +82 app, +83 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));
const una = t => String(t || '').replace(/\s+/g, ' ').trim();
const SCHERMATE = process.env.SCHERMATE || '';

module.exports = {
  nome: 'Giro fatture da PC: due righe per fattura, prima ciò che non torna, il resto in «Per l\'ufficio»',

  async esegui({ browser, registro, app }) {
    registro.titolo('1 Le parole');
    const t0 = await aiuto.nuovoTelefono(browser, { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false });
    await t0.pagina.goto(`${app.indirizzo}/index.html`);
    const parole = await t0.pagina.evaluate(async () => {
      const m = await import('./modules/giro-fatture/index.js');
      const s = (scadenza, resto = {}) => m.scadenzaBreve({ scadenza, ...resto }, '2026-12-30');
      return {
        motivi: [
          'importo diverso dal credito del SAL : certificato libero piu\' vicino BosForDitta|SituazioneLavori|10, credito 12015.00, differenza -2970.60',
          'importo diverso dal credito del SAL : certificato libero piu\' vicino BosForDitta|SituazioneLavori|3, credito 100.00, differenza +50.00',
          'tolleranza non fissata: imponibile 120,00 € contro 95,50 € della fattura 7/A del 30/11/2026',
          'tolleranza non fissata: imponibile 120,00 € contro 120,00 € della fattura 7/A del 30/11/2026',
          'sopra il massimo dei 12 mesi', 'caro: oltre la mediana dei 12 mesi di piu\' della soglia', 'nessuno storico: primo acquisto di questo articolo dal fornitore',
          'SAL non ancora abbinato: in attesa del certificato', 'famiglia del fornitore non assegnata', 'un\'attivita\' mai vista, un po\' strana',
          'sopra il massimo dei 12 mesi | motivo mai visto',
        ].map(x => m.motivoCorto(x)),
        dubbi: ['codifica decisa senza attivita\', lavorazione', 'codifica dal consuntivo storico senza lavorazione', 'codifica decisa senza colore',
          'codifica decisa senza fase, attivita\', lavorazione; codifica decisa senza lavorazione', 'codifica divisa su piu\' fasi: Strutture, Murature'].map(x => m.dubbioCodifica(x)),
        scadenze: [s('2026-12-31'), s('2026-12-30'), s('2026-12-29'), s('2026-12-19'), s('2027-11-30'), s(null), s('2026-12-01', { notaCredito: true }), s('2026-12-01', { pagata: true })].map(x => `${x.testo}${x.scaduta ? '!' : ''}`),
        corte: ['2026-10-01', '2026-09-30', '2025-12-31', '2024-12-30', '2024-04-17', '2027-11-30'].map(g => m.scadenzaBreve({ scadenza: g }, '2026-12-30', { corta: true }).testo),
        vecchio: [m.giroVecchio({ aggiornatoIl: '2026-12-29T08:00:00Z' }, Date.parse('2026-12-30T07:00:00Z')), m.giroVecchio({ aggiornatoIl: '2026-12-29T08:00:00Z' }, Date.parse('2026-12-30T09:00:00Z'))],
      };
    });
    await t0.contesto.close();
    const attesi = [
      'Diverso dal SAL: credito 12.015,00 €, differenza −2.970,60 €', 'Diverso dal SAL: credito 100,00 €, differenza +50,00 €', 'Fattura prima: 95,50 €', 'Uguale alla fattura prima',
      'Prezzo sopra il massimo di 12 mesi', 'Prezzo più alto del solito', 'Primo acquisto di questo articolo', 'SAL non ancora abbinato', '', 'un\'attività mai vista, un po\' strana',
      'Prezzo sopra il massimo di 12 mesi · motivo mai visto',
    ];
    attesi.forEach((x, i) => registro.controlla(x ? `«${x}»` : '«famiglia del fornitore non assegnata» tace sulla riga', una(parole.motivi[i]) === x, parole.motivi[i]));
    registro.controlla('i campi che mancano in una frase; un campo mai visto com\'è; divisa: con le fasi', JSON.stringify(parole.dubbi) === JSON.stringify(['Mancano attività e lavorazione.', 'Manca la lavorazione.', 'Codifica decisa senza colore.',
      'Secondo la riga, mancano fase, attività o lavorazione.', 'Codifica divisa su più fasi: Strutture, Murature.']), parole.dubbi.join(' | '));
    registro.controlla('scadenza: «31/12», oggi non è scaduta, «scaduta da…», l\'anno se è lontana, niente se manca, nota di credito, pagata senza rosso',
      parole.scadenze.join(' | ') === '31/12 | 30/12 | scaduta da 1 giorno! | scaduta da 11 giorni! | 30/11/2027 |  | nota di credito | 01/12', parole.scadenze.join(' | '));
    registro.controlla('nell\'elenco giorni fino a 90, poi mesi, dai due anni gli anni', parole.corte.join(' | ') === 'scaduta da 90 giorni | scaduta da 3 mesi | scaduta da 12 mesi | scaduta da 2 anni | scaduta da 2 anni | 30/11/2027', parole.corte.join(' | '));
    registro.controlla('dati vecchi da più di 24 ore', JSON.stringify(parole.vecchio) === '[false,true]', JSON.stringify(parole.vecchio));

    const { conPagina } = creaPagina({ browser, registro, porta: PORTA });
    const MOTIVO = 'importo diverso dal credito del SAL : certificato libero piu\' vicino BosForDitta|SituazioneLavori|10, credito 12015.00, differenza -2970.60';
    const stile = (p, sel, k) => p.$eval(sel, (x, kk) => getComputedStyle(x)[kk], k).catch(() => '');
    const scatta = async (p, nome) => { if (SCHERMATE) await p.screenshot({ path: `${SCHERMATE}/167${nome}.png` }); };

    registro.titolo('2 La testa, a 1920');
    await conPagina(async ({ p, testo, stato, finoA }) => {
      const y = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(); return { alto: Math.round(r('.gf-colonne').top - r('.titolo-pagina').top), chiudi: r('#gf-chiudi').height, altri: r('#gf-altri-filtri').height, stessa: Math.abs(r('#gf-chiudi').top - r('.gf-numeri').top) < 24, destra: r('#gf-chiudi').left > r('.gf-numeri').right && r('#gf-straordinario').left > r('#gf-chiudi').right }; });
      registro.controlla('da sopra il titolo alle colonne al massimo 160 px', y.alto <= 160, `${y.alto} px`);
      registro.controlla('numeri e pulsanti su una riga, «Chiudi il giro» poi «Giro straordinario», alti 40', y.stessa && y.destra && y.chiudi === 40 && y.altri === 40, JSON.stringify(y));
      registro.controlla('«55 da fare 38 da codificare · 17 da autorizzare · 5 autorizzate»: gli zeri tacciono', await testo('.gf-numeri') === '55 da fare 38 da codificare · 17 da autorizzare · 5 autorizzate', await testo('.gf-numeri'));
      const pieni = await p.$$eval('#vista .btn-primario', x => x.filter(b => b.checkVisibility()).map(b => b.id));
      registro.controlla('un solo pulsante pieno in pagina: la decisione', pieni.length === 1 && ['gf-salva', 'gf-autorizza'].includes(pieni[0]), pieni.join(', '));
      registro.controlla('«Giro … aperto … · aggiornato …» in fondo all\'elenco, non in testa', /60 fatture nel giro Giro (settimanale|straordinario) aperto .+ aggiornato /.test(await testo('.gf-piede-elenco')) && !/aggiornato/.test(await testo('.gf-sopra')), `${await testo('.gf-piede-elenco')} · in testa: ${await testo('.gf-sopra')}`);
      registro.controlla('in fondo all\'elenco in 14', await stile(p, '.gf-piede-elenco', 'fontSize') === '14px');
      await scatta(p, 'Testa1920');
      for (const g of stato.giri) for (const k of Object.keys(g)) if (/aggiornat/i.test(k)) g[k] = new Date(Date.now() - 30 * 3600 * 1000).toISOString();
      await p.reload();
      await p.waitForSelector('.gf-fattura', { timeout: 20000 });
      await finoA(async () => /aggiornato/.test(await testo('.gf-testa')), 20);
      registro.controlla('dati di 30 ore fa: tornano in testa, una volta sola', /aggiornato/.test(await testo('.gf-testa')) && !/aggiornato/.test(await testo('.gf-piede-elenco')) && await p.$('.gf-testa .gf-vecchio') !== null, `${await testo('.gf-testa')} · ${await testo('.gf-piede-elenco')}`);
    }, { width: 1920, height: 1000 });

    registro.titolo('3 L\'elenco: due righe, lo stato tace nel suo gruppo');
    await conPagina(async ({ p, stato, chiaveDi, testo }) => {
      const pronta = stato.coda.find(c => c.Numero === '117/2026');
      const allora = new Date(Date.now() - 11 * 86400000);
      pronta.Scadenza = [allora.getFullYear(), allora.getMonth() + 1, allora.getDate()].map(n => String(n).padStart(2, '0')).join('-');
      const pagata = await p.$eval('.gf-riga[data-stato="da-autorizzare"]:not(.gf-scelta)', x => x.dataset.chiave);
      Object.assign(stato.coda.find(c => c.Chiave === pagata), { StatoFattura: 'Pagata', StatoPagamento: 'pagata' });
      await p.reload();
      await p.waitForSelector('.gf-fattura', { timeout: 20000 });
      await apriFiltri(p);
      await p.selectOption('#gf-filtro', 'tutte');
      const righe = await p.evaluate(`[...document.querySelectorAll('.gf-riga')].map(r => ({ chiave: r.dataset.chiave, numero: r.dataset.numeroFattura, stato: r.dataset.stato, vero: ${STATO_RIGA}(r), scritto: Boolean(r.querySelector('.gf-stato')), linee: r.children.length, etichette: r.querySelectorAll('.gf-rif, .gf-stato').length, testo: r.innerText, titolo: r.title, voce: r.getAttribute('aria-label') }))`);
      const daFare = righe.filter(r => /^da-/.test(r.stato));
      registro.controlla('due righe per fattura, una terza solo per ciò che esce dal normale', righe.length === 60 && righe.every(r => r.linee === (r.etichette ? 3 : 2)) && daFare.filter(r => r.linee === 2).length >= 50, [...new Set(righe.map(r => `${r.linee}/${r.etichette}`))].join(' '));
      registro.controlla('«Da codificare» e «Da autorizzare» non si scrivono', daFare.length === 55 && daFare.every(r => !r.scritto && !/Da codificare|Da autorizzare/.test(r.testo)));
      const decise = righe.filter(r => !/^da-/.test(r.stato));
      registro.controlla('gli altri stati restano scritti', decise.length === 5 && decise.every(r => r.scritto && r.vero === 'Autorizzata dal giro'), decise.map(r => r.vero).join(' | '));
      registro.controlla('«Già pagata» resta, con la sua etichetta', /Già pagata/.test((righe.find(r => r.chiave === pagata) || {}).testo || ''));
      registro.controlla('numero e società nel suggerimento; nome per la voce completo, con lo stato', righe.every(r => r.titolo.includes(`n. ${r.numero}`) && !r.testo.includes(r.numero) && r.voce.includes(r.numero) && r.voce.includes(r.vero)), una(`${righe[0].titolo} — ${righe[0].voce}`));
      const riga = `.gf-riga[data-chiave="${chiaveDi('117/2026')}"]`;
      const colori = await p.$eval(`${riga} .gf-scaduta`, x => { const i = document.createElement('i'); i.style.color = 'var(--app-errore)'; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return { t: x.textContent, c: getComputedStyle(x).color, atteso: c, peso: getComputedStyle(x).fontWeight, dentro: x.scrollWidth <= x.clientWidth + 1 }; }).catch(() => null);
      registro.controlla('scaduta: «scaduta da 11 giorni», semibold, nel rosso di «Scaduta», intera', colori && colori.t === 'scaduta da 11 giorni' && colori.c === colori.atteso && Number(colori.peso) === 600 && colori.dentro, JSON.stringify(colori));
      const teste = await p.$$eval('.gf-gruppo-testa', x => x.map(g => ({ t: g.innerText.replace(/\s+/g, ' ').trim(), h: Math.round(g.getBoundingClientRect().height), b: g.querySelector('.btn') ? Math.round(g.querySelector('.btn').getBoundingClientRect().height) : null })));
      registro.controlla('titoli di gruppo su una riga, pulsante del blocco alto 32', teste.every(g => g.h <= 46 && (g.b === null || g.b === 32)) && teste.some(g => g.b === 32), JSON.stringify(teste));
      await p.click(riga);
      await p.waitForFunction(k => document.querySelector('.gf-fattura')?.dataset.chiave === k, chiaveDi('117/2026'));
      registro.controlla('nella scheda «Scaduta da 11 giorni», e il giorno in «Per l\'ufficio»', /Scaduta da 11 giorni$/.test(await testo('.gf-testa-fattura')) && await p.$eval('.gf-ufficio', (x, g) => x.textContent.includes(g), pronta.Scadenza.split('-').reverse().join('/')), await testo('.gf-testa-fattura'));
      await scatta(p, 'Elenco1920');
    }, { width: 1920, height: 1000 });

    registro.titolo('4 La scheda: prima ciò che non torna, poi la codifica, le righe e «Per l\'ufficio»');
    await conPagina(async ({ p, stato, apri, testo }) => {
      const sue = stato.righe.filter(r => r.Chiave === stato.coda.find(c => c.Numero === '117/2026').Chiave);
      Object.assign(sue[0], { Colore: 'rosso', Motivo: MOTIVO });
      Object.assign(sue[1], { Colore: 'giallo', Motivo: 'motivo che il giro non aveva mai scritto' });
      Object.assign(sue[2], { Colore: 'verde', Motivo: 'in linea con lo storico del fornitore' });
      await apri('151/2026');
      const ordine = await p.evaluate(() => ['.gf-testa-fattura', '#gf-dubbi', '.gf-codifica-data, .gf-codifiche-date', '.gf-righe', '.gf-ufficio', '.gf-scelte'].map(s => { const x = document.querySelector(s); return x ? Math.round(x.getBoundingClientRect().top) : null; }));
      registro.controlla('nell\'ordine: testa, dubbi, codifica, righe, «Per l\'ufficio», barra', ordine.every((v, i) => v !== null && (i === 0 || v > ordine[i - 1])), ordine.join(' '));
      registro.controlla('un riquadro solo, che dice «Manca la lavorazione.»', await p.$$eval('.gf-dubbi', x => x.length) === 1 && /Manca la lavorazione\./.test(await testo('#gf-dubbi')), await testo('#gf-dubbi'));
      registro.controlla('nessun «manca» accanto alla codifica: lo dice il riquadro', !/manca/i.test(await testo('.gf-codifica-data, .gf-codifiche-date')), await testo('.gf-codifica-data, .gf-codifiche-date'));
      await apri('117/2026');
      const codifica = await p.$eval('.gf-codifica-data', x => ({ t: x.innerText.trim(), righe: Math.round(x.getBoundingClientRect().height / (parseFloat(getComputedStyle(x).lineHeight) || 24)), f: getComputedStyle(x).fontSize, w: getComputedStyle(x).fontWeight })).catch(() => null);
      registro.dice('codifica della 117', JSON.stringify(codifica) || await testo('.gf-codifiche-date'));
      registro.controlla('la codifica già data in 17 semibold', codifica === null || (codifica.f === '17px' && codifica.w === '600' && / · /.test(codifica.t)), JSON.stringify(codifica));
      const primo = una(await p.evaluate(() => { const c = document.querySelector('.gf-fattura').cloneNode(true); c.querySelector('.gf-ufficio').remove(); return c.textContent; }));
      registro.controlla('al primo sguardo niente «arrivata», «imponibile», «Già registrata in Matrix», «Se la commessa è sbagliata»', !/arrivata|imponibile|Già registrata in Matrix|Se la commessa è sbagliata/i.test(primo));
      registro.controlla('«Per l\'ufficio» è chiuso', await p.$eval('.gf-ufficio', x => x.open) === false);
      await p.click('.gf-ufficio > summary');
      const u = await testo('.gf-ufficio');
      registro.controlla('aperto c\'è tutto: arrivo, scadenza, imponibile, gruppo, famiglia, le due frasi intere', ['Arrivata', 'Scadenza', 'Imponibile', 'Gruppo', 'Famiglia', 'Già registrata in Matrix: qui scegli solo se autorizzarla.', 'Se la commessa è sbagliata non si corregge da qui: si vede con la contabilità.'].every(x => u.includes(x)), u);
      await p.click('.gf-ufficio > summary');

      registro.titolo('5 Le righe: motivi in parole corte');
      const righe = await p.$$eval('.gf-righe tbody tr[data-linea]', x => x.map(r => ({ motivo: (r.querySelector('.gf-motivo') || {}).textContent || '', titolo: (r.querySelector('.gf-motivo') || {}).title || '', pallino: (r.querySelector('.gf-pallino') || {}).title || '' })));
      registro.controlla('rossa: «Diverso dal SAL: credito 12.015,00 €, differenza −2.970,60 €», testo del giro nel suggerimento', una(righe[0].motivo) === 'Diverso dal SAL: credito 12.015,00 €, differenza −2.970,60 €' && /certificato libero più vicino BosForDitta\|SituazioneLavori\|10, credito 12015\.00/.test(righe[0].titolo), JSON.stringify(righe[0]));
      registro.controlla('un motivo sconosciuto si legge com\'è', righe[1].motivo === 'motivo che il giro non aveva mai scritto', righe[1].motivo);
      registro.controlla('su una riga verde il motivo tace, resta sul pallino', righe[2].motivo === '' && /in linea con lo storico/.test(righe[2].pallino), JSON.stringify(righe[2]));
      const interi = await p.$eval('.gf-ufficio', x => x.textContent);
      registro.controlla('in «Per l\'ufficio» i motivi interi, riga per riga', /Riga 1: importo diverso dal credito del SAL : certificato libero più vicino BosForDitta\|SituazioneLavori\|10/.test(interi) && interi.includes('Riga 2: motivo che il giro non aveva mai scritto') && interi.includes('in linea con lo storico del fornitore'), una(interi));

      registro.titolo('6 «In rosso la riga…» solo se la riga non si vede');
      const colori = () => p.$eval('#gf-dubbi [data-tipo="colori"]', x => (x.checkVisibility() ? x.textContent : 'tace')).catch(() => 'assente');
      registro.controlla('righe in vista: tace', await colori() === 'tace', await colori());
      await p.setViewportSize({ width: 1536, height: 430 });
      await attesa(400);
      registro.controlla('finestra bassa, righe sotto la barra: «In rosso la riga 1, in giallo la riga 2.»', await colori() === 'In rosso la riga 1, in giallo la riga 2.', await colori());
    });

    registro.titolo('7 «Altri filtri»');
    await conPagina(async ({ p, testo }) => {
      const st = () => p.$eval('#gf-altri-filtri', x => ({ aperto: x.getAttribute('aria-expanded'), spento: x.disabled, a: document.getElementById(x.getAttribute('aria-controls'))?.checkVisibility() }));
      registro.controlla('chiuso: in vista solo «Fornitore», con l\'etichetta dentro il campo', JSON.stringify(await st()) === '{"aperto":"false","spento":false,"a":false}' && await p.getAttribute('#gf-f-fornitore', 'placeholder') === 'Fornitore' && await testo('.gf-filtri') === 'Altri filtri', `${JSON.stringify(await st())} · ${await testo('.gf-filtri')}`);
      await p.focus('#gf-altri-filtri');
      await p.keyboard.press('Enter');
      registro.controlla('da tastiera si apre: «Mostra» e «Scadenza»', (await st()).a === true && (await st()).aperto === 'true' && await p.isVisible('#gf-filtro') && await p.isVisible('#gf-f-scadenza'), JSON.stringify(await st()));
      await p.keyboard.press('Enter');
      registro.controlla('e si richiude', (await st()).a === false, JSON.stringify(await st()));
      await apriFiltri(p);
      await p.fill('#gf-f-scadenza', '2099-01-01');
      await attesa(500);
      registro.controlla('con un filtro acceso resta aperto e dice i conti', (await st()).a === true && (await st()).spento === true && / di 55 fatture/.test(await testo('.gf-filtri-stato')), `${JSON.stringify(await st())} · ${await testo('.gf-filtri-stato')}`);
      await p.click('#gf-togli-filtri');
      await attesa(500);
      registro.controlla('tolti i filtri si può richiudere', (await st()).spento === false);
    });

    registro.titolo('8 La copia che manca');
    await conPagina(async ({ p, regole, apri }) => {
      regole.push({ azione: 'copia', volte: 5, giu: true });
      await apri('117/2026');
      await p.waitForSelector('[data-colonna="pdf"] > .avviso', { timeout: 15000 });
      const m = await p.$eval('[data-colonna="pdf"] > .avviso', x => { const r = x.getBoundingClientRect(); const c = x.parentElement.getBoundingClientRect(); return { alto: Math.round(r.height), colonna: Math.round(c.height), su: Math.round(r.top - c.top), dentro: r.right <= c.right }; });
      registro.controlla('un avviso piccolo in alto, non una colonna gialla', m.alto <= 90 && m.su <= 20 && m.dentro && m.colonna > 400, JSON.stringify(m));
      await scatta(p, 'CopiaCheManca');
    });

    registro.titolo('9 Al telefono non cambia niente');
    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
    const t = await aiuto.nuovoTelefono(browser, { viewport: { width: 390, height: 844 } });
    try {
      const p = t.pagina;
      await p.goto(`${banco.app.indirizzo}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=telefono`);
      await p.waitForURL(/index\.html/, { timeout: 20000 });
      await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
      await p.goto(`${banco.app.indirizzo}/index.html#/giro-fatture`);
      await p.waitForSelector('.gf-tel-numeri', { timeout: 20000 });
      const tessere = await p.$$eval('.gf-tel-numero', x => x.map(y => y.innerText.replace(/\s+/g, ' ').trim()));
      registro.controlla('le sei tessere, zeri compresi, e il giro in testa', tessere.join(' | ') === 'Fatture 60 | Da codificare 38 | Da autorizzare 17 | Autorizzate 5 | Non autorizzate 0 | Rinviate 0' && /^Giro (settimanale|straordinario) aperto/.test(una(await p.$eval('.gf-telefono > .gf-info', x => x.innerText))) && await p.$('.gf-colonne, .gf-filtri') === null, tessere.join(' | '));
    } finally {
      await t.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  },
};
