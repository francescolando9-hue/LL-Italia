// Collaudo 78 — navigazione in tutti i moduli (0.63.1, usabilità, parte B;
// consegna 0.63.1, aggiunta delle 23:45; scelte del Designer del 09/12/2026
// alle 23:55).
//
// Banco: collaudi/banco-usabilita.js, funzioni VERE su dati INVENTATI, una
// persona con tutti i moduli (porta dell'app + 2 e + 3, dentro il blocco del
// collaudo).
//
// PREVISIONE, scritta prima di girarlo (sulla 0.63.0 di partenza non c'è
// «Indietro», il tasto indietro da un indirizzo aperto a mano esce, la testata
// del telefono ha solo l'ingranaggio: quasi tutto rosso):
//   1  su ogni pagina interna di ogni modulo (scheda della segnalazione, Nuova,
//      cantiere del Magazzino, scheda del SAL, scheda della fattura, Bolle
//      inviate, impostazioni dei moduli) e della shell (Impostazioni,
//      gestionale, Informazioni) c'è «Indietro», uno solo, in alto a
//      sinistra, sopra il titolo, alto almeno 56 (zona da toccare); sulla
//      Home e sulla prima pagina di ogni modulo non c'è;
//   2  dall'elenco alla scheda e «Indietro»: si torna all'elenco; lo stesso col
//      tasto indietro del browser;
//   3  una scheda aperta dall'indirizzo (pagina nuova): «Indietro» porta alla
//      prima pagina del modulo; il tasto indietro del browser anche, e un
//      secondo indietro porta alla Home, non fuori dall'app;
//   4  ricaricando una pagina interna si resta lì, con «Indietro»;
//   5  testata del telefono a 360 e 390: fuori dalla Home «Home» e
//      «Impostazioni» con la parola, niente scorrimento di lato; «Home» porta
//      alla Home; nella Home «Home» non c'è e c'è la scritta «LL Italia»; da PC
//      solo «Impostazioni»;
//   6  Stato fatture: dopo «Cerca» l'indirizzo ha i filtri; ricaricando i
//      risultati tornano; la riga intera apre la scheda; «Indietro» torna ai
//      risultati;
//   7  la rotellina: un pulsante che aspetta la risposta ha `aria-busy` e non
//      si preme due volte; tornata la risposta, niente `aria-busy`;
//   8  al telefono «Usa la fotocamera» non è nel riquadro di Bolle e Foto, e
//      compare nell'avviso quando la fotocamera dell'app non si apre;
//   9  nessun errore in console.
const { creaBanco, preparaDispositivo } = require('./banco-usabilita');

// Dalla 0.64.0 dentro il blocco di cinque porte (base … base+4): +2 e +3.
// Il banco si chiude in fondo, quindi il 79 può riusare le stesse.
const PORTA = (Number(process.env.COLLAUDI_PORTA) || 8123) + 2;
const TEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const STRETTO = { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true };
const PC = { viewport: { width: 1920, height: 1080 }, isMobile: false, hasTouch: false };

const PAGINE_INTERNE = [
  ['segnalazioni', id => `#/segnalazioni/scheda?id=${id}`],
  ['segnalazioni', () => '#/segnalazioni/nuova'],
  ['segnalazioni', () => '#/segnalazioni/impostazioni'],
  ['sal', (_id, sal) => sal],
  ['bolle', () => '#/bolle/storico'],
  ['bolle', () => '#/bolle/impostazioni'],
  ['foto', () => '#/foto/impostazioni'],
  ['impostazioni', () => '#/impostazioni'],
  ['impostazioni', () => '#/gestione'],
  ['impostazioni', () => '#/informazioni'],
];
// Il Magazzino di un cantiere è la pagina principale del modulo (Designer, 10/12).
const PRIME = ['#/home', '#/segnalazioni', '#/stato-fatture', '#/magazzino', '#/magazzino/CED/fornitori', '#/magazzino/CED/bolle', '#/sal', '#/bolle', '#/foto'];

module.exports = {
  nome: 'Navigazione: «Indietro» uguale ovunque, tasto del browser, ricarica, Home al telefono',

  async esegui({ browser, registro, aiuto }) {
    const banco = await creaBanco({ porta: PORTA });
    const base = banco.app.indirizzo;
    const tutti = [];
    const nuovo = async (opzioni, tema = 'chiaro') => {
      const t = await aiuto.nuovoTelefono(browser, { ...opzioni, colorScheme: tema === 'scuro' ? 'dark' : 'light' });
      tutti.push(t);
      t.idSegn = await preparaDispositivo(t.pagina, base, { tema });
      return t;
    };
    const vai = async (p, hash) => {
      await p.goto(`${base}/index.html${hash}`);
      await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
      await p.waitForTimeout(700);
    };
    const leggiIndietro = p => p.evaluate(() => {
      const tutti = [...document.querySelectorAll('#indietro, .btn-indietro')];
      const b = tutti[0];
      if (!b) return { quanti: 0 };
      const r = b.getBoundingClientRect();
      const titolo = document.querySelector('#vista .titolo-pagina, #vista h1');
      const sopraTitolo = !titolo || (titolo.getBoundingClientRect().top >= r.bottom - 1);
      // Sul PC certe pagine stanno in una colonna al centro: «a sinistra» vuol
      // dire allineato al bordo sinistro della colonna, cioè al titolo.
      const accanto = titolo || b.closest('.barra-indietro')?.nextElementSibling;
      const xTitolo = accanto ? Math.round(accanto.getBoundingClientRect().left) : 0;
      return { quanti: tutti.length, testo: b.innerText.trim(), x: Math.round(r.left), xTitolo, y: Math.round(r.top + scrollY), h: Math.round(r.height), sopraTitolo, larghezza: innerWidth };
    });

    try {
      for (const [nomeVista, opzioni, minimo] of [['telefono 390', TEL, 56], ['PC 1920', PC, 56]]) {
        registro.titolo(`«Indietro» su ogni pagina interna, ${nomeVista}`);
        const t = await nuovo(opzioni);
        const p = t.pagina;
        await vai(p, '#/sal');
        const sal = await p.$eval('#vista a[href*="#/sal/scheda"]', a => a.getAttribute('href'));
        for (const [, hashDi] of PAGINE_INTERNE) {
          const hash = hashDi(t.idSegn, sal);
          await vai(p, hash);
          const i = await leggiIndietro(p);
          registro.controlla(`${hash.split('?')[0]}: un «Indietro» in alto a sinistra, sopra il titolo, alto ≥ ${minimo}`,
            i.quanti === 1 && i.testo === 'Indietro' && (i.x < i.larghezza * 0.4 || Math.abs(i.x - i.xTitolo) <= 24) && i.y < 200 && i.h >= minimo && i.sopraTitolo, JSON.stringify(i));
        }
        for (const hash of PRIME) {
          await vai(p, hash);
          const i = await leggiIndietro(p);
          registro.controlla(`${hash}: prima pagina, niente «Indietro»`, i.quanti === 0, JSON.stringify(i));
        }

        registro.titolo(`Elenco → scheda → «Indietro» e tasto del browser, ${nomeVista}`);
        await vai(p, '#/sal');
        await p.click('#vista a[href*="#/sal/scheda"]');
        await p.waitForSelector('#indietro');
        await p.click('#indietro');
        await p.waitForTimeout(800);
        registro.controlla('SAL: dalla scheda «Indietro» torna all\'elenco', /#\/sal(\?|$)/.test(p.url()), p.url());
        await p.click('#vista a[href*="#/sal/scheda"]');
        await p.waitForSelector('#indietro');
        await p.goBack();
        await p.waitForTimeout(800);
        registro.controlla('SAL: dalla scheda il tasto indietro del browser torna all\'elenco', /#\/sal(\?|$)/.test(p.url()), p.url());

        registro.titolo(`Scheda aperta dall'indirizzo, ${nomeVista}`);
        const fresca = await p.context().newPage();
        fresca.on('pageerror', e => t.errori.push(`pageerror: ${e.message}`));
        await fresca.goto(`${base}/index.html#/segnalazioni/scheda?id=${t.idSegn}`);
        await fresca.waitForSelector('#indietro', { timeout: 20000 });
        await fresca.click('#indietro');
        await fresca.waitForTimeout(800);
        registro.controlla('«Indietro» da una scheda aperta dall\'indirizzo porta alla prima pagina del modulo', /#\/segnalazioni$/.test(fresca.url()), fresca.url());
        await fresca.close();
        // Un indirizzo interno aperto a mano in una scheda nuova: la storia
        // dell'app non c'è ancora, la costruisce il router (Home → modulo → qui).
        const mano = await p.context().newPage();
        mano.on('pageerror', e => t.errori.push(`pageerror: ${e.message}`));
        await mano.goto(`${base}/index.html#/bolle/storico`);
        await mano.reload();
        await mano.waitForSelector('#indietro', { timeout: 20000 });
        registro.controlla('ricaricando una pagina interna si resta lì, con «Indietro»', /#\/bolle\/storico$/.test(mano.url()), mano.url());
        const fresca2 = mano;
        await fresca2.goBack();
        await fresca2.waitForTimeout(800);
        const primo = fresca2.url();
        await fresca2.goBack();
        await fresca2.waitForTimeout(800);
        const secondo = fresca2.url();
        registro.controlla('tasto indietro da un indirizzo aperto a mano: prima la pagina sopra, poi la Home, sempre dentro l\'app',
          /#\/bolle$/.test(primo) && /#\/home$/.test(secondo), `${primo} → ${secondo}`);
        await fresca2.close();
        await t.contesto.close();
      }

      registro.titolo('Testata del telefono');
      for (const [nomeVista, opzioni] of [['360', STRETTO], ['390', TEL]]) {
        for (const tema of ['chiaro', 'scuro']) {
          const t = await nuovo(opzioni, tema);
          const p = t.pagina;
          await vai(p, '#/sal');
          const testa = await p.evaluate(() => {
            const vis = s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
            const riga = document.querySelector('.testata-riga');
            return {
              home: vis('.vai-home') ? document.querySelector('.vai-home').innerText.trim() : '',
              imp: vis('.ingranaggio') ? document.querySelector('.ingranaggio').innerText.replace(/\s+/g, ' ').trim() : '',
              scritta: vis('#titolo-app'),
              sborda: riga.scrollWidth > riga.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth,
              alti: [...document.querySelectorAll('.comando-testata')].filter(e => e.getBoundingClientRect().width > 0).map(e => Math.round(e.getBoundingClientRect().height)),
            };
          });
          registro.controlla(`${nomeVista} ${tema}, fuori dalla Home: «Home» e «Impostazioni» con la parola, alti ≥ 44, niente scritta, niente scorrimento di lato`,
            testa.home === 'Home' && /Impostazioni$/.test(testa.imp) && !testa.scritta && !testa.sborda && testa.alti.every(a => a >= 44), JSON.stringify(testa));
          await p.click('.vai-home');
          await p.waitForTimeout(600);
          const inHome = await p.evaluate(() => ({ url: location.hash, home: getComputedStyle(document.querySelector('.vai-home')).display, scritta: getComputedStyle(document.querySelector('#titolo-app')).visibility }));
          registro.controlla(`${nomeVista} ${tema}: «Home» porta alla Home, dove «Home» non c'è e c'è «LL Italia»`,
            inHome.url === '#/home' && inHome.home === 'none' && inHome.scritta === 'visible', JSON.stringify(inHome));
          await t.contesto.close();
        }
      }
      {
        const t = await nuovo(PC);
        await vai(t.pagina, '#/sal');
        const pc = await t.pagina.evaluate(() => ({ home: getComputedStyle(document.querySelector('.vai-home')).display, imp: document.querySelector('.ingranaggio').innerText.replace(/\s+/g, ' ').trim() }));
        registro.controlla('da PC: solo «Impostazioni» con la parola (la Home è nella barra)', pc.home === 'none' && /Impostazioni$/.test(pc.imp), JSON.stringify(pc));
        await t.contesto.close();
      }

      registro.titolo('Stato fatture: la ricerca ha un indirizzo, la riga si tocca');
      {
        const t = await nuovo(TEL);
        const p = t.pagina;
        // Le risposte dello Stato fatture arrivano dopo 700 ms: si vede la rotellina.
        const prima = banco.flow.stato.risposte;
        banco.flow.stato.risposte = async (d, n, url) => {
          const r = await prima(d, n, url);
          return url.startsWith('/stato-fatture') && r && typeof r === 'object' && !r.binario ? { ...r, ritardo: 700 } : r;
        };
        await vai(p, '#/stato-fatture');
        await p.selectOption('#sf-cantiere', 'CED');
        await p.click('#sf-cerca');
        await p.waitForTimeout(150);
        const attesa = await p.evaluate(() => { const b = document.querySelector('#sf-cerca'); return b ? { busy: b.getAttribute('aria-busy'), spento: b.disabled } : null; });
        registro.controlla('«Cerca» in attesa: rotellina (aria-busy) e spento, non si preme due volte', attesa && attesa.busy === 'true' && attesa.spento, JSON.stringify(attesa));
        await p.waitForSelector('.sf-riga', { timeout: 20000 });
        registro.controlla('dopo «Cerca» l\'indirizzo porta i filtri', /#\/stato-fatture\?cantiere=CED$/.test(p.url()), p.url());
        await p.reload();
        await p.waitForSelector('.sf-riga', { timeout: 20000 });
        registro.controlla('ricaricando, i risultati tornano', (await p.$$('.sf-riga')).length > 0);
        await p.click('.sf-riga-tocca .sf-riga-sotto');
        await p.waitForSelector('#sf-scheda-fattura', { timeout: 20000 });
        registro.controlla('la riga intera apre la scheda', /#\/stato-fatture\/scheda/.test(p.url()), p.url());
        await p.click('#indietro');
        await p.waitForSelector('.sf-riga', { timeout: 20000 });
        registro.controlla('«Indietro» dalla scheda torna ai risultati', /#\/stato-fatture\?cantiere=CED$/.test(p.url()), p.url());
        const dopo = await p.evaluate(() => [...document.querySelectorAll('[aria-busy="true"]')].length);
        registro.controlla('tornata la risposta, nessun pulsante resta con la rotellina', dopo === 0, String(dopo));
        banco.flow.stato.risposte = prima;
        await t.contesto.close();
      }

      registro.titolo('«Usa la fotocamera» solo nell\'avviso d\'errore della fotocamera');
      {
        const t = await nuovo(TEL);
        const p = t.pagina;
        await p.addInitScript(() => {
          if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw Object.assign(new Error('negato'), { name: 'NotAllowedError' }); };
        });
        for (const rotta of ['#/bolle', '#/foto']) {
          await vai(p, rotta);
          // Lo script d'avvio vale solo a pagina ricaricata, non al cambio di #.
          await p.reload();
          await p.waitForSelector('#apri-fotocamera', { timeout: 20000 });
          const nelRiquadro = await p.evaluate(() => /Usa la fotocamera/.test(document.querySelector('#vista').innerText));
          await p.click('#apri-fotocamera').catch(() => {});
          await p.waitForTimeout(800);
          const riserva = await p.evaluate(() => { const r = document.querySelector('#avviso-foto #usa-fotocamera-riserva'); return r ? r.innerText.trim() : ''; });
          registro.controlla(`${rotta}: non nel riquadro; nell'avviso d'errore sì`, !nelRiquadro && /Usa la fotocamera$/.test(riserva), JSON.stringify({ nelRiquadro, riserva }));
        }
        await t.contesto.close();
      }

      const errori = tutti.flatMap(t => t.errori).filter(x => !/Failed to load resource/.test(x));
      registro.controlla('nessun errore in console', errori.length === 0, errori.slice(0, 5).join(' | '));
    } finally {
      for (const t of tutti) await t.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  },
};
