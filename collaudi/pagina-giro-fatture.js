// Una pagina del giro fatture col suo banco, per i collaudi 131 e 132: archivio finto (DATI INVENTATI), un banco nuovo per ogni parte.
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const attesa = ms => new Promise(r => setTimeout(r, ms));

function creaPagina({ browser, registro, porta }) {
  const conPagina = async (fai, { width = 1536, height = 864, hasTouch = false } = {}) => {
    const banco = await creaBanco({ porta, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
    let t = null;
    try {
      t = await aiuto.nuovoTelefono(browser, { viewport: { width, height }, isMobile: false, hasTouch });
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
        p, regole, chiaveDi, finoA, premi, stato, archivio: banco.archivioGiro,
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
        accese: () => p.$$eval('.gf-in-blocco:checked', x => x.map(y => y.value)),
        nomeDi: k => { const c = stato.coda.find(x => x.Chiave === k); return `${c.Fornitore} ${c.Numero}`; },
        riquadri: () => p.$$eval('.gf-rimaste', x => x.map(y => ({
          titolo: y.querySelector('strong').textContent, chiudi: y.querySelectorAll('.gf-chiudi-avviso').length, alto: Math.round(y.getBoundingClientRect().height),
          righe: [...y.querySelectorAll('li')].map(l => ({ motivo: l.dataset.motivo, testo: l.querySelector('span').textContent, riprova: l.querySelector('.gf-riprova') !== null })),
        }))),
        gruppo: async id => { await premi(`.gf-blocco-gruppo[data-gruppo="${id}"]`); await p.waitForSelector('#gf-conferma-blocco'); },
      });
    } catch (e) {
      registro.controlla('la parte arriva in fondo', false, String(e && e.message).split('\n').slice(0, 3).join(' '));
    } finally {
      if (t) await t.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  };
  const daAltri = (stato, chiave, resto) => ({ IdEvento: '00000000-0000-4000-8000-000000000131', IdGiro: stato.giri[0].IdGiro, Chiave: chiave, NumeroLinea: 0, Persona: 'Altra Persona', IdPersona: 'altra', Dispositivo: 'altro', ...resto });
  return { conPagina, daAltri };
}

// Dal 30/12/2026 «Mostra» e «Scadenza» stanno dietro «Altri filtri»: si aprono prima di usarli.
async function apriFiltri(p) {
  if (await p.$eval('#gf-altri-filtri', x => x.getAttribute('aria-expanded')) !== 'true') await p.click('#gf-altri-filtri');
}
const scegliFiltro = async (p, sel, valore) => { await apriFiltri(p); return p.selectOption(sel, valore); };
const scriviFiltro = async (p, sel, valore) => { if (sel !== '#gf-f-fornitore') await apriFiltri(p); return p.fill(sel, valore); };

// Lo stato di una riga dell'elenco, da passare a `$eval`/`$$eval` come testo: quello scritto o, se tace perché lo dice il
// gruppo («Da codificare», «Da autorizzare», 30/12/2026), quello del gruppo.
const STATO_RIGA = String.raw`(r => { const s = r.querySelector('.gf-stato'); return (s ? s.textContent : { 'da-codificare': 'Da codificare', 'da-autorizzare': 'Da autorizzare' }[r.dataset.stato] || '').replace(/[⟳\s]+/g, ' ').trim(); })`;

module.exports = { creaPagina, STATO_RIGA, apriFiltri, scegliFiltro, scriviFiltro };
