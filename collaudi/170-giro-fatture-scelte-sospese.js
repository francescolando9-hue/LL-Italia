// Collaudo 170 — Giro fatture: le scelte perse alla chiusura si dicono alla riapertura.
// Banco dei collaudi 131 e 132 (pagina-giro-fatture.js): funzioni vere, archivio finto. DATI INVENTATI.
//
// Il guasto, lo stesso del SAL (166) e di Decisioni (169): chi ricarica nei 6 secondi di «Annulla», o con la coda in
// viaggio, fa partire le scelte con `keepalive`, ma il browser a volte le perde prima della rete. Qui la perdita è messa
// apposta: la pagina chiama `fetch` con `keepalive` e non parte niente.
//
// PREVISIONE, scritta prima di girarlo (sul codice della 0.80.1 manca la frase: falliscono 1, 3, 5, 6, 7, 8 e 9;
// fallisce anche 10, perché scelte-sospese.js lì non c'è).
//   1  autorizzazione persa: alla riapertura la fattura è da autorizzare; passati i 15 secondi l'avviso dice quale non è
//      partita; nessun evento; ridata, l'avviso va via, si scrive UN evento e sul dispositivo non resta niente;
//      sul dispositivo né il fornitore né la chiave;
//   2  arrivata: tace e dimentica;
//   3  codifica persa: lo dice;
//   4  «Annulla» e poi ricarica: niente sul dispositivo, nessun avviso;
//   5  blocco perso: 14 autorizzazioni in un avviso solo; ridata una, 13; e con due perse, ridata una resta la frase al singolare;
//   6  codifica e autorizzazione di seguito, tutte e due perse: le dice tutte e due;
//   7  rinvio arrivato e autorizzazione data sopra persa: dice solo l'autorizzazione;
//   8  il giro non si legge: nessun avviso e resta ricordata; alla lettura dopo lo dice;
//   9  chiuso con «×» l'avviso non torna;
//  10  l'evento atteso calcolato dall'app è quello della funzione.
// Nella forma nuova il nome della fattura nell'avviso la apre (casi 1 e 5).
const path = require('path');
const { pathToFileURL } = require('url');
const aiuto = require('./aiuto');
const { creaPagina, scegliFiltro } = require('./pagina-giro-fatture');

const PORTA = aiuto.PORTA_APP + 96; // +96 app, +97 funzioni
const CHIAVE = 'llitalia.giro-fatture.scelte-sospese';
const AVVISO = '.gf-avviso[data-caso="scelta_persa"]';

module.exports = {
  nome: 'Giro fatture: le scelte perse alla chiusura si dicono alla riapertura, e niente parte senza un tocco',

  async esegui({ browser, registro }) {
    const { conPagina: conBanco } = creaPagina({ browser, registro, porta: PORTA });
    const conPagina = fai => conBanco(async b => {
      const { p, premi } = b;
      await p.addInitScript(() => {
        const vera = window.fetch;
        window.fetch = (u, o) => (o && o.keepalive && localStorage.getItem('prova.perdi') === 'si'
          ? new Promise((_, no) => { if (o.signal) o.signal.addEventListener('abort', () => no(new DOMException('persa', 'AbortError'))); }) : vera(u, o));
      });
      const ricarica = async () => { await p.reload(); await p.waitForSelector('.gf-fattura', { timeout: 20000 }); };
      await ricarica();
      await fai({
        ...b,
        ricarica,
        perdi: si => p.evaluate(v => localStorage.setItem('prova.perdi', v), si ? 'si' : 'no'),
        ricordo: () => p.evaluate(k => localStorage.getItem(k) || '', CHIAVE),
        invecchia: ms => p.evaluate(([k, n]) => {
          const v = JSON.parse(localStorage.getItem(k) || '{}');
          for (const x of Object.values(v)) x.quando -= n;
          if (Object.keys(v).length) localStorage.setItem(k, JSON.stringify(v));
        }, [CHIAVE, ms]),
        perse: (ms = 8000) => p.waitForSelector(AVVISO, { timeout: ms }).then(() => p.$$eval(`${AVVISO} > span`, x => x.map(y => y.innerText.trim()))).catch(() => []),
        firma: () => p.waitForTimeout(700),
        blocco: async id => { await premi(`.gf-blocco-gruppo[data-gruppo="${id}"]`); await p.waitForSelector('#gf-conferma-blocco'); },
      });
    });
    const uguali = (x, y) => JSON.stringify(x) === JSON.stringify(y);
    const PERSA_A = nome => `L'autorizzazione per ${nome} non è partita: ridalla.`;
    const PERSA_C = nome => `La codifica per ${nome} non è partita: ridalla.`;

    registro.titolo('1 Autorizzazione persa');
    await conPagina(async ({ p, apri, scelta, eventi, nomeDi, perdi, ricordo, ricarica, perse, firma, finoA }) => {
      const k = await apri('101/2026');
      await perdi(true);
      await scelta('a');
      await firma();
      const r = await ricordo();
      registro.controlla('sul dispositivo né il fornitore né la chiave della fattura', r !== '' && !r.includes(k) && !r.includes(nomeDi(k).split(' ')[0]) && !r.includes('101/2026'), r.slice(0, 160));
      await ricarica();
      registro.controlla('appena riaperta, ancora nessun avviso', (await perse(3000)).length === 0);
      let dette = await perse(20000);
      registro.controlla('passati i 15 secondi dice quale non è partita', uguali(dette, [PERSA_A(nomeDi(k))]), dette.join(' / '));
      registro.controlla('nessun evento senza tocco', eventi().length === 0, String(eventi().length));
      await apri('103/2026');
      await p.click(`${AVVISO} .gf-avviso-fattura`, { timeout: 3000 }).catch(() => {});
      const aperta = await p.waitForSelector(`.gf-fattura[data-chiave="${k}"]`, { timeout: 8000 }).then(() => true).catch(() => false);
      registro.controlla('il nome nell\'avviso apre quella fattura, e l\'avviso resta', aperta && uguali(await perse(500), [PERSA_A(nomeDi(k))]) && eventi().length === 0);
      await perdi(false);
      await apri('101/2026');
      await scelta('a');
      dette = await perse(500);
      registro.controlla('ridata, l\'avviso va via', dette.length === 0, dette.join(' / '));
      await finoA(() => eventi(k).length > 0);
      registro.controlla('un evento solo, e sul dispositivo non resta niente', await finoA(async () => await ricordo() === '', 20) && eventi().length === 1, `${eventi().length} eventi ${await ricordo()}`);
    });

    registro.titolo('2 Arrivata: tace e dimentica');
    await conPagina(async ({ p, apri, scelta, eventi, ricordo, ricarica, invecchia, perse, firma, finoA }) => {
      const k = await apri('101/2026');
      await scelta('a');
      await firma();
      const prima = await ricordo();
      await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
      await finoA(() => eventi(k).length === 1);
      // La risposta non è mai tornata: il ricordo è ancora lì.
      await p.evaluate(([c, v]) => localStorage.setItem(c, v), [CHIAVE, prima]);
      await invecchia(16000);
      await ricarica();
      registro.controlla('nessun avviso, niente resta, un evento solo', (await perse(4000)).length === 0 && await ricordo() === '' && eventi().length === 1, `${eventi().length} ${await ricordo()}`);
    });

    registro.titolo('3 Codifica persa');
    await conPagina(async ({ apri, scelta, eventi, nomeDi, perdi, ricarica, invecchia, perse, firma }) => {
      const k = await apri('102/2026');
      await perdi(true);
      await scelta('c');
      await firma();
      await invecchia(16000);
      await ricarica();
      const dette = await perse();
      registro.controlla('lo dice', uguali(dette, [PERSA_C(nomeDi(k))]) && eventi().length === 0, dette.join(' / '));
    });

    registro.titolo('4 «Annulla» e poi ricarica');
    await conPagina(async ({ p, apri, scelta, ricordo, ricarica, perse, firma }) => {
      await apri('101/2026');
      await scelta('a');
      await firma();
      await p.$eval('#gf-annulla-scelta', x => x.click());
      await p.waitForTimeout(400);
      const dopo = await ricordo();
      await ricarica();
      registro.controlla('niente sul dispositivo, nessun avviso', dopo === '' && (await perse(3000)).length === 0, dopo);
    });

    registro.titolo('5 Blocco perso');
    await conPagina(async ({ p, apri, scelta, blocco, regole, eventi, ricarica, invecchia, perse, firma }) => {
      regole.push({ azione: 'blocco', volte: 1, giu: true, ritardo: 60000 });
      await blocco('pronte');
      await p.click('#gf-conferma-blocco');
      await firma();
      await invecchia(16000);
      await ricarica();
      const dette = await perse();
      registro.controlla('14 autorizzazioni in un avviso solo', dette.length === 1 && /^14 autorizzazioni non sono partite, ridalle: .+ e altre 11\.$/.test(dette[0]) && eventi().length === 0, dette.join(' / '));
      registro.controlla('dei tre nomi in vista ognuno è un comando', await p.$$eval(`${AVVISO} .gf-avviso-fattura`, x => x.length) === 3);
      registro.controlla('l\'avviso è rosso', await p.$eval(AVVISO, x => x.classList.contains('avviso-errore') && !x.classList.contains('avviso-attenzione')).catch(() => false));
      await apri('101/2026');
      await scelta('a');
      const poi = await perse(500);
      registro.controlla('ridata una, numero e nomi si aggiornano', poi.length === 1 && /^13 autorizzazioni non sono partite, ridalle: .+ e altre 10\.$/.test(poi[0]) && !poi[0].includes('101/2026'), poi.join(' / '));
    });
    await conPagina(async ({ p, apri, scelta, chiaveDi, nomeDi, blocco, regole, ricarica, invecchia, perse, firma }) => {
      const due = [chiaveDi('101/2026'), chiaveDi('103/2026')];
      regole.push({ azione: 'blocco', volte: 1, giu: true, ritardo: 60000 });
      await blocco('pronte');
      await p.$$eval('.gf-in-blocco:checked', (x, kk) => x.forEach(y => { if (!kk.includes(y.value)) y.click(); }), due);
      await p.click('#gf-conferma-blocco');
      await firma();
      await invecchia(16000);
      await ricarica();
      const dette = await perse();
      registro.controlla('due perse: il totale e i due nomi', uguali(dette, [`2 autorizzazioni non sono partite, ridalle: ${due.map(nomeDi).join(', ')}.`]), dette.join(' / '));
      await apri('101/2026');
      await scelta('a');
      const poi = await perse(500);
      registro.controlla('ridata una, la frase passa al singolare', uguali(poi, [PERSA_A(nomeDi(due[1]))]), poi.join(' / '));
    });

    registro.titolo('6 Codifica e autorizzazione di seguito, perse tutte e due');
    await conPagina(async ({ p, apri, scelta, regole, eventi, nomeDi, perdi, ricarica, invecchia, perse, firma }) => {
      await scegliFiltro(p, '#gf-filtro', 'tutte');
      // La codifica resta in viaggio e non arriva; l'autorizzazione è con «Annulla» quando la pagina si chiude.
      regole.push({ azione: 'blocco', volte: 1, giu: true, ritardo: 60000 }, { azione: 'decidi', volte: 1, giu: true, ritardo: 60000 });
      const k = await apri('102/2026');
      await scelta('c');
      await p.waitForTimeout(6500);
      await p.evaluate(async kk => { const r = document.querySelector(`.gf-riga[data-chiave="${kk}"]`); if (r) r.click(); }, k);
      await p.waitForTimeout(500);
      // La scheda aspetta la codifica in viaggio: l'autorizzazione si dà dal blocco delle pronte.
      await aiuto.riapriElenco(p).catch(() => {});
      await p.click('.gf-blocco-gruppo[data-gruppo="pronte"]');
      await p.waitForSelector('#gf-conferma-blocco');
      await p.$$eval('.gf-in-blocco:checked', (x, kk) => x.forEach(y => { if (y.value !== kk) y.click(); }), k);
      await perdi(true);
      await p.click('#gf-conferma-blocco');
      await firma();
      await invecchia(16000);
      await ricarica();
      const dette = await perse();
      registro.controlla('dice la codifica e l\'autorizzazione', uguali(dette, [PERSA_C(nomeDi(k)), PERSA_A(nomeDi(k))]) && eventi().length === 0, dette.join(' / '));
    });

    registro.titolo('7 Rinvio arrivato, autorizzazione data sopra persa');
    await conPagina(async ({ p, apri, scelta, eventi, nomeDi, perdi, ricarica, invecchia, perse, firma, finoA }) => {
      await scegliFiltro(p, '#gf-filtro', 'tutte');
      const k = await apri('101/2026');
      await p.keyboard.press('r');
      await p.fill('#gf-testo', 'Rinvio di prova');
      await p.click('#gf-conferma-testo');
      await finoA(() => eventi(k).length === 1);
      await apri('101/2026');
      await p.waitForSelector('#gf-autorizza:not([disabled])');
      await perdi(true);
      await scelta('a');
      await firma();
      await invecchia(16000);
      await ricarica();
      const dette = await perse();
      registro.controlla('dice solo l\'autorizzazione', uguali(dette, [PERSA_A(nomeDi(k))]) && eventi(k).length === 1, dette.join(' / '));
    });

    registro.titolo('8 Il giro non si legge');
    await conPagina(async ({ p, apri, scelta, regole, nomeDi, perdi, ricordo, ricarica, invecchia, perse, firma }) => {
      const k = await apri('101/2026');
      await perdi(true);
      await scelta('a');
      await firma();
      await ricarica();
      regole.push({ azione: 'giro', volte: 1, giu: true });
      let dette = await perse(18000);
      registro.controlla('nessun avviso, di nessun tipo, e resta ricordata', dette.length === 0 && await p.$('.gf-avviso') === null && await ricordo() !== '', dette.join(' / '));
      regole.length = 0; // senza la rilettura il guasto resta lì, e colpirebbe la ricarica
      await invecchia(16000);
      await ricarica();
      dette = await perse();
      registro.controlla('alla lettura dopo lo dice', uguali(dette, [PERSA_A(nomeDi(k))]), dette.join(' / '));
    });

    registro.titolo('9 Chiuso con «×»');
    await conPagina(async ({ p, apri, scelta, nomeDi, perdi, ricordo, ricarica, invecchia, perse, firma }) => {
      const k = await apri('101/2026');
      await perdi(true);
      await scelta('a');
      await firma();
      await invecchia(16000);
      await ricarica();
      const dette = await perse();
      await p.click(`${AVVISO} .gf-chiudi-avviso`).catch(() => {});
      await p.waitForTimeout(300);
      const resta = await ricordo();
      await ricarica();
      const dopo = await perse(3000);
      registro.controlla('c\'era, e chiuso con «×» non torna', uguali(dette, [PERSA_A(nomeDi(k))]) && resta === '' && dopo.length === 0, `prima: ${dette.join(' / ') || 'nessun avviso'}; dopo: ${dopo.join(' / ') || 'nessuno'}; sul dispositivo: ${resta || 'niente'}`);
    });

    registro.titolo('10 L\'evento atteso è quello della funzione');
    await conPagina(async ({ p, chiaveDi }) => {
      const { idDerivato } = await import(pathToFileURL(path.join(__dirname, '..', 'funzioni', 'src', 'giro-fatture.js')).href);
      const id = '3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b';
      const k = chiaveDi('101/2026');
      const app = await p.evaluate(async x => (await import('./modules/giro-fatture/scelte-sospese.js')).eventoDecisione(...x), [id, k]).catch(e => e.message);
      registro.controlla('uguale', app === idDerivato(id, k, 'Autorizzazione'), app);
    });
  },
};
