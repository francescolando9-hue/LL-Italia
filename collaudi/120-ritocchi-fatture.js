// Collaudo 120 — Ritocchi della terza prova, Fatture (0.73.0). Fonte: ritorno del Designer del
// 19/12/2026 16:29 (punti 53, 55–60, 75, 79), risposte delle Fatture del 19/12/2026 16:35 e
// decisioni di Francesco (n. 55 «avvisa Francesco Lando»; 20/12 «Scaduta, da decidere»).
//
// Banco: come il collaudo 107 (archivio finto del giro, 60 fatture INVENTATE, 9 autorizzate in
// automatico, 51 da fare). Mario Rossi autorizza, Anna Galli codifica.
//
// PREVISIONE, scritta prima di girarlo (sulla 0.72.0 rossi quasi tutti):
//   1  numeri a equazione: «Fatture 60 = Da codificare 51 + Da autorizzare 0 + Autorizzate 9 + Non
//      autorizzate 0 + Rinviate 0» (secondo giro, 20/12: «Da autorizzare» al posto di «Codificate»), la somma torna; dopo il filo «di cui in registrazione 0»;
//      etichetta 15, numero 17 semibold;
//   2  elenco per gruppo: sei testate nell'ordine Pronte da autorizzare, Conferma la
//      codifica, Codifica proposta, Da guardare a mano, Senza proposta, Fornitore da
//      classificare; mai «Preautorizzate», «Proposte univoche», «Senza famiglia», «Blocco»;
//      testate alte 56; dentro ogni gruppo i numeri crescono; la somma dei gruppi è 51;
//      «Autorizza tutte · N» solo in «Pronte da autorizzare», «Conferma tutte · N» negli altri due gruppi in blocco,
//      nessun «Conferma in blocco» in testa; con «tutte» compare «Autorizzate in automatico · 9», chiuso e senza pulsanti;
//      «Non registrata»: pillola ambra nella riga e frase «Non registrata dal giro: … Ripeti la decisione.» nella scheda;
//      Famiglia nel riquadro «Per l'ufficio» con le parole delle Fatture;
//   3  riga dell'elenco su due righe, senza la data né il gruppo; stato «Da fare» a destra;
//   4  scheda a 1536: elenco 296, scheda 560, copia ≥ 360; testa ≤ 120 px; le parti «· del …»
//      non si spezzano; «Per l'ufficio» chiuso con gruppo e famiglia; la 101 (due righe) ha le
//      due codifiche per riga sopra la barra; menù alti 56, 8 px fra loro, in 2×2;
//   5  «proposta»: su una fattura a riga sola le quattro etichette dicono «· proposta»; cambiando la
//      fase restano proposta solo commessa; salvata, nessuna;
//   6  «— righe diverse —»: dalla 101 («per riga») a «tutta la fattura» i campi dove le due righe
//      non coincidono partono vuoti con quella voce e «Salva» è spento;
//   7  «Per salvare manca: …»: fattura senza proposta: «mancano: commessa, fase, attività,
//      lavorazione»; scelta la commessa, poi fase e attività: «manca: lavorazione.»; un tocco
//      porta alla lavorazione, che ha il bordo «manca»;
//   8  errore sotto la barra (n. 55): la funzione rifiuta con commessa_non_trovata: la frase
//      «Non salvata. Commessa non presente nell'elenco: avvisa Francesco Lando.» sta sotto i
//      pulsanti, non in testa, senza il nome della fattura; il primo salvataggio riuscito la
//      toglie; cambiando fattura sparisce (n. 56);
//   9  «Codificata» in app-bordo-azione; la barra di Anna (codifica) conta Da codificare (50),
//      quella di Mario (autorizza) 51;
//   10 «Da pagare»: colonna «In contabilità» al posto di «Matrix», «registrata»/«non ancora»;
//   11 Stato fatture (secondo giro, 20/12): il menù Stato NON cambia (il Designer ritira la divisione di «Scaduta»);
//      «Scaduta, da decidere», se arriva, ha il rosso e il segno di «Scaduta».
const fs = require('fs');
const path = require('path');
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const PORTA = aiuto.PORTA_APP + 62;
const RADICE = path.resolve(__dirname, '..');
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const attesa = ms => new Promise(r => setTimeout(r, ms));
const casella = (p, sel) => p.$eval(sel, e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom, r: r.right }; }).catch(() => null);
const stile = (p, sel, prop) => p.$eval(sel, (e, k) => getComputedStyle(e)[k], prop).catch(() => '');

module.exports = {
  nome: 'Ritocchi della terza prova, Fatture: equazione, gruppi, scheda, «proposta», frasi sotto la barra, Da pagare, Stato fatture (0.73.0)',

  async esegui({ browser, registro }) {
    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
    const base = banco.app.indirizzo;
    const aperti = [];
    try {
      const dispositivo = async nome => {
        const t = await aiuto.nuovoTelefono(browser, PC);
        aperti.push(t);
        await t.pagina.goto(`${base}/banco?persona=${encodeURIComponent(nome)}&tipo=pc`);
        await t.pagina.waitForURL(/index\.html/, { timeout: 20000 });
        await t.pagina.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
        return t;
      };
      const vai = async (t, hash, sel) => {
        await t.pagina.goto(`${base}/index.html${hash}`);
        if (sel) await t.pagina.waitForSelector(sel, { timeout: 20000 }).catch(() => {});
      };
      const numero = (p, id) => p.$eval(`[data-numero="${id}"] strong`, e => Number(e.textContent)).catch(() => null);
      const stato = banco.archivioGiro.stato;
      const righeDi = chiave => stato.righe.filter(r => r.Chiave === chiave);
      const apriFattura = async (p, chiave) => {
        await aiuto.riapriElenco(p);
        await p.click(`.gf-riga[data-chiave="${chiave.replace(/"/g, '\\"')}"]`).catch(() => {});
        await p.waitForFunction(k => document.querySelector('.gf-fattura')?.dataset.chiave === k, chiave, { timeout: 10000 }).catch(() => {});
        await attesa(300);
      };

      // ---------------------------------------------------------------- 1 numeri
      registro.titolo('1 I numeri sono un\'equazione');
      const M = await dispositivo('Mario Rossi');
      await vai(M, '#/giro-fatture', '.gf-riga');
      await M.pagina.waitForSelector('.gf-fattura', { timeout: 20000 }).catch(() => {});
      const n = {};
      for (const id of ['fatture', 'da-codificare', 'codificate', 'autorizzate', 'non-autorizzate', 'rinviate', 'in-registrazione']) n[id] = await numero(M.pagina, id);
      registro.controlla('Fatture 60 = Da codificare 51 + Da autorizzare 0 + Autorizzate 9 + Non autorizzate 0 + Rinviate 0',
        n.fatture === 60 && n['da-codificare'] === 51 && n.codificate === 0 && n.autorizzate === 9 && n['non-autorizzate'] === 0 && n.rinviate === 0, JSON.stringify(n));
      registro.controlla('la somma torna', n.fatture === n['da-codificare'] + n.codificate + n.autorizzate + n['non-autorizzate'] + n.rinviate);
      const riga = await testo(M.pagina, '.gf-numeri');
      registro.controlla('la fila dice «=» e «+» e dopo il filo «di cui in registrazione 0»', /Fatture\s*60\s*=\s*Da codificare\s*51\s*\+\s*Da autorizzare\s*0\s*\+\s*Autorizzate\s*9/.test(riga.replace(/\n/g, ' ')) && /di cui in registrazione\s*0/.test(riga.replace(/\n/g, ' ')), riga.replace(/\n/g, ' '));
      registro.controlla('manca la vecchia voce «Da fare» fra i numeri', !/\bDa fare\b/.test(riga));
      registro.controlla('etichetta 15 e numero 17 semibold', await stile(M.pagina, '[data-numero="fatture"] .gf-et', 'fontSize') === '15px'
        && await stile(M.pagina, '[data-numero="fatture"] strong', 'fontSize') === '17px' && Number(await stile(M.pagina, '[data-numero="fatture"] strong', 'fontWeight')) >= 600);
      registro.controlla('un filo verticale di 1 px prima di «di cui in registrazione»', await stile(M.pagina, '.gf-filo', 'width') === '1px');

      // ---------------------------------------------------------------- 2 gruppi
      registro.titolo('2 L\'elenco è per gruppo');
      const teste = await M.pagina.$$eval('.gf-gruppo-testa h3', x => x.map(y => y.textContent.trim().replace(/ · \d+$/, ''))).catch(() => []);
      registro.controlla('sei gruppi nell\'ordine deciso', JSON.stringify(teste) === JSON.stringify(['Pronte da autorizzare', 'Conferma la codifica', 'Codifica proposta', 'Da guardare a mano', 'Senza proposta', 'Fornitore da classificare']), teste.join(' | '));
      const tuttoElenco = await testo(M.pagina, '[data-colonna="elenco"]');
      registro.controlla('nessuna delle vecchie parole: Preautorizzate, Proposte univoche, Senza famiglia, Blocco, «da guardare»',
        !/Preautorizzate|Proposte univoche|Senza famiglia|Blocco|da guardare/.test(tuttoElenco), (/Preautorizzate|Proposte univoche|Senza famiglia|Blocco|da guardare/.exec(tuttoElenco) || [''])[0]);
      const altezze = await M.pagina.$$eval('.gf-gruppo-testa', x => x.map(y => Math.round(y.getBoundingClientRect().height))).catch(() => []);
      // Nella colonna da 296 px il nome lungo o il pulsante «Autorizza tutte» vanno a capo: l'altezza minima è 56.
      registro.controlla('testate alte almeno 56 (56 dove il nome e il pulsante stanno su una riga)', altezze.length === 6 && altezze.every(h => h >= 56), altezze.join(' '));
      const conta = await M.pagina.$$eval('.gf-gruppo-elenco', x => x.map(g => ({ n: Number(/· (\d+)$/.exec(g.querySelector('h3').textContent.trim())[1]), righe: g.querySelectorAll('.gf-riga').length, numeri: [...g.querySelectorAll('.gf-riga')].map(r => parseInt(r.querySelector('.gf-riga-numero').textContent, 10)) })));
      registro.controlla('il numero dopo il «·» è quello delle righe, e in totale 51', conta.every(g => g.n === g.righe) && conta.reduce((t, g) => t + g.n, 0) === 51, conta.map(g => g.n).join('+'));
      registro.controlla('dentro ogni gruppo i numeri crescono', conta.every(g => g.numeri.every((v, i) => i === 0 || v > g.numeri[i - 1])), conta.map(g => g.numeri.slice(0, 3).join(',')).join(' | '));
      const tutte = await M.pagina.$$eval('.gf-blocco-gruppo', x => x.map(y => `${y.closest('.gf-gruppo-elenco').dataset.blocco}:${y.textContent.trim()}`)).catch(() => []);
      registro.controlla('«Autorizza tutte · N» solo in «Pronte da autorizzare»; «Conferma tutte · N» in «Conferma la codifica» e «Codifica proposta»',
        tutte.length === 3 && tutte.every(t => /^(PreautorizzateBCD:Autorizza tutte|APreautorizzata:Conferma tutte|ProposteUnivoche:Conferma tutte) · \d+$/.test(t)), tutte.join(' | '));
      registro.controlla('nessun «Conferma in blocco» in testa alla pagina', await M.pagina.$('#gf-blocco') === null && !/Conferma in blocco/.test(await testo(M.pagina, '.gf-sopra')));

      // ---------------------------------------------------------------- 3 riga
      registro.titolo('3 La riga dell\'elenco');
      const prima = await M.pagina.$eval('.gf-riga', x => ({ righe: [...x.children].map(c => c.innerText.trim()), testo: x.innerText })).catch(() => ({ righe: [], testo: '' }));
      registro.controlla('due righe: fornitore e importo; numero, società e stato', prima.righe.length === 2 && /€/.test(prima.righe[0]) && /\d+\/2026/.test(prima.righe[1]) && /Da fare/.test(prima.righe[1]), prima.testo.replace(/\n/g, ' · '));
      registro.controlla('senza la data (sta nella scheda)', !/\d{2}\/\d{2}\/\d{4}/.test(prima.testo), prima.testo.replace(/\n/g, ' · '));

      // ---------------------------------------------------------------- 4 scheda
      registro.titolo('4 La scheda a 1536');
      await M.pagina.waitForSelector('.gf-fattura', { timeout: 15000 }).catch(() => {});
      const col = {};
      for (const k of ['elenco', 'scheda', 'pdf']) col[k] = await casella(M.pagina, `[data-colonna="${k}"]`);
      registro.controlla('elenco 296, scheda 560, copia almeno 360', col.elenco && Math.round(col.elenco.w) === 296 && Math.round(col.scheda.w) === 560 && col.pdf.w >= 360, `${Math.round(col.elenco.w)} ${Math.round(col.scheda.w)} ${Math.round(col.pdf.w)}`);
      const testaH = await casella(M.pagina, '.gf-testa-fattura');
      registro.controlla('testa della scheda compatta: al massimo 120 px', testaH && testaH.h <= 120, String(testaH && Math.round(testaH.h)));
      const parti = await M.pagina.$$eval('.gf-testa-fattura .gf-parte', x => x.map(y => ({ t: y.textContent, ws: getComputedStyle(y).whiteSpace })));
      registro.controlla('parti che non si spezzano, il «·» con la sua parte (mai in fondo a una riga)', parti.length >= 3 && parti.every(p => p.ws === 'nowrap') && parti.slice(1).every(p => p.t.startsWith('· ')) && !parti[0].t.startsWith('·'), parti.map(p => p.t).join(' '));
      const intest = await testo(M.pagina, '.gf-testa-fattura');
      registro.controlla('«arrivata il GG/MM alle hh:mm», «scade il», «imponibile»', /arrivata il \d{2}\/\d{2} alle \d{2}:\d{2}/.test(intest) && /scade il \d{2}\/\d{2}\/\d{4}/.test(intest) && /imponibile [\d.,]+\s?€/.test(intest), intest.replace(/\n/g, ' · '));
      const uff = await M.pagina.$eval('.gf-ufficio', x => ({ aperto: x.open, testo: x.innerText })).catch(() => null);
      registro.controlla('«Per l\'ufficio» chiuso, e dentro gruppo e famiglia', uff && uff.aperto === false, JSON.stringify(uff));
      // PR 135, Designer 20/12 16:15 (ritocchi 1–3): riquadro chiuso con ▸ e zona da toccare di 56; niente «×»
      // nell'errore accanto al comando; frase corta nel riquadro «Autorizza tutte».
      const sumUff = await M.pagina.$eval('.gf-ufficio > summary', x => ({ h: x.getBoundingClientRect().height, dopo: getComputedStyle(x, '::after').content })).catch(() => null);
      registro.controlla('«Per l\'ufficio»: zona da toccare di almeno 56 e «▸»', sumUff && sumUff.h >= 56 && /▸/.test(sumUff.dopo), JSON.stringify(sumUff));
      // Designer 21/12/2026: «Per l'ufficio ▸», il segno accanto alle parole, la zona su tutta la riga.
      const frGf = await aiuto.frecciaUfficio(M.pagina, '.gf-ufficio > summary');
      registro.controlla('«Per l\'ufficio ▸»: segno accanto alle parole, riga da toccare larga quanto la scheda', frGf && frGf.accanto && frGf.larga >= 300, JSON.stringify(frGf));
      const sorgGf = fs.readFileSync(path.join(RADICE, 'modules', 'giro-fatture', 'index.js'), 'utf8');
      registro.controlla('riquadro «Autorizza tutte»: «Le fatture scelte si autorizzano con la codifica proposta.»', sorgGf.includes('<p>Le fatture scelte si autorizzano con la codifica proposta.</p>') && !sorgGf.includes('Si confermano le proposte'));
      registro.controlla('errore accanto al comando senza «×»', !/gf-errore-comando[^]*?gf-chiudi-avviso[^]*?\}\)\.join/.test(sorgGf.slice(sorgGf.indexOf('gf-errore-comando') - 200, sorgGf.indexOf('gf-errore-comando') + 700)));
      // Ritocchi 4 e 5 (telefono): «di cui in registrazione» è una riga, non una tessera; Da pagare dice «in contabilità».
      registro.controlla('telefono: «di cui in registrazione» è una riga di testo sotto le tessere, non una tessera', /id="gf-tel-in-registrazione"/.test(sorgGf) && !/cella\('Rinviate'[^\n]*cella\('di cui in registrazione'[^\n]*\n\s*<\/div>\n\s*<p class="gf-tel-frase/.test(sorgGf));
      const sorgDp = fs.readFileSync(path.join(RADICE, 'modules', 'giro-fatture', 'da-pagare.js'), 'utf8');
      registro.controlla('Da pagare al telefono: «registrata in contabilità» / «non ancora in contabilità»', sorgDp.includes('registrata in contabilità') && sorgDp.includes('non ancora in contabilità') && !sorgDp.includes('In contabilità $' + '{matrix(r)}'));
      await M.pagina.click('.gf-ufficio summary').catch(() => {});
      registro.controlla('aperto dice Gruppo e Famiglia', /Gruppo/.test(await testo(M.pagina, '.gf-ufficio')) && /Famiglia/.test(await testo(M.pagina, '.gf-ufficio')), await testo(M.pagina, '.gf-ufficio'));
      await M.pagina.click('.gf-ufficio summary').catch(() => {});
      const nelScheda = await testo(M.pagina, '.gf-fattura');
      registro.controlla('nella scheda niente «Blocco» né «famiglia» a vista', !/Blocco/.test(nelScheda.replace(/Per l'ufficio[\s\S]*$/, '')));
      const k101 = stato.coda[1].Chiave;
      await apriFattura(M.pagina, k101);
      const campi = await M.pagina.$$eval('.gf-riga-codifica', x => x.map(r => [...r.querySelectorAll('select')].map(s => { const b = s.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), h: Math.round(b.height), b: b.bottom }; })));
      registro.controlla('la 101 ha due righe, ognuna coi menù in 2×2 alti 56', campi.length === 2 && campi.every(r => r.length === 4 && r.every(c => c.h === 56) && r[0].y === r[1].y && r[2].y === r[3].y && r[2].y - r[0].y === 64), JSON.stringify(campi.map(r => r.map(c => `${c.x},${c.y}`))));
      const barraSu = await casella(M.pagina, '.gf-scelte');
      const dubbi101 = await M.pagina.$eval('#gf-dubbi', x => `${Math.round(x.getBoundingClientRect().height)} px: ${x.innerText.replace(/\n/g, ' / ')}`).catch(() => 'nessuno');
      // Scelta a del Responsabile (21/12/2026 20:34): con i dubbi la prima riga può scendere sotto la barra. Sulla 101
      // (con un dubbio) si MISURA quanto scende e lo si scrive, senza farne un rosso: è una scelta da far vedere al Designer.
      const scende = campi.length && barraSu ? Math.round(campi[0][3].b - barraSu.y) : null;
      registro.dice('101 con dubbi: di quanti px la prima riga scende sotto la barra (misura, non un controllo)', `${scende === null ? '?' : Math.max(0, scende)} px (fine riga ${campi[0] && Math.round(campi[0][3].b)}, barra ${barraSu && Math.round(barraSu.y)}; dubbi ${dubbi101})`);
      const scorre = await M.pagina.$eval('[data-colonna="scheda"]', x => { let e = x; while (e && e !== document.body) { const o = getComputedStyle(e).overflowY; if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight + 1) return true; e = e.parentElement; } return false; }).catch(() => false);
      registro.controlla('la colonna della scheda scorre (contenuto più alto dello spazio)', scorre === true, String(scorre));
      // Fatture CON dubbi a 1536 (Designer, 21/12/2026 20:59): sopra la barra stanno almeno la prima riga col suo pallino
      // e il suo motivo, e i primi due menù. Su 101 (un dubbio) e 109 (sola lettura, codifica non arrivata).
      // Designer, 21/12/2026 21:09: sulla 109 (codifica non arrivata) i menù non ci sono: sopra la barra la prima riga, e zero menù.
      const minimo = menuAttesi => M.pagina.evaluate(attesi => {
        const riga = document.querySelector('.gf-righe tbody tr[data-linea]');
        const pallino = riga && riga.querySelector('.gf-pallino');
        const motivo = riga && riga.querySelector('.gf-motivo');
        const blocco = document.querySelector('.gf-codifica-tutta') || document.querySelector('.gf-riga-codifica');
        const menu = blocco ? [...blocco.querySelectorAll('select')].slice(0, 2).map(x => x.getBoundingClientRect().bottom) : [];
        const barra = document.querySelector('.gf-scelte');
        const su = barra ? barra.getBoundingClientRect().top + 1 : 0;
        const fondoRiga = riga ? Math.max(riga.getBoundingClientRect().bottom, motivo ? motivo.getBoundingClientRect().bottom : 0) : null;
        return { pallino: Boolean(pallino), motivo: Boolean(motivo), fondoRiga: fondoRiga && Math.round(fondoRiga), menu: menu.map(Math.round), barra: Math.round(su - 1),
          ok: Boolean(riga && pallino && motivo) && fondoRiga <= su && menu.length === attesi && menu.every(x => x <= su) };
      }, menuAttesi);
      for (const [numero, menuAttesi] of [['101/2026', 2], ['109/2026', 0]]) {
        const c = stato.coda.find(x => x.Numero === numero);
        if (c) await apriFattura(M.pagina, c.Chiave);
        const mm = await minimo(menuAttesi);
        registro.controlla(`${numero} con dubbi: sopra la barra la prima riga con pallino e motivo${menuAttesi ? ', e i primi due menù' : ', nessun menù'}`, Boolean(c) && mm.ok, JSON.stringify(mm));
      }
      // Sulla fattura SENZA dubbi la regola del Designer resta: la prima riga della codifica intera sopra la barra.
      const senzaDubbi = stato.coda.find(c => c.Blocco !== 'AAutomatica' && c.Blocco !== 'Eccezioni' && c.Famiglia && !c.DaGuardare && !c.MotivoBlocco
        && righeDi(c.Chiave).length && righeDi(c.Chiave).every(r => r.Colore === 'verde' && r.Commessa && r.Fase && r.Attivita && r.Lavorazione));
      if (senzaDubbi) await apriFattura(M.pagina, senzaDubbi.Chiave);
      const prova = await M.pagina.evaluate(() => {
        const blocco = document.querySelector('.gf-codifica-tutta') || document.querySelector('.gf-riga-codifica');
        const fondo = blocco ? Math.max(...[...blocco.querySelectorAll('select')].map(x => x.getBoundingClientRect().bottom)) : null;
        const barra = document.querySelector('.gf-scelte');
        return { dubbi: document.querySelector('#gf-dubbi')?.dataset.dubbi, fondo: fondo && Math.round(fondo), barra: barra && Math.round(barra.getBoundingClientRect().top) };
      });
      registro.controlla('fattura senza dubbi: la prima riga della codifica è intera sopra la barra', Boolean(senzaDubbi) && prova.dubbi === '0' && prova.fondo !== null && prova.fondo <= prova.barra + 1,
        `${senzaDubbi ? senzaDubbi.Numero : 'nessuna fattura senza dubbi nel banco'}: ${JSON.stringify(prova)}`);

      // ---------------------------------------------------------------- 5 proposta
      registro.titolo('5 «proposta»');
      const una = stato.coda.find(c => righeDi(c.Chiave).length === 1 && righeDi(c.Chiave)[0].Commessa && c.Blocco !== 'AAutomatica');
      await apriFattura(M.pagina, una.Chiave);
      const etich = () => M.pagina.$$eval('.gf-codifica-tutta .gf-etichetta', x => x.map(y => y.textContent.replace(/\s+/g, ' ').trim()));
      const e0 = await etich();
      registro.controlla('fattura a riga sola: le quattro etichette dicono «· proposta»', e0.length === 4 && e0.every(t => / · proposta$/.test(t)), e0.join(' | '));
      registro.controlla('«· proposta» in 15 px app-testo-2', await stile(M.pagina, '.gf-proposta', 'fontSize') === '15px');
      const nuovaFase = await M.pagina.$$eval('.gf-codifica-tutta [data-campo="fase"] option', x => x.map(o => o.value).filter(Boolean));
      const altraFase = nuovaFase.find(f => f !== righeDi(una.Chiave)[0].Fase);
      await M.pagina.selectOption('.gf-codifica-tutta [data-campo="fase"]', altraFase).catch(() => {});
      await attesa(300);
      const e1 = await etich();
      registro.controlla('cambiata la fase restano «proposta» solo la commessa; fase, attività e lavorazione no',
        e1.length === 4 && / · proposta$/.test(e1[0]) && e1.slice(1).every(t => !/proposta/.test(t)), e1.join(' | '));

      // ---------------------------------------------------------------- 6 righe diverse
      registro.titolo('6 «— righe diverse —»');
      await apriFattura(M.pagina, k101);
      const rg = righeDi(k101).map(r => ({ commessa: r.Commessa, fase: r.Fase, attivita: r.Attivita, lavorazione: r.Lavorazione }));
      const misto = ['commessa', 'fase', 'attivita', 'lavorazione'].filter((c, i, tutti) => rg[0][c] !== rg[1][c] || tutti.slice(0, i).some(p => rg[0][p] !== rg[1][p]));
      await M.pagina.check('input[name="gf-modo"][value="tutta"]').catch(() => {});
      await attesa(400);
      const prime = await M.pagina.$$eval('.gf-codifica-tutta select', x => x.map(s => ({ c: s.dataset.campo, v: s.value, p: s.options[0].textContent.trim() })));
      registro.controlla('i campi dove le due righe non coincidono partono vuoti con «— righe diverse —»',
        misto.length > 0 && prime.every(s => (misto.includes(s.c) ? s.v === '' && s.p === '— righe diverse —' : s.v !== '' && s.p !== '— righe diverse —')), `misti: ${misto.join(',')} · ${JSON.stringify(prime)}`);
      registro.controlla('«Salva» spento: manca il campo', await M.pagina.$('#gf-salva[disabled]') !== null);

      // ---------------------------------------------------------------- 7 manca
      registro.titolo('7 «Per salvare manca: …»');
      const A = await dispositivo('Anna Galli');
      await vai(A, '#/giro-fatture', '.gf-riga');
      const k106 = stato.coda[6].Chiave; // senza proposta
      await apriFattura(A.pagina, k106);
      const frase = () => testo(A.pagina, '#gf-manca');
      const f0 = (await frase()).trim();
      registro.controlla('nessuna proposta: «Per salvare mancano: commessa, fase, attività, lavorazione.»', f0 === 'Per salvare mancano: commessa, fase, attività, lavorazione.', f0);
      const lav = await A.pagina.evaluate(async () => (await import('./modules/giro-fatture/servizio.js')).chiama('scelte')).then(s => s.lavorazioni[0]);
      const campo = k => `.gf-codifica-tutta [data-campo="${k}"]`;
      const cantiere = (await A.pagina.$$eval(`${campo('commessa')} option`, x => x.map(o => o.value))).find(v => v && v !== 'UFF' && v !== '__altra');
      await A.pagina.selectOption(campo('commessa'), cantiere).catch(() => {});
      await A.pagina.selectOption(campo('fase'), lav.fase).catch(() => {});
      await A.pagina.selectOption(campo('attivita'), lav.attivita).catch(() => {});
      await attesa(300);
      const f1 = (await frase()).trim();
      registro.controlla('scelte commessa, fase e attività: «Per salvare manca: lavorazione.»', f1 === 'Per salvare manca: lavorazione.', f1);
      registro.controlla('15 px, colori dell\'attesa', await stile(A.pagina, '#gf-manca', 'fontSize') === '15px' && await stile(A.pagina, '#gf-manca', 'color') === await A.pagina.evaluate(() => { const d = document.createElement('i'); d.style.color = 'var(--app-attesa-testo)'; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; }));
      registro.controlla('il campo che manca ha il bordo «manca» (app-attesa)', await stile(A.pagina, campo('lavorazione'), 'borderTopColor') === await A.pagina.evaluate(() => { const d = document.createElement('i'); d.style.color = 'var(--app-attesa)'; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; }));
      await A.pagina.click('#gf-manca').catch(() => {});
      registro.controlla('un tocco porta alla lavorazione', await A.pagina.evaluate(() => document.activeElement && document.activeElement.dataset.campo) === 'lavorazione');

      // ---------------------------------------------------------------- 8 errore sotto la barra
      registro.titolo('8 L\'errore sta sotto la barra (n. 55 e 56)');
      await A.pagina.selectOption(campo('lavorazione'), lav.codice).catch(() => {});
      await A.pagina.waitForSelector('#gf-salva:not([disabled])', { timeout: 5000 }).catch(() => {});
      let rifiuta = true;
      await A.contesto.route(u => u.pathname.endsWith('/giro-fatture'), async rotta => {
        const corpo = rotta.request().postData() || '';
        if (rifiuta && /"azione":"decidi"/.test(corpo)) {
          await rotta.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ esito: 'commessa_non_trovata' }) });
        } else await rotta.continue();
      });
      await A.pagina.click('#gf-salva').catch(() => {});
      await A.pagina.waitForSelector('.gf-errore-comando', { timeout: 8000 }).catch(() => {});
      const err = await A.pagina.$eval('.gf-errore-comando', x => ({ testo: x.innerText.replace(/\s+/g, ' ').replace(/ ×$/, '').trim(), y: x.getBoundingClientRect().y, dentro: Boolean(x.closest('.gf-scelte')) })).catch(() => null);
      const btn = await casella(A.pagina, '#gf-salva');
      registro.controlla('«Non salvata. Commessa non presente nell\'elenco: avvisa Francesco Lando.» e basta, senza il nome della fattura',
        // Il banco sostituisce i nomi veri nei file serviti: «Francesco Lando» arriva come «Persona di prova».
        err && /^Non salvata\. Commessa non presente nell'elenco: avvisa (Francesco Lando|Persona di prova)\.$/.test(err.testo), err && err.testo);
      registro.controlla('sta dentro la barra, sotto «Salva»', err && err.dentro && btn && err.y > btn.b - 1, `${err && Math.round(err.y)} contro ${btn && Math.round(btn.b)}`);
      registro.controlla('non in testa alla pagina', !/Non salvata/.test(await testo(A.pagina, '.gf-sopra')));
      registro.controlla('«avvisa Francesco Lando» è la frase di tutta l\'app (servizio.js)', /Non salvata\. Commessa non presente nell\\'elenco: avvisa Francesco Lando\./.test(fs.readFileSync(path.join(RADICE, 'modules', 'giro-fatture', 'servizio.js'), 'utf8')));
      // cambio di fattura: l'errore sparisce e non torna
      const altra = stato.coda[8].Chiave;
      await apriFattura(A.pagina, altra);
      await apriFattura(A.pagina, k106);
      registro.controlla('cambiando fattura l\'errore sparisce (n. 56)', await A.pagina.$('.gf-errore-comando') === null);
      // salvataggio riuscito: l'errore sparisce
      await A.pagina.selectOption(campo('commessa'), cantiere).catch(() => {});
      await A.pagina.selectOption(campo('fase'), lav.fase).catch(() => {});
      await A.pagina.selectOption(campo('attivita'), lav.attivita).catch(() => {});
      await A.pagina.selectOption(campo('lavorazione'), lav.codice).catch(() => {});
      await A.pagina.click('#gf-salva').catch(() => {});
      await A.pagina.waitForSelector('.gf-errore-comando', { timeout: 8000 }).catch(() => {});
      const di = await A.pagina.$('.gf-errore-comando') !== null;
      rifiuta = false;
      await A.pagina.click('#gf-salva').catch(() => {});
      for (let i = 0; i < 24 && !stato.decisioni.some(x => x.Chiave === k106); i += 1) await attesa(250);
      await attesa(600);
      registro.controlla('l\'errore torna se il rifiuto si ripete, e sparisce al primo salvataggio riuscito (n. 56)', di && await A.pagina.$('.gf-errore-comando') === null && stato.decisioni.some(x => x.Chiave === k106), `errore visto ${di}, eventi ${stato.decisioni.filter(x => x.Chiave === k106).length}`);

      // ---------------------------------------------------------------- 9 Codificata e barra per ruolo
      registro.titolo('9 «Codificata» e il numero della barra');
      const colore = await A.pagina.evaluate(k => { const r = document.querySelector(`.gf-riga[data-chiave="${CSS.escape(k)}"] .gf-stato`); const d = document.createElement('i'); d.style.color = 'var(--app-bordo-azione)'; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return r ? { t: r.textContent.trim(), c: getComputedStyle(r).color, atteso: c } : null; }, k106).catch(() => null);
      registro.controlla('la riga salvata dice «Codificata» in app-bordo-azione (non app-azione)', colore && /Codificata/.test(colore.t) && colore.c === colore.atteso, JSON.stringify(colore));
      registro.controlla('Anna (codifica): equazione con Da codificare 50 e Da autorizzare 1', await numero(A.pagina, 'da-codificare') === 50 && await numero(A.pagina, 'codificate') === 1, `${await numero(A.pagina, 'da-codificare')} e ${await numero(A.pagina, 'codificate')}`);
      const voceA = await A.pagina.$eval('#barra-moduli .voce-moduli[data-modulo="giro-fatture"]', x => x.innerText).catch(() => '');
      registro.controlla('Anna: la barra conta Da codificare (50)', /\b50\b/.test(voceA), voceA.replace(/\n/g, ' '));
      await vai(M, '#/giro-fatture', '.gf-riga');
      await attesa(1500);
      const voceM = await M.pagina.$eval('#barra-moduli .voce-moduli[data-modulo="giro-fatture"]', x => x.innerText).catch(() => '');
      registro.controlla('Mario (autorizza): la barra conta Da codificare + Da autorizzare (51)', /\b51\b/.test(voceM), voceM.replace(/\n/g, ' '));

      // ---------------------------------------------------------------- 10 Da pagare
      registro.titolo('10 «Da pagare»: In contabilità');
      banco.archivioGiro.registra();
      const P = await dispositivo('Paola Riva');
      await vai(P, '#/da-pagare', '.dp-elenco');
      const th = await P.pagina.$$eval('.dp-elenco th', x => x.map(y => y.textContent.trim())).catch(() => []);
      registro.controlla('l\'intestazione è «In contabilità», non «Matrix»', th.includes('In contabilità') && !th.includes('Matrix'), th.join(', '));
      const celle = await P.pagina.$$eval('.dp-elenco tbody tr', x => x.map(r => r.children[7] && r.children[7].textContent.trim())).catch(() => []);
      registro.controlla('i valori sono «registrata» o «non ancora»', celle.length > 0 && celle.every(c => c === 'registrata' || c === 'non ancora'), [...new Set(celle)].join(', '));

      // ---------------------------------------------------------------- 11 Stato fatture
      registro.titolo('11 Stato fatture: il menù Stato non cambia');
      const r = await M.pagina.evaluate(async () => {
        const sv = await import('./modules/stato-fatture/servizio.js');
        return { menu: sv.statiDelMenu({ stati: ['Da pagare', 'Autorizzata, ancora da pagare', 'Scaduta', 'Scaduta, autorizzata', 'Pagata', 'Nota di credito'] }), diviso: typeof sv.filtriPerServer };
      });
      registro.controlla('il menù ha «Scaduta» intera, come prima del primo giro', JSON.stringify(r.menu) === JSON.stringify(['Da pagare', 'Autorizzata, ancora da pagare', 'Scaduta', 'Pagata', 'Nota di credito']) && r.diviso === 'undefined', r.menu.join(' | '));
      const sorg = fs.readFileSync(path.join(RADICE, 'modules', 'stato-fatture', 'index.js'), 'utf8');
      registro.controlla('«Scaduta, da decidere» ha il rosso e il segno di «Scaduta»', /'Scaduta, da decidere': \{ classe: 'sf-stato-scaduta', segno: 'triangolo' \}/.test(sorg));
      registro.controlla('la pillola «Scaduta, autorizzata» non cambia (classe e segno ◭)', /'Scaduta, autorizzata': \{ classe: 'sf-stato-scaduta-autorizzata', segno: 'triangoloMezzo' \}/.test(sorg));

      // ---------------------------------------------------------------- 12 secondo giro: automatiche, non registrata, famiglia
      registro.titolo('12 Autorizzate in automatico (chiuso), «Non registrata», famiglia');
      await M.pagina.selectOption('#gf-filtro', 'tutte').catch(() => {});
      await attesa(400);
      const aut = await M.pagina.$eval('details.gf-gruppo-chiuso', x => ({ aperto: x.open, t: x.querySelector('h3').textContent.trim(), pulsanti: x.querySelectorAll('.gf-gruppo-testa .btn').length, righe: x.querySelectorAll('.gf-riga').length })).catch(() => null);
      registro.controlla('«Autorizzate in automatico · 9»: chiuso all\'ingresso, senza pulsanti, 9 righe dentro', aut && aut.aperto === false && /^Autorizzate in automatico · 9$/.test(aut.t) && aut.pulsanti === 0 && aut.righe === 9, JSON.stringify(aut));
      await aiuto.riapriElenco(M.pagina);
      await M.pagina.click('details.gf-gruppo-chiuso summary').catch(() => {});
      registro.controlla('si apre al tocco', await M.pagina.$eval('details.gf-gruppo-chiuso', x => x.open).catch(() => false));
      const ultimo = await M.pagina.$$eval('.gf-gruppo-testa h3', x => x.map(y => y.textContent.trim().replace(/ · \d+$/, '')).pop());
      registro.controlla('è l\'ultimo dei gruppi', ultimo === 'Autorizzate in automatico', ultimo);
      // «Non registrata»: la lista dice che il giro ha rifiutato l'ultima decisione di una fattura da fare.
      const R = await dispositivo('Mario Rossi');
      let chiaveRifiutata = '';
      await R.contesto.route(u => u.pathname.endsWith('/giro-fatture'), async rotta => {
        const corpo = rotta.request().postData() || '';
        const giro = /"azione":"giro"/.test(corpo);
        if (!giro && !/"azione":"scheda"/.test(corpo)) return rotta.continue();
        const risposta = await rotta.fetch();
        const j = await risposta.json();
        if (giro) {
          const f0 = (j.fatture || []).find(x => x.daFare);
          if (f0) { chiaveRifiutata = f0.chiave; f0.registrazione = 'rifiutata'; f0.motivoRifiuto = 'commessa non nell\'elenco'; }
        } else if (j.fattura && j.fattura.chiave === chiaveRifiutata) {
          j.fattura.registrazione = 'rifiutata'; j.fattura.motivoRifiuto = 'commessa non nell\'elenco';
        }
        await rotta.fulfill({ response: risposta, json: j });
      });
      await vai(R, '#/giro-fatture', '.gf-riga');
      await attesa(600);
      const pill = await R.pagina.$eval('.gf-rif', x => ({ t: x.textContent.trim(), bordo: getComputedStyle(x).borderTopWidth, col: getComputedStyle(x).borderTopColor })).catch(() => null);
      registro.controlla('la riga porta la pillola «Non registrata» col bordo di 2 px', pill && pill.t === 'Non registrata' && pill.bordo === '2px', JSON.stringify(pill));
      await R.pagina.click('.gf-rif').catch(() => {});
      await R.pagina.waitForSelector('.gf-nota-stato[data-registrazione="rifiutata"]', { timeout: 8000 }).catch(() => {});
      const nota = await testo(R.pagina, '.gf-nota-stato[data-registrazione="rifiutata"]');
      registro.controlla('nella scheda: «Non registrata dal giro: commessa non nell\'elenco. Ripeti la decisione.»', nota.replace(/\s+/g, ' ').trim() === 'Non registrata dal giro: commessa non nell\'elenco. Ripeti la decisione.', nota);
      const nn = {};
      for (const id of ['fatture', 'da-codificare', 'codificate', 'autorizzate', 'non-autorizzate', 'rinviate']) nn[id] = await numero(R.pagina, id);
      registro.controlla('la fattura resta nell\'addendo di prima e la somma torna (60 = 50 + 1 + 9: la codifica di Anna del punto 9 è già in banco)', nn.fatture === 60 && nn.fatture === nn['da-codificare'] + nn.codificate + nn.autorizzate + nn['non-autorizzate'] + nn.rinviate, JSON.stringify(nn));
      registro.controlla('non c\'è una cella «non registrate» nell\'equazione', !/non registrate/i.test(await testo(R.pagina, '.gf-numeri')));
      await R.pagina.click('.gf-ufficio summary').catch(() => {});
      const ufficio = await testo(R.pagina, '.gf-ufficio');
      registro.controlla('«Per l\'ufficio» dice «Famiglia» con la sua parola (lettera e significato)', /Famiglia\s+[ABCD] · /.test(ufficio.replace(/\n/g, ' ')) || /Famiglia\s*—/.test(ufficio.replace(/\n/g, ' ')), ufficio.replace(/\n/g, ' '));
    } finally {
      for (const t of aperti) await t.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  },
};
