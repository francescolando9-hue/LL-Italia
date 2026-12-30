// Collaudo 169 — Decisioni: la risposta persa alla chiusura si dice alla riapertura.
// Banco del collaudo 64 col database finto: funzioni vere. DATI INVENTATI.
//
// Il guasto, lo stesso del SAL (collaudo 166): chi ricarica nei 5 secondi di «Annulla» fa partire la risposta con
// `keepalive`, ma il browser a volte la perde prima della rete. «Risposta inviata a …» l'app l'aveva già detto. Qui la
// perdita è messa apposta, sempre: la pagina chiama `fetch` con `keepalive` e non parte niente.
//
// PREVISIONE, scritta prima di girarlo (sul codice della 0.80.1 manca la frase: falliscono 1, 4, 5, 6, 7 e 8).
// L'app non risponde mai da sola: si contano le chiamate `rispondi` arrivate al server.
//   1  persa: alla riapertura la decisione è da prendere; passati i 15 secondi l'elenco dice quale risposta non è
//      partita, e la scheda anche; nessuna chiamata; al tocco ne parte UNA; sul dispositivo niente della decisione;
//   2  arrivata: tace e dimentica;
//   3  «Annulla» e poi ricarica: niente sul dispositivo, nessuna frase;
//   4  persa con la nota: lo dice; la nota non è sul dispositivo;
//   5  sul dispositivo c'è un'altra persona: a lei niente, a quella di prima sì;
//   6  lo stato non si legge: nessuna frase, resta ricordata; alla lettura dopo lo dice;
//   7  ciò che si sta scrivendo nella scheda resta quando compare la frase;
//   8  due risposte perse: le dice tutte e due, ognuna col suo «Apri»: a destra della frase da PC, sotto a 390;
//   9  la pagina si nasconde e torna: resta l'avviso con «Riprova», uno solo; al tocco una scrittura, niente resta;
//  10  dopo un giorno si dimentica.
const { banco } = require('./64-decisioni');

const CHIAVE = 'llitalia.decisioni.risposta-sospesa';
const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['decisioni'], ruoli: ['amministra'] },
  { nome: 'Anna Prova', ufficio: '', tipo: 'persona', moduli: ['decisioni'], ruoli: [] },
  { nome: 'Bruno Prova', ufficio: '', tipo: 'persona', moduli: ['decisioni'], ruoli: [] },
];

module.exports = {
  nome: 'Decisioni: la risposta persa alla chiusura si dice alla riapertura, e niente parte senza un tocco',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const b = await banco({ browser, app, flow, aiuto, personeDelBanco: PERSONE, archivioDecisioni: 'database' });
    const A = await b.dispositivo('A', 'Anna Prova');
    const a = A.pagina;
    await A.contesto.addInitScript(() => {
      const vera = window.fetch;
      window.fetch = (u, o) => (o && o.keepalive && localStorage.getItem('prova.perdi') === 'si'
        ? new Promise((_, no) => { if (o.signal) o.signal.addEventListener('abort', () => no(new DOMException('persa', 'AbortError'))); }) : vera(u, o));
    });
    const perdi = si => a.evaluate(v => localStorage.setItem('prova.perdi', v), si ? 'si' : 'no');
    const sulDispositivo = () => a.evaluate(k => localStorage.getItem(k) || '', CHIAVE);
    const chiamate = () => b.risposteDecisioni.filter(r => r.azione === 'rispondi').length;
    const conti = () => `${b.scritture()} scritture, ${chiamate()} chiamate`;
    const diAnna = b.db.dati.map(r => ({ ...r }));
    const daCapo = async () => {
      for (const r of b.db.dati) {
        const p = diAnna.find(x => x.ID === r.ID);
        for (const k of Object.keys(r)) if (!(k in p)) delete r[k];
        Object.assign(r, p);
      }
      await a.evaluate(k => localStorage.removeItem(k), CHIAVE);
    };
    // Fino a «Annulla», con la richiesta già firmata.
    const rispondi = async (id, { n = 1, nota = '' } = {}) => {
      await b.vai(A, `#/decisioni/scheda?id=${id}`, '#dec-opzioni');
      await a.click(`.dec-opzione[data-n="${n}"]`);
      if (nota) await a.fill('#dec-nota', nota);
      await a.click('#dec-invia');
      await a.waitForSelector('#conferma-annulla', { timeout: 8000 });
      await a.waitForTimeout(700);
    };
    const invecchia = ms => a.evaluate(([k, t]) => {
      const v = JSON.parse(localStorage.getItem(k) || '{}');
      for (const x of Object.values(v)) x.quando -= t;
      if (Object.keys(v).length) localStorage.setItem(k, JSON.stringify(v));
    }, [CHIAVE, ms]);
    const elenco = () => b.vai(A, '#/decisioni', '.dec-numeri');
    const perse = (ms = 6000) => a.waitForSelector('.dec-persa', { timeout: ms })
      .then(() => a.$$eval('.dec-persa > span', x => x.map(y => y.innerText.trim()))).catch(() => []);
    const D9 = 'Si accende oggi il modulo di prova per tutti?';
    const D10 = 'Si sposta la riunione di prova a giovedì?';
    const persaIn = (d, nota = false) => `La risposta a «${d}» non è partita${nota ? ' e la nota si è persa' : ''}: rispondi di nuovo.`;
    const IN_SCHEDA = 'La risposta non è partita: scegli di nuovo e inviala.';
    const IN_SCHEDA_NOTA = 'La risposta non è partita e la nota si è persa: scegli di nuovo e riscrivila.';
    // Dove sta il pulsante rispetto alla sua frase: «a destra», «sotto» o altro.
    const posto = () => a.$$eval('.dec-avviso', x => x.filter(y => y.querySelector('.btn')).map(y => {
      const f = y.querySelector('span').getBoundingClientRect();
      const p = y.querySelector('.btn').getBoundingClientRect();
      const r = y.getBoundingClientRect();
      if (p.right > r.right || f.right > r.right) return 'esce';
      return p.left >= f.right && p.top < f.bottom && p.bottom > f.top ? 'a destra' : p.top >= f.bottom ? 'sotto' : 'altro';
    }));
    const uguali = (x, y) => JSON.stringify([...x].sort()) === JSON.stringify([...y].sort());

    registro.titolo('1 Persa: l\'elenco e la scheda lo dicono, e parte solo al tocco');
    await perdi(true);
    await rispondi(9, { n: 2 });
    const ricordo = await sulDispositivo();
    registro.controlla('sul dispositivo niente della decisione', !/modulo|accend|anna|prova/i.test(ricordo), ricordo);
    await elenco();
    registro.controlla('appena riaperta è da prendere, ancora senza la frase', await b.conta(a, '#dec-aperte [data-id="9"]') === 1 && (await perse(3000)).length === 0);
    let dette = await perse(20000);
    registro.controlla('passati i 15 secondi l\'elenco dice quale non è partita', uguali(dette, [persaIn(D9)]), dette.join(' / '));
    await a.click('.dec-persa a').catch(() => {});
    // L'indirizzo cambia prima del disegno: senza aspettare la scheda si legge ancora la frase dell'elenco.
    await a.waitForSelector('#dec-opzioni', { timeout: 8000 }).catch(() => {});
    dette = await perse();
    registro.controlla('«Apri» porta alla scheda, che lo dice', /scheda\?id=9$/.test(a.url()) && uguali(dette, [IN_SCHEDA]), `${a.url()} ${dette.join(' / ')}`);
    registro.controlla('nessuna chiamata senza tocco', chiamate() === 0 && b.scritture() === 0, conti());
    await perdi(false);
    await rispondi(9, { n: 2 });
    await a.waitForTimeout(6500);
    registro.controlla('al tocco parte UNA risposta, e sul dispositivo non resta niente', chiamate() === 1 && b.scritture() === 1 && (await sulDispositivo()) === '', `${conti()} ${await sulDispositivo()}`);
    registro.controlla('e la frase non c\'è più', (await perse(1000)).length === 0);

    registro.titolo('2 Arrivata: tace e dimentica');
    await daCapo();
    await perdi(true);
    await rispondi(9);
    Object.assign(b.db.dati.find(x => x.ID === 9), { Stato: 'Risposta', Risposta: 'Accendi per tutti', Scelta: 1, RispostoDa: 'Anna Prova', RispostoDaId: 'anna-prova', RispostoIl: new Date().toISOString() });
    await invecchia(16000);
    const prima2 = chiamate();
    await elenco();
    registro.controlla('nessuna frase, nessuna chiamata, niente resta', (await perse(3000)).length === 0 && chiamate() === prima2 && (await sulDispositivo()) === '', `${conti()} ${await sulDispositivo()}`);

    registro.titolo('3 «Annulla» e poi ricarica');
    await daCapo();
    await rispondi(9);
    await a.click('#conferma-annulla');
    await a.waitForTimeout(300);
    const dopoAnnulla = await sulDispositivo();
    await elenco();
    registro.controlla('niente sul dispositivo, nessuna frase', dopoAnnulla === '' && (await perse(3000)).length === 0, dopoAnnulla);

    registro.titolo('4 Persa con la nota');
    await daCapo();
    await rispondi(9, { n: 0, nota: 'Nota inventata da non perdere' });
    registro.controlla('la nota non è sul dispositivo', !/inventata/i.test(await sulDispositivo()));
    await invecchia(16000);
    await elenco();
    dette = await perse();
    registro.controlla('l\'elenco dice che la nota si è persa', uguali(dette, [persaIn(D9, true)]), dette.join(' / '));
    await b.vai(A, '#/decisioni/scheda?id=9', '#dec-opzioni');
    dette = await perse();
    registro.controlla('e la scheda anche', uguali(dette, [IN_SCHEDA_NOTA]), dette.join(' / '));

    registro.titolo('5 Un\'altra persona sullo stesso dispositivo');
    const persone = await b.identita.elencoPersone();
    const impronta = await a.evaluate(async () => (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta);
    const assegna = async nome => {
      await b.identita.dispositivi.sposta(await b.identita.dispositivo(impronta), 'abilitati', { Abilitato: new Date().toISOString(), Persona: persone.find(p => p.nome === nome).id });
      await a.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
    };
    await daCapo();
    const riga9 = b.db.dati.find(x => x.ID === 9);
    riga9.ChiDecide = 'Anna Prova; Bruno Prova';
    await rispondi(9);
    await invecchia(16000);
    await assegna('Bruno Prova');
    await elenco();
    registro.controlla('a chi non ha risposto niente', await b.conta(a, '#dec-aperte [data-id="9"]') === 1 && (await perse(3000)).length === 0);
    await assegna('Anna Prova');
    await elenco();
    dette = await perse();
    registro.controlla('a chi aveva risposto sì', uguali(dette, [persaIn(D9)]), dette.join(' / '));

    registro.titolo('6 Lo stato non si legge');
    await daCapo();
    await rispondi(9);
    await elenco();
    b.leva.guasto = Object.assign(new Error('guasto di prova'), { code: 'ESOCKET' });
    dette = await perse(18000);
    registro.controlla('nessuna frase, e resta ricordata', dette.length === 0 && (await sulDispositivo()) !== '', dette.join(' / '));
    b.leva.guasto = null;
    await elenco();
    dette = await perse();
    registro.controlla('alla lettura dopo lo dice', uguali(dette, [persaIn(D9)]), dette.join(' / '));

    registro.titolo('7 Ciò che si sta scrivendo resta');
    await daCapo();
    await rispondi(9);
    await b.vai(A, '#/decisioni/scheda?id=9', '#dec-opzioni');
    await a.click('.dec-opzione[data-n="2"]');
    await a.fill('#dec-nota', 'Riscritta');
    dette = await perse(20000);
    const scritto = await a.evaluate(() => ({ n: (document.querySelector('input[name="dec-scelta"]:checked') || {}).value, nota: document.querySelector('#dec-nota').value, dove: document.activeElement.id }));
    registro.controlla('la frase compare; scelta, nota e cursore restano', uguali(dette, [IN_SCHEDA]) && scritto.n === '2' && scritto.nota === 'Riscritta' && scritto.dove === 'dec-nota', `${dette.join(' / ')} ${JSON.stringify(scritto)}`);

    registro.titolo('8 Due risposte perse');
    await daCapo();
    await rispondi(9);
    await a.reload();
    await rispondi(10);
    await invecchia(16000);
    await elenco();
    dette = await perse();
    registro.controlla('le dice tutte e due', uguali(dette, [persaIn(D9), persaIn(D10)]), dette.join(' / '));
    const nomi = await a.$$eval('.dec-persa a', x => x.map(y => y.getAttribute('aria-label')));
    registro.controlla('ogni «Apri» dice quale decisione apre', uguali(nomi, [`Apri: ${D9}`, `Apri: ${D10}`]), nomi.join(' / '));
    const daPc = await posto();
    const misura = a.viewportSize();
    await a.setViewportSize({ width: 390, height: 844 });
    await a.waitForTimeout(400);
    const stretto = await posto();
    await a.setViewportSize(misura);
    registro.controlla('«Apri» a destra della frase da PC, sotto a 390', uguali(daPc, ['a destra', 'a destra']) && uguali(stretto, ['sotto', 'sotto']), `${daPc.join(', ')}; a 390 ${stretto.join(', ')}`);

    registro.titolo('9 La pagina si nasconde e torna senza ricaricarsi');
    await daCapo();
    await rispondi(9);
    const prima9 = chiamate();
    const scritte9 = b.scritture();
    const visibilita = v => a.evaluate(x => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x });
      document.dispatchEvent(new Event('visibilitychange'));
    }, v);
    await visibilita('hidden');
    await visibilita('visible');
    await a.waitForSelector('#dec-riprova-invio', { timeout: 40000 }).catch(() => {});
    const avvisi = await a.$$eval('.dec-avviso', x => x.map(y => y.innerText.trim())).catch(() => []);
    registro.controlla('un avviso solo, con «Riprova», e nessuna chiamata', avvisi.length === 1 && /Riprova/.test(avvisi[0]) && chiamate() === prima9, avvisi.join(' / '));
    registro.controlla('«Riprova» a destra della frase', uguali(await posto(), ['a destra']), (await posto()).join(', '));
    await perdi(false);
    await a.click('#dec-riprova-invio').catch(() => {});
    await a.waitForTimeout(2500);
    registro.controlla('al tocco una scrittura; niente resta, nessuna frase', b.scritture() === scritte9 + 1 && (await sulDispositivo()) === '' && (await perse(500)).length === 0, `${conti()} ${await sulDispositivo()}`);

    registro.titolo('10 Dopo un giorno');
    await daCapo();
    await perdi(true);
    await rispondi(9);
    await invecchia(25 * 60 * 60 * 1000);
    await elenco();
    registro.controlla('si dimentica', (await perse(3000)).length === 0 && (await sulDispositivo()) === '', await sulDispositivo());

    for (const t of b.tutti) await t.contesto.close().catch(() => {});
  },
};
