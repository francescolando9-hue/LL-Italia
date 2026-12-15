// Permessi per modulo e livello nel gestionale, «Cosa cambia» con «Conferma»,
// e il caso del 7B: passaggi liberi, data prevista, chiusura solo a chi
// supervisiona (0.63.0, consegna §8, §9 B e §10; testi del Designer del
// 09/12/2026 19:05).
//
// Il flow finto risponde con le funzioni VERE (identita, accesso, regole) su
// tabelle e archivio in memoria. Persone e dati inventati.
//
// PREVISIONE, scritta prima di girarlo (sulla 0.62.0 il riquadro, i livelli,
// «Conferma», la data e «Lavoro finito» non esistono: rosso):
//  1  il riquadro «Cosa cambia coi livelli nuovi · 3» con la frase del Designer,
//     una riga per persona che cambia, «Conferma» su ogni riga e «Conferma tutte»;
//     «Conferma» su una riga la toglie e il titolo dice «· 2»; «Conferma tutte»
//     toglie il riquadro; sul server livelli, caselle, moduli e ruoli sono gli
//     stessi di prima per tutti;
//  2  aperta una persona: «Moduli e livelli» senza frase in testa, Segnalazioni
//     spuntato col livello «Lavora» e la sua riga; «Supervisiona» si salva sul
//     server e la riga cambia; «Riceve i to do» si salva come casella;
//  3  caso del 7B: chi ha la segnalazione la ripassa a sé stesso con la data
//     del 14/12/2026 (il suo nome è nell'elenco di «Passa»): resta a lui, la
//     data è sul server, nella scheda («Intervento previsto») e nell'elenco
//     («intervento previsto il 14/12/2026»);
//  4  chi non supervisiona non ha «Risolto, chiudi», solo «Passa»; una
//     chiusura diretta e firmata è rifiutata dal server (403
//     chiusura_non_ammessa); dalla 0.66.5 «Lavoro finito» non c'è più: si passa
//     al supervisore con lo stesso «Passa», che lo trova in cima all'elenco
//     (lui può chiudere); il supervisore chiude;
//  5  0 errori in console oltre al 403 voluto.
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0630';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const PERSONE = [
  { nome: 'Capo Prova', ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve', 'coordina', 'amministra'] },
  { nome: 'Operaio Uno', ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve'] },
  { nome: 'Operaio Due', ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['riceve'] },
  { nome: 'Operaio Tre', ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['riceve', 'coordina'] },
];
const SEG = 'seg-7b-0630';

module.exports = {
  nome: 'Livelli nel gestionale con «Conferma»; caso del 7B: passaggi liberi, data prevista, chiusura solo ai supervisori',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/segnalazioni-ricevitore')) return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const iniziali = await identita.elencoPersone();
    const idDi = nome => iniziali.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, opzioni) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(({ s, n }) => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: n }));
      }, { s: segn, n: nome });
      const impronta = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di ${nome}`);
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(nome) });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      await t.pagina.reload();
      return t;
    }
    // Un passo costruito a mano e firmato come lo firma l'app.
    const passoFirmato = (p, campi) => p.evaluate(async c => {
      const a = await import('./core/accesso.js');
      const s = JSON.parse(localStorage.getItem('llitalia.segnalazioni'));
      const corpo = await a.conFirma({
        token: s.token, passaA: '', titolo: 'Isolamento controsoffitto bagno', testo: 'Prova', commessa: 'MNG', ambito: 'Alloggio', piano: 'P1', unita: '7B', parteComune: '',
        dataIntervento: new Date().toISOString(), idDispositivo: 'dispositivo-prova-0630', versioneApp: '0.63.0', foto: [], ...c,
      }, 'segnalazioni');
      const r = await fetch(s.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
      let esito = '';
      try { esito = (await r.json()).esito || ''; } catch { esito = ''; }
      return { stato: r.status, esito };
    }, campi);
    const riga7b = () => [...archivio.segnalazioni.values()].find(r => r.IdSegnalazione === SEG) || {};
    const attendi = async (cond, ms = 15000) => {
      const fine = Date.now() + ms;
      while (Date.now() < fine) {
        if (await cond()) return true;
        await new Promise(r => setTimeout(r, 200));
      }
      return Boolean(await cond());
    };
    const permessi = async id => { const p = await identita.persona(id); return JSON.stringify([p.livelli, p.caselle, p.moduli, p.ruoli]); };

    // --- 1 «Cosa cambia» e «Conferma» -------------------------------------------
    registro.titolo('1 «Cosa cambia coi livelli nuovi · 3», «Conferma» e «Conferma tutte»');
    const prima = {};
    for (const p of iniziali) prima[p.id] = await permessi(p.id);
    const C = await dispositivo('Capo Prova', PC);
    const c = C.pagina;
    await c.goto(`${app.indirizzo}/index.html#/gestione`);
    await c.waitForSelector('#g-cosa-cambia', { timeout: 15000 }).catch(() => {});
    const riquadro = await c.evaluate(() => {
      const s = document.querySelector('#g-cosa-cambia');
      return s ? {
        titolo: s.querySelector('h2').textContent.replace(/\s+/g, ' ').trim(),
        frase: s.querySelector('p.aiuto').textContent,
        righe: [...s.querySelectorAll('.g-cosa-cambia-riga')].map(r => r.innerText.replace(/\s+/g, ' ').trim()),
        conferme: s.querySelectorAll('[data-conferma-livelli]').length,
        tutte: Boolean(s.querySelector('#g-conferma-tutte')),
      } : null;
    });
    registro.controlla('titolo «Cosa cambia coi livelli nuovi · 3» e la frase del Designer',
      riquadro && riquadro.titolo === 'Cosa cambia coi livelli nuovi · 3'
      && riquadro.frase === 'Per queste persone cambia qualcosa. Conferma, oppure apri la persona e cambia il livello.', JSON.stringify(riquadro));
    registro.controlla('tre righe con «Conferma», e «Conferma tutte»', riquadro && riquadro.righe.length === 3 && riquadro.conferme === 3 && riquadro.tutte, JSON.stringify(riquadro && riquadro.righe));
    registro.controlla('le frasi per persona partono da «Da ora…» o dicono cosa si toglie',
      riquadro && /Operaio Tre.*Da ora chiude qualunque segnalazione.*Da ora apre segnalazioni/.test(riquadro.righe.join(' | '))
      && /Operaio Due.*Non chiude più le segnalazioni che ha in carico/.test(riquadro.righe.join(' | ')), riquadro && riquadro.righe.join(' | '));
    await c.click(`[data-conferma-livelli="${idDi('Operaio Due')}"]`);
    const dopoUna = await attendi(() => c.evaluate(() => document.querySelectorAll('.g-cosa-cambia-riga').length === 2));
    registro.controlla('«Conferma» su Operaio Due: la riga sparisce e il titolo dice «· 2»',
      dopoUna && /· 2$/.test((await c.innerText('#g-cosa-cambia h2')).trim()), (await c.innerText('#g-cosa-cambia h2').catch(() => '')).trim());
    registro.controlla('sul server Operaio Due è salvato coi livelli, con gli stessi permessi',
      (await identita.persona(idDi('Operaio Due'))).convertita === true && await permessi(idDi('Operaio Due')) === prima[idDi('Operaio Due')]);
    await c.click('#g-conferma-tutte');
    const sparito = await attendi(async () => !(await c.$('#g-cosa-cambia')));
    registro.controlla('«Conferma tutte»: il riquadro sparisce', sparito);
    const diversi = [];
    for (const p of iniziali) if (await permessi(p.id) !== prima[p.id]) diversi.push(p.nome);
    registro.controlla('nessun permesso cambiato, per nessuno', diversi.length === 0, diversi.join(', '));

    // --- 2 Una persona: moduli, livelli, caselle ---------------------------------
    registro.titolo('2 Operaio Uno: «Moduli e livelli», «Supervisiona», «Riceve i to do»');
    const uno = idDi('Operaio Uno');
    await c.click(`[data-apri="${uno}"]`);
    const rigaSegn = `.g-persona[data-persona="${uno}"] [data-riga="moduli-segnalazioni"]`;
    await c.waitForSelector(rigaSegn);
    const leggiRiga = () => c.evaluate(s => {
      const r = document.querySelector(s);
      return {
        spunta: r.querySelector('input').checked,
        livello: (r.querySelector('[data-livello][aria-checked="true"]') || {}).textContent || '',
        livelli: [...r.querySelectorAll('[data-livello]')].map(b => b.textContent).join(','),
        riga: (r.querySelector('.g-serve') || {}).textContent || '',
      };
    }, rigaSegn);
    const r0 = await leggiRiga();
    registro.controlla('Segnalazioni spuntato, «Vede, Lavora, Supervisiona», scelto «Lavora» con la sua riga',
      r0.spunta && r0.livelli === 'Vede,Lavora,Supervisiona' && r0.livello === 'Lavora'
      && r0.riga === 'Tutto quello di «Vede»; in più apre segnalazioni e cambia la data dei to do.', JSON.stringify(r0));
    await c.click(`${rigaSegn} [data-livello="supervisiona"]`);
    const salvato = await attendi(async () => (await identita.persona(uno)).livelli.segnalazioni === 'supervisiona');
    const r1 = await leggiRiga();
    registro.controlla('«Supervisiona» salvato sul server, la riga dice «chiude e riapre»',
      salvato && r1.livello === 'Supervisiona' && r1.riga === 'Tutto quello di «Lavora»; in più chiude e riapre le segnalazioni.', JSON.stringify(r1));
    // Torna a «Lavora»: il caso del 7B vuole un Operaio Uno che non supervisiona.
    await c.click(`${rigaSegn} [data-livello="lavora"]`);
    await attendi(async () => (await identita.persona(uno)).livelli.segnalazioni === 'lavora');
    await c.click(`.g-persona[data-persona="${uno}"] input[data-gruppo="caselle"][data-chiave="todo"]`);
    const todo = await attendi(async () => (await identita.persona(uno)).caselle.includes('todo'));
    registro.controlla('«Riceve i to do» salvato come casella', todo);
    const sezioni = await c.$$eval(`.g-persona[data-persona="${uno}"] .g-sezione h3`, l => l.map(h => h.textContent));
    registro.controlla('sezioni «Moduli e livelli» e «Altri permessi»', sezioni[0] === 'Moduli e livelli' && sezioni[1] === 'Altri permessi', sezioni.join(' | '));

    // --- 3 Caso del 7B: ripasso a sé stesso con la data ---------------------------
    registro.titolo('3 Caso del 7B: la segnalazione si ripassa alla persona di turno con la data prevista');
    const aperta = await passoFirmato(c, { azione: 'apertura', idClient: 'cli-7b-apre', idSegnalazione: SEG, operatore: 'Capo Prova', passaA: 'Operaio Uno' });
    registro.controlla('aperta e passata a Operaio Uno', aperta.stato === 200 && riga7b().ToccaA === 'Operaio Uno', JSON.stringify(aperta));
    const U = await dispositivo('Operaio Uno', TELEFONO);
    const u = U.pagina;
    await u.goto(`${app.indirizzo}/index.html#/segnalazioni`);
    await u.waitForSelector('#segn-lettura', { timeout: 15000 }).catch(() => {});
    await aiuto.attendi(u, () => /aggiornato/.test((document.querySelector('#segn-lettura') || {}).innerText || ''), 'elenco di Operaio Uno', 20000);
    await u.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${SEG}`);
    await u.waitForSelector('#segn-azioni', { timeout: 15000 });
    const voci = await u.$$eval('#a-passa option', l => l.map(o => o.value).filter(Boolean));
    registro.controlla('nell\'elenco di «Passa» c\'è anche chi la tiene adesso (sé stesso)', voci.includes('Operaio Uno') && voci.includes('Capo Prova'), voci.join(', '));
    await u.fill('#a-testo', 'Il 14/12 è lì per l\'isolamento');
    await u.selectOption('#a-passa', 'Operaio Uno');
    await u.fill('#a-data-prevista', '2026-12-14');
    await u.click('#passa');
    const conData = await attendi(() => String(riga7b().DataPrevista || '').startsWith('2026-12-14'), 30000);
    registro.controlla('sul server resta a Operaio Uno, con la data del 14/12/2026', conData && riga7b().ToccaA === 'Operaio Uno', JSON.stringify({ tocca: riga7b().ToccaA, data: riga7b().DataPrevista }));
    await u.goto(`${app.indirizzo}/index.html#/segnalazioni`);
    await aiuto.attendi(u, () => /intervento previsto il 14\/12\/2026/.test(document.body.innerText), 'la data nell\'elenco', 20000).catch(() => {});
    registro.controlla('nell\'elenco «intervento previsto il 14/12/2026»', /intervento previsto il 14\/12\/2026/.test(await u.innerText('body')));
    await u.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${SEG}`);
    await u.waitForSelector('#segn-data-prevista', { timeout: 10000 }).catch(() => {});
    const dato = await u.evaluate(() => { const d = document.querySelector('#segn-data-prevista'); return d ? `${d.previousElementSibling.textContent}: ${d.textContent}` : ''; });
    registro.controlla('nella scheda «Intervento previsto: 14/12/2026»', dato === 'Intervento previsto: 14/12/2026', dato);

    // --- 4 Chiusura solo ai supervisori ------------------------------------------
    registro.titolo('4 Chi non supervisiona: niente «Risolto, chiudi», il server rifiuta, «Passa» al supervisore');
    const comandi = await u.evaluate(() => ({ chiudi: Boolean(document.querySelector('#chiudi')), finito: Boolean(document.querySelector('#finito')), passa: Boolean(document.querySelector('#passa')) }));
    registro.controlla('Operaio Uno: solo «Passa», niente «Risolto, chiudi» né «Lavoro finito»', !comandi.chiudi && !comandi.finito && comandi.passa, JSON.stringify(comandi));
    const tentata = await passoFirmato(u, { azione: 'chiusura', idClient: 'cli-7b-chiude-uno', idSegnalazione: SEG, operatore: 'Operaio Uno' });
    registro.controlla('chiusura diretta e firmata di Operaio Uno: 403 chiusura_non_ammessa, resta aperta',
      tentata.stato === 403 && tentata.esito === 'chiusura_non_ammessa' && riga7b().Stato !== 'Chiusa', JSON.stringify(tentata));
    const gruppi = await u.$$eval('#a-passa optgroup', l => l.map(g => ({ g: g.label, n: [...g.querySelectorAll('option')].map(o => o.value) })));
    registro.controlla('nell\'elenco di «Passa» il supervisore sta in cima, fra i responsabili',
      gruppi.length === 2 && gruppi[0].g === 'Responsabili · possono chiudere' && gruppi[0].n.includes('Capo Prova') && !gruppi[1].n.includes('Capo Prova'), JSON.stringify(gruppi));
    await u.selectOption('#a-passa', 'Capo Prova');
    await u.fill('#a-data-prevista', '');
    await u.click('#passa');
    await u.waitForSelector('.conferma-fatto, [role="status"]', { timeout: 5000 }).catch(() => {});
    const conferma = (await u.innerText('body')).match(/Passata a Capo Prova\./);
    registro.controlla('conferma «Passata a Capo Prova.»', Boolean(conferma));
    const alCapo = await attendi(() => riga7b().ToccaA === 'Capo Prova', 30000);
    registro.controlla('sul server tocca al supervisore, senza data prevista', alCapo && !riga7b().DataPrevista, JSON.stringify({ tocca: riga7b().ToccaA, data: riga7b().DataPrevista }));
    const chiusa = await passoFirmato(c, { azione: 'chiusura', idClient: 'cli-7b-chiude-capo', idSegnalazione: SEG, operatore: 'Capo Prova' });
    registro.controlla('il supervisore chiude: 200, chiusa', chiusa.stato === 200 && riga7b().Stato === 'Chiusa', JSON.stringify(chiusa));

    // --- 5 Console -----------------------------------------------------------------
    const errori = tutti.flatMap(t => t.errori).filter(e => !/403|Forbidden/i.test(e));
    registro.controlla('0 errori in console (oltre al 403 voluto)', errori.length === 0, errori.slice(0, 3).join(' | '));
    for (const t of tutti) await t.contesto.close().catch(() => {});
  },
};
