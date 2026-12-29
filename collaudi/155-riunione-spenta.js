// Collaudo 155 — «Per la riunione» quando non c'è: servizio spento, funzione che manca, dispositivo
// non registrato, video. E i due difetti trovati dal Designer: «✓ ✓ Inviata» in Foto (la prova è
// nel 153, caso 1) e il campo «Entro il» senza la forma dei campi dell'app. DATI INVENTATI.
//
// PREVISIONE, scritta prima di girarlo. Lo stato con cui l'app esce è il primo:
//   1  spento: 0 caselle, 0 righe del segno in «Oggi», 0 fasce (il visore ha i pallini di sempre),
//      0 voci e 0 tessere, la pagina dice «non attivo»; al server solo «elenco»; nessun errore;
//   2  la funzione non c'è (404 senza corpo): lo stesso, e dopo il ricarico pure;
//   3  acceso, poi spento con un segno in coda: tutto sparisce, il segno resta nel telefono con lo
//      stesso idRichiesta e non si ritenta; riacceso, parte da solo e tutto ricompare;
//   4  dispositivo non registrato: 0 richieste e niente a video, anche a servizio acceso;
//   5  video: con solo un video la casella non c'è; una foto e un video insieme: 1 segno, quello della
//      foto, e in «Oggi» la riga del segno sta solo sotto la foto;
//   6  «Entro il»: bordo, altezza e fondo di un campo dell'app, a 390 e a 1366; sul PC in riga col suo comando.
const { creaBanco } = require('./banco-riunione');

module.exports = {
  nome: '«Per la riunione» spenta, senza funzione, non registrato, video; il campo «Entro il»',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const banco = await creaBanco({ browser, app, flow });
    const foto = aiuto.materiale('foto-cantiere.jpg');
    const attendi = (p, funzione, cosa, argomento) => aiuto.attendi(p, funzione, cosa, 20000, argomento).then(() => true, () => false);
    const invia = async (p, file) => {
      await p.setInputFiles('#input-galleria', file);
      await attendi(p, n => document.querySelectorAll('.foto-anteprima').length === n, 'anteprime', file.length);
      await p.selectOption('#commessa', 'MNG');
      await aiuto.attendiMarcatore(p, m => m.startsWith('MNG|'), 'menù di MNG');
      await p.selectOption('#fase', 'Bonifica');
      await attendi(p, () => !document.querySelector('#invia').disabled, 'Invia acceso');
      // Un video fa sbordare la pagina (trappola 7 di aiuto.js): il tocco si dà all'elemento.
      await p.$eval('#invia', b => b.click());
      await attendi(p, () => document.querySelectorAll('.foto-anteprima').length === 0
        && [...document.querySelectorAll('#lista-coda .badge')].every(b => b.textContent === 'Inviata'), 'inviate');
    };
    // Tutto ciò che si vedrebbe, cercato per testo e non solo per classe.
    const parole = p => p.evaluate(() => /per la riunione|cosa guardare/i.test(document.body.innerText));
    const niente = async t => {
      const p = t.pagina;
      const visto = {};
      await banco.vai(t, '#/foto', '#commessa');
      await aiuto.attendiMarcatore(p, () => true, 'menù pronti');
      await p.waitForTimeout(1800);
      visto.foto = await parole(p);
      await invia(p, [foto]);
      visto.oggi = await parole(p) || (await p.$$('.riu-oggi')).length > 0;
      await banco.vai(t, '#/foto/ultime?c=SNZ2.2', '.segn-foto-riga button.segn-mini');
      await attendi(p, () => document.querySelectorAll('.segn-foto-riga button.segn-mini').length === 2, 'due miniature');
      await p.click('.segn-foto-riga button.segn-mini');
      await p.waitForSelector('.segn-intera');
      visto.visore = (await p.$$('.riu-fascia')).length > 0 || await parole(p);
      visto.pallini = (await p.$$('.segn-intera-pallino')).length;
      await banco.vai(t, '#/home', '.tessera');
      await p.waitForTimeout(1800);
      visto.home = await p.evaluate(() => /Riunione/.test(document.body.innerText) || Boolean(document.querySelector('[href="#/riunione"]')));
      return visto;
    };
    const vuoto = v => !v.foto && !v.oggi && !v.visore && v.pallini === 2 && !v.home;
    for (let i = 1; i <= 2; i += 1) banco.arriva(`eeeeeeee-0000-4000-8000-00000000000${i}`, { Commessa: 'SNZ2.2', giorniFa: i });

    // --- 1 e 2 --------------------------------------------------------------------------------
    for (const [n, come, titolo] of [[1, 'spento', 'Servizio spento: è come l’app esce'], [2, 'assente', 'La funzione non c’è (404)']]) {
      registro.titolo(`${n} · ${titolo}`);
      banco.servizio = come;
      banco.chiamate.length = 0;
      const t = await banco.telefono('Persona Uno');
      const visto = await niente(t);
      registro.controlla('niente a video in Foto, «Oggi», visore, barra e Home', vuoto(visto), JSON.stringify(visto));
      await banco.vai(t, '#/riunione', '#modulo-non-attivo');
      registro.controlla('la pagina dice che non è attiva', /Questo modulo non è attivo per te/.test(await t.pagina.$eval('#modulo-non-attivo', x => x.innerText)));
      const azioni = [...new Set(banco.chiamate.map(c => c.azione))];
      registro.controlla('al server si chiede solo «elenco»', azioni.join() === 'elenco', `${azioni.join()} × ${banco.chiamate.length}`);
      registro.controlla('nessuna riga del segno nel telefono', (await banco.leggi(t)).segni.length === 0);
      // Il 404 lo scrive il browser: è la risposta voluta di questo caso.
      registro.controllaConsole(t.errori, come === 'assente' ? ['404 (Not Found)'] : []);
      await t.contesto.close();
    }

    // --- 3 ------------------------------------------------------------------------------------
    registro.titolo('3 · Acceso, spento con un segno in coda, riacceso');
    banco.servizio = 'acceso';
    const t = await banco.telefono('Persona Uno');
    const p = t.pagina;
    const rileggi = () => p.evaluate(async () => { await (await import('./core/riunione-servizio.js')).aggiorna(); });
    await banco.vai(t, '#/foto', '#commessa');
    registro.controlla('acceso: la casella c’è', await attendi(p, () => !document.querySelector('#riu-segno').classList.contains('nascosto'), 'casella'));
    await invia(p, [foto]);
    await p.click('.riu-oggi [data-segno="apri"]');
    await p.fill('#riu-oggi-riga', 'Da guardare insieme');
    // Si spegne mentre la persona scrive: prima, una rilettura toglierebbe il campo. L'app rilegge da
    // sola a un secondo e mezzo dall'apertura: la si lascia passare, se no cade a volte proprio qui.
    await attendi(p, () => performance.now() > 3000, 'rilettura dell’apertura passata');
    banco.servizio = 'spento';
    banco.chiamate.length = 0;
    await p.click('.riu-oggi [data-segno="salva"]');
    await attendi(p, () => !document.querySelector('.riu-oggi'), 'righe sparite');
    const fermo = await banco.leggi(t);
    registro.controlla('503: il segno resta nel telefono', banco.di('segna').length === 1 && banco.di('segna')[0].stato === 503 && fermo.segni.length === 1 && Boolean(fermo.segni[0].operazione), JSON.stringify(banco.di('segna').map(c => c.stato)));
    registro.controlla('e a video non c’è più niente', !(await parole(p)) && !(await p.evaluate(() => /📌/.test(document.body.innerText))));
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await p.waitForTimeout(6500);
    registro.controlla('spento non si ritenta', banco.di('segna').length === 1, String(banco.di('segna').length));
    banco.servizio = 'acceso';
    await rileggi();
    await attendi(p, () => /Da guardare insieme/.test((document.querySelector('.riu-oggi') || {}).innerText || ''), 'riga ricomparsa');
    await attendi(p, async () => (await (await import('./modules/foto/coda.js')).elencaSegni()).every(s => !s.operazione), 'segno passato');
    const passati = banco.di('segna').filter(c => c.stato === 200);
    registro.controlla('riacceso parte da solo, con lo stesso idRichiesta', passati.length === 1 && passati[0].parametri.idRichiesta === fermo.segni[0].operazione.idRichiesta, JSON.stringify(passati.map(c => c.esito)));
    registro.controlla('e la casella torna', await attendi(p, () => !document.querySelector('#riu-segno').classList.contains('nascosto'), 'casella tornata'));

    // --- 5 ------------------------------------------------------------------------------------
    registro.titolo('5 · I video non si segnano');
    const video = { name: 'ripresa.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(200000, 7) };
    await p.setInputFiles('#input-galleria', [video]);
    await attendi(p, () => document.querySelectorAll('.foto-anteprima').length === 1, 'video pronto');
    await attendi(p, () => document.querySelector('#riu-segno').classList.contains('nascosto'), 'casella via');
    registro.controlla('con solo un video la casella non c’è', await p.$eval('#riu-segno', e => e.classList.contains('nascosto')));
    await p.setInputFiles('#input-galleria', [foto]);
    await attendi(p, () => document.querySelectorAll('.foto-anteprima').length === 2 && !document.querySelector('#riu-segno').classList.contains('nascosto'), 'casella di nuovo');
    await p.$eval('#riu-si', e => e.click());
    await p.fill('#riu-riga', 'Solo la foto');
    const primaVideo = banco.di('segna').length;
    await p.selectOption('#commessa', 'MNG');
    await aiuto.attendiMarcatore(p, m => m.startsWith('MNG|'), 'menù di MNG');
    await p.selectOption('#fase', 'Bonifica');
    await attendi(p, () => !document.querySelector('#invia').disabled, 'Invia acceso');
    await p.$eval('#invia', b => b.click());
    await attendi(p, () => [...document.querySelectorAll('#lista-coda .badge')].filter(b => b.textContent === 'Inviata').length === 3, 'tre inviate');
    await attendi(p, async () => (await (await import('./modules/foto/coda.js')).elencaSegni()).every(s => !s.operazione), 'segno passato');
    const segnati = banco.di('segna').slice(primaVideo);
    const laFoto = banco.mandate.slice(-2).find(m => m.genere === 'foto');
    registro.controlla('una foto e un video: 1 segno, quello della foto', segnati.length === 1 && laFoto && segnati[0].parametri.idFoto === laFoto.idClient, JSON.stringify(segnati.map(c => c.esito)));
    const righe = await p.$$eval('.foto-voce', x => x.map(v => `${/Video/.test(v.innerText) ? 'video' : 'foto'}:${v.querySelectorAll('.riu-oggi').length}`));
    registro.controlla('in «Oggi» la riga del segno sta solo sotto le foto', righe.length === 3 && righe.every(r => r === 'video:0' || r === 'foto:1') && righe.includes('video:0'), righe.join());
    registro.controlla('nessun guasto nelle funzioni', banco.errori.length === 0, banco.errori.join(' | '));
    registro.controllaConsole(t.errori, ['503 (Service Unavailable)']);
    await t.contesto.close();

    // --- 4 ------------------------------------------------------------------------------------
    registro.titolo('4 · Dispositivo non registrato, a servizio acceso');
    banco.chiamate.length = 0;
    const n = await banco.telefono('');
    const visto = await niente(n);
    registro.controlla('niente a video', vuoto(visto), JSON.stringify(visto));
    await banco.vai(n, '#/riunione', '#modulo-non-attivo');
    registro.controlla('0 richieste al servizio', banco.chiamate.length === 0, String(banco.chiamate.length));
    registro.controllaConsole(n.errori);

    // --- 6 ------------------------------------------------------------------------------------
    registro.titolo('6 · «Entro il» è un campo dell’app');
    for (const largo of [390, 1366]) {
      await n.pagina.setViewportSize({ width: largo, height: 844 });
      const m = await n.pagina.evaluate(async () => {
        const { righeTodo } = await import('./modules/segnalazioni/todo.js');
        const foglio = document.createElement('link');
        foglio.rel = 'stylesheet';
        foglio.href = './modules/segnalazioni/segnalazioni.css';
        await new Promise(r => { foglio.onload = r; document.head.append(foglio); });
        const vista = document.querySelector('#vista');
        vista.innerHTML = `<section class="scheda"><ul>${righeTodo([{ idTask: 'T-1', stato: 'Creato', assegnatario: 'persona.uno@esempio.invalid', titolo: 'Prova', scadenza: '20261230' }], true)}</ul><div class="campo"><input type="date" id="modello"></div></section>`;
        const stile = e => { const c = getComputedStyle(e); return [c.borderTopWidth, c.borderTopStyle, c.borderTopColor, c.borderRadius, c.backgroundColor, c.minHeight].join('|'); };
        const campo = vista.querySelector('[data-entro]');
        const a = campo.getBoundingClientRect();
        const b = vista.querySelector('[data-cambia-entro]').getBoundingClientRect();
        return { campo: stile(campo), modello: stile(vista.querySelector('#modello')), alto: Math.round(a.height), inRiga: Math.abs((a.top + a.bottom) - (b.top + b.bottom)) < 6, largo: document.documentElement.scrollWidth, valore: campo.value };
      });
      registro.controlla(`a ${largo}: la forma di un campo dell’app, col comando in riga sul PC`, m.campo === m.modello && (largo < 1024 || m.inRiga) && m.alto >= 44 && m.largo <= largo && m.valore === '2026-12-30', JSON.stringify(m));
    }
    await n.contesto.close();
  },
};
