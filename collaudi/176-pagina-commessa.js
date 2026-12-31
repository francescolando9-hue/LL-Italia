// Collaudo 176 — La pagina «Commessa» (0.84.0). Fonte: ok di Francesco del 30/12/2026, tavole e ritorno del Designer.
// Banco e dati inventati: banco-commessa.js. Righe e testi: funzioni/collaudi/pagina-commessa.test.js.
//
// PREVISIONE, scritta prima di girarlo:
//   1  con tutti i moduli: «Aperto» con Segnalazioni aperte · 5, Ordini aperti · 5, Bolle da registrare · 4, Fatture da
//      pagare; «Di recente» con Arrivato, SAL emessi, Ultime foto. Tre righe ciascuno; «e altre 2», «e altri 2»,
//      «e un'altra» dove si conta, «e altre» e «e altri» per fatture, arrivi e SAL; quattro foto, senza il video;
//   2  i titoli aprono il modulo già sul cantiere; la bolla ferma da 20 giorni c'è anche nell'elenco che si apre;
//      la fattura divisa si vede; la foto si apre intera;
//   3  un modulo che non risponde: solo il suo riquadro lo dice, «Riprova» rilegge solo quello;
//   4  chi ha due moduli: solo i suoi riquadri e nessuna richiesta agli altri; chi ne ha uno va al modulo filtrato; chi
//      non ne ha trova «modulo non attivo»; chi non supervisiona i SAL legge «Nessun SAL emesso di questo cantiere girato a te.»; un modulo che il server dice spento toglie il riquadro;
//   5  cantiere sconosciuto o scritto male: la frase; cantiere vuoto: una frase per riquadro; solo noleggi: la sua;
//   6  il codice nello Stato fatture porta alla pagina con due moduli, al filtro con uno; «Indietro» porta alla Home;
//   7  una risposta in ritardo non disegna sulla pagina dopo;
//   8  a 360, 390, 1024, 1536 e 1920, chiaro e scuro: niente di lato, contrasti ≥ 4,5, testi ≥ 14 px, comandi alti almeno
//      56 al telefono; una colonna al telefono, due da PC, le foto due e quattro; nessun errore in console;
//   9  (0.85.0) una riga che non si apre dice perché, anche se le bolle non si leggono; SAL pronti e non partiti: la frase,
//      e il titolo porta a «Da fare»; il titolo del cantiere in Segnalazioni e il nome in Foto aprono la pagina a chi ha
//      due moduli, agli altri restano testo; un ordine in 4 linee al più al telefono, nessun «·» in fondo, pillole sotto il titolo.
const { creaBancoCommessa, pc, telefono, detto } = require('./banco-commessa');
const { SCANSIONE_TESTI, SCANSIONE_RIGHE } = require('./scansioni');

const piano = t => String(t || '').replace(/[\s\u00a0]+/g, ' ').trim();
const PAGINA = '#/commessa/SNZ2.2';
const PRONTA = '.pu-riquadro';

module.exports = {
  nome: 'Pagina «Commessa»',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const banco = await creaBancoCommessa({ browser, indirizzo: app.indirizzo, flow, aiuto });
    const { stato, vai } = banco;
    const errori = [];
    const aperti = [];
    const dispositivo = async (persona, opzioni, tema) => {
      const t = await banco.dispositivo(persona, opzioni, tema);
      aperti.push(t);
      t.pagina.on('console', m => { if (m.type() === 'error' && !/status of (4|5)\d\d/.test(m.text())) errori.push(m.text()); });
      t.pagina.on('pageerror', e => errori.push(String(e)));
      return t;
    };
    const leggi = async p => (await p.evaluate(() => [...document.querySelectorAll('.pu-riquadro[data-riquadro]')].map(b => ({
      quale: b.dataset.riquadro,
      parte: b.closest('.pu-parte').querySelector('h2').innerText,
      titolo: b.querySelector('h3').innerText,
      href: b.querySelector('.pu-capo').getAttribute('href') || '',
      righe: [...b.querySelectorAll('.pu-riga, .pu-scatto')].map(r => ({ testo: r.innerText, href: r.getAttribute('href') || '', scheda: r.getAttribute('target') || '' })),
      coda: (b.querySelector('.pu-altri, .pu-vuoto, .pu-errore span') || { innerText: '' }).innerText,
      nota: (b.querySelector('.pu-nota') || { innerText: '' }).innerText,
      errore: Boolean(b.querySelector('.pu-errore')),
    })))).map(b => ({ ...b, titolo: piano(b.titolo), coda: piano(b.coda), righe: b.righe.map(r => ({ ...r, testo: piano(r.testo) })) }));
    const breve = b => `${b.parte} | ${b.titolo} | ${b.righe.length} | ${b.coda}`;
    const hash = p => p.evaluate(() => location.hash);
    const dove = hash;

    const P = await dispositivo('tutto', pc(1536));
    const p = P.pagina;

    registro.titolo('1 Le due parti');
    await vai(P, PAGINA, PRONTA);
    const uno = await leggi(p);
    registro.controlla('riquadri, conteggi e code', JSON.stringify(uno.map(breve)) === JSON.stringify([
      'Aperto | Segnalazioni aperte · 5 › | 3 | e altre 2', 'Aperto | Ordini aperti · 5 › | 3 | e altri 2, senza consegna prevista', 'Aperto | Bolle da registrare · 4 › | 3 | e un\'altra', 'Aperto | Fatture da pagare › | 3 | e altre',
      'Di recente | Arrivato › | 3 | e altre', 'Di recente | SAL emessi › | 3 | e altri', 'Di recente | Ultime foto › | 4 | ',
    ]), JSON.stringify(uno.map(breve)));
    const [segnalazioni, ordini, bolle, fatture, arrivi, sal, foto] = uno;
    registro.controlla('titolo della pagina', piano(await p.$eval('h1', x => x.innerText)) === 'SNZ2.2 - Settimo Torinese', await p.$eval('h1', x => x.innerText));
    registro.controlla('segnalazioni: la più ferma per prima, «tocca a te»', /ferma da 12 giorni/.test(segnalazioni.righe[0].testo) && /Presa da spostare.*ferma da 4 giorni.*tocca a te/.test(segnalazioni.righe[2].testo), JSON.stringify(segnalazioni.righe));
    registro.controlla('ordini: i passati per primi, col fornitore', ordini.righe.map(r => /Passata/.test(r.testo)).join() === 'true,true,false' && ordini.righe[0].testo.includes(`Alfa Laterizi srl · consegna ${detto(12)}`), JSON.stringify(ordini.righe));
    registro.controlla('bolle: dalla più vecchia', bolle.righe[0].testo.includes(detto(20)) && /Arrivata/.test(bolle.righe[0].testo) && /In lavorazione/.test(bolle.righe[1].testo), JSON.stringify(bolle.righe));
    registro.controlla('fatture: le due scadute, anche la divisa; con la copia si apre, senza è testo', /7001/.test(fatture.righe[0].testo) && /7001\.pdf$/.test(fatture.righe[0].href) && fatture.righe[0].scheda === '_blank'
      && /7002.* · senza copia$/.test(fatture.righe[1].testo) && fatture.nota === 'Le fatture si aprono solo dalla rete dell\'ufficio.' && fatture.righe[1].href === '' && fatture.righe.map(r => /scaduta (il|l')/.test(r.testo)).join() === 'true,true,false', JSON.stringify(fatture.righe));
    registro.controlla('arrivi: niente noleggi; con la foto si apre, senza è testo', arrivi.righe[0].href === '#/magazzino/SNZ2.2/bolle?bolla=505' && arrivi.righe[1].href === '' && arrivi.righe[1].testo.endsWith('· senza foto') && !arrivi.righe.some(r => /D-105/.test(r.testo)), JSON.stringify(arrivi.righe));
    registro.controlla('SAL: dal più recente, solo del cantiere', /SAL n\. 1/.test(sal.righe[0].testo) && !sal.righe.some(r => /SAL n\. 5/.test(r.testo)), JSON.stringify(sal.righe));
    registro.controlla('foto: quattro miniature vere', foto.righe.length === 4 && await p.$$eval('.pu-quadro img', x => x.filter(i => i.naturalWidth > 0).length) === 4);
    registro.controlla('«Aggiornato alle HH:MM»', /^Aggiornato alle \d\d:\d\d$/.test(piano(await p.$eval('#pu-piede', x => x.innerText))));

    registro.titolo('2 I collegamenti');
    registro.controlla('i titoli portano al modulo sul cantiere', JSON.stringify(uno.map(b => b.href)) === JSON.stringify(['#/segnalazioni/cantiere?c=SNZ2.2', '#/magazzino/SNZ2.2/ordini', '#/magazzino/SNZ2.2/bolle?giorno=tutte',
      '#/stato-fatture?cantiere=SNZ2.2&stato=Ancora+da+pagare', '#/magazzino/SNZ2.2/arrivato', '#/sal/emessi?cantiere=SNZ2.2', '#/foto/ultime?c=SNZ2.2']), JSON.stringify(uno.map(b => b.href)));
    await p.click('.pu-scatto');
    await p.waitForSelector('.segn-intera', { timeout: 8000 }).catch(() => {});
    registro.controlla('la foto si apre intera', Boolean(await p.$('.segn-intera')));
    await vai(P, bolle.href, '#mg-giorno');
    registro.controlla('bolle: l\'elenco si apre su «Tutte» e la più vecchia c\'è', await p.$eval('#mg-giorno', x => x.value) === 'tutte' && (await p.$eval('#mg-corpo', x => x.innerText)).includes(detto(20).slice(0, 5)));
    await vai(P, fatture.href, '.sf-pc-riga');
    registro.controlla('fatture: cinque, col filtro in vista', (await p.$$('.sf-pc-riga')).length === 5 && await p.$eval('#sf-stato', x => x.value) === 'Ancora da pagare' && await p.$eval('#sf-cantiere', x => x.value) === 'SNZ2.2');
    await vai(P, sal.href, '#sal-filtro-cantiere');
    registro.controlla('SAL: gli emessi del cantiere', await p.$eval('#sal-filtro-cantiere', x => x.value) === 'SNZ2.2');
    for (const [nome, b] of [['segnalazione', segnalazioni], ['ordine', ordini], ['bolla', bolle], ['SAL', sal]]) {
      await vai(P, b.righe[0].href, '#vista :is(h1, h2)');
      registro.controlla(`${nome}: la riga si apre, senza errori`, (await hash(p)) === b.righe[0].href && !/non si trova|non c'è più/i.test(await p.$eval('#vista', x => x.innerText)), await hash(p));
    }

    registro.titolo('3 Un modulo che non risponde');
    for (const [guasto, quale, frase] of [['segnalazioni', 'segnalazioni', 'Le segnalazioni non si leggono adesso.'], ['magazzino/ordini', 'ordini', 'Gli ordini non si leggono adesso.'], ['magazzino/bolle', 'bolle', 'Le bolle non si leggono adesso.'],
      ['stato-fatture', 'fatture', 'Le fatture non si leggono adesso.'], ['magazzino/arrivato', 'arrivato', 'Gli arrivi non si leggono adesso.'], ['sal', 'sal', 'I SAL non si leggono adesso.'], ['foto/elenco', 'foto', 'Le foto non si leggono adesso.']]) {
      stato.guasti = [guasto];
      await vai(P, PAGINA, '.pu-errore');
      const ora = await leggi(p);
      const rotti = ora.filter(b => b.errore);
      registro.controlla(`${quale}: solo il suo riquadro lo dice`, ora.length === 7 && rotti.length === 1 && rotti[0].quale === quale && rotti[0].coda === frase, JSON.stringify(ora.map(breve)));
      stato.guasti = [];
      stato.richieste.length = 0;
      await p.click('.pu-riprova');
      await p.waitForFunction(q => !document.querySelector('.pu-errore') && document.querySelector(`[data-riquadro="${q}"] :is(.pu-riga, .pu-scatto)`), quale, { timeout: 8000 }).catch(() => {});
      const chiesti = [...new Set(stato.richieste.map(r => r.modulo))];
      registro.controlla(`${quale}: «Riprova» rilegge solo quello`, !(await leggi(p)).some(b => b.errore) && chiesti.join() === guasto.split('/')[0], chiesti.join());
    }

    stato.guasti = ['magazzino/bolle'];
    await vai(P, PAGINA, '.pu-errore');
    const senzaBolle = (await leggi(p)).find(b => b.quale === 'arrivato');
    registro.controlla('9 bolle non lette: «Arrivato» resta, e lo dice dove la foto potrebbe esserci', senzaBolle.righe[0].href === '' && senzaBolle.righe[0].testo.endsWith('· foto non lette adesso') && senzaBolle.righe[1].testo.endsWith('· senza foto'), JSON.stringify(senzaBolle.righe));
    stato.guasti = [];
    stato.nonInviati = true;
    await vai(P, PAGINA, PRONTA);
    const fermi = (await leggi(p)).find(b => b.quale === 'sal');
    registro.controlla('9 SAL non ancora inviati: la frase, e il titolo apre «Da fare»', fermi.righe.length === 0 && fermi.coda === 'Ci sono SAL di questo cantiere non ancora inviati.' && fermi.href === '#/sal', JSON.stringify(fermi));
    stato.nonInviati = false;

    registro.titolo('9 Dagli altri moduli alla pagina');
    for (const [persona, hash, sel, opzioni] of [['due', '#/segnalazioni', '.segn-tocca-cantiere h3', telefono(390)], ['due', '#/segnalazioni', '.segn-tocca-cantiere h3', pc(1536)], ['segnalazioni', '#/segnalazioni', '.segn-tocca-cantiere h3', telefono(390)],
      ['due', '#/foto/ultime?c=SNZ2.2', '.segn-dove', telefono(390)], ['foto', '#/foto/ultime?c=SNZ2.2', '.segn-dove', telefono(390)]]) {
      const t = await dispositivo(persona, opzioni);
      await vai(t, hash, sel);
      const m = await t.pagina.evaluate(s => {
        const titolo = [...document.querySelectorAll(s)].find(x => /SNZ2\.2/.test(x.innerText));
        const a = titolo && titolo.querySelector('a');
        const dopo = titolo && titolo.nextElementSibling;
        const riga = dopo && (dopo.querySelector('a, button') || dopo);
        return { testo: titolo ? titolo.innerText.replace(/\s+/g, ' ') : '', href: a ? a.getAttribute('href') : '', alto: a ? Math.round(a.getBoundingClientRect().height) : 0,
          stacco: a && riga ? Math.round(riga.getBoundingClientRect().top - a.getBoundingClientRect().bottom) : 0, scorre: document.documentElement.scrollWidth > innerWidth };
      }, sel);
      const due2 = persona === 'due';
      registro.controlla(`${persona}, ${hash.split('?')[0]} a ${opzioni.viewport.width}: ${due2 ? 'il cantiere apre la pagina' : 'con un modulo solo resta testo'}`, !m.scorre && /SNZ2\.2/.test(m.testo)
        && (due2 ? m.href === PAGINA && m.alto >= 56 && m.stacco >= 8 && /›/.test(m.testo) : m.href === '' && !/›/.test(m.testo)), JSON.stringify(m));
      if (due2) {
        await t.pagina.click(`${sel} a[href="${PAGINA}"]`);
        await t.pagina.waitForSelector(PRONTA, { timeout: 8000 }).catch(() => {});
        registro.controlla('e il tocco la apre', (await dove(t.pagina)) === PAGINA && Boolean(await t.pagina.$(PRONTA)), await dove(t.pagina));
      }
      await t.contesto.close();
    }

    registro.titolo('4 Chi ha meno moduli');
    for (const [persona, attesi, moduli] of [['due', 'segnalazioni,foto', ['segnalazioni', 'foto']], ['cantiere', 'segnalazioni,ordini,bolle,arrivato,foto', ['segnalazioni', 'magazzino', 'foto']]]) {
      const t = await dispositivo(persona, pc(1536));
      stato.richieste.length = 0;
      await vai(t, PAGINA, PRONTA);
      const suoi = (await leggi(t.pagina)).map(b => b.quale).join();
      const altri = stato.richieste.filter(r => !moduli.includes(r.modulo));
      registro.controlla(`${persona}: i suoi riquadri, e nessuna richiesta agli altri`, suoi === attesi && altri.length === 0, `${suoi} · ${JSON.stringify(altri)}`);
    }
    for (const [persona, dove] of [['fatture', /^#\/stato-fatture\?cantiere=SNZ2\.2/], ['sal', /^#\/sal\/emessi\?cantiere=SNZ2\.2/]]) {
      const t = await dispositivo(persona, pc(1536));
      await t.pagina.goto(`${app.indirizzo}/index.html${PAGINA}`);
      await t.pagina.waitForFunction(() => !location.hash.startsWith('#/commessa'), null, { timeout: 8000 }).catch(() => {});
      registro.controlla(`${persona}: con un modulo solo si apre quello, sul cantiere`, dove.test(await hash(t.pagina)), await hash(t.pagina));
      if (persona === 'fatture') {
        await vai(t, '#/stato-fatture?cantiere=SNZ2.2', '.sf-apri-scheda');
        await t.pagina.click('.sf-apri-scheda');
        await t.pagina.waitForSelector('.sf-v-cantiere a', { timeout: 8000 }).catch(() => {});
        const h = await t.pagina.$eval('.sf-v-cantiere a', a => a.getAttribute('href')).catch(() => '');
        registro.controlla('6 con un modulo solo il codice porta dove portava', h.startsWith('#/stato-fatture?cantiere='), h);
      }
    }
    const G = await dispositivo('girati', pc(1536));
    await vai(G, PAGINA, PRONTA);
    const girati = (await leggi(G.pagina)).find(b => b.quale === 'sal') || { righe: [] };
    registro.controlla('chi non supervisiona: si dice che non è girato a lui', girati.righe.length === 0 && girati.coda === 'Nessun SAL emesso di questo cantiere girato a te.' && girati.titolo === 'I tuoi SAL ›', JSON.stringify(girati));
    const N = await dispositivo('niente', pc(1536));
    await N.pagina.goto(`${app.indirizzo}/index.html${PAGINA}`);
    await N.pagina.waitForTimeout(600);
    registro.controlla('nessun modulo: nessun riquadro, e si dice', !(await N.pagina.$(PRONTA)) && /attiv/i.test(await N.pagina.$eval('#vista', x => x.innerText)));
    stato.spenti = ['stato-fatture', 'foto'];
    await vai(P, PAGINA, PRONTA);
    registro.controlla('un modulo spento dal server toglie il suo riquadro', (await leggi(p)).map(b => b.quale).join() === 'segnalazioni,ordini,bolle,arrivato,sal', (await leggi(p)).map(b => b.quale).join());
    stato.spenti = [];

    registro.titolo('5 Casi vuoti');
    for (const h of ['#/commessa/XYZ', '#/commessa/%E0%A4%A', '#/commessa']) {
      await vai(P, h, '[data-caso="cantiere_sconosciuto"]');
      registro.controlla(`${h}: non è nell'elenco`, /Questo cantiere non è nell'elenco\./.test(piano(await p.$eval('#vista', x => x.innerText))) && (await leggi(p)).length === 0);
    }
    await vai(P, '#/commessa/snz2.2', PRONTA);
    registro.controlla('il codice in minuscolo si riconosce', (await leggi(p)).length === 7);
    await vai(P, '#/commessa/TN1', PRONTA);
    const vuoto = (await leggi(p)).map(b => b.coda);
    registro.controlla('cantiere vuoto: una frase per riquadro', JSON.stringify(vuoto) === JSON.stringify(['Nessuna segnalazione aperta.', 'Nessun ordine aperto per questo cantiere.', 'Nessuna bolla da registrare.', 'Nessuna fattura da pagare.',
      'Nessun materiale ancora registrato in questo cantiere.', 'Nessun SAL emesso.', 'Nessuna foto arrivata negli ultimi 7 giorni per questo cantiere.']), JSON.stringify(vuoto));
    // Dal titolo di un riquadro vuoto si arriva a un elenco filtrato su un cantiere senza SAL: il filtro si vede e si toglie.
    await p.click('[data-riquadro="sal"] .pu-capo');
    await p.waitForSelector('#sal-vuoto', { timeout: 8000 }).catch(() => {});
    const scelto = await p.$eval('#sal-filtro-cantiere', x => x.selectedOptions[0].textContent.trim()).catch(() => '');
    registro.controlla('cantiere senza SAL: il menù dice il cantiere scelto', scelto.startsWith('TN1'), scelto);
    await p.selectOption('#sal-filtro-cantiere', '').catch(() => {});
    await p.waitForSelector('a[href^="#/sal/emesso?id="]', { timeout: 3000 }).catch(() => {});
    registro.controlla('e scegliendo «Tutti» i SAL tornano', Boolean(await p.$('a[href^="#/sal/emesso?id="]')) && !(await hash(p)).includes('cantiere'), await hash(p));
    await vai(P, '#/commessa/MAR', PRONTA);
    registro.controlla('solo noleggi: si dice', /finora solo trasporti, lavorazioni o noleggi/.test((await leggi(p)).find(b => b.quale === 'arrivato').coda));

    registro.titolo('6 Dal codice alla pagina');
    await vai(P, '#/stato-fatture?cantiere=SNZ2.2', '.sf-apri-scheda');
    await p.click('.sf-apri-scheda');
    await p.waitForSelector('.sf-v-cantiere a', { timeout: 8000 }).catch(() => {});
    registro.controlla('dalla scheda della fattura il codice porta alla pagina', /^#\/commessa\//.test(await p.$eval('.sf-v-cantiere a', a => a.getAttribute('href')).catch(() => '')));
    await p.click('.sf-v-cantiere a').catch(() => {});
    await p.waitForSelector(PRONTA, { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(600);
    registro.controlla('il clic la apre, con «Indietro»', /^#\/commessa\//.test(await hash(p)) && /Indietro/.test(await p.$eval('#vista', x => x.innerText)));

    registro.titolo('7 Una risposta in ritardo');
    let libera;
    stato.ferme = new Promise(r => { libera = r; });
    await p.goto(`${app.indirizzo}/index.html${PAGINA}`);
    await p.reload();
    await p.waitForSelector(PRONTA);
    await p.evaluate(() => { location.hash = '#/home'; });
    await p.waitForTimeout(300);
    libera();
    stato.ferme = null;
    await p.waitForTimeout(700);
    registro.controlla('non disegna sulla pagina dopo', !(await p.$('.pu-riquadro')) && !(await p.$('.pu-testa')));

    registro.titolo('8 Misure');
    for (const [nome, opzioni] of [['360', telefono(360, 800)], ['390', telefono(390)], ['1024', pc(1024)], ['1536', pc(1536)], ['1920', pc(1920)]]) {
      for (const tema of ['chiaro', 'scuro']) {
        const t = await dispositivo('tutto', opzioni, tema);
        stato.guasti = ['sal'];
        await vai(t, PAGINA, '.pu-riga');
        const m = await t.pagina.evaluate(() => {
          const colonne = s => getComputedStyle(document.querySelector(s)).gridTemplateColumns.split(' ').length;
          const largo = [...document.querySelectorAll('#vista *')].filter(x => { const r = x.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).length;
          const griglia = document.querySelector('.pu-larga').parentElement.getBoundingClientRect().width;
          return {
            griglia: colonne('.pu-griglia'), foto: colonne('.pu-foto'), largo, scorre: document.documentElement.scrollWidth > innerWidth,
            allineati: new Set([...document.querySelectorAll('.pu-testa h1, .pu-parte-titolo')].map(x => Math.round(x.getBoundingClientRect().left + parseFloat(getComputedStyle(x).paddingLeft)))).size === 1,
            fotoLarghe: Math.abs(document.querySelector('.pu-larga').getBoundingClientRect().width - griglia) < 2,
            minimo: Math.min(...[...document.querySelectorAll('a.pu-capo, a.pu-riga, .pu-riprova, .pu-scatto')].map(x => Math.round(x.getBoundingClientRect().height))),
          };
        });
        const c = await t.pagina.evaluate(SCANSIONE_TESTI);
        const tocca = nome.length === 3;
        const linee = await t.pagina.evaluate(SCANSIONE_RIGHE);
        // Fino a cinque: qui la riga porta il fornitore, e con l'anno nelle date vanno a capo sia il titolo sia la riga grigia.
        const lunghe = linee.filter(r => (tocca && r.linee > 4) || r.appesi || r.storta || !r.codaIntera);
        registro.controlla(`${nome} ${tema}: ${tocca ? 'al più 4 linee, ' : ''}nessun «·» in fondo, code intere, pillola sola a sinistra`, linee.length > 0 && lunghe.length === 0, JSON.stringify(lunghe));
        if (tocca || nome === '1024') {
          const fianco = linee.filter(r => ['segnalazioni', 'bolle', ...(tocca ? [] : ['fatture'])].includes(r.riquadro) && r.sotto === false);
          registro.controlla(`${nome} ${tema}: le pillole tutte sotto il titolo`, fianco.length === 0, JSON.stringify(fianco));
        }
        registro.controlla(`${nome} ${tema}: niente di lato, colonne e altezze`, m.largo === 0 && !m.scorre && m.allineati && m.fotoLarghe && m.griglia === (tocca ? 1 : 2) && m.foto === (tocca ? 2 : 4) && (!tocca || m.minimo >= 56), JSON.stringify(m));
        registro.controlla(`${nome} ${tema}: contrasti e corpi`, c.guasti.length === 0 && c.piccoli.length === 0, JSON.stringify([c.guasti, c.piccoli]));
        stato.guasti = [];
        await t.contesto.close();
      }
    }
    registro.controlla('nessun errore in console', errori.length === 0, errori.slice(0, 5).join(' | '));
    for (const t of aperti) await t.contesto.close().catch(() => {});
  },
};
