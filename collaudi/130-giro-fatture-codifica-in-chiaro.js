// Collaudo 130 — Giro fatture: si autorizza ciò che si vede (23/12/2026).
// Fonte: verdetto del Designer del 23/12/2026 09:15, §1.1 (codifica in chiaro sopra i dubbi), §1.2 (codifica ferma come
// testo), §1.3 (avviso unito) e §3 (larghezze con l'elenco aperto).
//
// Banco: creaBanco({ giroFatture: true }), archivio finto del giro (DATI INVENTATI), un banco nuovo per ogni parte.
//
// PREVISIONE, scritta prima di girarlo:
//   1  a 1366 × 768 e a 1536 × 864, la 102/2026 codificata riga per riga e riaperta: «Autorizza» acceso, la codifica in chiaro
//      (una voce per ogni codifica diversa) tutta sopra la barra e prima dei dubbi, senza scorrere; sotto restano i menù.
//      Cambiata una lavorazione: la codifica in chiaro non c'è, c'è «Conferma la codifica» e non «Autorizza»; rimessa com'era,
//      tornano la codifica in chiaro e «Autorizza». La 105/2026 con una codifica sola: i quattro campi come testo.
//   2  la 102/2026 autorizzata da una persona: nessun menù, nessuna scelta «per tutta la fattura / per riga», la codifica in
//      chiaro in alto e quella di ogni riga nella tabella, la frase nuova, nessuna frase «Se la commessa è sbagliata…»;
//   3  la codifica della 102 cade con l'autorizzazione in coda: un avviso solo, con la seconda frase in coda, e un solo
//      «Riprova», che scrive le 3 codifiche e nessuna autorizzazione; lo stesso con la 102 aperta, sotto i comandi;
//      un blocco di 25 codifiche che cade con 35 autorizzazioni in coda: due avvisi, «21 autorizzazioni non partite…», 14 scritte;
//   4  con l'elenco aperto a 1328, 1341, 1342, 1366, 1440, 1519 e 1520: niente esce a destra, i pulsanti della barra stanno su
//      una riga dentro la scheda, nome e importo non si accavallano. A 1366: 254, 508 e 300; a 1520: 296 e 560.
//      SCARTO, misurato il 23/12/2026: a 1328 e 1341, con la regola generale, la scheda è di 387 e 394 px e i pulsanti
//      escono di 100 e 93. Lì resta la regola di prima, con la fattura che esce a destra (detto nel registro).
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const PORTA = aiuto.PORTA_APP + 52; // +52 app, +53 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));
const CODA = 'L\'autorizzazione non è partita: va ridata dopo la codifica.';

module.exports = {
  nome: 'Giro fatture: la codifica in chiaro dove si autorizza, l\'avviso unito, le larghezze con l\'elenco aperto',

  async esegui({ browser, registro }) {
    const conPagina = async (fai, { width = 1536, height = 864 } = {}) => {
      const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
      let t = null;
      try {
        t = await aiuto.nuovoTelefono(browser, { viewport: { width, height }, isMobile: false, hasTouch: false });
        const p = t.pagina;
        p.setDefaultTimeout(10000);
        const regole = [];
        await t.contesto.route(u => u.pathname.endsWith('/giro-fatture'), async r => {
          let azione = '';
          try { azione = JSON.parse(r.request().postData() || '{}').azione || ''; } catch { /* non è una nostra richiesta */ }
          const x = regole.find(y => y.azione === azione && y.volte > 0);
          if (!x) { await r.continue().catch(() => {}); return; }
          x.volte -= 1;
          if (x.ritardo) await attesa(x.ritardo);
          if (x.giu) { await r.abort().catch(() => {}); return; }
          await r.continue().catch(() => {});
        });
        await p.goto(`${banco.app.indirizzo}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
        await p.waitForURL(/index\.html/, { timeout: 20000 });
        await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
        await p.goto(`${banco.app.indirizzo}/index.html#/giro-fatture`);
        await p.waitForSelector('.gf-fattura', { timeout: 20000 });
        const stato = banco.archivioGiro.stato;
        const chiaveDi = numero => stato.coda.find(c => c.Numero === numero).Chiave;
        const finoA = async (cosa, giri = 60) => { for (let i = 0; i < giri; i += 1) { if (await cosa()) return true; await attesa(200); } return false; };
        const premi = async sel => finoA(async () => {
          await aiuto.riapriElenco(p).catch(() => {});
          return p.click(sel, { timeout: 1500 }).then(() => true, () => false);
        }, 8);
        await fai({
          p, regole, chiaveDi, finoA, premi,
          eventi: k => stato.decisioni.filter(x => !k || x.Chiave === k),
          testo: sel => p.$eval(sel, x => x.innerText.replace(/\s+/g, ' ').trim()).catch(() => ''),
          testi: sel => p.$$eval(sel, x => x.map(y => y.innerText.replace(/\s+/g, ' ').trim())),
          apri: async n => {
            const k = chiaveDi(n);
            await premi(`.gf-riga[data-chiave="${k}"]`);
            await p.waitForFunction(kk => document.querySelector('.gf-fattura')?.dataset.chiave === kk, k, { timeout: 15000 });
            await p.evaluate(() => document.activeElement && document.activeElement.blur());
            return k;
          },
          scelta: async tasto => { await p.keyboard.press(tasto); await p.waitForSelector('.gf-fatto', { timeout: 5000 }); },
          gruppo: async id => { await premi(`.gf-blocco-gruppo[data-gruppo="${id}"]`); await p.waitForSelector('#gf-conferma-blocco'); },
        });
      } catch (e) {
        registro.controlla('la parte arriva in fondo', false, String(e && e.message).split('\n').slice(0, 3).join(' '));
      } finally {
        if (t) await t.contesto.close().catch(() => {});
        await banco.chiudi();
      }
    };
    const tipi = ev => ev.map(x => (x.Tipo === 'Codifica' ? 'C' : x.Decisione)).join(' ');
    const CHIARA = '.gf-codifiche-date, .gf-codifica-data';

    for (const [width, height] of [[1366, 768], [1536, 864]]) {
      registro.titolo(`1 A ${width}: la codifica si vede dove si autorizza`);
      await conPagina(async ({ p, apri, scelta, eventi, testi }) => {
        const misura = () => p.evaluate(sel => {
          const q = s => { const x = document.querySelector(s); return x ? x.getBoundingClientRect() : null; };
          const c = q(sel);
          const d = q('#gf-dubbi');
          const colonna = document.querySelector('[data-colonna="scheda"]');
          return {
            codifica: c && [Math.round(c.top), Math.round(c.bottom)], dubbi: d && Math.round(d.top), barra: Math.round(q('.gf-scelte').top),
            scorsa: colonna.scrollTop, menu: document.querySelectorAll('.gf-fattura select[data-campo]:not([disabled])').length,
          };
        }, CHIARA);
        const siVede = v => v.codifica !== null && v.scorsa === 0 && v.codifica[1] > v.codifica[0] && v.codifica[1] <= v.barra && (v.dubbi === null || v.codifica[1] <= v.dubbi);
        const k = await apri('102/2026');
        await scelta('c');
        await apri('102/2026');
        await p.waitForSelector('#gf-autorizza:not([disabled])');
        const v = await misura();
        const voci = await testi('.gf-codifiche-date li');
        const diverse = new Set(eventi(k).map(x => [x.Commessa, x.Fase, x.Attivita, x.Lavorazione].join('|'))).size;
        registro.controlla('102/2026, «Autorizza» acceso: tutte le codifiche in chiaro, sopra la barra e prima dei dubbi, senza scorrere', siVede(v) && diverse > 1 && voci.length === diverse, `${JSON.stringify(v)} · ${voci.join(' | ')}`);
        registro.dice(`spazio libero fra la codifica e la barra a ${width}`, `${v.codifica ? v.barra - v.codifica[1] : '—'} px (una voce ne prende 22)`);
        registro.controlla('sotto restano i menù: si può ancora correggere', v.menu > 0, String(v.menu));
        // Una correzione a video, poi rimessa com'era.
        const campo = '.gf-riga-codifica [data-campo="lavorazione"]';
        const prima = await p.$eval(campo, x => x.value);
        const altra = await p.$eval(campo, x => [...x.options].map(o => o.value).find(y => y && y !== x.value) || '');
        await p.selectOption(campo, altra);
        registro.controlla('con una correzione non confermata: niente codifica in chiaro, niente «Autorizza», c\'è «Conferma la codifica»', altra !== '' && await p.$(CHIARA) === null && await p.$('#gf-autorizza') === null && await p.$('#gf-salva:not([disabled])') !== null, altra);
        await p.selectOption(campo, prima);
        registro.controlla('rimessa com\'era: tornano la codifica in chiaro e «Autorizza»', await p.$(CHIARA) !== null && await p.$('#gf-autorizza:not([disabled])') !== null);
        // Una codifica sola per tutta la fattura.
        await apri('105/2026');
        const lav = await p.evaluate(async () => (await (await import('./modules/giro-fatture/servizio.js')).chiama('scelte')).lavorazioni[0]);
        await p.check('input[name="gf-modo"][value="tutta"]');
        for (const [n, x] of [['commessa', 'BOS'], ['fase', lav.fase], ['attivita', lav.attivita], ['lavorazione', lav.codice]]) await p.selectOption(`.gf-codifica-tutta [data-campo="${n}"]`, x);
        await p.click('#gf-salva');
        await apri('105/2026');
        await p.waitForSelector('#gf-autorizza:not([disabled])');
        const u = await misura();
        const campi = await testi('.gf-codifica-data dd');
        registro.controlla('105/2026, una codifica sola: i quattro campi come testo, sopra la barra e prima dei dubbi', siVede(u) && campi.join('|') === ['BOS', lav.fase, lav.attivita, lav.nome].join('|'), `${JSON.stringify(u)} · ${campi.join(' | ')}`);
      }, { width, height });
    }

    registro.titolo('2 Autorizzata da una persona: testo al posto dei menù');
    await conPagina(async ({ p, apri, scelta, testo, testi, eventi, finoA }) => {
      await p.selectOption('#gf-filtro', 'tutte');
      const k = await apri('102/2026');
      await scelta('c');
      await apri('102/2026');
      await p.waitForSelector('#gf-autorizza:not([disabled])');
      const chiara = await testi('.gf-codifiche-date li');
      await scelta('a');
      await apri('102/2026');
      await finoA(() => eventi(k).length === 4);
      await p.waitForSelector('#gf-autorizzata-ferma');
      registro.controlla('nessun menù e nessuna scelta «per tutta la fattura / per riga»', await p.$('.gf-fattura [data-campo]') === null && await p.$('.gf-fattura select') === null && await p.$('.gf-modo, input[name="gf-modo"]') === null && await p.$('.gf-intesta-codifica') === null);
      const righe = await p.$$eval('.gf-righe tbody tr', x => x.map(y => (y.querySelector('.gf-codifica-riga') || {}).textContent || ''));
      registro.controlla('la codifica in chiaro in alto è quella autorizzata, e ogni riga porta la sua', chiara.length > 1 && (await testi('.gf-codifiche-date li')).join('|') === chiara.join('|') && righe.length === 3 && righe.every(r => r && chiara.some(c => c.startsWith(r))), righe.join(' | '));
      registro.controlla('la frase dice cosa fare', await testo('#gf-autorizzata-ferma') === 'Per correggere la codifica, la fattura va prima rinviata o non autorizzata.', await testo('#gf-autorizzata-ferma'));
      registro.controlla('nessuna frase «Se la commessa è sbagliata…»', !/Se la commessa è sbagliata/.test(await testo('.gf-fattura')) && await p.$('.gf-commessa-sbagliata') === null);
    });

    registro.titolo('3 La codifica cade con l\'autorizzazione in coda');
    for (const aperta of [false, true]) {
      await conPagina(async ({ p, apri, scelta, gruppo, regole, eventi, finoA, testi, premi, chiaveDi }) => {
        const dove = aperta ? 'con la 102/2026 aperta, sotto i comandi' : 'in testa, col nome';
        await p.selectOption('#gf-filtro', 'tutte'); // autorizzata a video, la 102 resta nell'elenco e si può riaprire
        const k = await apri('102/2026');
        await scelta('c');
        regole.push({ azione: 'decidi', volte: 1, ritardo: 3000, giu: true });
        await gruppo('pronte');
        await p.click('#gf-conferma-blocco');
        if (aperta) await premi(`.gf-riga[data-chiave="${chiaveDi('102/2026')}"]`);
        await finoA(() => eventi().length >= 14);
        await attesa(600);
        const avvisi = await testi('.gf-avviso');
        const sotto = await p.$('.gf-scelte .gf-avviso') !== null;
        registro.controlla(`${dove}: un avviso solo con le due frasi e un solo «Riprova»`, avvisi.length === 1 && avvisi[0].includes(`Riprova tra poco. ${CODA}`) && /102\/2026: /.test(avvisi[0]) === !aperta && sotto === aperta && (await p.$$('.gf-riprova')).length === 1, avvisi.join(' || '));
        await p.click('.gf-riprova');
        await finoA(() => eventi(k).length >= 3);
        await attesa(800);
        registro.controlla(`${dove}: «Riprova» rimanda solo la codifica, e l'avviso se ne va`, tipi(eventi(k)) === 'C C C' && await p.$('.gf-avviso') === null, tipi(eventi(k)));
      });
    }
    await conPagina(async ({ p, gruppo, regole, eventi, finoA, testi }) => {
      regole.push({ azione: 'blocco', volte: 1, ritardo: 3000, giu: true });
      await gruppo('proposta');
      await p.click('#gf-conferma-blocco');
      await gruppo('pronte');
      await p.click('#gf-conferma-blocco');
      await finoA(() => eventi().length >= 14);
      await attesa(600);
      const avvisi = await testi('.gf-avviso');
      registro.controlla('blocco con più fatture ferme: l\'avviso delle autorizzazioni resta a parte', avvisi.length === 2 && avvisi.some(x => /^21 autorizzazioni non partite: la codifica non è stata salvata \(.+ e altre 18\)\./.test(x)) && !avvisi.some(x => x.includes(CODA)) && (await p.$$('.gf-riprova')).length === 1, avvisi.join(' || '));
      registro.controlla('partono solo le 14 che avevano già la codifica', eventi().length === 14 && eventi().every(x => x.Decisione === 'Autorizzata'), String(eventi().length));
    });

    registro.titolo('4 Le larghezze con l\'elenco aperto');
    await conPagina(async ({ p }) => {
      for (const width of [1328, 1341, 1342, 1366, 1440, 1519, 1520]) {
        await p.setViewportSize({ width, height: 768 });
        await attesa(300);
        const m = await p.evaluate(() => {
          const c = document.querySelector('.gf-colonne');
          const larga = k => Math.round(document.querySelector(`[data-colonna="${k}"]`).getBoundingClientRect().width);
          const scheda = document.querySelector('[data-colonna="scheda"]');
          const s = scheda.getBoundingClientRect();
          const pulsanti = [...document.querySelectorAll('.gf-scelte-riga .btn')].map(x => x.getBoundingClientRect());
          const destra = c.getBoundingClientRect().left + c.clientWidth;
          const accavallate = [...document.querySelectorAll('.gf-riga-testa')].filter(x => x.children[0].getBoundingClientRect().right > x.children[1].getBoundingClientRect().left || x.scrollWidth > x.clientWidth).length;
          return {
            chiuso: c.classList.contains('gf-elenco-chiuso'), colonne: ['elenco', 'scheda', 'pdf'].map(larga),
            esce: Math.round(document.querySelector('[data-colonna="pdf"]').getBoundingClientRect().right - destra),
            pulsanti: pulsanti.length, righe: new Set(pulsanti.map(r => Math.round(r.top))).size, avanza: Math.round(s.right - 16 - Math.max(...pulsanti.map(r => r.right))),
            scorre: scheda.scrollWidth - scheda.clientWidth, accavallate,
          };
        });
        if (m.esce > 0) registro.dice(`a ${width}`, `la fattura esce ancora a destra di ${m.esce} px, come prima`);
        registro.controlla(`a ${width}: ${width < 1342 ? '' : 'niente esce, '}tre pulsanti su una riga nella scheda, nome e importo separati`, !m.chiuso && (m.esce <= 0 || width < 1342) && m.pulsanti === 3 && m.righe === 1 && m.avanza >= 0 && m.scorre <= 0 && m.accavallate === 0, JSON.stringify(m));
        if (width === 1366) registro.controlla('a 1366 le colonne sono 254, 508 e 300', m.colonne.join(' ') === '254 508 300', m.colonne.join(' '));
        if (width === 1520) registro.controlla('a 1520 vale la regola di prima: 296 e 560', m.colonne.slice(0, 2).join(' ') === '296 560', m.colonne.join(' '));
      }
    });
  },
};
