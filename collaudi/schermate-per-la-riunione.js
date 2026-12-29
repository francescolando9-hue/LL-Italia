// Tavole di «Per la riunione» prese dall'app vera, una per ogni tavola del Designer (24): stesse
// scene, stesse larghezze, stesso tema. Funzioni vere sul banco di banco-riunione.js.
//
// NON è un collaudo (il nome non comincia con due cifre). Si usa a mano:
//   DESTINAZIONE=<cartella> node collaudi/schermate-per-la-riunione.js [scena]
// Nome delle PNG: AppRiunione[Scena][larghezza][Chiaro|Scuro][AAAAMMGGhhmm]Claude.png.
// DATI E FOTO INVENTATI: le foto sono disegni.
const fs = require('fs');
const path = require('path');
const aiuto = require('./aiuto');
const { creaBanco } = require('./banco-riunione');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const SOLO = process.argv[2] || '';
const ALTEZZE = { 1920: 1080, 1536: 864, 1366: 768, 390: 844 };
const due = n => String(n).padStart(2, '0');
const ORA = (() => { const g = new Date(); return `${g.getFullYear()}${due(g.getMonth() + 1)}${due(g.getDate())}${due(g.getHours())}${due(g.getMinutes())}`; })();

// --- Le foto: disegni 4000 per 3000, come un telefono: più piccole darebbero miniature sotto i 640 px --------------------------------------------------------
const metro = '<g transform="translate(240 700)"><rect width="900" height="90" fill="#f2c230"/>'
  + Array.from({ length: 44 }, (_, i) => `<rect x="${14 + i * 20}" width="3" height="${i % 5 ? 26 : 46}" fill="#222"/>`).join('') + '</g>';
const CORPI = {
  tubo: ['#8a7f72', `<rect y="380" width="1600" height="260" fill="url(#t)"/><rect x="980" y="340" width="150" height="340" rx="14" fill="#8b9092"/>${metro}`],
  guaina: ['#b7ab9b', '<path d="M0 760 L1600 620 V1200 H0Z" fill="#26282b"/><path d="M0 760 L1600 620 V660 L0 800Z" fill="#4a4d52"/><path d="M620 720 q90 -70 210 -20 q60 60 -40 110 q-150 40 -170 -90Z" fill="#8f9398"/>'],
  foro: ['#a9a59d', '<circle cx="800" cy="600" r="290" fill="#3b3733"/><circle cx="800" cy="600" r="190" fill="#c65f2b"/><circle cx="800" cy="600" r="150" fill="#2a1d15"/>'],
  collettore: ['#8d8a84', `<rect x="200" y="260" width="1200" height="680" fill="#dfe3e6"/><rect x="280" y="380" width="1040" height="70" rx="20" fill="#c08a3e"/><rect x="280" y="720" width="1040" height="70" rx="20" fill="#c08a3e"/>${[0, 1, 2, 3, 4, 5, 6].map(i => `<rect x="${340 + i * 135}" y="450" width="34" height="270" fill="${i % 2 ? '#2f63b8' : '#c23b34'}"/>`).join('')}`],
  muro: ['#bdb8ad', `${Array.from({ length: 6 }, (_, r) => Array.from({ length: 5 }, (_, c) => `<rect x="${c * 400 - (r % 2) * 200}" y="${r * 200}" width="392" height="192" fill="#e9e7e1"/>`).join('')).join('')}<path d="M700 0 L760 260 L690 520 L790 860 L740 1200" stroke="#4a4540" stroke-width="12" fill="none"/>`],
};
// Una in verticale, 3000 per 4000: un cavedio stretto.
const VERTICALE = ['#a39d92', `<rect x="330" width="540" height="1600" fill="#3a3632"/><rect x="430" width="110" height="1600" fill="#8b9092"/><rect x="590" width="60" height="1600" fill="#c08a3e"/><rect x="690" width="60" height="1600" fill="#2f63b8"/>${[260, 760, 1260].map(y => `<rect x="400" y="${y}" width="400" height="40" fill="#5b6063"/>`).join('')}`];
// Senza la data di scatto Foto chiede conferma: si prende quella della foto del materiale.
function conData(jpg) {
  const m = fs.readFileSync(aiuto.materiale('foto-cantiere.jpg'));
  for (let i = 2; i < m.length && m[i] === 0xff; i += 2 + m.readUInt16BE(i + 2)) {
    if (m[i + 1] === 0xe1) return Buffer.concat([jpg.subarray(0, 2), m.subarray(i, i + 2 + m.readUInt16BE(i + 2)), jpg.subarray(2)]);
  }
  return jpg;
}
async function disegnaFoto(browser) {
  const p = await browser.newPage({ viewport: { width: 1600, height: 1200 }, deviceScaleFactor: 2.5 });
  const foto = {};
  for (const [nome, [fondo, corpo]] of Object.entries({ ...CORPI, verticale: VERTICALE })) {
    const [largo, alto] = nome === 'verticale' ? [1200, 1600] : [1600, 1200];
    await p.setViewportSize({ width: largo, height: alto });
    await p.setContent(`<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="${largo}" height="${alto}" style="display:block"><defs><linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f4f2"/><stop offset=".45" stop-color="#b9bcbd"/><stop offset="1" stop-color="#6f7577"/></linearGradient></defs><rect width="${largo}" height="${alto}" fill="${fondo}"/>${corpo}</svg>`);
    foto[nome] = conData(await p.screenshot({ type: 'jpeg', quality: 85 }));
  }
  await p.close();
  return foto;
}

// Un'ora di `giorni` fa, in minuti da adesso.
const minutiDa = (giorni, ore, minuti) => {
  const g = new Date();
  g.setDate(g.getDate() - giorni);
  g.setHours(ore, minuti, 0, 0);
  return (Date.now() - g.getTime()) / 60000;
};
const istante = (...quando) => new Date(Date.now() - minutiDa(...quando) * 60000);

async function principale() {
  const browser = await aiuto.apriBrowser();
  const registro = aiuto.creaRegistro('Tavole di «Per la riunione»');
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  const app = await aiuto.avviaStatico();
  const flow = await aiuto.avviaFlow();
  const foto = await disegnaFoto(browser);
  let scritte = 0;

  const daVedere = b => {
    const metti = (nome, dati) => b.segnata({ byte: foto[nome], ...dati });
    metti('tubo', { riga: 'Diametro diverso dal progetto?', da: 'Operaio Uno', Unita: '3B', Piano: 'P3', minutiFa: minutiDa(0, 9, 12) });
    metti('verticale', { riga: 'Manca lo spazio per lo sportello', da: 'Operaio Uno', Unita: '5A', Piano: 'P5', minutiFa: minutiDa(0, 8, 47) });
    metti('muro', { da: 'Operaio Due', Fase: 'Finitura parti comuni interne', Piano: 'P0', minutiFa: minutiDa(1, 16, 30) });
    metti('guaina', { commessa: 'SNZ2.2', riga: 'Guaina bucata vicino allo scarico: chi la ripara?', da: 'Operaio Tre', Fase: 'Coperture', minutiFa: minutiDa(1, 11, 5) });
    b.segnata({ commessa: 'SNZ2.2', riga: 'Attraversamento da chiudere', da: 'Operaio Tre', arrivata: false, minutiFa: minutiDa(1, 10, 20) });
    b.ferma = metti('foro', { commessa: 'SNZ2.2', riga: 'Quota del foro', da: 'Operaio Tre', Fase: 'Strutture', Piano: 'P6', minutiFa: minutiDa(6, 15, 40) });
    b.guasto = x => (x.azione === 'foto' && x.parametri.idFoto === b.ferma ? { stato: 500, corpo: { esito: 'errore_lettura_foto' } } : null);
  };
  // Con le sei da vedere, come nelle tavole.
  const viste = b => {
    daVedere(b);
    const metti = (nome, giorni, ore, minuti, dati) => b.segnata({ byte: foto[nome], minutiFa: minutiDa(giorni, 9, minuti), vista: { il: istante(giorni, ore, minuti), da: 'Riunione' }, ...dati });
    metti('foro', 1, 17, 52, { commessa: 'SNZ2.2', riga: 'Attraversamento fuori quota', da: 'Operaio Tre', Fase: 'Strutture' });
    metti('muro', 1, 17, 48, { riga: 'Crepa sul divisorio', da: 'Operaio Uno', Fase: 'Murature' });
    metti('tubo', 1, 17, 41, { da: 'Operaio Uno' });
    metti('collettore', 6, 17, 39, { commessa: 'MAR', riga: 'Collettore al rovescio', da: 'Operaio Due' });
    metti('guaina', 6, 17, 35, { commessa: 'SNZ2.2', riga: 'Risvolto troppo basso', da: 'Operaio Tre', Fase: 'Coperture' });
  };
  const ultime = b => {
    const nomi = ['guaina', 'foro', 'muro', 'collettore', 'tubo'];
    for (let i = 0; i < 14; i += 1) {
      b.arriva(`dddddddd-0000-4000-8000-0000000000${due(i + 10)}`, {
        byte: foto[nomi[i % 5]], Commessa: 'SNZ2.2', Fase: 'Strutture', Operatore: 'Operaio Tre', giorniFa: 1 + i / 24, scattata: istante(1, 15, 41 - i),
      });
    }
  };

  const pronta = async p => {
    await aiuto.attendi(p, () => ![...document.querySelectorAll('.riu-quadro')].some(q => q.textContent === '…'), 'miniature lette', 30000);
    await p.waitForTimeout(500);
  };
  const apriElenco = async ({ b, t, p }) => { await b.vai(t, '#/riunione', '.riu-foto'); await pronta(p); };
  const apriViste = async ({ b, t, p }) => { await b.vai(t, '#/riunione/viste', '.riu-foto'); await pronta(p); };
  const apriPrima = async p => {
    await p.click('button.riu-apri');
    await p.waitForSelector('.segn-intera-foto', { timeout: 20000 });
    await p.waitForTimeout(500);
  };
  const apriUltime = async ({ b, t, p }) => {
    await b.vai(t, '#/foto/ultime?c=SNZ2.2', '.segn-foto-riga button.segn-mini');
    await aiuto.attendi(p, () => document.querySelectorAll('.segn-foto-riga button.segn-mini').length > 1, 'miniature', 30000);
    await p.waitForTimeout(500);
    await p.locator('.segn-foto-riga button.segn-mini').nth(1).click();
    await p.waitForSelector('.riu-fascia');
    await p.waitForSelector('.segn-intera-foto', { timeout: 20000 });
    await p.waitForTimeout(500);
  };
  const carica = async (p, nomi) => {
    await p.setInputFiles('#input-galleria', nomi.map(n => ({ name: `${n}.jpg`, mimeType: 'image/jpeg', buffer: foto[n] })));
    await aiuto.attendi(p, n => document.querySelectorAll('.foto-anteprima').length === n, 'anteprime', 30000, nomi.length);
    await p.selectOption('#commessa', 'SNZ2.2');
    await aiuto.attendiMarcatore(p, m => m.startsWith('SNZ2.2|'), 'menù di SNZ2.2');
    // «Bonifica» non pretende livelli.
    await p.selectOption('#fase', 'Bonifica');
  };
  const segna = async (p, riga) => { await p.check('#riu-si'); await p.fill('#riu-riga', riga); };
  const invia = async (p, inviate) => {
    await aiuto.attendi(p, () => !document.querySelector('#invia').disabled, 'Invia acceso', 30000);
    await p.click('#invia');
    await aiuto.attendi(p, n => [...document.querySelectorAll('#lista-coda .badge')].filter(x => x.textContent === 'Inviata').length === n, 'inviate', 30000, inviate);
  };

  const FRASE = 'Diametro diverso dal progetto?';
  // Ogni scena: le tavole, chi guarda, i dati, e come ci si arriva.
  const SCENE = {
    DaVedere: { tavole: ['1366Chiaro', '1920Chiaro', '1920Scuro', '390Chiaro'], chi: 'Riunione', dati: daVedere, arriva: apriElenco },
    FotoPrima: {
      tavole: ['1536Chiaro', '390Chiaro', '390Scuro'], chi: 'Persona Uno',
      async arriva({ b, t, p }) {
        await b.vai(t, '#/foto', '#commessa');
        await carica(p, ['tubo']);
        await segna(p, FRASE);
        await p.evaluate(() => { document.activeElement.blur(); document.querySelector('#riu-segno').scrollIntoView({ block: 'center' }); });
      },
    },
    FotoDopo: {
      tavole: ['390Chiaro', '390Scuro'], chi: 'Persona Uno',
      async arriva({ b, t, p }) {
        await b.vai(t, '#/foto', '#commessa');
        await carica(p, ['foro']);
        await invia(p, 1);
        await carica(p, ['tubo']);
        await segna(p, FRASE);
        await invia(p, 2);
        await aiuto.attendi(p, () => /Cambia o togli/.test(document.querySelector('#lista-coda').innerText) && !/Parte da solo/.test(document.querySelector('#lista-coda').innerText), 'segno passato', 30000);
        await p.waitForTimeout(4500);
        await p.evaluate(() => { document.querySelector('#sezione-coda').scrollIntoView({ block: 'start' }); window.scrollBy(0, -80); });
      },
    },
    Intera: { tavole: ['1920Chiaro', '390Chiaro'], chi: 'Riunione', dati: daVedere, async arriva(x) { await apriElenco(x); await apriPrima(x.p); } },
    InteraDopo: {
      tavole: ['1920Chiaro', '390Chiaro'], chi: 'Riunione', dati: daVedere,
      async arriva(x) {
        await apriElenco(x);
        await apriPrima(x.p);
        await x.p.click('.riu-fascia .btn-successo');
        await x.p.waitForSelector('.riu-fatto');
        await x.p.waitForSelector('.segn-intera-foto');
      },
    },
    InteraGiaVista: {
      tavole: ['1920Chiaro'], chi: 'Riunione', dati: daVedere,
      async arriva(x) {
        await apriElenco(x);
        await apriPrima(x.p);
        await x.p.keyboard.press('ArrowRight');
        await x.p.waitForTimeout(600);
        const r = x.b.archivio.righe.find(q => q.Riga === 'Manca lo spazio per lo sportello');
        await x.b.archivio.vista({ idFoto: r.IdFoto, chi: 'Persona Due' });
        await x.p.click('.riu-fascia .btn-successo');
        await aiuto.attendi(x.p, () => /Già vista/.test(document.querySelector('.riu-fascia').innerText), 'già vista', 20000);
      },
    },
    InteraVista: { tavole: ['1366Chiaro'], chi: 'Riunione', dati: viste, async arriva(x) { await apriViste(x); await apriPrima(x.p); } },
    Troncato: {
      tavole: ['1366Chiaro'], chi: 'Riunione',
      dati(b) {
        daVedere(b);
        b.guasto = () => null;
        for (let i = 0; i < 128; i += 1) b.segnata({ commessa: 'MAR', byte: foto.muro, da: 'Operaio Due', minutiFa: minutiDa(8, 12, 0) + i });
      },
      async arriva({ b, t, p }) { await b.vai(t, '#/riunione', '.riu-foto'); await aiuto.attendi(p, () => document.querySelectorAll('.riu-quadro img').length > 8, 'prime miniature', 30000); },
    },
    UltimeSegna: { tavole: ['390Chiaro'], chi: 'Persona Uno', dati: ultime, arriva: apriUltime },
    UltimeScrivi: {
      tavole: ['1536Chiaro', '390Chiaro'], chi: 'Persona Uno', dati: ultime,
      async arriva(x) { await apriUltime(x); await x.p.click('.riu-fascia [data-segno="apri"]'); await x.p.fill('#riu-visore-riga', 'Attraversamento fuori quota'); await x.p.evaluate(() => document.activeElement.blur()); },
    },
    UltimeSegnata: {
      tavole: ['390Chiaro'], chi: 'Persona Uno', dati: ultime,
      async arriva(x) {
        await SCENE.UltimeScrivi.arriva(x);
        await x.p.click('.riu-fascia [data-segno="salva"]');
        await aiuto.attendi(x.p, () => /segnata da te/.test((document.querySelector('.riu-fascia') || {}).innerText || ''), 'segnata', 20000);
      },
    },
    Viste: { tavole: ['1920Chiaro', '390Scuro'], chi: 'Riunione', dati: viste, arriva: apriViste },
    Vuoto: { tavole: ['1920Chiaro', '390Chiaro'], chi: 'Riunione', async arriva({ b, t }) { await b.vai(t, '#/riunione', '.riu-vuota'); } },
  };

  try {
    for (const [nome, scena] of Object.entries(SCENE)) {
      if (SOLO && !nome.startsWith(SOLO)) continue;
      registro.titolo(nome);
      for (const tavola of scena.tavole) {
        const [, largo, tema] = /^(\d+)(\w+)$/.exec(tavola);
        const larghezza = Number(largo);
        const b = await creaBanco({ browser, app, flow });
        if (scena.dati) scena.dati(b);
        const t = await b.telefono(scena.chi, { viewport: { width: larghezza, height: ALTEZZE[larghezza] }, isMobile: larghezza === 390, hasTouch: larghezza === 390 });
        const p = t.pagina;
        await p.evaluate(x => localStorage.setItem('llitalia.tema', x), tema.toLowerCase());
        await scena.arriva({ b, t, p });
        await p.waitForTimeout(500);
        const oltre = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        const usato = await p.evaluate(() => document.documentElement.dataset.tema);
        const file = path.join(DESTINAZIONE, `AppRiunione${nome}${tavola}${ORA}Claude.png`);
        await p.screenshot({ path: file });
        scritte += 1;
        registro.controlla(`${nome} ${tavola}: scritta, tema giusto, niente scorrimento di lato`, fs.statSync(file).size > 5000 && usato === tema.toLowerCase() && oltre <= 0, `${usato} · ${oltre} px`);
        await t.contesto.close();
      }
    }
  } finally {
    await browser.close();
    app.chiudi();
    flow.chiudi();
  }
  console.log(`\n${scritte} tavole in ${DESTINAZIONE}`);
}

principale().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
