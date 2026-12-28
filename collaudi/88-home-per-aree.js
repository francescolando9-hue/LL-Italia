// La Home per aree (0.65.0; Francesco, 10/12/2026 alle 17:3x: «B · una scheda
// per area», colori «Sì, come proposti», Giri «1 · tutti i giri, per PC»;
// forma nel master DESIGN.md, «Home per aree»).
//
// La Home si compone nella pagina vera, con la shell vera (core/home.js) e i
// riquadri veri dei moduli (SAL, Segnalazioni, Fatture, Decisioni) e dei Giri,
// riempiti con dati inventati: così si vedono tutte e quattro le aree insieme,
// che nessuna persona finta dei collaudi 70 e 86 ha tutte. Le letture dal
// server le provano 46, 70 e 86.
//
// PREVISIONE, scritta prima di girarlo:
//  1  da PC a 1920: in testa l'area Decisioni (grigia, app-neutro: Francesco,
//     10/12/2026 alle 19:2x), poi le schede SAL, Segnalazioni, Fatture, Giri
//     in quest'ordine (anche se i moduli arrivano in un altro); Magazzino non
//     c'è (non disegna in Home); niente resta fuori dalle aree;
//  2  ogni scheda: fascia di 6 px e etichetta piena nel colore dell'area,
//     alta 28, angoli 6, 15 px semibold; i colori del master nei due temi
//     (SAL #9A5FD0/#A576E8, Segnalazioni #00889E/#0A98AC, Fatture
//     #B9780A/#B87C22, Giri #2D5AC8/#6787E2, Decisioni #55636F/#8E9BB5) e la
//     scritta nera, bianca su Giri e Decisioni in chiaro; contrasto ≥ 4,5:1;
//  3  riassunti: Decisioni «5 decisioni da prendere», SAL «4 SAL da fare · 2 righe da verificare», Segnalazioni
//     «1 passata da te · 5 aperte nei tuoi cantieri», Fatture «1 da verificare · 2 girate da
//     te», Giri «5 giri · 2 chiedono attenzione»;
//  4  al massimo tre righe per parte: «SAL che toccano a te · 4» con 3 righe
//     e «Un altro SAL» (0.65.0, al singolare); Decisioni con 5 domande: 3 righe e «Altre 2 decisioni»;
//  4b (0.65.1) in «Giri» ogni riga ha › e si apre sul dettaglio dell'ultima
//     corsa (giorno e ora, PC, cadenza) e sulle note del giro, se ci sono. Dal 22/12/2026
//     (Designer, PR 138; previsione scritta alle 17:44, prima del codice): l'esito non si
//     ripete («Ultima corsa ieri alle 21:00 · PC 24/7 · ogni giorno alle 21:00»); i gruppi
//     contano le righe che hanno sotto: «Chiede attenzione · 2», «PC 24/7 · 2», «PC di Francesco · 1»;
//  4c in Home tre righe e «Altri N giri», ma se ne resta fuori una sola si mostra quella:
//     3 righe → 3, 4 → 4, 5 → 3 e «Altri 2 giri»; nella pagina «Giri» 5 → 5;
//  5  un'area che non ha niente non si mostra (Fatture vuota: niente scheda);
//     nessuna area e nessun riquadro: «Niente tocca a te»;
//  6  «Senza esito» lo dice la funzione e l'app lo mostra: con 26 ore su 24 ma senza
//     `nonPartito` «Gira bene», con `nonPartito` «Senza esito», col motivo `senzaProgramma`
//     «Senza programma»; una corsa ferma è «Errore» comunque. Le soglie (24 h 29' e 31', 34' e 36') stanno in funzioni/collaudi/giri.test.js:
//     prima l'app aveva una regola sua, diversa da quella della funzione;
//  7  schermate a 1536 e 1920, chiaro e scuro (a 360 dalla 0.66.5 solo tessere, 7b): testi ≥ 4,5:1, niente
//     sotto i 14 px, nessuno scorrimento orizzontale; le schermate vanno anche
//     nella cartella delle schermate della 0.65.0, per il Designer;
//  8  0 errori in console.
const fs = require('fs');
const path = require('path');
const { nuovoTelefono } = require('./aiuto');
const { SCANSIONE_TESTI } = require('./scansioni');

const CARTELLA = path.join(__dirname, 'materiale', 'schermate0650-home');
// Le schermate per il Designer (consegna 0.65.0): anche nella cartella data
// in COLLAUDI_SCHERMATE_DESIGNER, se c'è (il percorso del server non sta nel repo).
const CARTELLA_SERVER = process.env.COLLAUDI_SCHERMATE_DESIGNER || '';
const PC = { viewport: { width: 1920, height: 1080 }, isMobile: false, hasTouch: false };

const COLORI = {
  sal: { chiaro: '#9a5fd0', scuro: '#a576e8', scritta: { chiaro: '#000000', scuro: '#000000' } },
  segnalazioni: { chiaro: '#00889e', scuro: '#0a98ac', scritta: { chiaro: '#000000', scuro: '#000000' } },
  fatture: { chiaro: '#b9780a', scuro: '#b87c22', scritta: { chiaro: '#000000', scuro: '#000000' } },
  giri: { chiaro: '#2d5ac8', scuro: '#6787e2', scritta: { chiaro: '#ffffff', scuro: '#000000' } },
  decisioni: { chiaro: '#55636f', scuro: '#8e9bb5', scritta: { chiaro: '#ffffff', scuro: '#000000' } },
};

module.exports = {
  nome: 'Home per aree: una scheda per area, colori, riassunti, tre righe, Giri per PC (0.65.0)',

  async esegui({ browser, app, registro, aiuto }) {
    const t = await nuovoTelefono(browser, PC);
    try {
      await t.pagina.goto(`${app.indirizzo}/index.html#/home`);
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.waitForSelector('#vista');

      // La Home composta con dati inventati. `fatture` decide se l'area Fatture ha
      // qualcosa; `vuota` toglie tutto. L'ora dei giri è fissa (adesso).
      const componi = (opzioni = {}) => t.pagina.evaluate(async ({ fatture = true, vuota = false }) => {
        const home = await import('./core/home.js');
        const giri = await import('./core/giri.js');
        const sal = await import('./modules/sal/index.js');
        const segn = await import('./modules/segnalazioni/index.js');
        const ora = new Date();
        ora.setHours(10, 0, 0, 0);
        const fa = ore => new Date(ora.getTime() - ore * 3600000).toISOString();
        const giorni = n => new Date(ora.getTime() - n * 86400000).toISOString();
        const r = (titolo, sotto, g) => ({ href: '#/home', titolo, sotto, giorni: g });
        const moduli = vuota ? [
          { id: 'segnalazioni', inCima: async el => { el.innerHTML = ''; return true; }, zoneDaPc: ['tocca'] },
        ] : [
          // In ordine sparso: la Home li rimette nell'ordine delle aree.
          {
            id: 'stato-fatture', titolo: 'Stato fatture', icona: '🧾', zoneDaPc: ['tocca', 'girato'],
            inCima: async (el, { zona }) => {
              if (!fatture) el.innerHTML = '';
              else if (zona === 'girato') {
                el.innerHTML = home.riquadroRiepilogo({
                  id: 'fatture-girate', titolo: 'Che hai girato', altri: 'fatture', tutte: '#/home',
                  righe: [r('Fornitore di prova Alfa', 'n. 12 · girata a Operaio Uno', 3), r('Fornitore di prova Beta', 'n. 40 · girata a Operaio Due', 1)],
                });
              } else {
                // 0.65.1: il riassunto di questa parte è «N da verificare».
                el.innerHTML = home.riquadroRiepilogo({
                  id: 'fatture-da-validare', titolo: 'Da verificare', altri: 'fatture', tutte: '#/home',
                  righe: [r('Fornitore di prova Gamma', 'n. 7 · girata da Capo di prova', 2)],
                });
              }
              return true;
            },
          },
          {
            id: 'segnalazioni', titolo: 'Segnalazioni', icona: '📋', zoneDaPc: ['tocca', 'girato', 'cantieri'],
            inCima: async (el, { zona }) => {
              const aperte = [
                ...['MNG', 'MNG', 'MNG'].map((c, i) => ({ idSegnalazione: `a${i}`, stato: 'Aperta', commessa: c, toccaA: 'Altro' })),
                { idSegnalazione: 'b1', stato: 'Aperta', commessa: 'BRU', toccaA: 'Altro' },
                { idSegnalazione: 'm1', stato: 'Aperta', commessa: 'MAR', toccaA: 'Altro' },
              ];
              if (zona === 'girato') {
                el.innerHTML = segn.riquadroPassateDaTe([{
                  idSegnalazione: 'p1', stato: 'Aperta', titolo: 'Umidità e muffa', commessa: 'MAR', ambito: 'Alloggio', unita: '0.01', toccaA: 'Operaio Uno', ultimoIntervento: giorni(7),
                }]);
              } else if (zona === 'cantieri') {
                el.innerHTML = segn.riquadroAperteNeiCantieri(aperte, 'Io');
              } else el.innerHTML = '';
              return true;
            },
          },
          {
            id: 'decisioni', titolo: 'Decisioni', icona: '🧭', zoneDaPc: ['tocca'],
            inCima: async el => {
              el.innerHTML = home.riquadroRiepilogo({
                id: 'dec-home', titolo: 'Decisioni da prendere', tutte: '#/home', sempreTutte: true,
                righe: [1, 2, 3, 4, 5].map(n => ({ href: '#/home', sopra: 'App · prova', titolo: `Domanda di prova ${n}`, giorni: n })),
              });
              return true;
            },
          },
          {
            id: 'sal', titolo: 'SAL', icona: '📐', zoneDaPc: ['tocca', 'girato'],
            inCima: async (el, { zona }) => {
              el.innerHTML = zona === 'tocca' ? home.riquadroRiepilogo({
                id: 'sal-tocca', titolo: 'SAL che toccano a te', tutte: '#/home', tutteTesto: 'Vedi tutti',
                righe: [r('Fornitore di prova Gamma', 'MNG · SAL n. 19 · serve una tua verifica', 1), r('Fornitore di prova Gamma', 'TN1 · SAL n. 15 · serve una tua verifica', 1),
                  r('Fornitore di prova Delta', 'BRU · SAL n. 3 · serve una tua verifica', 0), r('Fornitore di prova Epsilon', 'MAR · SAL n. 7 · serve una tua verifica', 0)],
              }) + sal.riquadroSospese({ supervisiona: true, sospeseAperte: 2, sospeseFornitori: 1 }) : '';
              return true;
            },
          },
        ];
        giri.riquadroGiriHome.inCima = async el => {
          el.innerHTML = vuota ? '' : giri.riquadroGiri({
            giri: [
              { area: 'Fatture', giro: 'Validazione fatture', inizio: fa(26.5), esito: 'Ok', nonPartito: true, motivo: 'nonPartito', entro: fa(2), cadenzaOre: 24, pc: 'PC 24/7', orario: '07:30' },
              { area: 'SAL', giro: 'Conteggi dei SAL', inizio: fa(4), esito: 'Con avvisi', cadenzaOre: 24, pc: 'PC 24/7', orario: '06:00', avvisi: 3, riepilogo: '3 conteggi, 1 da guardare' },
              { area: 'Magazzino', giro: 'Giro serale del magazzino', inizio: fa(13), esito: 'Ok', cadenzaOre: 24, pc: 'PC 24/7', orario: '21:00' },
              { area: 'Sistema', giro: 'Estrattore del Piano', inizio: fa(2), esito: 'Fermo', cadenzaOre: 24, pc: 'PC di Francesco', orario: '08:00', daFare: 'La cartella del Piano non si apre: controllare la rete.' },
              { area: 'Fatture', giro: 'Copia delle fatture leggibili', inizio: fa(14), esito: 'Ok', cadenzaOre: 24, pc: 'PC di Francesco', orario: '20:00' },
            ],
          }, ora);
          return false;
        };
        const vista = document.querySelector('#vista');
        home.vistaHome(vista, moduli);
        await new Promise(x => setTimeout(x, 400));
        return true;
      }, opzioni);

      const leggi = () => t.pagina.evaluate(() => ({
        ordine: [...document.querySelectorAll('.home-aree > *')].map(e => (e.classList.contains('home-fuori-area') ? `fuori:${[...e.querySelectorAll('section')].map(s => s.id).join('+')}` : (e.dataset.area ? `${e.dataset.area}${e.hidden ? '(nascosta)' : ''}` : e.id || e.className))).filter(Boolean),
        aree: [...document.querySelectorAll('.area-scheda:not([hidden])')].map(a => {
          const e = a.querySelector('.area-etichetta');
          const cs = getComputedStyle(e);
          return {
            area: a.dataset.area, nome: e.textContent.trim(), riassunto: a.querySelector('.area-riassunto').textContent.trim(),
            fascia: getComputedStyle(a).borderTopColor, spessore: getComputedStyle(a).borderTopWidth,
            fondo: cs.backgroundColor, scritta: cs.color, alta: Math.round(e.getBoundingClientRect().height), angoli: cs.borderTopLeftRadius,
            px: cs.fontSize, peso: cs.fontWeight,
          };
        }),
        salTocca: (() => {
          const s = document.querySelector('#sal-tocca');
          return s && { titolo: s.querySelector('h2').textContent.replace(/\s+/g, ' ').trim(), righe: s.querySelectorAll('.rie-elenco .rie-riga').length, altri: (s.querySelector('.rie-altri') || {}).textContent };
        })(),
        decisioni: (() => {
          const s = document.querySelector('#dec-home');
          return s && { righe: s.querySelectorAll('.rie-elenco .rie-riga').length, altri: (s.querySelector('.rie-altri') || {}).textContent, fuori: !s.closest('.area-scheda') };
        })(),
        niente: Boolean(document.querySelector('#tocca-a-te-vuoto')),
      }));
      const esa = c => {
        const m = String(c).match(/\d+/g);
        return m ? `#${m.slice(0, 3).map(x => Number(x).toString(16).padStart(2, '0')).join('')}` : '';
      };
      const lum = h => {
        const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
        return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
      };
      const contrasto = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

      // IMPARATO (10/12/2026): il cambio di tema ridisegna la Home dalla rotta, con i
      // moduli veri e non con quelli finti: dopo ogni cambio di tema (e di finestra)
      // la si ricompone, se no schermate e controlli guardano un'altra Home.
      const conTema = async (tema, opzioni = {}) => {
        await t.pagina.evaluate(x => window.temaApp.imposta(x), tema);
        await t.pagina.waitForTimeout(200);
        await componi(opzioni);
        await t.pagina.waitForSelector('#riquadro-giri');
      };

      // --- 1-4 -----------------------------------------------------------------------
      registro.titolo('1 · Le aree in ordine, le Decisioni in testa, area grigia');
      await componi();
      await t.pagina.waitForSelector('#riquadro-giri');
      const h = await leggi();
      registro.dice('ordine', h.ordine.join(' → '));
      const accese = h.aree.map(a => a.area).join(',');
      registro.controlla('Decisioni in testa, nella sua area; poi SAL, Segnalazioni, Fatture, Giri; niente fuori dalle aree', h.ordine.filter(x => x !== 'fuori:')[0] === 'decisioni' && !h.ordine.some(x => /^fuori:./.test(x)) && accese === 'decisioni,sal,segnalazioni,fatture,giri' && h.decisioni && !h.decisioni.fuori, `${h.ordine.join(' → ')} | ${accese}`);
      registro.controlla('Magazzino non ha scheda (non disegna in Home)', !h.ordine.some(x => /^magazzino/.test(x)));

      for (const tema of ['chiaro', 'scuro']) {
        registro.titolo(`2 · Fascia ed etichetta nel colore dell'area, tema ${tema}`);
        await conTema(tema);
        const a = await leggi();
        registro.controlla(`tema ${tema}: le cinque aree ci sono (Decisioni e le quattro)`, a.aree.length === 5, a.aree.map(x => x.area).join(','));
        for (const x of a.aree) {
          const c = COLORI[x.area];
          registro.controlla(`${x.nome}: fascia di 6 px e etichetta in ${c[tema]}, scritta ${c.scritta[tema]}`,
            esa(x.fascia) === c[tema] && x.spessore === '6px' && esa(x.fondo) === c[tema] && esa(x.scritta) === c.scritta[tema], `${esa(x.fascia)} ${x.spessore} ${esa(x.fondo)} ${esa(x.scritta)}`);
          const k = contrasto(esa(x.fondo), esa(x.scritta));
          registro.controlla(`${x.nome}: scritta sull'etichetta ≥ 4,5:1 (${k.toFixed(1)})`, k >= 4.5);
          registro.controlla(`${x.nome}: etichetta alta 28, angoli 6, 15 px semibold`, x.alta === 28 && x.angoli === '6px' && x.px === '15px' && Number(x.peso) >= 600, `${x.alta} ${x.angoli} ${x.px} ${x.peso}`);
        }
      }
      await conTema('chiaro');

      registro.titolo('3 · I riassunti accanto alle etichette');
      const riass = Object.fromEntries(h.aree.map(a => [a.area, a.riassunto]));
      registro.dice('riassunti', riass);
      registro.controlla('SAL «4 SAL da fare · 2 righe da verificare»', riass.sal === '4 SAL da fare · 2 righe da verificare', riass.sal);
      registro.controlla('Segnalazioni «1 passata da te · 5 aperte nei tuoi cantieri»', riass.segnalazioni === '1 passata da te · 5 aperte nei tuoi cantieri', riass.segnalazioni);
      registro.controlla('Fatture «1 da verificare · 2 girate da te» (0.65.1: niente «da validare»)', riass.fatture === '1 da verificare · 2 girate da te', riass.fatture);
      registro.controlla('Giri «5 giri · 2 chiedono attenzione»', riass.giri === '5 giri · 2 chiedono attenzione', riass.giri);
      registro.controlla('Decisioni «5 decisioni da prendere»', riass.decisioni === '5 decisioni da prendere', riass.decisioni);

      registro.titolo('4 · Al massimo tre righe per parte');
      registro.controlla('«SAL che toccano a te · 4»: 3 righe e «Un altro SAL» (mai «Altri 1 SAL»)', h.salTocca && h.salTocca.titolo === 'SAL che toccano a te · 4' && h.salTocca.righe === 3 && /^Un altro SAL\s*›$/.test(h.salTocca.altri || ''), JSON.stringify(h.salTocca));
      const altri = await t.pagina.evaluate(async () => { const m = await import('./core/home.js'); return [1, 2, 5].map(n => m.fraseAltri(n, { titolo: 'SAL che toccano a te', tutteTesto: 'Vedi tutti' })); });
      registro.controlla('«Un altro SAL», «Altri 2 SAL», «Altri 5 SAL»', altri.join('|') === 'Un altro SAL|Altri 2 SAL|Altri 5 SAL', altri.join('|'));
      registro.controlla('Decisioni con 5 domande: 3 righe e «Altre 2 decisioni»', h.decisioni && h.decisioni.righe === 3 && /^Altre 2 decisioni\s*›$/.test(h.decisioni.altri || ''), JSON.stringify(h.decisioni));

      // --- 4b Giri: ogni riga ha › e si apre (0.65.1; Designer, punto 7) ---------------
      registro.titolo('4b · «Giri»: ogni riga ha › e si apre sul dettaglio dell\'ultima corsa');
      const righeGiri = await t.pagina.evaluate(() => [...document.querySelectorAll('#riquadro-giri .gir-riga')].map(r => ({
        giro: r.querySelector('.rie-titolo').textContent.trim(),
        apre: r.tagName === 'SUMMARY' && Boolean(r.closest('details.gir-voce')),
        freccia: Boolean(r.querySelector('.gir-apri svg')),
        esito: r.querySelector('.gir-esito').textContent.trim(),
      })));
      const gruppi = await t.pagina.evaluate(() => [...document.querySelectorAll('#riquadro-giri .gir-parte-testa')].map(x => x.textContent.replace(/\s+/g, ' ').trim()));
      registro.controlla('ogni gruppo conta le righe che ha sotto', gruppi.join(' | ') === 'Chiede attenzione · 2 | PC 24/7 · 2 | PC di Francesco · 1', gruppi.join(' | '));
      registro.controlla(`tutte le ${righeGiri.length} righe dei giri sono apribili e hanno ›`,
        righeGiri.length === 5 && righeGiri.every(x => x.apre && x.freccia), JSON.stringify(righeGiri));
      const selBolle = '#riquadro-giri details.gir-voce:has(.rie-titolo:text-is("Giro serale del magazzino"))';
      await t.pagina.click(`${selBolle} > summary`);
      const dettBolle = await t.pagina.$eval(selBolle, d => (d.open ? d.querySelector('.gir-dettaglio').innerText : '')).catch(() => '');
      registro.controlla('«Giro serale del magazzino» (Gira bene, senza note) si apre: ultima corsa con giorno e ora, PC, cadenza, senza ripetere l\'esito; «Il giro non ha lasciato note.»',
        /^Ultima corsa ieri alle \d\d:\d\d · PC 24\/7 · ogni giorno alle 21:00\n/.test(dettBolle) && !/Gira bene/.test(dettBolle) && /Il giro non ha lasciato note\./.test(dettBolle), dettBolle);
      await t.pagina.click(`${selBolle} > summary`);
      const selSal = '#riquadro-giri details.gir-voce:has(.rie-titolo:text-is("Conteggi dei SAL"))';
      await t.pagina.click(`${selSal} > summary`);
      const dettSal = await t.pagina.$eval(selSal, d => (d.open ? d.querySelector('.gir-dettaglio').innerText : '')).catch(() => '');
      registro.controlla('«Conteggi dei SAL» si apre con l\'ultima corsa e il riepilogo del giro, senza «non ha lasciato note»',
        righeGiri.some(x => x.giro === 'Conteggi dei SAL' && x.esito === 'Con avvisi · 3') && !/Con avvisi/.test(dettSal) && /^Ultima corsa oggi alle/.test(dettSal) && /3 conteggi, 1 da guardare/.test(dettSal) && !/non ha lasciato note/.test(dettSal), dettSal);
      await t.pagina.click(`${selSal} > summary`);
      const quanti = await t.pagina.evaluate(async () => {
        const { riquadroGiri } = await import('./core/giri.js');
        const prova = (n, opzioni) => {
          const el = document.createElement('div');
          el.innerHTML = riquadroGiri({ giri: Array.from({ length: n }, (_, i) => ({ giro: `Giro ${i}`, esito: 'Ok', inizio: '2026-12-10T08:00:00Z', cadenzaOre: 24, pc: 'PC 24/7' })) }, new Date('2026-12-10T09:00:00Z'), opzioni);
          const altri = el.querySelector('.gir-altri > summary');
          return `${el.querySelectorAll('.gir-parte > ul .gir-riga').length}${altri ? ` + ${altri.textContent.replace('›', '').trim()}` : ''}`;
        };
        return [prova(3), prova(4), prova(5), prova(5, { tutte: true })].join(', ');
      });
      registro.controlla('4c · Home: 3, 4, poi 3 e «Altri 2 giri»; pagina «Giri»: 5', quanti === '3, 4, 3 + Altri 2 giri, 5', quanti);

      // --- 7 Schermate ----------------------------------------------------------------
      let suServer = false;
      if (CARTELLA_SERVER) { try { fs.mkdirSync(CARTELLA_SERVER, { recursive: true }); suServer = true; } catch { suServer = false; } }
      registro.dice('schermate anche sul server', suServer ? CARTELLA_SERVER : 'no (COLLAUDI_SCHERMATE_DESIGNER vuota o non raggiungibile)');
      const guarda = async (nome, larghezza, altezza, temi = ['chiaro', 'scuro']) => {
        for (const tema of temi) {
          await t.pagina.setViewportSize({ width: larghezza, height: altezza });
          await t.pagina.waitForTimeout(300);
          await conTema(tema);
          const quante = (await leggi()).aree.length;
          registro.controlla(`${nome} a ${larghezza}, tema ${tema}: le cinque aree a video`, quante === 5, String(quante));
          const tx = await t.pagina.evaluate(SCANSIONE_TESTI);
          const largo = await t.pagina.evaluate(l => Math.max(document.documentElement.scrollWidth, window.innerWidth) - l, larghezza);
          const dove = `${nome} a ${larghezza}, tema ${tema}`;
          registro.controlla(`${dove}: ogni testo (${tx.misurati}) ≥ 4,5:1 (3:1 se grande)`, tx.misurati > 0 && tx.guasti.length === 0, tx.guasti.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.rapporto}`).join(' | '));
          registro.controlla(`${dove}: nessun testo sotto i 14 px`, tx.piccoli.length === 0, tx.piccoli.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.px}`).join(' | '));
          registro.controlla(`${dove}: nessuno scorrimento orizzontale`, largo <= 0, `${largo} px in più`);
          // La vista da PC scorre dentro sé: per la schermata intera si allunga la
          // finestra fino al fondo della Home, e la si ricompone.
          const fondo = await t.pagina.evaluate(() => { const v = document.querySelector('#vista'); return Math.ceil(v.getBoundingClientRect().top + v.scrollHeight + 24); });
          if (fondo > altezza) {
            await t.pagina.setViewportSize({ width: larghezza, height: fondo });
            await t.pagina.waitForTimeout(200);
            await componi();
            await t.pagina.waitForSelector('#riquadro-giri');
          }
          fs.mkdirSync(CARTELLA, { recursive: true });
          const file = `0650-home-${nome}-${larghezza}-${tema}.png`;
          await t.pagina.screenshot({ path: path.join(CARTELLA, file), fullPage: true });
          if (suServer) fs.copyFileSync(path.join(CARTELLA, file), path.join(CARTELLA_SERVER, file));
        }
        await t.pagina.setViewportSize({ width: larghezza, height: altezza });
        await conTema('chiaro');
      };
      registro.titolo('7 · Schermate: 1920 e 1536 in chiaro e in scuro');
      await guarda('quattro-aree', 1920, 1080);
      await guarda('quattro-aree', 1536, 864);

      // --- 5 Aree vuote ----------------------------------------------------------------
      registro.titolo('5 · Un\'area vuota non si mostra; nessuna area: «Niente tocca a te»');
      await t.pagina.setViewportSize(PC.viewport);
      await componi({ fatture: false });
      await t.pagina.waitForSelector('#riquadro-giri');
      const senzaF = await leggi();
      registro.controlla('Fatture senza niente: la scheda non c\'è, le altre sì', senzaF.aree.map(a => a.area).join(',') === 'decisioni,sal,segnalazioni,giri' && senzaF.ordine.includes('fatture(nascosta)'), senzaF.ordine.join(' → '));
      await componi({ vuota: true });
      await t.pagina.waitForSelector('#tocca-a-te-vuoto', { timeout: 5000 });
      const v = await leggi();
      registro.controlla('niente in nessuna area: nessuna scheda e «Niente tocca a te»', v.aree.length === 0 && v.niente, JSON.stringify(v.ordine));

      // --- 6 «Senza esito» lo dice la funzione -------------------------------------------------
      registro.titolo('6 · «Senza esito» e «Senza programma» li dice la funzione');
      const soglia = await t.pagina.evaluate(async () => {
        const g = await import('./core/giri.js');
        const corsa = altro => ({ giro: 'x', esito: 'Ok', cadenzaOre: 24, inizio: '2026-12-09T08:00:00Z', ...altro });
        return {
          senza: g.statoAVideo(corsa({ nonPartito: false })), con: g.statoAVideo(corsa({ nonPartito: true })), fermo: g.statoAVideo(corsa({ nonPartito: true, esito: 'Fermo' })),
          senzaProgramma: g.parolaStato(corsa({ nonPartito: true, motivo: 'senzaProgramma' })), parola: g.parolaStato(corsa({ nonPartito: true, motivo: 'maiPartito' })),
        };
      });
      registro.dice('soglia', soglia);
      registro.controlla('l\'app non calcola da sé: senza `nonPartito` «Gira bene», con «Senza esito» o «Senza programma»; una corsa ferma è «Errore»', soglia.senza === 'bene' && soglia.con === 'senzaEsito' && soglia.parola === 'Senza esito' && soglia.senzaProgramma === 'Senza programma' && soglia.fermo === 'errore', JSON.stringify(soglia));

      // Sopra le 24 ore la cadenza non si scrive, tranne la settimana; lo stato si calcola sempre sull'intervallo vero
      // (Responsabile App, 23/12/2026 10:05: con 120 e 8760 ore si leggeva «ogni 120 ore»).
      registro.titolo('6b · La cadenza dei giri che non corrono ogni giorno');
      const cadenze = await t.pagina.evaluate(async () => {
        const g = await import('./core/giri.js');
        const ora = Date.parse('2026-12-10T10:00:00Z');
        // La scheda del giro come si legge in Home, senza la data della corsa.
        const scheda = (cadenzaOre, oreFa, altro = {}) => {
          const el = document.createElement('div');
          el.innerHTML = g.riquadroGiri({ giri: [{ giro: 'x', esito: 'Ok', pc: 'PC 24/7', cadenzaOre, inizio: new Date(ora - oreFa * 3600000).toISOString(), ...altro }] }, ora);
          return { stato: el.querySelector('.gir-riga').dataset.stato, corsa: el.querySelector('.gir-corsa').textContent.replace(/^Ultima corsa il \S+ alle \S+/, '…'), motivo: (el.querySelector('.gir-motivo') || {}).textContent || '' };
        };
        return {
          senza: [25, 48, 120, 8760].map(h => scheda(h, 1)),
          senzaPc: scheda(120, 1, { pc: '' }), conOrario: scheda(120, 1, { orario: '07:30' }),
          settimana: [scheda(168, 1), scheda(168, 1, { orario: '7:30' })],
          comeOggi: [scheda(24, 0.1), scheda(24, 0.1, { orario: '07:30' }), scheda(1, 0.1), scheda(12, 0.1), scheda(0.5, 0.1)].map(x => x.corsa),
          prima: scheda(120, 119), dopo: scheda(120, 121),
        };
      });
      registro.controlla('25, 48, 120 e 8760 ore: nessuna cadenza e nessun resto nella frase', cadenze.senza.every(x => x.corsa === '… · PC 24/7 · Gira bene.') && cadenze.senzaPc.corsa === '… · Gira bene.' && cadenze.conOrario.corsa === '… · PC 24/7 · Gira bene.', [...cadenze.senza, cadenze.senzaPc, cadenze.conOrario].map(x => x.corsa).join(' | '));
      registro.controlla('168 ore: «ogni settimana», con e senza orario', cadenze.settimana.map(x => x.corsa).join('|') === '… · PC 24/7 · ogni settimana · Gira bene.|… · PC 24/7 · ogni settimana alle 07:30 · Gira bene.', cadenze.settimana.map(x => x.corsa).join(' | '));
      registro.controlla('24, 1, 12 e mezz\'ora: come prima', cadenze.comeOggi.join('|') === ['ogni giorno', 'ogni giorno alle 07:30', 'ogni ora', 'ogni 12 ore', 'ogni 30 minuti'].map(x => `… · PC 24/7 · ${x} · Gira bene.`).join('|'), cadenze.comeOggi.join(' | '));
      registro.controlla('120 ore: a 119 ore «Gira bene», a 121 «Non è partito», con la frase intera', cadenze.prima.stato === 'bene' && cadenze.dopo.stato === 'nonPartito' && cadenze.dopo.corsa === '… · PC 24/7 · Non è partito.' && /^Doveva ripartire entro (oggi|ieri) alle \d\d:\d\d e non ha scritto l'esito\.$/.test(cadenze.dopo.motivo), `${cadenze.prima.stato} · ${cadenze.dopo.stato} · ${cadenze.dopo.corsa} ${cadenze.dopo.motivo}`);

      // --- 7b Telefono ----------------------------------------------------------------
      // Dalla 0.66.5 (Francesco, 15/12/2026) la Home per aree è solo da PC: al
      // telefono «Solo i moduli, a tessere». Il collaudo 98 conta anche le chiamate.
      registro.titolo('7b · Telefono 360: nessuna scheda d\'area, solo le tessere');
      await t.pagina.setViewportSize({ width: 360, height: 780 });
      await t.pagina.goto(`${app.indirizzo}/index.html#/home`);
      await t.pagina.waitForSelector('#vista');
      // La Home vera finisce di disegnarsi prima di comporre quella finta.
      await t.pagina.waitForTimeout(1500);
      await componi();
      await t.pagina.waitForTimeout(500);
      const tel = await leggi();
      const telefono360 = await t.pagina.evaluate(() => ({
        aree: document.querySelectorAll('.home-aree, .area-scheda, #riquadro-giri').length,
        tessere: document.querySelectorAll('.griglia-moduli .tessera').length,
      }));
      registro.controlla('360: nessuna scheda d\'area né riquadro dei giri, le tessere sì',
        tel.aree.length === 0 && telefono360.aree === 0 && telefono360.tessere > 0, JSON.stringify(telefono360));

      registro.controlla('nessun errore in console', t.errori.length === 0, t.errori.slice(0, 5).join(' | '));
    } finally {
      await t.contesto.close().catch(() => {});
    }
  },
};
