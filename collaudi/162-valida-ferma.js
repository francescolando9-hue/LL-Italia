// Collaudo 162 — Stato fatture da PC: «La tua validazione» ferma in fondo alla colonna, 12 px sotto la testata, e la
// frase dell'avviso quando la causa è la barra (Designer, 29/12/2026 19:38).
//
// Banco: creaBanco({ righeFattura }), tre righe leggibili per fattura, e trenta. DATI INVENTATI.
//
// PREVISIONE, scritta prima di girarlo (su 4e849db sono rossi 1, 2, 3 e la frase nuova del 6):
//   1  alle nove finestre, con la barra di partenza e al massimo, senza scorrere: 12 px fra la testata e ciò che segue,
//      «Valida» intera, almeno 24 px sopra il bordo della finestra;
//   2  scorrendo una fattura con trenta righe la validazione resta ferma finché passano le righe; l'ultima riga si legge
//      intera sopra di lei, e in fondo si arriva alle fatture precedenti; nessun riquadro si schiaccia;
//   3  «Gira a…» si raggiunge con la rotella a 1.280 × 720 e apre il pannello; col pannello aperto «Valida» si vede;
//   4  «Disponi la pagina»: i riquadri si prendono, «Righe» va sopra il PDF, «Fatto» la salva; si torna alla base;
//   5  «Righe» sopra il PDF: scorrendo si arriva al PDF, alto almeno 480, e la validazione non lo copre;
//   6  la disposizione entrerebbe con la barra di partenza → «Con la barra così larga…»; non entrerebbe nemmeno così →
//      la frase di prima; la misura della barra ricordata e a video non cambia.
//   7  dentro «Disponi la pagina» la maniglia fra scheda e PDF non si vede, non si tira e non prende il fuoco; quella
//      della barra resta; torna, e tira, con «Annulla» e con «Fatto» (Designer, 30/12/2026; su ccbdde6 è rosso il primo
//      controllo del momento, tutte e due le volte).
const { creaBanco } = require('./banco-usabilita');
const { FORNITORI } = require('./banco-dati');
const aiuto = require('./aiuto');

const PORTA = aiuto.PORTA_APP + 92; // +92 app, +93 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));
const CHIAVE_RQ = 'llitalia.riquadri.stato-fatture.scheda.1024-1619';
const SOPRA_PDF = { riquadri: ['fattura', 'righe', 'pdf'], colonne: { a: ['fattura'], b: ['righe', 'pdf'] } };
const FATTURA_A_DESTRA = { riquadri: ['fattura', 'righe', 'pdf'], colonne: { a: ['righe'], b: ['fattura', 'pdf'] } };
const FINESTRE = [[1280, 720], [1280, 768], [1366, 768], [1536, 730], [1280, 800], [1280, 864], [1536, 864], [1280, 900], [1920, 940]];

module.exports = {
  nome: 'Stato fatture da PC: «Valida» ferma in fondo alla colonna a ogni finestra',

  async esegui({ browser, registro }) {
    for (const blocchi of [1, 10]) {
      const banco = await creaBanco({ porta: PORTA, prova: true, righeFattura: blocchi });
      const base = banco.app.indirizzo;
      const t = await aiuto.nuovoTelefono(browser, { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false });
      const p = t.pagina;
      try {
        const apri = async (larghezza, altezza, { barra = null, riquadri = null } = {}) => {
          await p.setViewportSize({ width: larghezza, height: altezza });
          await p.evaluate(([b, k, r]) => {
            if (b) localStorage.setItem('llitalia.larghezze', JSON.stringify({ barra: { moduli: b } }));
            else localStorage.removeItem('llitalia.larghezze');
            if (r) localStorage.setItem(k, JSON.stringify(r));
            else localStorage.removeItem(k);
          }, [barra, CHIAVE_RQ, riquadri]);
          await p.goto(`${base}/index.html#/stato-fatture`);
          await p.reload();
          await p.waitForSelector('#sf-fornitore', { timeout: 20000 });
          await p.fill('#sf-fornitore', FORNITORI[0]);
          await p.click('#sf-cerca');
          await p.click('#sf-elenco .sf-apri-scheda', { timeout: 20000 });
          await p.waitForSelector('#sf-valida-invia', { timeout: 20000 });
          await p.waitForSelector('#sf-righe-fattura .sf-r-riga', { state: 'attached', timeout: 20000 });
          await attesa(500);
        };
        const misura = () => p.evaluate(() => {
          const r = s => { const x = document.querySelector(s); return x ? x.getBoundingClientRect() : null; };
          const testa = document.querySelector('.sf-v-pc > .testa-pagina');
          const fondoTesta = Math.max(testa.getBoundingClientRect().bottom, ...[...testa.children].map(x => x.getBoundingClientRect().bottom));
          const avviso = r('#sf-rq-avvisi .avviso');
          const valida = document.querySelector('#sf-valida-invia');
          const v = valida.getBoundingClientRect();
          const punti = [[v.left + 20, v.top + 2], [v.right - 20, v.top + 2], [v.left + 20, v.bottom - 2], [v.right - 20, v.bottom - 2]];
          const col = valida.closest('.sf-rq-colonna');
          return {
            spazio: Math.round((avviso ? avviso.top : r('#sf-colonne').top) - fondoTesta), barra: Math.round(r('.barra-moduli').width),
            intera: punti.every(([x, y]) => valida.contains(document.elementFromPoint(x, y))), sotto: Math.round(window.innerHeight - v.bottom),
            scorso: Math.round(col.scrollTop), scorribile: col.scrollHeight - col.clientHeight, scheda: Math.round(r('#sf-valida-scheda').top),
            disposizione: ['#sf-col-a', '#sf-col-b'].map(s => [...document.querySelector(s).children].filter(e => e.dataset.riquadro).map(e => e.dataset.riquadro).join(',')).join(' | '),
            avviso: (document.querySelector('#sf-rq-avvisi').innerText || '').trim(),
            schiacciati: [...document.querySelectorAll('#sf-righe-posto > *')].filter(x => x.scrollHeight > x.clientHeight + 2).map(x => x.id || x.className),
          };
        });
        const rotella = async (sel, dy) => {
          const c = await p.$eval(sel, x => { const q = x.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + 40 }; });
          await p.mouse.move(c.x, c.y);
          await p.mouse.wheel(0, dy);
          await attesa(200);
        };

        await p.goto(`${base}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
        await p.waitForURL(/index\.html/, { timeout: 20000 });
        await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });

        registro.titolo(`1 Le finestre, con ${blocchi * 3} righe`);
        for (const barra of [null, 420]) {
          await apri(1536, 864, { barra });
          for (const [w, h] of FINESTRE) {
            await p.setViewportSize({ width: w, height: h });
            await attesa(350);
            const m = await misura();
            registro.controlla(`${w} × ${h}, barra ${barra || 'di partenza'}: 12 px sotto la testata, «Valida» intera senza scorrere`,
              m.spazio === 12 && m.intera && m.sotto >= 24 && m.scorso === 0 && m.schiacciati.length === 0, JSON.stringify(m));
          }
        }

        registro.titolo('2 Scorrendo');
        await apri(1536, 730);
        const ferma = await misura();
        const viste = [];
        let ultimaIntera = false;
        for (let i = 0; i < 80; i++) {
          const s = await p.evaluate(() => {
            const righe = [...document.querySelectorAll('#sf-righe-fattura .sf-r-riga')].filter(x => x.getClientRects().length);
            const u = righe[righe.length - 1].getBoundingClientRect();
            const v = document.querySelector('#sf-valida-scheda').getBoundingClientRect();
            return { ultima: Math.round(u.bottom), alta: Math.round(u.top), v: Math.round(v.top), colonna: Math.round(document.querySelector('#sf-col-a').getBoundingClientRect().top) };
          });
          if (s.ultima <= s.v + 1 && s.alta >= s.colonna) ultimaIntera = true;
          if (s.ultima > s.v) viste.push(s.v);
          const prima = await p.$eval('#sf-col-a', x => x.scrollTop);
          await rotella('#sf-col-a', 60);
          if ((await p.$eval('#sf-col-a', x => x.scrollTop)) === prima) break;
        }
        registro.controlla('finché passano le righe la validazione non si muove', viste.length >= (blocchi > 1 ? 5 : 1) && viste.every(y => Math.abs(y - ferma.scheda) <= 1), `${ferma.scheda}: ${[...new Set(viste)].join(',')} in ${viste.length} passi`);
        registro.controlla('l’ultima riga si legge intera sopra la validazione', ultimaIntera);
        const fine = await p.evaluate(() => {
          const c = document.querySelector('#sf-col-a').getBoundingClientRect();
          const f = document.querySelector('#sf-righe-posto').lastElementChild.getBoundingClientRect();
          return { id: document.querySelector('#sf-righe-posto').lastElementChild.id, sotto: Math.round(f.bottom), colonna: Math.round(c.bottom) };
        });
        registro.controlla('in fondo si arriva alle fatture precedenti, intere', fine.sotto <= fine.colonna + 1, JSON.stringify(fine));

        registro.titolo('3 «Gira a…»');
        await apri(1280, 720);
        const libero = () => p.evaluate(() => { const b = document.querySelector('#sf-gira-apri'); const q = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(q.left + q.width / 2, q.top + 3)) && b.contains(document.elementFromPoint(q.left + q.width / 2, q.bottom - 3)); });
        let passi = 0;
        while (!(await libero()) && passi < 20) { await rotella('#sf-col-a', 40); passi += 1; }
        registro.controlla('a 1.280 × 720 si raggiunge con la rotella', await libero(), `${passi} passi da 40`);
        const dove = await p.$eval('#sf-gira-apri', b => { const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
        await p.mouse.click(...dove);
        await p.waitForSelector('.sf-v-pannello', { timeout: 10000 });
        await attesa(400);
        const colPannello = await p.evaluate(() => {
          const v = document.querySelector('#sf-valida-invia').getBoundingClientRect();
          const a = document.querySelector('.sf-v-pannello').getBoundingClientRect();
          return { valida: [Math.round(v.left), Math.round(v.right)], pannello: Math.round(a.left), sotto: Math.round(window.innerHeight - v.bottom) };
        });
        registro.controlla('il pannello si apre e non taglia «Valida»', colPannello.valida[1] <= colPannello.pannello && colPannello.sotto >= 24, JSON.stringify(colPannello));

        registro.titolo('4 «Disponi la pagina»');
        await apri(1536, 864);
        const trascina = async (id, dove2) => {
          const m = await p.locator(`.rq-maniglia[data-per="${id}"]`).boundingBox();
          const b = await p.locator(dove2).boundingBox();
          await p.mouse.move(m.x + 40, m.y + 20);
          await p.mouse.down();
          await p.mouse.move(b.x + 100, b.y + 30, { steps: 8 });
          await p.mouse.up();
          await attesa(250);
        };
        await p.click('#rq-disponi');
        const scatole = await p.$$eval('.rq', x => x.map(e => Math.round(e.getBoundingClientRect().height)));
        registro.controlla('nel momento i tre riquadri hanno una scatola da prendere', scatole.length === 3 && scatole.every(h => h > 50), scatole.join(', '));
        // Con tante righe la maniglia sta più giù: ci si arriva.
        await p.locator('.rq-maniglia[data-per="righe"]').scrollIntoViewIfNeeded();
        await trascina('righe', '#sf-col-b');
        await p.click('#rq-fatto');
        await attesa(400);
        const sopra = await misura();
        registro.controlla('«Righe» trascinata sopra il PDF e «Fatto»: resta lì, «Valida» intera', sopra.disposizione === 'fattura | righe,pdf' && sopra.intera && sopra.sotto >= 24 && sopra.avviso === '', JSON.stringify(sopra));

        registro.titolo('5 «Righe» sopra il PDF');
        for (let i = 0; i < 60; i++) {
          const prima = await p.$eval('#sf-col-b', x => x.scrollTop);
          await p.$eval('#sf-col-b', x => { x.scrollTop += 200; });
          if ((await p.$eval('#sf-col-b', x => x.scrollTop)) === prima) break;
        }
        await attesa(300);
        const pdf = await p.evaluate(() => {
          const q = document.querySelector('#sf-rq-pdf').getBoundingClientRect();
          const v = document.querySelector('#sf-valida-scheda').getBoundingClientRect();
          return { alto: Math.round(q.height), su: Math.round(q.top), giu: Math.round(q.bottom), valida: Math.round(v.bottom), colonna: Math.round(document.querySelector('#sf-col-b').getBoundingClientRect().bottom) };
        });
        registro.controlla('scorrendo si arriva al PDF, alto almeno 480, e la validazione non lo copre', pdf.alto >= 480 && pdf.valida <= pdf.su && pdf.giu <= pdf.colonna + 1, JSON.stringify(pdf));
        await p.click('#rq-disponi');
        await p.click('#rq-base');
        await p.click('#rq-fatto');
        await attesa(400);
        const tornata = await misura();
        registro.controlla('«Disposizione di base» e «Fatto»: di nuovo ferma in fondo alla colonna di sinistra', tornata.disposizione === 'fattura,righe | pdf' && tornata.intera && tornata.sotto >= 24, JSON.stringify(tornata));

        if (blocchi === 1) {
          registro.titolo('6 La frase');
          const larghezze = () => p.evaluate(() => `${localStorage.getItem('llitalia.larghezze')} · ${document.documentElement.style.getPropertyValue('--larg-barra')}`);
          await apri(1536, 864, { barra: 420, riquadri: SOPRA_PDF });
          const barraLarga = await misura();
          const ricordo = await larghezze();
          registro.controlla('a 1.536 con la barra a 420: base, e la frase dice di stringere la barra', barraLarga.disposizione === 'fattura,righe | pdf' && barraLarga.spazio === 12 && barraLarga.intera
            && barraLarga.avviso === 'Con la barra così larga la tua disposizione non entra: stringila e torna.', JSON.stringify(barraLarga));
          registro.controlla('la barra resta a 420, ricordata e a video', ricordo === '{"barra":{"moduli":420}} · 420px' && barraLarga.barra === 420, ricordo);
          for (const barra of [null, 420]) {
            await apri(1280, 800, { barra, riquadri: FATTURA_A_DESTRA });
            const stretta = await misura();
            registro.controlla(`a 1.280 con «Fattura» a destra, barra ${barra || 'di partenza'}: non entra nemmeno con la barra di partenza, la frase di prima`,
              stretta.disposizione === 'fattura,righe | pdf' && stretta.avviso === 'La tua disposizione non entra: c’è quella di base.', JSON.stringify(stretta));
          }

          registro.titolo('7 La maniglia delle larghezze sta ferma dentro il momento');
          await apri(1536, 864);
          const MANIGLIA = '#sf-colonne > .sf-maniglia';
          const stato = () => p.evaluate(sel => {
            const m = document.querySelector(sel);
            const barra = document.querySelector('.barra-maniglia');
            const col = document.querySelector('#sf-col-a').getBoundingClientRect();
            return {
              vista: m.getClientRects().length > 0, x: Math.round(col.right + 8), y: Math.round(col.top + 300), scheda: Math.round(col.width),
              alPosto: Math.abs(m.getBoundingClientRect().left + 8 - (col.right + 8)) <= 1, barra: barra.getClientRects().length > 0,
              ricordate: localStorage.getItem('llitalia.larghezze'),
            };
          }, MANIGLIA);
          // Tira dal punto dove la maniglia sta, che si veda o no.
          const tira = async () => {
            const { x, y } = await stato();
            await p.mouse.move(x, y);
            await p.mouse.down();
            await p.mouse.move(x + 60, y, { steps: 6 });
            await p.mouse.up();
            await attesa(200);
            return stato();
          };
          for (const [uscita, nome] of [['#rq-annulla', '«Annulla»'], ['#rq-fatto', '«Fatto»']]) {
            const prima = await stato();
            await p.click('#rq-disponi');
            const dentro = await stato();
            const tirata = await tira();
            const fuoco = await p.$eval(MANIGLIA, m => { m.focus(); return document.activeElement === m; });
            registro.controlla(`fino a ${nome}: non si vede, non si tira, non prende il fuoco; la barra tiene la sua`,
              prima.vista && !dentro.vista && dentro.barra && tirata.scheda === prima.scheda && tirata.ricordate === prima.ricordate && !fuoco,
              JSON.stringify({ prima, dentro, tirata, fuoco }));
            await p.click(uscita);
            await attesa(300);
            const dopo = await stato();
            const tirataDopo = await tira();
            registro.controlla(`dopo ${nome}: è di nuovo al suo posto e tira`, dopo.vista && dopo.alPosto && tirataDopo.scheda === dopo.scheda + 60 && tirataDopo.alPosto,
              JSON.stringify({ dopo, tirataDopo }));
          }
        }
        registro.controllaConsole(t.errori);
      } finally {
        await t.contesto.close().catch(() => {});
        await banco.chiudi();
      }
    }
  },
};
