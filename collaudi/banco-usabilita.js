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
// Dati: solo INVENTATI. Nel codice servito e nelle risposte delle funzioni le
// sigle e gli indirizzi dei cantieri e i nomi veri sono sostituiti (come in
// schermate-0630-magazzino.js); i dati delle liste finte nascono già con le
// sigle sostituite.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');
const aiuto = require('./aiuto');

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

const PAGINA_BANCO = flowIndirizzo => `<!DOCTYPE html><meta charset="utf-8"><title>Banco</title>
<p>Preparo il dispositivo di prova…</p>
<script>
localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Mario Rossi' }));
localStorage.setItem('llitalia.segnalazioni', JSON.stringify({ endpoint: '${flowIndirizzo}/segnalazioni-ricevitore', endpointElenco: '${flowIndirizzo}/segnalazioni-elenco', token: '${TOKEN}' }));
localStorage.setItem('llitalia.bolle', JSON.stringify({ endpoint: '${flowIndirizzo}/bolle', token: '${TOKEN}' }));
localStorage.setItem('llitalia.foto', JSON.stringify({ endpoint: '${flowIndirizzo}/foto', token: '${TOKEN}' }));
(async () => {
  await new Promise(r => setTimeout(r, 300));
  location.href = '/index.html#/home';
  // La registrazione la chiede la pagina che segue (vedi «registra»).
})();
</script>`;

function avviaStaticoSostituito(porta, flowIndirizzo) {
  const server = http.createServer((req, res) => {
    const rotta = decodeURIComponent(String(req.url).split('?')[0]);
    if (rotta === '/banco') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(PAGINA_BANCO(flowIndirizzo));
      return;
    }
    let file = path.join(RADICE, rotta === '/' ? 'index.html' : rotta);
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(RADICE) || !fs.existsSync(file)) { res.writeHead(404); res.end('non trovato'); return; }
    const estensione = path.extname(file);
    const tipo = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' }[estensione] || 'application/octet-stream';
    let corpo = fs.readFileSync(file);
    if (['.js', '.html'].includes(estensione) && !/[\\/]vendor[\\/]/.test(file)) corpo = Buffer.from(sostituisci(corpo.toString('utf8')));
    res.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': 'no-store' });
    res.end(corpo);
  });
  return new Promise(r => server.listen(porta, '127.0.0.1', () => r({ indirizzo: `http://127.0.0.1:${porta}`, chiudi: () => new Promise(x => server.close(x)) })));
}

const PERSONE = [
  {
    nome: 'Mario Rossi', ufficio: '', tipo: 'persona',
    moduli: ['bolle', 'foto', 'segnalazioni', 'stato-fatture', 'validazione-fatture', 'magazzino', 'sal'],
    ruoli: ['firma', 'amministra', 'apre', 'riceve', 'coordina'],
  },
  { nome: 'Operaio Uno', ufficio: '', tipo: 'persona', moduli: ['segnalazioni', 'validazione-fatture', 'sal'], ruoli: ['apre', 'riceve'] },
  { nome: 'Operaio Due', ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve'] },
];

// `decisioniImporto` (dalla 0.65.1): l'impostazione SAL_DECISIONI_IMPORTO,
// spenta come in esercizio; il collaudo 80 la accende per misurare i tre
// pulsanti della decisione, che con l'impostazione spenta non ci sono.
async function creaBanco({ porta = PORTA, decisioniImporto = false } = {}) {
  const flow = await aiuto.avviaFlow(porta + 1);
  const flowIndirizzo = `http://127.0.0.1:${porta + 1}`;
  const app = await avviaStaticoSostituito(porta, flowIndirizzo);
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
  const { creaListeMagazzino } = await imp('src/liste-magazzino.js');
  const { creaMagazzino } = await imp('src/magazzino.js');
  const { creaListeMagazzinoFinte, datiInventati } = await imp('collaudi/liste-magazzino-finte.js');
  const { creaListeSal } = await imp('src/liste-sal.js');
  const { creaSal } = await imp('src/sal.js');
  const { creaListeSalFinte, datiSalInventati } = await imp('collaudi/liste-sal-finte.js');

  const sito = 'https://esempio.sharepoint.invalid/sites/prova';
  const archivio = creaMemoria();
  const identita = idMod.creaIdentita({
    dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
  });
  const acc = creaAccesso({ identita, token: TOKEN });
  // I dati finti nascono già con le sigle sostituite: le richieste firmate
  // dall'app non si possono ritoccare (la firma copre il corpo).
  const finta = creaListaFinta({ righe: giro(righeInventate(240, { [vera('CED')]: 120, [vera('BOS')]: 60, [vera('DUN1')]: 40, [vera('FAG')]: 20 }), sostituisci) });
  for (const r of finta.righe) if (r.Fattura) r.Fattura = r.Fattura.replace('http://server-di-prova.invalid/fatture/', `${sito}/CopieLeggibiliFatture/`);
  const vfinta = creaListaValidazioniFinta();
  const sf = sfMod.creaStatoFatture({
    identita, lista: creaListaStatoFatture({ sito, chiama: finta.chiama }), validazioni: creaListaValidazioni({ sito, chiama: vfinta.chiama }),
    copie: creaLettoreCopie({ sito, chiama: async () => ({ byte: new Uint8Array(Buffer.from('%PDF-1.4\n%%EOF')) }) }), token: TOKEN, registra: () => {},
  });
  const mag = creaMagazzino({
    identita,
    liste: creaListeMagazzino({ sito, chiama: creaListeMagazzinoFinte({ dati: datiInventati({ commesse: ['CED', 'DUN2'] }) }).chiama, attendi: async () => {} }),
    token: TOKEN,
  });
  // Con le decisioni accese la lista finta ha anche la colonna `Pagamento`.
  const finteSal = creaListeSalFinte({ dati: giro(datiSalInventati(), sostituisci) });
  finteSal.stato.pagamento = decisioniImporto;
  const sal = creaSal({ identita, liste: creaListeSal({ sito, chiama: finteSal.chiama, decisioniImporto }), token: TOKEN });
  const persone = await identita.elencoPersone();
  const idDi = nome => persone.find(p => p.nome === nome).id;

  // Ogni dispositivo che chiede la registrazione è abilitato subito.
  let personaNuovi = 'Mario Rossi';
  const abilita = async impronta => {
    const riga = await identita.dispositivo(impronta);
    if (riga && riga.partizione !== 'abilitati') {
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(personaNuovi) });
    }
    identita.scorta.add(impronta);
  };

  flow.stato.risposte = async (d0, _n, url) => {
    const d = d0;
    let esito;
    if (url.startsWith('/accesso')) {
      esito = await acc.gestisci(d);
      if (d && d.azione === 'chiedi' && d.impronta) await abilita(d.impronta);
    } else if (url.startsWith('/stato-fatture')) {
      esito = await sf.gestisci(d);
      if (esito.binario) return { stato: esito.stato, binario: Buffer.from(esito.binario), tipo: esito.tipo };
    } else if (url.startsWith('/magazzino')) esito = await mag.gestisci(d);
    else if (url.startsWith('/sal')) esito = await sal.gestisci(d, { registra: () => {} });
    else if (url.startsWith('/segnalazioni-ricevitore')) esito = await regole.riceviPasso(d, archivio, { token: TOKEN, identita });
    else if (url.startsWith('/segnalazioni')) esito = await regole.leggi(d, archivio, { token: TOKEN, identita });
    else return 200; // bolle e foto: il flow finto accetta
    if (esito && typeof esito === 'object' && 'corpo' in esito) {
      const corpo = typeof esito.corpo === 'string' ? esito.corpo : JSON.stringify(esito.corpo || {});
      return { stato: esito.stato, corpo: sostituisci(corpo) };
    }
    return esito;
  };
  return {
    app, flow, identita, archivio, abilita, TOKEN, flowIndirizzo,
    usaPersona: n => { personaNuovi = n; },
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

module.exports = { creaBanco, preparaDispositivo, sostituisci, operatoriVeri, SIGLE_VERE, TOKEN };

if (require.main === module) {
  creaBanco().then(b => {
    console.log(`Banco acceso: ${b.app.indirizzo}/banco  (funzioni su ${b.flowIndirizzo})`);
  }).catch(e => { console.error(e); process.exit(1); });
}
