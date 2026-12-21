// Segnalazioni 0.66.7: la segnalazione che passa fra più persone, il to do nella
// riga del suo passo, la data prevista nella nuova segnalazione e la scadenza
// del to do (proposte 1A, 2A e 4A del Designer, 15/12/2026; decisione di
// Francesco del 15/12/2026: la data prevista diventa la scadenza del to do, al
// posto della scelta del 03/12/2026 «la data si mette nella scheda»).
//
// Funzioni VERE (identità, accesso, regole, to do) su tabelle e archivio in
// memoria, come il collaudo 99. Persone e dati inventati: Mario Rossi
// (supervisiona), Operaio Uno, Operaio Due, come il banco dell'usabilità.
//
// PREVISIONE, scritta prima di girarlo (sulla 0.66.6 è rosso quasi ovunque:
// l'elenco dice «passata da …», la scheda «Interventi» chiusa, il to do ha la
// sua riga in coda, «Ho capito, togli», nessuna data nella nuova):
//  1  Nuova segnalazione (390, Operaio Uno): sotto «Deve passare» e la riga del
//     to do c'è «Data prevista dell'intervento (facoltativa)»; con la data la
//     riga dice «Nasce un to do per Operaio Due, entro il GG/MM.», senza data
//     «…, senza scadenza.»; inviata: sul server DataPrevista e la riga Task con
//     Scadenza AAAAMMGG; da PC (1536) lo stesso campo nel pannello; «Scrivi
//     l'alloggio, non il nome del cliente.» resta nella nuova.
//  2  Elenco: la riga ha due righe, «… · tocca a Operaio Due» o «tocca a te» in
//     semibold; niente «passata da», «aperta da», nessuna terza riga.
//  3  «Cambiata»: cambiato chi la tiene da un altro dall'ultima lettura → la
//     pillola grigia «Cambiata» al posto di «da oggi»; aperta la scheda, sparisce.
//  4  «Cambiata mentre la guardavi: ora tocca a Operaio Due.» in testa alla
//     scheda, quando la rilettura trova un altro.
//  5  Scheda: «Tocca a», «Intervento previsto», «Ultimo passaggio» con nota e
//     «Mario Rossi a Operaio Due · GG/MM alle HH:MM»; niente «Foto» senza foto;
//     al telefono «Segnalazione n. … · aperta da …» in fondo al riquadro, da PC
//     in testa; «Il tuo intervento» subito dopo i dati, poi «Storia · 5
//     passaggi» aperta, in ordine, «X la apre e la passa a Y», «X la passa a
//     Y»; sotto il passo il suo to do; dalla scheda esce «Scrivi l'alloggio…».
//     Da PC a 1536 dati, intervento, storia in colonna; a 1700 la storia a
//     sinistra e l'intervento a destra. Mai passata: «Aperta da Mario Rossi il
//     …» col testo dell'apertura, «la apre e la tiene».
//  6  Coda: il to do è la seconda riga del passo, «To do per te: in attesa di
//     invio, parte con il passo.»; nessuna riga sua.
//  7  Non accettati: una riga per passo rifiutato, «Con il passo non partono il
//     to do e 2 foto.» (apertura) e «Con il passo non parte il to do.»
//     (passaggio: le sue foto partono lo stesso, decisione del 20/11/2026);
//     «Togli la riga» alto 56; dopo il tocco «Riga tolta: non si rimanda
//     niente.» con «Annulla», che la rimette; senza Annulla dopo 5 secondi la
//     riga sparisce e la coda non ha più quegli elementi. Un solo segno di
//     apertura nella testata, in chiaro e in scuro. Il to do rifiutato col passo
//     arrivato: «Passata a Operaio Due. To do non creato: …».
//  8  0 errori in console.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0667';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false, locale: 'it-IT' };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'it-IT' };
const MARIO = 'Mario Rossi';
const UNO = 'Operaio Uno';
const DUE = 'Operaio Due';
const PERSONE = [
  { nome: MARIO, ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve', 'coordina', 'amministra'] },
  { nome: UNO, ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve', 'todo'] },
  { nome: DUE, ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve', 'todo'] },
];
const S1 = 'seg-macchia-0667';
const S2 = 'seg-tenuta-0667';
const CARTELLA = path.join(__dirname, 'materiale', 'schermate0667-segnalazioni');
const COMMESSA = 'MAR';
const NOTE = [
  'Macchia scura sul soffitto del bagno, forse perdita dal piano di sopra.',
  'Ho controllato il bagno di sopra: niente perdite.',
  'Scarico in colonna rifatto. Manca da ritinteggiare il soffitto.',
  'Io non tinteggio: decidi tu a chi darla.',
  'Ritinteggia il soffitto del bagno dopo la riparazione.',
];

// La data di fra `giorni` giorni, come la scrive il campo (AAAA-MM-GG).
function fraGiorni(giorni) {
  const d = new Date();
  d.setDate(d.getDate() + giorni);
  const p = n => String(n).padStart(2, '0');
  return { campo: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, lunga: `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`, breve: `${p(d.getDate())}/${p(d.getMonth() + 1)}`, cifre: `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}` };
}

module.exports = {
  nome: 'Segnalazioni 0.66.7: tocca a, storia, «Cambiata», to do nel suo passo, data prevista = scadenza del to do',

  async esegui({ browser, app, flow, registro, aiuto }) {
    fs.mkdirSync(CARTELLA, { recursive: true });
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
    // Un passo firmato come lo firma l'app, senza passare dai pulsanti: serve a
    // costruire la storia in fretta. Il passo vuole `dataIntervento`.
    let numeroPasso = 0;
    const passoFirmato = (p, campi) => p.evaluate(async c => {
      const a = await import('./core/accesso.js');
      const s = JSON.parse(localStorage.getItem('llitalia.segnalazioni'));
      const corpo = await a.conFirma({
        token: s.token, passaA: '', titolo: 'Macchia sul soffitto del bagno', testo: 'Prova', commessa: 'MAR', ambito: 'Alloggio', piano: '', unita: '1A', parteComune: '',
        dataIntervento: new Date().toISOString(), idDispositivo: 'dispositivo-prova-0667', versioneApp: '0.66.7', foto: [], ...c,
      }, 'segnalazioni');
      const r = await fetch(s.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
      let esito = '';
      try { esito = (await r.json()).esito || ''; } catch { esito = ''; }
      return { stato: r.status, esito };
    }, { idClient: `cli-0667-${String(++numeroPasso).padStart(3, '0')}`, ...campi });
    const riga = id => [...archivio.segnalazioni.values()].find(r => r.IdSegnalazione === id) || {};
    const attendi = async (cond, ms = 20000) => {
      const fine = Date.now() + ms;
      while (Date.now() < fine) {
        if (await cond()) return true;
        await new Promise(r => setTimeout(r, 200));
      }
      return Boolean(await cond());
    };
    const testo = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
    let giro = 0;
    // L'elenco riletto adesso, dal pulsante.
    const apriElenco = async p => {
      await p.goto(`${app.indirizzo}/index.html#/segnalazioni?t=${++giro}`);
      await p.waitForSelector('#aggiorna', { timeout: 15000 });
      await aiuto.attendi(p, () => /aggiornato/.test((document.querySelector('#segn-lettura') || {}).innerText || ''), 'elenco letto', 20000);
      await p.click('#aggiorna');
      await aiuto.attendi(p, () => /aggiornato/.test((document.querySelector('#segn-lettura') || {}).innerText || ''), 'elenco riletto', 20000);
      await p.waitForTimeout(200);
    };
    const apriScheda = async (p, id) => {
      await p.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${id}&t=${++giro}`);
      await p.waitForSelector('#segn-titolo-scheda', { timeout: 15000 });
      await p.waitForTimeout(400);
    };
    const rigaElenco = (p, id) => p.evaluate(i => {
      const a = document.querySelector(`a.segn-riga[href*="id=${i}"]`);
      if (!a) return null;
      const meta = a.querySelector('.segn-meta');
      const tocca = a.querySelector('.segn-tocca-a');
      const pill = a.querySelector('.segn-attesa');
      const neutro = (() => { const x = document.createElement('span'); x.style.color = 'var(--app-neutro)'; document.body.appendChild(x); const c = getComputedStyle(x).color; x.remove(); return c; })();
      return {
        meta: meta ? meta.innerText.replace(/\s+/g, ' ').trim() : '',
        tocca: tocca ? tocca.innerText.trim() : '',
        peso: tocca ? Number(getComputedStyle(tocca).fontWeight) : 0,
        nota: Boolean(a.querySelector('.segn-nota')),
        pill: pill ? pill.innerText.trim() : '',
        cambiata: Boolean(a.querySelector('.segn-cambiata')),
        bordoNeutro: pill ? getComputedStyle(pill).borderTopColor === neutro : false,
        righe: a.innerText.split('\n').map(x => x.trim()).filter(Boolean).filter(x => x !== '›'),
      };
    }, id);
    // Ritocco 1 del Designer (ritorno del 16/12/2026 01:48): «· intervento
    // previsto il …» non finisce coi puntini; se non sta nella riga va a capo
    // intero nella riga sotto (come la fase nel Magazzino, commit c2dbbb8).
    const dataPrevistaIntera = (p, attesa) => p.evaluate(d => {
      const righe = [...document.querySelectorAll('a.segn-riga .segn-meta')].filter(m => /intervento previsto/.test(m.textContent));
      const tagliate = righe.flatMap(m => [m, ...m.querySelectorAll('*')])
        .filter(n => n.scrollWidth > n.clientWidth + 1 && n.clientWidth > 0).map(n => n.textContent.trim());
      return {
        quante: righe.length,
        intere: righe.filter(m => /· intervento previsto il \d\d\/\d\d\/\d{4}$/.test(m.textContent.replace(/\s+/g, ' ').trim())).length,
        s1: righe.some(m => m.textContent.includes(`intervento previsto il ${d}`)),
        tagliate,
      };
    }, attesa);
    const controllaDataIntera = async (p, forma, dove) => {
      const x = await dataPrevistaIntera(p, data2.lunga);
      registro.controlla(`${forma}, ${dove}: «· intervento previsto il …» intero (S1: ${data2.lunga}), senza puntini`,
        x.quante > 0 && x.s1 && x.intere === x.quante && x.tagliate.length === 0, JSON.stringify(x));
    };
    const fotografa = async (p, nome) => { await p.screenshot({ path: path.join(CARTELLA, `${nome}.png`), fullPage: true }); };
    const data = fraGiorni(7);
    const data2 = fraGiorni(9);

    const M = await dispositivo(MARIO, PC);
    const m = M.pagina;
    const U = await dispositivo(UNO, TELEFONO);
    const u = U.pagina;
    const D = await dispositivo(DUE, TELEFONO);
    const d = D.pagina;

    // --- 1 Nuova segnalazione con la data ---------------------------------------------
    registro.titolo('1 Nuova segnalazione: la data prevista e la scadenza del to do');
    await apriElenco(u);
    await u.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
    await u.waitForSelector('#commessa');
    await u.selectOption('#commessa', COMMESSA);
    await u.check('input[name="ambito"][value="Alloggio"]');
    await u.waitForSelector('#unita');
    await u.selectOption('#unita', { index: 1 });
    await u.fill('#titolo', 'Crepa nel muro del soggiorno');
    await u.fill('#testo', 'Crepa sottile sopra la porta del soggiorno.');
    await u.selectOption('#passa-a', DUE);
    const campoNuova = await u.evaluate(() => {
      const input = document.querySelector('#n-data-prevista');
      const etichetta = document.querySelector('label[for="n-data-prevista"]');
      const riga = document.querySelector('#todo-previsto');
      const passa = document.querySelector('#passa-a');
      return {
        c: Boolean(input), etichetta: etichetta ? etichetta.textContent.trim() : '', tipo: input ? input.type : '',
        dopoTodo: Boolean(input && riga && (riga.compareDocumentPosition(input) & 4)),
        dopoPassa: Boolean(input && passa && (passa.compareDocumentPosition(input) & 4)),
        alloggio: [...document.querySelectorAll('#form-nuova p')].some(x => x.textContent.trim() === 'Scrivi l\'alloggio, non il nome del cliente.'),
      };
    });
    registro.controlla('c\'è «Data prevista dell\'intervento (facoltativa)», un campo data, sotto «Deve passare» e la riga del to do',
      campoNuova.c && campoNuova.etichetta === 'Data prevista dell\'intervento (facoltativa)' && campoNuova.tipo === 'date' && campoNuova.dopoTodo && campoNuova.dopoPassa, JSON.stringify(campoNuova));
    registro.controlla('nella nuova non c\'è più «Scrivi l\'alloggio, non il nome del cliente.» (0.73.0: sta nel segnaposto di «Cosa c\'è»)', !campoNuova.alloggio);
    registro.controlla('senza data: «Nasce un to do per Operaio Due, senza scadenza.»', (await testo(u, '#todo-previsto')) === 'Nasce un to do per Operaio Due, senza scadenza.', await testo(u, '#todo-previsto'));
    if (campoNuova.c) await u.fill('#n-data-prevista', data.campo);
    registro.controlla(`con la data: «Nasce un to do per Operaio Due, entro il ${data.breve}.»`, (await testo(u, '#todo-previsto')) === `Nasce un to do per Operaio Due, entro il ${data.breve}.`, await testo(u, '#todo-previsto'));
    await fotografa(u, 'Nuova390');
    await u.click('#invia-segnalazione');
    const nuovaArrivata = await attendi(() => [...archivio.segnalazioni.values()].some(r => r.Titolo === 'Crepa nel muro del soggiorno') && archivio.task.size >= 1, 30000);
    const rNuova = [...archivio.segnalazioni.values()].find(r => r.Titolo === 'Crepa nel muro del soggiorno') || {};
    const tNuova = [...archivio.task.values()][0] || {};
    registro.controlla('sul server la segnalazione ha la data prevista (a mezzogiorno UTC)', nuovaArrivata && rNuova.DataPrevista === `${data.campo}T12:00:00Z`, String(rNuova.DataPrevista));
    registro.controlla(`la riga Task nasce con Scadenza ${data.cifre} (testo di 8 cifre)`, tNuova.Scadenza === data.cifre && typeof tNuova.Scadenza === 'string', JSON.stringify({ Scadenza: tNuova.Scadenza }));
    // Da PC, nel pannello.
    await apriElenco(m);
    await m.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
    await m.waitForSelector('#pc-nuova #commessa');
    const campoPc = await m.evaluate(() => {
      const input = document.querySelector('#pc-nuova #n-data-prevista');
      const etichetta = document.querySelector('#pc-nuova label[for="n-data-prevista"]');
      return { c: Boolean(input), etichetta: etichetta ? etichetta.textContent.trim() : '' };
    });
    registro.controlla('da PC (1536) lo stesso campo nel pannello', campoPc.c && campoPc.etichetta === 'Data prevista dell\'intervento (facoltativa)', JSON.stringify(campoPc));
    await fotografa(m, 'Nuova1536');

    // --- La storia di S1, a passi firmati -------------------------------------------
    const apre = await passoFirmato(m, { azione: 'apertura', idSegnalazione: S1, operatore: MARIO, passaA: UNO, testo: NOTE[0] });
    registro.controlla('S1 aperta da Mario Rossi e passata a Operaio Uno', apre.stato === 200 && riga(S1).ToccaA === UNO, JSON.stringify(apre));

    // --- 2 Elenco: tocca a ------------------------------------------------------------
    registro.titolo('2 Elenco: «tocca a …», «tocca a te» in semibold, due righe');
    await apriElenco(u);
    const uTe = await rigaElenco(u, S1);
    registro.dice('riga di Operaio Uno', JSON.stringify(uTe));
    registro.controlla('Operaio Uno: «alloggio 1A · tocca a te», «tocca a te» semibold', Boolean(uTe) && uTe.meta === 'alloggio 1A · tocca a te' && uTe.tocca === 'tocca a te' && uTe.peso >= 600, JSON.stringify(uTe));
    registro.controlla('niente «aperta da» / «passata da», nessuna terza riga', Boolean(uTe) && !/aperta da|passata da/.test(uTe.meta) && !uTe.nota, JSON.stringify(uTe));
    // Operaio Uno la passa a Operaio Due dai pulsanti.
    await apriScheda(u, S1);
    await u.fill('#a-testo', NOTE[1]);
    await u.selectOption('#a-passa', DUE);
    await u.click('#passa');
    registro.controlla('sul server tocca a Operaio Due', await attendi(() => riga(S1).ToccaA === DUE, 30000), riga(S1).ToccaA);
    await apriElenco(u);
    const uDue = await rigaElenco(u, S1);
    registro.controlla('Operaio Uno: «alloggio 1A · tocca a Operaio Due», non semibold', Boolean(uDue) && uDue.meta === 'alloggio 1A · tocca a Operaio Due' && uDue.peso < 600, JSON.stringify(uDue));
    registro.controlla('passata da lui stesso: niente «Cambiata»', Boolean(uDue) && !uDue.cambiata && uDue.pill !== 'Cambiata', JSON.stringify(uDue));
    await apriElenco(m);
    const mDue = await rigaElenco(m, S1);
    registro.controlla('da PC (1536), Mario Rossi: «tocca a Operaio Due», due righe', Boolean(mDue) && /· tocca a Operaio Due$/.test(mDue.meta) && !mDue.nota, JSON.stringify(mDue));
    await fotografa(m, 'Elenco1536');

    // --- 3 «Cambiata» -------------------------------------------------------------------
    registro.titolo('3 «Cambiata»: un altro ha cambiato chi la tiene dall\'ultima lettura');
    const p3 = await passoFirmato(d, { azione: 'passaggio', idSegnalazione: S1, operatore: DUE, passaA: UNO, testo: NOTE[2] });
    registro.controlla('Operaio Due la ripassa a Operaio Uno', p3.stato === 200 && riga(S1).ToccaA === UNO, JSON.stringify(p3));
    await apriElenco(u);
    const uCamb = await rigaElenco(u, S1);
    registro.dice('riga dopo il cambio', JSON.stringify(uCamb));
    registro.controlla('pillola grigia «Cambiata» al posto di «da oggi», bordo app-neutro', Boolean(uCamb) && uCamb.pill === 'Cambiata' && uCamb.cambiata && uCamb.bordoNeutro && !uCamb.righe.includes('da oggi'), JSON.stringify(uCamb));
    await fotografa(u, 'ElencoCambiata390');
    await apriScheda(u, S1);
    await apriElenco(u);
    const uDopo = await rigaElenco(u, S1);
    registro.controlla('aperta la scheda, «Cambiata» sparisce', Boolean(uDopo) && !uDopo.cambiata && uDopo.pill !== 'Cambiata', JSON.stringify(uDopo));

    // --- 4 «Cambiata mentre la guardavi» -------------------------------------------------
    registro.titolo('4 «Cambiata mentre la guardavi»');
    const p4 = await passoFirmato(u, { azione: 'passaggio', idSegnalazione: S1, operatore: UNO, passaA: MARIO, testo: NOTE[3] });
    registro.controlla('Operaio Uno la passa a Mario Rossi', p4.stato === 200 && riga(S1).ToccaA === MARIO, JSON.stringify(p4));
    await apriElenco(u);
    // Mario Rossi, da PC, la passa a Operaio Due con la data prevista.
    await apriScheda(m, S1);
    await m.waitForSelector('#a-passa');
    await m.fill('#a-testo', NOTE[4]);
    await m.selectOption('#a-passa', DUE);
    await m.fill('#a-data-prevista', data2.campo);
    const prevPassa = await testo(m, '#a-todo-previsto');
    registro.controlla(`nella scheda la riga del to do dice la data: «Nasce un to do per Operaio Due, entro il ${data2.breve}.»`, prevPassa.startsWith(`Nasce un to do per Operaio Due, entro il ${data2.breve}.`), prevPassa);
    await m.click('#passa');
    registro.controlla('sul server tocca a Operaio Due', await attendi(() => riga(S1).ToccaA === DUE, 30000), riga(S1).ToccaA);
    registro.controlla(`il to do del passaggio nasce con Scadenza ${data2.cifre}`, await attendi(() => [...archivio.task.values()].some(t => t.Scadenza === data2.cifre), 20000), JSON.stringify([...archivio.task.values()].map(t => t.Scadenza)));
    // Operaio Uno apre la scheda: disegnata con l'elenco di prima (tocca a Mario),
    // la rilettura trova Operaio Due.
    await u.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${S1}&t=${++giro}`);
    const mentre = await attendi(async () => (await testo(u, '#segn-cambiata')) !== '', 15000);
    const fraseMentre = await testo(u, '#segn-cambiata');
    registro.controlla('in testa «Cambiata mentre la guardavi: ora tocca a Operaio Due.» (avviso info)', mentre && fraseMentre === 'Cambiata mentre la guardavi: ora tocca a Operaio Due.'
      && await u.evaluate(() => document.querySelector('#segn-cambiata').classList.contains('avviso-info')), fraseMentre);
    await fotografa(u, 'SchedaCambiataMentre390');
    await apriScheda(u, S1);
    registro.controlla('riaperta senza cambi: nessun avviso', (await testo(u, '#segn-cambiata')) === '', await testo(u, '#segn-cambiata'));

    // --- 5 La scheda ---------------------------------------------------------------------
    registro.titolo('5 Scheda: in cima chi ce l\'ha, l\'ultimo passaggio, il tuo intervento, la storia');
    await apriElenco(d);
    await controllaDataIntera(d, '390', 'nell\'elenco');
    await apriScheda(d, S1);
    await aiuto.attendi(d, () => document.querySelectorAll('#segn-storia > li').length >= 5, 'storia letta', 20000).catch(() => {});
    await d.waitForTimeout(600);
    const sc = await d.evaluate(() => {
      const t = s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
      const dati = [...document.querySelectorAll('.segn-dati > div')].map(x => ({ dt: (x.querySelector('dt') || {}).innerText || '', dd: ((x.querySelector('dd') || {}).innerText || '').replace(/\s+/g, ' ').trim() }));
      const riquadro = document.querySelector('.segn-dati') && document.querySelector('.segn-dati').closest('section');
      const ultimoFiglio = riquadro ? riquadro.lastElementChild : null;
      const azioni = document.querySelector('#segn-azioni');
      const storia = document.querySelector('#segn-interventi');
      const dopo = (a, b) => Boolean(a && b && (a.compareDocumentPosition(b) & 4));
      return {
        dati,
        ultimo: t('#segn-ultimo'),
        nota: t('#segn-ultimo .segn-dati-nota'),
        meta: ultimoFiglio ? ultimoFiglio.innerText.replace(/\s+/g, ' ').trim() : '',
        ordine: dopo(riquadro, azioni) && dopo(azioni, storia),
        storiaAperta: Boolean(storia && storia.open),
        titoloStoria: t('#segn-interventi > summary'),
        righe: [...document.querySelectorAll('#segn-storia > li')].map(li => li.innerText.replace(/\s+/g, ' ').trim()),
        forti: [...document.querySelectorAll('#segn-storia > li')].map(li => [...li.querySelectorAll('strong')].map(x => x.textContent.trim())),
        alloggio: [...document.querySelectorAll('#segn-azioni p')].some(x => /Scrivi l.alloggio/.test(x.textContent)),
        testoApertura: Boolean(document.querySelector('.segn-testo-pieno')),
      };
    });
    registro.dice('dati in cima', JSON.stringify(sc.dati));
    registro.dice('storia', JSON.stringify(sc.righe));
    const dt = n => (sc.dati.find(x => x.dt.trim() === n) || {}).dd || '';
    registro.controlla('«Tocca a» Operaio Due e «Intervento previsto»', dt('Tocca a') === DUE && dt('Intervento previsto') !== '', JSON.stringify(sc.dati));
    registro.controlla('niente «Foto» in cima senza foto', !sc.dati.some(x => x.dt.trim() === 'Foto'), JSON.stringify(sc.dati));
    registro.controlla('«Ultimo passaggio»: la nota, sotto «Mario Rossi a Operaio Due · GG/MM alle HH:MM»',
      /^Ultimo passaggio/.test(sc.ultimo) && sc.ultimo.includes(NOTE[4]) && /^Mario Rossi a Operaio Due · \d\d\/\d\d alle \d\d:\d\d$/.test(sc.nota), `${sc.ultimo} | ${sc.nota}`);
    registro.controlla('il testo dell\'apertura non è più in cima', !sc.testoApertura);
    registro.controlla('al telefono «Segnalazione n. … · aperta da Mario Rossi» in fondo al riquadro', /^Segnalazione n\. \d+ · aperta da Mario Rossi/.test(sc.meta), sc.meta);
    registro.controlla('ordine: dati, «Il tuo intervento», storia', sc.ordine);
    registro.controlla('«Storia · 5 passaggi», aperta', sc.titoloStoria === 'Storia · 5 passaggi' && sc.storiaAperta, `${sc.titoloStoria} · aperta ${sc.storiaAperta}`);
    const attese = [
      [MARIO, 'la apre e la passa a', UNO], [UNO, 'la passa a', DUE], [DUE, 'la passa a', UNO], [UNO, 'la passa a', MARIO], [MARIO, 'la passa a', DUE],
    ];
    const righeOk = attese.every(([da, cosa, a], i) => (sc.righe[i] || '').startsWith(`${da} ${cosa} ${a}`) && (sc.forti[i] || []).join('|') === `${da}|${a}` && (sc.righe[i] || '').includes(NOTE[i]));
    registro.controlla('in ordine di tempo, «**X** la passa a **Y**», poi la data e la nota', righeOk && sc.righe.every(r => /\d\d\/\d\d\/\d{4} alle \d\d:\d\d/.test(r)), JSON.stringify(sc.righe));
    registro.controlla('sotto il passo che l\'ha fatto nascere, la riga del to do («To do per Operaio Due: creato, in arrivo in Planner.»)',
      /To do per Operaio Due: creato, in arrivo in Planner\.$/.test(sc.righe[1] || '') && /To do per Operaio Due: creato, in arrivo in Planner\.$/.test(sc.righe[4] || '') && !/To do/.test(sc.righe[0] || ''), `${sc.righe[1]} || ${sc.righe[4]}`);
    registro.controlla('dalla scheda esce «Scrivi l\'alloggio, non il nome del cliente.»', !sc.alloggio);
    await fotografa(d, 'Scheda390');
    await d.evaluate(() => window.temaApp.imposta('scuro'));
    await fotografa(d, 'Scheda390Scuro');
    await d.evaluate(() => window.temaApp.imposta('chiaro'));

    // Da PC: 1536 in colonna, 1700 affiancate.
    await apriScheda(m, S1);
    await aiuto.attendi(m, () => document.querySelectorAll('#segn-storia > li').length >= 5, 'storia letta da PC', 20000).catch(() => {});
    const posizioni = () => m.evaluate(() => {
      const r = s => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return { x: Math.round(q.left), y: Math.round(q.top), b: Math.round(q.bottom) }; };
      const testa = document.querySelector('.pc-scheda-testa');
      return { dati: r('.segn-dati'), azioni: r('#segn-azioni'), storia: r('#segn-interventi'), testa: testa ? testa.innerText.replace(/\s+/g, ' ') : '', aperta: Boolean((document.querySelector('#segn-interventi') || {}).open) };
    });
    const a1536 = await posizioni();
    registro.dice('1536', JSON.stringify(a1536));
    registro.controlla('da PC a 1536: dati, intervento, storia in colonna; la storia aperta', Boolean(a1536.dati && a1536.azioni && a1536.storia) && a1536.dati.y < a1536.azioni.y && a1536.azioni.b <= a1536.storia.y && a1536.azioni.x === a1536.storia.x && a1536.aperta, JSON.stringify(a1536));
    registro.controlla('da PC «Segnalazione n. … · aperta da Mario Rossi» resta in testa', /Segnalazione n\. \d+ · aperta da Mario Rossi/.test(a1536.testa), a1536.testa);
    await fotografa(m, 'Scheda1536');
    await m.evaluate(() => window.temaApp.imposta('scuro'));
    await fotografa(m, 'Scheda1536Scuro');
    await m.evaluate(() => window.temaApp.imposta('chiaro'));
    await m.setViewportSize({ width: 1700, height: 900 });
    await m.waitForTimeout(400);
    const a1700 = await posizioni();
    registro.dice('1700', JSON.stringify(a1700));
    registro.controlla('da PC a 1700: la storia a sinistra, l\'intervento a destra', Boolean(a1700.azioni && a1700.storia) && a1700.storia.x < a1700.azioni.x && a1700.storia.y < a1700.azioni.b, JSON.stringify(a1700));
    await fotografa(m, 'Scheda1700');
    await m.setViewportSize({ width: 1536, height: 864 });

    // Mai passata.
    const tiene = await passoFirmato(m, { azione: 'apertura', idSegnalazione: S2, operatore: MARIO, passaA: '', titolo: 'Ringhiera del balcone allentata', testo: 'La ringhiera del balcone si muove.' });
    registro.controlla('S2 aperta da Mario Rossi, che la tiene', tiene.stato === 200 && riga(S2).ToccaA === MARIO, JSON.stringify(tiene));
    await apriElenco(m);
    await controllaDataIntera(m, '1536', 'nell\'elenco');
    await apriScheda(m, S2);
    await aiuto.attendi(m, () => /la apre/.test((document.querySelector('#segn-storia') || {}).innerText || ''), 'storia di S2', 20000).catch(() => {});
    const mai = await m.evaluate(() => ({
      ultimo: (document.querySelector('#segn-ultimo') || {}).innerText || '',
      storia: ((document.querySelector('#segn-storia') || {}).innerText || '').replace(/\s+/g, ' ').trim(),
      titolo: ((document.querySelector('#segn-interventi > summary') || {}).innerText || '').trim(),
    }));
    registro.controlla('mai passata: «Aperta da Mario Rossi il GG/MM alle HH:MM» col testo dell\'apertura', /^Aperta da Mario Rossi il \d\d\/\d\d alle \d\d:\d\d\s+La ringhiera del balcone si muove\.$/.test(mai.ultimo.trim()), mai.ultimo);
    registro.controlla('«Storia · 1 passaggio», «Mario Rossi la apre e la tiene»', mai.titolo === 'Storia · 1 passaggio' && /^Mario Rossi la apre e la tiene/.test(mai.storia), `${mai.titolo} | ${mai.storia}`);

    // --- 6 Coda: il to do nella riga del suo passo -----------------------------------
    registro.titolo('6 «Da inviare»: il to do è la seconda riga del passo');
    await U.contesto.setOffline(true);
    await u.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
    await u.waitForSelector('#commessa');
    await u.selectOption('#commessa', COMMESSA);
    await u.check('input[name="ambito"][value="Alloggio"]');
    await u.waitForSelector('#unita');
    await u.selectOption('#unita', { index: 2 });
    await u.fill('#titolo', 'Citofono muto');
    await u.fill('#testo', 'Il citofono non suona.');
    await u.click('#invia-segnalazione');
    await u.waitForSelector('#segn-coda', { timeout: 15000 });
    await u.waitForTimeout(300);
    const coda = await u.evaluate(() => ({
      righe: [...document.querySelectorAll('#segn-coda .segn-passo')].map(li => li.innerText.replace(/\s+/g, ' ').trim()),
      todoSue: document.querySelectorAll('#segn-coda .segn-todo-coda').length,
      seconda: [...document.querySelectorAll('#segn-coda .segn-todo-passo')].map(x => ({ t: x.textContent.trim(), c: getComputedStyle(x).color })),
      testo2: (() => { const x = document.createElement('span'); x.style.color = 'var(--app-testo-2)'; document.body.appendChild(x); const c = getComputedStyle(x).color; x.remove(); return c; })(),
    }));
    registro.dice('Da inviare', JSON.stringify(coda.righe));
    await controllaDataIntera(u, '390', 'con la coda');
    registro.controlla('una riga sola (il passo), nessuna riga del to do', coda.righe.length === 1 && coda.todoSue === 0, JSON.stringify(coda));
    registro.controlla('seconda riga del passo, in app-testo-2: «To do per te: in attesa di invio, parte con il passo.»',
      coda.seconda.length === 1 && coda.seconda[0].t === 'To do per te: in attesa di invio, parte con il passaggio.' && coda.seconda[0].c === coda.testo2, JSON.stringify(coda.seconda));
    await fotografa(u, 'Coda390');
    await U.contesto.setOffline(false);
    await u.evaluate(async () => (await import('./modules/segnalazioni/invio.js')).avvia());
    await attendi(() => [...archivio.segnalazioni.values()].some(r => r.Titolo === 'Citofono muto'), 30000);

    // --- 7 Non accettati ----------------------------------------------------------------
    registro.titolo('7 «Non accettati»: una riga per passo, «Togli la riga» con «Annulla»');
    const rifiuti = await u.evaluate(async ({ commessa, s1 }) => {
      const coda = await import('./modules/segnalazioni/coda.js');
      const invio = await import('./modules/segnalazioni/invio.js');
      const blob = await new Promise(r => { const c = document.createElement('canvas'); c.width = 8; c.height = 8; c.toBlob(r, 'image/jpeg', 0.8); });
      const todo = { destinatario: 'Persona Spenta', assegnatario: 'paolo.sanzarello@llitalia.com', perConto: '', scadenza: '' };
      const a = await coda.accoda({ azione: 'apertura', autore: 'Operaio Uno', passaA: 'Persona Spenta', titolo: 'Porta che non chiude', testo: 'La porta di casa non chiude.', commessa, ambito: 'Alloggio', unita: '1A', foto: [blob, blob], todo });
      const b = await coda.accoda({ idSegnalazione: s1, azione: 'passaggio', autore: 'Operaio Uno', passaA: 'Persona Spenta', testo: 'Prova', commessa, foto: [], todo });
      invio.avvia();
      return { apertura: a.id, passaggio: b.id };
    }, { commessa: COMMESSA, s1: S1 });
    await attendi(() => u.evaluate(async () => {
      const coda = await import('./modules/segnalazioni/coda.js');
      const tutti = await coda.elenca();
      return tutti.filter(x => x.stato === 'inviata' && ['destinatario_non_ammesso', 'todo_passo_rifiutato', 'passo_non_registrato'].includes(x.esitoServer)).length >= 6;
    }), 30000);
    await apriElenco(u);
    await u.evaluate(() => { const r = document.querySelector('#segn-rifiutati'); if (r) r.open = true; });
    await u.waitForTimeout(200);
    const non = await u.evaluate(() => ({
      titolo: ((document.querySelector('#segn-rifiutati .segn-rifiutati-titolo') || {}).textContent || '').trim(),
      righe: [...document.querySelectorAll('#segn-rifiutati .segn-elenco > li')].map(li => ({
        t: li.innerText.replace(/\s+/g, ' ').trim(),
        bottone: li.querySelector('button') ? li.querySelector('button').textContent.trim() : '',
        alto: li.querySelector('button') ? Math.round(li.querySelector('button').getBoundingClientRect().height) : 0,
      })),
    }));
    registro.dice('Non accettati', JSON.stringify(non));
    registro.controlla('«Non accettati · 2»: due righe, una per passo', non.titolo === 'Non accettati · 2' && non.righe.length === 2, JSON.stringify(non));
    const rApertura = non.righe.find(x => /^Apertura/.test(x.t)) || { t: '' };
    const rPassaggio = non.righe.find(x => /^Passaggio/.test(x.t)) || { t: '' };
    registro.controlla('apertura: «Non accettato: la persona scelta …» e «Con il passo non partono il to do e 2 foto.»',
      rApertura.t.includes('Non accettato: la persona scelta non riceve segnalazioni. Scegline un\'altra.') && rApertura.t.includes('Con il passaggio non partono il to do e 2 foto.'), rApertura.t);
    registro.controlla('passaggio: «Con il passo non parte il to do.» (numero e plurale veri)', rPassaggio.t.includes('Con il passaggio non parte il to do.'), rPassaggio.t);
    registro.controlla('«Togli la riga», alto 56', non.righe.length === 2 && non.righe.every(x => x.bottone === 'Ho visto' && x.alto >= 56), JSON.stringify(non.righe.map(x => [x.bottone, x.alto])));
    // Un solo segno di apertura, in chiaro e in scuro.
    for (const tema of ['chiaro', 'scuro']) {
      await u.evaluate(x => window.temaApp.imposta(x), tema);
      await u.waitForTimeout(200);
      const segni = await u.evaluate(() => {
        const s = document.querySelector('#segn-rifiutati > summary');
        if (!s) return { n: -1 };
        const dopo = getComputedStyle(s, '::after').content;
        const prima = getComputedStyle(s, '::before').content;
        const freccia = s.querySelector('.segn-rifiutati-freccia');
        const n = (freccia && freccia.offsetParent ? 1 : 0) + (dopo && dopo !== 'none' && dopo !== 'normal' && dopo !== '""' ? 1 : 0)
          + (prima && prima !== 'none' && prima !== 'normal' && prima !== '""' ? 1 : 0) + (getComputedStyle(s).display === 'list-item' ? 1 : 0);
        return { n, dopo, prima, display: getComputedStyle(s).display };
      });
      registro.controlla(`un solo segno di apertura nella testata di «Non accettati» (${tema})`, segni.n === 1, JSON.stringify(segni));
      await fotografa(u, `NonAccettati390${tema === 'scuro' ? 'Scuro' : 'Chiaro'}`);
    }
    await u.evaluate(() => window.temaApp.imposta('chiaro'));
    // «Togli la riga» → avviso con «Annulla» → la riga torna.
    const togli = sel => u.evaluate(s => { const li = [...document.querySelectorAll('#segn-rifiutati .segn-elenco > li')].find(x => new RegExp(s).test(x.innerText)); li.querySelector('button').click(); }, sel);
    await togli('^Passaggio');
    await u.waitForTimeout(300);
    const avvisoTogli = await u.evaluate(() => {
      const a = document.querySelector('#segn-rifiutati .avviso-info');
      return a ? { t: a.innerText.replace(/\s+/g, ' ').trim(), b: (a.querySelector('button') || {}).textContent || '' } : null;
    });
    registro.controlla('al posto della riga «Riga tolta: non si rimanda niente.» con «Annulla»', Boolean(avvisoTogli) && avvisoTogli.t.startsWith('Riga tolta: non si rimanda niente.') && avvisoTogli.b.trim() === 'Annulla', JSON.stringify(avvisoTogli));
    await fotografa(u, 'RigaTolta390');
    await u.evaluate(() => document.querySelector('#segn-rifiutati .avviso-info button').click());
    await u.waitForTimeout(400);
    const dopoAnnulla = await u.evaluate(() => [...document.querySelectorAll('#segn-rifiutati .segn-elenco > li')].map(li => li.innerText.replace(/\s+/g, ' ').trim()));
    registro.controlla('«Annulla»: la riga del passaggio torna', dopoAnnulla.some(t => /^Passaggio/.test(t)) && dopoAnnulla.length === 2, JSON.stringify(dopoAnnulla));
    await u.waitForTimeout(5500);
    const ancora = await u.evaluate(() => document.querySelectorAll('#segn-rifiutati .segn-elenco > li').length);
    registro.controlla('annullata, dopo 5 secondi la riga è ancora lì', ancora === 2, String(ancora));
    await togli('^Passaggio');
    const sparita = await attendi(() => u.evaluate(() => ![...document.querySelectorAll('#segn-rifiutati .segn-elenco > li')].some(li => /^Passaggio|Riga tolta/.test(li.innerText))), 9000);
    const restano = await u.evaluate(async id => (await (await import('./modules/segnalazioni/coda.js')).elenca()).filter(x => x.id === id || x.idPasso === id).length, rifiuti.passaggio);
    registro.controlla('senza «Annulla», dopo 5 secondi la riga e l\'avviso spariscono, e la coda non ha più quel passo né il suo to do', sparita && restano === 0, `sparita ${sparita} · restano ${restano}`);
    registro.controlla('«Non accettati · 1»', (await testo(u, '#segn-rifiutati .segn-rifiutati-titolo')) === 'Non accettati · 1', await testo(u, '#segn-rifiutati .segn-rifiutati-titolo'));
    // Il to do rifiutato col passo arrivato.
    const arrivato = await u.evaluate(async () => {
      const m = await import('./modules/segnalazioni/index.js');
      const passo = { id: 'passo-arrivato-1', idSegnalazione: 'seg-x', azione: 'passaggio', passaA: 'Operaio Due', commessa: 'MAR', stato: 'inviata', esitoServer: 'ok' };
      const todo = { id: 'todo-arrivato-1', idSegnalazione: 'seg-x', azione: 'todo', idPasso: 'passo-arrivato-1', azionePasso: 'passaggio', destinatario: 'Operaio Due', commessa: 'MAR', stato: 'inviata', esitoServer: 'todo_non_previsto' };
      const div = document.createElement('ul');
      div.innerHTML = m.righeRifiutati([passo, todo]).join('');
      return [...div.querySelectorAll('li')].map(li => li.innerText.replace(/\s+/g, ' ').trim());
    });
    registro.controlla('to do rifiutato col passo arrivato: la riga del passo, «Passata a Operaio Due. To do non creato: …»', arrivato.length === 1 && arrivato[0].includes('Passata a Operaio Due. To do non creato: il cantiere non ha ancora un cronoprogramma. Avvisa Francesco Lando, ufficio.'), JSON.stringify(arrivato));

    // --- 8 Console -----------------------------------------------------------------------
    registro.dice('schermate', fs.readdirSync(CARTELLA).join(', '));
    const errori = tutti.flatMap(x => x.errori).filter(e => !/Failed to load resource|net::ERR_INTERNET_DISCONNECTED/.test(e));
    registro.controlla('0 errori in console', errori.length === 0, errori.slice(0, 3).join(' | '));
    for (const x of tutti) await x.contesto.close().catch(() => {});
  },
};
