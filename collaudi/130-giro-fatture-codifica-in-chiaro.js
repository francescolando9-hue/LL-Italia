// Collaudo 130 — Giro fatture: si autorizza ciò che si vede (23/12/2026).
// Fonte: verdetto del Designer del 23/12/2026 09:15, §1.1 (codifica in chiaro sopra i dubbi), §1.2 (codifica ferma come
// testo), §1.3 (avviso unito) e §3 (larghezze con l'elenco aperto).
//
// Banco: creaBanco({ giroFatture: true }), archivio finto del giro (DATI INVENTATI), un banco nuovo per ogni parte.
//
// PREVISIONE, scritta prima di girarlo:
//   1  a 1366 × 768 e a 1536 × 864, la 102/2026 codificata riga per riga e riaperta: «Autorizza» acceso, la codifica in chiaro
//      (una voce per ogni codifica diversa) tutta sopra la barra e prima dei dubbi, senza scorrere; sotto restano i menù.
//      Cambiata una lavorazione: la codifica in chiaro non c'è, c'è «Conferma la codifica» e non «Autorizza»; rimessa com'era,
//      tornano la codifica in chiaro e «Autorizza». La 105/2026 con una codifica sola: i quattro campi come testo.
//   2  la 102/2026 autorizzata da una persona: nessun menù, nessuna scelta «per tutta la fattura / per riga», la codifica in
//      chiaro in alto e quella di ogni riga nella tabella, la frase nuova, nessuna frase «Se la commessa è sbagliata…»;
//   3  la codifica della 102 cade con l'autorizzazione in coda: un avviso solo, con la seconda frase in coda, e un solo
//      «Riprova», che scrive le 3 codifiche e nessuna autorizzazione; lo stesso con la 102 aperta, sotto i comandi;
//      un blocco di 25 codifiche che cade con 35 autorizzazioni in coda: un riquadro, coi nomi delle 21 autorizzazioni non partite, 14 scritte;
//      aperta un'altra fattura, l'avviso con le due frasi resta, in testa e col nome, e «Riprova» va ancora;
//      codifica rifiutata perché la fattura è già autorizzata, o già codificata dal giro: la frase «va ridata dopo la codifica»
//      non è vera e non c'è; l'autorizzazione ferma si dice in un avviso a parte, tranne sulla già autorizzata (Designer,
//      23/12/2026 12:14): lì non c'è niente da ridare;
//   5  in Matrix, con due codifiche dell'app di cui una rifiutata: a video c'è la codifica del giro, quella che si manda;
//   4  con l'elenco aperto a 1328, 1341, 1366, 1440, 1519 e 1520: niente esce a destra, i pulsanti della barra stanno su
//      una riga dentro la scheda, nome e importo non si accavallano. Una regola sola da 1328 a 1519 (Designer, 23/12/2026
//      10:23): a 1328 230, 508 e 286; a 1341 243, 508 e 286; a 1366 268, 508 e 286; a 1440 296, 508 e 332; a 1520 296 e 560.
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');
const { scegliFiltro } = require('./pagina-giro-fatture');

const PORTA = aiuto.PORTA_APP + 52; // +52 app, +53 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));
const CODA = 'L\'autorizzazione non è partita: va ridata dopo la codifica.';

module.exports = {
  nome: 'Giro fatture: la codifica in chiaro dove si autorizza, l\'avviso unito, le larghezze con l\'elenco aperto',

  async esegui({ browser, registro }) {
    const conPagina = async (fai, { width = 1536, height = 864 } = {}) => {
      const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
      let t = null;
      try {
        t = await aiuto.nuovoTelefono(browser, { viewport: { width, height }, isMobile: false, hasTouch: false });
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
        const lavorazioni = await p.evaluate(async () => (await (await import('./modules/giro-fatture/servizio.js')).chiama('scelte')).lavorazioni);
        const nomi = new Map(lavorazioni.map(l => [l.codice, l.nome]));
        const inParole = x => [x.Commessa, x.Fase, x.Attivita, nomi.get(x.Lavorazione) || x.Lavorazione].filter(Boolean).join(' · ');
        await fai({
          p, regole, chiaveDi, finoA, premi, stato, inParole, lavorazioni,
          // Le voci attese in chiaro: ogni codifica diversa una volta, con le sue righe, nell'ordine delle righe.
          vociDi: righe => {
            const per = new Map();
            for (const x of [...righe].sort((a, b) => a.NumeroLinea - b.NumeroLinea)) per.set(inParole(x), (per.get(inParole(x)) || 0) + 1);
            return [...per].map(([c, n]) => `${c} · ${n} ${n === 1 ? 'riga' : 'righe'}`);
          },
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
          gruppo: async id => { await premi(`.gf-blocco-gruppo[data-gruppo="${id}"]`); await p.waitForSelector('#gf-conferma-blocco'); },
        });
      } catch (e) {
        registro.controlla('la parte arriva in fondo', false, String(e && e.message).split('\n').slice(0, 3).join(' '));
      } finally {
        if (t) await t.contesto.close().catch(() => {});
        await banco.chiudi();
      }
    };
    const tipi = ev => ev.map(x => (x.Tipo === 'Codifica' ? 'C' : x.Decisione)).join(' ');
    const CHIARA = '.gf-codifiche-date, .gf-codifica-data';

    for (const [width, height] of [[1366, 768], [1536, 864]]) {
      registro.titolo(`1 A ${width}: la codifica si vede dove si autorizza`);
      await conPagina(async ({ p, apri, scelta, eventi, testi, testo, vociDi }) => {
        const FONTE = /Proposta del giro|Nessuna proposta/;
        const misura = () => p.evaluate(sel => {
          const q = s => { const x = document.querySelector(s); return x ? x.getBoundingClientRect() : null; };
          const c = q(sel);
          const riquadro = document.querySelector('#gf-dubbi');
          const d = riquadro && riquadro.checkVisibility() ? riquadro.getBoundingClientRect() : null;
          const colonna = document.querySelector('[data-colonna="scheda"]');
          return {
            codifica: c && [Math.round(c.top), Math.round(c.bottom)], dubbi: d && Math.round(d.top), barra: Math.round(q('.gf-scelte').top),
            scorsa: colonna.scrollTop, menu: document.querySelectorAll('.gf-fattura select[data-campo]:not([disabled])').length,
          };
        }, CHIARA);
        const siVede = v => v.codifica !== null && v.scorsa === 0 && v.codifica[1] > v.codifica[0] && v.codifica[1] <= v.barra && (v.dubbi === null || v.dubbi < v.codifica[0]);
        const k = await apri('102/2026');
        await scelta('c');
        await apri('102/2026');
        await p.waitForSelector('#gf-autorizza:not([disabled])');
        const v = await misura();
        const voci = await testi('.gf-codifiche-date li');
        const attese = vociDi(eventi(k));
        registro.controlla('102/2026, «Autorizza» acceso: tutte le codifiche in chiaro, sopra la barra e dopo i dubbi (30/12/2026), senza scorrere', siVede(v) && attese.length > 1 && voci.join('|') === attese.join('|'), `${JSON.stringify(v)} · ${voci.join(' | ')} · attese ${attese.join(' | ')}`);
        registro.controlla('fra i dubbi non c\'è più da dove veniva la proposta: la codifica l\'ha data una persona', !FONTE.test(await testo('.gf-fattura')), await testo('#gf-dubbi'));
        registro.dice(`spazio libero fra la codifica e la barra a ${width}`, `${v.codifica ? v.barra - v.codifica[1] : '—'} px (una voce ne prende 22)`);
        registro.controlla('sotto restano i menù: si può ancora correggere, e la codifica non è ripetuta nelle righe', v.menu > 0 && await p.$('.gf-codifica-riga') === null, String(v.menu));
        // Una correzione a video, poi rimessa com'era.
        const campo = '.gf-riga-codifica [data-campo="lavorazione"]';
        const prima = await p.$eval(campo, x => x.value);
        const altra = await p.$eval(campo, x => [...x.options].map(o => o.value).find(y => y && y !== x.value) || '');
        await p.selectOption(campo, altra);
        registro.controlla('con una correzione non confermata: niente codifica in chiaro, niente «Autorizza», c\'è «Conferma la codifica»', altra !== '' && await p.$(CHIARA) === null && await p.$('#gf-autorizza') === null && await p.$('#gf-salva:not([disabled])') !== null && !FONTE.test(await testo('.gf-fattura')), altra);
        await p.selectOption(campo, prima);
        registro.controlla('rimessa com\'era: tornano la codifica in chiaro e «Autorizza»', await p.$(CHIARA) !== null && await p.$('#gf-autorizza:not([disabled])') !== null);
        // Una codifica sola per tutta la fattura.
        await apri('105/2026');
        const lav = await p.evaluate(async () => (await (await import('./modules/giro-fatture/servizio.js')).chiama('scelte')).lavorazioni[0]);
        await p.check('input[name="gf-modo"][value="tutta"]');
        for (const [n, x] of [['commessa', 'BOS'], ['fase', lav.fase], ['attivita', lav.attivita], ['lavorazione', lav.codice]]) await p.selectOption(`.gf-codifica-tutta [data-campo="${n}"]`, x);
        await p.click('#gf-salva');
        await apri('105/2026');
        await p.waitForSelector('#gf-autorizza:not([disabled])');
        const u = await misura();
        const campi = await testi('.gf-codifica-data [data-campo-testo]');
        registro.controlla('105/2026, una codifica sola: i quattro campi come testo, su una riga, sopra la barra e dopo i dubbi', siVede(u) && !FONTE.test(await testo('.gf-fattura')) && campi.join('|') === ['BOS', lav.fase, lav.attivita, lav.nome].join('|'), `${JSON.stringify(u)} · ${campi.join(' | ')} · ${await testo('#gf-dubbi')}`);
      }, { width, height });
    }

    registro.titolo('2 Autorizzata da una persona: testo al posto dei menù');
    await conPagina(async ({ p, apri, scelta, testo, testi, eventi, finoA, inParole, vociDi }) => {
      await scegliFiltro(p, '#gf-filtro', 'tutte');
      const k = await apri('102/2026');
      await scelta('c');
      await apri('102/2026');
      await p.waitForSelector('#gf-autorizza:not([disabled])');
      await scelta('a');
      await apri('102/2026');
      await finoA(() => eventi(k).length === 4);
      await p.waitForSelector('#gf-autorizzata-ferma');
      registro.controlla('nessun menù e nessuna scelta «per tutta la fattura / per riga»', await p.$('.gf-fattura [data-campo]') === null && await p.$('.gf-fattura select') === null && await p.$('.gf-modo, input[name="gf-modo"]') === null && await p.$('.gf-intesta-codifica') === null);
      const codifiche = eventi(k).filter(x => x.Tipo === 'Codifica').sort((a, b) => a.NumeroLinea - b.NumeroLinea);
      const attese = vociDi(codifiche);
      const righe = await p.$$eval('.gf-righe tbody tr', x => x.map(y => (y.querySelector('.gf-codifica-riga') || {}).textContent || ''));
      registro.controlla('la codifica in chiaro in alto è quella autorizzata, e ogni riga porta la sua', attese.length > 1 && (await testi('.gf-codifiche-date li')).join('|') === attese.join('|') && righe.length === 3 && righe.join('|') === codifiche.map(inParole).join('|'), righe.join(' | '));
      registro.controlla('la frase dice cosa fare', await testo('#gf-autorizzata-ferma') === 'Per correggere la codifica, la fattura va prima rinviata o non autorizzata.', await testo('#gf-autorizzata-ferma'));
      registro.controlla('nessuna frase «Se la commessa è sbagliata…»', !/Se la commessa è sbagliata/.test(await testo('.gf-fattura')) && await p.$('.gf-commessa-sbagliata') === null);
    });

    registro.titolo('3 La codifica cade con l\'autorizzazione in coda');
    for (const aperta of [false, true]) {
      await conPagina(async ({ p, apri, scelta, gruppo, regole, eventi, finoA, testi, premi, chiaveDi }) => {
        const dove = aperta ? 'con la 102/2026 aperta, sotto i comandi' : 'in testa, col nome';
        await scegliFiltro(p, '#gf-filtro', 'tutte'); // autorizzata a video, la 102 resta nell'elenco e si può riaprire
        const k = await apri('102/2026');
        await scelta('c');
        regole.push({ azione: 'decidi', volte: 1, ritardo: 3000, giu: true }, { azione: 'decidi', volte: 1, giu: true });
        await gruppo('pronte');
        await p.click('#gf-conferma-blocco');
        if (aperta) await premi(`.gf-riga[data-chiave="${chiaveDi('102/2026')}"]`);
        await finoA(() => eventi().length >= 14);
        await attesa(600);
        const avvisi = await testi('.gf-avviso');
        const sotto = await p.$('.gf-scelte .gf-avviso') !== null;
        registro.controlla(`${dove}: un avviso solo con le due frasi e un solo «Riprova»`, avvisi.length === 1 && avvisi[0].includes(`Riprova tra poco. ${CODA}`) && /102\/2026: /.test(avvisi[0]) === !aperta && sotto === aperta && (await p.$$('.gf-riprova')).length === 1, avvisi.join(' || '));
        await p.click('.gf-riprova');
        await p.waitForSelector('.gf-riprova', { state: 'detached' }).catch(() => {});
        await p.waitForSelector('.gf-riprova');
        const ancora = await testi('.gf-avviso');
        registro.controlla(`${dove}: «Riprova» cade di nuovo, l'avviso dice ancora tutte e due le cose`, ancora.length === 1 && ancora[0].includes(CODA) && eventi(k).length === 0, ancora.join(' || '));
        await p.click('.gf-riprova');
        await finoA(() => eventi(k).length >= 3);
        await attesa(800);
        registro.controlla(`${dove}: «Riprova» rimanda solo la codifica, e l'avviso se ne va`, tipi(eventi(k)) === 'C C C' && await p.$('.gf-avviso') === null, tipi(eventi(k)));
      });
    }
    await conPagina(async ({ p, apri, scelta, gruppo, regole, eventi, finoA, testi, premi, chiaveDi }) => {
      await scegliFiltro(p, '#gf-filtro', 'tutte');
      const k = await apri('102/2026');
      await scelta('c');
      regole.push({ azione: 'decidi', volte: 1, ritardo: 3000, giu: true });
      await gruppo('pronte');
      await p.click('#gf-conferma-blocco');
      await premi(`.gf-riga[data-chiave="${chiaveDi('102/2026')}"]`);
      await p.waitForSelector('.gf-scelte .gf-avviso .gf-riprova');
      await apri('105/2026');
      const avvisi = await testi('.gf-sopra .gf-avviso');
      registro.controlla('sotto i comandi della 102/2026, aperta la 105/2026: l\'avviso resta, in testa e col nome', avvisi.length === 1 && /102\/2026: /.test(avvisi[0]) && avvisi[0].includes(CODA) && (await p.$$('.gf-avviso')).length === 1, avvisi.join(' || '));
      await p.click('.gf-sopra .gf-riprova', { timeout: 2000 }).catch(() => {});
      await finoA(() => eventi(k).length >= 3, 20);
      await attesa(800);
      registro.controlla('«Riprova» da lì rimanda la codifica, e l\'avviso se ne va', tipi(eventi(k)) === 'C C C' && await p.$('.gf-avviso') === null, tipi(eventi(k)));
    });
    await conPagina(async ({ p, apri, scelta, gruppo, regole, eventi, finoA, testi, premi, chiaveDi }) => {
      await scegliFiltro(p, '#gf-filtro', 'tutte');
      const k = await apri('102/2026');
      await scelta('c');
      regole.push({ azione: 'decidi', volte: 1, ritardo: 3000, giu: true });
      await gruppo('pronte');
      await p.click('#gf-conferma-blocco');
      await premi(`.gf-riga[data-chiave="${chiaveDi('102/2026')}"]`);
      regole.push({ azione: 'scheda', volte: 1, giu: true });
      await p.waitForSelector('.gf-avviso .gf-riprova');
      await attesa(800);
      const unito = (await testi('.gf-sopra .gf-avviso')).filter(x => x.includes(CODA));
      registro.controlla('cade anche la lettura della scheda: l\'avviso sta in testa, col nome e «Riprova»', await p.$('.gf-fattura') === null && unito.length === 1 && /102\/2026: /.test(unito[0]) && /Riprova ×$/.test(unito[0]), unito.join(' || '));
      await gruppo('proposta');
      await p.click('#gf-conferma-blocco');
      await finoA(() => eventi(k).length >= 3);
      await attesa(800);
      registro.controlla('codificata dal blocco: l\'avviso della 102/2026 se ne va', eventi(k).length === 3 && !(await testi('.gf-avviso')).some(x => x.includes(CODA)), (await testi('.gf-avviso')).join(' || '));
    });
    for (const [nome, caso] of [['già autorizzata da un\'altra persona', 'codifica_autorizzata'], ['già codificata dal giro', 'codifica_bloccata'], ['giro chiuso', 'giro_chiuso']]) {
      await conPagina(async ({ p, apri, scelta, gruppo, eventi, finoA, testi, stato }) => {
        await scegliFiltro(p, '#gf-filtro', 'tutte');
        const k = await apri('102/2026');
        await scelta('c');
        if (caso === 'codifica_bloccata') {
          stato.coda.find(c => c.Chiave === k).RegistrataMatrix = true;
          for (const r of stato.righe.filter(x => x.Chiave === k)) r.FonteProposta = 'Registro';
        } else if (caso === 'giro_chiuso') stato.giri[0].ChiusoIl = new Date().toISOString();
        else {
          stato.decisioni.push({
            IdEvento: '00000000-0000-4000-8000-000000000130', IdGiro: stato.giri[0].IdGiro, Chiave: k, NumeroLinea: 0, Tipo: 'Autorizzazione', Decisione: 'Autorizzata', Commessa: null, Fase: null, Attivita: null, Lavorazione: null,
            Importo: null, Origine: null, Motivo: null, Nota: null, Persona: 'Altra Persona', IdPersona: 'altra', Dispositivo: 'altro', Quando: '2026-12-17T14:00:00Z', Recepimento: 'Nuova', RecepitaIl: null, MotivoRifiuto: null,
          });
        }
        await gruppo('pronte');
        await p.click('#gf-conferma-blocco');
        if (caso === 'giro_chiuso') await finoA(async () => (await p.$$('.gf-avviso')).length >= 3);
        else await finoA(() => eventi().filter(x => x.Decisione === 'Autorizzata' && x.Chiave !== k).length >= 14);
        await attesa(800);
        const avvisi = await testi('.gf-avviso');
        const aParte = caso === 'codifica_autorizzata' ? 0 : 1;
        registro.controlla(`${nome}: niente «va ridata dopo la codifica», ${aParte ? 'l\'autorizzazione ferma in un avviso a parte' : 'nessun avviso sull\'autorizzazione, che non parte'}`, avvisi.length === (caso === 'giro_chiuso' ? 3 : 1 + aParte) && eventi(k).filter(x => x.IdPersona !== 'altra').length === 0 && await p.$(`.gf-avviso[data-caso="${caso}"]`) !== null && !avvisi.some(x => x.includes(CODA)) && avvisi.filter(x => /^Idraulica Verdi Srl 102\/2026: L'autorizzazione non è partita, perché la codifica non è stata salvata\./.test(x)).length === aParte, avvisi.join(' || '));
        if (caso === 'codifica_bloccata') {
          await apri('102/2026');
          await p.waitForSelector('#gf-autorizza:not([disabled])');
          await scelta('a');
          await finoA(() => eventi(k).length === 1, 40);
          await attesa(800);
          registro.controlla('autorizzata la 102/2026: nessun avviso dice più che non è partita', tipi(eventi(k)) === 'Autorizzata' && await p.$('.gf-avviso') === null, (await testi('.gf-avviso')).join(' || '));
        }
      });
    }
    await conPagina(async ({ p, gruppo, regole, eventi, finoA, testi }) => {
      regole.push({ azione: 'blocco', volte: 1, ritardo: 3000, giu: true });
      await gruppo('proposta');
      await p.click('#gf-conferma-blocco');
      await gruppo('pronte');
      await p.click('#gf-conferma-blocco');
      await finoA(() => eventi().length >= 14);
      await attesa(600);
      const avvisi = await testi('.gf-avviso');
      registro.controlla('blocco caduto tutto: un riquadro con le 25 fatture e, per ultime, le autorizzazioni non partite', avvisi.length === 1 && /^25 fatture sono rimaste com'erano .+ e altre 22: Il servizio non si raggiunge\. Riprova tra poco\. Riprova .+ e altre 18: Le autorizzazioni non sono partite, perché la codifica non è stata salvata\. ×$/.test(avvisi[0]) && !avvisi.some(x => x.includes(CODA)) && (await p.$$('.gf-riprova')).length === 1, avvisi.join(' || '));
      registro.controlla('partono solo le 14 che avevano già la codifica', eventi().length === 14 && eventi().every(x => x.Decisione === 'Autorizzata'), String(eventi().length));
    });

    registro.titolo('5 In Matrix, una riga dell\'app rifiutata: si vede ciò che si manda');
    await conPagina(async ({ p, apri, scelta, stato, chiaveDi, eventi, finoA, testi, inParole, vociDi, lavorazioni }) => {
      const breve = v => [v.commessa, v.fase, v.attivita, v.lavorazione, (v.linee || []).join(',')].join('|');
      const k = chiaveDi('101/2026');
      const righe = stato.righe.filter(x => x.Chiave === k);
      const l = lavorazioni.find(x => !righe.some(r => r.Lavorazione === x.codice));
      righe.slice(0, 2).forEach((r, i) => stato.decisioni.push({
        IdEvento: `00000000-0000-4000-8000-00000000050${i}`, IdGiro: stato.giri[0].IdGiro, Chiave: k, NumeroLinea: r.NumeroLinea, Tipo: 'Codifica', Decisione: null, Commessa: 'BOS', Fase: l.fase, Attivita: l.attivita, Lavorazione: l.codice,
        Importo: '1.00', Origine: 'Corretta', Motivo: null, Nota: null, Persona: 'Altra Persona', IdPersona: 'altra', Dispositivo: 'altro', Quando: `2026-12-17T14:00:0${i}Z`, Recepimento: i ? 'Rifiutata' : 'Registrata', RecepitaIl: null, MotivoRifiuto: i ? 'Già registrata' : null,
      }));
      await p.reload();
      await p.waitForSelector('.gf-fattura');
      let mandata = null;
      p.on('request', r => { try { const d = JSON.parse(r.postData() || '{}'); if (d.azione === 'decidi') mandata = d; } catch { /* non è una nostra richiesta */ } });
      await apri('101/2026');
      await p.waitForSelector('#gf-autorizza');
      const avideo = [...await testi('.gf-codifiche-date li'), (await testi('.gf-codifica-data [data-campo-testo]')).join(' · ')].filter(Boolean);
      const sulleRighe = await testi('.gf-codifica-riga');
      const attese = vociDi(righe);
      const dato = attese.length === 1 ? [inParole(righe[0])] : attese;
      registro.controlla('101/2026: a video la codifica del giro, su ogni riga', righe.length >= 2 && avideo.join('|') === dato.join('|') && sulleRighe.join('|') === (attese.length === 1 ? '' : righe.map(inParole).join('|')), `${avideo.join(' | ')} · righe ${sulleRighe.join(' | ')} · attese ${dato.join(' | ')}`);
      await scelta('a');
      await finoA(() => eventi(k).length === 3, 40);
      registro.controlla('e si autorizza quella', eventi(k).filter(x => x.Decisione === 'Autorizzata').length === 1 && attese.length === righe.length && Boolean(mandata) && (mandata.parametri.vista || []).map(breve).join(' ') === righe.map(r => breve({ commessa: r.Commessa, fase: r.Fase, attivita: r.Attivita, lavorazione: r.Lavorazione, linee: [r.NumeroLinea] })).join(' '), `${tipi(eventi(k))} · ${mandata ? JSON.stringify(mandata.parametri.vista) : 'niente'}`);
    });

    registro.titolo('4 Le larghezze con l\'elenco aperto');
    await conPagina(async ({ p }) => {
      const COLONNE = { 1328: '230 508 286', 1341: '243 508 286', 1366: '268 508 286', 1440: '296 508 332' };
      // Dal 28/12/2026 l'elenco parte a striscia: qui lo si riapre, come chi usa l'app.
      await aiuto.riapriElenco(p);
      for (const width of [1328, 1341, 1366, 1440, 1519, 1520]) {
        await p.setViewportSize({ width, height: 768 });
        await attesa(300);
        const m = await p.evaluate(() => {
          const c = document.querySelector('.gf-colonne');
          const larga = k => Math.round(document.querySelector(`[data-colonna="${k}"]`).getBoundingClientRect().width);
          const scheda = document.querySelector('[data-colonna="scheda"]');
          const s = scheda.getBoundingClientRect();
          const pulsanti = [...document.querySelectorAll('.gf-scelte-riga .btn')].map(x => x.getBoundingClientRect());
          const destra = c.getBoundingClientRect().left + c.clientWidth;
          const accavallate = [...document.querySelectorAll('.gf-riga-testa')].filter(x => x.children[0].getBoundingClientRect().right > x.children[1].getBoundingClientRect().left || x.scrollWidth > x.clientWidth).length;
          return {
            chiuso: c.classList.contains('gf-elenco-chiuso'), colonne: ['elenco', 'scheda', 'pdf'].map(larga),
            esce: Math.round(document.querySelector('[data-colonna="pdf"]').getBoundingClientRect().right - destra),
            pulsanti: pulsanti.length, righe: new Set(pulsanti.map(r => Math.round(r.top))).size, avanza: Math.round(s.right - 16 - Math.max(...pulsanti.map(r => r.right))),
            scorre: scheda.scrollWidth - scheda.clientWidth, accavallate,
          };
        });
        registro.controlla(`a ${width}: niente esce, tre pulsanti su una riga nella scheda, nome e importo separati`, !m.chiuso && m.esce <= 0 && m.pulsanti === 3 && m.righe === 1 && m.avanza >= 0 && m.scorre <= 0 && m.accavallate === 0, JSON.stringify(m));
        if (COLONNE[width]) registro.controlla(`a ${width} le colonne sono ${COLONNE[width]}`, m.colonne.join(' ') === COLONNE[width], m.colonne.join(' '));
        if (width === 1520) registro.controlla('a 1520 vale la regola di prima: 296 e 560', m.colonne.slice(0, 2).join(' ') === '296 560', m.colonne.join(' '));
      }
    });
  },
};
