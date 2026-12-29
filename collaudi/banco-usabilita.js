// Banco per il giro di prova dell'usabilità (0.63.1, parte B) e per le
// schermate prima/dopo: l'app servita in locale con TUTTI i moduli accesi e le
// funzioni VERE (accesso, segnalazioni, stato fatture con validazione,
// magazzino, SAL) su tabelle e liste in memoria.
//
// NON è un collaudo (il nome non comincia con due cifre: esegui.js non lo
// lancia). Si usa a mano e resta acceso finché non lo si ferma:
//   COLLAUDI_PORTA=8170 node collaudi/banco-usabilita.js
// poi, nel browser: http://127.0.0.1:8170/banco  (prepara il dispositivo e
// apre la Home). Ogni dispositivo che chiede la registrazione viene abilitato
// da solo come «Mario Rossi», che ha tutti i moduli e amministra.
//
// Dalla B2 (16/12/2026, seconda prova dei percorsi) un dispositivo può essere
// una persona diversa: http://127.0.0.1:8170/banco?persona=Elena%20Conti
// (anche &tipo=pc). Persone, livelli e dati inventati: collaudi/banco-dati.js.
// Il banco risponde anche a giri, storico di bolle e foto, ultime foto del
// cantiere e foto delle segnalazioni, con date relative al giorno in cui gira;
// registra le bolle e le foto che i dispositivi mandano davvero, così lo storico
// e il Magazzino le ritrovano. Il collaudo è il 84.
//
// Dati: solo INVENTATI. Nel codice servito e nelle risposte delle funzioni le
// sigle e gli indirizzi dei cantieri e i nomi veri sono sostituiti (come in
// schermate-0630-magazzino.js); i dati delle liste finte nascono già con le
// sigle sostituite.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');
const aiuto = require('./aiuto');
const dati = require('./banco-dati');

const RADICE = path.join(__dirname, '..');
const TOKEN = 'LLI-SEGN-banco-usabilita';
const PORTA = Number(process.env.COLLAUDI_PORTA) || 8170;

// Le sigle e gli indirizzi veri non si scrivono qui (niente dati veri nei
// commit): si leggono da core/cantieri.js e si mettono, in ordine alfabetico
// di sigla, al posto di quelli inventati qui sotto, nello stesso ordine.
const FINTI = [
  ['FAG', 'FAG - urbanizzazioni via dei Faggi'], ['BOS', 'BOS - via dei Tigli 8'], ['CED', 'CED - via degli Abeti 14'],
  ['GIN', 'GIN - via delle Ginestre 3'], ['ELM', 'ELM - urbanizzazioni via degli Olmi'], ['DUN1', 'DUN1 - via dei Pioppi 7'],
  ['DUN2', 'DUN2 - via delle Rose 21'], ['HAL', 'HAL - via dei Noccioli 5'],
];
const VERI = (() => {
  const t = fs.readFileSync(path.join(RADICE, 'core', 'cantieri.js'), 'utf8');
  const v = [...t.matchAll(/\{ codice: '([^']+)', etichetta: '([^']+)' \}/g)].map(m => [m[1], m[2]])
    .sort((x, y) => x[0].localeCompare(y[0], 'it'));
  if (v.length !== FINTI.length) throw new Error(`banco-usabilita: core/cantieri.js ha ${v.length} cantieri, i finti sono ${FINTI.length}: aggiorna FINTI`);
  return v;
})();
const ETICHETTE = VERI.map(([, e], i) => [e, FINTI[i][1]]);
const SIGLE = (() => {
  const coppie = VERI.map(([c], i) => [c, FINTI[i][0]]);
  // Le sigle con il punto (lotti) hanno anche la sigla madre: si toglie la
  // cifra finale da quella finta.
  for (const [c, f] of [...coppie]) {
    const madre = c.includes('.') ? c.replace(/\d+\.\d+$/, '') : c;
    if (madre !== c && !coppie.some(([x]) => x === madre)) coppie.push([madre, f.replace(/\d+$/, '')]);
  }
  return coppie.sort((x, y) => y[0].length - x[0].length);
})();
// La sigla vera che prende il posto di una finta (per inventare i dati).
const vera = finta => VERI[FINTI.findIndex(([f]) => f === finta)][0];
const SIGLE_VERE = SIGLE.map(([c]) => c);
const operatoriVeri = (() => {
  const t = fs.readFileSync(path.join(RADICE, 'core', 'operatori.js'), 'utf8');
  return [...t.matchAll(/^\s*'([A-Z][^']+)',?\s*$/gm)].map(m => m[1]).filter(n => n !== 'Riunione');
})();
const confine = s => new RegExp(`(?<![A-Za-z0-9.])${s.replace(/\./g, '[.]')}(?![A-Za-z0-9]|[.][0-9])`, 'g');

function sostituisci(testo) {
  let t = testo;
  for (const [da, a] of ETICHETTE) t = t.split(da).join(a);
  for (const [da, a] of SIGLE) t = t.replace(confine(da), a);
  operatoriVeri.forEach(n => { t = t.split(n).join('Persona di prova'); });
  return t.replace(/\bFrancesco\b/g, 'Carlo').replace(/\bMaurizio\b/g, 'Marco');
}
const giro = (oggetto, f) => (oggetto && typeof oggetto === 'object' ? JSON.parse(f(JSON.stringify(oggetto))) : oggetto);

// `?persona=Nome` (dalla B2): il dispositivo chiede qui la registrazione col
// nome «Telefono di Nome» (o «PC di Nome» con `&tipo=pc`), e il banco lo dà a
// quella persona. Una persona che il banco non conosce si dice, e ci si ferma.
// Senza `persona`, come prima: la registrazione la chiede l'app.
const PAGINA_BANCO = (flowIndirizzo, firme) => `<!DOCTYPE html><meta charset="utf-8"><title>Banco</title>
<p id="stato">Preparo il dispositivo di prova…</p>
<script type="module">
const q = new URLSearchParams(location.search);
const persona = (q.get('persona') || '').trim();
const tipo = q.get('tipo') === 'pc' ? 'pc' : 'telefono';
const firme = ${JSON.stringify(firme)};
localStorage.setItem('llitalia.segnalazioni', JSON.stringify({ endpoint: '${flowIndirizzo}/segnalazioni-ricevitore', endpointElenco: '${flowIndirizzo}/segnalazioni-elenco', token: '${TOKEN}' }));
localStorage.setItem('llitalia.bolle', JSON.stringify({ endpoint: '${flowIndirizzo}/bolle', token: '${TOKEN}' }));
localStorage.setItem('llitalia.foto', JSON.stringify({ endpoint: '${flowIndirizzo}/foto', token: '${TOKEN}' }));
if (!persona) {
  localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Mario Rossi' }));
  await new Promise(r => setTimeout(r, 300));
  location.href = '/index.html#/home';
  // La registrazione la chiede la pagina che segue (vedi «registra»).
} else if (!firme[persona]) {
  document.getElementById('stato').textContent = 'Persona sconosciuta al banco: ' + persona + '. Persone: ' + Object.keys(firme).join(', ');
} else {
  const a = await import('/core/accesso.js');
  const { idDispositivo } = await import('/core/dispositivo.js');
  // Un browser è un dispositivo solo, con la sua chiave: non cambia persona.
  const gia = a.personaDelDispositivo();
  if (gia && gia.firma !== firme[persona]) {
    document.getElementById('stato').textContent = 'Questo browser è già il dispositivo di ' + gia.firma + '. Per ' + persona + ' apri una finestra anonima o un altro profilo del browser.';
    throw new Error('banco: dispositivo già di ' + gia.firma);
  }
  // L'autore si scrive solo dopo il controllo: un browser rifiutato non cambia nome.
  localStorage.setItem('llitalia.app', JSON.stringify({ autore: firme[persona] }));
  // Qui l'app non è caricata (il modulo Segnalazioni non ha ancora detto dove
  // sta il server): l'indirizzo si passa. Il ricontrollo dell'accesso lo fa
  // l'app all'apertura.
  const server = { indirizzo: '${flowIndirizzo}/segnalazioni-elenco', token: '${TOKEN}' };
  await a.chiamaAccesso('chiedi', { nome: (tipo === 'pc' ? 'PC di ' : 'Telefono di ') + persona, tipo, idDispositivo: await idDispositivo() }, { server });
  // «Ha chiesto»: all'apertura l'app rilegge l'accesso dal server (core/accesso.js, ricontrollaAccesso).
  a.salvaStatoAccesso({ chiesto: true, controllatoIl: '' });
  location.href = '/index.html#/home';
}
</script>`;

// `nomi`: le persone che /banco accetta (quelle che il banco ha davvero).
function avviaStaticoSostituito(porta, flowIndirizzo, nomi = dati.PERSONE_BANCO.map(p => p.nome)) {
  const firme = Object.fromEntries(dati.PERSONE_BANCO.filter(p => nomi.includes(p.nome)).map(p => [p.nome, dati.firma(p)]));
  const server = http.createServer((req, res) => {
    const rotta = decodeURIComponent(String(req.url).split('?')[0]);
    if (rotta === '/banco') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(PAGINA_BANCO(flowIndirizzo, firme));
      return;
    }
    let file = path.join(RADICE, rotta === '/' ? 'index.html' : rotta);
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(RADICE) || !fs.existsSync(file)) { res.writeHead(404); res.end('non trovato'); return; }
    const estensione = path.extname(file);
    const tipo = aiuto.TIPI[estensione] || 'application/octet-stream';
    let corpo = fs.readFileSync(file);
    if (['.js', '.html'].includes(estensione) && !/[\\/]vendor[\\/]/.test(file)) corpo = Buffer.from(sostituisci(corpo.toString('utf8')));
    res.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': 'no-store' });
    res.end(corpo);
  });
  return new Promise(r => server.listen(porta, '127.0.0.1', () => r({ indirizzo: `http://127.0.0.1:${porta}`, chiudi: () => new Promise(x => server.close(x)) })));
}

// Le persone del banco (dalla B2 in collaudi/banco-dati.js): Mario Rossi,
// Operaio Uno e Operaio Due come prima, più le quattro della prova dei percorsi
// e una col mestiere. Ai collaudi passano senza i campi del banco.
// Quelle di prima (Mario Rossi, Operaio Uno, Operaio Due) restano come sono;
// le nuove nascono già coi livelli scritti, come le salverebbe il gestionale
// (scriviLivelli), così la Gestione non le mette fra «Cosa cambia».
const PERSONE_DI_PRIMA = ['Mario Rossi', 'Operaio Uno', 'Operaio Due'];
// Dalla 0.71.0, con `giroFatture`: i moduli del giro alle persone che li usano
// nel banco (Mario Rossi e Laura Ferri autorizzano, Anna Galli codifica, Paola
// Riva vede «Da pagare»). Senza, le persone restano quelle di prima.
const GIRO_FATTURE_BANCO = {
  'Mario Rossi': { moduli: ['giro-fatture', 'da-pagare'], livelli: { 'giro-fatture': 'supervisiona', 'da-pagare': 'vede' } },
  'Laura Ferri': { moduli: ['giro-fatture'], livelli: { 'giro-fatture': 'supervisiona' } },
  'Anna Galli': { moduli: ['giro-fatture'], livelli: { 'giro-fatture': 'lavora' } },
};
const conGiroFatture = (p, giroFatture, { livelliDaRuoli, caselleDaRuoli }) => {
  const g = giroFatture && GIRO_FATTURE_BANCO[p.nome];
  if (!g) return p;
  const moduli = [...p.moduli, ...g.moduli];
  return { ...p, moduli, scriviLivelli: true, livelli: { ...(p.livelli || livelliDaRuoli({ moduli: p.moduli, ruoli: p.ruoli })), ...g.livelli }, caselle: p.caselle || caselleDaRuoli(p.ruoli) };
};
const inBanco = (p, prova, giroFatture) => (prova || PERSONE_DI_PRIMA.includes(p.nome)) && (!p.soloGiroFatture || giroFatture);
const personeIniziali = (prova, livelliMod, giroFatture = false) => dati.PERSONE_BANCO
  .filter(p => inBanco(p, prova, giroFatture))
  .map(({ ruolo, storico, soloGiroFatture, ...p }) => (ruolo
    ? { ...p, scriviLivelli: true, livelli: livelliMod.livelliDaRuoli({ moduli: p.moduli, ruoli: p.ruoli }), caselle: livelliMod.caselleDaRuoli(p.ruoli) }
    : p))
  .map(p => conGiroFatture(p, giroFatture, livelliMod));
// Chi è abilitato senza una persona scelta: come prima del B2. Solo lui sta
// anche nella «scorta» di chi amministra; gli altri hanno i loro livelli.
const PERSONA_PREDEFINITA = 'Mario Rossi';

// `decisioniImporto` (dalla 0.65.1): l'impostazione SAL_DECISIONI_IMPORTO,
// spenta come in esercizio; il collaudo 80 la accende per misurare i tre
// pulsanti della decisione, che con l'impostazione spenta non ci sono.
// `adesso` (dalla B2): il giorno su cui si contano le date inventate.
// `prova` (dalla B2): il banco della seconda prova dei percorsi — le persone
// nuove coi loro livelli, il Magazzino coerente e con le date relative, le
// fatture coi fornitori del Magazzino, segnalazioni e foto già in archivio.
// Spento (com'è per i collaudi 78, 79, 80 e le schermate), il banco dà le
// stesse persone e gli stessi dati di prima del B2; giri, storico e foto intere
// rispondono comunque. L'avvio diretto (node collaudi/banco-usabilita.js) lo accende.
// `semina`: segnalazioni con foto e foto di cantiere; segue `prova`.
// Un PDF di prova di `pagine` pagine A4, con righe inventate (dati di prova, mai copiati da fatture vere).
function pdfDiProva(pagine) {
  const ogg = [];
  const figli = [];
  ogg[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  ogg[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  let n = 4;
  for (let p = 1; p <= pagine; p++) {
    const righe = [`BT /F1 18 Tf 50 790 Td (Fattura di prova - pagina ${p} di ${pagine}) Tj ET`];
    for (let i = 0; i < 40; i++) righe.push(`BT /F1 9 Tf 50 ${760 - i * 17} Td (Riga ${(p - 1) * 40 + i + 1}   Articolo di prova   quantita 1   prezzo 10,00   importo 10,00) Tj ET`);
    const s = righe.join('\n');
    ogg[n] = `<< /Length ${s.length} >>\nstream\n${s}\nendstream`;
    ogg[n + 1] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${n} 0 R >>`;
    figli.push(`${n + 1} 0 R`);
    n += 2;
  }
  ogg[2] = `<< /Type /Pages /Kids [${figli.join(' ')}] /Count ${pagine} >>`;
  let out = '%PDF-1.4\n';
  const pos = [];
  for (let i = 1; i < n; i++) { pos[i] = out.length; out += `${i} 0 obj\n${ogg[i]}\nendobj\n`; }
  const x = out.length;
  out += `xref\n0 ${n}\n0000000000 65535 f \n` + pos.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

async function creaBanco({
  porta = PORTA, decisioniImporto = false, adesso = Date.now(), prova = false, semina = prova, giroFatture = false, giroRegistraDopoMs = 15000, copiaPagine = 1, righeFattura = 0,
} = {}) {
  const flow = await aiuto.avviaFlow(porta + 1);
  const flowIndirizzo = `http://127.0.0.1:${porta + 1}`;
  const app = await avviaStaticoSostituito(porta, flowIndirizzo, dati.PERSONE_BANCO.filter(p => inBanco(p, prova, giroFatture)).map(p => p.nome));
  const base = path.join(RADICE, 'funzioni');
  const imp = f => import(pathToFileURL(path.join(base, f)).href);
  const idMod = await imp('src/identita.js');
  const { creaAccesso } = await imp('src/accesso.js');
  const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
  const regole = await imp('src/regole.js');
  const { creaMemoria } = await imp('src/memoria.js');
  const sfMod = await imp('src/stato-fatture.js');
  const { creaListaStatoFatture } = await imp('src/lista-stato-fatture.js');
  const { creaListaValidazioni } = await imp('src/lista-validazioni.js');
  const { creaLettoreCopie } = await imp('src/copia-fattura.js');
  const { creaListaFinta, righeInventate } = await imp('collaudi/lista-finta.js');
  const { creaListaValidazioniFinta } = await imp('collaudi/lista-validazioni-finta.js');
  const { creaListaEsitiRighe } = await imp('src/lista-esiti-righe.js');
  const { creaListaEsitiRigheFinta, righeDiProva } = await imp('collaudi/lista-esiti-righe-finta.js');
  const { creaListeMagazzino } = await imp('src/liste-magazzino.js');
  const { creaMagazzino } = await imp('src/magazzino.js');
  const { creaListeMagazzinoFinte, datiInventati } = await imp('collaudi/liste-magazzino-finte.js');
  const { creaListeSal } = await imp('src/liste-sal.js');
  const { creaSal } = await imp('src/sal.js');
  const { creaListeSalFinte, datiSalInventati } = await imp('collaudi/liste-sal-finte.js');
  const { creaListeGiri } = await imp('src/liste-giri.js');
  const { creaGiri } = await imp('src/giri.js');
  const { creaListaGiriFinta, corseDiProva, ORA_COLLAUDO } = await imp('collaudi/lista-giri-finta.js');
  const { codificaJpeg } = await imp('src/miniature.js');
  const livelliMod = await imp('src/livelli.js');
  const { MODULI_CON_LIVELLI, almeno } = livelliMod;
  const PERSONE = personeIniziali(prova, livelliMod, giroFatture);
  // Il giro delle fatture (dalla 0.71.0): l'archivio finto con un giro inventato.
  const { creaGiroFatture } = await imp('src/giro-fatture.js');
  const { creaArchivioGiroFattureFinto, giroInventato } = await imp('collaudi/archivio-giro-fatture-finto.js');

  const sito = 'https://esempio.sharepoint.invalid/sites/prova';
  const archivio = creaMemoria();
  const identita = idMod.creaIdentita({
    dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
  });
  const acc = creaAccesso({ identita, token: TOKEN });
  // I dati finti nascono già con le sigle sostituite: le richieste firmate
  // dall'app non si possono ritoccare (la firma copre il corpo).
  // Dalla B2 i fornitori di quattro fatture su sei sono quelli del Magazzino e
  // l'ultima fattura è di ieri (collaudi/banco-dati.js, allineaFatture).
  const righeFatture = giro(righeInventate(240, { [vera('CED')]: 120, [vera('BOS')]: 60, [vera('DUN1')]: 40, [vera('FAG')]: 20 }), sostituisci);
  const finta = creaListaFinta({ righe: prova ? dati.allineaFatture(righeFatture, adesso) : righeFatture });
  for (const r of finta.righe) if (r.Fattura) r.Fattura = r.Fattura.replace('http://server-di-prova.invalid/fatture/', `${sito}/CopieLeggibiliFatture/`);
  const vfinta = creaListaValidazioniFinta();
  // Con `righeFattura` = N ogni fattura ha N volte le tre righe di prova (verde, gialla, rossa); se no la scheda dice che
  // non si possono leggere, come finora.
  const esitiFinti = creaListaEsitiRigheFinta();
  for (const r of righeFattura ? finta.righe : []) {
    for (let i = 0; i < righeFattura; i++) esitiFinti.stato.righe.push(...righeDiProva(r.Chiave, { sito, primoId: esitiFinti.stato.righe.length + 1 }).map((x, n) => ({ ...x, NumeroLinea: String(i * 3 + n + 1), ChiaveRiga: `${r.Chiave}|${i * 3 + n + 1}` })));
  }
  const sf = sfMod.creaStatoFatture({
    ...(righeFattura ? { righe: creaListaEsitiRighe({ sito, chiama: esitiFinti.chiama }) } : {}),
    identita, lista: creaListaStatoFatture({ sito, chiama: finta.chiama }), validazioni: creaListaValidazioni({ sito, chiama: vfinta.chiama }),
    // Con `copiaPagine` > 1 (le tavole) anche qui la fattura di prova che si legge.
    copie: creaLettoreCopie({ sito, chiama: async () => ({ byte: new Uint8Array(copiaPagine > 1 ? pdfDiProva(copiaPagine) : Buffer.from('%PDF-1.4\n%%EOF')) }) }), token: TOKEN, registra: () => {},
  });
  // Una pagina con la scritta, come nel collaudo 54: il lettore del browser la mostra.
  // Dalla 0.78.0 (fattura piena, 21/12/2026): con `copiaPagine` > 1 una fattura di prova di più pagine A4,
  // con righe inventate, per provare il pannello di destra su una fattura lunga.
  const PDF_GIRO = copiaPagine > 1 ? pdfDiProva(copiaPagine) : Buffer.from(['%PDF-1.4', '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj', '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj', '4 0 obj<</Length 52>>stream',
    'BT /F1 28 Tf 72 760 Td (Fattura di prova) Tj ET', 'endstream endobj', '5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj', 'trailer<</Root 1 0 R>>', '%%EOF'].join('\n'));
  // Il giro delle fatture (dalla 0.71.0): un giro aperto con 60 fatture inventate
  // su tre società. Il giro delle Fatture lo fa il banco: registra le scelte
  // dopo `registraDopoMs` e chiude il giro chiesto dopo lo stesso tempo.
  const archivioGiro = creaArchivioGiroFattureFinto({ dati: giroInventato({ adesso }) });
  const registraDopoMs = giroRegistraDopoMs;
  const giroF = creaGiroFatture({
    identita, archivio: archivioGiro, token: TOKEN,
    statoFatture: chiavi => creaListaStatoFatture({ sito, chiama: finta.chiama }).perChiavi(chiavi),
    copie: creaLettoreCopie({ sito, chiama: async () => ({ byte: new Uint8Array(PDF_GIRO) }) }),
    notifiche: { avvisa: async () => ({ mandate: 0 }) },
  });
  const giroFGestisci = giroF.gestisci;
  giroF.gestisci = async (d, log) => {
    const r = await giroFGestisci(d, log);
    if (registraDopoMs > 0 && r && r.stato === 200 && d && ['decidi', 'blocco', 'richiedi'].includes(d.azione)) {
      setTimeout(() => {
        archivioGiro.registra();
        if (d.azione === 'richiedi' && d.parametri && d.parametri.tipo === 'ChiudiGiro') archivioGiro.chiudi(archivioGiro.stato.giri[0].IdGiro);
      }, registraDopoMs).unref();
    }
    return r;
  };
  // Le immagini inventate (collaudi/banco-dati.js, `disegna`), fatte alla prima
  // richiesta e tenute: la scena dal nome del file o dalla riga.
  const immagini = new Map();
  const immagine = (scena, seme = 1) => {
    const chiave = `${scena}|${seme % 3}`;
    if (!immagini.has(chiave)) immagini.set(chiave, dati.disegna(codificaJpeg, scena, seme % 3 + 1));
    return immagini.get(chiave);
  };
  const semeDi = t => [...String(t)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

  // Magazzino: date relative, carichi legati alle bolle, fornitori coerenti
  // (collaudi/banco-dati.js, datiMagazzino). Le bolle mandate dai dispositivi
  // si aggiungono qui (vedi «/bolle» più sotto).
  const datiMag = prova ? dati.datiMagazzino({ commesse: ['CED', 'DUN2'], adesso }) : datiInventati({ commesse: ['CED', 'DUN2'] });
  const fileMandati = new Map(); // FileRef → byte delle bolle e foto mandate dai dispositivi
  const mag = creaMagazzino({
    identita,
    liste: creaListeMagazzino({
      sito, chiama: creaListeMagazzinoFinte({ dati: datiMag }).chiama, attendi: async () => {},
      scarica: async ref => fileMandati.get(ref) || immagine('bolla', semeDi(ref)),
    }),
    token: TOKEN,
  });

  // Giri: le corse di prova di funzioni/collaudi, spostate su `adesso` e poi
  // sull'ora di ogni richiesta: in una prova di ore «l'ultima corsa» non invecchia.
  const avvio = Date.now();
  const corseOra = () => dati.giriRelativi(corseDiProva(), ORA_COLLAUDO, adesso + (Date.now() - avvio));
  const corse = corseOra();
  const giriOra = () => creaGiri({ identita, token: TOKEN, ora: () => adesso + (Date.now() - avvio), liste: creaListeGiri({ sito, chiama: creaListaGiriFinta({ righe: corseOra() }).chiama }) });

  // Archivio di segnalazioni, storico e foto: un file che non c'è in memoria è
  // un'immagine inventata, con la scena della riga.
  const scenaDi = new Map(); // FileRef → scena
  const scaricaFile = archivio.scaricaFile.bind(archivio);
  archivio.scaricaFile = async ref => (await scaricaFile(ref)) || fileMandati.get(ref) || (scenaDi.has(ref) ? immagine(scenaDi.get(ref), semeDi(ref)) : null);
  const aggiungiFoto = righe => {
    for (const { scena, ...r } of righe) {
      archivio.invii.foto.push(r);
      scenaDi.set(r.FileRef, scena);
    }
  };
  if (semina) aggiungiFoto(dati.fotoCantiere({ commesse: ['CED', 'DUN2', 'BOS'], adesso }));
  // Con le decisioni accese la lista finta ha anche la colonna `Pagamento`.
  const finteSal = creaListeSalFinte({ dati: giro(datiSalInventati(), sostituisci) });
  finteSal.stato.pagamento = decisioniImporto;
  const sal = creaSal({ identita, liste: creaListeSal({ sito, chiama: finteSal.chiama, decisioniImporto }), token: TOKEN });
  const persone = await identita.elencoPersone();
  const idDi = nome => persone.find(p => p.nome === nome).id;

  // Segnalazioni già in giro, con foto e date relative: si mandano con le
  // regole vere, a nome delle persone del banco (senza firma: un'identità che
  // dà a ogni persona i suoi moduli e ruoli, come farebbe il suo dispositivo).
  if (semina) {
    const perNome = new Map(persone.map(p => [idMod.firmaDi(p), p]));
    const identitaSemina = {
      async perInvio(d) {
        const p = perNome.get(String(d.operatore || ''));
        if (!p) return { rifiuto: { stato: 403, corpo: { esito: 'operatore_non_ammesso' } } };
        return {
          contesto: {
            firma: idMod.firmaDi(p), moduli: p.moduli, ruoli: p.ruoli, livelli: p.livelli, caselle: p.caselle,
            supervisiona: MODULI_CON_LIVELLI.filter(m => almeno(p.livelli, m, 'supervisiona')), registrato: true, abilitato: true, persona: p,
          },
        };
      },
      async segnaSenzaRegistrazione() {},
      destinatariSegnalazioni: () => identita.destinatariSegnalazioni(),
    };
    let n = 0;
    for (const s of dati.segnalazioniDiProva(adesso)) {
      for (const { foto, ...passo } of s.passi) {
        n += 1;
        const idClient = `b2p${String(n).padStart(5, '0')}-0000-4000-8000-000000000000`;
        const r = await regole.riceviPasso({ token: TOKEN, idClient, idSegnalazione: s.idSegnalazione, idDispositivo: 'banco-b2-semina', versioneApp: 'banco', foto: [], ...passo }, archivio, { token: TOKEN, identita: identitaSemina });
        if (!r.corpo || r.corpo.esito !== 'ok') throw new Error(`banco: semina della segnalazione ${s.idSegnalazione}: ${JSON.stringify(r.corpo)}`);
        for (let k = 0; k < foto.length; k++) {
          const nome = `b2s${String(n).padStart(2, '0')}${String(k).padStart(3, '0')}-0000-4000-8000-000000000000`;
          const e = await regole.riceviPasso({
            token: TOKEN, azione: 'foto', idClient: nome, idSegnalazione: s.idSegnalazione, idPasso: idClient, operatore: passo.operatore,
            dataIntervento: passo.dataIntervento, foto: [{ nome, contenutoBase64: immagine(foto[k], n * 7 + k).toString('base64') }],
          }, archivio, { token: TOKEN, identita: identitaSemina });
          if (!e.corpo || e.corpo.esito !== 'ok') throw new Error(`banco: semina della foto di ${s.idSegnalazione}: ${JSON.stringify(e.corpo)}`);
        }
      }
    }
  }

  // Ogni dispositivo che chiede la registrazione è abilitato subito. La persona
  // si legge dal nome del dispositivo («Telefono di Elena Conti»: vedi la pagina
  // /banco?persona=…); se il nome non ne dice una, quella scelta con
  // `usaPersona` (Mario Rossi se nessuno ha scelto).
  let personaNuovi = PERSONA_PREDEFINITA;
  const personaDi = new Map(); // idDispositivo → nome della persona
  const abilita = async (impronta, nomeDispositivo = '', idDispositivo = '') => {
    // Una persona del banco che in questo banco non c'è (senza `prova` ci sono
    // solo le tre di prima) vale come la persona scelta.
    const letta = (dati.personaDaDispositivo(nomeDispositivo) || {}).nome;
    const chi = letta && persone.some(p => p.nome === letta) ? letta : personaNuovi;
    const riga = await identita.dispositivo(impronta);
    if (riga && riga.partizione !== 'abilitati') {
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(chi) });
      if (idDispositivo) {
        personaDi.set(idDispositivo, chi);
        preparaStorico(idDispositivo);
      }
    }
    // Come prima del B2 solo per la persona predefinita: la scorta di chi
    // amministra dà tutti i moduli a Supervisiona, e le persone della prova
    // devono avere i loro livelli.
    if (chi === PERSONA_PREDEFINITA) identita.scorta.add(impronta);
  };

  // Lo storico dal server di un dispositivo che ha già lavorato (le persone con
  // `storico` in collaudi/banco-dati.js): si prepara quando il dispositivo è
  // abilitato, perché l'id del dispositivo lo sceglie il browser. Le bolle
  // dello storico entrano anche nel Magazzino, come le bolle mandate.
  const storicoPronto = new Set();
  const idMagazzino = () => Math.max(0, ...['BolleInArrivo', 'Carichi', 'Ordini', 'OrdiniRighe'].flatMap(l => (datiMag[l] || []).map(r => r.ID))) + 1;
  const bollaNelMagazzino = ({ idClient, commessa, operatore, dataScatto, fase, fileRef, lunghezza, idDispositivo, progressivo, created }) => {
    datiMag.BolleInArrivo.push({
      ID: idMagazzino(), IdClient: idClient, Commessa: commessa || '', Operatore: operatore || '', DataScatto: dataScatto || '', Stato: 'Nuova',
      Fase: fase || '', FaseProposta: '', FaseCorretta: null, RigheGenerate: null, Created: created,
      FileRef: fileRef, File: { Length: String(lunghezza || 0) }, IdDispositivo: idDispositivo || '', Progressivo: progressivo ?? null,
    });
  };
  function preparaStorico(idDispositivo) {
    if (!prova || !idDispositivo || storicoPronto.has(idDispositivo)) return;
    const p = dati.personaDiNome(personaDi.get(idDispositivo) || '');
    if (!p) return;
    storicoPronto.add(idDispositivo);
    if (!p.storico) return;
    const { bolle, foto } = dati.storicoDispositivo({ idDispositivo, persona: p, adesso });
    for (const b of bolle) {
      const fileRef = `/sites/prova/BolleInArrivo/${b.IdClient}.jpg`;
      archivio.invii.bolle.push({ ...b, FileRef: fileRef, File: { Length: '11173' } });
      scenaDi.set(fileRef, 'bolla');
      bollaNelMagazzino({
        idClient: b.IdClient, commessa: b.Commessa, operatore: b.Operatore, dataScatto: b.DataScatto, fase: b.Fase, fileRef, lunghezza: 11173,
        idDispositivo, progressivo: b.Progressivo, created: b.Created.toISOString(),
      });
    }
    aggiungiFoto(foto);
  }

  // Le bolle e le foto mandate dai dispositivi: come il flow vero, un idClient
  // già visto è `gia_presente`; le altre entrano nella raccolta (storico,
  // ultime foto) e le bolle anche nel Magazzino, come «Nuova».
  const riceviInvio = (tipo, d) => {
    if (!d || typeof d !== 'object' || !d.idClient) return { stato: 400, corpo: { esito: 'payload_incompleto' } };
    if (d.token !== TOKEN) return { stato: 401, corpo: { esito: 'token_non_valido' } };
    if (archivio.invii[tipo].some(r => r.IdClient === d.idClient)) return { stato: 200, corpo: { esito: 'gia_presente' } };
    const byte = d.contenutoBase64 ? Buffer.from(String(d.contenutoBase64), 'base64') : null;
    const ora = new Date();
    const fileRef = `/sites/prova/${tipo === 'bolle' ? 'BolleInArrivo' : 'FotoCantiere'}/${d.nomeFile || `${d.idClient}.jpg`}`;
    if (byte) fileMandati.set(fileRef, byte);
    // Come il ponte vero (funzioni/src/ponte.js): da un dispositivo registrato
    // l'operatore è la sua persona, non il nome scritto nel corpo.
    const suo = dati.personaDiNome(personaDi.get(String(d.idDispositivo || '')) || '');
    const operatore = suo ? dati.firma(suo) : (d.operatore || '');
    d = { ...d, operatore };
    const comuni = {
      IdClient: d.idClient, IdDispositivo: d.idDispositivo || '', Commessa: d.commessa || '', Fase: d.fase || '', Operatore: operatore,
      Progressivo: d.progressivo ?? null, Created: ora, FileRef: fileRef, File: { Length: String(byte ? byte.length : 0) },
    };
    if (tipo === 'bolle') {
      archivio.invii.bolle.push({ ...comuni, DataScatto: d.dataInvio || '' });
      bollaNelMagazzino({
        idClient: d.idClient, commessa: d.commessa, operatore, dataScatto: d.dataInvio, fase: d.fase, fileRef, lunghezza: byte ? byte.length : 0,
        idDispositivo: d.idDispositivo, progressivo: d.progressivo, created: ora.toISOString(),
      });
    } else {
      archivio.invii.foto.push({
        ...comuni, DataScatto: d.dataScatto || '', Piano: d.piano || null, Unita: d.unita || null, Prospetto: d.prospetto || null, Scala: d.scala || null,
        Genere: d.genere || 'foto', Tipo: d.tipo || '', Nota: d.nota || '',
      });
    }
    return { stato: 200, corpo: { esito: 'ok' } };
  };

  flow.stato.risposte = async (d0, _n, url) => {
    const d = d0;
    let esito;
    if (url.startsWith('/accesso')) {
      esito = await acc.gestisci(d);
      if (d && d.azione === 'chiedi' && d.impronta) {
        const par = d.parametri || {};
        await abilita(d.impronta, par.nome, par.idDispositivo);
      }
    } else if (url.startsWith('/stato-fatture')) esito = await sf.gestisci(d);
    else if (url.startsWith('/magazzino')) esito = await mag.gestisci(d);
    else if (url.startsWith('/sal')) esito = await sal.gestisci(d, { registra: () => {} });
    else if (url.startsWith('/giri')) esito = await giriOra().gestisci(d);
    else if (url.startsWith('/giro-fatture')) esito = await giroF.gestisci(d);
    else if (url.startsWith('/segnalazioni-ricevitore')) esito = await regole.riceviPasso(d, archivio, { token: TOKEN, identita });
    else if (url.startsWith('/segnalazioni')) {
      if (d && d.storico !== undefined) preparaStorico(String(d.idDispositivo || ''));
      esito = await regole.leggi(d, archivio, { token: TOKEN, identita });
    } else if (url.startsWith('/bolle')) esito = riceviInvio('bolle', d);
    else if (url.startsWith('/foto')) esito = riceviInvio('foto', d);
    else return 200;
    // Una risposta binaria (copia della fattura, foto intera): passa com'è. Prima
    // del B2 passava solo quella dello Stato fatture, e la foto intera usciva
    // come JSON vuoto: l'app diceva «Le foto non si vedono ancora».
    if (esito && esito.binario) return { stato: esito.stato, binario: Buffer.from(esito.binario), tipo: esito.tipo, intestazioni: { 'Cache-Control': 'private, no-store' } };
    if (esito && typeof esito === 'object' && 'corpo' in esito) {
      const corpo = typeof esito.corpo === 'string' ? esito.corpo : JSON.stringify(esito.corpo || {});
      return { stato: esito.stato, corpo: sostituisci(corpo) };
    }
    return esito;
  };
  return {
    app, flow, identita, archivio, abilita, TOKEN, flowIndirizzo, datiMagazzino: datiMag, corseGiri: corse, adesso, archivioGiro, fatture: finta,
    persone: dati.PERSONE_BANCO.filter(p => PERSONE.some(x => x.nome === p.nome)).map(p => ({ nome: p.nome, firma: dati.firma(p), ruolo: p.ruolo || '' })),
    // Una persona che questo banco non ha si rifiuta subito, con le persone che ha
    // (senza `prova: true` ci sono solo Mario Rossi, Operaio Uno e Operaio Due).
    usaPersona: n => {
      if (!persone.some(p => p.nome === n)) throw new Error(`banco: «${n}» non è fra le persone di questo banco (${persone.map(p => p.nome).join(', ')}); per le persone della prova dei percorsi: creaBanco({ porta, prova: true })`);
      personaNuovi = n;
    },
    chiudi: async () => { await app.chiudi(); await flow.chiudi(); },
  };
}

// Prepara una pagina come il dispositivo di prova di «Mario Rossi»: endpoint,
// registrazione (abilitata subito dal banco), tema. Restituisce l'id di una
// segnalazione inventata aperta e passata a «Operaio Uno», se `segnalazione`.
async function preparaDispositivo(pagina, indirizzo, { tema = 'chiaro', segnalazione = true } = {}) {
  await pagina.goto(`${indirizzo}/banco`);
  await pagina.waitForURL(/index\.html/);
  await pagina.evaluate(async scelta => {
    localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Persona di prova' }));
    if (window.temaApp) window.temaApp.imposta(scelta);
    const a = await import('./core/accesso.js');
    const { idDispositivo } = await import('./core/dispositivo.js');
    await a.chiamaAccesso('chiedi', { nome: 'Dispositivo di prova', tipo: 'pc', idDispositivo: await idDispositivo() });
    await a.aggiornaAccesso();
  }, tema);
  if (!segnalazione) return '';
  return pagina.evaluate(async () => {
    const a = await import('./core/accesso.js');
    const s = JSON.parse(localStorage.getItem('llitalia.segnalazioni'));
    const id = crypto.randomUUID();
    const corpo = await a.conFirma({
      token: s.token, azione: 'apertura', idClient: crypto.randomUUID(), idSegnalazione: id, operatore: 'Mario Rossi', passaA: 'Operaio Uno',
      titolo: 'Luce scale spenta', testo: 'Prova: la luce delle scale non si accende.', commessa: 'CED', ambito: 'Parti comuni', piano: '', unita: '', parteComune: 'Tutto l\'edificio',
      dataIntervento: new Date().toISOString(), idDispositivo: 'dispositivo-prova-0631', versioneApp: '0.63.1', foto: [],
    }, 'segnalazioni');
    await fetch(s.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    return id;
  });
}

module.exports = { avviaStaticoSostituito, creaBanco, preparaDispositivo, sostituisci, operatoriVeri, SIGLE_VERE, TOKEN };

if (require.main === module) {
  creaBanco({ prova: true, giroFatture: true }).then(b => {
    console.log(`Banco acceso: ${b.app.indirizzo}/banco  (funzioni su ${b.flowIndirizzo})`);
  }).catch(e => { console.error(e); process.exit(1); });
}
