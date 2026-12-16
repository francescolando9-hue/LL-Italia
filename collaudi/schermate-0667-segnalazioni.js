// Le schermate della 0.66.7 per il Designer, Segnalazioni (proposte 1A, 2A,
// 4A del 15/12/2026): la serie completa, ogni stato in chiaro e in scuro, a
// 390 px (telefono) e a 1536 px (PC), più 1700 px (PC largo, solo chiaro).
// Non è un collaudo (non comincia con un numero): si lancia a mano.
//
//   node collaudi/materiale.js            (una volta, se manca il materiale)
//   NODE_PATH=…/collaudi/node_modules COLLAUDI_PORTA=8159 node collaudi/schermate-0667-segnalazioni.js
//
// Il banco è quello del collaudo 103: funzioni VERE (identità, accesso, regole,
// to do) su tabelle e archivio in memoria. Persone e dati inventati: Mario
// Rossi (supervisiona), Operaio Uno, Operaio Due; ognuno con un telefono
// (390) e un PC (1536), perché la forma dell'app la decide la larghezza e
// «Cambiata» vive nel dispositivo.
//
// Escono in `collaudi/materiale/schermate0667-segnalazioni-serie/`, a pagina
// intera, col nome <Schermata><390|1536|1700><Chiaro|Scuro>.png; in più
// `Contrasti.txt` (pillola «Cambiata», colori calcolati) e `Esiti.txt` (cosa
// c'era a schermo quando si è scattato).
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

process.env.COLLAUDI_PORTA = process.env.COLLAUDI_PORTA || '8159';
const aiuto = require('./aiuto');

const TOKEN = 'LLI-SEGN-schermate-0667';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false, locale: 'it-IT' };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'it-IT' };
const MARIO = 'Mario Rossi';
const UNO = 'Operaio Uno';
const DUE = 'Operaio Due';
const PERSONE = [
  { nome: MARIO, ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve', 'coordina', 'amministra'] },
  { nome: UNO, ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve'] },
  { nome: DUE, ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve'] },
];
const S1 = 'seg-macchia-0667s';
const S2 = 'seg-tenuta-0667s';
const S3 = 'seg-serramento-0667s';
const S5 = 'seg-citofono-0667s';
const USCITA = path.join(__dirname, 'materiale', 'schermate0667-segnalazioni-serie');
const COMMESSA = 'MAR';
const NOTE = [
  'Macchia scura sul soffitto del bagno, forse perdita dal piano di sopra.',
  'Ho controllato il bagno di sopra: niente perdite.',
  'Scarico in colonna rifatto. Manca da ritinteggiare il soffitto.',
  'Io non tinteggio: decidi tu a chi darla.',
  'Ritinteggia il soffitto del bagno dopo la riparazione.',
];

function fraGiorni(giorni) {
  const d = new Date();
  d.setDate(d.getDate() + giorni);
  const p = n => String(n).padStart(2, '0');
  return { campo: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, breve: `${p(d.getDate())}/${p(d.getMonth() + 1)}` };
}

// Rapporto di contrasto WCAG 2.x fra due colori [r, g, b] 0–255.
function luminanza([r, g, b]) {
  const c = v => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
}
function contrasto(a, b) {
  const [l1, l2] = [luminanza(a), luminanza(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

async function principale() {
  fs.mkdirSync(USCITA, { recursive: true });
  const esiti = [];
  const nota = (...x) => { const r = x.join(' '); esiti.push(r); console.log(r); };
  const base = path.join(__dirname, '..', 'funzioni');
  const imp = f => import(pathToFileURL(path.join(base, f)).href);
  const idMod = await imp('src/identita.js');
  const { creaAccesso } = await imp('src/accesso.js');
  const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
  const regole = await imp('src/regole.js');
  const { creaMemoria } = await imp('src/memoria.js');
  const archivio = creaMemoria();
  const identita = idMod.creaIdentita({
    dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
  });
  const acc = creaAccesso({ identita, token: TOKEN });

  const statico = await aiuto.avviaStatico();
  const flow = await aiuto.avviaFlow();
  flow.azzera();
  flow.stato.stato = 200;
  flow.stato.risposte = async (dati, _n, url) => {
    if (url.startsWith('/accesso')) return acc.gestisci(dati);
    if (url.startsWith('/segnalazioni-ricevitore')) return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
    return regole.leggi(dati, archivio, { token: TOKEN, identita });
  };
  // Il browser come quello dei collaudi, ma in italiano: il campo data si
  // legge GG/MM/AAAA come su un telefono italiano (con `locale` del contesto
  // soltanto, Chromium lo disegna MM/GG/AAAA).
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--lang=it-IT'] });
  const indirizzo = statico.indirizzo;
  const iniziali = await identita.elencoPersone();
  const idDi = nome => iniziali.find(p => p.nome === nome).id;
  const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
  const tutti = [];

  async function dispositivo(nome, opzioni, etichetta) {
    const t = await aiuto.nuovoTelefono(browser, opzioni);
    tutti.push(t);
    await t.pagina.goto(indirizzo + '/index.html');
    await aiuto.attendiInstallazione(t.pagina);
    await t.pagina.evaluate(({ s, n }) => {
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: n }));
      localStorage.setItem('llitalia.tema', 'chiaro');
    }, { s: segn, n: nome });
    const impronta = await t.pagina.evaluate(async n => {
      const a = await import('./core/accesso.js');
      const { idDispositivo } = await import('./core/dispositivo.js');
      await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
      return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
    }, etichetta);
    const riga = await identita.dispositivo(impronta);
    await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(nome) });
    await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
    await t.pagina.reload();
    t.larghezza = opzioni.viewport.width;
    return t;
  }

  let numeroPasso = 0;
  const passoFirmato = (p, campi) => p.evaluate(async c => {
    const a = await import('./core/accesso.js');
    const s = JSON.parse(localStorage.getItem('llitalia.segnalazioni'));
    // L'ora col fuso del telefono, come la manda l'app (il server tiene le
    // cifre dell'ora vista sul telefono): con `toISOString()` dopo mezzanotte
    // la scheda direbbe l'ora UTC e l'elenco «da ieri».
    const ora = new Date();
    const p2 = n => String(Math.abs(n)).padStart(2, '0');
    const scarto = -ora.getTimezoneOffset();
    const locale = `${ora.getFullYear()}-${p2(ora.getMonth() + 1)}-${p2(ora.getDate())}T${p2(ora.getHours())}:${p2(ora.getMinutes())}:${p2(ora.getSeconds())}${scarto >= 0 ? '+' : '-'}${p2(Math.trunc(scarto / 60))}:${p2(scarto % 60)}`;
    const corpo = await a.conFirma({
      token: s.token, passaA: '', titolo: 'Macchia sul soffitto del bagno', testo: 'Prova', commessa: 'MAR', ambito: 'Alloggio', piano: '', unita: '1A', parteComune: '',
      dataIntervento: locale, idDispositivo: 'dispositivo-prova-0667s', versioneApp: '0.66.7', foto: [], ...c,
    }, 'segnalazioni');
    const r = await fetch(s.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    let esito = '';
    try { esito = (await r.json()).esito || ''; } catch { esito = ''; }
    return { stato: r.status, esito };
  }, { idClient: `cli-0667s-${String(++numeroPasso).padStart(3, '0')}`, ...campi });
  const riga = id => [...archivio.segnalazioni.values()].find(r => r.IdSegnalazione === id) || {};
  const attendi = async (cond, ms = 20000) => {
    const fine = Date.now() + ms;
    while (Date.now() < fine) {
      if (await cond()) return true;
      await new Promise(r => setTimeout(r, 200));
    }
    return Boolean(await cond());
  };
  const testo = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
  let giro = 0;
  const apriElenco = async p => {
    await p.goto(`${indirizzo}/index.html#/segnalazioni?t=${++giro}`);
    await p.waitForSelector('#aggiorna', { timeout: 15000 });
    await aiuto.attendi(p, () => /aggiornato/.test((document.querySelector('#segn-lettura') || {}).innerText || ''), 'elenco letto', 20000);
    await p.click('#aggiorna');
    await aiuto.attendi(p, () => /aggiornato/.test((document.querySelector('#segn-lettura') || {}).innerText || ''), 'elenco riletto', 20000);
    await p.waitForTimeout(300);
  };
  const apriScheda = async (p, id) => {
    await p.goto(`${indirizzo}/index.html#/segnalazioni/scheda?id=${id}&t=${++giro}`);
    await p.waitForSelector('#segn-titolo-scheda', { timeout: 15000 });
    await p.waitForTimeout(400);
  };
  const tema = async (p, t) => { await p.evaluate(x => window.temaApp.imposta(x), t); await p.waitForTimeout(250); };
  // Pagina intera davvero: da PC elenco e scheda scorrono dentro i loro
  // riquadri, e `fullPage` da solo prende soltanto la finestra; al telefono la
  // barra fissa «Passa» finirebbe a metà dell'immagine. Si allunga la finestra
  // finché nessun riquadro scorre più, si scatta, e si rimette com'era.
  const scatta = async (t, nome, larghezza = t.larghezza) => {
    const p = t.pagina;
    const file = `${nome}${larghezza}${(await p.evaluate(() => document.documentElement.dataset.tema || 'chiaro')) === 'scuro' ? 'Scuro' : 'Chiaro'}.png`;
    const prima = p.viewportSize();
    for (let i = 0; i < 4; i++) {
      const serve = await p.evaluate(() => {
        let extra = 0;
        for (const e of document.querySelectorAll('body *')) {
          const s = getComputedStyle(e);
          if (/(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1) extra = Math.max(extra, e.scrollHeight - e.clientHeight);
        }
        return Math.max(document.documentElement.scrollHeight, window.innerHeight + extra);
      });
      const altezza = Math.min(serve, 8000);
      if (altezza <= p.viewportSize().height) break;
      await p.setViewportSize({ width: prima.width, height: altezza });
      await p.waitForTimeout(300);
    }
    await p.screenshot({ path: path.join(USCITA, file), fullPage: true });
    if (p.viewportSize().height !== prima.height) { await p.setViewportSize(prima); await p.waitForTimeout(200); }
    return file;
  };
  // Chiaro e scuro dello stesso stato; si torna al chiaro.
  const dueTemi = async (t, nome) => {
    await tema(t.pagina, 'chiaro');
    const a = await scatta(t, nome);
    await tema(t.pagina, 'scuro');
    const b = await scatta(t, nome);
    await tema(t.pagina, 'chiaro');
    nota(`  ${a}, ${b}`);
  };
  const passo = async (titolo, fn) => {
    nota(`\n== ${titolo}`);
    try { await fn(); } catch (e) {
      const dove = (e.stack || '').split('\n').find(r => r.includes('schermate-0667-segnalazioni.js')) || '';
      nota(`  ESPLOSO: ${e.message.split('\n')[0]} ${dove.trim()}`);
    }
  };

  const data = fraGiorni(7);
  const data2 = fraGiorni(9);
  const M = await dispositivo(MARIO, PC, 'PC di Mario Rossi');
  const MT = await dispositivo(MARIO, TELEFONO, 'Telefono di Mario Rossi');
  const U = await dispositivo(UNO, TELEFONO, 'Telefono di Operaio Uno');
  const UP = await dispositivo(UNO, PC, 'PC di Operaio Uno');
  const D = await dispositivo(DUE, TELEFONO, 'Telefono di Operaio Due');
  const DP = await dispositivo(DUE, PC, 'PC di Operaio Due');
  const m = M.pagina;
  const u = U.pagina;
  const d = D.pagina;

  try {
    // --- La storia -------------------------------------------------------------
    await passo('Storia di partenza: S1 a Operaio Uno, S3 e S5 aperte da Operaio Uno', async () => {
      const a = await passoFirmato(m, { azione: 'apertura', idSegnalazione: S1, operatore: MARIO, passaA: UNO, testo: NOTE[0] });
      const b = await passoFirmato(u, { azione: 'apertura', idSegnalazione: S3, operatore: UNO, passaA: DUE, titolo: 'Infiltrazione dal serramento', unita: '1B', testo: 'Acqua sotto la porta finestra della camera quando piove.' });
      const c = await passoFirmato(u, { azione: 'apertura', idSegnalazione: S5, operatore: UNO, passaA: MARIO, titolo: 'Citofono muto', unita: '2A', testo: 'Il citofono non suona.' });
      nota(`  esiti ${JSON.stringify([a, b, c])}; S1 tocca a ${riga(S1).ToccaA}`);
      for (const t of [U, UP]) await apriElenco(t.pagina);
      // Dai pulsanti, come nel collaudo 103: nasce il to do, che la storia mostra sotto il passo.
      await apriScheda(u, S1);
      await u.fill('#a-testo', NOTE[1]);
      await u.selectOption('#a-passa', DUE);
      await u.click('#passa');
      await attendi(() => riga(S1).ToccaA === DUE, 30000);
      for (const t of [U, UP]) await apriElenco(t.pagina);
      // Un altro (Operaio Due) la ripassa a Operaio Uno: per Operaio Uno è «Cambiata».
      await passoFirmato(d, { azione: 'passaggio', idSegnalazione: S1, operatore: DUE, passaA: UNO, testo: NOTE[2] });
      nota(`  S1 tocca a ${riga(S1).ToccaA}`);
    });

    // --- 1 Elenco con «tocca a …» e «Cambiata» ---------------------------------
    const contrasti = [];
    await passo('1 Elenco con «tocca a …» e la pillola «Cambiata»', async () => {
      for (const t of [U, UP]) {
        await apriElenco(t.pagina);
        const righe = await t.pagina.evaluate(() => [...document.querySelectorAll('a.segn-riga')].map(a => a.innerText.replace(/\s+/g, ' ').trim()));
        nota(`  ${t.larghezza}: ${JSON.stringify(righe)}`);
        for (const x of ['chiaro', 'scuro']) {
          await tema(t.pagina, x);
          const c = await t.pagina.evaluate(() => {
            const pill = document.querySelector('.segn-cambiata');
            if (!pill) return null;
            const tela = document.createElement('canvas'); tela.width = 1; tela.height = 1;
            const g = tela.getContext('2d', { willReadFrequently: true });
            const rgba = css => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = css; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data]; };
            let e = pill;
            let fondo = 'rgba(0, 0, 0, 0)';
            while (e) { const f = getComputedStyle(e).backgroundColor; if (rgba(f)[3] > 0) { fondo = f; break; } e = e.parentElement; }
            const s = getComputedStyle(pill);
            let e2 = pill.parentElement;
            let fondoRiga = 'rgba(0, 0, 0, 0)';
            while (e2) { const f = getComputedStyle(e2).backgroundColor; if (rgba(f)[3] > 0) { fondoRiga = f; break; } e2 = e2.parentElement; }
            return { testo: pill.innerText.trim(), colore: s.color, fondo, bordo: s.borderTopColor, fondoRiga, rgbTesto: rgba(s.color), rgbFondo: rgba(fondo), rgbBordo: rgba(s.borderTopColor), rgbFondoRiga: rgba(fondoRiga), corpo: s.fontSize, peso: s.fontWeight };
          });
          if (c) {
            contrasti.push({ larghezza: t.larghezza, tema: x, ...c, testoFondo: contrasto(c.rgbTesto, c.rgbFondo), bordoRiga: contrasto(c.rgbBordo, c.rgbFondoRiga) });
          } else nota(`  ${t.larghezza} ${x}: pillola «Cambiata» NON trovata`);
        }
        await tema(t.pagina, 'chiaro');
        await dueTemi(t, 'Elenco');
      }
      // 8 PC largo: l'elenco a 1700, solo chiaro.
      await UP.pagina.setViewportSize({ width: 1700, height: 900 });
      await UP.pagina.waitForTimeout(500);
      nota(`  ${await scatta(UP, 'Elenco', 1700)}`);
      await UP.pagina.setViewportSize({ width: 1536, height: 864 });
      await UP.pagina.waitForTimeout(300);
    });
    const righeContrasti = contrasti.map(c => `${c.larghezza} px, ${c.tema}: testo ${c.colore} su fondo ${c.fondo} = ${c.testoFondo.toFixed(2)}:1 (AA testo normale 4.5:1 ${c.testoFondo >= 4.5 ? 'sì' : 'NO'}); `
      + `bordo ${c.bordo} sul fondo della riga ${c.fondoRiga} = ${c.bordoRiga.toFixed(2)}:1 (componenti non testuali 3:1 ${c.bordoRiga >= 3 ? 'sì' : 'NO'}); corpo ${c.corpo}, peso ${c.peso}, testo «${c.testo}»`);
    fs.writeFileSync(path.join(USCITA, 'Contrasti.txt'), [
      'Pillola «Cambiata» nell\'elenco delle segnalazioni (0.66.7): colori calcolati (getComputedStyle), contrasto WCAG 2.x.',
      'Il fondo è il primo fondo non trasparente risalendo dalla pillola; il bordo si misura sul fondo della riga che la contiene.',
      `Misurato il ${new Date().toLocaleString('it-IT')} da collaudi/schermate-0667-segnalazioni.js.`,
      '',
      ...righeContrasti,
      '',
    ].join('\n'));
    nota(righeContrasti.join('\n'));

    // --- 3 «Cambiata mentre la guardavi» ---------------------------------------
    await passo('3 «Cambiata mentre la guardavi: ora tocca a …»', async () => {
      // Operaio Uno la apre (sparisce «Cambiata») e la passa a Mario Rossi.
      for (const t of [U, UP]) await apriScheda(t.pagina, S1);
      await passoFirmato(u, { azione: 'passaggio', idSegnalazione: S1, operatore: UNO, passaA: MARIO, testo: NOTE[3] });
      for (const t of [U, UP]) await apriElenco(t.pagina);
      // Mario Rossi, da PC, la passa a Operaio Due con la data prevista.
      await apriElenco(m);
      await apriScheda(m, S1);
      await m.waitForSelector('#a-passa');
      await m.fill('#a-testo', NOTE[4]);
      await m.selectOption('#a-passa', DUE);
      await m.fill('#a-data-prevista', data2.campo);
      await m.click('#passa');
      await attendi(() => riga(S1).ToccaA === DUE, 30000);
      nota(`  S1 tocca a ${riga(S1).ToccaA}`);
      for (const t of [U, UP]) {
        await t.pagina.goto(`${indirizzo}/index.html#/segnalazioni/scheda?id=${S1}&t=${++giro}`);
        const ok = await attendi(async () => (await testo(t.pagina, '#segn-cambiata')) !== '', 15000);
        nota(`  ${t.larghezza}: «${await testo(t.pagina, '#segn-cambiata')}» ${ok ? '' : '(avviso NON comparso)'}`);
        await t.pagina.waitForTimeout(300);
        await dueTemi(t, 'SchedaCambiataMentre');
      }
    });

    // --- 2 Scheda passata fra più persone ---------------------------------------
    await passo('2 Scheda: «Tocca a», «Ultimo passaggio», «Il tuo intervento», «Storia · 5 passaggi» aperta', async () => {
      for (const t of [D, DP]) {
        await apriElenco(t.pagina);
        await apriScheda(t.pagina, S1);
        await aiuto.attendi(t.pagina, () => document.querySelectorAll('#segn-storia > li').length >= 5, 'storia letta', 20000).catch(() => {});
        await t.pagina.waitForTimeout(600);
        const sc = await t.pagina.evaluate(() => {
          const x = s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
          const st = document.querySelector('#segn-interventi');
          return {
            dati: [...document.querySelectorAll('.segn-dati > div')].map(r => r.innerText.replace(/\s+/g, ' ').trim()),
            ultimo: x('#segn-ultimo'), intervento: x('#segn-azioni h2, #segn-azioni h3'), storia: x('#segn-interventi > summary'), aperta: Boolean(st && st.open),
          };
        });
        nota(`  ${t.larghezza}: ${JSON.stringify(sc)}`);
        await dueTemi(t, 'Scheda');
      }
      await DP.pagina.setViewportSize({ width: 1700, height: 900 });
      await DP.pagina.waitForTimeout(500);
      nota(`  ${await scatta(DP, 'Scheda', 1700)}`);
      await DP.pagina.setViewportSize({ width: 1536, height: 864 });
    });

    // --- 4 «Aperta da … il …» -----------------------------------------------------
    await passo('4 Mai passata: «Aperta da … il …»', async () => {
      const r = await passoFirmato(m, { azione: 'apertura', idSegnalazione: S2, operatore: MARIO, passaA: '', titolo: 'Ringhiera del balcone allentata', unita: '3A', testo: 'La ringhiera del balcone si muove.' });
      nota(`  esito ${JSON.stringify(r)}; tocca a ${riga(S2).ToccaA}`);
      for (const t of [MT, M]) {
        await apriElenco(t.pagina);
        await apriScheda(t.pagina, S2);
        await aiuto.attendi(t.pagina, () => /la apre/.test((document.querySelector('#segn-storia') || {}).innerText || ''), 'storia di S2', 20000).catch(() => {});
        await t.pagina.waitForTimeout(300);
        nota(`  ${t.larghezza}: «${await testo(t.pagina, '#segn-ultimo')}» | «${await testo(t.pagina, '#segn-interventi > summary')}»`);
        await dueTemi(t, 'SchedaApertaDa');
      }
    });

    // --- 6 Nuova con la data prevista: «Nasce un to do per …, entro il …» ---------
    const compila = async (p, inPc, conData) => {
      const q = inPc ? '#pc-nuova ' : '';
      await p.goto(`${indirizzo}/index.html#/segnalazioni/nuova?t=${++giro}`);
      await p.waitForSelector(`${q}#commessa`);
      await p.selectOption(`${q}#commessa`, COMMESSA);
      await p.check(`${q}input[name="ambito"][value="Alloggio"]`);
      await p.waitForSelector(`${q}#unita`);
      await p.selectOption(`${q}#unita`, { index: 1 });
      await p.fill(`${q}#titolo`, 'Crepa nel muro del soggiorno');
      await p.fill(`${q}#testo`, 'Crepa sottile sopra la porta del soggiorno.');
      await p.selectOption(`${q}#passa-a`, DUE);
      if (conData) await p.fill(`${q}#n-data-prevista`, data.campo);
      await p.evaluate(() => document.activeElement && document.activeElement.blur());
      await p.waitForTimeout(200);
    };
    await passo('6 Nuova segnalazione con la data prevista: la riga del to do con la scadenza', async () => {
      for (const t of [U, UP]) {
        await compila(t.pagina, t.larghezza > 1000, true);
        nota(`  ${t.larghezza}: «${await testo(t.pagina, '#todo-previsto')}»`);
        await dueTemi(t, 'NuovaScadenza');
      }
    });

    // --- 7 Nuova segnalazione: «Per inviare mancano: …» ---------------------------
    await passo('7 Nuova segnalazione: «Per inviare mancano: …» e il salto al primo campo', async () => {
      for (const t of [U, UP]) {
        const p = t.pagina;
        const q = t.larghezza > 1000 ? '#pc-nuova ' : '';
        await p.goto(`${indirizzo}/index.html#/segnalazioni/nuova?t=${++giro}`);
        await p.waitForSelector(`${q}#commessa`);
        await p.fill(`${q}#titolo`, 'Crepa nel muro del soggiorno');
        // Invia è spento finché manca qualcosa (come in Foto): si tocca la frase,
        // che porta al primo campo che manca.
        await p.click('#errore-nuova .segn-motivo', { timeout: 5000 }).catch(() => nota('  motivo non trovato'));
        await p.waitForTimeout(500);
        const st = await p.evaluate(() => {
          const e = document.querySelector('#errore-nuova');
          const att = document.activeElement;
          return { frase: e && !e.classList.contains('nascosto') ? e.innerText.trim() : '', fuoco: att ? (att.id || att.name || att.tagName) : '' };
        });
        nota(`  ${t.larghezza}: frase «${st.frase}», fuoco su «${st.fuoco}»`);
        await dueTemi(t, 'NuovaMancano');
      }
    });

    // --- 5 Coda, «Non accettati», «Togli la riga» ---------------------------------
    await passo('5 Coda: «To do per te: …» nella seconda riga del passo', async () => {
      for (const t of [U, UP]) {
        const p = t.pagina;
        const q = t.larghezza > 1000 ? '#pc-nuova ' : '';
        await t.contesto.setOffline(true);
        await p.goto(`${indirizzo}/index.html#/segnalazioni/nuova?t=${++giro}`);
        await p.waitForSelector(`${q}#commessa`);
        await p.selectOption(`${q}#commessa`, COMMESSA);
        await p.check(`${q}input[name="ambito"][value="Alloggio"]`);
        await p.waitForSelector(`${q}#unita`);
        await p.selectOption(`${q}#unita`, { index: 2 });
        const daPc = t.larghezza > 1000;
        await p.fill(`${q}#titolo`, daPc ? 'Presa del soggiorno senza corrente' : 'Presa del bagno senza corrente');
        await p.fill(`${q}#testo`, daPc ? 'La presa vicino alla finestra non dà corrente.' : 'La presa vicino al lavabo non dà corrente.');
        await p.click('#invia-segnalazione');
        await p.waitForSelector('#segn-coda', { timeout: 15000 });
        await p.waitForTimeout(400);
        nota(`  ${t.larghezza}: ${JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('#segn-coda .segn-passo')].map(li => li.innerText.replace(/\s+/g, ' ').trim())))}`);
        await dueTemi(t, 'Coda');
        await t.contesto.setOffline(false);
        await p.evaluate(async () => (await import('./modules/segnalazioni/invio.js')).avvia());
        await attendi(() => p.evaluate(async () => (await (await import('./modules/segnalazioni/coda.js')).elenca()).every(x => x.stato === 'inviata')), 30000);
      }
    });

    await passo('5 «Non accettati · N», un solo segno di apertura; «Togli la riga» → «Riga tolta: non si rimanda niente.» con «Annulla»', async () => {
      for (const t of [U, UP]) {
        const p = t.pagina;
        await p.evaluate(async ({ commessa, s1 }) => {
          const coda = await import('./modules/segnalazioni/coda.js');
          const invio = await import('./modules/segnalazioni/invio.js');
          const blob = await new Promise(r => { const c = document.createElement('canvas'); c.width = 8; c.height = 8; c.toBlob(r, 'image/jpeg', 0.8); });
          const todo = { destinatario: 'Persona Spenta', assegnatario: 'persona.spenta@example.com', perConto: '', scadenza: '' };
          await coda.accoda({ azione: 'apertura', autore: 'Operaio Uno', passaA: 'Persona Spenta', titolo: 'Porta che non chiude', testo: 'La porta di casa non chiude.', commessa, ambito: 'Alloggio', unita: '1A', foto: [blob, blob], todo });
          await coda.accoda({ idSegnalazione: s1, azione: 'passaggio', autore: 'Operaio Uno', passaA: 'Persona Spenta', testo: 'Prova', commessa, foto: [], todo });
          invio.avvia();
        }, { commessa: COMMESSA, s1: S1 });
        await attendi(() => p.evaluate(async () => {
          const tutti = await (await import('./modules/segnalazioni/coda.js')).elenca();
          return tutti.filter(x => x.stato === 'inviata' && ['destinatario_non_ammesso', 'todo_passo_rifiutato', 'passo_non_registrato'].includes(x.esitoServer)).length >= 6;
        }), 30000);
        await apriElenco(p);
        await p.evaluate(() => { const r = document.querySelector('#segn-rifiutati'); if (r) r.open = true; });
        await p.waitForTimeout(300);
        for (const x of ['chiaro', 'scuro']) {
          await tema(p, x);
          const segni = await p.evaluate(() => {
            const s = document.querySelector('#segn-rifiutati > summary');
            if (!s) return null;
            const vis = e => Boolean(e && e.offsetParent && e.getBoundingClientRect().width > 0);
            const pseudo = w => { const c = getComputedStyle(s, w).content; return c && c !== 'none' && c !== 'normal' && c !== '""'; };
            return { titolo: s.innerText.replace(/\s+/g, ' ').trim(), freccia: vis(s.querySelector('.segn-rifiutati-freccia')), segno: vis(s.querySelector('.segn-rifiutati-segno')), dopo: pseudo('::after'), prima: pseudo('::before'), marcatore: getComputedStyle(s).display === 'list-item' };
          });
          nota(`  ${t.larghezza} ${x}: testata ${JSON.stringify(segni)}`);
          const nome = `ZoomNonAccettati${t.larghezza}${x === 'scuro' ? 'Scuro' : 'Chiaro'}.png`;
          await p.locator('#segn-rifiutati > summary').screenshot({ path: path.join(USCITA, nome), scale: 'device' });
          nota(`  ${nome}`);
        }
        await tema(p, 'chiaro');
        await dueTemi(t, 'NonAccettati');
        // «Togli la riga»: lo stato con «Annulla», in chiaro e in scuro.
        for (const x of ['chiaro', 'scuro']) {
          await tema(p, x);
          await p.evaluate(() => { const li = [...document.querySelectorAll('#segn-rifiutati .segn-elenco > li')].find(y => /^Passaggio/.test(y.innerText)); li.querySelector('button').click(); });
          await p.waitForTimeout(300);
          nota(`  ${t.larghezza} ${x}: «${await testo(p, '#segn-rifiutati .avviso-info')}»`);
          nota(`  ${await scatta(t, 'RigaTolta')}`);
          await p.evaluate(() => document.querySelector('#segn-rifiutati .avviso-info button').click());
          await p.waitForTimeout(400);
        }
        await tema(p, 'chiaro');
      }
    });

    nota('\n== Errori in console');
    const errori = tutti.flatMap(x => x.errori).filter(e => !/Failed to load resource|net::ERR_INTERNET_DISCONNECTED/.test(e));
    nota(errori.length === 0 ? '  nessuno' : errori.slice(0, 10).join('\n  '));
  } finally {
    fs.writeFileSync(path.join(USCITA, 'Esiti.txt'), esiti.join('\n') + '\n');
    for (const x of tutti) await x.contesto.close().catch(() => {});
    await browser.close();
    await flow.chiudi();
    await statico.chiudi();
  }
  console.log(`\nSchermate in ${USCITA}:\n  ${fs.readdirSync(USCITA).join('\n  ')}`);
}

principale().catch(e => { console.error('FALLITO:', e.stack || e.message); process.exit(1); });
