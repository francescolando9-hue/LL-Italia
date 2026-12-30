// Collaudo 129 — Giro fatture: si autorizza appena codificato, senza aspettare il giro (23/12/2026).
// Fonti: Francesco, 23/12/2026, alla domanda se togliere l'attesa del giro fra codifica e autorizzazione: «Sì, toglila»;
// scelta A del Responsabile App sul caso 3; ritorno delle Fatture del 23/12/2026 00:36; rilettura del 22/12/2026 23:04
// (rilievi 1, 2 e 3 e collaudi mancanti) e revisione delle 22:24 (rilievo 8).
//
// Banco: creaBanco({ giroFatture: true }), archivio finto del giro (DATI INVENTATI), un banco nuovo per ogni parte. La rete
// lenta, la rete giù e la risposta persa si fanno sulla singola richiesta (`regole`), non sul browser intero.
//
// PREVISIONE, scritta prima di girarlo:
//   1  una per una: la C sulla 102/2026 tarda 3 secondi, riaperta la 102 si autorizza: 3 codifiche e poi 1 autorizzazione;
//      in blocco: 25 codifiche che tardano, subito dopo 35 autorizzazioni (14 più le 21 appena codificate, 4 sono già
//      autorizzate dal giro), ogni autorizzazione dopo la sua codifica, due richieste di blocco anche cambiando finestra;
//      pagina che si chiude con la C ancora in viaggio: il blocco arriva prima, la 102 si salta e resta da autorizzare;
//      tre scelte insieme e una lenta: la pagina continua a rispondere;
//   2  il giro rifiuta la codifica della 102 già autorizzata: 38 da codificare, la riga «Non registrata», il motivo e la frase
//      dell'autorizzazione che non vale più, niente «Autorizza»; codificata di nuovo si autorizza;
//   3  102 codificata e autorizzata: niente menù, la frase, niente «Conferma la codifica»; rinviata si corregge e si
//      riautorizza, con la rete lenta, cinque passi nell'ordine; la 114/2026, automatica, resta correggibile;
//   4  la C non passa: l'autorizzazione in coda non parte per la 102 e lo dice lo stesso avviso, le altre 14 sì; «Riprova» rimanda la C;
//      blocco di 25 codifiche lento e subito dopo le 35 pronte: le codifiche passano, l'autorizzazione cade, e a video tornano
//      9 autorizzate e 38 da autorizzare
//      (revisione del 23/12/2026: restavano segnate autorizzate fatture mai autorizzate);
//   5  blocco con la rete giù, poi con la risposta persa: «Riprova» lascia a video 14 autorizzate, 14 eventi e nessun avviso;
//   6  il motivo che si scrive resta mentre parte la scelta di prima;
//   7  riquadro aperto e pagina cambiata: spenta la casella della fattura cambiata; chi esce e rientra resta spento;
//   8  la rilettura rimette la scelta non ancora partita e spegne la casella cambiata;
//   9  la frase della richiesta incompleta dice di ricaricare; «Chiudi il giro» e «Giro straordinario» alti 40 col solo mouse (30/12/2026: prima 56) e allineati;
//  10  doppio clic su «Autorizza»: un evento solo; la fattura già autorizzata non ha più «Autorizza»; da un altro dispositivo con
//      la pagina di prima A non scrive il secondo evento, l'avviso lo dice e la fattura esce da quelle da fare;
//  11  due persone nello stesso istante (consegna del 23/12/2026 09:07), fra la lettura e la scrittura della funzione:
//      blocco di 14 pronte con una occupata e una ricodificata da un altro: 12 autorizzate, un riquadro con due righe, «Riprova» solo su
//      quella occupata, e con «Riprova» 13; scheda occupata: torna da autorizzare con «Riprova», poi un evento solo;
//      codifica in blocco con una occupata e l'autorizzazione già in coda: quella fattura non si autorizza, le altre sì;
//      codifica in blocco mentre un altro ne autorizza una: l'avviso dice che è già autorizzata, senza «Riprova».
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');
const { scegliFiltro, STATO_RIGA } = require('./pagina-giro-fatture');

const PORTA = aiuto.PORTA_APP + 48; // +48 app, +49 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));

module.exports = {
  nome: 'Giro fatture: si autorizza appena codificato, nell\'ordine anche con rete lenta; rifiuti, correzioni, riprove',

  async esegui({ browser, registro }) {
    const conPagina = async (fai, { width = 1536, height = 864 } = {}) => {
      const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
      let t = null;
      try {
        t = await aiuto.nuovoTelefono(browser, { viewport: { width, height }, isMobile: false, hasTouch: false });
        const p = t.pagina;
        p.setDefaultTimeout(10000);
        // Le regole di rete: { azione, volte, ritardo, giu, persa }; la prima che va bene si usa e si consuma.
        const regole = [];
        const passate = [];
        await t.contesto.route(u => u.pathname.endsWith('/giro-fatture'), async r => {
          let azione = '';
          try { azione = JSON.parse(r.request().postData() || '{}').azione || ''; } catch { /* non è una nostra richiesta */ }
          if (azione) passate.push(azione);
          const x = regole.find(y => y.azione === azione && y.volte > 0);
          if (!x) { await r.continue().catch(() => {}); return; }
          x.volte -= 1;
          if (x.ritardo) await attesa(x.ritardo);
          if (x.giu) { await r.abort().catch(() => {}); return; }
          if (x.persa) { await r.fetch().catch(() => {}); await r.abort().catch(() => {}); return; }
          await r.continue().catch(() => {});
        });
        await p.goto(`${banco.app.indirizzo}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
        await p.waitForURL(/index\.html/, { timeout: 20000 });
        await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
        const entra = async () => { await p.goto(`${banco.app.indirizzo}/index.html#/giro-fatture`); await p.waitForSelector('.gf-fattura', { timeout: 20000 }); };
        await entra();
        const stato = banco.archivioGiro.stato;
        const chiaveDi = numero => stato.coda.find(c => c.Numero === numero).Chiave;
        const finoA = async (cosa, giri = 60) => { for (let i = 0; i < giri; i += 1) { if (await cosa()) return true; await attesa(200); } return false; };
        const numero = id => p.$eval(`[data-numero="${id}"] strong`, x => Number(x.textContent)).catch(() => null);
        await fai({
          p, t, stato, chiaveDi, finoA, numero, regole, passate, entra, archivio: banco.archivioGiro,
          eventi: k => stato.decisioni.filter(x => !k || x.Chiave === k),
          testo: sel => p.$eval(sel, x => x.innerText.replace(/\s+/g, ' ').trim()).catch(() => ''),
          // Lo stato in testa: dal 30/12/2026 sulla riga tace quando lo dice il suo gruppo.
          rigaDi: n => p.evaluate(String.raw`(r => (r ? ${STATO_RIGA}(r) + ' ' + r.textContent.replace(/\s+/g, ' ').trim() : ''))(document.querySelector('.gf-riga[data-chiave="${chiaveDi(n)}"]'))`).catch(() => ''),
          apri: async n => {
            const k = chiaveDi(n);
            // Con la rete lenta la pagina si ridisegna fra il controllo della striscia e il clic: si riprova.
            await finoA(async () => {
              await aiuto.riapriElenco(p).catch(() => {});
              return p.click(`.gf-riga[data-chiave="${k}"]`, { timeout: 1500 }).then(() => true, () => false);
            }, 8);
            await p.waitForFunction(kk => document.querySelector('.gf-fattura')?.dataset.chiave === kk, k, { timeout: 15000 });
            await p.evaluate(() => document.activeElement && document.activeElement.blur());
            return k;
          },
          scelta: async tasto => { await p.keyboard.press(tasto); await p.waitForSelector('.gf-fatto', { timeout: 5000 }); },
          tutte: async () => { await scegliFiltro(p, '#gf-filtro', 'tutte'); },
          gruppo: async id => {
            // Come in `apri`: se la pagina si ridisegna fra il controllo della striscia e il clic, si riprova.
            await finoA(async () => {
              await aiuto.riapriElenco(p).catch(() => {});
              return p.click(`.gf-blocco-gruppo[data-gruppo="${id}"]`, { timeout: 1500 }).then(() => true, () => false);
            }, 8);
            await p.waitForSelector('#gf-conferma-blocco', { timeout: 5000 });
          },
          accese: () => p.$$eval('.gf-in-blocco:checked', x => x.map(y => y.value)),
          finestra: come => p.evaluate(v => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, come),
        });
      } catch (e) {
        registro.controlla('la parte arriva in fondo', false, String(e && e.message).split('\n').slice(0, 3).join(' '));
      } finally {
        if (t) await t.contesto.close().catch(() => {});
        await banco.chiudi();
      }
    };
    const tipi = ev => ev.map(x => (x.Tipo === 'Codifica' ? 'C' : x.Decisione)).join(' ');
    // Ogni autorizzazione viene dopo tutte le codifiche della sua fattura.
    const inOrdine = ev => ev.every((x, i) => x.Tipo !== 'Autorizzazione' || !ev.slice(i + 1).some(y => y.Tipo === 'Codifica' && y.Chiave === x.Chiave));

    registro.titolo('1 Codifico e autorizzo di seguito, con la rete lenta');
    await conPagina(async ({ p, eventi, apri, scelta, regole, finoA, rigaDi }) => {
      const k = await apri('102/2026');
      regole.push({ azione: 'decidi', volte: 1, ritardo: 3000 });
      await scelta('c');
      await apri('102/2026');
      registro.controlla('riaperta: «Autorizza» acceso, le codifiche sono già arrivate', await p.waitForSelector('#gf-autorizza:not([disabled])', { timeout: 8000 }).then(() => true, () => false) && tipi(eventi(k)) === 'C C C', tipi(eventi(k)));
      await scelta('a');
      await finoA(() => eventi(k).length === 4);
      registro.controlla('una per una: tre codifiche e poi un\'autorizzazione', tipi(eventi(k)) === 'C C C Autorizzata', tipi(eventi(k)));
      registro.controlla('la fattura esce da quelle da fare', await finoA(async () => await rigaDi('102/2026') === '', 10));
    });
    await conPagina(async ({ p, eventi, gruppo, accese, regole, passate, finoA, numero, finestra }) => {
      regole.push({ azione: 'blocco', volte: 1, ritardo: 3000 });
      await gruppo('proposta');
      await p.click('#gf-conferma-blocco');
      await gruppo('pronte');
      const quante = (await accese()).length;
      await p.click('#gf-conferma-blocco');
      await finestra('hidden');
      await finestra('visible');
      registro.controlla('in blocco: 35 pronte (14 e le 21 appena codificate), niente ancora scritto', quante === 35 && eventi().length === 0, `${quante} accese, ${eventi().length} eventi`);
      const aut = () => eventi().filter(x => x.Tipo === 'Autorizzazione');
      await finoA(() => aut().length >= 35);
      await attesa(500);
      registro.controlla('25 codificate, 35 autorizzate, ogni autorizzazione dopo la sua codifica', new Set(eventi().filter(x => x.Tipo === 'Codifica').map(x => x.Chiave)).size === 25 && aut().length === 35 && inOrdine(eventi()), `${aut().length} autorizzazioni`);
      registro.controlla('due richieste di blocco, nessuna ripetuta', passate.filter(x => x === 'blocco').length === 2, passate.join(' '));
      registro.controlla('a video 13 da codificare e 3 da autorizzare, nessun avviso', await numero('da-codificare') === 13 && await numero('da-autorizzare') === 3 && await p.$('.gf-avviso') === null, `${await numero('da-codificare')} e ${await numero('da-autorizzare')}`);
    });
    await conPagina(async ({ p, eventi, apri, scelta, gruppo, regole, finoA, rigaDi }) => {
      const k = await apri('102/2026');
      await scelta('c');
      regole.push({ azione: 'decidi', volte: 1, ritardo: 3000 });
      await gruppo('pronte');
      await p.click('#gf-conferma-blocco');
      await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
      await finoA(() => eventi().filter(x => x.Tipo === 'Autorizzazione').length >= 14 && eventi(k).length >= 3);
      await attesa(800);
      registro.controlla('pagina che si chiude, il blocco arriva prima della C: 14 autorizzate, la 102 no', eventi().filter(x => x.Tipo === 'Autorizzazione').length === 14 && tipi(eventi(k)) === 'C C C', `${eventi().filter(x => x.Tipo === 'Autorizzazione').length} · 102: ${tipi(eventi(k))}`);
      registro.controlla('la 102/2026 resta da autorizzare', await finoA(async () => /Da autorizzare/.test(await rigaDi('102/2026')), 20), await rigaDi('102/2026'));
    });
    await conPagina(async ({ p, eventi, apri, scelta, regole, finoA, finestra, chiaveDi }) => {
      await apri('102/2026');
      regole.push({ azione: 'decidi', volte: 1, ritardo: 5000 });
      await scelta('c');
      await finestra('hidden'); // parte subito, e tarda
      await finestra('visible');
      await apri('105/2026');
      await scelta('c');
      await finestra('hidden'); // dietro alla prima
      await p.evaluate(() => window.dispatchEvent(new Event('pagehide'))); // parte anche lei, e arriva per prima
      await finestra('visible');
      await finoA(() => eventi(chiaveDi('105/2026')).length > 0, 15);
      await apri('105/2026');
      registro.controlla('con una scelta ancora in viaggio la pagina risponde: la 105/2026 si riapre e si autorizza', eventi(chiaveDi('102/2026')).length === 0 && await p.waitForSelector('#gf-autorizza:not([disabled])', { timeout: 2500 }).then(() => true, () => false));
      registro.controlla('poi arriva anche la prima', await finoA(() => eventi(chiaveDi('102/2026')).length === 3, 40));
    });

    registro.titolo('2 Il giro rifiuta la codifica di una fattura già autorizzata');
    await conPagina(async ({ p, eventi, apri, scelta, archivio, entra, numero, rigaDi, testo, finoA }) => {
      const k = await apri('102/2026');
      await scelta('c');
      await apri('102/2026');
      await p.waitForSelector('#gf-autorizza:not([disabled])');
      await scelta('a');
      await finoA(() => eventi(k).length === 4);
      archivio.registra({ rifiuta: d => (d.Tipo === 'Codifica' && d.NumeroLinea === 2 ? 'Commessa chiusa per questa società' : null) });
      await p.reload();
      await entra();
      registro.controlla('38 da codificare e la riga dice «Non registrata»', await numero('da-codificare') === 38 && /Da codificare.*Non registrata/.test(await rigaDi('102/2026')), await rigaDi('102/2026'));
      await apri('102/2026');
      const nota = await testo('.gf-nota-stato');
      registro.controlla('la scheda dice il motivo e che l\'autorizzazione non vale più', nota === 'Non registrata dal giro: Commessa chiusa per questa società. L\'autorizzazione non vale più: codifica di nuovo, poi autorizza.', nota);
      registro.controlla('niente «Autorizza», c\'è «Conferma la codifica»', await p.$('#gf-autorizza') === null && await p.$('#gf-salva:not([disabled])') !== null);
      await scelta('c');
      await apri('102/2026');
      await p.waitForSelector('#gf-autorizza:not([disabled])');
      await scelta('a');
      await finoA(() => eventi(k).length === 8);
      registro.controlla('codificata di nuovo si autorizza', tipi(eventi(k)) === 'C C C Autorizzata C C C Autorizzata', tipi(eventi(k)));
    });

    registro.titolo('3 La codifica dopo l\'autorizzazione');
    await conPagina(async ({ p, eventi, apri, scelta, tutte, testo, regole, finoA }) => {
      regole.push({ azione: 'decidi', volte: 9, ritardo: 1200 });
      await tutte();
      const k = await apri('102/2026');
      await scelta('c');
      await apri('102/2026');
      await p.waitForSelector('#gf-autorizza:not([disabled])');
      await scelta('a');
      await apri('102/2026');
      await p.waitForSelector('#gf-autorizzata-ferma', { timeout: 6000 }).catch(() => {});
      const menu = () => p.$$eval('.gf-fattura [data-campo]', x => ({ tutti: x.length, accesi: x.filter(y => !y.disabled).length }));
      const m = await menu();
      registro.controlla('autorizzata da una persona: niente menù, niente «Conferma la codifica», la frase dice cosa fare', m.tutti === 0 && await p.$('#gf-salva') === null
        && await testo('#gf-autorizzata-ferma') === 'Per correggere la codifica, la fattura va prima rinviata o non autorizzata.', `${JSON.stringify(m)} ${await testo('#gf-autorizzata-ferma')}`);
      await p.keyboard.press('r');
      await p.fill('#gf-testo', 'Codifica da correggere');
      await p.click('#gf-conferma-testo');
      await apri('102/2026');
      registro.controlla('rinviata: i menù tornano e la frase non c\'è', await finoA(async () => (await menu()).accesi > 0, 20) && await p.$('#gf-autorizzata-ferma') === null);
      // Una sola codifica per tutta la fattura, con un'altra commessa.
      await p.click('input[name="gf-modo"][value="tutta"]');
      const lav = await p.evaluate(async () => (await (await import('./modules/giro-fatture/servizio.js')).chiama('scelte')).lavorazioni[0]);
      const campo = n => `.gf-codifica-tutta [data-campo="${n}"]`;
      for (const [n, v] of [['commessa', 'BOS'], ['fase', lav.fase], ['attivita', lav.attivita], ['lavorazione', lav.codice]]) await p.selectOption(campo(n), v);
      await p.click('#gf-salva');
      await apri('102/2026');
      await p.waitForSelector('#gf-autorizza:not([disabled])');
      await p.click('#gf-autorizza');
      await finoA(() => eventi(k).length === 7);
      registro.controlla('rinvio, correzione e nuova autorizzazione nell\'ordine, con la rete lenta', tipi(eventi(k)) === 'C C C Autorizzata Rinviata C Autorizzata' && eventi(k)[5].Commessa === 'BOS', tipi(eventi(k)));
    });
    await conPagina(async ({ p, eventi, apri, scelta, tutte, finoA }) => {
      await tutte();
      const k = await apri('114/2026');
      await scelta('c');
      await apri('114/2026');
      await finoA(() => eventi(k).length > 0);
      registro.controlla('autorizzata dal giro in automatico: la codifica resta correggibile', eventi(k).length > 0 && await p.$('#gf-autorizzata-ferma') === null && await p.$('.gf-fattura [data-campo="commessa"]:not([disabled])') !== null);
    });

    registro.titolo('4 La codifica non passa: l\'autorizzazione che la seguiva non parte');
    await conPagina(async ({ p, eventi, apri, scelta, gruppo, accese, regole, finoA, rigaDi, testo }) => {
      const k = await apri('102/2026');
      await scelta('c');
      regole.push({ azione: 'decidi', volte: 1, ritardo: 1500, giu: true });
      await gruppo('pronte');
      const quante = (await accese()).length;
      await p.click('#gf-conferma-blocco');
      await finoA(() => eventi().length >= 14);
      await attesa(500);
      registro.controlla('autorizzate le altre 14, la 102/2026 no', quante === 15 && eventi().length === 14 && eventi(k).length === 0, `${quante} accese, ${eventi().length} eventi`);
      const avviso = await testo('.gf-avviso');
      registro.controlla('un avviso solo: la codifica non passata e l\'autorizzazione da ridare', (await p.$$('.gf-avviso')).length === 1 && /102\/2026: .+ L'autorizzazione non è partita: va ridata dopo la codifica\./.test(avviso), avviso);
      registro.controlla('la 102/2026 torna da codificare', /Da codificare/.test(await rigaDi('102/2026')), await rigaDi('102/2026'));
      await p.click('.gf-avviso .gf-riprova');
      await finoA(() => eventi(k).length === 3);
      registro.controlla('«Riprova» rimanda la codifica, e a video è da autorizzare', tipi(eventi(k)) === 'C C C' && await finoA(async () => /Da autorizzare/.test(await rigaDi('102/2026')), 10), await rigaDi('102/2026'));
    });

    await conPagina(async ({ p, eventi, gruppo, regole, finoA, numero }) => {
      regole.push({ azione: 'blocco', volte: 1, ritardo: 3000 }, { azione: 'blocco', volte: 1, giu: true });
      await gruppo('proposta');
      await p.click('#gf-conferma-blocco');
      await gruppo('pronte');
      await p.click('#gf-conferma-blocco');
      await p.waitForSelector('.gf-avviso .gf-riprova', { timeout: 12000 });
      const aVideo = async () => [await numero('da-codificare'), await numero('da-autorizzare'), await numero('autorizzate')].join(' ');
      registro.controlla('blocco di codifiche passato e autorizzazione caduta: a video 13, 38 e 9, nessuna autorizzazione scritta', await aVideo() === '13 38 9' && !eventi().some(x => x.Tipo === 'Autorizzazione'), await aVideo());
      await p.click('.gf-avviso .gf-riprova');
      registro.controlla('«Riprova»: 35 autorizzazioni scritte, a video 13, 3 e 44', await finoA(async () => eventi().filter(x => x.Tipo === 'Autorizzazione').length === 35 && await aVideo() === '13 3 44', 25), await aVideo());
    });

    registro.titolo('5 «Riprova» su un blocco');
    for (const [nome, regola] of [['rete giù', { giu: true }], ['risposta persa', { persa: true }]]) {
      await conPagina(async ({ p, eventi, gruppo, regole, finoA, numero }) => {
        await gruppo('pronte');
        regole.push({ azione: 'blocco', volte: 1, ...regola });
        await p.click('#gf-conferma-blocco');
        await p.waitForSelector('.gf-avviso .gf-riprova', { timeout: 8000 });
        registro.controlla(`${nome}: l'avviso, e a video tornano 17 da autorizzare`, await numero('da-autorizzare') === 17, String(await numero('da-autorizzare')));
        await p.click('.gf-avviso .gf-riprova');
        await finoA(async () => eventi().length >= 14 && await numero('da-autorizzare') === 3, 25);
        await attesa(800);
        registro.controlla(`${nome}, «Riprova»: 14 eventi, 3 da autorizzare a video, nessun avviso`, eventi().length === 14 && await numero('da-autorizzare') === 3 && await p.$('.gf-avviso') === null, `${eventi().length} eventi, ${await numero('da-autorizzare')} da autorizzare`);
      });
    }

    registro.titolo('6 Il motivo che si sta scrivendo resta');
    await conPagina(async ({ p, eventi, apri, scelta, finoA }) => {
      const k101 = await apri('101/2026');
      await scelta('a');
      await p.waitForSelector('#gf-no');
      const seconda = await p.$eval('.gf-fattura', x => x.dataset.chiave);
      await p.keyboard.press('n');
      await p.waitForSelector('#gf-testo');
      await p.keyboard.type('Prezzo non');
      await finoA(() => eventi(k101).length === 1);
      await attesa(800);
      await p.keyboard.type(' concordato');
      const scritto = await p.$eval('#gf-testo', x => x.value).catch(() => 'assente');
      registro.controlla('partita la 101/2026, il motivo della seconda è intero e il cursore è rimasto lì', scritto === 'Prezzo non concordato', scritto);
      await p.click('#gf-conferma-testo');
      await finoA(() => eventi(seconda).length === 1);
      registro.controlla('scritto intero', (eventi(seconda)[0] || {}).Motivo === 'Prezzo non concordato', (eventi(seconda)[0] || {}).Motivo);
    });

    registro.titolo('7 Riquadro aperto e pagina cambiata');
    await conPagina(async ({ p, stato, gruppo, accese, chiaveDi }) => {
      const [k101, k117] = ['101/2026', '117/2026'].map(chiaveDi);
      const esci = async () => { await p.evaluate(() => { location.hash = '#/impostazioni'; }); await p.waitForFunction(() => !document.querySelector('.gf-pagina')); };
      const torna = async () => { await p.evaluate(() => { location.hash = '#/giro-fatture'; }); await p.waitForSelector('#gf-conferma-blocco'); await attesa(300); };
      await gruppo('pronte');
      const prima = (await accese()).length;
      await esci();
      for (const r of stato.righe.filter(x => x.Chiave === k101)) r.Commessa = 'CED' === r.Commessa ? 'BOS' : 'CED';
      await torna();
      let ora = await accese();
      registro.controlla('la codifica della 101/2026 è cambiata: casella spenta, le altre 13 accese', prima === 14 && ora.length === 13 && !ora.includes(k101) && await p.$(`.gf-in-blocco[value="${k101}"]`) !== null, `${prima} → ${ora.length}`);
      // La 117/2026 esce dal gruppo e poi rientra.
      const c = stato.coda.find(x => x.Chiave === k117);
      const blocco = c.Blocco;
      await esci();
      c.Blocco = 'Eccezioni';
      await torna();
      registro.controlla('la 117/2026 è uscita dal gruppo', await p.$(`.gf-in-blocco[value="${k117}"]`) === null);
      await esci();
      c.Blocco = blocco;
      await torna();
      ora = await accese();
      registro.controlla('rientrata, resta spenta', await p.$(`.gf-in-blocco[value="${k117}"]`) !== null && !ora.includes(k117), `${ora.length} accese`);
    });

    registro.titolo('8 La rilettura');
    await conPagina(async ({ p, stato, eventi, apri, scelta, gruppo, accese, chiaveDi, passate, regole, finoA, numero }) => {
      const cambia = k => { for (const r of stato.righe.filter(x => x.Chiave === k)) r.Commessa = r.Commessa === 'CED' ? 'BOS' : 'CED'; };
      const k101 = await apri('101/2026');
      cambia(k101);
      regole.push({ azione: 'decidi', volte: 1, ritardo: 2500 }); // il rifiuto arriva a riquadro già aperto
      await scelta('a');
      const k102 = await apri('102/2026');
      await scelta('c'); // manda la A, che si rifiuta e fa rileggere; la C resta in attesa
      await gruppo('pronte');
      const k104 = (await accese()).find(k => ![k101, k102].includes(k));
      cambia(k104);
      const letture = () => passate.filter(x => x === 'giro').length;
      await finoA(() => letture() >= 2);
      await p.waitForSelector('.gf-avviso', { timeout: 5000 }).catch(() => {});
      await attesa(500);
      const ora = await accese();
      registro.controlla('riletto il giro, la C sulla 102/2026 non ancora partita è ancora a video (37 da codificare) e con «Annulla»', letture() >= 2 && eventi(k102).length === 0 && await numero('da-codificare') === 37 && await p.$('#gf-annulla-scelta') !== null, `${letture()} letture, ${await numero('da-codificare')} da codificare`);
      registro.controlla('spenta la casella della fattura cambiata, la 102/2026 resta accesa', !ora.includes(k104) && ora.includes(k102) && await p.$(`.gf-in-blocco[value="${k104}"]`) !== null, `${ora.length} accese`);
      registro.controlla('la 101/2026 cambiata non è autorizzata', eventi(k101).length === 0 && chiaveDi('101/2026') === k101);
      registro.controlla('la C parte allo scadere', await finoA(() => eventi(k102).length === 3, 40));
    });

    for (const [width, height] of [[1536, 864], [1366, 768]]) {
      registro.titolo(`9 Frase e pulsanti a ${width}`);
      await conPagina(async ({ p, stato }) => {
        const frase = await p.evaluate(async k => {
          const sv = await import('./modules/giro-fatture/servizio.js');
          try { await sv.chiama('decidi', { idEvento: crypto.randomUUID(), chiave: k, decisione: 'Autorizzata' }); return 'accettata'; } catch (err) { return sv.fraseDi(err); }
        }, stato.coda[1].Chiave);
        registro.controlla('richiesta di una pagina di prima: la frase dice di ricaricare', /^La scelta non è stata registrata: ricarica la pagina e ripeti\. Se si ripete, avvisa \S+\.$/.test(frase) && stato.decisioni.length === 0, frase);
        const alti = await p.$$eval('#gf-chiudi, #gf-straordinario', x => x.map(y => { const r = y.getBoundingClientRect(); return [r.height, Math.round(r.top)]; }));
        registro.controlla('«Chiudi il giro» e «Giro straordinario» alti 40 col solo mouse (30/12/2026) e allineati', alti.length === 2 && alti.every(h => h[0] === 40) && alti[0][1] === alti[1][1], JSON.stringify(alti));
      }, { width, height });
    }

    registro.titolo('10 Una sola autorizzazione');
    await conPagina(async ({ p, eventi, apri, tutte, finoA }) => {
      await tutte();
      const k = await apri('101/2026');
      await p.dblclick('#gf-autorizza');
      await finoA(() => eventi().length > 0, 40);
      await attesa(800);
      registro.controlla('doppio clic: un evento solo, sulla 101/2026', eventi().length === 1 && eventi(k).length === 1, `${eventi().length} eventi`);
      await apri('101/2026');
      registro.controlla('riaperta: niente «Autorizza», restano «Non autorizzare» e «Rinvia»', await p.waitForSelector('#gf-no').then(() => true) && await p.$('#gf-autorizza') === null && await p.$('#gf-rinvia') !== null);
    });
    await conPagina(async ({ p, stato, eventi, apri, scelta, finoA, testo, rigaDi }) => {
      const k = await apri('101/2026');
      // Intanto un'altra persona, da un altro dispositivo, l'ha autorizzata.
      stato.decisioni.push({
        IdEvento: '00000000-0000-4000-8000-000000000101', IdGiro: stato.giri[0].IdGiro, Chiave: k, NumeroLinea: 0, Tipo: 'Autorizzazione', Decisione: 'Autorizzata', Commessa: null, Fase: null, Attivita: null, Lavorazione: null,
        Importo: null, Origine: null, Motivo: null, Nota: null, Persona: 'Altra Persona', IdPersona: 'altra', Dispositivo: 'altro', Quando: '2026-12-17T14:00:00Z', Recepimento: 'Nuova', RecepitaIl: null, MotivoRifiuto: null,
      });
      await scelta('a');
      await p.waitForSelector('.gf-avviso[data-caso="gia_decisa"]', { timeout: 10000 }).catch(() => {});
      registro.controlla('due dispositivi: nessun secondo evento e l\'avviso lo dice', eventi(k).length === 1 && /101\/2026: Questa fattura è già autorizzata: la seconda autorizzazione non è stata scritta\./.test(await testo('.gf-avviso')), `${eventi(k).length} · ${await testo('.gf-avviso')}`);
      registro.controlla('la 101/2026 esce da quelle da fare', await finoA(async () => await rigaDi('101/2026') === '', 15), await rigaDi('101/2026'));
    });

    registro.titolo('11 Due persone nello stesso istante');
    await conPagina(async ({ p, archivio, eventi, testo, tutte, gruppo, accese, finoA, rigaDi, stato }) => {
      await tutte();
      await gruppo('pronte');
      const pronte = await accese();
      const [occupata, cambiata] = pronte;
      const numeroDi = k => stato.coda.find(c => c.Chiave === k).Numero;
      const aut = k => eventi(k).filter(x => x.Decisione === 'Autorizzata').length;
      const tutteAut = () => eventi().filter(x => x.Decisione === 'Autorizzata').length;
      const scrivi = archivio.scriviDecisioni;
      archivio.scriviDecisioni = async ev => {
        archivio.scriviDecisioni = scrivi;
        const l = (await archivio.scelte()).lavorazioni[0];
        archivio.occupate.add(occupata);
        archivio.transazione([{
          IdEvento: '00000000-0000-4000-8000-000000000111', IdGiro: stato.giri[0].IdGiro, Chiave: cambiata, NumeroLinea: 0, Tipo: 'Codifica', Commessa: 'CED', Fase: l.fase, Attivita: l.attivita,
          Lavorazione: l.codice, Origine: 'Corretta', Persona: 'Altra Persona', IdPersona: 'altra', Dispositivo: 'altro',
        }]);
        return scrivi(ev);
      };
      await p.click('#gf-conferma-blocco');
      await p.waitForSelector('.gf-rimaste [data-motivo="occupato"]', { timeout: 10000 }).catch(() => {});
      await attesa(800);
      registro.controlla('14 pronte, 12 autorizzate: ferme solo le due', pronte.length === 14 && tutteAut() === 12 && aut(occupata) === 0 && aut(cambiata) === 0, `${pronte.length} pronte, ${tutteAut()} autorizzate`);
      const [a1, a2] = [await testo('.gf-rimaste [data-motivo="occupato"]'), await testo('.gf-rimaste [data-motivo="codifica_cambiata"]')];
      registro.controlla('l\'occupata si dice, con «Riprova»', a1.includes(`${numeroDi(occupata)}: Elenco non aggiornato. Riprova tra poco.`) && await p.$('.gf-rimaste [data-motivo="occupato"] .gf-riprova') !== null, a1);
      registro.controlla('la ricodificata si dice, senza «Riprova»', a2.includes(`${numeroDi(cambiata)}: La codifica è cambiata. Guardala e ripeti la scelta.`) && await p.$('.gf-rimaste [data-motivo="codifica_cambiata"] .gf-riprova') === null, a2);
      registro.controlla('a video tutte e due da autorizzare, un riquadro solo per tutte e due', /Da autorizzare/.test(await rigaDi(numeroDi(occupata))) && /Da autorizzare/.test(await rigaDi(numeroDi(cambiata))) && (await p.$$('.gf-avviso')).length === 1 && /^2 fatture sono rimaste com'erano/.test(await testo('.gf-rimaste')), await rigaDi(numeroDi(occupata)));
      archivio.occupate.clear();
      await p.click('.gf-rimaste [data-motivo="occupato"] .gf-riprova');
      await finoA(() => aut(occupata) === 1, 40);
      await attesa(500);
      registro.controlla('«Riprova» scrive solo quella: 13 autorizzate, la sua riga tolta', tutteAut() === 13 && aut(occupata) === 1 && aut(cambiata) === 0 && await p.$('.gf-rimaste [data-motivo="occupato"]') === null && !/Da autorizzare/.test(await rigaDi(numeroDi(occupata))), `${tutteAut()} · ${await rigaDi(numeroDi(occupata))}`);
    });
    await conPagina(async ({ p, archivio, eventi, testo, tutte, apri, scelta, finoA, rigaDi }) => {
      await tutte();
      const k = await apri('101/2026');
      archivio.occupate.add(k);
      await scelta('a');
      await p.waitForSelector('.gf-avviso[data-caso="occupato"]', { timeout: 12000 }).catch(() => {});
      registro.controlla('scheda occupata: non scritta, torna da autorizzare, «Riprova»', eventi(k).length === 0 && /Da autorizzare/.test(await rigaDi('101/2026')) && await p.$('.gf-avviso[data-caso="occupato"] .gf-riprova') !== null, await testo('.gf-avviso'));
      archivio.occupate.clear();
      await p.click('.gf-avviso .gf-riprova');
      await finoA(() => eventi(k).length > 0, 40);
      await attesa(500);
      registro.controlla('«Riprova»: un evento solo e nessun avviso', eventi(k).length === 1 && await p.$('.gf-avviso') === null, `${eventi(k).length}`);
    });
    await conPagina(async ({ p, archivio, eventi, tutte, gruppo, accese, finoA, regole, testo, stato, rigaDi }) => {
      await tutte();
      await gruppo('proposta');
      const proposte = await accese();
      const inCoda = k => stato.coda.find(c => c.Chiave === k);
      const occupata = proposte.find(k => inCoda(k).Blocco !== 'AAutomatica');
      archivio.occupate.add(occupata);
      regole.push({ azione: 'blocco', volte: 1, ritardo: 3000 });
      await p.click('#gf-conferma-blocco');
      await gruppo('pronte');
      const pronte = await accese();
      await p.click('#gf-conferma-blocco');
      const aut = () => eventi().filter(x => x.Decisione === 'Autorizzata').length;
      await finoA(() => aut() > 0, 60);
      await attesa(800);
      registro.controlla('codifica occupata con l\'autorizzazione in coda: 35 pronte, 34 autorizzate, quella no', pronte.length === 35 && pronte.includes(occupata) && aut() === 34 && eventi(occupata).length === 0, `${pronte.length} · ${aut()}`);
      registro.controlla('la fattura torna da codificare e il riquadro lo dice', /Da codificare/.test(await rigaDi(inCoda(occupata).Numero)) && (await p.$$('.gf-avviso')).length === 1 && (await testo('.gf-rimaste [data-motivo="occupato"]')).includes(`${inCoda(occupata).Numero}: Elenco non aggiornato.`) && /^Autorizzazione non partita: la codifica non è stata salvata\.$/.test(await testo('.gf-rimaste [data-motivo="autorizzazione_ferma"]')), await testo('.gf-sopra'));
      archivio.occupate.clear();
      await p.click('.gf-rimaste [data-motivo="occupato"] .gf-riprova');
      const scritta = await finoA(async () => eventi(occupata).length > 0 && /Da autorizzare/.test(await rigaDi(inCoda(occupata).Numero)), 40);
      registro.controlla('«Riprova» scrive la codifica: resta da autorizzare', scritta && eventi(occupata).every(x => x.Tipo === 'Codifica'));
    });
    await conPagina(async ({ p, archivio, eventi, tutte, gruppo, accese, testo, stato }) => {
      await tutte();
      await gruppo('proposta');
      const [k] = await accese();
      const scrivi = archivio.scriviDecisioni;
      archivio.scriviDecisioni = async ev => {
        archivio.scriviDecisioni = scrivi;
        archivio.transazione([{ IdEvento: '00000000-0000-4000-8000-000000000112', IdGiro: stato.giri[0].IdGiro, Chiave: k, NumeroLinea: 0, Tipo: 'Autorizzazione', Decisione: 'Autorizzata', Persona: 'Altra Persona', IdPersona: 'altra', Dispositivo: 'altro' }]);
        return scrivi(ev);
      };
      await p.click('#gf-conferma-blocco');
      await p.waitForSelector('.gf-avviso', { timeout: 10000 }).catch(() => {});
      const a = await testo('.gf-avviso');
      registro.controlla('autorizzata da un altro mentre si codifica in blocco: l\'avviso dice il motivo vero', /^1 fattura è rimasta com'era\s.+: La fattura è già autorizzata\. Prima va rinviata o non autorizzata\./.test(a) && await p.$('.gf-riprova') === null && eventi(k).length === 1, a);
    });
  },
};
