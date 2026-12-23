// Collaudo 133 — Giro fatture: si autorizza solo sulla decisione che si è vista (23/12/2026).
// Fonte: consegna del Responsabile App del 23/12/2026 12:54.
//
// Banco: collaudi/pagina-giro-fatture.js (DATI INVENTATI), un banco nuovo per ogni parte.
//
// PREVISIONE, scritta prima di girarlo, sul codice di e4e6264: rosse 1, 2 e 7 (l'autorizzazione passa sopra); verdi 3, 4, 5 e 6.
//   1  pagina aperta, intanto un'altra persona rinvia: «Autorizza» non scrive, l'app dice «La decisione è cambiata…» e mostra
//      «Rinviata» con la nota; autorizzando di nuovo, apposta, passa;
//   2  lo stesso con «Non autorizzata»;
//   3  la propria scelta: rinvio, poi «Autorizza» dalla stessa pagina, senza rifiuti;
//   4  rinvio e «Annulla», poi «Autorizza»: passa;
//   5  «Autorizza» caduta, poi il proprio rinvio, poi «Riprova» di quella caduta: passa, come prima;
//   6  il proprio rinvio scritto ma con la risposta persa, poi «Autorizza»: passa;
//   7  mentre la prima è ferma, un'altra persona rinvia anche la fattura aperta: riletto il giro, la scheda aperta lo mostra.
const aiuto = require('./aiuto');
const { creaPagina } = require('./pagina-giro-fatture');

const PORTA = aiuto.PORTA_APP + 64; // +64 app, +65 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));
const CAMBIATA = 'La decisione è cambiata. Guardala e ripeti la scelta.';

module.exports = {
  nome: 'Giro fatture: si autorizza solo sulla decisione che si è vista',

  async esegui({ browser, registro }) {
    const { conPagina, daAltri } = creaPagina({ browser, registro, porta: PORTA });
    // Una fattura da autorizzare, codificata dal giro.
    const daAutorizzare = async ({ p, gruppo, accese, stato, apri }) => {
      await gruppo('pronte');
      const k = (await accese())[0];
      await p.click('#gf-annulla-pannello');
      await apri(stato.coda.find(c => c.Chiave === k).Numero);
      await p.waitForSelector('#gf-autorizza:not([disabled])');
      return k;
    };
    const riapri = async ({ p, stato, apri }, k) => {
      await apri(stato.coda.find(c => c.Chiave === k).Numero);
      await p.waitForSelector('#gf-autorizza:not([disabled])', { timeout: 15000 });
    };
    // L'elenco parte da «da fare»: una fattura decisa si vede solo con «Tutte».
    const tutte = ({ p }) => p.selectOption('#gf-filtro', 'tutte');
    const rinvia = async ({ p }) => {
      await p.keyboard.press('r');
      await p.waitForSelector('#gf-testo');
      await p.fill('#gf-testo', 'La guardo domani');
      await p.click('#gf-conferma-testo');
      await p.waitForSelector('.gf-fatto');
    };
    const decisioni = (eventi, k) => eventi(k).filter(x => x.Tipo === 'Autorizzazione').map(x => x.Decisione).join();

    for (const [n, altrui, parola, perche] of [
      [1, { Decisione: 'Rinviata', Nota: 'Manca la bolla' }, 'Rinviata', 'Manca la bolla'],
      [2, { Decisione: 'NonAutorizzata', Motivo: 'Fattura doppia' }, 'Non autorizzata', 'Fattura doppia'],
    ]) {
      registro.titolo(`${n} Intanto un'altra persona: «${parola}»`);
      await conPagina(async t => {
        const { p, archivio, stato, eventi, finoA, testi, testo, scelta } = t;
        await tutte(t);
        const k = await daAutorizzare(t);
        archivio.transazione([daAltri(stato, k, { Tipo: 'Autorizzazione', ...altrui })]);
        await scelta('a');
        await finoA(async () => (await testi('.gf-avviso')).length > 0 || eventi(k).some(x => x.Decisione === 'Autorizzata'), 60);
        await attesa(1000);
        registro.controlla('nessuna autorizzazione scritta', decisioni(eventi, k) === altrui.Decisione, decisioni(eventi, k));
        const detti = await testi('.gf-avviso');
        registro.controlla(`l'app dice «${CAMBIATA}»`, detti.length === 1 && detti[0].includes(CAMBIATA), JSON.stringify(detti));
        registro.controlla('nessun «Riprova»', await p.$('.gf-avviso .gf-riprova') === null, '');
        await riapri(t, k);
        const decisa = await testo('.gf-decisa');
        registro.controlla('la scheda mostra la decisione dell\'altra persona, col perché', decisa.includes(parola) && decisa.includes(perche) && decisa.includes('Altra Persona'), decisa);
        await scelta('a');
        await finoA(() => eventi(k).some(x => x.Decisione === 'Autorizzata'), 60);
        await attesa(500);
        registro.controlla('vista la decisione, autorizzando di nuovo passa', decisioni(eventi, k) === `${altrui.Decisione},Autorizzata` && await p.$('.gf-avviso') === null, `${decisioni(eventi, k)} · ${JSON.stringify(await testi('.gf-avviso'))}`);
      });
    }

    registro.titolo('1 bis La fattura aperta si aggiorna da sola');
    await conPagina(async t => {
      const { p, archivio, stato, finoA, testo, scelta } = t;
      await tutte(t);
      const k = await daAutorizzare(t);
      archivio.transazione([daAltri(stato, k, { Tipo: 'Autorizzazione', Decisione: 'Rinviata', Nota: 'Manca la bolla' })]);
      await scelta('a');
      // Si torna subito sulla fattura: la scheda aperta mostra ciò che c'è adesso, senza altri tocchi.
      await t.apri(stato.coda.find(c => c.Chiave === k).Numero);
      registro.controlla('«Rinviata» a video e l\'avviso sulla scheda', await finoA(async () => (await testo('.gf-decisa')).includes('Rinviata') && (await testo('.gf-avviso')).includes(CAMBIATA), 40), `${await testo('.gf-decisa')} · ${await testo('.gf-avviso')}`);
      registro.controlla('si può autorizzare', await p.$('#gf-autorizza:not([disabled])') !== null, '');
    });

    registro.titolo('7 Cambia anche la fattura aperta');
    await conPagina(async t => {
      const { p, archivio, stato, finoA, testo, scelta, eventi } = t;
      await tutte(t);
      const k = await daAutorizzare(t);
      await scelta('a');
      await p.waitForFunction(kk => { const f = document.querySelector('.gf-fattura'); return f && f.dataset.chiave && f.dataset.chiave !== kk && document.querySelector('#gf-autorizza, #gf-salva'); }, k, { timeout: 5000 });
      const seconda = await p.$eval('.gf-fattura', x => x.dataset.chiave);
      const altri = [k, seconda].map((x, i) => daAltri(stato, x, { IdEvento: `00000000-0000-4000-8000-00000000014${i}`, Tipo: 'Autorizzazione', Decisione: 'Rinviata', Nota: 'Manca la bolla' }));
      for (const x of altri) archivio.transazione([x]);
      registro.controlla('la prima è ferma', await finoA(async () => (await testo('.gf-avviso')).includes(CAMBIATA), 60) && decisioni(eventi, k) === 'Rinviata', decisioni(eventi, k));
      const mostra = await finoA(async () => (await testo('.gf-decisa')).includes('Rinviata da Altra Persona'), 20);
      registro.controlla('la fattura aperta, senza toccarla, mostra «Rinviata»', mostra && await p.$eval('.gf-fattura', x => x.dataset.chiave) === seconda, await testo('.gf-decisa'));
    });

    registro.titolo('3 Rinvio e poi autorizzazione dalla stessa pagina');
    await conPagina(async t => {
      const { p, eventi, finoA, testi, scelta } = t;
      await tutte(t);
      const k = await daAutorizzare(t);
      await rinvia(t);
      await riapri(t, k);
      await scelta('a');
      await finoA(() => eventi(k).some(x => x.Decisione === 'Autorizzata'), 60);
      await attesa(500);
      registro.controlla('passa, senza avvisi', decisioni(eventi, k) === 'Rinviata,Autorizzata' && await p.$('.gf-avviso') === null, `${decisioni(eventi, k)} · ${JSON.stringify(await testi('.gf-avviso'))}`);
    });

    registro.titolo('4 Rinvio, «Annulla», autorizzazione');
    await conPagina(async t => {
      const { p, eventi, finoA, testi, scelta } = t;
      await tutte(t);
      const k = await daAutorizzare(t);
      await rinvia(t);
      await p.click('#gf-annulla-scelta');
      await p.waitForSelector('#gf-autorizza:not([disabled])');
      await p.evaluate(() => document.activeElement && document.activeElement.blur());
      await scelta('a');
      await finoA(() => eventi(k).some(x => x.Decisione === 'Autorizzata'), 60);
      await attesa(500);
      registro.controlla('passa, senza avvisi', decisioni(eventi, k) === 'Autorizzata' && await p.$('.gf-avviso') === null, `${decisioni(eventi, k)} · ${JSON.stringify(await testi('.gf-avviso'))}`);
    });

    registro.titolo('5 «Riprova» di un\'autorizzazione dopo il proprio rinvio');
    await conPagina(async t => {
      const { p, regole, eventi, finoA, testi, scelta } = t;
      await tutte(t);
      const k = await daAutorizzare(t);
      const mandate = [];
      p.on('request', r => { try { const d = JSON.parse(r.postData() || '{}'); if (d.azione === 'decidi' && d.parametri.decisione === 'Autorizzata') mandate.push(d.parametri.idEvento); } catch { /* non è una nostra richiesta */ } });
      // La richiesta cade in rete, anche al secondo tentativo automatico se c'è.
      regole.push({ azione: 'decidi', volte: 1, giu: true });
      await scelta('a');
      await p.waitForSelector('.gf-avviso .gf-riprova', { timeout: 20000 });
      // L'avviso della scelta caduta si perde quando ne arriva una dopo: «Riprova» si tocca mentre il rinvio è in viaggio.
      await riapri(t, k);
      regole.push({ azione: 'decidi', volte: 1, ritardo: 3000 });
      const partito = p.waitForRequest(r => /"decisione":"Rinviata"/.test(r.postData() || ''), { timeout: 15000 });
      await rinvia(t);
      await partito;
      await p.click('.gf-avviso .gf-riprova');
      await finoA(() => eventi(k).some(x => x.Decisione === 'Autorizzata'), 60);
      await attesa(500);
      registro.controlla('stesso idEvento, e passa senza avvisi', mandate.length === 2 && mandate[0] === mandate[1] && decisioni(eventi, k) === 'Rinviata,Autorizzata' && await p.$('.gf-avviso') === null,
        `${mandate.length} · ${decisioni(eventi, k)} · ${JSON.stringify(await testi('.gf-avviso'))}`);
    });

    registro.titolo('6 Il proprio rinvio arrivato con la risposta persa');
    await conPagina(async t => {
      const { p, eventi, finoA, testi, scelta } = t;
      await tutte(t);
      const k = await daAutorizzare(t);
      let persa = false;
      await p.route(u => u.pathname.endsWith('/giro-fatture'), async r => {
        if (persa || !/"decisione":"Rinviata"/.test(r.request().postData() || '')) { await r.fallback(); return; }
        persa = true;
        await r.fetch().catch(() => {});
        await r.abort().catch(() => {});
      });
      await rinvia(t);
      await p.waitForSelector('.gf-avviso .gf-riprova', { timeout: 20000 });
      registro.controlla('il rinvio è scritto', decisioni(eventi, k) === 'Rinviata', decisioni(eventi, k));
      await riapri(t, k);
      await scelta('a');
      await finoA(() => eventi(k).some(x => x.Decisione === 'Autorizzata'), 60);
      await attesa(500);
      registro.controlla('passa, senza avvisi', decisioni(eventi, k) === 'Rinviata,Autorizzata' && await p.$('.gf-avviso') === null, `${decisioni(eventi, k)} · ${JSON.stringify(await testi('.gf-avviso'))}`);
    });
  },
};
