// Le schermate della 0.66.7 per il Designer: modulo Foto, proposta 4A «campi a
// pezzi» (ritorno del 15/12/2026 23:25, «Sì, tutte le A» di Francesco). Non è un
// collaudo (non comincia con un numero): si lancia a mano.
//
//   node collaudi/materiale.js            (se manca foto-cantiere.jpg)
//   COLLAUDI_PORTA=8155 node collaudi/schermate-0667-foto.js [--uscita <cartella>]
//
// Il banco è quello del collaudo 102: server statico sulla porta scelta, flow
// finto sulla dopo. Dati inventati (autore e foto di prova del banco).
//
// Schermate, a pagina intera, in chiaro e in scuro, a 390 (telefono) e 1536 (PC):
//   FotoApertura    cantiere scelto, fase no: «Piano e alloggio» c'è, spento,
//                   con «Scegli prima la fase»;
//   FotoFaseScelta  fase per alloggio scelta: il campo è acceso, sul segnaposto;
//   FotoMancano     una foto, il cantiere, fase tolta: toccato il motivo della
//                   barra («Per inviare mancano: …») l'app salta al primo campo
//                   che manca (la fase), che ha il fuoco. Il salto si tocca sul
//                   motivo, non su Invia: Invia è spento (proposta 4A, riga
//                   «Toccando il motivo si va al primo campo che manca»);
//   FotoMancanoVista  lo stesso stato, solo ciò che si vede sullo schermo dopo
//                   il salto (non a pagina intera): è lì che il salto si vede;
//   FotoPronta      tutto compilato, Invia acceso.
// E a 1700 px (PC sopra i 1620), solo chiaro: FotoMancano e FotoMancanoVista.
//
// Promemoria (trappola 10 di aiuto.js): ogni stato qui lo prepara lo script,
// toccando i menù come l'operatore; il motivo e il salto li fa l'app.
const fs = require('fs');
const path = require('path');

const arg = nome => { const i = process.argv.indexOf(`--${nome}`); return i > 0 ? process.argv[i + 1] : ''; };
const USCITA = path.resolve(arg('uscita') || path.join(__dirname, 'materiale', 'schermate0667-foto'));
process.env.COLLAUDI_PORTA = process.env.COLLAUDI_PORTA || '8155';
const aiuto = require('./aiuto');

const FORME = [
  { nome: '390', opzioni: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, temi: ['chiaro', 'scuro'], tutte: true },
  { nome: '1536', opzioni: { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false }, temi: ['chiaro', 'scuro'], tutte: true },
  { nome: '1700', opzioni: { viewport: { width: 1700, height: 900 }, isMobile: false, hasTouch: false }, temi: ['chiaro'], tutte: false },
];
const Maiuscola = t => t[0].toUpperCase() + t.slice(1);

async function principale() {
  fs.mkdirSync(USCITA, { recursive: true });
  const statico = await aiuto.avviaStatico();
  const flow = await aiuto.avviaFlow();
  const browser = await aiuto.apriBrowser();
  const prodotte = [];
  const note = [];
  try {
    for (const forma of FORME) {
      for (const tema of forma.temi) {
        const { contesto, pagina, errori } = await aiuto.nuovoTelefono(browser, forma.opzioni);
        await aiuto.configura(pagina, statico.indirizzo, {
          foto: { endpoint: flow.endpoint('foto'), token: 'PROVA', conservaUltime: 10, limiteMB: 20 },
        });
        await pagina.evaluate(t => localStorage.setItem('llitalia.tema', t), tema);
        // Dall'index al #/foto cambia solo l'ancora e la pagina non si ricarica:
        // senza reload il tema salvato qui sopra non lo legge nessuno.
        await pagina.goto(statico.indirizzo + '/index.html#/foto');
        await pagina.reload();
        await pagina.waitForSelector('#fase');
        await aiuto.attendiMarcatore(pagina, m => m === '|', 'menù pronti senza cantiere');
        // Trappola 4bis: il foglio del modulo arriva dopo.
        await aiuto.attendi(pagina, () => [...document.styleSheets].some(s => /modules\//.test(s.href || '')), 'foglio del modulo', 10000);
        const temaVero = await pagina.evaluate(() => document.documentElement.getAttribute('data-tema'));
        if (temaVero !== tema) note.push(`${forma.nome} ${tema}: data-tema è «${temaVero}»`);

        const motivo = () => pagina.$eval('#avviso-invio', e => e.textContent.replace(/\s+/g, ' ').trim());
        const scatta = async (schermata, { intera = true } = {}) => {
          await pagina.waitForTimeout(400);
          const file = path.join(USCITA, `${schermata}${forma.nome}${Maiuscola(tema)}.png`);
          if (intera) {
            // Con `fullPage` la barra fissa di Invia resta a metà pagina, dove
            // finiva lo schermo, e copre i campi sotto: si allunga lo schermo
            // fino al fondo della pagina, così la barra sta in fondo come dal vero.
            const vista = pagina.viewportSize();
            await pagina.evaluate(() => window.scrollTo(0, 0));
            const alta = await pagina.evaluate(() => document.documentElement.scrollHeight);
            await pagina.setViewportSize({ width: vista.width, height: Math.max(vista.height, alta) });
            await pagina.waitForTimeout(300);
            await pagina.screenshot({ path: file, fullPage: true });
            await pagina.setViewportSize(vista);
            await pagina.waitForTimeout(200);
          } else {
            await pagina.screenshot({ path: file });
          }
          prodotte.push(file);
          note.push(`${path.basename(file)} · barra: «${await motivo()}» · fuoco: ${await pagina.evaluate(() => (document.activeElement || {}).id || '-')}`);
        };

        // 1. Cantiere scelto, fase no.
        await pagina.selectOption('#commessa', 'SNZ2.2');
        await aiuto.attendiMarcatore(pagina, m => m === 'SNZ2.2|', 'menù di SNZ2.2');
        if (forma.tutte) await scatta('FotoApertura');

        // 2. Fase per alloggio scelta.
        await pagina.selectOption('#fase', 'FinituraAlloggi');
        await aiuto.attendiMarcatore(pagina, m => m === 'SNZ2.2|FinituraAlloggi', 'menù di FinituraAlloggi');
        if (forma.tutte) await scatta('FotoFaseScelta');

        // 3. Una foto, fase tolta: tocco sul motivo, salto al primo campo che manca.
        await pagina.setInputFiles('#input-galleria', [aiuto.materiale('foto-cantiere.jpg')]);
        await aiuto.attendi(pagina, () => document.querySelectorAll('.foto-anteprima').length === 1, 'anteprima', 90000);
        await pagina.selectOption('#fase', '');
        await aiuto.attendiMarcatore(pagina, m => m === 'SNZ2.2|', 'fase tolta');
        await aiuto.attendi(pagina, () => /^Per inviare mancano:/.test(document.querySelector('#avviso-invio').textContent.trim()), 'motivo al plurale', 10000);
        await pagina.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await pagina.click('#avviso-invio .avviso');
        await aiuto.attendi(pagina, () => (document.activeElement || {}).id === 'fase', 'fuoco sulla fase', 5000);
        await pagina.waitForTimeout(600);
        await scatta('FotoMancanoVista', { intera: false });
        await scatta('FotoMancano');

        // 4. Tutto compilato.
        if (forma.tutte) {
          await pagina.selectOption('#fase', 'FinituraAlloggi');
          await aiuto.attendiMarcatore(pagina, m => m === 'SNZ2.2|FinituraAlloggi', 'menù di FinituraAlloggi');
          await pagina.selectOption('#unita', '1A');
          await aiuto.attendi(pagina, () => !document.querySelector('#invia').disabled, 'Invia acceso', 10000);
          await pagina.evaluate(() => document.activeElement && document.activeElement.blur());
          await scatta('FotoPronta');
        }
        if (errori.length) note.push(`${forma.nome} ${tema} · errori in console: ${errori.join(' | ')}`);
        await contesto.close();
      }
    }
  } finally {
    await browser.close();
    await flow.chiudi();
    await statico.chiudi();
  }
  for (const n of note) console.log(n);
  console.log(`\n${prodotte.length} schermate in ${USCITA}`);
}

principale().catch(e => { console.error(e && e.stack ? e.stack : e); process.exit(1); });
