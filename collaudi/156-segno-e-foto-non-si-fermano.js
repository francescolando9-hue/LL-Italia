// Collaudo 156 — «Per la riunione»: la foto e il suo segno non si aspettano e non si perdono, nemmeno
// quando qualcosa va storto a metà. DATI INVENTATI; funzioni vere sul banco di banco-riunione.js.
//
// Nasce il 29/12/2026: quattro rotture messe apposta (casi 1, 2 e 3) lasciavano verdi il 153, il 154
// e il 155, e la rilettura del codice ha trovato tre difetti (casi 4, 5 e 6).
//
// PREVISIONE, scritta prima di girarlo sul codice di 6063049:
//   1  col servizio lento 4 secondi la foto è «Inviata» prima che il segno abbia risposta; la frase
//      cambiata nel frattempo arriva anche lei: 2 richieste, e nel database c'è la seconda (verde);
//   2  l'app muore appena la foto entra in coda: riaperta, arrivano la foto e il segno (verde);
//   3  la riga del segno non si scrive (errore subito, o dopo): la foto parte lo stesso, 0 pronte (verde);
//   4  un segno messo da un'altra persona, senza rete: frase cambiata, poi «Togli dalla riunione».
//      Tornata la rete parte 1 «togli» e nel database è tolto (rosso: la riga si cancella come mai partita);
//   5  la foto spostata di cantiere dall'ufficio dopo il segno: da «Ultime foto» la frase si cambia,
//      «gia_segnata» (rosso: 409 cantiere_diverso);
//   6  il telefono non riesce a scrivere il segno: il campo resta aperto con ciò che si è scritto e una
//      frase lo dice, in «Oggi» e nel visore (rosso: il campo si chiude e non si legge niente);
//      a memoria piena davvero la frase dice di liberare spazio (rosso); poi si riprova e passa;
//   7  una foto già vista in riunione: in «Oggi» si legge «Non è più fra le foto da vedere.» (verde).
const { creaBanco } = require('./banco-riunione');

const LENTO_MS = 4000;
// La quota che il browser sapeva vale ancora mezzo minuto (vedi il 151).
const QUOTA_MS = 32000;

module.exports = {
  nome: 'Foto «Per la riunione»: la foto e il segno non si aspettano e non si perdono',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const banco = await creaBanco({ browser, app, flow });
    const materiale = aiuto.materiale('foto-cantiere.jpg');
    const attendiNode = async (condizione, cosa, limite = 20000) => {
      const fine = Date.now() + limite;
      while (Date.now() < fine) { if (await condizione()) return true; await new Promise(r => setTimeout(r, 100)); }
      registro.dice('attesa scaduta', cosa);
      return false;
    };
    const attendi = (p, funzione, cosa, argomento) => aiuto.attendi(p, funzione, cosa, 20000, argomento).then(() => true, () => false);
    const apri = async t => {
      await banco.vai(t, '#/foto', '#commessa');
      await aiuto.attendiMarcatore(t.pagina, () => true, 'menù pronti');
      await attendi(t.pagina, () => !document.querySelector('#riu-segno').classList.contains('nascosto'), 'casella a video');
      // Il foglio di Foto arriva a pagina disegnata (trappola 4bis): senza, «Oggi» si legge senza spazi.
      await attendi(t.pagina, () => [...document.styleSheets].some(s => /modules\/foto\/foto\.css/.test(s.href || '')), 'foglio di Foto');
    };
    // Prepara una foto e preme Invia. Non aspetta niente: in un caso l'app muore lì.
    const invia = async (p, riga) => {
      await p.setInputFiles('#input-galleria', [materiale]);
      await attendi(p, () => document.querySelectorAll('.foto-anteprima').length === 1, 'anteprima');
      await p.selectOption('#commessa', 'MNG');
      await aiuto.attendiMarcatore(p, m => m.startsWith('MNG|'), 'menù di MNG');
      await p.selectOption('#fase', 'Bonifica');
      if (riga) { await p.check('#riu-si'); await p.fill('#riu-riga', riga); }
      await attendi(p, () => !document.querySelector('#invia').disabled, 'Invia acceso');
      await p.click('#invia');
    };
    const inviate = (p, n) => attendi(p, q => [...document.querySelectorAll('#lista-coda .badge')].filter(b => b.textContent === 'Inviata').length === q, `${n} inviate`, n);
    const testo = (p, sel) => p.$eval(sel, e => e.innerText.replace(/\s+/g, ' ').trim()).catch(() => '');
    const oggi = p => testo(p, '#lista-coda .riu-oggi');
    const nelDatabase = idFoto => banco.archivio.righe.find(r => r.IdFoto === idFoto) || {};
    const fermi = async t => (await banco.leggi(t)).segni.every(s => !s.operazione);
    // Le scritture del segno nel telefono: 'lancia' (errore subito), 'fallisce' (errore dopo), '' (vere).
    const scritture = (p, come) => p.evaluate(c => {
      if (window.__segno === undefined) {
        const vera = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function put(riga, ...altro) {
          if (!window.__segno || !String(riga && riga.chiave).startsWith('riunione:')) return vera.call(this, riga, ...altro);
          if (window.__segno === 'lancia') throw new DOMException('prova', 'DataCloneError');
          return this.add({ chiave: 'progressivo' });
        };
      }
      window.__segno = c;
    }, come);

    const t = await banco.telefono('Persona Uno');
    const p = t.pagina;

    // --- 1 ------------------------------------------------------------------------------------
    registro.titolo('1 · Il servizio è lento');
    let partite = 0;
    banco.guasto = d => { if (d.azione !== 'segna') return null; partite += 1; return { lento: LENTO_MS }; };
    await apri(t);
    await invia(p, 'Diametro diverso');
    await inviate(p, 1);
    registro.controlla('la foto è «Inviata» e il segno non ha ancora risposta', banco.mandate.length === 1 && banco.di('segna').length === 0, `${banco.mandate.length} foto, ${banco.di('segna').length} risposte`);
    await attendiNode(() => partite === 1, 'segno partito');
    await p.click('#lista-coda [data-segno="apri"]');
    await p.waitForSelector('#riu-oggi-riga');
    await p.fill('#riu-oggi-riga', 'Diametro diverso dal progetto');
    await p.click('#lista-coda [data-segno="salva"]');
    registro.controlla('la frase è cambiata mentre il segno era per strada', banco.di('segna').length === 0);
    await attendiNode(async () => banco.di('segna').length >= 2 && await fermi(t), 'due risposte', 15000);
    const id1 = banco.mandate[0].idClient;
    registro.controlla('arriva anche la frase nuova: 2 richieste, e nel database c’è la seconda',
      banco.di('segna').map(c => c.esito).join() === 'ok,gia_segnata' && nelDatabase(id1).Riga === 'Diametro diverso dal progetto', `${banco.di('segna').map(c => c.esito).join()} · ${nelDatabase(id1).Riga}`);
    banco.guasto = () => null;

    // --- 2 ------------------------------------------------------------------------------------
    registro.titolo('2 · L’app muore appena la foto entra in coda');
    const altro = await banco.telefono('Persona Uno');
    await apri(altro);
    await altro.pagina.evaluate(() => {
      // Dalla scrittura della foto in coda non si apre più niente: resta solo ciò che è in quella.
      let morta = false;
      const metti = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function put(riga, ...x) { if (riga && riga.stato === 'in_coda') morta = true; return metti.call(this, riga, ...x); };
      const comincia = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function transaction(...x) { if (morta) throw new DOMException('app chiusa', 'InvalidStateError'); return comincia.apply(this, x); };
    });
    await invia(altro.pagina, 'Quota del foro');
    await altro.pagina.waitForTimeout(1000);
    registro.controlla('non è ancora partito niente', banco.mandate.length === 1, String(banco.mandate.length));
    await apri(altro);
    await inviate(altro.pagina, 1);
    const id2 = banco.mandate[1] && banco.mandate[1].idClient;
    await attendiNode(() => nelDatabase(id2).Riga, 'segno arrivato', 5000);
    registro.controlla('riaperta, arrivano la foto e il suo segno', banco.mandate.length === 2 && nelDatabase(id2).Riga === 'Quota del foro', `${banco.mandate.length} foto · ${nelDatabase(id2).Riga}`);
    await altro.contesto.close();

    // --- 3 ------------------------------------------------------------------------------------
    registro.titolo('3 · La riga del segno non si scrive');
    let n = 1;
    for (const [come, cosa] of [['lancia', 'errore subito'], ['fallisce', 'errore dopo']]) {
      await scritture(p, come);
      await invia(p, 'Non si scrive');
      n += 1;
      await inviate(p, n);
      const dentro = await banco.leggi(t);
      registro.controlla(`${cosa}: la foto parte lo stesso, e nessuna resta fra le pronte`, dentro.foto.length === n && dentro.foto.every(f => f.stato === 'inviata'), dentro.foto.map(f => f.stato).join());
      registro.controlla(`${cosa}: in «Oggi» si può segnare di nuovo`, (await oggi(p)) === 'Per la riunione', await oggi(p));
    }
    await scritture(p, '');

    // --- 6 (qui «Oggi» è aperta) -----------------------------------------------------------------
    registro.titolo('6 · Il telefono non scrive il segno: si dice, e ciò che si è scritto resta');
    const NON_SALVATA = 'Non è stato possibile salvare la modifica su questo telefono: riprova, e se succede ancora riavvia l\'app.';
    const PIENA = 'Memoria del telefono piena: la modifica NON è stata salvata. Libera spazio (foto e video della galleria) e riprova.';
    const segnate = () => banco.di('segna').length;
    let da = segnate();
    await scritture(p, 'fallisce');
    await p.click('#lista-coda [data-segno="apri"]');
    await p.waitForSelector('#riu-oggi-riga');
    await p.fill('#riu-oggi-riga', 'Manca lo spazio');
    await p.click('#lista-coda [data-segno="salva"]');
    await attendi(p, () => document.querySelector('.riu-oggi [role="alert"]'), 'avviso in «Oggi»');
    const inOggi = () => p.evaluate(() => ({ campo: (document.querySelector('#riu-oggi-riga') || {}).value, frase: (document.querySelector('.riu-oggi [role="alert"]') || {}).textContent }));
    // Se il campo si è chiuso (il difetto) lo si riapre: il collaudo arriva in fondo e li dice tutti.
    const riscrivi = async riga => {
      if (!await p.$('#riu-oggi-riga')) { await p.click('#lista-coda [data-segno="apri"]'); await p.waitForSelector('#riu-oggi-riga'); }
      await p.fill('#riu-oggi-riga', riga);
    };
    let visto = await inOggi();
    registro.controlla('in «Oggi»: campo aperto con la frase, e l’avviso', visto.campo === 'Manca lo spazio' && visto.frase === NON_SALVATA, JSON.stringify(visto));
    registro.controlla('e al server non parte niente', segnate() === da);
    await scritture(p, '');
    if (visto.campo === undefined) await riscrivi('Manca lo spazio');
    await p.click('#lista-coda [data-segno="salva"]');
    await attendiNode(async () => segnate() > da && await fermi(t), 'segno passato');
    await attendi(p, () => !document.querySelector('#riu-oggi-riga'), 'campo chiuso');
    registro.controlla('riprovato passa, e l’avviso non c’è più', (await oggi(p)) === 'Per la riunione Manca lo spazio Cambia o togli', await oggi(p));
    // «Togli» che non si scrive.
    await scritture(p, 'fallisce');
    await p.click('#lista-coda [data-segno="apri"]');
    await p.waitForSelector('#riu-oggi-riga');
    await p.click('#lista-coda [data-segno="togli"]');
    await attendi(p, () => document.querySelector('.riu-oggi [role="alert"]'), 'avviso su «Togli»');
    visto = await inOggi();
    registro.controlla('lo stesso su «Togli dalla riunione»', visto.campo === 'Manca lo spazio' && visto.frase === NON_SALVATA && banco.di('togli').length === 0, JSON.stringify(visto));
    await scritture(p, '');

    // --- 7 ------------------------------------------------------------------------------------
    registro.titolo('7 · Vista in riunione');
    Object.assign(nelDatabase(id1), { VistaIl: new Date(), VistaDa: 'Riunione' });
    await apri(t);
    const suQuesta = `#lista-coda .riu-oggi[data-id="${id1}"]`;
    await attendi(p, s => /Non è più/.test((document.querySelector(s) || {}).innerText || ''), 'vista', suQuesta);
    registro.controlla('in «Oggi»: «Non è più fra le foto da vedere.»', /^Non è più fra le foto da vedere\./.test(await testo(p, suQuesta)), await testo(p, suQuesta));

    // --- 4 e 5 --------------------------------------------------------------------------------
    registro.titolo('4 · Un segno di un’altra persona, tolto senza rete dopo averne cambiato la frase');
    const diDue = banco.segnata({ commessa: 'SNZ2.2', riga: 'Guaina bucata', da: 'Persona Due', minutiFa: 20 });
    const spostata = banco.segnata({ commessa: 'MNG', Commessa: 'SNZ2.2', riga: 'Quota da rivedere', da: 'Persona Due', minutiFa: 30 });
    const fascia = () => testo(p, '.riu-fascia');
    const apriVisore = async (id, frase) => {
      await banco.vai(t, '#/foto/ultime?c=SNZ2.2', `.segn-foto-riga[data-id="${id}"] button.segn-mini`);
      await p.waitForTimeout(500);
      await p.click(`.segn-foto-riga[data-id="${id}"] button.segn-mini`);
      await attendi(p, f => ((document.querySelector('.riu-fascia') || {}).innerText || '').includes(f), 'fascia con la frase', frase);
    };
    const nelCampo = async (riga, comando) => {
      await p.click('.riu-fascia [data-segno="apri"]');
      await p.waitForSelector('#riu-visore-riga');
      if (riga !== null) await p.fill('#riu-visore-riga', riga);
      await p.click(`.riu-fascia [data-segno="${comando}"]`);
    };
    await apriVisore(diDue, 'Guaina bucata');
    await t.contesto.setOffline(true);
    await nelCampo('Guaina da rifare', 'salva');
    await attendi(p, () => /Guaina da rifare/.test(document.querySelector('.riu-fascia').innerText), 'frase cambiata');
    await nelCampo(null, 'togli');
    await attendi(p, () => document.querySelector('.riu-fascia').innerText.trim() === 'Per la riunione', 'tolta a video');
    registro.controlla('senza rete, a video non è più segnata', (await fascia()) === 'Per la riunione', await fascia());
    da = segnate();
    await t.contesto.setOffline(false);
    await attendiNode(async () => banco.di('togli').length >= 1 && await fermi(t), 'togli partito', 8000);
    registro.controlla('tornata la rete parte 1 «togli», e nel database è tolta', banco.di('togli').map(c => c.esito).join() === 'ok' && Boolean(nelDatabase(diDue).ToltaIl) && segnate() === da, `${banco.di('togli').map(c => c.esito).join()} · ${nelDatabase(diDue).ToltaIl}`);

    registro.titolo('5 · L’ufficio ha spostato la foto di cantiere dopo il segno');
    await apriVisore(spostata, 'Quota da rivedere');
    da = segnate();
    await scritture(p, 'fallisce');
    await nelCampo('Quota sbagliata', 'salva');
    await attendi(p, () => document.querySelector('.riu-fascia [role="alert"]'), 'avviso nel visore');
    const nelVisore = await p.evaluate(() => ({ campo: (document.querySelector('#riu-visore-riga') || {}).value, frase: (document.querySelector('.riu-fascia [role="alert"]') || {}).textContent, largo: document.documentElement.scrollWidth }));
    registro.controlla('(6) nel visore: campo aperto con la frase, e l’avviso', nelVisore.campo === 'Quota sbagliata' && nelVisore.frase === NON_SALVATA && nelVisore.largo <= 390, JSON.stringify(nelVisore));
    await scritture(p, '');
    if (await p.$('#riu-visore-riga')) await p.click('.riu-fascia [data-segno="salva"]');
    else await nelCampo('Quota sbagliata', 'salva');
    await attendiNode(async () => segnate() > da && await fermi(t), 'frase passata', 8000);
    registro.controlla('la frase si cambia: «gia_segnata», nel cantiere del segno', banco.di('segna').slice(da).map(c => `${c.esito} ${c.parametri.commessa}`).join() === 'gia_segnata MNG' && nelDatabase(spostata).Riga === 'Quota sbagliata', `${banco.di('segna').slice(da).map(c => `${c.esito} ${c.parametri.commessa}`).join()} · ${nelDatabase(spostata).Riga}`);

    // --- 6, a memoria piena davvero --------------------------------------------------------------
    registro.titolo('6 · A memoria piena davvero');
    await apri(t);
    const cdp = await t.contesto.newCDPSession(p);
    await cdp.send('Storage.overrideQuotaForOrigin', { origin: app.indirizzo, quotaSize: 1024 });
    await p.waitForTimeout(QUOTA_MS);
    da = segnate();
    await p.click('#lista-coda [data-segno="apri"]');
    await p.waitForSelector('#riu-oggi-riga');
    await p.fill('#riu-oggi-riga', 'A memoria piena');
    await p.click('#lista-coda [data-segno="salva"]');
    await attendi(p, () => document.querySelector('.riu-oggi [role="alert"]'), 'avviso di memoria piena');
    visto = await inOggi();
    registro.controlla('campo aperto, e la frase dice di liberare spazio', visto.campo === 'A memoria piena' && visto.frase === PIENA && segnate() === da, JSON.stringify(visto));
    await cdp.send('Storage.overrideQuotaForOrigin', { origin: app.indirizzo });
    const passa = await attendiNode(async () => {
      if (await p.$('#lista-coda [data-segno="salva"]')) await p.click('#lista-coda [data-segno="salva"]').catch(() => {});
      await p.waitForTimeout(1000);
      return segnate() > da;
    }, 'liberato lo spazio', 60000);
    registro.controlla('liberato lo spazio si riprova e passa', passa && banco.di('segna').slice(da).every(c => c.stato === 200), banco.di('segna').slice(da).map(c => c.esito).join());

    registro.controlla('nessun guasto nelle funzioni', banco.errori.length === 0, banco.errori.join(' | '));
    registro.controllaConsole(t.errori, ['409 (Conflict)', 'ERR_INTERNET_DISCONNECTED', 'ERR_NETWORK_CHANGED']);
    await t.contesto.close();
  },
};
