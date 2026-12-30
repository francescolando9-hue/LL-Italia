// Collaudo 153 — Foto cantiere, «Per la riunione»: la casella, «Oggi», «Ultime foto», e la coda
// del segno. DATI INVENTATI; funzioni vere sul banco di banco-riunione.js.
//
// PREVISIONE, scritta prima di girarlo (sul codice di prima la casella non c'è: tutti i casi
// falliscono):
//   1  la casella c'è, spenta; accesa apre «Cosa guardare»; con 2 foto partono 2 foto e 2 segni,
//      stessa frase con gli spazi rifatti, 2 idRichiesta diversi, 200 «ok»; dopo, casella spenta
//      e campo vuoto; in «Oggi» 2 righe segnate, 0 «✓» scritte nel testo dello stato;
//   2  segno prima della foto: la foto prende 500, il segno 200; in riunione è «non_arrivata»;
//      ripartita la foto è «arrivata», col progressivo 3: nessun numero perso;
//   3  foto mandata e segno fermo (500, 401, 403, risposta persa): la foto è «Inviata», il segno
//      resta con lo STESSO idRichiesta; «Parte da solo quando c'è rete.»; al quinto tentativo
//      passa come «gia_presente» e nel database c'è 1 cambio solo;
//   4  app chiusa e riaperta a metà, con la rete assente: 1 foto e 1 segno prima, gli stessi 1 e
//      1 dopo; tornata la rete arrivano una volta l'uno; il database del telefono è alla versione 2;
//   5  «Cambia o togli»: frase cambiata (gia_segnata), svuotata (togli e segna: 2 richieste, la
//      frase non c'è più), tolta (1 togli); un segno mai partito tolto prima di partire: 0 richieste;
//   6  rifiuti: 409 gia_vista «Già vista in riunione: non si cambia più.» senza pulsante; 409
//      cantiere_sconosciuto e 400 con la loro frase; dopo un rifiuto 0 tentativi in più;
//   7  «Manda corretta»: 1 foto nuova segnata con la stessa frase nel cantiere nuovo, la vecchia
//      tolta; nel database 1 riga da vedere;
//   8  «Ultime foto»: fascia col comando, campo, «segnata da te oggi alle …»; 0 pallini; le frecce
//      nel campo non cambiano foto; un segno di un'altra persona dice il suo nome;
//   9  ciò che si scrive non si perde quando «Oggi» si ridisegna; a 360 niente scorrimento di lato
//      e i comandi nuovi alti almeno 56.
const { creaBanco } = require('./banco-riunione');

module.exports = {
  nome: 'Foto «Per la riunione»: la casella, «Oggi», «Ultime foto» e la coda del segno',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const banco = await creaBanco({ browser, app, flow });
    const t = await banco.telefono('Persona Uno');
    const p = t.pagina;
    const materiale = aiuto.materiale('foto-cantiere.jpg');
    const attendi = (funzione, cosa, argomento) => aiuto.attendi(p, funzione, cosa, 20000, argomento).then(() => true, () => false);
    const attendiNode = async (condizione, cosa, limite = 20000) => {
      const fine = Date.now() + limite;
      while (Date.now() < fine) { if (await condizione()) return true; await new Promise(r => setTimeout(r, 100)); }
      registro.dice('attesa scaduta', cosa);
      return false;
    };
    const apri = async () => {
      await banco.vai(t, '#/foto', '#commessa');
      await aiuto.attendiMarcatore(p, () => true, 'menù pronti');
      await attendi(() => !document.querySelector('#riu-segno').classList.contains('nascosto'), 'casella a video');
      // Il foglio di Foto arriva a pagina disegnata (trappola 4bis): senza, «Oggi» si legge senza spazi.
      await attendi(() => [...document.styleSheets].some(s => /modules\/foto\/foto\.css/.test(s.href || '')), 'foglio di Foto');
    };
    const invia = async ({ quante = 1, cantiere = 'MNG', riga = null } = {}) => {
      await p.setInputFiles('#input-galleria', Array(quante).fill(materiale));
      await attendi(n => document.querySelectorAll('.foto-anteprima').length === n, 'anteprime', quante);
      await p.selectOption('#commessa', cantiere);
      await aiuto.attendiMarcatore(p, m => m.startsWith(`${cantiere}|`), `menù di ${cantiere}`);
      await p.selectOption('#fase', 'Bonifica');
      if (riga !== null) { await p.check('#riu-si'); await p.fill('#riu-riga', riga); }
      await attendi(() => !document.querySelector('#invia').disabled, 'Invia acceso');
      await p.click('#invia');
      await attendi(() => document.querySelectorAll('.foto-anteprima').length === 0, 'bozze passate');
    };
    const inviate = n => attendi(q => [...document.querySelectorAll('#lista-coda .badge')].filter(b => b.textContent === 'Inviata').length === q, `${n} inviate`, n);
    // Le righe di «Oggi» e la fascia del visore si ridisegnano da capo a ogni cambio della coda. `$eval` prende l'elemento
    // e lo legge in due passi: se in mezzo c'è un ridisegno legge quello già tolto, senza spazi e senza stili (rosso
    // saltuario, 30/12/2026). Qui si cerca e si legge in un passo solo.
    const testo = sel => p.evaluate(x => { const e = document.querySelector(x); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
    const prima = () => testo('#lista-coda .riu-oggi');
    const attendiPrima = (testo, cosa) => attendi(x => { const e = document.querySelector('#lista-coda .riu-oggi'); return e && e.innerText.replace(/\s+/g, ' ').includes(x); }, cosa || testo, testo);
    const tocca = nome => p.click(`#lista-coda .foto-voce:first-child [data-segno="${nome}"]`);
    // Il campo compare col ridisegno, che legge il database: si aspetta.
    const apriCampo = async () => { await tocca('apri'); await p.waitForSelector('#riu-oggi-riga'); };
    const segnoDi = async idFoto => (await banco.leggi(t)).segni.find(s => s.idFoto === idFoto);
    const nelDatabase = idFoto => banco.archivio.righe.find(r => r.IdFoto === idFoto);
    const fermi = async () => (await banco.leggi(t)).segni.every(s => !s.operazione);

    // --- 1 ------------------------------------------------------------------------------------
    registro.titolo('1 · La casella, e due foto in un invio');
    await apri();
    const inizio = await p.evaluate(() => ({
      casella: !document.querySelector('#riu-segno').classList.contains('nascosto'), accesa: document.querySelector('#riu-si').checked,
      campo: !document.querySelector('#riu-campo').classList.contains('nascosto'),
      sotto: document.querySelector('#campo-nota').getBoundingClientRect().bottom <= document.querySelector('#riu-segno').getBoundingClientRect().top + 1,
    }));
    registro.controlla('casella a video sotto la nota, spenta, senza campo', inizio.casella && !inizio.accesa && !inizio.campo && inizio.sotto, JSON.stringify(inizio));
    await invia({ quante: 2, riga: '  Diametro   diverso dal progetto? ' });
    await inviate(2);
    await attendiNode(() => banco.di('segna').length >= 2, 'due segni');
    const s1 = banco.di('segna');
    registro.controlla('2 foto e 2 segni, 200 «ok»', banco.mandate.length === 2 && s1.length === 2 && s1.every(c => c.stato === 200 && c.esito === 'ok'), JSON.stringify(s1.map(c => c.esito)));
    registro.controlla('ogni segno è di una delle due foto, con la frase ripulita e il cantiere',
      s1.every(c => banco.mandate.some(m => m.idClient === c.parametri.idFoto) && c.parametri.riga === 'Diametro diverso dal progetto?' && c.parametri.commessa === 'MNG'), JSON.stringify(s1.map(c => c.parametri.riga)));
    registro.controlla('due idRichiesta diversi', new Set(s1.map(c => c.parametri.idRichiesta)).size === 2);
    const dopo = await p.evaluate(() => ({ accesa: document.querySelector('#riu-si').checked, riga: document.querySelector('#riu-riga').value }));
    registro.controlla('dopo l\'invio la casella è spenta e il campo vuoto', !dopo.accesa && dopo.riga === '', JSON.stringify(dopo));
    await attendi(() => [...document.querySelectorAll('.riu-oggi')].filter(e => /Cambia o togli/.test(e.textContent) && e.offsetHeight > 0).length === 2, 'due righe segnate, a video');
    // I testi uno per uno: `innerText` di una riga non ancora disegnata li attacca senza spazi.
    const oggi = await p.evaluate(() => [...document.querySelectorAll('.riu-oggi')].map(e => {
      const nodi = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      const testi = [];
      while (nodi.nextNode()) testi.push(nodi.currentNode.data);
      return testi.join(' ').replace(/\s+/g, ' ').trim();
    }));
    registro.controlla('in «Oggi» 2 righe: segno, frase e «Cambia o togli»', oggi.length === 2 && oggi.every(x => x === 'Per la riunione Diametro diverso dal progetto? Cambia o togli'), oggi.join(' | '));
    const stati = await p.evaluate(() => [...document.querySelectorAll('#lista-coda .badge')].map(e => `${e.textContent}|${getComputedStyle(e, '::before').content}`));
    registro.controlla('lo stato è «Inviata» con una spunta sola', stati.length === 2 && stati.every(x => x === 'Inviata|"✓"'), stati.join(' · '));

    // --- 2 ------------------------------------------------------------------------------------
    registro.titolo('2 · Il segno arriva prima della foto');
    banco.fotoPassano = false;
    await invia({ riga: 'Quota del foro' });
    await attendiNode(() => banco.di('segna').length >= 3, 'terzo segno');
    const id2 = banco.di('segna')[2].parametri.idFoto;
    const visto = async () => (await p.evaluate(async i => {
      const r = await (await import('./core/riunione-servizio.js')).leggiElenco();
      return r.cantieri.flatMap(c => c.foto).find(f => f.idFoto === i).foto.stato;
    }, id2).catch(e => e.message));
    registro.controlla('il segno è passato e in riunione la foto è «non_arrivata»', banco.di('segna')[2].esito === 'ok' && (await visto()) === 'non_arrivata', await visto());
    await attendi(() => document.querySelector('#lista-coda .badge-errore'), 'foto in errore');
    banco.fotoPassano = true;
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await inviate(3);
    registro.controlla('ripartita, la foto è «arrivata»', (await visto()) === 'arrivata');
    const progressivi = banco.mandate.map(m => m.progressivo);
    registro.controlla('progressivi 1, 2, 3: nessun numero perso', progressivi.sort().join() === '1,2,3', progressivi.join());
    registro.controlla('e il segno non è partito due volte', banco.di('segna').length === 3, String(banco.di('segna').length));

    // --- 3 ------------------------------------------------------------------------------------
    registro.titolo('3 · La foto è mandata, il segno no');
    const guasti = [{ stato: 500, corpo: { esito: 'errore_scrittura_riunione' } }, { stato: 401, corpo: { esito: 'token_non_valido' } }, { stato: 403, corpo: { esito: 'modulo_spento' } }, { perso: true }];
    let passo = 0;
    banco.guasto = d => (d.azione === 'segna' ? guasti[passo++] || null : null);
    await invia({ riga: 'Manca lo spazio' });
    await inviate(4);
    await attendiNode(() => passo >= 1, 'primo tentativo');
    registro.controlla('la foto è «Inviata» lo stesso', banco.mandate.length === 4);
    registro.controlla('sotto la frase: «Parte da solo quando c’è rete.»', await attendiPrima('Parte da solo quando c’è rete.'), await prima());
    for (const n of [2, 3, 4, 5]) {
      const aspettava = await banco.leggi(t);
      registro.controlla(`dopo il tentativo ${n - 1} il segno è ancora in coda`, aspettava.segni.filter(s => s.operazione).length === 1);
      await p.evaluate(() => window.dispatchEvent(new Event('online')));
      await attendiNode(() => passo >= n, `tentativo ${n}`);
      await p.waitForTimeout(200);
    }
    const s3 = banco.di('segna').slice(3);
    registro.dice('tentativi', s3.map(c => `${c.stato} ${c.esito}`));
    registro.controlla('5 tentativi, tutti con lo stesso idRichiesta', s3.length === 5 && new Set(s3.map(c => c.parametri.idRichiesta)).size === 1);
    registro.controlla('l’ultimo è «gia_presente» e nel database c’è 1 cambio solo',
      s3[4] && s3[4].esito === 'gia_presente' && banco.archivio.cambi.filter(c => c.idFoto === s3[0].parametri.idFoto).length === 1);
    await attendi(() => !/Parte da solo/.test(document.querySelector('.riu-oggi').innerText), 'riga assestata');
    registro.controlla('la riga torna com’era, senza avviso', (await prima()) === 'Per la riunione Manca lo spazio Cambia o togli', await prima());
    banco.guasto = () => null;

    // --- 4 ------------------------------------------------------------------------------------
    registro.titolo('4 · Senza rete, app chiusa e riaperta a metà');
    const primaDiChiudere = banco.di('segna').length;
    await flow.sospendi();
    await invia({ riga: 'Attraversamento da chiudere' });
    await attendiPrima('Parte da solo quando c’è rete.');
    const chiusa = await banco.leggi(t);
    const inCoda = chiusa.foto.find(f => f.stato !== 'inviata');
    registro.controlla('1 foto e 1 segno in coda, della stessa foto', chiusa.foto.filter(f => f.stato !== 'inviata').length === 1
      && chiusa.segni.filter(s => s.operazione).length === 1 && Boolean(inCoda) && chiusa.segni.some(s => s.operazione && s.idFoto === inCoda.id));
    const richiesta = chiusa.segni.find(s => s.operazione).operazione.idRichiesta;
    await p.goto('about:blank');
    await p.goto(`${app.indirizzo}/index.html#/foto`);
    await p.waitForSelector('#commessa');
    const riaperta = await banco.leggi(t);
    registro.controlla('riaperta: la stessa foto e lo stesso segno, con lo stesso idRichiesta',
      riaperta.foto.length === chiusa.foto.length && riaperta.segni.some(s => s.operazione && s.operazione.idRichiesta === richiesta));
    registro.controlla('il database del telefono è ancora alla versione 2', riaperta.versione === 2, String(riaperta.versione));
    await flow.riprendi();
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await inviate(5);
    await attendiNode(() => banco.di('segna').length > primaDiChiudere, 'segno ripartito');
    const s4 = banco.di('segna').slice(primaDiChiudere);
    registro.controlla('tornata la rete: 1 foto e 1 segno, una volta l’uno', banco.mandate.filter(m => m.idClient === inCoda.id).length === 1 && s4.length === 1 && s4[0].parametri.idRichiesta === richiesta, JSON.stringify(s4.map(c => c.esito)));

    // --- 5 ------------------------------------------------------------------------------------
    registro.titolo('5 · «Cambia o togli»');
    await attendiNode(fermi, 'coda ferma');
    let da = banco.chiamate.length;
    const nuove = () => banco.chiamate.slice(da).filter(c => ['segna', 'togli'].includes(c.azione)).map(c => `${c.azione} ${c.stato} ${c.esito}`);
    await apriCampo();
    const aperto = await p.evaluate(() => { const e = document.querySelector('#lista-coda .riu-oggi'); return { testo: e.innerText.replace(/\s+/g, ' ').trim(), valore: e.querySelector('input').value }; });
    registro.controlla('si apre il campo con la frase, «Salva» e «Togli dalla riunione»', aperto.valore === 'Attraversamento da chiudere' && /Cosa guardare Salva Togli dalla riunione/.test(aperto.testo), JSON.stringify(aperto));
    await p.fill('#riu-oggi-riga', 'Attraversamento fuori quota');
    await tocca('salva');
    await attendiPrima('fuori quota Cambia');
    await attendiNode(async () => nuove().length >= 1 && await fermi(), 'frase cambiata');
    registro.controlla('frase cambiata: 1 richiesta, «gia_segnata»', nuove().join() === 'segna 200 gia_segnata' && nelDatabase(inCoda.id).Riga === 'Attraversamento fuori quota', nuove().join());
    da = banco.chiamate.length;
    await apriCampo();
    await p.fill('#riu-oggi-riga', '');
    await tocca('salva');
    await attendiNode(async () => nuove().length >= 2 && await fermi(), 'frase svuotata');
    registro.controlla('frase svuotata: si toglie e si rimette, e la frase non c’è più', nuove().join() === 'togli 200 ok,segna 200 ok' && nelDatabase(inCoda.id).Riga === null && !nelDatabase(inCoda.id).ToltaIl, nuove().join());
    await attendi(() => document.querySelector('.riu-oggi').innerText.replace(/\s+/g, ' ').trim() === 'Per la riunione Cambia o togli', 'riga senza frase');
    registro.controlla('in «Oggi» resta il segno senza frase', (await prima()) === 'Per la riunione Cambia o togli', await prima());
    da = banco.chiamate.length;
    await apriCampo();
    await tocca('salva');
    await p.waitForTimeout(300);
    registro.controlla('«Salva» senza cambiare niente: 0 richieste', nuove().length === 0, nuove().join());
    await apriCampo();
    await tocca('togli');
    await attendiNode(async () => nuove().length >= 1 && await fermi(), 'tolta');
    registro.controlla('tolta: 1 «togli», e la riga dice «Per la riunione»', nuove().join() === 'togli 200 ok' && Boolean(nelDatabase(inCoda.id).ToltaIl) && (await prima()) === 'Per la riunione', `${nuove().join()} · ${await prima()}`);
    // Un segno mai partito, su una foto mai segnata.
    await invia();
    await inviate(6);
    const maiSegnata = banco.mandate[banco.mandate.length - 1].idClient;
    registro.controlla('una foto mandata senza la casella non ha segno', !(await segnoDi(maiSegnata)) && (await prima()) === 'Per la riunione', await prima());
    da = banco.chiamate.length;
    await t.contesto.setOffline(true);
    await apriCampo();
    const nuovo = await prima();
    registro.controlla('da non segnata: campo, «Segna per la riunione» e «Annulla»', nuovo === 'Cosa guardare Segna per la riunione Annulla', nuovo);
    await tocca('salva');
    await attendiPrima('Parte da solo quando c’è rete.');
    await apriCampo();
    await tocca('togli');
    await attendi(() => document.querySelector('.riu-oggi').innerText.trim() === 'Per la riunione', 'segno levato');
    registro.controlla('levato prima di partire: la riga non c’è più', !(await segnoDi(maiSegnata)));
    await t.contesto.setOffline(false);
    await p.waitForTimeout(800);
    registro.controlla('e 0 richieste al server', nuove().length === 0, nuove().join());

    // --- 6 ------------------------------------------------------------------------------------
    registro.titolo('6 · I rifiuti: si dicono e non si ritentano');
    const idSegnata = banco.di('segna')[3].parametri.idFoto;
    const suQuesta = `#lista-coda .riu-oggi[data-id="${idSegnata}"]`;
    const testoQuesta = () => testo(suQuesta);
    Object.assign(nelDatabase(idSegnata), { VistaIl: new Date(), VistaDa: 'Riunione' });
    da = banco.chiamate.length;
    await p.click(`${suQuesta} [data-segno="apri"]`);
    await p.fill('#riu-oggi-riga', 'Troppo tardi');
    await p.click(`${suQuesta} [data-segno="salva"]`);
    await attendi(s => /non si cambia più/.test(document.querySelector(s).innerText), 'già vista', suQuesta);
    registro.controlla('409 gia_vista: resta la frase di prima, si dice, e nessun pulsante', (await testoQuesta()) === 'Per la riunione Manca lo spazio Già vista in riunione: non si cambia più.' && (await p.$$(`${suQuesta} button`)).length === 0, await testoQuesta());
    for (const [caso, stato, frase] of [
      ['cantiere_sconosciuto', 409, 'Il cantiere non è nell’elenco: avvisa Francesco.'],
      ['payload_incompleto', 400, 'Il servizio non ha accettato la modifica: avvisa Francesco.'],
    ]) {
      banco.guasto = d => (d.azione === 'segna' ? { stato, corpo: { esito: caso } } : null);
      await apriCampo();
      await tocca('salva');
      registro.controlla(`${stato} ${caso}: «${frase}»`, await attendiPrima(frase), await prima());
    }
    const dopoRifiuti = nuove().length;
    registro.controlla('3 richieste in tutto, e nessuna in coda', dopoRifiuti === 3 && await fermi(), nuove().join());
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await p.waitForTimeout(600);
    registro.controlla('tornata la rete non si ritenta', nuove().length === dopoRifiuti);
    banco.guasto = () => null;

    // --- 7 ------------------------------------------------------------------------------------
    registro.titolo('7 · «Manda corretta»');
    const idVecchia = banco.di('segna')[0].parametri.idFoto;
    da = banco.chiamate.length;
    const mandatePrima = banco.mandate.length;
    await p.click(`#lista-coda .foto-rimanda[data-id="${idVecchia}"]`);
    await aiuto.attendiMarcatore(p, () => true, 'riquadro pronto', { prefisso: 'r-' });
    await p.selectOption('#r-commessa', 'MAR');
    await aiuto.attendiMarcatore(p, m => m.startsWith('MAR|'), 'livelli di MAR', { prefisso: 'r-' });
    await p.selectOption('#r-fase', 'Cantiere');
    await attendi(() => !document.querySelector('#r-manda').disabled, '«Manda corretta» acceso');
    await p.click('#r-manda');
    await attendiNode(async () => nuove().length >= 2 && await fermi() && banco.mandate.length > mandatePrima, 'corretta');
    const corretta = banco.mandate[mandatePrima];
    registro.controlla('1 foto nuova, che corregge la vecchia', banco.mandate.length === mandatePrima + 1 && corretta.correggeIdClient === idVecchia && corretta.commessa === 'MAR');
    registro.controlla('la nuova è segnata con la stessa frase, nel cantiere nuovo', nelDatabase(corretta.idClient) && nelDatabase(corretta.idClient).Riga === 'Diametro diverso dal progetto?' && nelDatabase(corretta.idClient).Commessa === 'MAR');
    registro.controlla('la vecchia è tolta', Boolean(nelDatabase(idVecchia).ToltaIl), nuove().join());
    registro.controlla('2 richieste: 1 «segna» e 1 «togli»', nuove().sort().join() === 'segna 200 ok,togli 200 ok', nuove().join());

    // --- 9 (prima dell'8: «Oggi» è già aperta) -----------------------------------------------------
    registro.titolo('9 · Mentre si scrive, e le misure a 360');
    await apriCampo();
    await p.fill('#riu-oggi-riga', 'Frase a metà');
    await p.evaluate(() => { document.querySelector('#riu-oggi-riga').setSelectionRange(5, 5); });
    await p.evaluate(async () => { const { aggiorna } = await import('./core/riunione-servizio.js'); await aggiorna(); });
    await p.waitForTimeout(400);
    const scritto = await p.evaluate(() => { const c = document.querySelector('#riu-oggi-riga'); return { v: c && c.value, fuoco: c === document.activeElement, cursore: c && c.selectionStart }; });
    registro.controlla('riletto l’elenco: testo, fuoco e cursore sono dov’erano', scritto.v === 'Frase a metà' && scritto.fuoco && scritto.cursore === 5, JSON.stringify(scritto));
    await p.setViewportSize({ width: 360, height: 800 });
    await p.check('#riu-si');
    await p.waitForTimeout(200);
    const misure = await p.evaluate(() => ({
      largo: document.documentElement.scrollWidth,
      alti: [...document.querySelectorAll('.riu-oggi button, .riu-segno label.g-interruttore, #riu-riga')].map(e => Math.round(e.getBoundingClientRect().height)),
    }));
    registro.controlla('a 360 niente scorrimento di lato, comandi nuovi alti almeno 56', misure.largo <= 360 && misure.alti.length >= 5 && misure.alti.every(h => h >= 56), JSON.stringify(misure));
    await p.setViewportSize({ width: 390, height: 844 });

    // --- 8 ------------------------------------------------------------------------------------
    registro.titolo('8 · «Ultime foto del cantiere»');
    const diDue = banco.segnata({ commessa: 'SNZ2.2', riga: 'Guaina bucata', da: 'Persona Due', minutiFa: 20 });
    banco.arriva('dddddddd-0000-4000-8000-000000000001', { Commessa: 'SNZ2.2', giorniFa: 1 });
    banco.arriva('dddddddd-0000-4000-8000-000000000002', { Commessa: 'SNZ2.2', giorniFa: 2 });
    await banco.vai(t, '#/foto/ultime?c=SNZ2.2', '.segn-foto-riga button.segn-mini');
    await attendi(() => document.querySelectorAll('.segn-foto-riga button.segn-mini').length === 3, 'tre miniature');
    await p.waitForTimeout(500);
    const fascia = () => testo('.riu-fascia');
    const posizione = () => testo('#intera-posizione');
    await p.click(`.segn-foto-riga[data-id="${diDue}"] button.segn-mini`);
    await p.waitForSelector('.riu-fascia');
    registro.controlla('segnata da un’altra persona: frase, «segnata da Persona Due oggi alle …», «Cambia o togli»',
      /^Guaina bucata Per la riunione · segnata da Persona Due (oggi|ieri) alle \d\d:\d\d Cambia o togli$/.test(await fascia()), await fascia());
    registro.controlla('con la fascia i pallini non ci sono', (await p.$$('.segn-intera-pallini')).length === 0);
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(200);
    registro.controlla('la foto dopo non è segnata: «Per la riunione»', (await fascia()) === 'Per la riunione' && (await posizione()) === '2 di 3', `${await fascia()} · ${await posizione()}`);
    da = banco.chiamate.length;
    await p.click('.riu-fascia [data-segno="apri"]');
    await p.fill('#riu-visore-riga', 'Risvolto basso');
    await p.keyboard.press('ArrowLeft');
    registro.controlla('nel campo le frecce muovono il cursore, non la foto', (await posizione()) === '2 di 3' && (await p.inputValue('#riu-visore-riga')) === 'Risvolto basso', await posizione());
    await p.click('.riu-fascia [data-segno="salva"]');
    await attendiNode(async () => nuove().length >= 1 && await fermi(), 'segnata dal visore');
    await attendi(() => /segnata da te/.test((document.querySelector('.riu-fascia') || {}).innerText || ''), 'fascia segnata');
    registro.controlla('segnata: «Risvolto basso», «segnata da te oggi alle …»', /^Risvolto basso Per la riunione · segnata da te oggi alle \d\d:\d\d Cambia o togli$/.test(await fascia()), await fascia());
    const altezze = await p.evaluate(() => [...document.querySelectorAll('.riu-fascia button')].map(e => Math.round(e.getBoundingClientRect().height)));
    registro.controlla('il comando è alto almeno 56 e la pagina non scorre di lato', altezze.every(h => h >= 56) && (await p.evaluate(() => document.documentElement.scrollWidth)) <= 390, altezze.join());
    await p.click('.riu-fascia [data-segno="apri"]');
    await p.click('.riu-fascia [data-segno="togli"]');
    await attendiNode(async () => nuove().length >= 2 && await fermi(), 'tolta dal visore');
    await attendi(() => /^Per la riunione$/.test((document.querySelector('.riu-fascia') || {}).innerText.trim()), 'fascia senza segno');
    registro.controlla('tolta dal visore: 1 «segna» e 1 «togli»', nuove().join() === 'segna 200 ok,togli 200 ok', nuove().join());
    await p.goBack();
    registro.controlla('«indietro» chiude il visore e si resta nella pagina', await attendi(() => !document.querySelector('.segn-intera') && location.hash.startsWith('#/foto/ultime'), 'visore chiuso'));

    registro.controlla('nessun guasto nelle funzioni', banco.errori.length === 0, banco.errori.join(' | '));
    registro.controllaConsole(t.errori, ['500 (Internal Server Error)', '401 (Unauthorized)', '403 (Forbidden)', '400 (Bad Request)', '409 (Conflict)', 'ERR_CONNECTION_REFUSED', 'ERR_INTERNET_DISCONNECTED', 'ERR_CONNECTION_RESET', 'ERR_NETWORK_CHANGED']);
    await t.contesto.close();
  },
};
