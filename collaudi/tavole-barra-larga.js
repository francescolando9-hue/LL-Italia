// Tavole che tavole-larghezze.js non fa, chieste dal Designer il 29/12/2026 alle 17:48, più quella dell'avviso dei
// riquadri chiesta dal Responsabile dell'app. NON è un collaudo (il nome non comincia con due cifre). Gira sul Chrome
// installato, che ha il visore dei PDF.
//   NODE_PATH=…/collaudi/node_modules DESTINAZIONE=<cartella> ORA=<AAAAMMGGhhmm> node collaudi/tavole-barra-larga.js
// SOLO=giro,home,valida,righe ne fa solo alcune. DATI INVENTATI (banco). In chiaro e in scuro:
//   giro    1536: elenco riaperto e regolato; la stessa con una maniglia sotto il mouse, intera e da vicino;
//   home    1366 con la barra al massimo;
//   valida  Stato fatture a 1280 con la barra al massimo: «Valida» in vista, senza scorrere;
//   righe   1536 con «Righe» sopra il PDF: con la barra di partenza, com'è quando si apre e scorsa fino al PDF, e con la
//           barra al massimo, dove non entra (avviso).
// Ogni tavola controlla di far vedere ciò che dice il suo nome: se no lo scrive in rosso e lo script esce con 1.
const path = require('path');
const { creaBanco } = require('./banco-usabilita');
const { FORNITORI } = require('./banco-dati');
const aiuto = require('./aiuto');

const { DESTINAZIONE, ORA, SOLO = 'giro,home,valida,righe' } = process.env;
if (!DESTINAZIONE || !ORA) { console.error('Mancano DESTINAZIONE e ORA.'); process.exit(1); }
const scelte = SOLO.split(',').map(x => x.trim());
const PORTA = aiuto.PORTA_APP + 90; // +90 app, +91 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));
const CHIAVE_RQ = 'llitalia.riquadri.stato-fatture.scheda.1024-1619';
const AVVISO = /^Con la barra così larga la tua disposizione non entra/;

async function principale() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-first-run'] });
  const registro = aiuto.creaRegistro('Tavole con la barra larga');
  let banco = null;
  let guasti = 0;
  const controlla = (nome, bene, dettaglio) => { if (!bene) guasti += 1; registro.controlla(nome, bene, dettaglio); };
  try {
    banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0, copiaPagine: 2, righeFattura: 1 });
    const base = banco.app.indirizzo;
    const contesto = await browser.newContext({ viewport: { width: 1536, height: 864 }, serviceWorkers: 'block', locale: 'it-IT' });
    const p = await contesto.newPage();
    await p.goto(`${base}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
    await p.waitForURL(/index\.html/, { timeout: 20000 });
    await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });

    // Una pagina aperta da capo, con le misure ricordate volute: { barra } e la disposizione dei riquadri.
    const apri = async (hash, { larghezza, altezza, tema, barra = null, riquadri = null }) => {
      await p.setViewportSize({ width: larghezza, height: altezza });
      await p.evaluate(([b, k, r]) => {
        if (b) localStorage.setItem('llitalia.larghezze', JSON.stringify({ barra: { moduli: b } }));
        else localStorage.removeItem('llitalia.larghezze');
        if (r) localStorage.setItem(k, JSON.stringify(r));
        else localStorage.removeItem(k);
      }, [barra, CHIAVE_RQ, riquadri]);
      await p.goto(`${base}/index.html${hash}`);
      await p.reload();
      await p.waitForFunction(() => Boolean(window.temaApp) && (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
      await p.evaluate(x => window.temaApp.imposta(x), tema);
      await attesa(600);
    };
    const apriScheda = async opzioni => {
      await apri('#/stato-fatture', opzioni);
      await p.waitForSelector('#sf-fornitore', { timeout: 20000 });
      await p.fill('#sf-fornitore', FORNITORI[0]);
      await p.click('#sf-cerca');
      await p.click('#sf-elenco .sf-apri-scheda', { timeout: 20000 });
      await p.waitForSelector('#sf-valida-invia', { timeout: 20000 });
      await p.waitForFunction(() => /^blob:/.test((document.querySelector('#sf-pdf') || {}).src || ''), null, { timeout: 20000 });
      await attesa(2000);
    };
    const largo = s => p.evaluate(x => { const e = document.querySelector(x); return e ? Math.round(e.getBoundingClientRect().width) : 0; }, s);
    const centro = s => p.$eval(s, x => { const r = x.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const scatta = async (nome, T, extra = {}) => { await p.screenshot({ path: path.join(DESTINAZIONE, `App${nome}${T}${ORA}Claude.png`), ...extra }); registro.dice(`${nome}${T}`, 'salvata'); };
    const foto = async (nome, T) => { await p.mouse.move(700, 30); await attesa(900); await scatta(nome, T); };
    const statoScheda = () => p.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect();
      const valida = document.querySelector('#sf-valida-invia');
      const a = valida.getBoundingClientRect();
      const punti = [[a.left + 8, a.top + 8], [a.right - 8, a.top + 8], [a.left + 8, a.bottom - 8], [a.right - 8, a.bottom - 8]];
      return {
        barra: Math.round(r('.barra-moduli').width), scheda: Math.round(r('#sf-col-a').width), pdf: Math.round(r('#sf-rq-pdf').width),
        disposizione: ['#sf-col-a', '#sf-col-b'].map(s => [...document.querySelector(s).children].filter(e => e.dataset.riquadro).map(e => e.dataset.riquadro).join(',')).join(' | '),
        avviso: (document.querySelector('#sf-rq-avvisi').innerText || '').trim(),
        suUnaRiga: [...document.querySelectorAll('#sf-scelte .sf-v-scelta-parola')].every(x => x.getBoundingClientRect().height < 30),
        validaIntera: punti.every(([x, y]) => valida.contains(document.elementFromPoint(x, y))),
        validaSotto: Math.round(a.bottom), finestra: window.innerHeight,
      };
    });

    for (const [tema, T] of [['chiaro', 'Chiaro'], ['scuro', 'Scuro']]) {
      if (scelte.includes('giro')) {
        const E = '.gf-colonne > .sf-maniglia[data-colonna="elenco"]';
        const S = '.gf-colonne > .sf-maniglia[data-colonna="scheda"]';
        await apri('#/giro-fatture', { larghezza: 1536, altezza: 864, tema });
        await p.waitForSelector('.gf-pdf-cornice', { timeout: 20000 });
        await attesa(2000);
        await aiuto.riapriElenco(p);
        await attesa(300);
        const prima = await largo('.gf-colonna[data-colonna="elenco"]');
        for (const [s, dx] of [[S, -80], [E, 60]]) {
          const b = await centro(s);
          await p.mouse.move(b.x, b.y);
          await p.mouse.down();
          await p.mouse.move(b.x + dx, b.y, { steps: 6 });
          await p.mouse.up();
          await attesa(200);
        }
        const dopo = await largo('.gf-colonna[data-colonna="elenco"]');
        controlla(`Giro 1536 ${tema}: elenco aperto e allargato`, dopo > prima + 40 && prima > 200, `${prima} → ${dopo}`);
        await foto('GiroElencoRegolato1536', T);
        const m = await centro(S);
        await p.mouse.move(m.x, m.y);
        await attesa(300);
        controlla(`Giro 1536 ${tema}: la maniglia è sotto il mouse`, await p.$eval(S, x => x.matches(':hover')), '');
        await scatta('GiroManigliaColMouse1536', T);
        await scatta('GiroManigliaColMouseDaVicino', T, { clip: { x: Math.round(m.x - 160), y: Math.round(m.y - 120), width: 320, height: 240 } });
      }

      if (scelte.includes('home')) {
        await apri('#/home', { larghezza: 1366, altezza: 900, tema, barra: 420 });
        await p.waitForSelector('.area-scheda:not([hidden])', { timeout: 20000 });
        await attesa(1000);
        const h = await p.evaluate(() => ({
          barra: Math.round(document.querySelector('.barra-moduli').getBoundingClientRect().width),
          schede: [...document.querySelectorAll('.area-scheda:not([hidden])')].map(x => { const r = x.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)]; }),
        }));
        controlla(`Home 1366 ${tema}: barra a 420, una colonna al massimo 704`, h.barra === 420 && h.schede.length > 1 && h.schede.every(([x, w]) => x === h.schede[0][0] && w <= 704), JSON.stringify(h));
        await foto('HomeBarraLarga1366', T);
      }

      if (scelte.includes('valida')) {
        await apriScheda({ larghezza: 1280, altezza: 900, tema, barra: 420 });
        // Le finestre più basse si misurano soltanto: «Valida» deve vedersi anche lì, e la tavola non lo direbbe.
        for (const altezza of [720, 800, 900]) {
          await p.setViewportSize({ width: 1280, height: altezza });
          await attesa(500);
          const v = await statoScheda();
          controlla(`Stato fatture 1280 × ${altezza} ${tema}: scelte su una riga e «Valida» intera, senza scorrere`, v.suUnaRiga && v.validaIntera, JSON.stringify(v));
        }
        await foto('StatoFattureValida1280', T);
      }

      if (scelte.includes('righe')) {
        const riquadri = { riquadri: ['fattura', 'righe', 'pdf'], colonne: { a: ['fattura'], b: ['righe', 'pdf'] } };
        await apriScheda({ larghezza: 1536, altezza: 864, tema, riquadri });
        const entra = await statoScheda();
        controlla(`«Righe» sopra il PDF 1536 ${tema}, barra di partenza: la disposizione scelta c'è, senza avviso`, entra.disposizione === 'fattura | righe,pdf' && entra.avviso === '', JSON.stringify(entra));
        await foto('StatoFattureRigheSopraPdf1536', T);
        await p.$eval('#sf-col-b', x => { x.scrollTop = x.scrollHeight; });
        await foto('StatoFattureRigheSopraPdfScorsa1536', T);
        await apriScheda({ larghezza: 1536, altezza: 864, tema, barra: 420, riquadri });
        const non = await statoScheda();
        controlla(`«Righe» sopra il PDF 1536 ${tema}, barra a 420: disposizione di base e avviso`, non.barra === 420 && non.disposizione === 'fattura,righe | pdf' && AVVISO.test(non.avviso) && non.validaIntera, JSON.stringify(non));
        await foto('StatoFattureRigheAvviso1536', T);
      }
    }
  } finally {
    await browser.close().catch(() => {});
    if (banco) await banco.chiudi();
  }
  return guasti;
}
principale().then(guasti => process.exit(guasti ? 1 : 0), e => { console.error(e); process.exit(1); });
