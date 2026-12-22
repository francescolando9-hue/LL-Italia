// 0.66.5: una app con due forme, e una bolla si corregge una volta sola.
//
// Francesco, 15/12/2026: «quel recap per sezione nella sola versione PC e non
// in quella mobile che rimane dispersiva»; nel riquadro «Solo i moduli, a
// tessere» per la Home al telefono e «Sì, una app con due forme» come regola.
// Un solo codice, la soglia dei 1024 px di core/schermo.js.
//
// PREVISIONE, scritta prima di girarlo:
//  1  telefono a 390 (moduli finti che contano le chiamate): nessuna scheda
//     d'area, nessun contenitore `.in-cima`, niente `.home-aree`; le tessere
//     dei moduli visibili, 4 su 4; ZERO chiamate a `inCima` (moduli e Giri):
//     al telefono nessuna lettura per riquadri che nessuno vede;
//  2  PC a 1536, stessi moduli: la Home per aree della 0.66.3, `.home-pc`,
//     schede Decisioni, SAL, Segnalazioni, Giri nell'ordine, niente tessere;
//     `inCima` chiamata per ogni zona dichiarata (1 + 2 + 2 + 1 = 6), sempre
//     con `pc: true`;
//  3  app vera, finestra che passa i 1024 px: a 1100 `.home-pc`; a 800 la Home
//     si ridisegna con le sole tessere (niente `.home-aree`, niente `.in-cima`);
//     di nuovo a 1100 torna `.home-pc`;
//  4  la regola della bolla sostituita (modules/bolle/correzione.js): stesso
//     idBolla e stessa pagina, progressivo più alto, non bozza → sostituita;
//     la sostituta è la prima dopo (catena o → c1 → c2: o è sostituita da c1);
//     pagine diverse della stessa bolla, bozze, progressivi più bassi e righe
//     senza idBolla o senza progressivo non contano; si mescolano righe dello
//     storico (`idClient`, `commessa`) e invii della coda (`id`, `cantiere`);
//  5  Coda invii, telefono a 390, cinque bolle confermate: l'originale corretta
//     non ha «Correggi» e dice «Già corretta: rimandata su MNG.» (0.72.2, Designer 20/12/2026)
//     (frase corta del Designer); la correzione, le due pagine di un'altra bolla e una bolla
//     qualsiasi hanno «Correggi» (4 pulsanti);
//  6  0 errori in console.
const { nuovoTelefono, configura, materiale } = require('./aiuto');

const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };

module.exports = {
  nome: '0.66.5: Home per aree solo da PC, tessere al telefono, passaggio dei 1024 px, bolla corretta una volta sola',

  async esegui({ browser, app, flow, registro, aiuto }) {
    // La Home composta con moduli finti che contano le chiamate a inCima.
    const componi = pagina => pagina.evaluate(async () => {
      const home = await import('./core/home.js');
      const giri = await import('./core/giri.js');
      const chiamate = [];
      const finto = (id, titolo, zone) => ({
        id, titolo, icona: '▪', zoneDaPc: zone,
        inCima: async (el, opzioni) => {
          chiamate.push({ id, ...opzioni });
          el.innerHTML = home.riquadroRiepilogo({ id: `${id}-${opzioni.zona}`, titolo: `Prova ${id}`, righe: [{ href: '#/home', titolo: `Riga di prova ${id}`, giorni: 1 }] });
          return true;
        },
      });
      const moduli = [
        finto('sal', 'SAL', ['tocca', 'girato']),
        finto('decisioni', 'Decisioni', ['tocca']),
        finto('segnalazioni', 'Segnalazioni', ['girato', 'cantieri']),
        { id: 'bolle', titolo: 'Bolle', icona: '▪' },
      ];
      giri.riquadroGiriHome.inCima = async (el, opzioni) => {
        chiamate.push({ id: 'giri', ...opzioni });
        el.innerHTML = home.riquadroRiepilogo({ id: 'giri-prova', titolo: 'Giri di prova', righe: [{ href: '#/home', titolo: 'Giro di prova', giorni: 0 }] });
        return false;
      };
      const vista = document.querySelector('#vista');
      vista.className = '';
      home.vistaHome(vista, moduli);
      await new Promise(x => setTimeout(x, 400));
      return {
        chiamate,
        aree: [...document.querySelectorAll('.area-scheda:not([hidden])')].map(a => a.dataset.area),
        schede: document.querySelectorAll('.area-scheda').length,
        inCima: document.querySelectorAll('.in-cima').length,
        homeAree: Boolean(document.querySelector('.home-aree')),
        homePc: Boolean(document.querySelector('.home-pc')),
        tessere: [...document.querySelectorAll('.griglia-moduli .tessera')].map(a => a.getAttribute('href')),
      };
    });

    // --- 1 Telefono ---------------------------------------------------------------
    const t = await nuovoTelefono(browser);
    try {
      await t.pagina.goto(`${app.indirizzo}/index.html#/home`);
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.waitForSelector('#vista');
      await t.pagina.waitForTimeout(800);
      registro.titolo('1 · Telefono 390: solo le tessere dei moduli');
      const tel = await componi(t.pagina);
      registro.controlla('nessuna scheda d’area, nessun contenitore in-cima, niente .home-aree',
        tel.schede === 0 && tel.inCima === 0 && !tel.homeAree, `schede ${tel.schede} · in-cima ${tel.inCima} · home-aree ${tel.homeAree}`);
      registro.controlla('le tessere dei 4 moduli, nell’ordine', tel.tessere.join(' ') === '#/sal #/decisioni #/segnalazioni #/bolle', tel.tessere.join(' '));
      registro.controlla('zero chiamate a inCima (moduli e Giri)', tel.chiamate.length === 0, JSON.stringify(tel.chiamate));
      // Designer, 15/12/2026: «Moduli» allineato al bordo sinistro delle tessere,
      // titolo di sezione 16 semibold in app-testo.
      const titolo = await t.pagina.evaluate(() => {
        const h = document.querySelector('#vista h2');
        const tessera = document.querySelector('.griglia-moduli .tessera');
        if (!h || !tessera) return null;
        const cs = getComputedStyle(h);
        const prova = document.createElement('span'); prova.style.color = 'var(--app-testo)'; document.body.appendChild(prova);
        const testo = getComputedStyle(prova).color; prova.remove();
        return { scritta: h.textContent.trim(), sinistra: Math.round(h.getBoundingClientRect().left), tessera: Math.round(tessera.getBoundingClientRect().left), px: cs.fontSize, peso: cs.fontWeight, colore: cs.color === testo };
      });
      registro.controlla('«Moduli» allineato alle tessere, 16 px semibold in app-testo',
        Boolean(titolo) && titolo.scritta === 'Moduli' && titolo.sinistra === titolo.tessera && titolo.px === '16px' && Number(titolo.peso) >= 600 && titolo.colore, JSON.stringify(titolo));

      // --- 4 La regola della bolla sostituita -------------------------------------
      registro.titolo('4 · La regola della bolla sostituita');
      const regola = await t.pagina.evaluate(async () => {
        const { sostitutaDi, fraseSostituita } = await import('./modules/bolle/correzione.js');
        const o = { idClient: 'o', idBolla: 'B', pagina: 1, progressivo: 10, commessa: 'MAR' };
        const c1 = { id: 'c1', idBolla: 'B', pagina: 1, progressivo: 12, cantiere: 'MNG', fase: 'Murature', stato: 'in_coda' };
        const c2 = { idClient: 'c2', idBolla: 'B', pagina: 1, progressivo: 15, commessa: 'MAR' };
        const id = x => (x ? x.idClient || x.id : null);
        return {
          catena: id(sostitutaDi(o, [c2, o, c1])),
          c1: id(sostitutaDi(c1, [o, c1, c2])),
          ultima: id(sostitutaDi(c2, [o, c1, c2])),
          altraPagina: id(sostitutaDi(o, [o, { idClient: 'p2', idBolla: 'B', pagina: 2, progressivo: 11 }])),
          bozza: id(sostitutaDi(o, [o, { id: 'bz', idBolla: 'B', pagina: 1, progressivo: 11, stato: 'bozza' }])),
          piuBasso: id(sostitutaDi(o, [o, { idClient: 'v', idBolla: 'B', pagina: 1, progressivo: 9 }])),
          senzaIdBolla: id(sostitutaDi({ ...o, idBolla: '' }, [{ ...o, idBolla: '' }, { ...c1, idBolla: '' }])),
          senzaProgressivo: id(sostitutaDi({ ...o, progressivo: null }, [{ ...o, progressivo: null }, c1])),
          stessoInvio: id(sostitutaDi(o, [o, { ...o, progressivo: 20 }])),
          frase: fraseSostituita(c1),
        };
      }).catch(e => ({ errore: e.message }));
      // Un modulo che manca (il codice di prima) è un rosso, non un collaudo esploso:
      // le parti 2, 3 e 5 si devono vedere lo stesso.
      registro.controlla('catena o → c1 → c2: o è sostituita da c1, c1 da c2, c2 da nessuna',
        regola.catena === 'c1' && regola.c1 === 'c2' && regola.ultima === null, JSON.stringify(regola));
      registro.controlla('non contano: altra pagina, bozza, progressivo più basso, stesso invio',
        [regola.altraPagina, regola.bozza, regola.piuBasso, regola.stessoInvio].every(x => x === null), JSON.stringify(regola));
      registro.controlla('senza idBolla o senza progressivo: non si può dire (null)', regola.senzaIdBolla === null && regola.senzaProgressivo === null, JSON.stringify(regola));
      registro.controlla('la frase: «Già corretta: la sostituisce la n. 12, su MNG … · Murature.»',
        /^Già corretta: la sostituisce la n\.\u00a012, su MNG\b.* · Murature\.$/.test(regola.frase), regola.frase);

      registro.controllaConsole(t.errori);
    } finally {
      await t.contesto.close().catch(() => {});
    }

    // --- 2 PC -----------------------------------------------------------------------
    const p = await nuovoTelefono(browser, PC);
    try {
      await p.pagina.goto(`${app.indirizzo}/index.html#/home`);
      await aiuto.attendiInstallazione(p.pagina);
      await p.pagina.waitForSelector('.home-pc');
      await p.pagina.waitForTimeout(800);
      registro.titolo('2 · PC 1536: la Home per aree della 0.66.3');
      const pc = await componi(p.pagina);
      registro.controlla('.home-pc, schede Decisioni, SAL, Segnalazioni, Giri nell’ordine, niente tessere',
        pc.homePc && pc.aree.join(',') === 'decisioni,sal,segnalazioni,giri' && pc.tessere.length === 0, `${pc.aree.join(',')} · tessere ${pc.tessere.length}`);
      registro.controlla('inCima chiamata una volta per zona dichiarata (6), sempre con pc: true',
        pc.chiamate.length === 6 && pc.chiamate.every(c => c.pc === true), pc.chiamate.map(c => `${c.id}:${c.zona}:${c.pc}`).join(' '));
      registro.controlla('a inCima non arriva più `telefono`', pc.chiamate.every(c => !('telefono' in c)), JSON.stringify(pc.chiamate[0]));

      // --- 3 Passaggio dei 1024 px, app vera ---------------------------------------
      registro.titolo('3 · Passaggio dei 1024 px, coi moduli veri');
      const forma = () => p.pagina.evaluate(() => ({
        pc: Boolean(document.querySelector('.home-pc')),
        aree: Boolean(document.querySelector('.home-aree')),
        inCima: document.querySelectorAll('.in-cima').length,
        tessere: document.querySelectorAll('.griglia-moduli .tessera').length,
      }));
      await p.pagina.setViewportSize({ width: 1100, height: 800 });
      await p.pagina.evaluate(() => { location.hash = '#/bolle'; });
      await p.pagina.waitForTimeout(300);
      await p.pagina.evaluate(() => { location.hash = '#/home'; });
      await p.pagina.waitForSelector('.home-pc');
      const a1100 = await forma();
      registro.controlla('a 1100: .home-pc, niente tessere', a1100.pc && a1100.tessere === 0, JSON.stringify(a1100));
      await p.pagina.setViewportSize({ width: 800, height: 800 });
      await aiuto.attendi(p.pagina, () => document.querySelectorAll('.griglia-moduli .tessera').length > 0, 'tessere a 800', 5000).catch(() => {});
      const a800 = await forma();
      registro.controlla('a 800: solo tessere, niente .home-aree né .in-cima', !a800.aree && a800.inCima === 0 && a800.tessere > 0, JSON.stringify(a800));
      await p.pagina.setViewportSize({ width: 1100, height: 800 });
      await aiuto.attendi(p.pagina, () => Boolean(document.querySelector('.home-pc')), 'Home da PC di nuovo', 5000).catch(() => {});
      const diNuovo = await forma();
      registro.controlla('di nuovo a 1100: .home-pc', diNuovo.pc && diNuovo.tessere === 0, JSON.stringify(diNuovo));
      registro.controllaConsole(p.errori);
    } finally {
      await p.contesto.close().catch(() => {});
    }

    // --- 5 Coda invii ---------------------------------------------------------------
    const c = await nuovoTelefono(browser);
    try {
      await configura(c.pagina, app.indirizzo, {
        bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 },
      });
      await c.pagina.goto(`${app.indirizzo}/index.html#/bolle`);
      await c.pagina.waitForSelector('#bolle-contatori');
      const b64 = require('fs').readFileSync(materiale('bolla.jpg')).toString('base64');
      const id = n => `00000000-0000-4000-8000-0000000980${String(n).padStart(2, '0')}`;
      const BOLLE = [
        { id: id(1), commessa: 'MAR', fase: 'Strutture', progressivo: 801, idBolla: id(51), pagina: 1, pagine: 1, minuti: 50 },
        { id: id(2), commessa: 'MNG', fase: 'Murature', progressivo: 802, idBolla: id(51), pagina: 1, pagine: 1, minuti: 40 },
        { id: id(3), commessa: 'MAR', fase: 'Strutture', progressivo: 803, idBolla: id(53), pagina: 1, pagine: 2, minuti: 30 },
        { id: id(4), commessa: 'MAR', fase: 'Strutture', progressivo: 804, idBolla: id(53), pagina: 2, pagine: 2, minuti: 30 },
        { id: id(5), commessa: 'BRU', fase: '', progressivo: 805, idBolla: id(55), pagina: 1, pagine: 1, minuti: 20 },
      ];
      await c.pagina.evaluate(async ({ bolle, b64 }) => {
        const blob = new Blob([Uint8Array.from(atob(b64), x => x.charCodeAt(0))], { type: 'image/jpeg' });
        const db = await new Promise((ok, ko) => { const r = indexedDB.open('llitalia-bolle'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
        const tx = db.transaction('foto', 'readwrite');
        for (const b of bolle) {
          const inviatoIl = Date.now() - b.minuti * 60000;
          tx.objectStore('foto').put({
            id: b.id, stato: 'inviata', foto: blob, cantiere: b.commessa, fase: b.fase, autore: 'Operaio Uno',
            miniatura: blob, impronta: '', qualita: 'ok', motivoQualita: '', nome: `${b.id}.jpg`,
            timestampDispositivo: new Date(inviatoIl).toISOString(), creatoIl: inviatoIl - 60000, accodatoIl: inviatoIl - 50000,
            tentativi: 0, ultimoErrore: '', inviatoIl, idServer: null, progressivo: b.progressivo, idBolla: b.idBolla, pagina: b.pagina, pagine: b.pagine,
          });
        }
        await new Promise((ok, ko) => { tx.oncomplete = ok; tx.onerror = () => ko(tx.error); });
        db.close();
      }, { bolle: BOLLE, b64 });
      await c.pagina.reload();
      await aiuto.attendi(c.pagina, () => document.querySelectorAll('#lista-coda .bolle-voce').length === 5, 'cinque bolle in coda invii', 10000);
      registro.titolo('5 · Coda invii: la bolla già corretta non ha «Correggi»');
      const coda = await c.pagina.evaluate(ids => ({
        correggi: [...document.querySelectorAll('.bolle-rimanda')].map(b => b.dataset.id),
        gia: [...document.querySelectorAll('.bolle-gia-corretta')].map(x => x.textContent.trim()),
        originale: ids[0],
      }), BOLLE.map(b => b.id));
      registro.controlla('4 «Correggi»: la correzione, le due pagine dell’altra bolla, quella di BRU; non l’originale',
        coda.correggi.length === 4 && !coda.correggi.includes(id(1)) && [id(2), id(3), id(4), id(5)].every(x => coda.correggi.includes(x)), coda.correggi.join(' '));
      registro.controlla('una riga «Già corretta: rimandata su MNG.» (frase corta, senza il numero di progressivo: dice dove è andata)',
        coda.gia.length === 1 && coda.gia[0] === 'Già corretta: rimandata su MNG.', coda.gia.join(' | '));
      registro.controllaConsole(c.errori);
    } finally {
      await c.contesto.close().catch(() => {});
    }
  },
};
