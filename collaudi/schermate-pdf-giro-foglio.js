// Tavole della fattura nel Giro fatture, «prima e dopo» (Designer, 28/12/2026).
// NON è un collaudo (il nome non comincia con due cifre). Si usa a mano:
//   NODE_PATH=…/collaudi/node_modules DESTINAZIONE=<cartella> ORA=<AAAAMMGGhhmm> PRIMA=<cartella> node collaudi/schermate-pdf-giro-foglio.js
// PRIMA = cartella con `index.js` e `giro-fatture.css` di 2afdd19 (git show), per fotografare l'app di oggi.
//
// DATI INVENTATI: la fattura è disegnata qui in HTML in formato A4, coi dati dell'archivio finto del giro, e
// fotografata dal browser. COSA È FINTO: il disegno delle pagine nel «dopo» (il componente che legge i PDF non c'è:
// il foglio riceve l'immagine fotografata). Cornice del foglio, comandi e colonne sono il codice vero dell'app.
// Il «prima» è l'app di 2afdd19 (colonne vere) col visore RIDISEGNATO sopra: il browser dei collaudi non lo mostra.
// Il confronto e le tavole «FinestraFrancesco» sono a 1.280 di finestra ritagliate sul contenuto: circa 1.030 px,
// come la sua schermata (la barra dei moduli ne prende il resto).
const fs = require('fs');
const path = require('path');
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const DESTINAZIONE = process.env.DESTINAZIONE;
const PRIMA = process.env.PRIMA;
if (!DESTINAZIONE || !PRIMA) { console.error('Mancano DESTINAZIONE e PRIMA.'); process.exit(1); }
const ORA = process.env.ORA;
if (!ORA) { console.error('Manca ORA (AAAAMMGGhhmm).'); process.exit(1); }
const PORTA = aiuto.PORTA_APP + 80; // +80 app, +81 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));
const euro = n => n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const data = s => String(s).slice(0, 10).split('-').reverse().join('/');

// La fattura inventata: foglio A4 a 96 punti (794 × 1123), margini di 10 mm, piede in fondo.
function paginaHtml({ c, righe, n, di, ultima }) {
  const riga = r => `<tr><td>${r.NumeroLinea}</td><td class="s">${r.Descrizione}</td><td>${r.Quantita ?? ''}</td><td>${r.UM || ''}</td><td class="d">${r.Quantita ? euro(r.Importo / r.Quantita) : ''}</td><td>22</td><td class="d">${euro(r.Importo)}</td></tr>`;
  return `<section class="a4">
    <div class="parti">
      <div><h3>FORNITORE</h3><b>${c.Fornitore}</b><br>Fornitore inventato per la prova<br>Via di Prova 1 - 00000 Esempio (EE)</div>
      <div><h3>CLIENTE</h3><b>Società di Prova</b><br>Cliente inventato per la prova<br>Via Esempio 2 - 00000 Esempio (EE)</div>
    </div>
    <table class="dati"><tr><th>TIPO</th><th>NUMERO</th><th>DATA</th><th>TOTALE DOCUMENTO</th></tr>
      <tr><td>Fattura TD01</td><td><b>${c.Numero}</b></td><td><b>${data(c.DataFattura)}</b></td><td class="d"><b>${euro(c.Totale)}</b></td></tr></table>
    <table class="righe"><thead><tr><th>N.</th><th>DESCRIZIONE</th><th>Q.TÀ</th><th>UM</th><th>PREZZO</th><th>IVA</th><th>IMPORTO</th></tr></thead><tbody>${righe.map(riga).join('')}</tbody></table>
    ${ultima ? `<div class="sotto">
      <table><tr><th>ALIQUOTA IVA</th><th>IMPONIBILE</th><th>IMPOSTA</th></tr><tr><td>22%</td><td class="d">${euro(c.Imponibile)}</td><td class="d">${euro(c.Totale - c.Imponibile)}</td></tr></table>
      <table class="tot"><tr><td>Imponibile</td><td class="d">${euro(c.Imponibile)}</td></tr><tr><td>IVA</td><td class="d">${euro(c.Totale - c.Imponibile)}</td></tr><tr><th>Totale documento</th><th class="d">${euro(c.Totale)}</th></tr><tr><th>Da pagare</th><th class="d">${euro(c.Totale)}</th></tr></table>
    </div>
    <table class="pag"><tr><th>PAGAMENTO</th><th>SCADENZA</th><th>IMPORTO</th></tr><tr><td>Bonifico</td><td>${data(c.Scadenza)}</td><td class="d">${euro(c.Totale)}</td></tr></table>
    <p class="nota">Documento di prova senza alcun valore: ogni dato è inventato.</p>` : ''}
    <footer><span>${c.Fornitore} · ${c.Numero} · ${data(c.DataFattura)}</span><span>pagina ${n} di ${di}</span></footer>
  </section>`;
}
const STILE = `@page{size:A4;margin:0} *{box-sizing:border-box;margin:0;padding:0} body{font:11px/1.35 Arial,sans-serif;color:#000;background:#fff}
  .a4{width:794px;height:1122px;padding:38px;position:relative;overflow:hidden;break-after:page} .parti{display:flex;border:1px solid #000}
  .parti div{flex:1;padding:6px 8px} .parti div+div{border-left:1px solid #000} h3{font-size:9px;color:#444;margin-bottom:2px}
  table{border-collapse:collapse;width:100%;margin-top:8px} th,td{border:1px solid #000;padding:2px 5px;text-align:center;vertical-align:top} th{font-size:9px;background:#eee}
  .righe td{border-width:0 1px} .righe tbody{border-bottom:1px solid #000} td.s{text-align:left} td.d,th.d{text-align:right}
  .sotto{display:flex;gap:8px;align-items:flex-start} .sotto .tot{width:300px;flex:none} .tot td,.tot th{text-align:left} .tot .d{text-align:right}
  .nota{margin-top:8px;font-size:9px;text-align:right;color:#444} footer{position:absolute;left:38px;right:38px;bottom:26px;display:flex;justify-content:space-between;font-size:9px;color:#333}`;
const documento = fogli => `<!doctype html><meta charset="utf-8"><style>${STILE}</style>${fogli.join('')}`;

// Le pagine della fattura: PNG a densità doppia.
async function disegnaFattura(browser, c, righe) {
  const PER_PAGINA = 40;
  const gruppi = [];
  for (let i = 0; i < righe.length; i += PER_PAGINA) gruppi.push(righe.slice(i, i + PER_PAGINA));
  const contesto = await browser.newContext({ viewport: { width: 794, height: 1122 }, deviceScaleFactor: 2 });
  const p = await contesto.newPage();
  await p.setContent(documento(gruppi.map((g, i) => paginaHtml({ c, righe: g, n: i + 1, di: gruppi.length, ultima: i === gruppi.length - 1 }))));
  const png = [];
  for (const s of await p.$$('.a4')) png.push((await s.screenshot()).toString('base64'));
  await contesto.close();
  return { png };
}

async function principale() {
  const { chromium } = require('playwright');
  const browser = await aiuto.apriBrowser();
  const registro = aiuto.creaRegistro('Tavole della fattura nel Giro fatture');
  const scritti = {};

  async function tavola(nome, { larghezza, altezza, tema, prima = false, molte = false, contenuto = false }) {
    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
    let contesto = null;
    try {
      const stato = banco.archivioGiro.stato;
      const c = stato.coda.find(x => x.Numero === '102/2026');
      let righe = stato.righe.filter(x => x.Chiave === c.Chiave);
      // Molte righe: la stessa fattura spezzata in 52 righe nel solo foglio, con lo stesso imponibile.
      if (molte) {
        const quota = Math.floor((c.Imponibile / 52) * 100) / 100;
        righe = Array.from({ length: 52 }, (_, i) => ({ NumeroLinea: i + 1, Descrizione: `Materiale di prova, voce ${i + 1}, consegnato al cantiere di prova`, Quantita: 1, UM: 'n', Importo: i < 51 ? quota : Math.round((c.Imponibile - quota * 51) * 100) / 100 }));
      }
      const fattura = await disegnaFattura(browser, c, righe);
      contesto = await browser.newContext({ viewport: { width: larghezza, height: altezza }, isMobile: false, hasTouch: false, serviceWorkers: 'block', locale: 'it-IT' });
      const p = await contesto.newPage();
      const errori = [];
      // Il service worker è spento (perché il «prima» legga i file di 2afdd19): l'app senza registrazione lo dice, e non conta.
      p.on('pageerror', e => { if (!/reading 'addEventListener'/.test(e.message)) errori.push(e.message); });
      if (prima) {
        for (const [file, tipo] of [['index.js', 'text/javascript'], ['giro-fatture.css', 'text/css']]) {
          await p.route(u => u.pathname.endsWith(`/modules/giro-fatture/${file}`), r => r.fulfill({ status: 200, contentType: `${tipo}; charset=utf-8`, body: fs.readFileSync(path.join(PRIMA, file)) }));
        }
      }
      await p.goto(`${banco.app.indirizzo}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
      await p.waitForURL(/index\.html/, { timeout: 20000 });
      await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
      await p.evaluate(x => window.temaApp.imposta(x), tema);
      if (!prima) {
        await p.evaluate(async pagine => {
          const m = await import('./core/foglio.js');
          m.impostaDisegnatore(async () => Promise.all(pagine.map(async b64 => {
            const i = new Image();
            i.alt = 'Fattura di prova';
            i.src = `data:image/png;base64,${b64}`;
            await i.decode();
            return i;
          })));
        }, fattura.png);
      }
      await p.evaluate(() => { location.hash = '#/giro-fatture'; });
      await p.waitForSelector('.gf-fattura', { timeout: 20000 });
      await p.waitForSelector(prima ? '.gf-pdf-cornice' : '.foglio-pagina img', { timeout: 20000 });
      await attesa(1200);
      // Il browser dei collaudi il visore dei PDF non lo mostra come Edge (in bianco, o ingrandito e tagliato): nel
      // «prima» sopra la cornice si ridisegna il visore com'è nella schermata di Francesco (barra di 56, foglio
      // intero adattato alla larghezza della colonna, fondo grigio). La colonna e la sua misura sono quelle vere.
      if (prima) {
        await p.evaluate(async b64 => {
          const r = document.querySelector('[data-colonna="pdf"]').getBoundingClientRect();
          const d = document.createElement('div');
          d.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:13px;overflow:hidden;background:#282828;z-index:50`;
          d.innerHTML = '<div style="height:56px;background:#3c3c3c;color:#fff;display:flex;justify-content:flex-end;align-items:center;gap:22px;padding-right:18px;font:18px sans-serif"><span>⤓</span><span>⎙</span><span>⋮</span></div>';
          const i = new Image();
          i.src = `data:image/png;base64,${b64}`;
          i.style.cssText = 'display:block;width:calc(100% - 6px);margin:0 auto';
          d.append(i);
          document.body.append(d);
          await i.decode();
        }, fattura.png[0]);
      }
      await p.mouse.move(0, 0);
      const misure = await p.evaluate(() => {
        const r = s => { const x = document.querySelector(s); return x ? x.getBoundingClientRect() : null; };
        const w = s => (r(s) ? Math.round(r(s).width) : 0);
        const vista = r('#vista');
        const img = document.querySelector('.foglio-pagina img');
        return {
          contenuto: Math.round(r('.gf-pagina').width), elenco: w('[data-colonna="elenco"]'), scheda: w('[data-colonna="scheda"]'), fattura: w('[data-colonna="pdf"]'),
          foglio: w('.foglio'), pagina: w('.foglio-pagina img'), ingrandimento: img ? Math.round((img.getBoundingClientRect().width / 794) * 100) : null,
          latiUguali: img ? Math.abs(img.getBoundingClientRect().height / img.getBoundingClientRect().width - 1122 / 794) < 0.01 : null,
          comandi: [...document.querySelectorAll('.foglio-comandi a')].map(a => Math.round(a.getBoundingClientRect().height)),
          conta: document.querySelector('.foglio-conta')?.textContent || '',
          diLato: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          ritaglio: { x: Math.round(vista.x), y: Math.round(vista.y), width: Math.round(vista.width), height: Math.round(vista.height) },
        };
      });
      const { ritaglio, ...numeri } = misure;
      const file = path.join(DESTINAZIONE, `AppTavolaFatturaGiro${nome}${ORA}Claude.png`);
      const png = await p.screenshot({ path: file, ...(contenuto ? { clip: ritaglio } : {}) });
      scritti[nome] = png;
      registro.dice(nome, numeri);
      registro.controlla(`${nome}: scritta, nessun errore di pagina`, fs.existsSync(file) && errori.length === 0, errori.join(' | '));
    } finally {
      if (contesto) await contesto.close().catch(() => {});
      await banco.chiudi();
    }
  }

  try {
    for (const prima of [true, false]) {
      const quando = prima ? 'Prima' : 'Dopo';
      await tavola(`${quando}1030Scuro`, { larghezza: 1030, altezza: 920, tema: 'scuro', prima });
      await tavola(`${quando}1536Chiaro`, { larghezza: 1536, altezza: 864, tema: 'chiaro', prima });
      await tavola(`${quando}FinestraFrancescoScuro`, { larghezza: 1280, altezza: 980, tema: 'scuro', prima, contenuto: true });
    }
    await tavola('DopoMolteRighe1536Chiaro', { larghezza: 1536, altezza: 864, tema: 'chiaro', molte: true });

    // Il confronto: prima e dopo affiancati, ciascuno alla sua grandezza.
    const a = scritti.PrimaFinestraFrancescoScuro;
    const b = scritti.DopoFinestraFrancescoScuro;
    const largo = a.readUInt32BE(16);
    const alto = a.readUInt32BE(20);
    const contesto = await browser.newContext({ viewport: { width: largo * 2 + 72, height: alto + 72 } });
    const p = await contesto.newPage();
    const lato = (titolo, png) => `<figure><figcaption>${titolo}</figcaption><img src="data:image/png;base64,${png.toString('base64')}" width="${largo}" height="${alto}"></figure>`;
    await p.setContent(`<!doctype html><meta charset="utf-8"><style>*{margin:0;padding:0}body{display:flex;gap:24px;padding:12px 24px;background:#fff;font:600 24px/48px Arial,sans-serif;color:#000}img{display:block}</style>
      ${lato('PRIMA: oggi (visore ridisegnato come nella tua schermata)', a)}${lato('DOPO: il foglio nell\'app (pagine disegnate per prova)', b)}`);
    const file = path.join(DESTINAZIONE, `AppTavolaFatturaGiroPrimaEDopo${ORA}Claude.png`);
    await p.screenshot({ path: file });
    registro.controlla('confronto scritto', fs.existsSync(file), path.basename(file));
    await contesto.close();
  } finally {
    await browser.close();
  }
  process.exit(registro.falliti ? 1 : 0);
}
principale().catch(e => { console.error(e); process.exit(1); });
