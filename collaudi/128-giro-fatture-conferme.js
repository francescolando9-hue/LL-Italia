// Collaudo 128 — Giro fatture: si conferma solo ciò che si è scelto e visto (0.73.0, 22/12/2026).
// Fonti: revisione indipendente del 22/12/2026 22:24 (rilievi 2, 3, 4 e 5) e ritorno del Designer delle 22:17
// (§1, la frase del riquadro; §4, la codifica già data sopra i dubbi).
//
// Banco: creaBanco({ giroFatture: true }), archivio finto del giro (DATI INVENTATI), un banco nuovo per ogni parte.
//
// PREVISIONE, scritta prima di girarlo; sul codice di 441d97f rossi in tutte le parti:
//   1  caselle: C sulla 102/2026, poi «Pronte da autorizzare», due caselle spente su 14; dopo i 6 secondi la pagina si
//      ridisegna e restano 12, «Autorizza 12 fatture» e la casella «tutte» a metà; confermando, 12 autorizzate e le
//      due escluse no. Con «Annulla» a riquadro aperto la 102/2026 rientra nella «Codifica proposta» SPENTA;
//      (Dal 23/12/2026 la 102/2026 entra subito fra le pronte: 15 caselle, spente due 13, autorizzate 13.)
//   2  frase: 25 accese, 4 automatiche: «Confermi solo la codifica: 21 restano da autorizzare, 4 le ha già
//      autorizzate il giro.»; segue le caselle, col singolare; tutte automatiche: senza la prima parte; nessuna
//      automatica: la frase di prima. Sulla riga delle 4 «già autorizzata dal giro» in app-testo-2;
//   3  codifica cambiata dal giro a pagina aperta: in blocco la 107/2026 si salta con la frase e si rilegge, la
//      108/2026 si scrive; A sulla 101/2026 cambiata non autorizza, dice perché e mostra la codifica nuova;
//   4  si cambia finestra con la rete giù dopo C e dopo A: la fattura torna com'era e l'avviso ha «Riprova», che la
//      manda; con la rete su la fattura si aggiorna;
//   5  A tenuto premuto: una fattura sola; N tenuto premuto: il campo del motivo vuoto; la freccia ripete;
//   6  a 1366 e a 1536 la 151/2026 (già codificata, quattro dubbi) mostra la codifica sopra i dubbi e sopra la barra dei
//      pulsanti, senza scorrere.
const path = require('path');
const { pathToFileURL } = require('url');
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');
const { STATO_RIGA } = require('./pagina-giro-fatture');

const PORTA = aiuto.PORTA_APP + 46; // +46 app, +47 funzioni
const RADICE = path.resolve(__dirname, '..');
const attesa = ms => new Promise(r => setTimeout(r, ms));

module.exports = {
  nome: 'Giro fatture: caselle del blocco, codifica vista, scelte senza rete, tasto tenuto premuto, codifica sopra i dubbi (0.73.0)',

  async esegui({ browser, registro }) {
    const conPagina = async (fai, { width = 1536, height = 864 } = {}) => {
      const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
      let t = null;
      try {
        t = await aiuto.nuovoTelefono(browser, { viewport: { width, height }, isMobile: false, hasTouch: false });
        const p = t.pagina;
        p.setDefaultTimeout(10000);
        await p.goto(`${banco.app.indirizzo}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
        await p.waitForURL(/index\.html/, { timeout: 20000 });
        await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
        await p.goto(`${banco.app.indirizzo}/index.html#/giro-fatture`);
        await p.waitForSelector('.gf-fattura', { timeout: 20000 });
        const stato = banco.archivioGiro.stato;
        const chiaveDi = numero => stato.coda.find(c => c.Numero === numero).Chiave;
        await fai({
          p, t, stato, chiaveDi,
          eventi: k => stato.decisioni.filter(x => !k || x.Chiave === k),
          testo: sel => p.$eval(sel, x => x.innerText.replace(/\s+/g, ' ').trim()).catch(() => ''),
          // Lo stato in testa: dal 30/12/2026 sulla riga tace quando lo dice il suo gruppo.
          rigaDi: numero => p.evaluate(String.raw`(r => (r ? ${STATO_RIGA}(r) + ' ' + r.textContent.replace(/\s+/g, ' ').trim() : ''))(document.querySelector('.gf-riga[data-chiave="${chiaveDi(numero)}"]'))`).catch(() => ''),
          apri: async numero => {
            const k = chiaveDi(numero);
            await aiuto.riapriElenco(p);
            await p.click(`.gf-riga[data-chiave="${k}"]`);
            await p.waitForFunction(kk => document.querySelector('.gf-fattura')?.dataset.chiave === kk, k, { timeout: 10000 });
            await p.evaluate(() => document.activeElement && document.activeElement.blur());
            await attesa(300);
            return k;
          },
          gruppo: async id => {
            await aiuto.riapriElenco(p);
            await p.click(`.gf-blocco-gruppo[data-gruppo="${id}"]`);
            await p.waitForSelector('#gf-conferma-blocco', { timeout: 5000 });
          },
          accese: () => p.$$eval('.gf-in-blocco:checked', x => x.map(y => y.value)),
          casella: k => p.click(`.gf-in-blocco[value="${k}"]`),
          finoA: async (cosa, giri = 48) => { for (let i = 0; i < giri && !(await cosa()); i += 1) await attesa(250); },
        });
      } catch (e) {
        // Una parte che si ferma è rossa, e le altre si provano lo stesso.
        registro.controlla('la parte arriva in fondo', false, String(e && e.message).split('\n').slice(0, 3).join(' '));
      } finally {
        if (t) await t.contesto.close().catch(() => {});
        await banco.chiudi();
      }
    };

    registro.titolo('1 Le caselle restano come le ha messe la persona');
    await conPagina(async ({ p, eventi, testo, apri, gruppo, accese, casella, chiaveDi, finoA }) => {
      const k102 = await apri('102/2026');
      await p.keyboard.press('c');
      await p.waitForSelector('.gf-fatto', { timeout: 5000 });
      await gruppo('pronte');
      const escluse = (await accese()).slice(2, 4);
      for (const k of escluse) await casella(k);
      registro.controlla('spente due caselle su 15, compresa la 102/2026 appena codificata: «Autorizza 13 fatture»', (await accese()).length === 13 && (await accese()).includes(k102) && await testo('#gf-conferma-blocco') === 'Autorizza 13 fatture', await testo('#gf-conferma-blocco'));
      await finoA(() => eventi(k102).length > 0);
      await attesa(1500);
      const dopo = await accese();
      const tutte = await p.$eval('.gf-tutto-blocco', x => ({ acceso: x.checked, meta: x.indeterminate })).catch(() => null);
      registro.controlla('partita la 102/2026 e arrivata la risposta, le caselle spente restano spente', eventi(k102).length === 3 && dopo.length === 13 && !dopo.some(k => escluse.includes(k)), `${dopo.length} accese, eventi della 102: ${eventi(k102).length}`);
      registro.controlla('anche il pulsante e la casella «tutte» (a metà)', await testo('#gf-conferma-blocco') === 'Autorizza 13 fatture' && tutte && !tutte.acceso && tutte.meta, `${await testo('#gf-conferma-blocco')} ${JSON.stringify(tutte)}`);
      await p.click('#gf-conferma-blocco');
      const autorizzate = () => eventi().filter(x => x.Tipo === 'Autorizzazione');
      await finoA(() => autorizzate().length > 0);
      registro.controlla('confermato: 13 autorizzate, le due escluse no', autorizzate().length === 13 && !autorizzate().some(x => escluse.includes(x.Chiave)), `${autorizzate().length}, escluse autorizzate ${autorizzate().filter(x => escluse.includes(x.Chiave)).length}`);
      // Riaprendo si riparte dalle caselle del gruppo.
      await gruppo('pronte');
      registro.controlla('riaperto il riquadro la scelta riparte: le due rimaste sono accese', (await accese()).length === 2);
      await p.click('#gf-annulla-pannello');
      // Chi entra nel gruppo a riquadro aperto arriva spento.
      const k105 = await apri('105/2026');
      await p.keyboard.press('c');
      await p.waitForSelector('.gf-fatto', { timeout: 5000 });
      await gruppo('proposta');
      const primaDi = (await accese()).length;
      await p.$eval('#gf-annulla-scelta', x => x.click());
      await p.waitForSelector(`.gf-in-blocco[value="${k105}"]`, { timeout: 5000 }).catch(() => {});
      const ora = await accese();
      registro.controlla('annullata la 105/2026 a riquadro aperto: rientra nel gruppo, spenta', await p.$(`.gf-in-blocco[value="${k105}"]`) !== null && ora.length === primaDi && !ora.includes(k105), `${primaDi} → ${ora.length}`);
      registro.controlla('la 102/2026, già codificata, non c\'è', await p.$(`.gf-in-blocco[value="${chiaveDi('102/2026')}"]`) === null);
    });

    registro.titolo('2 La frase dice cosa succede alle accese');
    const m = await import(pathToFileURL(path.join(RADICE, 'modules', 'giro-fatture', 'index.js')).href);
    const finte = (automatiche, altre, decise = 0) => [...Array(automatiche).fill({ decisione: 'AutorizzataAutomatica' }), ...Array(altre).fill({ decisione: null }), ...Array(decise).fill({ decisione: 'NonAutorizzata' })];
    const frasi = typeof m.fraseBlocco === 'function' ? [[4, 21], [1, 1], [4, 0], [1, 0], [0, 3], [0, 0]].map(([a, b]) => m.fraseBlocco('codifica', finte(a, b))) : [];
    registro.controlla('singolare e plurale, tutte automatiche, nessuna automatica', JSON.stringify(frasi) === JSON.stringify([
      'Confermi solo la codifica: 21 restano da autorizzare, 4 le ha già autorizzate il giro.',
      'Confermi solo la codifica: 1 resta da autorizzare, 1 l\'ha già autorizzata il giro.',
      'Confermi solo la codifica: 4 le ha già autorizzate il giro.',
      'Confermi solo la codifica: 1 l\'ha già autorizzata il giro.',
      'Si conferma solo la codifica proposta: l\'autorizzazione resta da dare.',
      'Si conferma solo la codifica proposta: l\'autorizzazione resta da dare.',
    ]), frasi.join(' | '));
    await conPagina(async ({ p, testo, gruppo, casella, chiaveDi }) => {
      await gruppo('proposta');
      registro.controlla('25 accese: 21 restano da autorizzare, 4 le ha già autorizzate il giro', await testo('#gf-frase-blocco') === 'Confermi solo la codifica: 21 restano da autorizzare, 4 le ha già autorizzate il giro.', await testo('#gf-pannello p'));
      const righe = await p.$$eval('.gf-voce-automatica', x => x.map(y => ({ t: y.textContent, c: getComputedStyle(y).color, k: y.closest('label').querySelector('input').value }))).catch(() => []);
      const testo2 = await p.evaluate(() => { const d = document.createElement('i'); d.style.color = 'var(--app-testo-2)'; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; });
      const automatiche = ['114/2026', '126/2026', '142/2026', '154/2026'].map(chiaveDi);
      registro.controlla('sulla riga delle 4 automatiche «già autorizzata dal giro», in app-testo-2', righe.length === 4 && righe.every(x => x.t === 'già autorizzata dal giro' && x.c === testo2 && automatiche.includes(x.k)), JSON.stringify(righe.map(x => x.t)));
      for (const k of automatiche.slice(0, 3)) await casella(k);
      registro.controlla('spente tre automatiche: 21 restano, 1 l\'ha già autorizzata', await testo('#gf-frase-blocco') === 'Confermi solo la codifica: 21 restano da autorizzare, 1 l\'ha già autorizzata il giro.', await testo('#gf-frase-blocco'));
      await casella(automatiche[3]);
      registro.controlla('spente tutte e quattro: la frase corta', await testo('#gf-frase-blocco') === 'Si conferma solo la codifica proposta: l\'autorizzazione resta da dare.' && await testo('#gf-conferma-blocco') === 'Conferma 21 codifiche', await testo('#gf-frase-blocco'));
    });

    registro.titolo('3 Si scrive solo la codifica che si è vista');
    await conPagina(async ({ p, stato, eventi, testo, apri, gruppo, casella, chiaveDi, rigaDi, finoA }) => {
      const [k107, k108, k101] = ['107/2026', '108/2026', '101/2026'].map(chiaveDi);
      const cambia = (k, commessa) => { for (const r of stato.righe.filter(x => x.Chiave === k)) r.Commessa = commessa; };
      await gruppo('proposta');
      await p.click('.gf-tutto-blocco');
      await casella(k107);
      await casella(k108);
      cambia(k107, 'CED'); // il giro passa mentre il riquadro è aperto: a video resta BOS
      await p.click('#gf-conferma-blocco');
      await p.waitForSelector('.gf-rimaste [data-motivo="codifica_cambiata"]', { timeout: 10000 }).catch(() => {});
      const avviso = await testo('.gf-rimaste');
      registro.controlla('la 107/2026 si salta e si dice perché', /^1 fattura è rimasta com'era\s.+ 107\/2026: La codifica è cambiata\. Guardala e ripeti la scelta\./.test(avviso), avviso);
      registro.controlla('scritta solo la 108/2026', eventi(k107).length === 0 && eventi(k108).length > 0, `107: ${eventi(k107).map(x => x.Commessa).join(',') || 'niente'} · 108: ${eventi(k108).length}`);
      await finoA(async () => /CED/.test(await rigaDi('107/2026')), 20);
      registro.controlla('i dati si rileggono: la 107/2026 mostra la codifica nuova ed è ancora da codificare', /Da codificare.*CED/.test(await rigaDi('107/2026')), await rigaDi('107/2026'));
      registro.controlla('la 108/2026 resta da autorizzare anche dopo la rilettura', /Da autorizzare/.test(await rigaDi('108/2026')), await rigaDi('108/2026'));
      await apri('101/2026');
      cambia(k101, 'CED');
      await p.keyboard.press('a');
      await p.waitForSelector('.gf-fatto', { timeout: 5000 }).catch(() => {});
      await p.waitForFunction(() => /101\/2026: La codifica di questa fattura è cambiata/.test(document.querySelector('.gf-sopra')?.innerText.replace(/\s+/g, ' ') || ''), null, { timeout: 12000 }).catch(() => {});
      await attesa(1000);
      registro.controlla('A sulla 101/2026 cambiata: non autorizzata, l\'avviso dice perché', eventi(k101).length === 0 && /101\/2026: La codifica di questa fattura è cambiata: guardala e ripeti la scelta\./.test(await testo('.gf-sopra')), `eventi ${eventi(k101).length}`);
      await apri('101/2026');
      registro.controlla('riaperta mostra la codifica nuova, e ora si autorizza', /CED/.test(await testo('.gf-fattura')) && await p.$('#gf-autorizza:not([disabled])') !== null);
      await p.keyboard.press('a');
      await finoA(() => eventi(k101).length > 0);
      registro.controlla('autorizzata con la codifica guardata', eventi(k101).length === 1 && eventi(k101)[0].Decisione === 'Autorizzata');
    });

    registro.titolo('4 Nessuna scelta persa in silenzio');
    await conPagina(async ({ p, t, eventi, testo, apri, rigaDi, finoA }) => {
      const finestra = come => p.evaluate(v => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, come);
      for (const { numero, tasto, prima, quanti } of [{ numero: '102/2026', tasto: 'c', prima: 'Da codificare', quanti: 3 }, { numero: '101/2026', tasto: 'a', prima: 'Da autorizzare', quanti: 1 }]) {
        const k = await apri(numero);
        await p.keyboard.press(tasto);
        await p.waitForSelector('.gf-fatto', { timeout: 5000 });
        await t.contesto.setOffline(true);
        await finestra('hidden');
        await p.waitForSelector('.gf-avviso .gf-riprova', { timeout: 6000 }).catch(() => {});
        const avviso = await testo('.gf-avviso');
        registro.controlla(`${tasto.toUpperCase()} e cambio finestra con la rete giù: avviso sulla ${numero} con «Riprova»`, avviso.includes(numero) && await p.$('.gf-avviso .gf-riprova') !== null && eventi(k).length === 0, avviso);
        registro.controlla(`la ${numero} torna «${prima}»`, (await rigaDi(numero)).includes(prima), await rigaDi(numero));
        await t.contesto.setOffline(false);
        await finestra('visible');
        await p.click('.gf-avviso .gf-riprova').catch(() => {});
        await finoA(() => eventi(k).length > 0, 24);
        await attesa(600);
        registro.controlla(`«Riprova» la manda: ${quanti} ${quanti === 1 ? 'evento' : 'eventi'}, l'avviso sparisce`, eventi(k).length === quanti && await p.$('.gf-avviso') === null && !(await rigaDi(numero)).includes(prima), `${eventi(k).length} · ${await rigaDi(numero)}`);
      }
      const k105 = await apri('105/2026');
      await p.keyboard.press('c');
      await p.waitForSelector('.gf-fatto', { timeout: 5000 });
      await finestra('hidden');
      await finoA(() => eventi(k105).length > 0, 12);
      await finestra('visible');
      registro.controlla('con la rete su parte subito e nessun avviso', eventi(k105).length === 6 && await p.$('.gf-avviso') === null && /Da autorizzare/.test(await rigaDi('105/2026')), `${eventi(k105).length}`);
    });

    registro.titolo('5 Un tasto tenuto premuto vale una volta');
    await conPagina(async ({ p, eventi, apri, finoA }) => {
      const tieni = async (tasto, volte) => { for (let i = 0; i < volte; i += 1) { await p.keyboard.down(tasto); await attesa(100); } await p.keyboard.up(tasto); };
      const k101 = await apri('101/2026');
      await tieni('a', 25);
      await finoA(() => eventi().length > 0);
      await attesa(7000);
      registro.controlla('A tenuto premuto 2,5 secondi: autorizzata solo la 101/2026', eventi().length === 1 && eventi()[0].Chiave === k101, `${eventi().length} eventi`);
      await tieni('n', 8);
      registro.controlla('N tenuto premuto: si apre il motivo, vuoto', await p.$eval('#gf-testo', x => x.value).catch(() => 'assente') === '', await p.$eval('#gf-testo', x => x.value).catch(() => 'assente'));
      await p.keyboard.press('Escape');
      await apri('102/2026');
      const aperta = () => p.$eval('.gf-riga.gf-scelta', x => x.dataset.numeroFattura).catch(() => '');
      await tieni('ArrowDown', 4);
      registro.controlla('la freccia tenuta premuta scorre: dalla 102 alla quarta dopo', await aperta() === '110/2026', await aperta());
    });

    for (const { width, height } of [{ width: 1366, height: 768 }, { width: 1536, height: 864 }]) {
      registro.titolo(`6 A ${width}: che cosa non torna e la codifica già data, sopra la barra`);
      await conPagina(async ({ p, apri }) => {
        // Dal 30/12/2026 «In rosso la riga…» tace quando la riga si vede: alla 151 restano tre dubbi, alla 117 nessuno.
        for (const [numero, dubbi] of [['151/2026', 3], ['117/2026', 0]]) {
          await apri(numero);
          const v = await p.evaluate(() => {
            const q = s => { const x = document.querySelector(s); return x ? x.getBoundingClientRect() : null; };
            const c = q('.gf-codifiche-date') || q('.gf-codifica-data');
            const d = q('#gf-dubbi');
            return { quanti: [...document.querySelectorAll('#gf-dubbi li')].filter(x => x.checkVisibility()).length, codifica: c && [Math.round(c.top), Math.round(c.bottom)], dubbi: d && Math.round(d.top), barra: Math.round(q('.gf-scelte').top), testo: (document.querySelector('.gf-codifiche-date, .gf-codifica-data') || {}).innerText };
          });
          registro.controlla(`${numero}, ${dubbi} dubbi: prima i dubbi (30/12/2026), poi la codifica, tutta sopra la barra`, v.quanti === dubbi && v.codifica !== null && v.codifica[1] <= v.barra && (dubbi === 0 || v.dubbi < v.codifica[0]) && v.codifica[1] > v.codifica[0], JSON.stringify(v));
        }
      }, { width, height });
    }
  },
};
