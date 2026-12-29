// Collaudo 141 — Giro fatture: il foglio della fattura disegnato dall'app (Designer, 28/12/2026, punti 2, 3 e 4).
// Il componente che legge i PDF non c'è ancora: senza, l'app tiene il visore del browser. Qui le pagine le «disegna»
// il collaudo (tele con righe inventate) e si prova tutto ciò che sta intorno: la cornice del foglio, la riga dei
// comandi, l'attesa, il ripiego sul visore, il ridisegno che non sposta niente.
//
// Banco: creaBanco({ giroFatture: true }), archivio finto del giro (DATI INVENTATI).
//
// PREVISIONE, scritta prima di girarlo (col foglio non ancora collegato sono rossi 2–6; 1 verde):
//   1  senza chi disegna: il visore di oggi, nessun foglio;
//   2  una pagina: foglio bianco anche in scuro, largo quanto la colonna, senza bordo; niente «Pagina»; «Apri intera» e
//      «Scarica» alti 32; riaperto l'elenco il foglio è lo stesso;
//   3  sei pagine: «Pagina 1 di 6», in fondo «Pagina 6 di 6», 12 px e un filo; le frecce nel foglio non cambiano
//      fattura; a 2560 il foglio è largo 900 e centrato;
//   4  mentre disegna: foglio bianco con la frase; cambiata fattura, la risposta tarda non copre;
//   5  chi disegna sbaglia o non dà pagine: torna il visore;
//   6  dove si tocca, i comandi sono alti 56.
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const PORTA = aiuto.PORTA_APP + 78; // +78 app, +79 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));

module.exports = {
  nome: 'Giro fatture: il foglio disegnato dall\'app (senza il componente, con pagine finte)',

  async esegui({ browser, registro }) {
    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
    const base = banco.app.indirizzo;
    const aperti = [];
    try {
      // `come`: '' niente disegnatore; 'pagine'; 'lento'; 'errore'; 'vuoto'.
      const apriA = async (width, height, come, quante = 1, { tocco = false, tema = '' } = {}) => {
        const t = await aiuto.nuovoTelefono(browser, { viewport: { width, height }, isMobile: false, hasTouch: tocco });
        aperti.push(t);
        const p = t.pagina;
        await p.goto(`${base}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
        await p.waitForURL(/index\.html/, { timeout: 20000 });
        await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
        if (tema) await p.evaluate(x => window.temaApp.imposta(x), tema);
        if (come) {
          await p.evaluate(async ({ come, quante }) => {
            const m = await import('./core/foglio.js');
            window.disegni = 0;
            m.impostaDisegnatore(async () => {
              window.disegni += 1;
              if (come === 'errore') throw new Error('pagina di prova che non si disegna');
              if (come === 'vuoto') return [];
              if (come === 'lento') await new Promise(r => { window.lascia = window.lascia || []; window.lascia.push(r); });
              const n = window.disegni;
              return Array.from({ length: quante }, (_, i) => {
                const c = document.createElement('canvas');
                c.width = 794; c.height = 1123; c.dataset.disegno = String(n);
                const x = c.getContext('2d');
                x.fillStyle = '#fff'; x.fillRect(0, 0, 794, 1123);
                x.fillStyle = '#000'; x.font = '20px sans-serif'; x.fillText(`Pagina di prova ${i + 1}`, 40, 60);
                return c;
              });
            });
          }, { come, quante });
        }
        await p.evaluate(() => { location.hash = '#/giro-fatture'; });
        await p.waitForSelector('.gf-fattura', { timeout: 20000 });
        await attesa(1200);
        return t;
      };
      const stato = p => p.evaluate(() => {
        const col = document.querySelector('[data-colonna="pdf"]');
        const f = col.querySelector('.foglio');
        const r = e => e.getBoundingClientRect();
        return {
          visore: Boolean(col.querySelector('iframe')), foglio: Boolean(f), largo: f ? Math.round(r(f).width) : 0, colonna: Math.round(r(col).width),
          sinistra: f ? Math.round(r(f).left - r(col).left) : 0, bordo: getComputedStyle(col).borderTopWidth,
          bianco: f ? getComputedStyle(f.querySelector('.foglio-carta')).backgroundColor : '',
          conta: f?.querySelector('.foglio-conta')?.textContent || '', frase: f?.querySelector('.foglio-frase')?.textContent || '',
          comandi: f ? [...f.querySelectorAll('.foglio-comandi a')].map(a => ({ t: a.textContent, h: Math.round(r(a).height), su: Math.round(r(a).top), href: a.getAttribute('href').slice(0, 5), target: a.target, nome: a.getAttribute('download') })) : [],
          disegno: col.querySelector('canvas')?.dataset.disegno || '',
        };
      });

      registro.titolo('1 Senza chi disegna: il visore di oggi');
      const a = await apriA(1536, 864, '');
      const s1 = await stato(a.pagina);
      registro.controlla('il visore, nessun foglio', s1.visore && !s1.foglio, JSON.stringify(s1));

      registro.titolo('2 Una pagina, in scuro');
      const b = await apriA(1280, 960, 'pagine', 1, { tema: 'scuro' });
      const s2 = await stato(b.pagina);
      registro.dice('foglio', s2);
      registro.controlla('il foglio al posto del visore, largo quanto la colonna, senza bordo', s2.foglio && !s2.visore && s2.largo === s2.colonna && s2.bordo === '0px', `${s2.largo} su ${s2.colonna}, bordo ${s2.bordo}`);
      registro.controlla('bianco anche in scuro', s2.bianco === 'rgb(255, 255, 255)', s2.bianco);
      registro.controlla('una pagina: niente «Pagina»', s2.foglio && s2.conta === '', s2.conta);
      registro.controlla('«Apri intera» in una scheda nuova e «Scarica» col nome, alti 32',
        s2.comandi.length === 2 && s2.comandi[0].t === 'Apri intera' && s2.comandi[0].target === '_blank' && s2.comandi[1].t === 'Scarica' && /\.pdf$/.test(s2.comandi[1].nome || '') && s2.comandi.every(c => c.h === 32 && c.href === 'blob:'), JSON.stringify(s2.comandi));
      registro.controlla('i due comandi stanno sulla stessa riga, alla stessa altezza', s2.comandi.length === 2 && s2.comandi[0].su === s2.comandi[1].su, s2.comandi.map(c => c.su).join(' '));
      await b.pagina.evaluate(() => { const f = document.querySelector('.foglio'); if (f) f.dataset.segno = 'lo stesso'; });
      await aiuto.riapriElenco(b.pagina);
      await attesa(500);
      registro.controlla('un ridisegno (l\'elenco riaperto) non ridisegna il foglio', await b.pagina.$eval('.foglio', x => x.dataset.segno).catch(() => '') === 'lo stesso' && await b.pagina.evaluate(() => window.disegni) === 1);

      registro.titolo('3 Sei pagine');
      const c = await apriA(1536, 864, 'pagine', 6);
      const s3 = await stato(c.pagina);
      registro.controlla('«Pagina 1 di 6»', s3.conta === 'Pagina 1 di 6', s3.conta);
      const fra = await c.pagina.$$eval('.foglio-pagina', x => x.length < 2 ? null : { spazio: parseFloat(getComputedStyle(x[1]).marginTop), filo: getComputedStyle(x[1]).borderTopWidth }).catch(() => null);
      registro.controlla('12 px e un filo fra le pagine', fra && fra.spazio === 12 && fra.filo === '1px', JSON.stringify(fra));
      await c.pagina.evaluate(() => { const x = document.querySelector('.foglio-carta'); if (x) x.scrollTop = x.scrollHeight; });
      await attesa(300);
      registro.controlla('in fondo «Pagina 6 di 6»', (await stato(c.pagina)).conta === 'Pagina 6 di 6', (await stato(c.pagina)).conta);
      const prima = await c.pagina.$eval('.gf-fattura', x => x.dataset.chiave);
      await c.pagina.focus('.foglio-carta').catch(() => {});
      await c.pagina.keyboard.press('ArrowUp');
      await c.pagina.keyboard.press('ArrowDown');
      await c.pagina.keyboard.press('ArrowDown');
      await attesa(500);
      registro.controlla('le frecce dentro il foglio lo scorrono, non cambiano fattura', await c.pagina.$('.foglio-carta') !== null && await c.pagina.$eval('.gf-fattura', x => x.dataset.chiave) === prima);
      await c.pagina.setViewportSize({ width: 2560, height: 1200 });
      await attesa(400);
      const s3b = await stato(c.pagina);
      registro.controlla('a 2560 il foglio è largo 900 e centrato', s3b.largo === 900 && Math.abs(s3b.sinistra - (s3b.colonna - 900) / 2) <= 1, `${s3b.largo}, a ${s3b.sinistra} su ${s3b.colonna}`);

      registro.titolo('4 Mentre disegna, e una risposta tarda');
      const d = await apriA(1536, 864, 'lento');
      const s4 = await stato(d.pagina);
      registro.controlla('foglio bianco con «Carico la copia leggibile…»', s4.foglio && s4.frase === 'Carico la copia leggibile…' && !s4.visore && s4.bianco === 'rgb(255, 255, 255)', JSON.stringify(s4));
      await d.pagina.click('.gf-testa', { position: { x: 5, y: 5 } });
      await d.pagina.keyboard.press('ArrowDown');
      await d.pagina.waitForFunction(() => (window.lascia || []).length >= 2, null, { timeout: 10000 }).catch(() => {});
      await d.pagina.evaluate(async () => { const l = window.lascia || []; if (l[1]) l[1](); await new Promise(r => setTimeout(r, 300)); if (l[0]) l[0](); });
      await attesa(600);
      registro.controlla('resta il foglio della fattura aperta, non quello arrivato dopo', (await stato(d.pagina)).disegno === '2', (await stato(d.pagina)).disegno);

      registro.titolo('5 Se il disegno non riesce torna il visore');
      for (const come of ['errore', 'vuoto']) {
        const x = await apriA(1536, 864, come);
        const s = await stato(x.pagina);
        registro.controlla(`${come}: il visore, mai una colonna vuota`, s.visore && !s.foglio && await x.pagina.evaluate(() => window.disegni) === 1, JSON.stringify(s));
      }

      registro.titolo('6 Dove si tocca');
      const e = await apriA(1280, 960, 'pagine', 1, { tocco: true });
      const s6 = await stato(e.pagina);
      registro.controlla('comandi alti 56', s6.comandi.length === 2 && s6.comandi.every(k => k.h === 56), JSON.stringify(s6.comandi));
      for (const t of aperti) registro.controllaConsole(t.errori);
    } finally {
      for (const x of aperti) await x.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  },
};
