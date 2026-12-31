// Collaudo 175 — La pagina «Fornitore» (0.83.0). Fonte: ok di Francesco del 30/12/2026 e tavole del Designer.
// Banco e dati inventati: banco-fornitore.js. Righe e testi: funzioni/collaudi/pagina-fornitore.test.js.
//
// PREVISIONE, scritta prima di girarlo:
//   1  con tutti i moduli: quattro riquadri nell'ordine Ordini aperti · 5, Arrivato, Fatture da pagare · 12, SAL
//      emessi; tre righe ciascuno (SAL nessuna) e «e altri 2», «e altre 4», «e altre 9»; nome, «P. IVA 00000000001» e
//      il collegamento all'altra partita IVA; nell'indirizzo, in localStorage e nelle richieste la partita IVA non c'è;
//      il nome uguale con un altro numero non compare; le righe con foto o copia si aprono, le altre sono testo;
//   2  ogni collegamento della pagina apre ciò che dice; i titoli aprono il modulo già filtrato (5 ordini, 7 bolle,
//      12 fatture); «Ancora da pagare» si vede nel menù; una fattura su due cantieri si trova sotto MAR;
//   3  un modulo che non risponde: solo il suo riquadro lo dice, «Riprova» lo rimette a posto senza toccare gli altri;
//   4  chi ha un modulo solo: solo i suoi riquadri; nessuna richiesta agli altri moduli; chi non ne ha nessuno
//      trova «modulo non attivo»;
//   5  numero fuori anagrafica o scritto male: «Questo fornitore non è nell'anagrafica.»; fornitore vuoto: le quattro
//      frasi; solo noleggi: la sua frase; anagrafica giù: ordini e arrivi ci sono, le fatture dicono che non si leggono;
//   6  funzioni di prima: nessun riquadro mostra righe di altri, ognuno dice che non si legge;
//   7  SAL collegati: due SAL, il titolo porta agli emessi filtrati (due righe); chi non supervisiona, e non ha niente
//      di girato, legge «Nessun SAL emesso di questo fornitore girato a te.» e mai «Nessun SAL emesso.»;
//   8  dal nome: con due moduli porta alla pagina da Magazzino e Stato fatture, con uno solo resta com'era; «Indietro»
//      c'è e porta alla Home;
//   9  a 360, 390, 1024, 1536 e 1920, chiaro e scuro: niente di lato, contrasti ≥ 4,5, testi ≥ 14 px, comandi alti
//      almeno 56 dove si tocca; una colonna al telefono, due da PC; una risposta che arriva dopo il cambio di pagina non
//      disegna; nessun errore in console oltre ai 4xx/5xx voluti;
//   10 (0.85.0) una riga che non si apre dice perché, anche se le bolle non si leggono; «Aggiornato alle» solo con dati
//      del fornitore; quanti in testa a ordini e arrivi; dallo Stato fatture «Indietro» riporta qui e le scadute sono
//      prime; un ordine al telefono sta in 4 linee, nessun «·» in fondo, a 1024 le pillole delle fatture tutte sotto.
const { creaBancoFornitore, pc, telefono, detto } = require('./banco-fornitore');
const { SCANSIONE_TESTI, SCANSIONE_RIGHE } = require('./scansioni');

const piano = t => String(t || '').replace(/[\s\u00a0]+/g, ' ').trim();

module.exports = {
  nome: 'Pagina «Fornitore»',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const banco = await creaBancoFornitore({ browser, indirizzo: app.indirizzo, flow, aiuto });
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
    const PAGINA = '#/fornitore/41';
    const PRONTA = '.pu-riquadro';
    const leggi = p => p.evaluate(() => [...document.querySelectorAll('.pu-riquadro[data-riquadro]')].map(b => ({
      quale: b.dataset.riquadro,
      titolo: b.querySelector('h2').innerText,
      href: b.querySelector('.pu-capo').getAttribute('href') || '',
      righe: [...b.querySelectorAll('.pu-riga')].map(r => ({ testo: r.innerText, href: r.getAttribute('href') || '', scheda: r.getAttribute('target') || '' })),
      coda: (b.querySelector('.pu-altri, .pu-vuoto, .pu-errore span') || { innerText: '' }).innerText,
      nota: (b.querySelector('.pu-nota') || { innerText: '' }).innerText,
      errore: Boolean(b.querySelector('.pu-errore')),
    }))).then(x => x.map(b => ({ ...b, titolo: piano(b.titolo), coda: piano(b.coda), righe: b.righe.map(r => ({ ...r, testo: piano(r.testo) })) })));
    const breve = b => `${b.titolo} | ${b.righe.length} | ${b.coda}`;

    const P = await dispositivo('tutto', pc(1536));
    const p = P.pagina;

    registro.titolo('1 Quattro riquadri');
    stato.richieste.length = 0;
    await vai(P, PAGINA, PRONTA);
    const uno = await leggi(p);
    registro.controlla('riquadri, conteggi e code', JSON.stringify(uno.map(breve)) === JSON.stringify([
      'Ordini aperti · 5 › | 3 | e altri 2, senza consegna prevista', 'Arrivato › | 3 | e altre 4', 'Fatture da pagare · 12 › | 3 | e altre 9', 'SAL emessi | 0 | I SAL non si leggono ancora per fornitore: apri tutti i SAL ›',
    ]), JSON.stringify(uno.map(breve)));
    registro.controlla('SAL non collegati: il titolo è testo, «apri tutti i SAL ›» porta agli emessi senza filtro', uno[3].href === '' && await p.$$eval('[data-riquadro="sal"] a', x => x.map(a => `${a.innerText.replace(/\s+/g, ' ')} ${a.getAttribute('href')}`).join()) === 'apri tutti i SAL › #/sal/emessi');
    const [ordini, arrivi, fatture] = uno;
    registro.controlla('primo ordine: quello passato, col primo articolo', /^Ordine (del |dell')\S+ · n\. \S+ Passata Lastra in cartongesso idrorepellente, sp\. 13 mm, e altri 2 SNZ2\.2 · consegna /.test(ordini.righe[0].testo) && ordini.righe[0].testo.includes(detto('2026-12-02')) && ordini.righe[0].testo.endsWith(`consegna ${detto('2026-12-18')} ›`), ordini.righe[0].testo);
    registro.controlla('arrivi: 1204 e 1190 si aprono sulla foto, 1183 è testo; il trasporto non si conta', /60 sacchi, e un altro materiale/.test(arrivi.righe[0].testo) && arrivi.righe.map(r => r.href).join() === '#/magazzino/SNZ2.2/bolle?bolla=501,#/magazzino/MAR/bolle?bolla=502,' && /SNZ2\.2, MAR · arrivata (il |l')/.test(arrivi.righe[1].testo) && arrivi.righe[1].testo.includes(detto('2026-12-15')) && arrivi.righe[2].testo.endsWith('· foto non trovata'), JSON.stringify(arrivi.righe));
    registro.controlla('fatture: le scadute per prime, la copia in un\'altra scheda, senza copia testo', /^Fattura n\. 7001 Scaduta, autorizzata .* · senza copia$/.test(fatture.righe[0].testo) && fatture.righe[0].href === ''
      && /^Fattura n\. 7003 Scaduta .*scaduta (il |l')/.test(fatture.righe[1].testo) && fatture.righe[1].testo.includes(detto('2026-11-30')) && fatture.nota === 'Le fatture si aprono solo dalla rete dell\'ufficio.' && /7003\.pdf$/.test(fatture.righe[1].href) && fatture.righe[1].scheda === '_blank' && !/scaduta/.test(fatture.righe[2].testo), JSON.stringify(fatture.righe));
    const testa = piano(await p.$eval('#pu-testa', x => x.innerText));
    registro.controlla('nome, partita IVA e stesso gruppo', testa === 'Alfa Laterizi srl P. IVA 00000000001 Stesso gruppo, altra partita IVA: Alfa Austria GmbH ›', testa);
    registro.controlla('l\'altra partita IVA porta alla sua pagina', await p.$eval('.pu-gemella a', a => a.getAttribute('href')) === '#/fornitore/45');
    const fuori = await p.evaluate(() => location.href + JSON.stringify({ ...localStorage }));
    registro.controlla('la partita IVA non sta nell\'indirizzo, nel dispositivo né nelle richieste', !/00000000001/.test(fuori) && !/00000000001/.test(JSON.stringify(stato.richieste)));
    registro.controlla('«Aggiornato alle HH:MM»', /^Aggiornato alle \d\d:\d\d$/.test(piano(await p.$eval('#pu-piede', x => x.innerText))));

    registro.titolo('2 I collegamenti');
    for (const r of [...ordini.righe, ...arrivi.righe].filter(x => x.href)) {
      await vai(P, r.href, 'tr.mg-aperta');
      const numero = (/n\. (\S+)/.exec(r.testo) || [])[1];
      const riga = piano(await p.$eval('tr.mg-aperta', x => x.innerText));
      registro.controlla(`${numero}: si apre lui`, riga.includes(numero.replace(/^ORD/, '')) || riga.includes(numero), riga);
    }
    await vai(P, ordini.href, '#mg-corpo .pu-riga');
    registro.controlla('«Ordini aperti» in tutti i cantieri: cinque', (await p.$$('#mg-corpo .pu-riga')).length === 5 && piano(await p.$eval('.pu-di-chi', x => x.innerText)) === 'Alfa Laterizi srl · 5 ordini aperti' && await p.$eval('#mg-cantiere', x => x.selectedOptions[0].textContent) === 'Tutti i cantieri');
    await vai(P, arrivi.href, '#mg-corpo .pu-riga');
    registro.controlla('«Arrivato» in tutti i cantieri: sette bolle', (await p.$$('#mg-corpo .pu-riga')).length === 7 && piano(await p.$eval('.pu-di-chi', x => x.innerText)) === 'Alfa Laterizi srl · 7 bolle');
    await p.selectOption('#mg-cantiere', 'MNG');
    await p.waitForSelector('tr.mg-tr-fornitore.mg-aperta', { timeout: 8000 }).catch(() => {});
    registro.controlla('scelto un cantiere, si resta sul fornitore', (await p.evaluate(() => location.hash)) === '#/magazzino/MNG/fornitori?fornitore=41' && Boolean(await p.$('tr.mg-tr-fornitore.mg-aperta')));
    await vai(P, fatture.href, '.sf-pc-riga');
    const ricerca = await p.evaluate(() => ({ righe: document.querySelectorAll('.sf-pc-riga').length, stato: document.querySelector('#sf-stato').value, nome: document.querySelector('#sf-fornitore').value, nota: Boolean(document.querySelector('#sf-principale:not(.nascosto)')) }));
    registro.controlla('«Fatture da pagare»: dodici, col filtro in vista', ricerca.righe === 12 && ricerca.stato === 'Ancora da pagare' && ricerca.nome === 'Alfa Laterizi srl' && !ricerca.nota, JSON.stringify(ricerca));
    const prime = await p.$$eval('.sf-pc-riga', x => x.slice(0, 3).map(r => r.innerText));
    registro.controlla('10 le scadute per prime, dalla più vecchia', /7001/.test(prime[0]) && /7003/.test(prime[1]) && !/Scaduta/.test(prime[2]), JSON.stringify(prime));
    registro.controlla('10 «Indietro» riporta al fornitore', await p.$eval('#indietro', a => a.getAttribute('href')).catch(() => '') === PAGINA);
    await p.selectOption('#sf-cantiere', 'MAR');
    await p.click('#sf-cerca');
    await p.waitForFunction(() => document.querySelectorAll('.sf-pc-riga').length === 2, null, { timeout: 8000 }).catch(() => {});
    const mar = piano(await p.$eval('#sf-elenco', x => x.innerText));
    registro.controlla('sotto MAR anche la fattura divisa, sempre del fornitore', /7003/.test(mar) && /7018/.test(mar) && /idFornitore=41/.test(await p.evaluate(() => location.hash)), mar);
    await p.fill('#sf-fornitore', 'Alfa Later');
    await p.click('#sf-cerca');
    await p.waitForTimeout(500);
    registro.controlla('scritto un altro testo, si cerca il testo', !/idFornitore/.test(await p.evaluate(() => location.hash)));
    await vai(P, '#/stato-fatture?cantiere=MAR', '.sf-pc-riga');
    registro.controlla('solo il cantiere: la lista guarda il principale, e lo si legge', Boolean(await p.$('#sf-principale:not(.nascosto)')) && (await p.$$('.sf-pc-riga')).length === 1);

    registro.titolo('3 Un modulo che non risponde');
    stato.guasti = ['stato-fatture'];
    await vai(P, PAGINA, '.pu-errore');
    const tre = await leggi(p);
    registro.controlla('solo le fatture dicono che non si leggono', tre.map(b => b.errore).join() === 'false,false,true,false' && tre[2].coda === 'Le fatture non si leggono adesso.' && tre[0].righe.length === 3, JSON.stringify(tre.map(breve)));
    stato.guasti = [];
    stato.richieste.length = 0;
    await p.click('.pu-riprova');
    await p.waitForFunction(() => !document.querySelector('.pu-errore') && document.querySelectorAll('[data-riquadro="fatture"] .pu-riga').length === 3, null, { timeout: 8000 }).catch(() => {});
    registro.controlla('«Riprova» rilegge solo quelle', (await leggi(p))[2].righe.length === 3 && stato.richieste.every(r => r.modulo === 'stato-fatture'), JSON.stringify(stato.richieste));

    stato.guasti = ['magazzino/bolle'];
    await vai(P, PAGINA, PRONTA);
    const senzaBolle = (await leggi(p))[1];
    registro.controlla('10 bolle non lette: gli arrivi restano, senza collegamento, e lo dicono', senzaBolle.righe.length === 3 && senzaBolle.righe.every(r => r.href === '' && r.testo.endsWith('· foto non lette adesso')), JSON.stringify(senzaBolle.righe));
    stato.guasti = ['magazzino', 'stato-fatture'];
    await vai(P, PAGINA, '.pu-errore');
    registro.controlla('10 niente del fornitore si legge: nessun «Aggiornato alle»', piano(await p.$eval('#pu-piede', x => x.innerText)) === '' && (await leggi(p)).map(b => b.errore).join() === 'true,true,true,false', await p.$eval('#pu-piede', x => x.innerText));
    stato.guasti = [];

    registro.titolo('4 Chi ha meno moduli');
    for (const [persona, attesi, moduli] of [['fatture', 'fatture', ['stato-fatture']], ['magazzino', 'ordini,arrivato', ['magazzino']], ['due', 'ordini,arrivato,fatture', ['magazzino', 'stato-fatture']]]) {
      const t = await dispositivo(persona, pc(1536));
      stato.richieste.length = 0;
      await vai(t, PAGINA, PRONTA);
      const suoi = (await leggi(t.pagina)).map(b => b.quale).join();
      const chieste = [...new Set(stato.richieste.map(r => r.modulo))];
      registro.controlla(`${persona}: i suoi riquadri, e nessuna richiesta agli altri`, suoi === attesi && chieste.every(m => moduli.includes(m)), `${suoi} · ${chieste}`);
      registro.controlla(`${persona}: una colonna sola solo con un riquadro`, (await t.pagina.$eval('#vista', x => x.classList.contains('pu-sola'))) === (persona === 'fatture'));
      if (persona === 'magazzino') {
        await vai(t, '#/magazzino/MNG/arrivato', '.mg-vai-fornitore');
        registro.controlla('8 col solo Magazzino il nome porta dove portava', await t.pagina.$eval('.mg-vai-fornitore', a => a.getAttribute('href')) === '#/magazzino/MNG/fornitori?fornitore=41');
      }
    }
    const N = await dispositivo('niente', pc(1536));
    await N.pagina.goto(`${app.indirizzo}/index.html${PAGINA}`);
    await N.pagina.waitForTimeout(600);
    registro.controlla('nessun modulo: nessun riquadro, e si dice', !(await N.pagina.$('.pu-riquadro')) && /attiv/i.test(await N.pagina.$eval('#vista', x => x.innerText)));

    registro.titolo('5 Casi vuoti');
    for (const h of ['#/fornitore/999', '#/fornitore/abc', '#/fornitore']) {
      await vai(P, h, '[data-caso="fornitore_sconosciuto"]');
      registro.controlla(`${h}: non è nell'anagrafica`, /Questo fornitore non è nell'anagrafica: avvisa Francesco\./.test(piano(await p.$eval('#vista', x => x.innerText))) && (await leggi(p)).length === 0);
    }
    await vai(P, '#/fornitore/42', PRONTA);
    const vuoto = (await leggi(p)).map(b => b.coda);
    registro.controlla('niente di aperto: una frase per riquadro', JSON.stringify(vuoto) === JSON.stringify(['Nessun ordine aperto con questo fornitore.', 'Non risulta arrivato niente da questo fornitore.', 'Nessuna fattura da pagare.', 'I SAL non si leggono ancora per fornitore: apri tutti i SAL ›']), JSON.stringify(vuoto));
    const V = await dispositivo('tutto', telefono(390));
    await vai(V, '#/fornitore/42', PRONTA);
    const alTelefono = (await leggi(V.pagina)).find(b => b.quale === 'fatture').coda;
    registro.controlla('al telefono, dove quelle tutte UFF non si vedono: «di cantiere»', alTelefono === 'Nessuna fattura di cantiere da pagare.', alTelefono);
    await vai(P, '#/fornitore/43', PRONTA);
    registro.controlla('solo noleggi: si dice', (await leggi(p))[1].coda === 'Nessun materiale: solo trasporti, lavorazioni o noleggi.', JSON.stringify((await leggi(p))[1]));
    stato.senzaAnagrafica = true;
    await vai(P, PAGINA, '.pu-errore');
    const giu = await leggi(p);
    registro.controlla('anagrafica giù: ordini e arrivi ci sono, le fatture no', giu[0].righe.length === 3 && giu[1].righe.length === 3 && giu[2].errore && giu[2].righe.length === 0, JSON.stringify(giu.map(breve)));
    registro.controlla('anagrafica giù: il titolo non resta vuoto', piano(await p.$eval('#pu-testa h1', x => x.innerText)).length > 0);
    stato.senzaAnagrafica = false;

    registro.titolo('6 Funzioni di prima');
    stato.prima = true;
    await vai(P, PAGINA, '.pu-errore');
    const prima = await leggi(p);
    registro.controlla('nessuna riga di altri fornitori', prima.slice(0, 3).every(b => b.errore && b.righe.length === 0), JSON.stringify(prima.map(breve)));
    stato.prima = false;

    registro.titolo('7 SAL collegati');
    stato.salCollegati = true;
    await vai(P, PAGINA, PRONTA);
    const sal = (await leggi(p))[3];
    registro.controlla('due SAL, dal più recente', sal.righe.length === 2 && /^SAL n\. 4 SNZ2\.2 · emesso (il |l')/.test(sal.righe[0].testo) && sal.righe[0].testo.includes(detto('2026-12-05')) && sal.nota === 'Alcuni SAL non hanno ancora il fornitore.' && sal.href === '#/sal/emessi?idFornitore=41', JSON.stringify(sal));
    await p.goto(`${app.indirizzo}/index.html${sal.href}`);
    await p.reload();
    await p.waitForSelector('#sal-filtro-fornitore');
    const emessi = await p.evaluate(() => ({ vie: [...new Set([...document.querySelectorAll('#vista a[href*="emesso?id="]')].map(a => a.getAttribute('href')))].length, scelto: document.querySelector('#sal-filtro-fornitore').value }));
    registro.controlla('gli emessi sono i suoi due', emessi.vie === 2 && emessi.scelto === '#41', JSON.stringify(emessi));
    const L = await dispositivo('sal', pc(1536));
    await vai(L, PAGINA, PRONTA);
    const suoiSal = (await leggi(L.pagina)).find(b => b.quale === 'sal');
    registro.controlla('chi non supervisiona: si dice che non è girato a lui', suoiSal.righe.length === 0 && suoiSal.coda === 'Nessun SAL emesso di questo fornitore girato a te.', JSON.stringify(suoiSal));
    stato.salCollegati = false;

    registro.titolo('8 Dal nome alla pagina');
    await vai(P, '#/magazzino/MNG/arrivato', '.mg-vai-fornitore');
    registro.controlla('Magazzino: il nome porta alla pagina', await p.$eval('.mg-vai-fornitore', a => a.getAttribute('href')) === PAGINA);
    await vai(P, '#/stato-fatture?cantiere=MAR', '.sf-pc-riga');
    registro.controlla('Stato fatture: il nome porta alla pagina', await p.$eval('.sf-pc-riga .sf-fornitore-testo a', a => a.getAttribute('href')) === PAGINA);
    await p.click('.sf-pc-riga .sf-fornitore-testo a');
    await p.waitForSelector('.pu-riquadro', { timeout: 8000 });
    await p.waitForTimeout(600);
    registro.controlla('il clic la apre, con «Indietro»', (await p.evaluate(() => location.hash)) === PAGINA && /Indietro/.test(await p.$eval('#vista', x => x.innerText)));

    // Una risposta che arriva quando la pagina è già un'altra.
    let libera;
    stato.ferme = new Promise(r => { libera = r; });
    await p.goto(`${app.indirizzo}/index.html${PAGINA}`);
    await p.reload();
    await p.waitForSelector('.pu-riquadro');
    await p.evaluate(() => { location.hash = '#/home'; });
    await p.waitForTimeout(300);
    libera();
    stato.ferme = null;
    await p.waitForTimeout(700);
    registro.controlla('una risposta in ritardo non disegna sulla pagina dopo', !(await p.$('.pu-riquadro')) && !(await p.$('.pu-testa')));

    registro.titolo('9 Misure');
    for (const [nome, opzioni] of [['360', telefono(360, 800)], ['390', telefono(390)], ['1024', pc(1024)], ['1536', pc(1536)], ['1920', pc(1920)]]) {
      for (const tema of ['chiaro', 'scuro']) {
        const t = await dispositivo('tutto', opzioni, tema);
        stato.guasti = ['sal'];
        for (const h of [PAGINA, '#/magazzino/tutti/ordini?fornitore=41']) {
          await vai(t, h, '.pu-riga');
          const m = await t.pagina.evaluate(() => {
            const colonne = document.querySelector('.pu-griglia') ? getComputedStyle(document.querySelector('.pu-griglia')).gridTemplateColumns.split(' ').length : 0;
            const largo = [...document.querySelectorAll('#vista *')].filter(x => { const r = x.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).length;
            const bassi = [...document.querySelectorAll('a.pu-capo, a.pu-riga, .pu-riprova, .pu-gemella a, .pu-porta')].map(x => Math.round(x.getBoundingClientRect().height));
            return { colonne, largo, scorre: document.documentElement.scrollWidth > innerWidth, minimo: Math.min(...bassi), alta: Math.max(...[...document.querySelectorAll('.pu-riga')].map(x => Math.round(x.getBoundingClientRect().height))) };
          });
          const c = await t.pagina.evaluate(SCANSIONE_TESTI);
          const tocca = nome.length === 3;
          const linee = await t.pagina.evaluate(SCANSIONE_RIGHE);
          const lunghe = linee.filter(r => (tocca && r.linee > 4) || r.appesi || r.storta || r.scesa || !r.codaIntera);
          registro.controlla(`${nome} ${tema} ${h.split('/')[1]}: ${tocca ? 'al più 4 linee, ' : ''}nessun «·» in fondo, code intere, pillola sola a sinistra`, linee.length > 0 && lunghe.length === 0, JSON.stringify(lunghe));
          if (nome === '1024' && h === PAGINA) {
            const pillole = linee.filter(r => r.riquadro === 'fatture').map(r => r.sotto);
            registro.controlla(`1024 ${tema}: le pillole delle fatture tutte sotto il titolo`, pillole.join() === 'true,true,true', pillole.join());
          }
          registro.controlla(`${nome} ${tema} ${h.split('/')[1]}: niente di lato, colonne e altezze`, m.largo === 0 && !m.scorre && (h !== PAGINA || m.colonne === (tocca ? 1 : 2)) && (!tocca || m.minimo >= 56), JSON.stringify(m));
          registro.controlla(`${nome} ${tema} ${h.split('/')[1]}: contrasti e corpi`, c.guasti.length === 0 && c.piccoli.length === 0, JSON.stringify([c.guasti, c.piccoli]));
        }
        stato.guasti = [];
        await t.contesto.close();
      }
    }
    registro.controlla('nessun errore in console', errori.length === 0, errori.slice(0, 5).join(' | '));
    for (const t of aperti) await t.contesto.close().catch(() => {});
  },
};
