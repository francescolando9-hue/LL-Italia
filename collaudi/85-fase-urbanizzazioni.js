// Urbanizzazioni: prima il lotto, poi la fase (dalla 0.64.0).
//
// Decisione di Francesco del 09/12/2026 alle 09:04, su richiesta di Giovanni:
// per BRU e SNU, nel modulo Foto, si sceglie il lotto e poi la fase. Le
// cartelle diventano `<Lotto>\<Fase>\<AAAAMM>\`; il lotto resta nel campo
// `fase`, la fase dentro il lotto viaggia in `faseLotto`.
//
// PREVISIONE, scritta prima di far girare il collaudo:
//   - l'elenco delle fasi delle urbanizzazioni ha 8 voci e la sua impronta è
//     quella calcolata dal master (versione 2026-11-19.1, attività dei lotti);
//   - SNU: il menù «Fase» è nascosto finché non c'è un lotto; scelto Lotto2
//     compare con 8 voci e nessuna scelta; senza la fase Invia resta spento e
//     l'avviso dice «Per inviare manca: fase.» (dalla 0.66.7; era «Scegli la fase»);
//   - scelta «Strade», al flow arrivano `fase: "Lotto2"` e `faseLotto: "Strade"`;
//   - su un edificio (MAR, Ponteggio) il menù non c'è e `faseLotto` vale null;
//   - dopo l'invio il menù riparte da «— scegli la fase —»;
//   - «Correggi» sulla foto di SNU: il riquadro riparte da «Strade»; cambiata
//     in «Marciapiedi», la correzione arriva con `faseLotto: "Marciapiedi"` e
//     `correggeIdClient` della prima;
//   - nessun errore in console.
const crypto = require('crypto');
const { nuovoTelefono, configura, materiale } = require('./aiuto');

const IMPRONTA_DAL_MASTER = '75216161d966183c7893c78baccb88e147434b2648fa3938dee3b86ab1801bd7';

module.exports = {
  nome: 'Urbanizzazioni: lotto, poi fase (0.64.0)',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const { contesto, pagina, errori } = await nuovoTelefono(browser);
    await configura(pagina, app.indirizzo, {
      foto: { endpoint: flow.endpoint('foto'), token: 'PROVA', conservaUltime: 20, limiteMB: 20 },
    });
    await pagina.goto(app.indirizzo + '/index.html#/foto');
    await pagina.waitForSelector('#commessa');

    registro.titolo('L’elenco è la copia del master');
    const elenco = await pagina.evaluate(async () => {
      const m = await import('./core/fasi-urbanizzazioni.js');
      return { fasi: m.FASI_URBANIZZAZIONI, impronta: m.IMPRONTA_FASI_URBANIZZAZIONI, versione: m.VERSIONE_MASTER_URBANIZZAZIONI };
    });
    const calcolata = crypto.createHash('sha256').update(JSON.stringify(elenco.fasi.map(f => f.etichetta)), 'utf8').digest('hex');
    registro.dice('voci', elenco.fasi.map(f => f.codice).join(' '));
    registro.controlla('8 voci, codici senza spazi', elenco.fasi.length === 8 && elenco.fasi.every(f => /^[A-Z][A-Za-z]+$/.test(f.codice)));
    registro.controlla('impronta delle etichette = quella del master 2026-11-19.1',
      calcolata === IMPRONTA_DAL_MASTER && elenco.impronta === IMPRONTA_DAL_MASTER && elenco.versione === '2026-11-19.1', calcolata);

    const visibile = sel => pagina.$eval(sel, e => !e.classList.contains('nascosto') && getComputedStyle(e).display !== 'none');
    const voci = sel => pagina.$$eval(`${sel} option`, o => o.filter(e => e.value).map(e => e.value));
    const scegliCommessa = async codice => {
      await pagina.selectOption('#commessa', codice);
      await aiuto.attendiMarcatore(pagina, m => m.startsWith(`${codice}|`), `menù rifatto per ${codice}`);
    };
    // La prima richiesta arrivata dopo `prima` che è un invio di foto (e che
    // soddisfa `cerca`): il flow riceve anche richieste di sottofondo, e
    // prendere l'ultima arrivata a volte dava una di quelle (corr = {}).
    const aspettaArrivo = async (prima, cerca = () => true) => {
      const trova = () => flow.stato.ricevuti.slice(prima).find(r => r && typeof r.nomeFile === 'string' && cerca(r));
      const fine = Date.now() + 90000;
      while (!trova() && Date.now() < fine) await new Promise(r => setTimeout(r, 300));
      return trova();
    };

    registro.titolo('SNU: lotto, poi fase');
    await scegliCommessa('SNU');
    registro.controlla('senza lotto il menù «Fase» non c’è', !(await visibile('#campo-fase-lotto')));
    await pagina.selectOption('#fase', 'Lotto2');
    await aiuto.attendi(pagina, () => !document.querySelector('#campo-fase-lotto').classList.contains('nascosto'), 'menù Fase', 10000);
    const fasi = await voci('#fase-lotto');
    registro.controlla('scelto Lotto2 compare «Fase» con le 8 voci, nessuna scelta',
      fasi.length === 8 && (await pagina.$eval('#fase-lotto', e => e.value)) === '', fasi.join(' '));
    registro.controlla('l’etichetta dice «Fase»', (await pagina.$eval('label[for="fase-lotto"]', e => e.textContent.trim())) === 'Fase');

    await pagina.setInputFiles('#input-galleria', [materiale('scatto-exif.jpg')]);
    await aiuto.attendi(pagina, () => document.querySelectorAll('.foto-anteprima').length === 1, 'anteprima', 90000);
    // Dalla 0.66.7 (proposta 4A; «Sì, tutte le A», Francesco, 15/12/2026) il
    // motivo è «Per inviare manca: fase.», con la parola a schermo del campo;
    // sostituisce «Scegli la fase per inviare.».
    await aiuto.attendi(pagina, () => document.querySelector('#avviso-invio').textContent.trim() === 'Per inviare manca: fase.', 'avviso', 10000);
    registro.controlla('senza la fase Invia resta spento e l’avviso lo dice',
      await pagina.$eval('#invia', e => e.disabled), await pagina.$eval('#avviso-invio', e => e.textContent.trim()));

    await pagina.selectOption('#fase-lotto', 'Strade');
    await aiuto.attendi(pagina, () => !document.querySelector('#invia').disabled, 'Invia acceso', 10000);
    const prima = flow.stato.ricevuti.length;
    await pagina.click('#invia');
    const snu = await aspettaArrivo(prima);
    registro.dice('payload', `fase ${JSON.stringify(snu && snu.fase)} · faseLotto ${JSON.stringify(snu && snu.faseLotto)}`);
    registro.controlla('al flow: fase Lotto2, faseLotto Strade', snu && snu.fase === 'Lotto2' && snu.faseLotto === 'Strade');
    registro.controlla('e la fase del lotto viaggia anche in scala, la colonna che il flow già scrive', snu && snu.scala === 'Strade', JSON.stringify(snu && snu.scala));
    await aiuto.attendi(pagina, () => document.querySelector('#commessa').value === '', 'cantiere azzerato', 10000);
    registro.controlla('dopo l’invio la fase riparte vuota', (await pagina.$eval('#fase-lotto', e => e.value)) === '');

    registro.titolo('Su un edificio niente fase del lotto');
    await scegliCommessa('MAR');
    await pagina.selectOption('#fase', 'Ponteggio');
    registro.controlla('su MAR il menù «Fase» non c’è', !(await visibile('#campo-fase-lotto')));
    await pagina.setInputFiles('#input-galleria', [materiale('scatto-exif.jpg')]);
    await aiuto.attendi(pagina, () => document.querySelectorAll('.foto-anteprima').length === 1, 'anteprima', 90000);
    await aiuto.attendi(pagina, () => !document.querySelector('#invia').disabled, 'Invia acceso', 10000);
    const prima2 = flow.stato.ricevuti.length;
    await pagina.click('#invia');
    const mar = await aspettaArrivo(prima2);
    registro.controlla('al flow: faseLotto null (non stringa vuota) e scala null', mar && mar.fase === 'Ponteggio' && mar.faseLotto === null && mar.scala === null,
      JSON.stringify(mar && [mar.faseLotto, mar.scala]));

    registro.titolo('Correggi: la fase del lotto si cambia');
    await aiuto.attendi(pagina, () => document.querySelectorAll('.foto-rimanda').length >= 2, 'due «Correggi»', 60000);
    // La foto di SNU è la più vecchia: l'ultima riga con «Correggi».
    const bottoni = await pagina.$$('.foto-rimanda');
    await bottoni[bottoni.length - 1].click();
    await aiuto.attendi(pagina, () => Boolean(document.querySelector('#r-fase-lotto')), 'riquadro', 10000);
    await aiuto.attendi(pagina, () => document.querySelector('#r-fase-lotto').value !== '', 'fase del riquadro', 10000);
    registro.controlla('il riquadro riparte da «Strade»', (await pagina.$eval('#r-fase-lotto', e => e.value)) === 'Strade');
    registro.controlla('senza cambiare niente «Manda corretta» è spento', await pagina.$eval('#r-manda', e => e.disabled));
    await pagina.selectOption('#r-fase-lotto', 'Marciapiedi');
    await aiuto.attendi(pagina, () => !document.querySelector('#r-manda').disabled, 'Manda corretta acceso', 10000);
    const prima3 = flow.stato.ricevuti.length;
    await pagina.click('#r-manda');
    const corr = await aspettaArrivo(prima3, r => Boolean(r.correggeIdClient));
    registro.controlla('la correzione arriva con Lotto2 · Marciapiedi e dice quale foto corregge',
      corr && corr.fase === 'Lotto2' && corr.faseLotto === 'Marciapiedi' && corr.scala === 'Marciapiedi' && corr.correggeIdClient === snu.idClient,
      JSON.stringify(corr && { fase: corr.fase, faseLotto: corr.faseLotto, corregge: corr.correggeIdClient }));

    registro.titolo('Una fase delle urbanizzazioni in scala solo sulle urbanizzazioni');
    const guardia = await pagina.evaluate(async () => {
      const { scalaDaInviare } = await import('./core/fasi-urbanizzazioni.js');
      const { corpoInvio } = await import('./modules/foto/invio.js');
      const corpo = r => corpoInvio({ idClient: 'x', tipo: 'ARCHIVIO', autore: 'Prova', ...r }, {}, '', 'disp', '0.64.0');
      return {
        tn1Palazzina: corpo({ commessa: 'TN1', fase: 'Strutture', piano: 'P1', scala: '4', faseLotto: 'Strade' }).scala,
        tn1Fase: corpo({ commessa: 'TN1', fase: 'Strutture', piano: 'P1', scala: 'Strade' }).scala,
        mngFase: corpo({ commessa: 'MNG', fase: 'Strutture', scala: 'Marciapiedi', faseLotto: 'Marciapiedi' }).scala,
        snuSenzaFase: corpo({ commessa: 'SNU', fase: 'Lotto1' }).scala,
        snuFaseIgnota: corpo({ commessa: 'SNU', fase: 'Lotto1', faseLotto: 'Giardino' }).scala,
        snuPalazzina: corpo({ commessa: 'SNU', fase: 'Lotto1', scala: '4' }).scala,
        bru: corpo({ commessa: 'BRU', fase: 'Lotto3', faseLotto: 'OpereAVerde' }).scala,
        pura: [scalaDaInviare({ fase: 'Strutture', scala: 'Strade' }, false), scalaDaInviare({ fase: 'Lotto2', faseLotto: 'Strade' }, false)],
      };
    });
    registro.dice('scala inviata', JSON.stringify(guardia));
    registro.controlla('TN1 con palazzina 4: scala resta «4», anche con una faseLotto rimasta nel record', guardia.tn1Palazzina === '4');
    registro.controlla('fuori dalle urbanizzazioni una fase in scala non parte mai (TN1, MNG)', guardia.tn1Fase === null && guardia.mngFase === null && guardia.pura.every(x => x === null));
    registro.controlla('sulle urbanizzazioni senza fase, con una fase sconosciuta o con una palazzina: scala null', guardia.snuSenzaFase === null && guardia.snuFaseIgnota === null && guardia.snuPalazzina === null);
    registro.controlla('su BRU la fase del lotto in scala', guardia.bru === 'OpereAVerde');

    registro.controllaConsole(errori);
    await contesto.close();
  },
};
