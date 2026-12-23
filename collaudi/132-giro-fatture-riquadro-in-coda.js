// Collaudo 132 — Giro fatture: il riquadro del blocco quando la stessa fattura ha più scelte in coda, o esce dal giro (23/12/2026).
// Fonte: rilettura di 12141a3..55ac482 e risposta del Responsabile App (23/12/2026).
//
// Banco: collaudi/pagina-giro-fatture.js (DATI INVENTATI), un banco nuovo per ogni parte.
//
// PREVISIONE, scritta prima di girarlo, sul codice di 55ac482: rosse 1 (il nome dopo «Riprova»), 2, 3 (stessa codifica), 4 e 5; verdi 3 (altra codifica), 6, 7.
//   1  una fattura esce dal giro col riquadro aperto: il nome resta, anche nel riquadro nuovo dopo «Riprova»;
//   2  la stessa fattura in due riquadri, «Riprova» su tutti e due e l'autorizzazione in coda: una codifica sola mandata, l'autorizzazione passa, nessun avviso;
//   3  la codifica in coda è saltata perché un'altra persona l'ha già data: uguale a quella vista l'autorizzazione passa, diversa
//      la rifiuta il server («La codifica è cambiata») e non si scrive niente;
//   4  codifica dalla scheda in volo e «Riprova» sulla stessa fattura: resta solo la riga con la codifica salvata;
//   5  blocco di autorizzazioni, codifica rifiutata dal giro e ridata dalla scheda: «1 fattura è da autorizzare»; con la scelta
//      nuova in attesa il riquadro non si vede, con «Annulla» o se la scelta cade torna, autorizzata se ne va;
//   6  una riga con due fatture, una sistemata dalla scheda: «Riprova» manda solo l'altra;
//   7  un blocco di più di 60 parte in due richieste: un riquadro solo, coi nomi delle ferme di tutte e due;
//   8  una fattura sola, avviso a parte: salvata la codifica la frase cambia, e con l'autorizzazione ridata e in attesa non si vede;
//   9  codifica occupata con l'autorizzazione in coda, «Riprova» quando un'altra persona ha già autorizzato: resta solo «già
//      autorizzata», senza «non partita» né «va ridata», in un blocco e dalla scheda (rosso sul codice di 944d5ad).
const aiuto = require('./aiuto');
const { creaPagina } = require('./pagina-giro-fatture');

const PORTA = aiuto.PORTA_APP + 58; // +58 app, +59 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));
const OCCUPATA = 'Elenco non aggiornato. Riprova tra poco.';

module.exports = {
  nome: 'Giro fatture: nel riquadro del blocco la fattura resta giusta anche con più scelte in coda',

  async esegui({ browser, registro }) {
    const { conPagina, daAltri } = creaPagina({ browser, registro, porta: PORTA });
    const nonAutomatica = stato => k => stato.coda.find(c => c.Chiave === k).Blocco !== 'AAutomatica';
    const numeroDi = (stato, k) => stato.coda.find(c => c.Chiave === k).Numero;
    // Le fatture di ogni richiesta di blocco, nell'ordine in cui partono.
    const blocchiMandati = p => {
      const mandati = [];
      p.on('request', r => { try { const d = JSON.parse(r.postData() || '{}'); if (d.azione === 'blocco') mandati.push({ cosa: d.parametri.cosa, chiavi: d.parametri.fatture.map(f => f.chiave) }); } catch { /* non è una nostra richiesta */ } });
      return mandati;
    };
    // La prossima scrittura aspetta `ms`, dopo aver fatto `prima`: intanto le altre scelte restano in coda.
    const lenta = (archivio, ms, prima = () => {}) => {
      const scrivi = archivio.scriviDecisioni;
      archivio.scriviDecisioni = async ev => { archivio.scriviDecisioni = scrivi; prima(); await attesa(ms); return scrivi(ev); };
    };
    const autorizzata = (eventi, k) => eventi(k).some(x => x.Decisione === 'Autorizzata');

    registro.titolo('1 Una fattura uscita dal giro tiene il nome');
    await conPagina(async ({ p, archivio, stato, gruppo, accese, nomeDi, riquadri, finoA, eventi, apri, scelta }) => {
      await gruppo('proposta');
      const [esce, cambiata] = (await accese()).filter(nonAutomatica(stato));
      const nome = nomeDi(esce);
      for (const r of stato.righe.filter(x => x.Chiave === cambiata)) r.Commessa = r.Commessa === 'CED' ? 'BOS' : 'CED';
      archivio.occupate.add(esce);
      lenta(archivio, 0, () => { stato.coda.splice(stato.coda.findIndex(c => c.Chiave === esce), 1); });
      await p.click('#gf-conferma-blocco');
      await p.waitForSelector('.gf-rimaste');
      registro.controlla('riletto il giro, la fattura non c\'è più nell\'elenco', await finoA(async () => { await aiuto.riapriElenco(p).catch(() => {}); return await p.$(`.gf-riga[data-chiave="${esce}"]`) === null; }, 20));
      const [a] = await riquadri();
      registro.controlla('nel riquadro aperto il nome resta', a.righe.some(r => r.testo === `${nome}: ${OCCUPATA}`), JSON.stringify(a));
      await apri(numeroDi(stato, cambiata));
      await p.waitForSelector('#gf-salva:not([disabled])');
      await scelta('c');
      await finoA(() => eventi(cambiata).length > 0, 50);
      await attesa(600);
      await p.click('.gf-rimaste .gf-riprova');
      await attesa(1500);
      const b = await riquadri();
      registro.controlla('dopo «Riprova» il riquadro nuovo ha ancora il nome', b.length === 1 && b[0].righe.length === 1 && b[0].righe[0].testo.startsWith(`${nome}: `), JSON.stringify(b));
    });

    registro.titolo('2 La stessa fattura in due riquadri');
    await conPagina(async ({ p, archivio, stato, gruppo, accese, riquadri, finoA, eventi }) => {
      await gruppo('proposta');
      const k = (await accese()).find(nonAutomatica(stato));
      archivio.occupate.add(k);
      await p.click('#gf-conferma-blocco');
      await p.waitForSelector('.gf-rimaste');
      await gruppo('proposta');
      await p.click('#gf-conferma-blocco');
      await finoA(async () => (await p.$$('.gf-rimaste')).length === 2);
      registro.controlla('due riquadri con la stessa fattura', (await riquadri()).length === 2, JSON.stringify(await riquadri()));
      archivio.occupate.clear();
      const mandati = blocchiMandati(p);
      lenta(archivio, 3000);
      await p.click('.gf-rimaste .gf-riprova');
      await p.click('.gf-rimaste .gf-riprova');
      await gruppo('pronte');
      await p.click('#gf-conferma-blocco');
      await finoA(() => autorizzata(eventi, k), 40);
      await attesa(800);
      registro.controlla('la codifica parte una volta sola', mandati.filter(m => m.cosa === 'codifica' && m.chiavi.includes(k)).length === 1, JSON.stringify(mandati));
      registro.controlla('l\'autorizzazione passa e non resta nessun avviso', autorizzata(eventi, k) && await p.$('.gf-avviso') === null, `${eventi(k).map(x => x.Decisione || x.Tipo).join()} · ${JSON.stringify(await riquadri())}`);
    });

    registro.titolo('3 Codifica in coda già data da un\'altra persona');
    for (const uguale of [true, false]) {
      await conPagina(async ({ p, archivio, stato, gruppo, accese, nomeDi, riquadri, finoA, eventi }) => {
        await gruppo('proposta');
        const tutte = (await accese()).filter(nonAutomatica(stato));
        const k = tutte.find(x => stato.righe.filter(r => r.Chiave === x).length === 1) || tutte[0];
        for (const x of await accese()) if (x !== k) await p.uncheck(`.gf-in-blocco[value="${x}"]`);
        const mandati = blocchiMandati(p);
        // La richiesta della codifica si ferma in viaggio: intanto l'altra persona scrive e l'autorizzazione va in coda.
        await p.route(u => u.pathname.endsWith('/giro-fatture'), async r => {
          if (!/"cosa":"codifica"/.test(r.request().postData() || '')) { await r.fallback(); return; }
          await attesa(2500);
          archivio.transazione(stato.righe.filter(x => x.Chiave === k).map(x => daAltri(stato, k, {
            IdEvento: `00000000-0000-4000-8000-0000000009${String(x.NumeroLinea).padStart(2, '0')}`, NumeroLinea: x.NumeroLinea, Tipo: 'Codifica',
            Commessa: uguale ? x.Commessa : (x.Commessa === 'CED' ? 'BOS' : 'CED'), Fase: x.Fase, Attivita: x.Attivita, Lavorazione: x.Lavorazione, Importo: x.Importo, Origine: 'Confermata',
          })));
          await r.fallback();
        });
        await p.click('#gf-conferma-blocco');
        await gruppo('pronte');
        for (const x of await accese()) if (x !== k) await p.uncheck(`.gf-in-blocco[value="${x}"]`);
        await p.click('#gf-conferma-blocco');
        await finoA(() => autorizzata(eventi, k), uguale ? 40 : 25);
        await attesa(1000);
        const mandata = mandati.some(m => m.cosa === 'autorizza' && m.chiavi.includes(k));
        const r = await riquadri();
        if (uguale) registro.controlla('codifica uguale a quella vista: l\'autorizzazione passa, nessun avviso', mandata && autorizzata(eventi, k) && r.length === 0, JSON.stringify({ mandati, r }));
        else {
          registro.controlla('codifica diversa da quella vista: nessuna autorizzazione scritta', !autorizzata(eventi, k), JSON.stringify(mandati));
          registro.controlla('codifica diversa: un avviso col nome lo dice', r.some(x => x.righe.some(y => y.motivo === 'codifica_cambiata')) && r.every(x => x.righe.every(y => y.testo.startsWith(nomeDi(k)) || y.motivo === 'autorizzazione_ferma')), JSON.stringify(r));
        }
      });
    }

    registro.titolo('4 Codifica dalla scheda in volo e «Riprova»');
    await conPagina(async ({ p, archivio, stato, gruppo, accese, nomeDi, riquadri, finoA, eventi, apri, scelta }) => {
      await gruppo('proposta');
      const k = (await accese()).find(nonAutomatica(stato));
      archivio.occupate.add(k);
      lenta(archivio, 2500);
      await p.click('#gf-conferma-blocco');
      await gruppo('pronte');
      await p.click('#gf-conferma-blocco');
      await p.waitForSelector('.gf-rimaste');
      await attesa(1000);
      archivio.occupate.clear();
      await apri(numeroDi(stato, k));
      await p.waitForSelector('#gf-salva:not([disabled])');
      lenta(archivio, 3000);
      const partita = p.waitForRequest(r => /"azione":"decidi"/.test(r.postData() || ''), { timeout: 15000 });
      await scelta('c');
      await partita;
      await p.click('.gf-rimaste .gf-riprova');
      await finoA(() => eventi(k).length > 0, 40);
      await attesa(1500);
      const r = await riquadri();
      registro.controlla('una riga sola: la codifica è salvata, l\'autorizzazione va ridata', r.length === 1 && r[0].titolo === '1 fattura è da autorizzare'
        && r[0].righe.map(x => x.testo).join('|') === `${nomeDi(k)}: La codifica ora è salvata. L'autorizzazione va ridata.`, JSON.stringify(r));
    });

    registro.titolo('5 Autorizzazioni in blocco, codifica rifiutata e ridata dalla scheda');
    await conPagina(async ({ p, archivio, premi, stato, gruppo, accese, nomeDi, riquadri, finoA, eventi, apri, scelta }) => {
      await gruppo('proposta');
      const k = (await accese()).find(nonAutomatica(stato));
      await p.click('#gf-conferma-blocco');
      await finoA(() => eventi(k).length > 0, 30);
      await gruppo('pronte');
      for (const d of eventi(k)) Object.assign(d, { Recepimento: 'Rifiutata', MotivoRifiuto: 'Commessa chiusa per questa società' });
      await p.click('#gf-conferma-blocco');
      await p.waitForSelector('.gf-rimaste [data-motivo="codifica_rifiutata"]');
      await attesa(800);
      const quante = eventi(k).length;
      await apri(numeroDi(stato, k));
      await p.waitForSelector('#gf-salva:not([disabled])');
      await scelta('c');
      await finoA(() => eventi(k).length > quante, 50);
      await attesa(800);
      const attesoTesto = `${nomeDi(k)}: La codifica ora è salvata. L'autorizzazione va ridata.`;
      const giusto = r => r.length === 1 && r[0].titolo === '1 fattura è da autorizzare' && r[0].righe.map(x => x.testo).join('|') === attesoTesto;
      const a = await riquadri();
      registro.controlla('codificata di nuovo: «1 fattura è da autorizzare»', giusto(a), JSON.stringify(a));
      await apri(numeroDi(stato, k));
      await p.waitForSelector('#gf-autorizza:not([disabled])');
      await scelta('a');
      const b = await riquadri();
      registro.controlla('autorizzazione ridata e in attesa: «va ridata» non si vede', b.length === 0, JSON.stringify(b));
      await p.click('#gf-annulla-scelta');
      await attesa(500);
      const c = await riquadri();
      registro.controlla('con «Annulla» torna', giusto(c), JSON.stringify(c));
      await p.waitForSelector('#gf-autorizza:not([disabled])');
      await p.evaluate(() => document.activeElement && document.activeElement.blur());
      archivio.occupate.add(k);
      await scelta('a');
      await p.waitForSelector('.gf-avviso:not(.gf-rimaste) .gf-riprova', { timeout: 15000 });
      const d = await riquadri();
      registro.controlla('l\'autorizzazione ridata cade: il riquadro torna subito, accanto all\'errore', giusto(d), JSON.stringify(d));
      archivio.occupate.clear();
      await premi('.gf-avviso:not(.gf-rimaste) .gf-riprova');
      await finoA(() => autorizzata(eventi, k), 50);
      await attesa(800);
      registro.controlla('autorizzata: il riquadro se ne va', autorizzata(eventi, k) && await p.$('.gf-avviso') === null, JSON.stringify(await riquadri()));
    });

    registro.titolo('6 Una riga con due fatture, una sistemata dalla scheda');
    await conPagina(async ({ p, archivio, stato, gruppo, accese, nomeDi, riquadri, finoA, eventi, apri, scelta }) => {
      await gruppo('proposta');
      const [a, b] = (await accese()).filter(nonAutomatica(stato));
      archivio.occupate.add(a).add(b);
      await p.click('#gf-conferma-blocco');
      await p.waitForSelector('.gf-rimaste');
      archivio.occupate.clear();
      await apri(numeroDi(stato, a));
      await p.waitForSelector('#gf-salva:not([disabled])');
      await scelta('c');
      await finoA(() => eventi(a).length > 0, 50);
      await attesa(600);
      const [r] = await riquadri();
      registro.controlla('nella riga resta solo l\'altra', Boolean(r) && r.titolo === '1 fattura è rimasta com\'era' && r.righe.map(x => x.testo).join('|') === `${nomeDi(b)}: ${OCCUPATA}`, JSON.stringify(r));
      const mandati = blocchiMandati(p);
      await p.click('.gf-rimaste .gf-riprova');
      await finoA(() => eventi(b).length > 0, 40);
      await attesa(600);
      registro.controlla('«Riprova» manda solo l\'altra', mandati.length === 1 && mandati[0].chiavi.join() === b, JSON.stringify(mandati));
      registro.controlla('sistemate tutte e due: nessun avviso', await p.$('.gf-avviso') === null, JSON.stringify(await riquadri()));
    });

    registro.titolo('7 Un blocco di più di 60');
    await conPagina(async ({ p, archivio, stato, gruppo, accese, nomeDi, riquadri, finoA }) => {
      const modello = stato.coda.find(c => c.Blocco === 'ProposteUnivoche');
      const sue = stato.righe.filter(r => r.Chiave === modello.Chiave);
      for (let i = 0; i < 65; i += 1) {
        const Numero = `${500 + i}/2026`;
        const Chiave = `${modello.PartitaIva}|TD01|2026|${Numero}`;
        stato.coda.push({ ...modello, Chiave, Numero, NomeFile: `IT00000000000_B${String(i).padStart(4, '0')}.xml` });
        for (const r of sue) stato.righe.push({ ...r, Chiave });
      }
      await p.reload();
      await p.waitForSelector('.gf-fattura', { timeout: 20000 });
      const mandati = blocchiMandati(p);
      await gruppo('proposta');
      const chiavi = await accese();
      const ferme = [chiavi[1], chiavi[chiavi.length - 1]];
      for (const k of ferme) archivio.occupate.add(k);
      await p.click('#gf-conferma-blocco');
      await finoA(async () => { const [r] = await riquadri(); return r && r.titolo.startsWith('2 '); }, 50);
      const r = await riquadri();
      registro.controlla('due richieste, la prima di 60', mandati.length === 2 && mandati[0].chiavi.length === 60 && mandati[1].chiavi.length === chiavi.length - 60, JSON.stringify(mandati.map(m => m.chiavi.length)));
      registro.controlla('un riquadro solo, una riga coi nomi di tutte e due', r.length === 1 && r[0].titolo === '2 fatture sono rimaste com\'erano' && r[0].righe.map(x => x.testo).join('|') === `${ferme.map(nomeDi).join(', ')}: ${OCCUPATA}`, JSON.stringify(r));
      archivio.occupate.clear();
      await p.click('.gf-rimaste .gf-riprova');
      await finoA(async () => await p.$('.gf-rimaste') === null && mandati.length === 4, 40);
      registro.controlla('«Riprova» rimanda le due, ognuna col suo invio, e il riquadro se ne va', mandati.slice(2).map(m => m.chiavi.join()).join('|') === ferme.join('|') && await p.$('.gf-avviso') === null, JSON.stringify(mandati.slice(2)));
    });

    registro.titolo('8 Una fattura sola, avviso a parte');
    await conPagina(async ({ p, stato, gruppo, accese, nomeDi, finoA, eventi, apri, scelta, testi }) => {
      const k = await apri('102/2026');
      await scelta('c');
      await gruppo('pronte');
      for (const x of await accese()) if (x !== k) await p.uncheck(`.gf-in-blocco[value="${x}"]`);
      stato.giri[0].ChiusoIl = new Date().toISOString();
      await p.click('#gf-conferma-blocco');
      const conNome = async () => (await testi('.gf-avviso')).filter(x => x.startsWith(`${nomeDi(k)}: L\'autorizzazione`) || x.startsWith(`${nomeDi(k)}: La codifica ora`)).map(x => x.replace(/ ×$/, ''));
      await finoA(async () => (await conNome()).length > 0, 40);
      const a = await conNome();
      registro.controlla('codifica caduta: «non è partita»', a.join('|') === `${nomeDi(k)}: L'autorizzazione non è partita, perché la codifica non è stata salvata.`, a.join('|'));
      stato.giri[0].ChiusoIl = null;
      await apri('102/2026');
      await p.waitForSelector('#gf-salva:not([disabled])');
      await scelta('c');
      await finoA(() => eventi(k).length > 0, 50);
      await attesa(800);
      const b = await conNome();
      registro.controlla('salvata la codifica: «va ridata»', b.join('|') === `${nomeDi(k)}: La codifica ora è salvata. L'autorizzazione va ridata.`, b.join('|'));
      await apri('102/2026');
      await p.waitForSelector('#gf-autorizza:not([disabled])');
      await scelta('a');
      const c = await conNome();
      registro.controlla('autorizzazione ridata e in attesa: non si vede', c.length === 0, c.join('|'));
      await finoA(() => autorizzata(eventi, k), 50);
      await attesa(600);
      registro.controlla('autorizzata: nessun avviso', autorizzata(eventi, k) && await p.$('.gf-avviso') === null, (await testi('.gf-avviso')).join('|'));
    });

    registro.titolo('9 «Riprova» su una fattura intanto autorizzata');
    for (const inBlocco of [true, false]) {
      await conPagina(async ({ p, archivio, stato, gruppo, accese, nomeDi, finoA, eventi, apri, scelta, testi }) => {
        const k = await apri('102/2026');
        archivio.occupate.add(k);
        lenta(archivio, 2000);
        if (inBlocco) {
          await gruppo('proposta');
          for (const x of await accese()) if (x !== k) await p.uncheck(`.gf-in-blocco[value="${x}"]`);
          await p.click('#gf-conferma-blocco');
        } else await scelta('c');
        await gruppo('pronte');
        for (const x of await accese()) if (x !== k) await p.uncheck(`.gf-in-blocco[value="${x}"]`);
        await p.click('#gf-conferma-blocco');
        await finoA(async () => (await testi('.gf-avviso')).some(x => /L'autorizzazione non è partita|Autorizzazione non partita/.test(x)), 40);
        const prima = (await testi('.gf-avviso')).join('|');
        archivio.occupate.clear();
        archivio.transazione([daAltri(stato, k, { Tipo: 'Autorizzazione', Decisione: 'Autorizzata' })]);
        await p.click('.gf-avviso .gf-riprova');
        await finoA(async () => (await testi('.gf-avviso')).some(x => /già autorizzat/.test(x)), 40);
        await attesa(800);
        const dopo = await testi('.gf-avviso');
        registro.controlla(`${inBlocco ? 'blocco' : 'scheda'}: solo «già autorizzata», niente sull'autorizzazione`, /non è partita|non partita/.test(prima) && dopo.length === 1 && /già autorizzata\. Prima va rinviata o non autorizzata\./.test(dopo[0])
          && !/partit|ridat/.test(dopo[0]) && eventi(k).length === 1, `${nomeDi(k)} · ${prima} → ${dopo.join('|')}`);
      });
    }
  },
};
