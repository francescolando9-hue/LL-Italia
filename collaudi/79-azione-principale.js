// 79 — Usabilità 0.63.1 (parte B): l'azione principale si vede.
//
// Francesco, 09/12/2026 23:45: «bottoni poco evidenziati». Regole comuni
// della 0.63.1, scelte dal Designer il 09/12/2026 alle 23:55:
//   1  su ogni pagina che ha un'azione principale, il pulsante è pieno di
//      colore, alto almeno 44 al telefono, col testo leggibile sul suo fondo
//      (contrasto ≥ 4,5), chiaro e scuro, telefono 390 e PC 1920;
//   2  la prima azione principale sta nello schermo senza scorrere (in un
//      modulo da compilare l'invio sta in fondo: lì basta arrivarci);
//   3  i comandi della testata hanno la parola, non solo l'icona;
//   4  nei segmenti la parte scelta è piena del colore delle azioni, le altre
//      hanno il testo del colore normale;
//   5  sul PC a 1920 «Nuova segnalazione» non è tagliato.
//
// Dati finti dal banco di collaudo dell'usabilità (collaudi/banco-usabilita.js).

const { creaBanco, preparaDispositivo } = require('./banco-usabilita');

// Dalla 0.64.0 dentro il blocco di cinque porte (base … base+4): +2 e +3,
// come il 78, che chiude il suo banco prima.
const PORTA = (Number(process.env.COLLAUDI_PORTA) || 8123) + 2;
const TEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const PC = { viewport: { width: 1920, height: 1080 }, isMobile: false, hasTouch: false };

// Pagine con un'azione principale e il pulsante che la fa.
const PAGINE = [
  ['#/segnalazioni', '#nuova'],
  ['#/segnalazioni/nuova', null, 'in fondo'],
  ['#/bolle', null],
  ['#/foto', null],
  ['#/stato-fatture', '#sf-cerca'],
];

// Contrasto WCAG fra due colori «rgb(a)».
const MISURA = `
  const lum = c => {
    const [r, g, b] = (c.match(/[0-9.]+/g) || [0, 0, 0]).slice(0, 3).map(Number).map(v => {
      v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrasto = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
`;

module.exports = {
  nome: 'Azione principale: pulsante pieno, alto, leggibile, nello schermo; testata con parole; segmenti',

  async esegui({ browser, registro, aiuto }) {
    const banco = await creaBanco({ porta: PORTA });
    const base = banco.app.indirizzo;
    const tutti = [];
    const nuovo = async (opzioni, tema) => {
      const t = await aiuto.nuovoTelefono(browser, { ...opzioni, colorScheme: tema === 'scuro' ? 'dark' : 'light' });
      tutti.push(t);
      await preparaDispositivo(t.pagina, base, { tema });
      return t;
    };
    const vai = async (p, hash) => {
      await p.goto(`${base}/index.html${hash}`);
      await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
      await p.waitForTimeout(700);
    };

    try {
      for (const [nomeVista, opzioni, minimo] of [['telefono 390', TEL, 44], ['PC 1920', PC, 36]]) {
        for (const tema of ['chiaro', 'scuro']) {
          registro.titolo(`Azione principale, ${nomeVista}, ${tema}`);
          const t = await nuovo(opzioni, tema);
          const p = t.pagina;
          for (const [hash, scelto, inFondo] of PAGINE) {
            await vai(p, hash);
            const m = await p.evaluate(({ scelto, MISURA }) => {
              // eslint-disable-next-line no-new-func
              const { contrasto } = new Function(`${MISURA}; return { contrasto };`)();
              const visibile = b => { const r = b.getBoundingClientRect(); const s = getComputedStyle(b); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
              const b = scelto ? document.querySelector(scelto)
                : [...document.querySelectorAll('#vista .btn-primario, #vista .btn-successo')].find(visibile);
              if (!b || !visibile(b)) return { trovato: false };
              const r = b.getBoundingClientRect();
              const s = getComputedStyle(b);
              const pieno = !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor);
              return {
                trovato: true, testo: b.innerText.trim().slice(0, 40), h: Math.round(r.height),
                pieno, contrasto: Math.round(contrasto(s.color, s.backgroundColor) * 10) / 10,
                nelloSchermo: r.top >= 0 && r.bottom <= innerHeight,
                tagliato: b.scrollWidth > b.clientWidth + 1 || r.right > innerWidth,
              };
            }, { scelto, MISURA });
            if (inFondo && m.trovato && !m.nelloSchermo) {
              const sel = '#vista .btn-primario, #vista .btn-successo';
              await p.evaluate(x => [...document.querySelectorAll(x)].find(b => b.getBoundingClientRect().width > 0)
                .scrollIntoView({ block: 'end', behavior: 'instant' }), sel);
              await p.waitForTimeout(500);
              m.nelloSchermo = await p.evaluate(x => {
                const r = [...document.querySelectorAll(x)].find(b => b.getBoundingClientRect().width > 0).getBoundingClientRect();
                return r.top >= 0 && r.bottom <= innerHeight + 1;
              }, sel);
              m.inFondo = true;
            }
            registro.controlla(`${hash}: azione principale piena, alta ≥ ${minimo}, contrasto ≥ 4,5, ${inFondo ? 'raggiungibile in fondo' : 'nello schermo'}, non tagliata`,
              m.trovato && m.pieno && m.h >= minimo && m.contrasto >= 4.5 && m.nelloSchermo && !m.tagliato, JSON.stringify(m));
          }

          const testata = await p.evaluate(() => [...document.querySelectorAll('.comando-testata')]
            .filter(a => a.getBoundingClientRect().width > 0)
            .map(a => a.innerText.trim()));
          registro.controlla('comandi della testata con la parola', testata.length > 0 && testata.every(x => /[A-Za-zÀ-ú]{3,}/.test(x)), JSON.stringify(testata));

          await vai(p, '#/magazzino/CED/fornitori');
          const seg = await p.evaluate(({ MISURA }) => {
            // eslint-disable-next-line no-new-func
            const { contrasto } = new Function(`${MISURA}; return { contrasto };`)();
            const tutti = [...document.querySelectorAll('.mg-segmento, .segmenti > a, .segmenti > button')];
            const scelto = tutti.find(x => x.getAttribute('aria-current') === 'page' || x.getAttribute('aria-pressed') === 'true' || x.getAttribute('aria-selected') === 'true');
            const altro = tutti.find(x => x !== scelto);
            if (!scelto || !altro) return { trovato: false, quanti: tutti.length };
            const radice = getComputedStyle(document.documentElement);
            const prova = document.createElement('span');
            document.body.append(prova);
            prova.style.color = radice.getPropertyValue('--app-azione'); const azione = getComputedStyle(prova).color;
            prova.style.color = radice.getPropertyValue('--app-testo'); const testo = getComputedStyle(prova).color;
            prova.remove();
            const s = getComputedStyle(scelto); const a = getComputedStyle(altro);
            return {
              trovato: true, fondoScelto: s.backgroundColor, azione, testoAltro: a.color, testo,
              contrastoScelto: Math.round(contrasto(s.color, s.backgroundColor) * 10) / 10,
              h: Math.round(scelto.getBoundingClientRect().height),
            };
          }, { MISURA });
          registro.controlla('magazzino: segmento scelto pieno del colore delle azioni, gli altri col testo normale, ≥ 44',
            seg.trovato && seg.fondoScelto === seg.azione && seg.testoAltro === seg.testo && seg.contrastoScelto >= 4.5 && seg.h >= 44, JSON.stringify(seg));
          await t.contesto.close();
        }
      }

      const errori = tutti.flatMap(t => t.errori).filter(x => !/Failed to load resource/.test(x));
      registro.controlla('nessun errore in console', errori.length === 0, errori.slice(0, 5).join(' | '));
    } finally {
      for (const t of tutti) await t.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  },
};
