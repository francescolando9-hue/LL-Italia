// Collaudo 131 — Giro fatture: un riquadro solo per ogni invio del blocco, e «Non registrata» su una riga sua (23/12/2026).
// Fonte: secondo verdetto del Designer, 23/12/2026 10:23, §2 e §3; gli ultimi due casi sono del Responsabile App (11:11).
//
// Banco: creaBanco({ giroFatture: true }), archivio finto del giro (DATI INVENTATI), un banco nuovo per ogni parte.
//
// PREVISIONE, scritta prima di girarlo:
//   1  la 102/2026 non registrata, a 1366 e a 1536 con l'elenco aperto: «102/2026» si legge intero, l'etichetta sta sotto, fuori da
//      gf-stato e sopra la codifica in breve; a 1366 l'avviso con due frasi ha i pulsanti accanto al testo ed è alto meno di 90;
//   2  a 1366 un blocco di codifiche con cinque righe (cambiata, già autorizzata, commessa ignota, due occupate, cinque autorizzazioni
//      non partite): un riquadro, un «×», «5 fatture…» anche se le cinque sono anche nell'ultima riga; «Riprova» manda solo le due;
//   3  un blocco di autorizzazioni con una occupata e una ricodificata: «2 fatture…»; con «Riprova» resta «1 fattura…», al
//      singolare; autorizzata quella dalla scheda, il riquadro se ne va;
//   4  due invii, uno di codifiche e uno di autorizzazioni, ognuno con una occupata: due riquadri, «1 fattura…» tutti e due;
//      «Riprova» che cade ancora torna nel suo riquadro;
//   5  un motivo solo, due fatture: stessa forma, al plurale; «×» toglie tutto il riquadro.
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const PORTA = aiuto.PORTA_APP + 56; // +56 app, +57 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));
const OCCUPATA = 'Elenco non aggiornato. Riprova tra poco.';

module.exports = {
  nome: 'Giro fatture: un riquadro per invio del blocco, coi nomi e una riga per motivo; «Non registrata» su una riga sua',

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

    registro.titolo('1 «Non registrata» su una riga sua, e i pulsanti accanto al testo');
    for (const [width, height] of [[1366, 768], [1536, 864]]) {
      await conPagina(async ({ p, apri, scelta, stato, eventi, finoA, gruppo, regole }) => {
        const k = await apri('102/2026');
        await scelta('c');
        await apri('105/2026');
        await finoA(() => eventi(k).length === 3, 50);
        for (const d of stato.decisioni.filter(x => x.Chiave === k)) Object.assign(d, { Recepimento: 'Rifiutata', MotivoRifiuto: 'Commessa chiusa per questa società' });
        await p.reload();
        await p.waitForSelector('.gf-rif');
        await aiuto.riapriElenco(p);
        const m = await p.evaluate(kk => {
          const r = document.querySelector(`.gf-riga[data-chiave="${kk}"]`);
          const n = r.querySelector('.gf-riga-numero');
          const parte = document.createRange();
          parte.setStart(n.firstChild, 0);
          parte.setEnd(n.firstChild, '102/2026'.length);
          const q = x => r.querySelector(x).getBoundingClientRect();
          return {
            testo: parte.toString(), avanza: Math.round(n.getBoundingClientRect().right - parte.getBoundingClientRect().right), sotto: Math.round(q('.gf-rif').top - n.getBoundingClientRect().bottom),
            sopraBreve: Math.round(q('.gf-riga-breve').top - q('.gf-rif').bottom), nelloStato: r.querySelector('.gf-stato .gf-rif') !== null, stato: r.querySelector('.gf-stato').textContent,
          };
        }, k);
        registro.controlla(`a ${width}: il numero si legge intero, «Non registrata» è sulla riga sotto, prima della codifica`, m.testo === '102/2026' && m.avanza >= 0 && m.sotto >= 0 && m.sopraBreve >= 0 && !m.nelloStato && m.stato === 'Da codificare', JSON.stringify(m));
        if (width !== 1366) return;
        await apri('102/2026');
        await scelta('c');
        regole.push({ azione: 'decidi', volte: 1, ritardo: 1200, giu: true });
        await gruppo('pronte');
        await p.click('#gf-conferma-blocco');
        await p.waitForSelector('.gf-sopra .gf-avviso .gf-riprova');
        const a = await p.$eval('.gf-sopra .gf-avviso', x => { const [s, b] = [x.querySelector('span'), x.querySelector('.gf-riprova')].map(y => y.getBoundingClientRect()); return { alto: Math.round(x.getBoundingClientRect().height), accanto: b.left >= s.right && b.top < s.bottom }; });
        registro.controlla('a 1366 l\'avviso con due frasi ha «Riprova» accanto al testo', a.accanto && a.alto < 90, JSON.stringify(a));
      }, { width, height });
    }

    registro.titolo('2 Cinque righe in un riquadro solo');
    await conPagina(async ({ p, archivio, stato, gruppo, accese, nomeDi, riquadri, finoA, eventi }) => {
      await gruppo('proposta');
      const [o1, o2, giaAut, senzaCommessa, cambiata] = (await accese()).filter(k => stato.coda.find(c => c.Chiave === k).Blocco !== 'AAutomatica');
      for (const r of stato.righe.filter(x => x.Chiave === cambiata)) r.Commessa = r.Commessa === 'CED' ? 'BOS' : 'CED';
      const scrivi = archivio.scriviDecisioni;
      archivio.scriviDecisioni = async ev => {
        archivio.scriviDecisioni = scrivi;
        archivio.occupate.add(o1).add(o2);
        archivio.transazione([daAltri(stato, giaAut, { Tipo: 'Autorizzazione', Decisione: 'Autorizzata' })]);
        await attesa(2500);
        const r = await scrivi(ev.filter(x => x.Chiave !== senzaCommessa));
        const errore = Object.assign(new Error('ScriviDecisione: commessa non trovata'), { number: 52006, casoDatabase: 'scrittura_rifiutata', scrittura: true });
        return { scritte: r.scritte, errori: [...r.errori, { chiave: senzaCommessa, errore }] };
      };
      await p.click('#gf-conferma-blocco');
      await gruppo('pronte');
      await p.click('#gf-conferma-blocco');
      await p.waitForSelector('.gf-rimaste');
      await attesa(1500);
      const prima = await riquadri();
      const [a] = prima;
      const testi = Object.fromEntries(a.righe.map(r => [r.motivo, r.testo]));
      registro.dice('alto a 1366', `${a.alto} px`);
      registro.controlla('un riquadro, un «×», «5 fatture sono rimaste com\'erano», ognuna contata una volta', prima.length === 1 && a.chiudi === 1 && a.titolo === '5 fatture sono rimaste com\'erano' && (await p.$$('.gf-avviso')).length === 1, JSON.stringify(prima.map(x => x.titolo)));
      registro.controlla('cinque righe, coi nomi e il motivo', a.righe.length === 5
        && testi.codifica_cambiata === `${nomeDi(cambiata)}: La codifica è cambiata. Guardala e ripeti la scelta.`
        && testi.codifica_autorizzata === `${nomeDi(giaAut)}: La fattura è già autorizzata. Prima va rinviata o non autorizzata.`
        && testi.occupato === `${nomeDi(o1)}, ${nomeDi(o2)}: ${OCCUPATA}`
        && a.righe.some(r => r.testo.startsWith(`${nomeDi(senzaCommessa)}: Non salvata. Commessa non presente nell'elenco`))
        && a.righe[0].motivo === 'codifica_cambiata' && a.righe[4].testo === '5 autorizzazioni non partite: la codifica non è stata salvata.', JSON.stringify(a.righe));
      registro.controlla('«Riprova» solo sulla riga delle occupate', a.righe.filter(r => r.riprova).map(r => r.motivo).join() === 'occupato', '');
      archivio.occupate.clear();
      const mandate = [];
      p.on('request', r => { try { const d = JSON.parse(r.postData() || '{}'); if (d.azione === 'blocco') mandate.push(d.parametri.fatture.map(f => f.chiave)); } catch { /* non è una nostra richiesta */ } });
      await p.click('.gf-rimaste [data-motivo="occupato"] .gf-riprova');
      await finoA(() => eventi(o1).length > 0 && eventi(o2).length > 0, 40);
      await attesa(600);
      const [b] = await riquadri();
      registro.controlla('«Riprova» rimanda solo quelle due, e la loro riga se ne va', mandate.length === 1 && mandate[0].join() === [o1, o2].join() && b.righe.length === 4 && !b.righe.some(r => r.motivo === 'occupato'), `${JSON.stringify(mandate)} · ${JSON.stringify(b)}`);
      registro.controlla('l\'ultima riga ora dice i nomi: le cinque non sono più tutte sopra', / \(.+ e altre 2\)\.$/.test(b.righe[3].testo), b.righe[3].testo);
    }, { width: 1366, height: 768 });

    registro.titolo('3 Le righe si aggiornano');
    await conPagina(async ({ p, archivio, stato, gruppo, accese, nomeDi, riquadri, finoA, eventi, apri, scelta }) => {
      await gruppo('pronte');
      const [occupata, cambiata] = await accese();
      const scrivi = archivio.scriviDecisioni;
      archivio.scriviDecisioni = async ev => {
        archivio.scriviDecisioni = scrivi;
        const l = (await archivio.scelte()).lavorazioni[0];
        archivio.occupate.add(occupata);
        archivio.transazione([daAltri(stato, cambiata, { Tipo: 'Codifica', Commessa: 'CED', Fase: l.fase, Attivita: l.attivita, Lavorazione: l.codice, Origine: 'Corretta' })]);
        return scrivi(ev);
      };
      await p.click('#gf-conferma-blocco');
      await p.waitForSelector('.gf-rimaste');
      await attesa(800);
      const [a] = await riquadri();
      registro.controlla('due motivi, «2 fatture sono rimaste com\'erano»', a.titolo === '2 fatture sono rimaste com\'erano' && a.righe.map(r => r.motivo).join() === 'codifica_cambiata,occupato' && a.righe[1].testo === `${nomeDi(occupata)}: ${OCCUPATA}`, JSON.stringify(a));
      archivio.occupate.clear();
      await p.click('.gf-rimaste .gf-riprova');
      await finoA(() => eventi(occupata).some(x => x.Decisione === 'Autorizzata'), 40);
      await attesa(600);
      const [b] = await riquadri();
      registro.controlla('sistemata l\'occupata: «1 fattura è rimasta com\'era», una riga sola, stessa forma', b.titolo === '1 fattura è rimasta com\'era' && b.chiudi === 1 && b.righe.length === 1 && b.righe[0].testo === `${nomeDi(cambiata)}: La codifica è cambiata. Guardala e ripeti la scelta.`, JSON.stringify(b));
      await apri(stato.coda.find(c => c.Chiave === cambiata).Numero);
      await p.waitForSelector('#gf-autorizza:not([disabled])');
      await scelta('a');
      await finoA(() => eventi(cambiata).some(x => x.Decisione === 'Autorizzata'), 50);
      await attesa(600);
      registro.controlla('autorizzata dalla scheda l\'ultima: il riquadro se ne va', eventi(cambiata).some(x => x.Decisione === 'Autorizzata') && await p.$('.gf-avviso') === null, JSON.stringify(await riquadri()));
    });

    registro.titolo('4 Due invii, due riquadri');
    await conPagina(async ({ p, archivio, stato, gruppo, accese, nomeDi, riquadri, finoA, eventi }) => {
      await gruppo('pronte');
      const [daAutorizzare] = await accese();
      await p.click('#gf-annulla-pannello');
      await gruppo('proposta');
      const daCodificare = (await accese()).find(k => stato.coda.find(c => c.Chiave === k).Blocco !== 'AAutomatica');
      archivio.occupate.add(daCodificare).add(daAutorizzare);
      const scrivi = archivio.scriviDecisioni;
      archivio.scriviDecisioni = async ev => { archivio.scriviDecisioni = scrivi; await attesa(2500); return scrivi(ev); };
      await p.click('#gf-conferma-blocco');
      await gruppo('pronte');
      await p.click('#gf-conferma-blocco');
      await finoA(async () => (await p.$$('.gf-rimaste')).length === 2);
      await attesa(600);
      const due = await riquadri();
      registro.controlla('due riquadri, ognuno col suo conto; codifica ferma e autorizzazione non partita contano una fattura', due.length === 2 && due.every(x => x.titolo === '1 fattura è rimasta com\'era')
        && due[0].righe.map(r => r.testo).join('|') === `${nomeDi(daCodificare)}: ${OCCUPATA}|Autorizzazione non partita: la codifica non è stata salvata.`
        && due[1].righe.map(r => r.testo).join('|') === `${nomeDi(daAutorizzare)}: ${OCCUPATA}`, JSON.stringify(due));
      await p.click('.gf-rimaste:nth-of-type(1) .gf-riprova');
      await attesa(2000);
      const ancora = await riquadri();
      registro.controlla('«Riprova» che cade ancora: la riga torna nel suo riquadro, l\'altro non cambia', JSON.stringify(ancora) === JSON.stringify(due), JSON.stringify(ancora));
      archivio.occupate.clear();
      await p.click('.gf-rimaste:nth-of-type(2) .gf-riprova');
      await finoA(() => eventi(daAutorizzare).length > 0, 40);
      await attesa(600);
      const uno = await riquadri();
      registro.controlla('sistemata quella del secondo invio: resta il primo riquadro', uno.length === 1 && JSON.stringify(uno[0]) === JSON.stringify(due[0]), JSON.stringify(uno));
    });

    registro.titolo('5 Un motivo solo');
    await conPagina(async ({ p, archivio, gruppo, accese, nomeDi, riquadri }) => {
      await gruppo('pronte');
      const [a, b] = await accese();
      archivio.occupate.add(a).add(b);
      await p.click('#gf-conferma-blocco');
      await p.waitForSelector('.gf-rimaste');
      const r = await riquadri();
      registro.controlla('un motivo, due fatture: «2 fatture…» e una riga', r.length === 1 && r[0].titolo === '2 fatture sono rimaste com\'erano' && r[0].chiudi === 1 && r[0].righe.map(x => x.testo).join('|') === `${nomeDi(a)}, ${nomeDi(b)}: ${OCCUPATA}`, JSON.stringify(r));
      await p.click('.gf-rimaste .gf-chiudi-avviso');
      registro.controlla('«×» toglie il riquadro', await p.$('.gf-avviso') === null);
    });
  },
};
