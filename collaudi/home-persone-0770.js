'use strict';
// La Home da PC composta con la shell vera e i riquadri veri dei moduli, riempiti con DATI
// INVENTATI, per tre persone finte (collaudo 123 e tavole 0.73.0):
//   - Laura  cinque aree: Decisioni, SAL, Segnalazioni, Fatture (con «scaduta il 17/12» in Da
//            pagare), Giri (un giro senza esito, uno in errore, uno con avvisi);
//   - Elena  tre aree: Decisioni, SAL, Segnalazioni;
//   - Paola  un'area: Fatture, col «9 da pagare».
// Come il collaudo 88: i moduli veri chiederebbero i dati alle funzioni, qui si dà loro la forma.
// Ritorna dopo che la Home ha finito di riempirsi.

async function componiHome(pagina, persona) {
  await pagina.evaluate(async persona => {
    const home = await import('./core/home.js');
    const giri = await import('./core/giri.js');
    const sal = await import('./modules/sal/index.js');
    const segn = await import('./modules/segnalazioni/index.js');
    const ora = new Date();
    ora.setHours(10, 0, 0, 0);
    const fa = ore => new Date(ora.getTime() - ore * 3600000).toISOString();
    const giorni = n => new Date(ora.getTime() - n * 86400000).toISOString();
    const r = (titolo, sotto, g, extra = {}) => ({ href: '#/home', titolo, sotto, giorni: g, ...extra });
    const ha = {
      Laura: ['decisioni', 'sal', 'segnalazioni', 'fatture', 'giri'],
      Elena: ['decisioni', 'sal', 'segnalazioni'],
      Paola: ['fatture'],
    }[persona];
    const moduli = [];
    if (ha.includes('fatture')) {
      moduli.push({
        id: 'stato-fatture', titolo: 'Stato fatture', icona: '🧾', zoneDaPc: ['tocca', 'girato'],
        inCima: async (el, { zona }) => {
          if (persona === 'Paola' || zona === 'girato') {
            el.innerHTML = persona === 'Paola' ? '' : home.riquadroRiepilogo({
              id: 'fatture-girate', titolo: 'Che hai girato', altri: 'fatture', tutte: '#/home',
              righe: [r('Fornitore di prova Alfa', 'n. 12 · girata a Operaio Uno', 3), r('Fornitore di prova Beta', 'n. 40 · girata a Operaio Due', 1)],
            });
          } else {
            el.innerHTML = home.riquadroRiepilogo({
              id: 'fatture-da-validare', titolo: 'Da verificare', altri: 'fatture', tutte: '#/home',
              righe: [r('Fornitore di prova Gamma', 'n. 7 · girata da Capo di prova', 2)],
            });
          }
          return true;
        },
      }, {
        id: 'da-pagare', titolo: 'Da pagare', icona: '💶', zoneDaPc: ['tocca'],
        inCima: async el => {
          el.innerHTML = home.riquadroRiepilogo({
            id: 'dp-home', titolo: 'Da pagare', altri: 'fatture', tutte: '#/home', tutteTesto: 'Vedi tutte',
            righe: persona === 'Paola'
              ? [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => r(`Fornitore di prova ${n}`, `n. ${n} · 1.${n}00,00 €`, 0, n === 1 ? { attesa: '⚠ scaduta il 17/12', livello: 'attenzione' } : {}))
              : [r('Fornitore di prova Delta', 'n. 31 · 2.480,00 €', 0, { attesa: '⚠ scaduta il 17/12', livello: 'attenzione' }), r('Fornitore di prova Epsilon', 'n. 55 · 640,00 €', 0)],
          });
          return true;
        },
      });
    }
    if (ha.includes('segnalazioni')) {
      moduli.push({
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
      });
    }
    if (ha.includes('decisioni')) {
      moduli.push({
        id: 'decisioni', titolo: 'Decisioni', icona: '🧭', zoneDaPc: ['tocca'],
        inCima: async el => {
          el.innerHTML = home.riquadroRiepilogo({
            id: 'dec-home', titolo: 'Decisioni da prendere', tutte: '#/home', sempreTutte: true,
            righe: [1, 2, 3].map(n => ({ href: '#/home', sopra: 'App · prova', titolo: `Domanda di prova ${n}: quale fornitore scegliamo per la fornitura?`, sotto: 'Consigliata: il secondo', giorni: n })),
          });
          return true;
        },
      });
    }
    if (ha.includes('sal')) {
      moduli.push({
        id: 'sal', titolo: 'SAL', icona: '📐', zoneDaPc: ['tocca', 'girato'],
        inCima: async (el, { zona }) => {
          el.innerHTML = zona === 'tocca' ? home.riquadroRiepilogo({
            id: 'sal-tocca', titolo: 'SAL che toccano a te', tutte: '#/home', tutteTesto: 'Vedi tutti',
            righe: [r('Fornitore di prova Gamma', 'MNG · SAL n. 19 · serve una tua verifica', 1), r('Fornitore di prova Gamma', 'TN1 · SAL n. 15 · serve una tua verifica', 1),
              r('Fornitore di prova Delta', 'BRU · SAL n. 3 · serve una tua verifica', 0), r('Fornitore di prova Epsilon', 'MAR · SAL n. 7 · serve una tua verifica', 0)],
          }) + sal.riquadroSospese({ supervisiona: true, sospeseAperte: 2, sospeseFornitori: 1 }) : '';
          return true;
        },
      });
    }
    giri.riquadroGiriHome.inCima = async el => {
      el.innerHTML = !ha.includes('giri') ? '' : giri.riquadroGiri({
        giri: [
          { area: 'Fatture', giro: 'Validazione fatture', inizio: fa(26.5), esito: 'Ok', nonPartito: true, motivo: 'nonPartito', entro: fa(2), cadenzaOre: 24, pc: 'PC 24/7', orario: '07:30' },
          { area: 'SAL', giro: 'Conteggi dei SAL', inizio: fa(4), esito: 'Con avvisi', cadenzaOre: 24, pc: 'PC 24/7', orario: '06:00', avvisi: 3, riepilogo: '3 conteggi, 1 da guardare' },
          { area: 'Magazzino', giro: 'Giro serale del magazzino', inizio: fa(13), esito: 'Ok', cadenzaOre: 24, pc: 'PC 24/7', orario: '21:00' },
          { area: 'Sistema', giro: 'Estrattore del Piano', inizio: fa(2), esito: 'Fermo', cadenzaOre: 24, pc: 'PC di Francesco', orario: '08:00', daFare: 'Cartella non raggiungibile: lo riavvia chi tiene i giri.' },
          { area: 'Fatture', giro: 'Copia delle fatture leggibili', inizio: fa(40), esito: 'Ok', nonPartito: true, motivo: 'nonPartito', entro: fa(2), cadenzaOre: 24, pc: 'PC di Francesco', orario: '20:00' },
        ],
      }, ora);
      return false;
    };
    home.vistaHome(document.querySelector('#vista'), moduli);
    await new Promise(x => setTimeout(x, 400));
  }, persona);
  if (persona === 'Laura') await pagina.waitForSelector('#riquadro-giri');
  else await pagina.waitForTimeout(300);
}

// Dove stanno le schede d'area (x, y, larghezza) e gli eventuali scarti dalla griglia.
const leggiPosizioni = pagina => pagina.evaluate(() => {
  const casa = document.querySelector('.home-aree');
  const cr = casa.getBoundingClientRect();
  return {
    larghezzaFinestra: window.innerWidth,
    scorrimentoOrizzontale: Math.max(document.documentElement.scrollWidth, window.innerWidth) - window.innerWidth,
    colonne: getComputedStyle(casa).gridTemplateColumns.split(' ').filter(Boolean).length,
    aree: [...document.querySelectorAll('.area-scheda:not([hidden])')].map(a => {
      const b = a.getBoundingClientRect();
      return { area: a.dataset.area, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
    }),
    casa: { x: Math.round(cr.x), w: Math.round(cr.width) },
    vista: (() => { const b = document.querySelector('#vista').getBoundingClientRect(); return { x: Math.round(b.x), w: Math.round(b.width) }; })(),
  };
});

module.exports = { componiHome, leggiPosizioni };
