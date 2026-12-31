// Schermate di «Arrivato › Per materiale», da guardare una per una e per il Designer. NON è un
// collaudo: i conti li prova il 174. Si usa a mano:
//   DESTINAZIONE=<cartella> node collaudi/schermate-materiali.js
// Computer 1536 e telefono 390 in chiaro e in scuro; 1024, 1920 e 360 solo l'elenco e PerData, in chiaro.
//   Elenco         le tre schede; descrizioni lunghe, fase dal nome lungo, senza fase, senza fornitore
//   Aperto         un materiale aperto: tutti gli avvisi, tre consegne, una bolla con due righe
//   DescrizioneLunga  il materiale dal nome lungo, aperto: il nome si legge intero
//   FiltroFase     la fase accesa; al telefono «Filtri» aperto
//   DueFiltri      fase e fornitore accesi, niente trovato
//   Ricerca        niente trovato con la ricerca
//   PerData        l'altra vista, con la frase nuova in testa
//   NonDisponibili le funzioni di prima
//   Vuoto          un cantiere senza arrivi
// DATI INVENTATI.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const aiuto = require('./aiuto');
const { creaBanco, PC, TELEFONO, STRETTO } = require('./banco-arrivato');

const { DESTINAZIONE } = process.env;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
// Da PC scorre il contenuto, non la pagina: con la finestra alta la schermata prende tutto.
const ALTA = 1700;
const due = n => String(n).padStart(2, '0');
const g = new Date();
const ORA = `${g.getFullYear()}${due(g.getMonth() + 1)}${due(g.getDate())}${due(g.getHours())}${due(g.getMinutes())}`;
const LASTRA = 'Lastra inventata in cartongesso idrorepellente per ambienti umidi, bordo assottigliato, 1200 × 3000 mm, spessore';
const RIGHE = [
  { Id: 1, Articolo: 'Colla per blocchi', Codice: 'A3015', Quantita: 40, Unita: 'sacco', Bolla: '100', Giorno: '2026-12-22', Fase: 'Murature', IdClient: 'foto-alfa' },
  { Id: 2, Articolo: 'Colla per blocchi', Codice: 'A3015', Quantita: 20, Unita: 'sacco', Bolla: '100', Giorno: '2026-12-22', Fase: 'FinituraPartiComuniInterne', IdClient: 'foto-alfa', Proposto: true },
  { Id: 3, Articolo: 'Colla per blocchi', Codice: 'A3015', Quantita: null, Unita: 'sacco', Bolla: '98', Giorno: '2026-12-09', Fase: 'Murature', IdClient: 'foto-gamma', Proposto: true },
  { Id: 4, Articolo: 'Colla per blocchi, sacco da 25 kg', Codice: 'A3015', Quantita: 30, Unita: 'sacco', Bolla: 'S/N 24/11/2026', Giorno: '2026-11-24', Fase: 'Murature', IdClient: 'SenzaFoto-PROVA-1' },
  { Id: 5, Articolo: 'Colla per blocchi', Codice: 'A3015', Quantita: 1, Unita: 'bancale', Bolla: '101', Giorno: '2026-12-15', Fase: 'Murature', IdClient: 'foto-beta-1' },
  // Due lastre che si distinguono solo in fondo al nome.
  { Id: 6, Articolo: `${LASTRA} 13 mm`, Codice: '88-902', Quantita: 150, Unita: 'm²', Bolla: 'B/561', Giorno: '2026-12-17', Fase: 'Murature', IdClient: 'foto-beta-2', Fornitore: 'BETA' },
  { Id: 7, Articolo: `${LASTRA} 15 mm`, Codice: '88-903', Quantita: 1240.5, Unita: 'm²', Bolla: 'B/562', Giorno: '2025-12-17', Fase: null, Fornitore: 'BETA' },
  { Id: 8, Articolo: 'Paraspigoli', Codice: 'G70', Quantita: null, Unita: 'pz', Bolla: '3307', Fase: 'Murature', Fornitore: 'BETA' },
  { Id: 9, Articolo: 'Secchi da muratore', Codice: 'D9001', Quantita: 20, Unita: 'pz', Natura: 'Minuto', Bolla: '55', Fase: 'Murature', Fornitore: 'NESSUNO' },
  { Id: 10, Articolo: 'Sabbia lavata', Codice: null, Quantita: 12, Unita: 'm³', Bolla: '3312', Giorno: '2026-12-05', Fase: 'Murature', IdClient: 'foto-epsilon', Proposto: true, Fornitore: 'BETA' },
  { Id: 11, Articolo: `${LASTRA} 18 mm`, Codice: null, Quantita: 6, Unita: 'pz', Bolla: 'B/540', Giorno: '2026-12-10', Fase: 'FinituraPartiComuniInterne', Proposto: true, Fornitore: 'BETA' },
  { Id: 12, Articolo: 'Chiodi in acciaio', Codice: null, Quantita: 5, Unita: 'kg', Natura: 'Minuto', Bolla: '74/26', Giorno: '2026-11-25', Fase: null, IdClient: 'SenzaFoto-PROVA-2' },
  // Una natura che non si conosce: la frase sopra l'elenco.
  { Id: 13, Articolo: 'Cosa inventata', Codice: 'X1', Quantita: 1, Unita: 'pz', Natura: 'MaiVista' },
];

async function principale() {
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  const imp = f => import(pathToFileURL(path.join(__dirname, '..', 'funzioni', f)).href);
  const { vistaMateriali } = await imp('src/magazzino.js');
  const { righeDalDatabase } = await imp('collaudi/magazzino-materiali-righe.js');
  const piene = vistaMateriali(await righeDalDatabase(RIGHE));
  const vuote = vistaMateriali([]);
  const browser = await aiuto.apriBrowser();
  const statico = await aiuto.avviaStatico();
  const flow = await aiuto.avviaFlow();
  try {
    const banco = await creaBanco({ browser, indirizzo: statico.indirizzo, flow, aiuto });
    const altro = flow.stato.risposte;
    let caso = 'piene';
    flow.stato.risposte = async (d, n, url) => {
      if (!url.startsWith('/magazzino') || !d || d.azione !== 'materiali') return altro(d, n, url);
      if (caso === 'prima') return { stato: 400, corpo: { esito: 'payload_incompleto', campo: 'azione' } };
      return { stato: 200, corpo: { esito: 'ok', commessa: 'MNG', letto: new Date().toISOString(), ...(caso === 'vuote' ? vuote : piene) } };
    };
    const VISTA = '#/magazzino/MNG/arrivato?per=materiale';
    const VOCE = '[data-materiale]';
    for (const [largo, opzioni, temi] of [[1536, { ...PC, viewport: { width: 1536, height: ALTA } }, ['chiaro', 'scuro']], [390, TELEFONO, ['chiaro', 'scuro']],
      [1024, { ...PC, viewport: { width: 1024, height: ALTA } }, ['chiaro']], [1920, { ...PC, viewport: { width: 1920, height: ALTA } }, ['chiaro']], [360, STRETTO, ['chiaro']]]) {
      for (const tema of temi) {
        caso = 'piene';
        const t = await banco.dispositivo(`${largo}${tema}`, opzioni, tema);
        const p = t.pagina;
        const telefono = largo < 1024;
        const scatta = async nome => {
          await p.waitForTimeout(400);
          await p.evaluate(() => window.scrollTo(0, 0));
          await p.waitForTimeout(150);
          const file = `AppMateriali${nome}${telefono ? 'Telefono' : 'Pc'}${largo}${tema === 'scuro' ? 'Scuro' : 'Chiaro'}${ORA}Claude.png`;
          await p.screenshot({ path: path.join(DESTINAZIONE, file), fullPage: true });
          console.log(file);
        };
        const apri = id => p.click(telefono ? `[data-materiale="${id}"] .mg-mat-apri` : `tr[data-materiale="${id}"] > td:first-child`);
        await banco.vai(t, VISTA, VOCE);
        await p.waitForSelector('a[data-apre-bolla]', { timeout: 8000 }).catch(() => {});
        await scatta('Elenco');
        if (largo === 1536 || largo === 390) {
          await apri('m4');
          await scatta('Aperto');
          await apri('m4');
          await apri('m6');
          await scatta('DescrizioneLunga');
          await apri('m6');
          if (telefono) await p.click('#mg-mat-filtri');
          await p.selectOption('#mg-mat-fase', 'FinituraPartiComuniInterne');
          await scatta('FiltroFase');
          await p.selectOption('#mg-mat-fase', '(senza)');
          await p.selectOption('#mg-mat-fornitore', { label: 'Fornitore non indicato' });
          await scatta('DueFiltri');
          await p.click('.mg-vuoto [data-togli="filtri"]');
          await p.fill('#mg-mat-cerca', 'piastrelle');
          await scatta('Ricerca');
          await banco.vai(t, '#/magazzino/MNG/arrivato', '[data-carico]');
          await scatta('PerData');
          caso = 'prima';
          await banco.vai(t, VISTA, '.mg-mat-info');
          await scatta('NonDisponibili');
          caso = 'vuote';
          await banco.vai(t, VISTA, '.mg-vuoto');
          await scatta('Vuoto');
        }
        if (largo !== 1536 && largo !== 390) {
          await banco.vai(t, '#/magazzino/MNG/arrivato', '[data-carico]');
          await scatta('PerData');
        }
        await t.contesto.close();
      }
    }
  } finally {
    await browser.close();
    await statico.chiudi();
    await flow.chiudi();
  }
}

principale().then(() => process.exit(0), errore => { console.error(errore); process.exit(1); });
