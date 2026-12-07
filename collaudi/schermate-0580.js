// Schermate della 0.58.0 per il Designer: Bolle e Foto dietro la firma
// (consegna 0.58.0, punto 2). Telefono 390 e PC 1536, chiaro e scuro, pagina intera.
//
//   01 gestionale: interruttore spento e chi usa l'app senza registrazione
//      (sotto la tabella non c'è più la riga dei non contati)
//   02 gestionale: «Acceso» in conferma, con chi resta fuori e la riga dei
//      telefoni che non si contano («g-non-contati», solo nella conferma)
//   03 gestionale: «Acceso» in conferma, nessuno fuori (frase senza «dalla 0.58.0»)
//   04 Bolle, impostazioni di un dispositivo NON registrato: i dati tecnici con la
//      riga «Invio: dal server dell'app, senza firma» (#via-ponte)
//   05 Bolle, impostazioni di un dispositivo registrato: la stessa riga «con la firma»
//   06 Foto, impostazioni di un dispositivo registrato
//   07–11 l'invito (aggiunta della 0.58.0): persona con l'invito aperto (QR),
//      «Inviti aperti», pagina d'arrivo prima e dopo, gestionale a invito usato
//   12–17 solo al telefono: usato, scaduto, annullato, non valido, senza rete,
//      già registrato
//
// NON è un collaudo (il nome non comincia con due cifre: esegui.js non lo
// lancia). Si usa a mano:
//   DESTINAZIONE=<cartella> node collaudi/schermate-0580.js
//
// Dati: solo INVENTATI, con le stesse sostituzioni di schermate-0570.js (nomi e
// sigle veri → inventati nel codice servito), e prima di ogni schermata il
// controllo dei dati veri la ferma se ne compare uno.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');
const aiuto = require('./aiuto');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const RADICE = path.join(__dirname, '..');
const TOKEN = 'LLI-SEGN-schermate';

const SIGLE = [
  ['SNZ2.1', 'DUN1'], ['SNZ2.2', 'DUN2'], ['SNZ', 'DUN'], ['MNG', 'CED'], ['MAR', 'BOS'], ['BRU', 'FAG'],
  ['MRS', 'GIN'], ['SNU', 'ELM'], ['TN1', 'HAL'],
];
const ETICHETTE = [
  ['MAR - Caselle Torinese', 'BOS - via dei Tigli 8'], ['SNZ2.2 - Settimo Torinese', 'DUN2 - via delle Rose 21'],
  ['MNG - via Monginevro 181', 'CED - via degli Abeti 14'], ['BRU - urbanizzazioni via Bardonecchia', 'FAG - urbanizzazioni via dei Faggi'],
  ['MRS - via Marsigli 11-13-15', 'GIN - via delle Ginestre 3'], ['SNU - urbanizzazioni Settimo Torinese', 'ELM - urbanizzazioni via degli Olmi'],
  ['SNZ2.1 - via Eva Mameli Calvino 7', 'DUN1 - via dei Pioppi 7'], ['TN1 - San Maurizio Canavese', 'HAL - via dei Noccioli 5'],
];
const VERI_SIGLE = ['SNZ2.1', 'SNZ2.2', 'SNZ', 'MNG', 'MAR', 'BRU', 'MRS', 'SNU', 'TN1', 'ALB'];
const NOMI_INVENTATI = [
  'Carlo Moretti', 'Marco Verdi', 'Luca Bianchi', 'Giorgio Neri', 'Stefano Gallo', 'Fabio Costa', 'Mario Rossi',
  'Piero Conti', 'Sergio Riva', 'Dario Fontana', 'Enrico Longo', 'Nicola Greco', 'Walter Serra',
];
const ADMIN = 'Carlo Moretti';
const IO = 'Mario Rossi';

const operatoriVeri = (() => {
  const t = fs.readFileSync(path.join(RADICE, 'core', 'operatori.js'), 'utf8');
  return [...t.matchAll(/^\s*'([A-Z][^']+)',?\s*$/gm)].map(m => m[1]).filter(n => n !== 'Riunione');
})();
const confine = s => new RegExp(`(?<![A-Za-z0-9.])${s.replace(/\./g, '[.]')}(?![A-Za-z0-9]|[.][0-9])`, 'g');

function sostituisci(testo, file) {
  let t = testo;
  if (/[\\/]core[\\/]operatori\.js$/.test(file)) {
    t = t.replace(/export const OPERATORI = \[[\s\S]*?\];/, `export const OPERATORI = [\n${[...NOMI_INVENTATI].sort((a, b) => a.localeCompare(b, 'it')).map(n => `  '${n}',`).join('\n')}\n];`);
  }
  for (const [da, a] of ETICHETTE) t = t.split(da).join(a);
  for (const [da, a] of SIGLE) t = t.replace(confine(da), a);
  operatoriVeri.forEach((n, i) => { t = t.split(n).join(NOMI_INVENTATI[i % NOMI_INVENTATI.length]); });
  return t.replace(/\bFrancesco\b/g, 'Carlo').replace(/\bMaurizio\b/g, 'Marco');
}

function avviaStaticoSostituito(porta) {
  const server = http.createServer((req, res) => {
    const rotta = decodeURIComponent(String(req.url).split('?')[0]);
    let file = path.join(RADICE, rotta === '/' ? 'index.html' : rotta);
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(RADICE) || !fs.existsSync(file)) { res.writeHead(404); res.end('non trovato'); return; }
    const estensione = path.extname(file);
    const tipo = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' }[estensione] || 'application/octet-stream';
    let corpo = fs.readFileSync(file);
    if (['.js', '.html'].includes(estensione) && !/[\\/]vendor[\\/]/.test(file)) corpo = Buffer.from(sostituisci(corpo.toString('utf8'), file));
    res.writeHead(200, { 'Content-Type': tipo });
    res.end(corpo);
  });
  return new Promise(r => server.listen(porta, '127.0.0.1', () => r({ indirizzo: `http://127.0.0.1:${porta}`, chiudi: () => new Promise(x => server.close(x)) })));
}

const COME_OGGI = ['bolle', 'foto', 'segnalazioni'];
const PERSONE_INVENTATE = [
  ...NOMI_INVENTATI.map(nome => ({
    nome, ufficio: '', tipo: 'persona',
    moduli: nome === ADMIN ? ['bolle', 'foto', 'segnalazioni', 'stato-fatture'] : [...COME_OGGI],
    ruoli: ['firma', 'apre', 'riceve', 'todo', ...(nome === ADMIN ? ['coordina', 'amministra'] : [])],
  })),
  { nome: 'Riunione', ufficio: '', tipo: 'servizio', moduli: [...COME_OGGI], ruoli: ['apre', 'riceve'] },
];
const idPersona = nome => nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const viaVera = (() => {
  const t = fs.readFileSync(path.join(RADICE, 'core', 'cantieri.js'), 'utf8');
  return [...t.matchAll(/etichetta: '[^']*? - ([^']+)'/g)].map(m => m[1]);
})();
const CONTROLLO_VERO = ({ nomi, sigle }) => {
  const testo = document.body.innerText + ' ' + [...document.querySelectorAll('option')].map(o => o.textContent).join(' ')
    + ' ' + [...document.querySelectorAll('input,textarea')].map(i => i.value).join(' ');
  const trovati = [];
  for (const n of nomi) if (testo.includes(n)) trovati.push(n);
  for (const s of sigle) if (new RegExp(`(^|[^A-Za-z0-9.])${s.replace(/\./g, '[.]')}([^A-Za-z0-9]|$)`).test(testo)) trovati.push(s);
  return trovati;
};

async function dispositivo(browser, app, flow, { tema, w, h, mobile, autore = IO }) {
  const t = await aiuto.nuovoTelefono(browser, mobile
    ? { colorScheme: tema === 'scuro' ? 'dark' : 'light', viewport: { width: w, height: h }, userAgent: 'Mozilla/5.0 (Linux; Android 14; Telefono di prova) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' }
    : { colorScheme: tema === 'scuro' ? 'dark' : 'light', viewport: { width: w, height: h }, isMobile: false, hasTouch: false });
  await aiuto.configura(t.pagina, app.indirizzo, {
    app: { autore },
    bolle: { endpoint: flow.endpoint('flow-bolle-esempio'), token: 'PROVA', conservaUltime: 20 },
    foto: { endpoint: flow.endpoint('flow-foto-esempio'), token: 'PROVA', conservaUltime: 10, limiteMB: 20 },
  });
  await t.pagina.evaluate(({ segn, scelta }) => {
    localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
    localStorage.setItem('llitalia.segnalazioni.elenco', JSON.stringify({ lettoIl: Date.now(), segnalazioni: [] }));
    window.temaApp.imposta(scelta);
  }, { segn: { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN }, scelta: tema });
  return t;
}

async function main() {
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  const app = await avviaStaticoSostituito(8163);
  const flow = await aiuto.avviaFlow(8164);
  const browser = await aiuto.apriBrowser();
  const imp = f => import(pathToFileURL(path.join(RADICE, 'funzioni', f)).href);
  const idMod = await imp('src/identita.js');
  const { creaAccesso } = await imp('src/accesso.js');
  const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
  const regole = await imp('src/regole.js');
  const { creaMemoria } = await imp('src/memoria.js');

  let acc = null;
  let identita = null;
  let senza = null;
  const nuovoServer = () => {
    senza = creaTabellaInMemoria();
    identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: senza,
      personeIniziali: PERSONE_INVENTATE,
    });
    acc = creaAccesso({ identita, token: TOKEN });
  };
  const archivio = creaMemoria();
  flow.stato.risposte = async (dati, _n, url) => {
    if (url.startsWith('/accesso')) return acc.gestisci(dati);
    if (url.startsWith('/segnalazioni-elenco') && dati && !dati.idSegnalazione && dati.storico === undefined && dati.foto === undefined) return { stato: 200, corpo: { esito: 'ok', modalita: 'elenco', segnalazioni: [] } };
    if (!url.startsWith('/segnalazioni')) return 200;
    return regole.leggi(dati, archivio, { token: TOKEN, identita });
  };

  const elenco = [];
  let errori = 0;
  const testiErrori = new Set();
  const raccogli = t => { errori += t.errori.length; t.errori.forEach(e => testiErrori.add(e.slice(0, 160))); };
  const salva = async (t, nome, tema, w, h, { inCima = true } = {}) => {
    await t.pagina.waitForTimeout(300);
    const trovati = await t.pagina.evaluate(CONTROLLO_VERO, { nomi: [...operatoriVeri, ...viaVera], sigle: VERI_SIGLE });
    if (trovati.length) throw new Error(`«${nome}»: compare dato vero a video: ${trovati.join(', ')}`);
    const file = `${nome}-${tema}-${w}x${h}.png`;
    if (inCima) await t.pagina.evaluate(() => { window.scrollTo(0, 0); for (const e of document.querySelectorAll('#vista, #vista *')) if (e.scrollTop) e.scrollTop = 0; });
    await t.pagina.screenshot({ path: path.join(DESTINAZIONE, file), fullPage: true });
    elenco.push(file);
  };
  const vai = async (t, rotta, selettore = '#vista > *') => {
    await t.pagina.goto(app.indirizzo + '/index.html' + rotta);
    await t.pagina.reload();
    await t.pagina.waitForSelector(selettore, { timeout: 20000 });
    await t.pagina.waitForTimeout(400);
  };
  // I dati tecnici aperti e portati in vista, con la riga del ponte.
  const datiTecniciAperti = async t => {
    await t.pagina.$eval('#dati-tecnici', e => { e.open = true; });
    await t.pagina.$eval('#via-ponte', e => e.scrollIntoView({ block: 'center' }));
  };

  try {
    for (const tema of ['chiaro', 'scuro']) {
      for (const [w, h, mobile] of [[390, 844, true], [1536, 864, false]]) {
        nuovoServer();
        const dove = mobile ? 'telefono' : 'pc';
        // --- L'amministratore: registrato e assegnato a Carlo Moretti.
        const F = await dispositivo(browser, app, flow, { tema, w, h, mobile, autore: ADMIN });
        await vai(F, '#/registrazione', '#reg-chiedi');
        await F.pagina.fill('#reg-nome', mobile ? 'Telefono di Carlo' : 'PC di Carlo');
        await F.pagina.click('#reg-chiedi');
        await F.pagina.waitForSelector('#reg-qr svg', { timeout: 20000 });
        const impF = await F.pagina.evaluate(async () => (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta);
        identita.scorta.add(impF);
        await F.pagina.evaluate(async p => (await import('./core/accesso.js')).chiamaAccesso('assegna', p), { dispositivo: impF, persona: idPersona(ADMIN) });
        await F.pagina.evaluate(async () => (await import('./core/accesso.js')).ricontrollaAccesso({ forza: true }));

        // Chi usa l'app senza registrazione: anche Bolle e Foto, dalla 0.58.0.
        await identita.segnaSenzaRegistrazione('Stefano Gallo', 'dispositivo-finto-03', 'bolle');
        await identita.segnaSenzaRegistrazione('Stefano Gallo', 'dispositivo-finto-03', 'foto');
        await identita.segnaSenzaRegistrazione('Fabio Costa', 'dispositivo-finto-04', 'segnalazioni');

        await vai(F, '#/gestione', '#g-interruttore');
        await F.pagina.$eval('#g-interruttore', e => e.scrollIntoView({ block: 'center' }));
        await salva(F, `01-${dove}-gestione-interruttore`, tema, w, h, { inCima: mobile });
        await F.pagina.click('[data-solo="acceso"]');
        await F.pagina.waitForSelector('#g-conferma', { timeout: 10000 });
        await F.pagina.$eval('#g-interruttore', e => e.scrollIntoView({ block: 'center' }));
        await salva(F, `02-${dove}-gestione-interruttore-conferma`, tema, w, h, { inCima: mobile });
        await F.pagina.click('#g-annulla');
        senza.righe.clear();
        await vai(F, '#/gestione', '#g-interruttore');
        await F.pagina.click('[data-solo="acceso"]');
        await F.pagina.waitForSelector('#g-conferma', { timeout: 10000 });
        await F.pagina.$eval('#g-interruttore', e => e.scrollIntoView({ block: 'center' }));
        await salva(F, `03-${dove}-gestione-interruttore-conferma-nessuno`, tema, w, h, { inCima: mobile });
        await F.pagina.click('#g-annulla');

        // --- Un dispositivo non registrato, con le segnalazioni configurate.
        const N = await dispositivo(browser, app, flow, { tema, w, h, mobile, autore: IO });
        await vai(N, '#/bolle/impostazioni', '#dati-tecnici');
        await datiTecniciAperti(N);
        await salva(N, `04-${dove}-bolle-impostazioni-non-registrato`, tema, w, h, { inCima: false });

        await vai(F, '#/bolle/impostazioni', '#dati-tecnici');
        await datiTecniciAperti(F);
        await salva(F, `05-${dove}-bolle-impostazioni-registrato`, tema, w, h, { inCima: false });
        await vai(F, '#/foto/impostazioni', '#dati-tecnici');
        await datiTecniciAperti(F);
        await salva(F, `06-${dove}-foto-impostazioni-registrato`, tema, w, h, { inCima: false });

        // --- L'invito (aggiunta della 0.58.0): per Marco Verdi.
        const OSPITE = 'Marco Verdi';
        const idOspite = idPersona(OSPITE);
        await vai(F, '#/gestione', '#gestione');
        if (mobile) await F.pagina.click(`details[data-apri="${idOspite}"] summary`);
        else await F.pagina.click(`button[data-apri="${idOspite}"]`);
        await F.pagina.waitForSelector(`[data-invita="${idOspite}"]`);
        await F.pagina.click(`[data-invita="${idOspite}"]`);
        await F.pagina.waitForSelector('.g-invito [data-qr-invito] svg', { timeout: 10000 });
        await F.pagina.$eval('.g-invito', e => e.scrollIntoView({ block: 'center' }));
        // Al telefono pagina intera dalla cima: scattata a metà, la testata fissa
        // finiva in mezzo all'immagine (rilievo del Designer).
        await salva(F, `07-${dove}-gestione-invito-aperto`, tema, w, h, { inCima: mobile });
        await F.pagina.$eval('#g-inviti', e => e.scrollIntoView({ block: 'center' }));
        await salva(F, `08-${dove}-gestione-inviti-aperti`, tema, w, h, { inCima: mobile });
        const link = await F.pagina.evaluate(async nome => {
          const i = await import('./core/invito.js');
          const id = document.querySelector('.g-invito').dataset.invito;
          return i.linkInvito(i.segretoDi(id), nome);
        }, OSPITE);
        // Il dispositivo invitato: nuovo, mai configurato.
        const nuovoOspite = async () => {
          const t = await aiuto.nuovoTelefono(browser, mobile
            ? { colorScheme: tema === 'scuro' ? 'dark' : 'light', viewport: { width: w, height: h }, userAgent: 'Mozilla/5.0 (Linux; Android 14; Telefono di prova) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' }
            : { colorScheme: tema === 'scuro' ? 'dark' : 'light', viewport: { width: w, height: h }, isMobile: false, hasTouch: false });
          await t.pagina.goto(app.indirizzo + '/index.html');
          await t.pagina.evaluate(scelta => window.temaApp.imposta(scelta), tema);
          return t;
        };
        const apriInvito = async (t, l) => {
          await t.pagina.goto(l);
          await t.pagina.waitForSelector('#invito, #invito-caso', { timeout: 20000 });
          await t.pagina.waitForTimeout(300);
        };
        const I = await nuovoOspite();
        await apriInvito(I, link);
        await salva(I, `09-${dove}-invito-arrivo`, tema, w, h);
        await I.pagina.click('#invito-registra');
        await I.pagina.waitForSelector('#reg-fatto', { timeout: 20000 });
        await salva(I, `10-${dove}-invito-fatto`, tema, w, h);
        await F.pagina.waitForSelector('#g-registrato', { timeout: 20000 }).catch(() => null);
        await F.pagina.$eval(`.g-persona[data-persona="${idOspite}"]`, e => e.scrollIntoView({ block: 'center' })).catch(() => null);
        await salva(F, `11-${dove}-gestione-invito-usato`, tema, w, h, { inCima: false });
        raccogli(I);
        await I.contesto.close();
        if (mobile) {
          // I casi, solo al telefono.
          const caso = async (nome, l) => {
            const t = await nuovoOspite();
            await apriInvito(t, l);
            if (await t.pagina.$('#invito-registra')) {
              await t.pagina.click('#invito-registra');
              await t.pagina.waitForSelector('#invito-caso, #invito-errore', { timeout: 20000 });
            }
            await salva(t, `${nome}-${dove}`, tema, w, h);
            raccogli(t);
            await t.contesto.close();
          };
          const nuovoLink = async () => {
            await vai(F, '#/gestione', '#gestione');
            await F.pagina.click(`details[data-apri="${idOspite}"] summary`);
            await F.pagina.click(`[data-invita="${idOspite}"]`);
            await F.pagina.waitForSelector('.g-invito');
            return F.pagina.evaluate(async nome => {
              const i = await import('./core/invito.js');
              const id = document.querySelector('.g-invito').dataset.invito;
              return { id, link: i.linkInvito(i.segretoDi(id), nome) };
            }, OSPITE);
          };
          await caso('12-invito-usato', link);
          const scad = await nuovoLink();
          const g = identita.gestione;
          await g.scrivi('inviti', scad.id, { ...(await g.leggi('inviti', scad.id)), Scade: new Date(Date.now() - 1000).toISOString() });
          await caso('13-invito-scaduto', scad.link);
          const ann = await nuovoLink();
          await F.pagina.click(`#g-inviti [data-annulla-invito="${ann.id}"]`);
          await F.pagina.waitForFunction(() => !document.querySelector('#g-inviti'));
          await caso('14-invito-annullato', ann.link);
          await caso('15-invito-non-valido', ann.link.replace(/([?&]i=)[A-Za-z0-9_-]{43}/, (_m, a) => `${a}${'A'.repeat(43)}`));
          const ultimo = await nuovoLink();
          const S = await nuovoOspite();
          await apriInvito(S, ultimo.link);
          await S.pagina.context().setOffline(true);
          await S.pagina.click('#invito-registra');
          await S.pagina.waitForSelector('#invito-errore', { timeout: 20000 });
          await salva(S, `16-invito-senza-rete-${dove}`, tema, w, h);
          await S.contesto.close();
          // Già registrato: F stesso apre l'invito.
          await apriInvito(F, ultimo.link);
          await salva(F, `17-${dove}-invito-gia-registrato`, tema, w, h);
        }

        raccogli(F);
        raccogli(N);
        await F.contesto.close();
        await N.contesto.close();
      }
    }
  } finally {
    await browser.close();
    await app.chiudi();
    await flow.chiudi();
  }
  for (const e of testiErrori) console.log('  errore:', e);
  console.log(`${elenco.length} schermate in ${DESTINAZIONE}; errori in console: ${errori}`);
  fs.writeFileSync(path.join(DESTINAZIONE, 'elenco.txt'), [...elenco].sort().join('\n') + '\n');
}

main().catch(e => { console.error(e); process.exit(1); });
