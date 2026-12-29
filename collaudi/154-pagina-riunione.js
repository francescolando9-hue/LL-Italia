// Collaudo 154 — la pagina «Riunione»: «Da vedere», «Viste», la foto intera, «Vista» e «Annulla».
// DATI INVENTATI; funzioni vere sul banco di banco-riunione.js.
//
// PREVISIONE, scritta prima di girarlo (sul codice di prima la rotta non c'è: tutti i casi
// falliscono). Cinque foto segnate: 3 di MNG, 2 di SNZ2.2 di cui 1 mai arrivata.
//   1  la voce «Riunione» sta subito dopo «Foto cantiere», numero 5, al telefono la tessera col 5;
//      il dispositivo «Riunione» ce l'ha anche senza il modulo Foto; chi non ha Foto no, e sulla
//      pagina legge «non attivo»;
//   2  «Da vedere · 5»: 2 gruppi (3 foto e 2 foto) nell'ordine del più nuovo, 4 miniature, le parole
//      della foto; la non arrivata lo dice, non si apre, e solo chi ha Foto può toglierla: 1 richiesta,
//      poi il numero è 4;
//   3  foto intera «1 di 4»; «Vista» passa alla dopo («1 di 3») con la riga e «Annulla», che la
//      riporta al suo posto («1 di 4») e nel database è di nuovo da vedere;
//   4  «Vista» con un 500: la frase, 0 tentativi da sola in 3 secondi e al ritorno della rete; al
//      tocco dopo una risposta persa vale come riuscita; già vista da un'altra persona: si dice chi e
//      quando, «Avanti»;
//   5  dopo l'ultima si torna all'elenco con la riga in testa; tutte viste: «Nessuna foto da vedere» e
//      nessun numero nella barra, e «Da vedere» al centro del suo pulsante;
//   6  «Viste»: 1 gruppo col giorno per esteso, «vista alle …»; intera «vista da Riunione oggi alle …»;
//      «Rimetti fra le da vedere»: 1 richiesta, e in «Da vedere» torna il numero 1;
//   7  il cantiere: chiesto al server, resta passando alle «Viste»;
//   8  134 foto: 120 a video, «Ne vedi 120 di 134, le più nuove.», numero 134; coi totali della funzione
//      di prima (120) la frase senza «di»;
//   9  la raccolta non risponde: «Foto non caricata», l'avviso col numero, «Riprova» le riporta; lo
//      stesso con 1 miniatura che non passa;
//  10  a 390 niente scorrimento di lato, comandi alti almeno 56; nessun errore in console.
const { creaBanco } = require('./banco-riunione');

const PC = { viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch: false };

module.exports = {
  nome: 'Pagina «Riunione»: da vedere, viste, foto intera, «Vista» e «Annulla»',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const banco = await creaBanco({ browser, app, flow });
    const a = banco.segnata({ riga: 'Diametro diverso dal progetto?', da: 'Persona Uno', minutiFa: 3, Unita: '3B', Piano: 'P3' });
    const b = banco.segnata({ riga: 'Manca lo spazio per lo sportello', da: 'Persona Uno', minutiFa: 6 });
    const c = banco.segnata({ da: 'Persona Due', minutiFa: 9 });
    const d = banco.segnata({ commessa: 'SNZ2.2', riga: 'Guaina bucata', da: 'Persona Due', minutiFa: 12 });
    const e = banco.segnata({ commessa: 'SNZ2.2', riga: 'Attraversamento da chiudere', da: 'Persona Uno', minutiFa: 15, arrivata: false });
    const riga = id => banco.archivio.righe.find(r => r.IdFoto === id);

    const sala = await banco.telefono('Riunione', PC);
    const uno = await banco.telefono('Persona Uno', PC);
    const s = sala.pagina;
    const testo = (p, sel) => p.$eval(sel, x => x.innerText.replace(/\s+/g, ' ').trim()).catch(() => '');
    const attendi = (p, funzione, cosa, argomento) => aiuto.attendi(p, funzione, cosa, 20000, argomento).then(() => true, () => false);
    const carte = p => p.$$eval('.riu-foto', x => x.map(f => f.dataset.id));
    const posizione = () => s.$eval('#intera-posizione', x => x.textContent);
    const fascia = () => testo(s, '.riu-fascia');
    const pronta = p => attendi(p, () => document.querySelectorAll('.riu-foto').length > 0 && ![...document.querySelectorAll('.riu-quadro')].some(q => q.textContent === '…'), 'miniature lette');
    const fotoAperta = () => attendi(s, () => Boolean(document.querySelector('.segn-intera-foto')), 'foto intera');
    const chiuso = () => attendi(s, () => !document.querySelector('.segn-intera'), 'visore chiuso');

    // --- 1 ------------------------------------------------------------------------------------
    registro.titolo('1 · Dove si trova');
    const voci = p => p.$$eval('#barra-moduli .voce-moduli', x => x.map(v => v.innerText.replace(/\s+/g, ' ').trim()));
    const conVoce = p => attendi(p, () => [...document.querySelectorAll('#barra-moduli .voce-moduli')].some(v => /Riunione\s*5/.test(v.innerText)), 'voce col numero');
    await banco.vai(uno, '#/home', '#barra-moduli .voce-moduli');
    await conVoce(uno.pagina);
    const vociUno = await voci(uno.pagina);
    registro.controlla('«Riunione» subito dopo «Foto cantiere», con 5', vociUno.findIndex(v => /Riunione 5/.test(v)) === vociUno.findIndex(v => /Foto cantiere/.test(v)) + 1 && vociUno.some(v => /Riunione 5/.test(v)), vociUno.join(' | '));
    await banco.vai(sala, '#/home', '#barra-moduli .voce-moduli');
    registro.controlla('anche il dispositivo «Riunione»', await conVoce(s), (await voci(s)).join(' | '));
    const senza = await banco.telefono('Senza Foto');
    await banco.vai(senza, '#/riunione', '#modulo-non-attivo');
    await senza.pagina.waitForTimeout(1800);
    registro.controlla('chi non ha Foto non la vede, e la pagina dice che non è attiva', !(await senza.pagina.$$eval('#barra-moduli .voce-moduli', x => x.map(v => v.textContent).join())).includes('Riunione')
      && /Questo modulo non è attivo per te/.test(await testo(senza.pagina, '#modulo-non-attivo')));
    const telefono = await banco.telefono('Persona Due');
    await banco.vai(telefono, '#/home', '.tessera');
    const tessera = await attendi(telefono.pagina, () => { const x = document.querySelector('.tessera[href="#/riunione"]'); return x && /5/.test(x.innerText); }, 'tessera col numero');
    registro.controlla('al telefono la tessera, col 5', tessera, await testo(telefono.pagina, '.tessera[href="#/riunione"]'));

    // --- 2 ------------------------------------------------------------------------------------
    registro.titolo('2 · «Da vedere»');
    await banco.vai(sala, '#/riunione', '.riu-foto');
    await pronta(s);
    registro.controlla('«Da vedere · 5», scelta', (await testo(s, '.segmenti [aria-current="page"]')) === 'Da vedere · 5', await testo(s, '.segmenti'));
    const gruppi = await s.$$eval('.riu-gruppo > h2', x => x.map(h => h.innerText.replace(/\s+/g, ' ').trim()));
    registro.controlla('2 gruppi, MNG con 3 foto e SNZ2.2 con 2', gruppi.length === 2 && /^MNG .*3 foto$/.test(gruppi[0]) && /^SNZ2\.2 .*2 foto$/.test(gruppi[1]), gruppi.join(' | '));
    registro.controlla('nell’ordine del più nuovo', (await carte(s)).join() === [a, b, c, d, e].join());
    registro.controlla('4 miniature', (await s.$$('.riu-quadro img')).length === 4);
    registro.controlla('le miniature si vedono intere, anche in verticale', await s.$$eval('.riu-quadro img', l => l.length === 4 && l.every(i => getComputedStyle(i).objectFit === 'contain')));
    const prima = await testo(s, `.riu-foto[data-id="${a}"] .riu-sotto`);
    registro.controlla('le parole: frase, fase, alloggio e piano, chi, quando', /^Diametro diverso dal progetto\? .+ · 3B · terzo piano · Persona Uno · (oggi|ieri) alle \d\d:\d\d$/.test(prima), prima);
    const mai = await testo(s, `.riu-foto[data-id="${e}"]`);
    registro.controlla('la non arrivata lo dice, e chi l’ha segnata', /^La foto non è ancora arrivata È sul telefono di chi l’ha scattata\. Attraversamento da chiudere segnata da Persona Uno · (oggi|ieri) alle \d\d:\d\d$/.test(mai), mai);
    registro.controlla('non si apre e in sala non si può togliere', (await s.$$(`.riu-foto[data-id="${e}"] button`)).length === 0);
    await banco.vai(uno, '#/riunione', '[data-togli]');
    await uno.pagina.click('[data-togli]');
    await attendi(uno.pagina, () => document.querySelectorAll('.riu-foto').length === 4, 'tolta');
    registro.controlla('chi ha Foto la toglie: 1 richiesta, 4 foto, «Da vedere · 4»', banco.di('togli').length === 1 && banco.di('togli')[0].esito === 'ok' && Boolean(riga(e).ToltaIl)
      && (await testo(uno.pagina, '.segmenti [aria-current="page"]')) === 'Da vedere · 4', await testo(uno.pagina, '.segmenti'));

    // --- 3 ------------------------------------------------------------------------------------
    registro.titolo('3 · La foto intera, «Vista» e «Annulla»');
    await banco.vai(sala, '#/riunione', '.riu-foto');
    await pronta(s);
    await s.click(`.riu-foto[data-id="${a}"] .riu-apri`);
    await fotoAperta();
    registro.controlla('«1 di 4», la frase e «Vista»', (await posizione()) === '1 di 4' && /^Diametro diverso dal progetto\? .* Vista$/.test(await fascia()), `${await posizione()} · ${await fascia()}`);
    registro.controlla('il titolo è il cantiere', /^MNG /.test(await testo(s, '#intera-titolo')), await testo(s, '#intera-titolo'));
    await s.click('.riu-fascia .btn-successo');
    await attendi(s, () => Boolean(document.querySelector('.segn-intera .riu-fatto')), 'riga «segnata vista»');
    registro.controlla('passa alla dopo: «1 di 3», e la riga con «Annulla»', (await posizione()) === '1 di 3' && /^Manca lo spazio/.test(await fascia()) && (await testo(s, '.riu-fatto')) === '«Diametro diverso dal progetto?» segnata vista Annulla', `${await posizione()} · ${await testo(s, '.riu-fatto')}`);
    registro.controlla('nel database è vista da «Riunione»', riga(a).VistaDa === 'Riunione' && banco.di('vista').length === 1);
    await s.click('.riu-fatto button');
    await attendi(s, () => !document.querySelector('.riu-fatto'), 'riga tolta');
    registro.controlla('«Annulla»: torna lei, «1 di 4», e nel database è da vedere', (await posizione()) === '1 di 4' && /^Diametro/.test(await fascia()) && riga(a).VistaIl === null && banco.di('rimetti').length === 1, await posizione());
    await s.click('.riu-fascia .btn-successo');
    await attendi(s, () => Boolean(document.querySelector('.riu-fatto')), 'riga di nuovo');
    await s.keyboard.press('ArrowRight');
    await s.waitForTimeout(200);
    registro.controlla('cambiando foto la riga se ne va', (await s.$$('.riu-fatto')).length === 0 && (await posizione()) === '2 di 3', await posizione());

    // --- 4 ------------------------------------------------------------------------------------
    registro.titolo('4 · «Vista» che non passa, e già vista');
    await fotoAperta();
    let quante = banco.di('vista').length;
    const viste = () => banco.di('vista').length - quante;
    let modo = { stato: 500, corpo: { esito: 'errore_scrittura_riunione' } };
    banco.guasto = x => (x.azione === 'vista' ? modo : null);
    await s.click('.riu-fascia .btn-successo');
    await attendi(s, () => Boolean(document.querySelector('.riu-guasto')), 'frase del guasto');
    registro.controlla('«Non è stata segnata vista. Riprova.», la foto resta', (await testo(s, '.riu-guasto')) === 'Non è stata segnata vista. Riprova.' && (await posizione()) === '2 di 3');
    await s.evaluate(() => window.dispatchEvent(new Event('online')));
    await s.waitForTimeout(3000);
    registro.controlla('non si ritenta da sola: 1 richiesta', viste() === 1, String(viste()));
    // La risposta persa: il server l'ha scritta e il telefono non lo sa.
    modo = { perso: true };
    await s.click('.riu-fascia .btn-successo');
    await attendi(s, () => !document.querySelector('.riu-fascia button').disabled, 'seconda risposta');
    const scritta = riga(c).VistaDa;
    registro.controlla('persa la risposta la frase resta, e nel database è vista', scritta === 'Riunione' && (await s.$$('.riu-guasto')).length === 1);
    modo = null;
    await s.click('.riu-fascia .btn-successo');
    await attendi(s, () => Boolean(document.querySelector('.riu-fatto')), 'riga dopo il terzo tocco');
    registro.controlla('al tocco dopo vale come riuscita: «Foto segnata vista»', viste() === 3 && (await testo(s, '.riu-fatto')) === 'Foto segnata vista Annulla', `${viste()} · ${await testo(s, '.riu-fatto')}`);
    // Già vista da un'altra persona mentre la si guarda.
    Object.assign(riga(d), { VistaIl: new Date(), VistaDa: 'Persona Due' });
    registro.controlla('ora si guarda la foto di SNZ2.2', /^Guaina bucata/.test(await fascia()), await fascia());
    await s.click('.riu-fascia .btn-successo');
    await attendi(s, () => /Già vista/.test(document.querySelector('.riu-fascia').innerText), 'già vista');
    registro.controlla('«Già vista da Persona Due oggi alle …» e «Avanti»', /^Guaina bucata Già vista da Persona Due oggi alle \d\d:\d\d Avanti$/.test(await fascia()), await fascia());
    await s.click('.riu-fascia .btn');
    await attendi(s, () => /^Manca/.test(document.querySelector('.riu-fascia').innerText.trim()), 'la foto che resta');
    registro.controlla('«Avanti» la leva: resta una foto sola, senza «N di M»', (await posizione()) === '', await posizione());

    // --- 5 ------------------------------------------------------------------------------------
    registro.titolo('5 · Dopo l’ultima');
    await fotoAperta();
    await s.click('.riu-fascia .btn-successo');
    await chiuso();
    await attendi(s, () => Boolean(document.querySelector('#riu-fatto-pagina .riu-fatto')) && Boolean(document.querySelector('.riu-vuota')), 'elenco vuoto con la riga');
    registro.controlla('si torna all’elenco, con la stessa riga in testa', (await testo(s, '#riu-fatto-pagina')) === '«Manca lo spazio per lo sportello» segnata vista Annulla' && (await s.evaluate(() => location.hash)) === '#/riunione', await testo(s, '#riu-fatto-pagina'));
    registro.controlla('«Nessuna foto da vedere», come si segna, e nessun numero', (await testo(s, '.riu-vuota')) === 'Nessuna foto da vedere Si segnano da Foto cantiere, con «Per la riunione».' && (await testo(s, '.segmenti [aria-current="page"]')) === 'Da vedere', await testo(s, '.riu-vuota'));
    const fuori = await s.$eval('.segmenti [aria-current="page"]', a => {
      const giro = document.createRange();
      giro.selectNode(a.firstChild);
      const t = giro.getBoundingClientRect();
      const p = a.getBoundingClientRect();
      return Math.round(Math.abs((t.left + t.right) / 2 - (p.left + p.right) / 2) * 10) / 10;
    });
    registro.controlla('senza numero «Da vedere» sta al centro del pulsante', fuori <= 1, `${fuori} px fuori dal centro`);
    registro.controlla('nemmeno nella barra', await attendi(s, () => { const v = document.querySelector('.voce-moduli[data-modulo="riunione"]'); return v && !v.querySelector('.voce-numero'); }, 'voce senza numero'));
    await s.click('#riu-fatto-pagina button');
    await attendi(s, () => document.querySelectorAll('.riu-foto').length === 1, 'tornata');
    registro.controlla('«Annulla» da lì la riporta: 1 foto, «Da vedere · 1», e la riga se ne va', riga(b).VistaIl === null && (await testo(s, '.segmenti [aria-current="page"]')) === 'Da vedere · 1' && (await s.$$('.riu-fatto')).length === 0);

    // --- 6 ------------------------------------------------------------------------------------
    registro.titolo('6 · «Viste»');
    await s.click('.segmenti a:nth-child(2)');
    await s.waitForSelector('.riu-viste .riu-foto');
    await pronta(s);
    const oggi = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Rome' });
    const titolo = await testo(s, '.riu-gruppo > h2');
    registro.controlla('un gruppo, col giorno per esteso e «3 foto»', titolo.toLowerCase() === `${oggi} 3 foto` && /^[A-Z]/.test(titolo), titolo);
    registro.controlla('«Da vedere · 1» si legge anche da qui', (await testo(s, '.segmenti a:first-child')) === 'Da vedere · 1');
    const vista = await testo(s, `.riu-foto[data-id="${a}"] .riu-sotto`);
    registro.controlla('cantiere, frase, «vista alle …»', /^MNG Diametro diverso dal progetto\? .* · vista alle \d\d:\d\d$/.test(vista), vista);
    await s.click(`.riu-foto[data-id="${a}"] .riu-apri`);
    await fotoAperta();
    registro.controlla('intera: «vista da Riunione oggi alle …» e «Rimetti fra le da vedere»', /vista da Riunione oggi alle \d\d:\d\d Rimetti fra le da vedere$/.test(await fascia()), await fascia());
    const rimesse = banco.di('rimetti').length;
    await s.click('.riu-fascia .btn');
    await attendi(s, () => /di 2/.test(document.querySelector('#intera-posizione').textContent), 'rimessa');
    registro.controlla('rimessa: 1 richiesta, e nel database è da vedere', banco.di('rimetti').length === rimesse + 1 && riga(a).VistaIl === null);
    await s.goBack();
    await chiuso();
    registro.controlla('in testa «Da vedere · 2»', await attendi(s, () => /Da vedere\s*· 2/.test(document.querySelector('.segmenti').innerText), 'numero'), await testo(s, '.segmenti'));

    // --- 7 ------------------------------------------------------------------------------------
    registro.titolo('7 · Un cantiere');
    await s.selectOption('#riu-cantiere', 'SNZ2.2');
    await attendi(s, () => document.querySelectorAll('.riu-foto').length === 1 && /SNZ2\.2/.test(document.querySelector('.riu-foto').innerText), 'viste di SNZ2.2');
    const chieste = banco.di('storico');
    registro.controlla('chiesto al server: `commessa` = SNZ2.2', chieste[chieste.length - 1].parametri.commessa === 'SNZ2.2', JSON.stringify(chieste[chieste.length - 1].parametri));
    await s.click('.segmenti a:first-child');
    await s.waitForSelector('.riu-vuota');
    registro.controlla('resta scelto passando a «Da vedere»', (await s.$eval('#riu-cantiere', x => x.value)) === 'SNZ2.2' && banco.di('elenco').some(x => x.parametri.commessa === 'SNZ2.2'));

    // --- 9 (prima dell'8, con poche foto) --------------------------------------------------------
    registro.titolo('9 · Le foto che non si caricano');
    const vera = banco.raccolta.fotoCantierePerId;
    banco.raccolta.fotoCantierePerId = async () => { throw new Error('raccolta ferma'); };
    await banco.vai(sala, '#/riunione', '.riu-foto');
    const avviso = await testo(s, '.riu-avviso span');
    registro.controlla('2 «Foto non caricata», che non si aprono, e l’avviso', (await s.$$('.riu-quadro-errore')).length === 2 && (await s.$$('button.riu-apri')).length === 0 && avviso === '2 foto non si sono caricate per un errore del servizio. Riprova tra poco.', avviso);
    banco.raccolta.fotoCantierePerId = vera;
    let unaVolta = true;
    banco.guasto = x => { if (x.azione === 'foto' && unaVolta) { unaVolta = false; return { stato: 500, corpo: { esito: 'errore_lettura_foto' } }; } return null; };
    await s.click('#riu-riprova');
    await attendi(s, () => document.querySelectorAll('.riu-quadro img').length === 1 && document.querySelectorAll('.riu-quadro-errore').length === 1 && Boolean(document.querySelector('.riu-avviso')), 'una miniatura su due');
    registro.controlla('«Riprova» le rilegge; una miniatura non passa: «1 foto non si è caricata …»', (await testo(s, '.riu-avviso span')) === '1 foto non si è caricata per un errore del servizio. Riprova tra poco.', await testo(s, '.riu-avviso span'));
    await s.click('#riu-riprova');
    registro.controlla('un altro «Riprova» e ci sono tutte', await attendi(s, () => document.querySelectorAll('.riu-quadro img').length === 2 && !document.querySelector('.riu-avviso'), 'tutte'));
    banco.errori.length = 0;
    banco.guasto = x => (x.azione === 'elenco' ? { stato: 500, corpo: { esito: 'errore_lettura_riunione' } } : null);
    await s.click('.segmenti a:nth-child(2)');
    await s.waitForSelector('.riu-viste');
    await s.click('.segmenti a:first-child');
    await s.waitForSelector('.riu-avviso');
    registro.controlla('elenco non letto: lo dice, e le foto già lette restano', /non si leggono/.test(await testo(s, '.riu-avviso span')) && (await s.$$('.riu-foto')).length === 2, await testo(s, '.riu-avviso span'));
    banco.guasto = () => null;

    // --- 8 ------------------------------------------------------------------------------------
    registro.titolo('8 · Più di 120 foto');
    for (let i = 0; i < 132; i += 1) banco.segnata({ commessa: 'MAR', riga: `Foto ${i + 1}`, minutiFa: 60 + i, arrivata: false });
    await banco.vai(sala, '#/riunione', '.riu-avviso');
    registro.controlla('120 a video, e la frase', (await s.$$('.riu-foto')).length === 120 && (await testo(s, '.riu-avviso')) === 'Ne vedi 120 di 134, le più nuove. Le altre arrivano quando segni «Vista» su queste.', `${(await s.$$('.riu-foto')).length} · ${await testo(s, '.riu-avviso')}`);
    registro.controlla('il numero è quello vero: 134', (await testo(s, '.segmenti [aria-current="page"]')) === 'Da vedere · 134' && await attendi(s, () => /134/.test(document.querySelector('.voce-moduli[data-modulo="riunione"]').innerText), 'barra a 134'));
    // La funzione di prima contava solo le foto che dava.
    const veroElenco = banco.archivio.daVedere;
    banco.archivio.daVedere = (commessa, n) => veroElenco(commessa, Math.min(n, 121));
    await s.evaluate(async () => { const r = await import('./core/riunione-servizio.js'); await r.leggiElenco(); });
    registro.controlla('con 121 contate: «Ne vedi 120 di 121»', await attendi(s, () => /Ne vedi 120 di 121/.test(document.querySelector('.riu-avviso').innerText), 'frase'), await testo(s, '.riu-avviso'));
    await s.evaluate(() => {
      const vero = window.fetch;
      window.fetch = async (u, o) => {
        const r = await vero(u, o);
        if (!String(u).includes('/riunione') || !/"azione":"elenco"/.test(o.body)) return r;
        const corpo = await r.json();
        return new Response(JSON.stringify({ ...corpo, totale: 120 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      };
    });
    await s.evaluate(async () => { const r = await import('./core/riunione-servizio.js'); await r.leggiElenco(); });
    registro.controlla('col totale della funzione di prima: la frase senza «di»', await attendi(s, () => /^Ne vedi 120, le più nuove\. Le altre/.test(document.querySelector('.riu-avviso').innerText), 'frase corta'), await testo(s, '.riu-avviso'));
    banco.archivio.daVedere = veroElenco;

    // --- 10 -----------------------------------------------------------------------------------
    registro.titolo('10 · Al telefono');
    const q = telefono.pagina;
    await banco.vai(telefono, '#/riunione', '.riu-foto');
    await pronta(q);
    const misure = () => q.evaluate(() => ({ largo: document.documentElement.scrollWidth, alti: [...document.querySelectorAll('.segmenti a, #riu-cantiere, [data-togli], .riu-fascia button, .riu-fatto button')].map(x => Math.round(x.getBoundingClientRect().height)) }));
    const pagina = await misure();
    registro.controlla('pagina a 390: niente scorrimento di lato, comandi alti almeno 56', pagina.largo <= 390 && pagina.alti.length > 5 && pagina.alti.every(h => h >= 56), `${pagina.largo} · minimo ${Math.min(...pagina.alti)}`);
    await q.click('button.riu-apri');
    await attendi(q, () => Boolean(document.querySelector('.segn-intera-foto')), 'intera al telefono');
    await q.click('.riu-fascia .btn-successo');
    await attendi(q, () => Boolean(document.querySelector('.riu-fatto')), 'riga al telefono');
    const visore = await misure();
    registro.controlla('visore a 390: lo stesso, con la riga e «Annulla»', visore.largo <= 390 && visore.alti.every(h => h >= 56), `${visore.largo} · minimo ${Math.min(...visore.alti)}`);
    registro.controlla('chi segna «Vista» dal telefono è la persona del telefono', banco.archivio.righe.some(r => r.VistaDa === 'Persona Due' && r.IdFoto !== d));

    registro.controlla('nessun guasto inatteso nelle funzioni', banco.errori.length === 0, banco.errori.join(' | '));
    for (const [nome, t] of [['sala', sala], ['uno', uno], ['senza', senza], ['telefono', telefono]]) {
      registro.controlla(`${nome}: nessun errore in console oltre alle risposte volute`, t.errori.every(x => /500 \(Internal Server Error\)/.test(x)), t.errori.filter(x => !/500 \(/.test(x)).join(' | '));
      await t.contesto.close();
    }
  },
};
