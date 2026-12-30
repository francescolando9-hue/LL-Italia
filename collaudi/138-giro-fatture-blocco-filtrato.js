// Collaudo 138 — Giro fatture: la conferma in blocco vale solo per ciò che i filtri lasciano a vista (Francesco, 28/12/2026).
// La regola: si autorizza solo ciò che si è scelto e visto.
//
// Banco: creaBanco({ giroFatture: true }), archivio finto del giro (DATI INVENTATI) con le scadenze di scadenze-finte.js,
// un banco nuovo per ogni parte.
//
// PREVISIONE, scritta prima di girarlo; sul codice di 0b5d300 rossi in tutte le parti:
//   1  caso tipo, «bianchi» entro il 31/12 su «Pronte da autorizzare»: 3 caselle accese (posizioni 1, 15, 29), «Autorizza
//      3 fatture», la testata con numero e totale delle 3, ogni voce con la scadenza; confermando, 3 autorizzazioni e
//      nessun'altra;
//   2  la «Codifica proposta» con gli stessi filtri: si confermano solo le 2 (8 e 50), non la 22 (01/01) né la 36
//      (senza scadenza), e il pannello dice 1 senza scadenza fuori;
//   3  pannello aperto senza filtri (tutte accese), poi il filtro: restano le 3, «N spunte tolte», confermando solo le 3;
//      tolto il filtro a pannello aperto le altre rientrano SPENTE;
//   4  «tutte» col filtro accende solo quelle a vista;
//   5  l'elenco si aggiorna col pannello aperto (una esce dal filtro, una la decide un'altra persona): le spunte cadono,
//      si dice quante, e la conferma manda solo le rimaste;
//   6  «Già pagata» si vede nella voce del pannello.
//
// Secondo giro (28/12/2026 14:33), il caso vero: «entro il» porta nel pannello anche le scadute da mesi e la nota di
// credito (4 pronte), dette una per una con «Scaduta il» e contate («2 già scadute»); a pannello aperto il menù su
// «proprio il» lascia le 2 del giorno, le 2 spunte cadono e si dice, e si autorizzano solo quelle. PREVISIONE, scritta
// prima: sul codice di 548bd71 rosse le parti 1 e 7.
//
// Terzo giro, testi del Designer (28/12/2026 16:14), PREVISIONE scritta prima; sul codice di 8b27211 rosse le parti 1, 2,
// 3, 5, 7, 8 e 9: le spunte tolte dette più corte («10 spunte tolte: fatture uscite dall'elenco o cambiate.», e il
// singolare), e nel riquadro «N senza scadenza di questo gruppo …», col singolare e il plurale.
//
// Quarto giro, le note di credito (28/12/2026 16:18), PREVISIONE scritta prima; sul codice di prima rosse le parti 1 e 7:
// la voce della 43 dice «Nota di credito del …» e le già scadute sono 1, non 2; le fatture nel pannello restano 4.
const { creaPagina, scegliFiltro, scriviFiltro } = require('./pagina-giro-fatture');
const aiuto = require('./aiuto');
const { ENTRO, PRONTE_DENTRO, PROPOSTE_DENTRO, PRONTE_PROPRIO, VOCI_PRONTE, it, scriviScadenze, chiaviDi } = require('./scadenze-finte');

const PORTA = aiuto.PORTA_APP + 70; // +70 app, +71 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));

module.exports = {
  nome: 'Giro fatture: conferma in blocco filtrata per fornitore e scadenza',

  async esegui({ browser, registro }) {
    const { conPagina, daAltri } = creaPagina({ browser, registro, porta: PORTA });
    const stesse = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
    // Scadenze scritte, poi il giro riletto: la pagina si ricarica.
    const conScadenze = fai => conPagina(async x => {
      scriviScadenze(x.stato);
      await x.p.reload();
      await x.p.waitForSelector('.gf-fattura', { timeout: 20000 });
      const scrivi = async (sel, valore) => { await scriviFiltro(x.p, sel, valore); await attesa(700); };
      await fai({
        ...x,
        filtri: async () => { await scrivi('#gf-f-fornitore', 'bianchi'); await scrivi('#gf-f-scadenza', ENTRO); },
        scrivi,
        nelPannello: () => x.p.$$eval('.gf-in-blocco', c => c.map(y => y.value)),
        autorizzazioni: () => x.stato.decisioni.filter(d => d.Tipo === 'Autorizzazione').map(d => d.Chiave),
        codifiche: () => [...new Set(x.stato.decisioni.filter(d => d.Tipo === 'Codifica').map(d => d.Chiave))],
      });
    });

    registro.titolo('1 Caso tipo: un fornitore, entro il 31/12, pronte da autorizzare');
    await conScadenze(async ({ p, stato, filtri, gruppo, accese, nelPannello, autorizzazioni, testo, testi, finoA }) => {
      await filtri();
      await gruppo('pronte');
      const attese = chiaviDi(stato, PRONTE_DENTRO);
      registro.controlla('nel pannello le 4 attese, tutte accese', stesse(await nelPannello(), attese) && stesse(await accese(), attese), `${(await nelPannello()).length} voci, ${(await accese()).length} accese`);
      registro.controlla('«Autorizza 4 fatture»', await testo('#gf-conferma-blocco') === 'Autorizza 4 fatture', await testo('#gf-conferma-blocco'));
      const somma = attese.reduce((n, k) => n + stato.coda.find(c => c.Chiave === k).Totale, 0);
      const atteso = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' }).format(somma);
      const legenda = await testo('#gf-pannello legend');
      registro.controlla('la testata ha numero e totale delle spuntate, con la nota di credito in meno', legenda.includes('spuntate 4 di 4') && legenda.replace(/\s/g, '').includes(atteso.replace(/\s/g, '')), `${legenda} · atteso ${atteso}`);
      const voci = await testi('.gf-voce-scadenza');
      registro.controlla('ogni voce con la scadenza, per scadenza, le passate «Scaduta il»', voci.join() === VOCI_PRONTE.join(), voci.join(' | '));
      const frase = await testo('#gf-pannello-filtro');
      registro.controlla('il pannello dice il filtro, la senza scadenza fuori e le già scadute', /bianchi/i.test(frase) && frase.includes(`scadenza entro il ${it(ENTRO)}`) && frase.includes('1 senza scadenza di questo gruppo resta fuori.') && frase.includes('1 già scaduta.'), frase);
      await p.click('#gf-conferma-blocco');
      await finoA(() => autorizzazioni().length >= 4);
      await attesa(1500);
      registro.controlla('autorizzate le 4 e nessun\'altra', stesse(autorizzazioni(), attese) && stato.decisioni.length === 4, `${autorizzazioni().length} autorizzazioni, ${stato.decisioni.length} eventi`);
    });

    registro.titolo('2 Le codifiche proposte con gli stessi filtri');
    await conScadenze(async ({ p, stato, filtri, gruppo, nelPannello, codifiche, autorizzazioni, testo, finoA }) => {
      await filtri();
      await gruppo('proposta');
      const attese = chiaviDi(stato, PROPOSTE_DENTRO);
      registro.controlla('nel pannello le 2 attese', stesse(await nelPannello(), attese), `${(await nelPannello()).length}`);
      registro.controlla('1 senza scadenza di questo gruppo resta fuori, detto', (await testo('#gf-pannello-filtro')).includes('1 senza scadenza di questo gruppo resta fuori.'), await testo('#gf-pannello-filtro'));
      await p.click('#gf-conferma-blocco');
      await finoA(() => codifiche().length >= 2);
      await attesa(1500);
      registro.controlla('codificate le 2 e nessun\'altra, nessuna autorizzazione', stesse(codifiche(), attese) && autorizzazioni().length === 0, `${codifiche().length} codificate`);
    });

    registro.titolo('3 Il filtro cambia col pannello aperto');
    await conScadenze(async ({ p, stato, filtri, scrivi, gruppo, accese, nelPannello, autorizzazioni, testo, finoA }) => {
      await gruppo('pronte');
      const tutte = await accese();
      registro.controlla('senza filtri tutte accese, niente spunte tolte', tutte.length > 10 && await testo('#gf-cadute') === '', `${tutte.length}`);
      await filtri();
      const attese = chiaviDi(stato, PRONTE_DENTRO);
      registro.controlla('col filtro restano le 4, accese', stesse(await nelPannello(), attese) && stesse(await accese(), attese), `${(await nelPannello()).length}, ${(await accese()).length}`);
      registro.controlla(`le ${tutte.length - 4} spunte uscite si dicono`, await testo('#gf-cadute') === `${tutte.length - 4} spunte tolte: fatture uscite dall'elenco o cambiate.`, await testo('#gf-cadute'));
      await scrivi('#gf-f-fornitore', '');
      await scrivi('#gf-f-scadenza', '');
      registro.controlla('tolto il filtro rientrano spente: restano accese solo le 4', (await nelPannello()).length === tutte.length && stesse(await accese(), attese), `${(await nelPannello()).length} voci, ${(await accese()).length} accese`);
      await filtri();
      await p.click('#gf-conferma-blocco');
      await finoA(() => autorizzazioni().length >= 4);
      await attesa(1500);
      registro.controlla('autorizzate solo le 4', stesse(autorizzazioni(), attese), `${autorizzazioni().length}`);
    });

    registro.titolo('4 «Tutte» accende solo quelle a vista');
    await conScadenze(async ({ p, stato, filtri, scrivi, gruppo, accese, autorizzazioni, finoA }) => {
      await filtri();
      await gruppo('pronte');
      await p.click('.gf-tutto-blocco');
      registro.controlla('spente tutte con «tutte»', (await accese()).length === 0);
      await p.click('.gf-tutto-blocco');
      const attese = chiaviDi(stato, PRONTE_DENTRO);
      registro.controlla('riaccese: solo le 4 a vista', stesse(await accese(), attese), `${(await accese()).length}`);
      await scrivi('#gf-f-fornitore', '');
      registro.controlla('tolto il fornitore le altre entro il 31/12 rientrano spente', stesse(await accese(), attese), `${(await accese()).length}`);
      await scrivi('#gf-f-fornitore', 'bianchi');
      await p.click('#gf-conferma-blocco');
      await finoA(() => autorizzazioni().length >= 4);
      await attesa(1500);
      registro.controlla('autorizzate solo le 4', stesse(autorizzazioni(), attese), `${autorizzazioni().length}`);
    });

    registro.titolo('5 L\'elenco si aggiorna col pannello aperto');
    await conScadenze(async ({ p, stato, regole, apri, filtri, gruppo, accese, nelPannello, autorizzazioni, testo, finoA }) => {
      const [k1, k15, k29, k43] = chiaviDi(stato, PRONTE_DENTRO);
      // La A su una fattura di un altro fornitore, con la risposta lenta: la sua codifica cambia sul server, la
      // funzione la rifiuta e la pagina rilegge il giro, col pannello intanto aperto.
      const [k3] = chiaviDi(stato, [3]);
      regole.push({ azione: 'decidi', ritardo: 4000, volte: 1 });
      await apri('103/2026');
      for (const r of stato.righe.filter(x => x.Chiave === k3)) r.Commessa = r.Commessa === 'CED' ? 'BOS' : 'CED';
      await p.keyboard.press('a');
      await filtri();
      await gruppo('pronte');
      registro.controlla('aperto il pannello: le 4 accese', stesse(await accese(), [k1, k15, k29, k43]), `${(await accese()).length}`);
      // Intanto il giro sposta la scadenza della 15 e un'altra persona rinvia la 29.
      stato.coda.find(c => c.Chiave === k15).Scadenza = '2027-02-01';
      stato.decisioni.push(daAltri(stato, k29, { Tipo: 'Autorizzazione', Decisione: 'Rinviata', Nota: 'di prova', Motivo: null, Quando: new Date().toISOString(), Recepimento: 'Nuova' }));
      await finoA(async () => (await nelPannello()).length === 2, 80);
      registro.controlla('nel pannello restano la 1 e la nota di credito, accese', stesse(await nelPannello(), [k1, k43]) && stesse(await accese(), [k1, k43]), `${(await nelPannello()).length} voci, ${(await accese()).length} accese`);
      registro.controlla('«2 spunte tolte», e «Autorizza 2 fatture»', await testo('#gf-cadute') === '2 spunte tolte: fatture uscite dall\'elenco o cambiate.' && await testo('#gf-conferma-blocco') === 'Autorizza 2 fatture', `${await testo('#gf-cadute')} · ${await testo('#gf-conferma-blocco')}`);
      await p.click('#gf-conferma-blocco');
      await finoA(() => autorizzazioni().filter(k => k === k1).length === 1, 60);
      await attesa(1500);
      const miei = autorizzazioni().filter(k => k !== k29);
      registro.controlla('autorizzate solo le 2 rimaste', stesse(miei, [k1, k43]), miei.join(', '));
    });

    registro.titolo('7 Il caso vero: a pannello aperto si passa a «proprio il»');
    await conScadenze(async ({ p, stato, filtri, gruppo, accese, nelPannello, autorizzazioni, testo, finoA }) => {
      await filtri();
      await gruppo('pronte');
      registro.controlla('«entro il»: 4 nel pannello, «1 già scaduta»', (await nelPannello()).length === 4 && (await testo('#gf-pannello-filtro')).includes('1 già scaduta.'), await testo('#gf-pannello-filtro'));
      await scegliFiltro(p, '#gf-f-modo', 'proprio');
      await attesa(700);
      const attese = chiaviDi(stato, PRONTE_PROPRIO);
      registro.controlla('«proprio il»: nel pannello e accese solo le 2 del giorno', stesse(await nelPannello(), attese) && stesse(await accese(), attese), `${(await nelPannello()).length} voci, ${(await accese()).length} accese`);
      registro.controlla('«2 spunte tolte», e «Autorizza 2 fatture»', await testo('#gf-cadute') === '2 spunte tolte: fatture uscite dall\'elenco o cambiate.' && await testo('#gf-conferma-blocco') === 'Autorizza 2 fatture', `${await testo('#gf-cadute')} · ${await testo('#gf-conferma-blocco')}`);
      const frase = await testo('#gf-pannello-filtro');
      registro.controlla('la frase dice «proprio il», senza «già scadute»', frase.includes(`scadenza proprio il ${it(ENTRO)}`) && !/già scadut/.test(frase), frase);
      await p.click('.gf-tutto-blocco');
      await p.click('.gf-tutto-blocco');
      registro.controlla('«tutte» accende solo quelle del giorno', stesse(await accese(), attese), `${(await accese()).length}`);
      await scegliFiltro(p, '#gf-f-modo', 'entro');
      await attesa(700);
      registro.controlla('tornando a «entro il» scadute e nota di credito rientrano spente', (await nelPannello()).length === 4 && stesse(await accese(), attese), `${(await nelPannello()).length} voci, ${(await accese()).length} accese`);
      await scegliFiltro(p, '#gf-f-modo', 'proprio');
      await attesa(700);
      await p.click('#gf-conferma-blocco');
      await finoA(() => autorizzazioni().length >= 2);
      await attesa(1500);
      registro.controlla('autorizzate solo le 2 del giorno', stesse(autorizzazioni(), attese) && stato.decisioni.length === 2, `${autorizzazioni().length} autorizzazioni, ${stato.decisioni.length} eventi`);
    });

    registro.titolo('8 Una spunta sola: il singolare');
    await conScadenze(async ({ p, scrivi, gruppo, accese, testo }) => {
      await scrivi('#gf-f-fornitore', 'bianchi');
      await gruppo('pronte');
      registro.controlla('col solo fornitore le 5 pronte, accese', (await accese()).length === 5, `${(await accese()).length}`);
      await scrivi('#gf-f-scadenza', ENTRO);
      registro.controlla('esce la sola senza scadenza, detta al singolare', await testo('#gf-cadute') === '1 spunta tolta: fattura uscita dall\'elenco o cambiata.', await testo('#gf-cadute'));
    });

    registro.titolo('9 Due senza scadenza nel gruppo: il plurale');
    await conScadenze(async ({ p, stato, filtri, gruppo, testo }) => {
      const [k15] = chiaviDi(stato, [15]);
      stato.coda.find(c => c.Chiave === k15).Scadenza = null;
      await p.reload();
      await p.waitForSelector('.gf-fattura', { timeout: 20000 });
      await filtri();
      await gruppo('pronte');
      const frase = await testo('#gf-pannello-filtro');
      registro.controlla('«2 senza scadenza di questo gruppo restano fuori.»', frase.includes('2 senza scadenza di questo gruppo restano fuori.'), frase);
    });

    registro.titolo('6 «Già pagata» nel pannello');
    await conScadenze(async ({ p, stato, filtri, gruppo, testo }) => {
      const [k1] = chiaviDi(stato, PRONTE_DENTRO);
      stato.coda.find(c => c.Chiave === k1).StatoFattura = 'Pagata';
      await p.reload();
      await p.waitForSelector('.gf-fattura', { timeout: 20000 });
      await filtri();
      await gruppo('pronte');
      const voce = await p.$eval(`.gf-in-blocco[value="${k1}"]`, x => x.closest('label').innerText.replace(/\s+/g, ' ')).catch(() => '');
      registro.controlla('la voce dice «Già pagata», le altre no', /Già pagata/.test(voce) && (await testo('#gf-pannello')).match(/Già pagata/g).length === 1, voce);
    });
  },
};
