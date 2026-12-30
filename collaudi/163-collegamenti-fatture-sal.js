// Collaudo 163 — I collegamenti di Stato fatture, Giro fatture, Da pagare e SAL (Francesco, 29/12/2026: ogni oggetto
// porta alla sua pagina). Collegamenti veri, che si aprono anche in un'altra scheda del browser.
//
// Banco: creaBanco({ prova, giroFatture }), DATI INVENTATI. Una fattura del giro è anche nella lista dello Stato fatture.
//
// PREVISIONE, scritta prima di girarlo (su 5b7cdac è rosso: sono pulsanti o testo):
//   1  «Apri la scheda» è un collegamento; il clic apre #/stato-fatture/scheda con l'elenco accanto, come prima; in
//      un'altra scheda del browser apre la stessa fattura; la chiave non è mai nell'indirizzo né in localStorage;
//   2  nella scheda la commessa porta allo Stato fatture del cantiere, anche dopo una ricerca su un altro; il numero di
//      una precedente porta alla sua scheda, e «indietro» torna alla fattura di prima, anche dopo aver ricaricato;
//   3  un numero che non c'è: la pagina lo dice;
//   4  girate, riga della barra e riga della Home sono collegamenti;
//   5  dal giro: il numero porta alla scheda, la commessa codificata allo Stato fatture del cantiere;
//   6  Da pagare, chi può: numero e commesse collegati; la contabilità, che non può aprirli, vede testo;
//   7  SAL: la commessa porta allo Storico del cantiere dal conteggio, agli Emessi dal SAL emesso;
//   8  al telefono: gli stessi collegamenti, alti almeno 56 da premere, niente che esce di lato;
//   9  nessun errore in console.
// Dalla 0.84.0 la commessa porta alla pagina «Commessa» a chi ha almeno due suoi moduli, come Mario Rossi: 2, 5, 6 e 7
// aspettano `#/commessa/…`. Con un modulo solo la destinazione resta quella di prima (collaudo 176).
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');
const { SCANSIONE_ZONE } = require('./scansioni');

const PORTA = aiuto.PORTA_APP + 92; // +92 app, +93 funzioni
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const attesa = ms => new Promise(r => setTimeout(r, ms));
const testo = (p, sel) => p.$eval(sel, e => e.innerText.replace(/\s+/g, ' ').trim()).catch(() => '');
const href = (p, sel) => p.$eval(sel, e => (e.tagName === 'A' ? e.getAttribute('href') : `non un collegamento: ${e.tagName}`)).catch(() => '');
const hash = p => p.evaluate(() => location.hash);
const SCHEDA = /^#\/stato-fatture\/scheda\?id=\d+$/;

module.exports = {
  nome: 'Collegamenti di Stato fatture, Giro fatture, Da pagare e SAL',

  async esegui({ browser, registro }) {
    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
    const base = banco.app.indirizzo;
    const aperti = [];
    const errori = [];
    const rifiutate = [];
    const indirizzi = [];
    const ascolta = p => {
      p.on('console', m => { if (m.type() === 'error') errori.push(`${m.text()} ${m.location().url}`); });
      p.on('response', async r => {
        if (r.status() < 400) return;
        const d = (() => { try { return JSON.parse(r.request().postData()); } catch { return {}; } })();
        rifiutate.push(`${r.status()} ${d.azione} ${JSON.stringify(d.parametri)} da ${await p.evaluate(() => location.hash).catch(() => '')}`);
      });
      p.on('pageerror', e => errori.push(String(e)));
      p.on('framenavigated', f => { if (f === p.mainFrame()) indirizzi.push(f.url()); });
    };
    try {
      const dispositivo = async (nome, telefono = false) => {
        const t = await aiuto.nuovoTelefono(browser, telefono ? TELEFONO : PC);
        aperti.push(t);
        ascolta(t.pagina);
        t.pagina.setDefaultTimeout(8000);
        await t.pagina.goto(`${base}/banco?persona=${encodeURIComponent(nome)}${telefono ? '' : '&tipo=pc'}`);
        await t.pagina.waitForURL(/index\.html/, { timeout: 20000 });
        await t.pagina.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
        return t;
      };
      const vai = async (p, h, sel) => { await p.goto(`${base}/index.html${h}`); await p.waitForSelector(sel, { timeout: 15000 }).catch(() => {}); await attesa(300); };
      const clic = (p, sel) => p.click(sel).then(() => true, () => false);
      const scheda = async p => { await p.waitForSelector('#sf-scheda-fornitore', { timeout: 10000 }).catch(() => {}); return testo(p, '.sf-v-testa .sf-v-dati'); };
      const inAltraScheda = async (t, indirizzo) => {
        const n = await t.contesto.newPage();
        ascolta(n);
        await n.goto(`${base}/index.html${indirizzo}`);
        const visto = await scheda(n);
        const esito = { visto, hash: await hash(n) };
        await n.close();
        return esito;
      };

      // Le fatture del giro stanno anche nella lista dello Stato fatture (stessa chiave).
      const lista = banco.fatture.righe;
      const stato = banco.archivioGiro.stato;
      const nelGiro = stato.coda.find(c => c.Numero === '101/2026');
      const modello = lista.find(r => /BOS/.test(r.Commessa));
      stato.coda.forEach((c, i) => lista.push({ ...modello, ID: 9001 + i, Title: c.Fornitore, Numero: c.Numero, Chiave: c.Chiave }));

      const M = await dispositivo('Mario Rossi');
      const p = M.pagina;

      registro.titolo('1 Dalla ricerca alla scheda');
      await vai(p, '#/stato-fatture?cantiere=CED', '.sf-apri-scheda');
      const h1 = await href(p, '.sf-pc-riga[data-chiave] .sf-apri-scheda');
      registro.controlla('«Apri la scheda» è un collegamento col numero di riga', SCHEDA.test(h1), h1);
      const numero1 = await testo(p, '.sf-pc-riga[data-chiave] .sf-col-numero');
      const altra = SCHEDA.test(h1) ? await inAltraScheda(M, h1) : { visto: '' };
      registro.controlla('in un\'altra scheda del browser si apre la stessa fattura', numero1 !== '' && altra.visto.includes(numero1), `${numero1} · ${JSON.stringify(altra)}`);
      await clic(p, '.sf-pc-riga[data-chiave] .sf-apri-scheda');
      const visto1 = await scheda(p);
      registro.controlla('il clic apre la scheda, con l\'elenco dei risultati nella barra', visto1.includes(numero1) && await hash(p) === h1 && await p.$$eval('.sf-b-riga', x => x.length) > 1, await hash(p));

      registro.titolo('2 Dalla scheda');
      const hC = await href(p, '.sf-v-cantiere a');
      registro.controlla('la commessa porta alla pagina del cantiere', hC === '#/commessa/CED', hC);
      const hP = await href(p, '.sf-v-prec-numero a');
      const numeroP = (await testo(p, '.sf-v-prec-numero')).replace(/\s*›$/, '');
      registro.controlla('il numero di una precedente è un collegamento', SCHEDA.test(hP), hP);
      await clic(p, '.sf-v-prec-numero a');
      await p.waitForFunction(n => (document.querySelector('.sf-v-testa .sf-v-dati')?.innerText || '').includes(n), numeroP, { timeout: 8000 }).catch(() => {});
      const vistoP = await scheda(p);
      registro.controlla('si apre la scheda della precedente', numeroP !== '' && numeroP !== numero1 && vistoP.includes(numeroP), `${numeroP}: ${vistoP}`);
      await p.reload();
      registro.controlla('ricaricando resta la stessa', numeroP !== '' && (await scheda(p)).includes(numeroP), await hash(p));
      await p.goBack();
      await p.waitForFunction(n => (document.querySelector('.sf-v-testa .sf-v-dati')?.innerText || '').includes(n), numero1, { timeout: 8000 }).catch(() => {});
      registro.controlla('«indietro» torna alla fattura di prima', (await testo(p, '.sf-v-testa .sf-v-dati')).includes(numero1), `${numero1}: ${await testo(p, '.sf-v-testa .sf-v-dati')}`);
      // La ricerca di prima era su CED: il collegamento di una fattura di BOS deve vincere sull'ultima ricerca.
      await vai(p, '#/stato-fatture?cantiere=CED', '.sf-apri-scheda');
      await clic(p, '.sf-pc-riga[data-chiave] .sf-apri-scheda');
      await scheda(p);
      await p.evaluate(() => { location.hash = '#/stato-fatture?cantiere=BOS'; });
      await p.waitForSelector('#sf-tabella tbody tr', { timeout: 8000 }).catch(() => {});
      await attesa(500);
      registro.controlla('l\'indirizzo vince sull\'ultima ricerca', await p.$eval('#sf-cantiere', x => x.value).catch(() => '') === 'BOS', await hash(p));

      registro.titolo('3 Un numero che non c\'è');
      await vai(p, '#/stato-fatture/scheda?id=999999999', '#sf-esito p');
      await attesa(800);
      registro.controlla('la pagina lo dice con una frase, senza scheda', await p.$('#sf-scheda-fornitore') === null && /non è più nell'elenco/.test(await testo(p, '#sf-esito')), await testo(p, '#sf-esito'));

      registro.titolo('4 Girate, barra e Home');
      const daGirare = lista.filter(r => /CED/.test(r.Commessa)).slice(0, 2).map(r => r.Chiave);
      const girate = await p.evaluate(async chiavi => {
        const s = await import('./modules/stato-fatture/servizio.js');
        const v = await s.chiama('validatori');
        const chi = v.persone.find(x => /Uno/.test(x.firma));
        const esiti = [];
        for (const chiave of chiavi) esiti.push((await s.chiama('gira', { idEvento: crypto.randomUUID(), chiave, persona: chi.id, nota: '' }).catch(e => ({ esito: e.caso }))).esito);
        return esiti;
      }, daGirare).catch(e => [String(e.message)]);
      registro.dice('girate', girate);
      const U = await dispositivo('Operaio Uno');
      await vai(U.pagina, '#/home', '#fatture-da-validare');
      const hH = await href(U.pagina, '#fatture-da-validare .rie-riga');
      registro.controlla('Home: la riga è un collegamento alla scheda', SCHEDA.test(hH), hH);
      await vai(U.pagina, '#/stato-fatture/da-validare', '.sf-v-riga');
      const hG = await href(U.pagina, '.sf-v-riga');
      registro.controlla('Da verificare: la riga è un collegamento alla scheda', SCHEDA.test(hG), hG);
      await clic(U.pagina, '.sf-v-riga');
      await scheda(U.pagina);
      await U.pagina.waitForSelector('.sf-b-riga', { timeout: 8000 }).catch(() => {});
      const hB = await href(U.pagina, '.sf-b-riga:not(.sf-b-riga-aperta)');
      registro.controlla('barra: la riga è un collegamento alla scheda', SCHEDA.test(hB), hB);
      const primaB = await scheda(U.pagina);
      await clic(U.pagina, '.sf-b-riga:not(.sf-b-riga-aperta)');
      await attesa(1000);
      registro.controlla('barra: il clic cambia fattura sul posto', await scheda(U.pagina) !== primaB && await hash(U.pagina) === hB, await hash(U.pagina));
      registro.controlla('chi valida soltanto non ha collegamenti a schede e ricerche che non può aprire', await U.pagina.$$eval('.sf-v-cantiere a, .sf-v-prec-numero a', x => x.length) === 0);

      registro.titolo('5 Dal giro fatture');
      await vai(p, '#/giro-fatture', '.gf-fattura');
      await aiuto.riapriElenco(p).catch(() => {});
      await clic(p, `.gf-riga[data-chiave="${nelGiro.Chiave}"]`);
      await p.waitForFunction(k => document.querySelector('.gf-fattura')?.dataset.chiave === k, nelGiro.Chiave, { timeout: 10000 }).catch(() => {});
      const hF = await href(p, '.gf-numero-scheda a');
      registro.controlla('il numero porta alla scheda', SCHEDA.test(hF), hF);
      const hFc = await href(p, '[data-campo-testo="commessa"] a, .gf-codifiche-date a');
      registro.controlla('la commessa codificata porta alla pagina del cantiere', /^#\/commessa\/[A-Z0-9.]+$/.test(hFc), hFc);
      const hFatto = await clic(p, '.gf-numero-scheda a');
      const vistoG = await scheda(p);
      registro.controlla('si apre la scheda della fattura del giro', hFatto && vistoG.includes('101/2026'), vistoG);

      registro.titolo('6 Da pagare');
      banco.archivioGiro.registra();
      const aut = stato.coda.find(c => c.Numero === '104/2026') || stato.coda[0];
      registro.dice('in coda', aut.Numero);
      await vai(p, '#/da-pagare', '.dp-elenco');
      // Una riga per fornitore (forma da PC, 30/12/2026): al massimo due collegamenti, il PDF compreso. Dove il numero apre
      // la scheda la commessa è testo; nella riga che raccoglie più fatture il numero non c'è, e la commessa è collegata.
      const righeDp = await p.$$eval('.dp-elenco tr.dp-riga, .dp-elenco tr.dp-sotto', x => x.map(r => ({
        gruppo: r.classList.contains('dp-gruppata'),
        numero: (r.querySelector('.dp-fattura a') || { getAttribute: () => '' }).getAttribute('href'),
        commesse: [...r.querySelectorAll('td:nth-child(3) a')].map(a => a.getAttribute('href')),
        comandi: r.querySelectorAll('a, .dp-copia').length })));
      const conNumero = righeDp.filter(r => SCHEDA.test(r.numero));
      registro.controlla('chi può: il numero apre la scheda, la commessa accanto è testo', conNumero.length > 0 && conNumero.every(r => !r.commesse.length), JSON.stringify(righeDp).slice(0, 400));
      registro.controlla('nessuna riga con più di due collegamenti; dove il numero non c\'è la commessa porta al cantiere', righeDp.every(r => r.comandi <= 2)
        && righeDp.filter(r => !r.numero).every(r => r.commesse.every(h => /^#\/commessa\/[A-Z0-9.]+$/.test(h))), JSON.stringify(righeDp.filter(r => !r.numero)).slice(0, 400));
      const R = await dispositivo('Paola Riva');
      await vai(R.pagina, '#/da-pagare', '.dp-elenco');
      registro.controlla('la contabilità vede testo', await R.pagina.$$eval('.dp-elenco tbody tr', x => x.length).catch(() => 0) > 0 && await R.pagina.$$eval('.dp-elenco a', x => x.length) === 0);

      registro.titolo('7 SAL');
      await vai(p, '#/sal/storico', '#sal-tabella tbody tr');
      await p.$eval('#sal-tabella tbody tr a', a => a.click()).catch(() => {});
      await p.waitForFunction(() => (document.querySelector('#sal-titolo')?.innerText || '').length > 0, null, { timeout: 10000 }).catch(() => {});
      const titolo = await testo(p, '#sal-titolo');
      const hS = await href(p, '#sal-titolo a');
      registro.controlla('conteggio: la commessa del titolo porta alla pagina del cantiere', /^#\/commessa\/[A-Z0-9.]+$/.test(hS) && titolo.includes(decodeURIComponent(hS.split('/')[2])), `${titolo} · ${hS}`);
      // Dove il testo ha uno spazio fra due pezzi (il collegamento, «n. 2»), a video ci dev'essere: da PC il titolo è un flex, che li toglie.
      const attaccati = await p.$eval('#sal-titolo', h => {
        const giro = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
        const pezzi = [];
        while (giro.nextNode()) if (giro.currentNode.data.trim()) pezzi.push(giro.currentNode);
        const lettera = (n, i) => { const x = document.createRange(); x.setStart(n, i); x.setEnd(n, i + 1); return x.getBoundingClientRect(); };
        const male = [];
        for (let i = 1; i < pezzi.length; i += 1) {
          const [su, giu] = [pezzi[i - 1], pezzi[i]];
          if (!/\s$/.test(su.data) && !/^\s/.test(giu.data)) continue;
          const nesso = su.parentElement.closest('a');
          const fine = nesso ? nesso.getBoundingClientRect() : lettera(su, su.data.trimEnd().length - 1);
          const inizio = lettera(giu, giu.data.length - giu.data.trimStart().length);
          if (Math.abs(fine.top - inizio.top) < 8 && inizio.left - fine.right < 3) male.push(`${su.data}|${giu.data} ${(inizio.left - fine.right).toFixed(1)} px`);
        }
        return { quanti: pezzi.length, male };
      });
      registro.controlla('conteggio: gli spazi del titolo si vedono, anche da PC', attaccati.quanti >= 3 && attaccati.male.length === 0, JSON.stringify(attaccati));
      await clic(p, '#sal-titolo a');
      await p.waitForSelector('.pu-riquadro', { timeout: 10000 }).catch(() => {});
      registro.controlla('il clic apre la pagina del cantiere', await hash(p) === hS && Boolean(await p.$('.pu-riquadro')), await hash(p));
      const storico = `#/sal/storico?cantiere=${hS.split('/')[2]}`;
      await vai(p, storico, '#sal-tabella tbody tr');
      registro.controlla('lo Storico si apre filtrato, col conteggio', await hash(p) === storico && await p.$$eval('#sal-tabella tbody tr', x => x.length).catch(() => 0) > 0, await hash(p));
      await vai(p, '#/sal/emessi', 'a[href^="#/sal/emesso?id="]');
      await p.$eval('a[href^="#/sal/emesso?id="]', a => a.click()).catch(() => {});
      await p.waitForSelector('#sal-meta-emesso', { timeout: 10000 }).catch(() => {});
      const hE = await href(p, '#sal-meta-emesso a');
      registro.controlla('SAL emesso: la commessa porta alla pagina del cantiere', /^#\/commessa\/[A-Z0-9.]+$/.test(hE), hE);
      await vai(p, '#/sal/sospese?chiuse=1', '.sal-voce-sospesa');
      const conCommessa = await p.$$eval('a.sal-voce-sospesa[href^="#/sal/sospesa?id="]', x => x.map(a => a.getAttribute('href')));
      let hR = '';
      for (const h of conCommessa.slice(0, 4)) { await vai(p, h, '#sal-titolo'); hR = await href(p, '.sal-meta a'); if (hR) break; }
      registro.controlla('riga del registro: la commessa porta alla pagina del cantiere', /^#\/commessa\/[A-Z0-9.]+$/.test(hR), `${conCommessa.length} righe · ${hR}`);

      registro.titolo('8 Al telefono');
      const T = await dispositivo('Mario Rossi', true);
      const q = T.pagina;
      const misure = async (nome, sel) => {
        const z = await q.evaluate(SCANSIONE_ZONE);
        const miei = await q.$$eval(sel, x => x.filter(e => e.tagName === 'A').length);
        const piccoli = z.piccoli.filter(x => /nesso|sf-v-prec-numero|sf-apri-scheda/.test(x.el));
        const largo = await q.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        registro.controlla(`${nome}: collegamenti da premere su 56 px, niente di lato`, miei > 0 && piccoli.length === 0 && largo <= 0, `${miei} collegamenti · ${piccoli.slice(0, 3).map(x => `${x.el} ${x.w}×${x.h}${x.tagliata ? ' tagliata' : ''}`).join(' | ')} · lato ${largo}`);
      };
      await vai(q, '#/stato-fatture?cantiere=CED', '.sf-riga');
      await misure('risultati', '.sf-apri-scheda');
      await clic(q, '.sf-apri-scheda');
      await scheda(q);
      await misure('scheda', '.sf-v-cantiere a, .sf-v-prec-numero a');
      await vai(q, '#/da-pagare', '.dp-scheda');
      await misure('Da pagare', '.dp-scheda a');
      await vai(q, '#/sal/emessi', 'a[href^="#/sal/emesso?id="]');
      await q.$eval('a[href^="#/sal/emesso?id="]', a => a.click()).catch(() => {});
      await q.waitForSelector('#sal-meta-emesso', { timeout: 10000 }).catch(() => {});
      await misure('SAL emesso', '#sal-meta-emesso a');

      registro.titolo('9 La chiave della fattura resta fuori dagli indirizzi');
      const chiavi = lista.map(r => r.Chiave).filter(Boolean);
      const pulito = s => { const d = decodeURIComponent(s); return !chiavi.some(k => d.includes(k)) && !/\|TD\d/.test(d); };
      registro.controlla(`nessuno dei ${indirizzi.length} indirizzi ha la chiave`, indirizzi.length > 10 && indirizzi.every(pulito), indirizzi.filter(x => !pulito(x)).slice(0, 2).join(' '));
      const locale = await p.evaluate(() => JSON.stringify({ ...localStorage }));
      registro.controlla('né localStorage', !/\|TD\d/.test(locale));
      // Attesi due 404 della funzione, che il browser scrive in console: il numero che non c'è, e le copie che il banco non ha.
      const attese = x => /^404 copia /.test(x) || /^404 scheda {"id":"999999999"}/.test(x);
      registro.controlla('nessuna risposta rifiutata, tranne le attese', rifiutate.every(attese), rifiutate.filter(x => !attese(x)).slice(0, 3).join(' | '));
      const altri = errori.filter(x => !/status of 404 .*\/stato-fatture\?/.test(x));
      registro.controlla('nessun altro errore in console', altri.length === 0, altri.slice(0, 3).join(' | '));
    } finally {
      for (const t of aperti) await t.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  },
};
