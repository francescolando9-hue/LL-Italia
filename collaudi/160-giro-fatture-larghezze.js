// Collaudo 160 — Giro fatture da PC: le tre colonne si regolano a mano (Francesco, 08/12 e 29/12/2026: «tutt'ora
// nessuna delle 3 colonne è modificabile in larghezza»). Due maniglie, fra elenco e scheda e fra scheda e fattura, lo
// stesso pezzo dello Stato fatture (core/larghezze.js).
//
// Banco: creaBanco({ giroFatture: true }), archivio finto del giro (DATI INVENTATI).
//
// PREVISIONE, scritta prima di girarlo (su cfde6fc è rosso: le maniglie non ci sono):
//   1  a 1920: due maniglie a vista a riposo, al centro degli stacchi; colonne 296 e 560; dal 29/12/2026 (Designer,
//      17:48; su 868e181 è rosso) la presa è una capsula 40 × 16 su app-scheda, bordo app-bordo-campo, puntini
//      app-testo-2; col mouse sopra bordo e puntini app-bordo-azione; il suggerimento al passaggio;
//   2  elenco +80: 376 e scheda ferma a 560; scheda −100: 460 ed elenco fermo; la fattura prende il resto;
//      durante il trascinamento la cornice del PDF non prende il mouse; un clic senza muovere non ricorda niente;
//      i tre pulsanti della decisione su una riga a 560; a 460 il principale da solo sopra e gli altri due sotto,
//      sulla stessa riga (su 868e181 è rosso: sotto c'è solo «Rinvia»);
//   3  minimi: elenco 230, scheda 320, fattura 286; niente esce di lato;
//   4  ricaricata la pagina le misure tornano; nel browser ci sono solo numeri;
//   5  a 1536 la striscia resta 56 e la sua maniglia non c'è, l'altra sì; riaperto l'elenco, la sua misura torna;
//   6  misure larghe scelte a 1920 e finestra a 1280, 1100 e 1030: niente esce di lato, scheda ≥ 320; tornati a 1920
//      tornano anche loro;
//   7  doppio clic e Home riportano 296 e 560; le frecce muovono di 16;
//   8  sotto i 1.024 px nessuna maniglia a vista.
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const PORTA = aiuto.PORTA_APP + 84; // +84 app, +85 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));
const E = '.gf-colonne > .sf-maniglia[data-colonna="elenco"]';
const S = '.gf-colonne > .sf-maniglia[data-colonna="scheda"]';

module.exports = {
  nome: 'Giro fatture da PC: le tre colonne si allargano trascinando due maniglie',

  async esegui({ browser, registro }) {
    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
    const base = banco.app.indirizzo;
    const t = await aiuto.nuovoTelefono(browser, { viewport: { width: 1920, height: 1080 }, isMobile: false, hasTouch: false });
    const p = t.pagina;
    try {
      const apri = async () => {
        await p.goto(`${base}/index.html#/giro-fatture`);
        await p.reload();
        await p.waitForSelector('.gf-fattura', { timeout: 20000 });
        await attesa(500);
      };
      const finestra = async (width, height) => { await p.setViewportSize({ width, height }); await attesa(400); };
      const misure = () => p.evaluate(() => {
        const r = k => document.querySelector(`[data-colonna="${k}"].gf-colonna`).getBoundingClientRect();
        const c = document.querySelector('.gf-colonne').getBoundingClientRect();
        const scheda = document.querySelector('.gf-colonna[data-colonna="scheda"]');
        return {
          elenco: Math.round(r('elenco').width), scheda: Math.round(r('scheda').width), pdf: Math.round(r('pdf').width),
          fuori: Math.max(Math.round(r('pdf').right - c.right), document.documentElement.scrollWidth - document.documentElement.clientWidth,
            document.querySelector('#vista').scrollWidth - document.querySelector('#vista').clientWidth),
          schedaDiLato: scheda.scrollWidth - scheda.clientWidth,
          pulsantiFuori: [...scheda.querySelectorAll('.gf-scelte .btn')].filter(b => b.getBoundingClientRect().right > scheda.getBoundingClientRect().right + 0.5).length,
        };
      });
      const dentro = m => m.fuori <= 0 && m.schedaDiLato <= 0 && m.pulsantiFuori === 0;
      const vista = s => p.$eval(s, x => x.getClientRects().length > 0).catch(() => false);
      const centro = s => p.$eval(s, x => { const r = x.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }).catch(() => ({ x: 1, y: 1 }));
      const trascina = async (s, dx, durante = null) => {
        const b = await centro(s);
        await p.mouse.move(b.x, b.y);
        await p.mouse.down();
        await p.mouse.move(b.x + dx / 2, b.y, { steps: 5 });
        const visto = durante ? await durante() : null;
        await p.mouse.move(b.x + dx, b.y, { steps: 5 });
        await p.mouse.up();
        await attesa(200);
        return visto;
      };
      const doppio = async s => { const b = await centro(s); await p.mouse.dblclick(b.x, b.y); await attesa(200); };
      const ricordo = () => p.evaluate(() => localStorage.getItem('llitalia.larghezze') || '');

      await p.goto(`${base}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
      await p.waitForURL(/index\.html/, { timeout: 20000 });
      await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
      await apri();

      registro.titolo('1 A 1920, senza misure ricordate');
      const m1 = await misure();
      registro.dice('misure', m1);
      registro.controlla('colonne di sempre: 296 e 560', m1.elenco === 296 && m1.scheda === 560 && dentro(m1), JSON.stringify(m1));
      registro.controlla('due maniglie a vista', await vista(E) && await vista(S) && (await p.$$('.gf-colonne > .sf-maniglia')).length === 2);
      await p.mouse.move(5, 5);
      await attesa(150);
      const posto = await p.evaluate(ss => ss.map(([s, a, b]) => {
        const m = document.querySelector(s);
        if (!m) return null;
        const r = x => document.querySelector(`.gf-colonna[data-colonna="${x}"]`).getBoundingClientRect();
        const q = m.getBoundingClientRect();
        const punto = m.querySelector('.sf-maniglia-punti i');
        const presa = m.querySelector('.sf-maniglia-punti');
        const c = presa.getBoundingClientRect();
        return { scarto: Math.round((q.left + q.right) / 2 - (r(a).right + r(b).left) / 2), presa: `${Math.round(c.height)}x${Math.round(c.width)}`,
          fondo: getComputedStyle(presa).backgroundColor, bordo: getComputedStyle(presa).borderTopColor,
          colore: getComputedStyle(punto).backgroundColor, cursore: getComputedStyle(m).cursor, frase: m.title };
      }), [[E, 'elenco', 'scheda'], [S, 'scheda', 'pdf']]);
      const tinte = await p.evaluate(() => Object.fromEntries(['app-scheda', 'app-bordo-campo', 'app-testo-2', 'app-bordo-azione'].map(n => {
        const x = document.createElement('i');
        x.style.color = `var(--${n})`;
        document.body.append(x);
        const c = getComputedStyle(x).color;
        x.remove();
        return [n, c];
      })));
      registro.controlla('a riposo la presa 40 × 16, a metà dello stacco, cursore ↔', posto.every(x => x && Math.abs(x.scarto) <= 1 && x.presa === '40x16' && x.cursore === 'col-resize'), JSON.stringify(posto));
      registro.controlla('la presa coi colori del Designer', posto.every(x => x && x.fondo === tinte['app-scheda'] && x.bordo === tinte['app-bordo-campo'] && x.colore === tinte['app-testo-2']), `${JSON.stringify(posto)} ${JSON.stringify(tinte)}`);
      registro.controlla('la frase al passaggio', posto.every(x => x && x.frase === 'Trascina per cambiare la larghezza. Doppio clic: misura di partenza.'), JSON.stringify(posto));
      const sopra = await centro(E);
      await p.mouse.move(sopra.x, sopra.y);
      await attesa(150);
      const accesa = await p.$eval(E, m => ({ bordo: getComputedStyle(m.querySelector('.sf-maniglia-punti')).borderTopColor, punto: getComputedStyle(m.querySelector('.sf-maniglia-punti i')).backgroundColor }));
      registro.controlla('col mouse sopra bordo e puntini in app-bordo-azione', accesa.bordo === tinte['app-bordo-azione'] && accesa.punto === tinte['app-bordo-azione'], JSON.stringify(accesa));
      const righePulsanti = () => p.evaluate(() => {
        const righe = new Map();
        for (const b of document.querySelectorAll('.gf-scelte-riga .btn')) {
          const y = Math.round(b.getBoundingClientRect().top);
          righe.set(y, [...(righe.get(y) || []), b.classList.contains('btn-primario') ? 'principale' : b.id]);
        }
        return [...righe.entries()].sort((a, b) => a[0] - b[0]).map(x => x[1].join('+')).join(' | ');
      });
      const largaDecisione = await righePulsanti();
      registro.controlla('scheda a 560: i tre pulsanti su una riga', largaDecisione === 'principale+gf-no+gf-rinvia', largaDecisione);

      registro.titolo('2 Si trascinano');
      const c0 = await centro(E);
      await p.mouse.click(c0.x, c0.y);
      await attesa(150);
      registro.controlla('le maniglie ci sono e un clic senza muoverle non ricorda niente', await vista(E) && (await ricordo()) === '', await ricordo());
      await trascina(E, 80);
      const m2 = await misure();
      registro.controlla('elenco +80: 376, scheda ferma a 560', Math.abs(m2.elenco - 376) <= 2 && m2.scheda === 560 && dentro(m2), JSON.stringify(m2));
      const cornice = await trascina(S, -100, () => p.evaluate(() => { const i = document.querySelector('.gf-colonna[data-colonna="pdf"] iframe'); return i ? getComputedStyle(i).pointerEvents : 'manca'; }));
      const m2b = await misure();
      registro.controlla('scheda −100: 460, elenco fermo, la fattura prende i 100', Math.abs(m2b.scheda - 460) <= 2 && m2b.elenco === m2.elenco && Math.abs(m2b.pdf - m2.pdf - 100) <= 2 && dentro(m2b), JSON.stringify(m2b));
      const strettaDecisione = await righePulsanti();
      registro.controlla('scheda a 460: il principale da solo sopra, gli altri due sotto', strettaDecisione === 'principale | gf-no+gf-rinvia', strettaDecisione);
      registro.controlla('durante il trascinamento la cornice del PDF non prende il mouse', cornice === 'none', String(cornice));
      registro.controlla('lasciata la maniglia, la cornice lo riprende', await p.evaluate(() => { const i = document.querySelector('.gf-colonna[data-colonna="pdf"] iframe'); return Boolean(i) && getComputedStyle(i).pointerEvents !== 'none' && !document.documentElement.classList.contains('sf-trascina'); }));

      registro.titolo('3 I minimi');
      await trascina(E, -900);
      const m3 = await misure();
      registro.controlla('elenco mai sotto 230', m3.elenco === 230 && dentro(m3), JSON.stringify(m3));
      await trascina(S, -900);
      const m3b = await misure();
      registro.controlla('scheda mai sotto 320, i pulsanti ci stanno', m3b.scheda === 320 && dentro(m3b), JSON.stringify(m3b));
      await trascina(S, 1600);
      const m3c = await misure();
      registro.controlla('fattura mai sotto 286, niente di lato', m3c.pdf >= 286 && m3c.pdf <= 288 && m3c.elenco === 230 && dentro(m3c), JSON.stringify(m3c));
      await trascina(E, 1600);
      const m3d = await misure();
      registro.controlla('elenco al massimo: scheda 320 e fattura 286 restano', m3d.scheda === 320 && m3d.pdf >= 286 && m3d.pdf <= 288 && m3d.elenco > 700 && dentro(m3d), JSON.stringify(m3d));
      await doppio(E);
      await doppio(S);

      registro.titolo('4 Ricordate dopo il ricaricamento');
      await trascina(E, 104);
      await trascina(S, 140);
      const lasciate = await misure();
      await apri();
      const m4 = await misure();
      registro.controlla('tornano le stesse (400 e 700)', Math.abs(m4.elenco - 400) <= 2 && Math.abs(m4.scheda - 700) <= 2 && m4.elenco === lasciate.elenco && m4.scheda === lasciate.scheda, `${JSON.stringify(lasciate)} → ${JSON.stringify(m4)}`);
      registro.controlla('nel browser solo misure', /^\{"giro-fatture":\{"elenco":\d+,"scheda":\d+\}\}$/.test(await ricordo()), await ricordo());

      registro.titolo('5 A 1536, la striscia');
      await finestra(1536, 864);
      await apri();
      const m5 = await misure();
      registro.controlla('striscia 56, la sua maniglia non c\'è, l\'altra sì', m5.elenco === 56 && !(await vista(E)) && await vista(S) && dentro(m5), JSON.stringify(m5));
      registro.controlla('scheda 700 anche con la striscia', Math.abs(m5.scheda - 700) <= 2, JSON.stringify(m5));
      await trascina(S, -60);
      registro.controlla('con la striscia la scheda si regola', Math.abs((await misure()).scheda - 640) <= 2 && (await misure()).elenco === 56, JSON.stringify(await misure()));
      await aiuto.riapriElenco(p);
      await attesa(300);
      const m5b = await misure();
      registro.controlla('riaperto: elenco 400 e la sua maniglia, tutto dentro, fattura ≥ 286', Math.abs(m5b.elenco - 400) <= 2 && await vista(E) && m5b.pdf >= 286 && dentro(m5b), JSON.stringify(m5b));
      const altra = await p.$$eval('.gf-riga:not(.gf-scelta)', x => (x.find(y => y.getClientRects().length > 0) || { dataset: {} }).dataset.chiave);
      await p.click(`.gf-riga[data-chiave="${altra}"]`, { timeout: 3000 }).catch(() => {});
      await attesa(700);
      registro.controlla('toccata una fattura, di nuovo striscia 56 e scheda 640', (await misure()).elenco === 56 && Math.abs((await misure()).scheda - 640) <= 2, JSON.stringify(await misure()));

      registro.titolo('6 Misure larghe su uno schermo stretto');
      await finestra(1920, 1080);
      await trascina(E, 200);
      await trascina(S, 60);
      const larghe = await misure();
      registro.controlla('a 1920 sono larghe davvero', larghe.elenco >= 590 && larghe.scheda >= 660, JSON.stringify(larghe));
      for (const [l, a] of [[1536, 864], [1366, 768], [1280, 960], [1100, 900], [1030, 900]]) {
        await finestra(l, a);
        const chiuso = await misure();
        registro.controlla(`a ${l} con la striscia: niente di lato, scheda ≥ 320, fattura ≥ 286`, chiuso.elenco === 56 && chiuso.scheda >= 320 && chiuso.pdf >= 286 && dentro(chiuso), JSON.stringify(chiuso));
        await aiuto.riapriElenco(p);
        await attesa(300);
        const aperto = await misure();
        // Sotto i 1.150 px circa i tre minimi insieme non ci stanno: cede la fattura, come già oggi.
        const minimaFattura = l >= 1280 ? 286 : 140;
        registro.controlla(`a ${l} con l'elenco aperto: elenco ≥ 230, scheda ≥ 320, fattura ≥ ${minimaFattura}, niente di lato`, aperto.elenco >= 230 && aperto.scheda >= 320 && aperto.pdf >= minimaFattura && dentro(aperto), JSON.stringify(aperto));
        await p.click('.gf-riga.gf-scelta').catch(() => {});
        await attesa(300);
      }
      await finestra(1920, 1080);
      const tornate = await misure();
      registro.controlla('di nuovo a 1920 tornano quelle scelte', tornate.elenco === larghe.elenco && tornate.scheda === larghe.scheda, `${JSON.stringify(larghe)} → ${JSON.stringify(tornate)}`);

      registro.titolo('7 Doppio clic, Home, frecce');
      await doppio(E);
      const m7 = await misure();
      registro.controlla('doppio clic: elenco 296, scheda come scelta', m7.elenco === 296 && m7.scheda === larghe.scheda, JSON.stringify(m7));
      await p.focus(S).catch(() => {});
      await p.keyboard.press('Home');
      await attesa(200);
      const m7b = await misure();
      registro.controlla('Home: scheda 560', m7b.scheda === 560 && m7b.elenco === 296, JSON.stringify(m7b));
      registro.controlla('nessuna misura resta ricordata', /^\{"giro-fatture":\{\}\}$/.test(await ricordo()), await ricordo());
      await p.keyboard.press('ArrowRight');
      await p.keyboard.press('ArrowRight');
      await p.keyboard.press('ArrowLeft');
      await attesa(200);
      registro.controlla('due frecce a destra e una a sinistra: 576', (await misure()).scheda === 576, JSON.stringify(await misure()));
      await p.keyboard.press('Home');

      registro.titolo('8 Al telefono');
      await finestra(390, 844);
      await p.reload();
      await p.waitForSelector('.gf-telefono', { timeout: 20000 });
      await attesa(300);
      registro.controlla('nessuna maniglia', (await p.$$('.sf-maniglia')).filter(Boolean).length === 0 || !(await p.$$eval('.sf-maniglia', x => x.some(y => y.getClientRects().length > 0))));
      registro.controllaConsole(t.errori);
    } finally {
      await t.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  },
};
