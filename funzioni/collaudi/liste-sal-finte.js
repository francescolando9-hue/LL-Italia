// Le liste del SAL finte, per i collaudi (dalla 0.63.0). DATI INVENTATI:
// fornitori, voci, quantità e prezzi non vengono da nessun archivio.
//
// `chiama(indirizzo, { metodo, corpo })` risponde come il REST di SharePoint in
// `nometadata` a quello che manda src/liste-sal.js: elenco dei campi, righe con
// `$select`, `$filter` (eq fra apici, or, parentesi), `$orderby` su ID, `$top`
// e `$skiptoken` (`Paged=TRUE&p_ID=…`); POST di una riga nuova. Conta le
// richieste e sa rispondere 403 o senza una colonna, per i casi che falliscono.

// Le colonne delle gemelle come le crea il giro (ModuloAppSal.psm1, commit
// 4ac2497 del ramo modulo-app di GiroSal), più quelle di sistema.
export const COLONNE = {
  ConteggiSalProva: ['ID', 'Title', 'Fornitore', 'FornitoreRif', 'Commessa', 'SerieSal', 'NumeroSal', 'PeriodoDa', 'PeriodoA', 'Arrivato', 'Stato', 'MotivoStato',
    'TotaleDichiarato', 'TotaleRicalcolato', 'RigheVerdi', 'RigheGialle', 'RigheRosse', 'FileConteggio', 'BozzaSal', 'GiratoA', 'UltimoGiro', 'Created', 'Modified'],
  RigheConteggiSalProva: ['ID', 'Title', 'ChiaveConteggio', 'VoceFornitore', 'VoceDizionario', 'Fase', 'Attivita', 'Lavorazione', 'Posizione', 'Scala', 'Piano', 'Unita', 'UM',
    'QuantitaDichiarata', 'QuantitaGiaContabilizzata', 'QuantitaProgetto', 'FonteQuantita', 'PrezzoDichiarato', 'PrezzoRiferimento', 'FontePrezzo', 'DocumentoPrezzo',
    'ImportoDichiarato', 'ImportoRicalcolato', 'Esito', 'MotivoEsito', 'RigaSospesa', 'Created', 'Modified'],
  RichiesteGiroSalProva: ['ID', 'Title', 'Tipo', 'RichiestaDa', 'Richiesta', 'Stato', 'Esito', 'Created', 'Modified'],
  ValidazioniSalProva: ['ID', 'Title', 'ChiaveRiga', 'IdPersona', 'Persona', 'Esito', 'Nota', 'Quando', 'GiratoDa', 'GiratoIl', 'Dispositivo', 'Created', 'Modified'],
  // Dalla 0.63.1 (ModuloAppSal.psm1, commit ab66eff del ramo modulo-app).
  RigheSospeseSalProva: ['ID', 'Title', 'Fornitore', 'Commessa', 'Conteggio', 'ChiaveConteggio', 'RigaConteggio', 'Importo', 'Motivo', 'PropostaRun',
    'Decisione', 'DettaglioDecisione', 'Esito', 'Aperta', 'UltimoGiro', 'Created', 'Modified'],
  SalEmessiSalProva: ['ID', 'Title', 'Fornitore', 'Commessa', 'SerieSal', 'Genere', 'NumeroSal', 'DataSal', 'PeriodoDa', 'PeriodoA', 'ImportoSal', 'Credito',
    'Ritenuta', 'PercorsoPdf', 'EmessoIl', 'ChiaveConteggio', 'UltimoGiro', 'Created', 'Modified'],
  // Dalla 0.65.0: la raccolta documenti della posta inviata (colonne di sistema).
  EmissioniSal: ['ID', 'FileLeafRef', 'FileRef', 'Created', 'Modified'],
};
// Dove stanno i file della raccolta finta.
export const CARTELLA_EMISSIONI = '/sites/prova/EmissioniSal';

// Il motivo di una riga sospesa, su più righe (DATI INVENTATI).
export const MOTIVO_SOSPESA = [
  'Voce non trovata nel listino di prova.',
  'Dichiarati 25 m a 10,00 €/m: nel modello di prova la voce non c\'è.',
  'Serve la scheda del fornitore per chiudere.',
].join('\n');

export const CHIAVE_A = 'FornitoreProvaAlfa/202612091948ConteggioProva1.xlsx|SNZ2.2';
export const CHIAVE_B = 'FornitoreProvaBeta/202612091950ConteggioProva2.xlsx|MNG';
export const CHIAVE_SOSPESO = 'FornitoreProvaGamma/202612091952ConteggioProva3.xlsx|';
// Il resoconto del Sospeso (dalla 0.63.0 si mostra per intero): più righe e
// più di 2000 caratteri, DATI INVENTATI.
export const MOTIVO_SOSPESO = [
  'Foglio senza cantiere: la commessa non si ricava né dal nome del file né dalle voci.',
  '',
  'Cosa non torna:',
  ...Array.from({ length: 24 }, (_, i) => `- voce di prova ${i + 1}: dichiarati ${(i + 1) * 10} m² a 12,50 €/m², nel listino di prova 12,00 €/m²; differenza ${(i + 1) * 5} €.`),
  '',
  'Scelte possibili: 1) il fornitore manda il foglio col cantiere; 2) si assegna a mano la commessa; 3) si scarta il foglio.',
  'Da decidere: (1) si chiede al fornitore il foglio col cantiere (2) si assegna a mano la commessa MNG (3) si scarta il foglio',
  'Fine del resoconto di prova.',
].join('\n');
export const CHIAVE_EMESSO = 'FornitoreProvaAlfa/202611161000ConteggioProva0.xlsx|SNZ2.2';

// Una riga inventata del conteggio `chiave`, numero `n`.
function riga(chiave, n, esito, extra = {}) {
  const q = 10 * n;
  const prezzo = 12.5 + n;
  return {
    Title: `${chiave}|${n}`, ChiaveConteggio: chiave, VoceFornitore: `Voce di prova numero ${n}`, VoceDizionario: `Lavorazione di prova ${n}`,
    Fase: n % 2 ? 'Strutture' : 'Murature', Attivita: n % 2 ? 'Pilastri' : 'Tramezzi', Lavorazione: 'N/D', Posizione: `Scala A, piano ${n}`,
    Scala: 'N/D', Piano: 'N/D', Unita: 'N/D', UM: 'm²',
    QuantitaDichiarata: q, QuantitaGiaContabilizzata: n === 1 ? 50 : 0, QuantitaProgetto: null, FonteQuantita: n % 3 === 0 ? 'non nel modello' : '',
    PrezzoDichiarato: prezzo, PrezzoRiferimento: esito === 'Verde' ? prezzo : prezzo - 1, FontePrezzo: 'SchedaFornitore', DocumentoPrezzo: 'Scheda di prova',
    ImportoDichiarato: q * prezzo, ImportoRicalcolato: q * (esito === 'Verde' ? prezzo : prezzo - 1),
    Esito: esito, MotivoEsito: esito === 'Verde' ? '' : 'prezzo sopra il riferimento del 4 %', RigaSospesa: '',
    ...extra,
  };
}

export function datiSalInventati() {
  const d = {
    ConteggiSalProva: [], RigheConteggiSalProva: [], RichiesteGiroSalProva: [], ValidazioniSalProva: [], RigheSospeseSalProva: [], SalEmessiSalProva: [],
    // Dalla 0.65.0: la raccolta EmissioniSal (vuota) e il contenuto dei file per FileRef.
    EmissioniSal: [], ContenutiFile: {},
    // Dalla 0.65.1: i byte dei PDF della raccolta, per FileRef.
    FilePdf: {},
  };
  let id = 1;
  const conteggio = (chiave, campi) => d.ConteggiSalProva.push({
    ID: id++, Title: chiave, Fornitore: '', Commessa: chiave.split('|')[1], SerieSal: 'Serie di prova', NumeroSal: 1,
    PeriodoDa: '2026-11-01T12:00:00Z', PeriodoA: '2026-11-30T12:00:00Z', Arrivato: '2026-12-09T18:48:00Z', MotivoStato: '',
    FileConteggio: `Archivio/${chiave.split('|')[0]}`, BozzaSal: '', UltimoGiro: '2026-12-09T18:58:00Z', ...campi,
  });
  const righe = (chiave, esiti, extra = () => ({})) => esiti.forEach((e, i) => d.RigheConteggiSalProva.push({ ID: id++, ...riga(chiave, i + 1, e, extra(i + 1)) }));
  // A: 6 righe, 4 verdi e 2 gialle; la 2 ha la quantità di progetto.
  conteggio(CHIAVE_A, { Fornitore: 'Fornitore Prova Alfa', Stato: 'Verificato', NumeroSal: 3, TotaleDichiarato: 1000, TotaleRicalcolato: 980, RigheVerdi: 4, RigheGialle: 2, RigheRosse: 0 });
  // Nessuna posizione (per «Cosa stai pagando» senza scala, piano né alloggio).
  righe(CHIAVE_A, ['Verde', 'Verde', 'Giallo', 'Verde', 'Giallo', 'Verde'], n => ({ Posizione: '', ...(n === 2 ? { QuantitaProgetto: 120, FonteQuantita: 'Snz22QuantitaProgettoProvaClaude.csv' } : {}) }));
  // B: 3 righe verdi.
  conteggio(CHIAVE_B, { Fornitore: 'Fornitore Prova Beta', Stato: 'Verificato', NumeroSal: 1, TotaleDichiarato: 500, TotaleRicalcolato: 500, RigheVerdi: 3, RigheGialle: 0, RigheRosse: 0 });
  // Posizioni piene; la 3 senza alloggio («parti comuni») e in meno («Si scala»).
  righe(CHIAVE_B, ['Verde', 'Verde', 'Verde'], n => ({
    // Codici del master (nvarchar(8) nel database): uno che non c'è fermerebbe il conteggio nell'app.
    Lavorazione: n < 3 ? 'LAV00901' : 'LAV00902', Scala: 'B', Piano: String(n), Unita: n < 3 ? `B${n}1` : '',
    ...(n === 3 ? { QuantitaDichiarata: -2, ImportoDichiarato: -31, ImportoRicalcolato: -31 } : {}),
  }));
  // Un conteggio fermo intero (senza commessa, senza righe) e uno già emesso.
  conteggio(CHIAVE_SOSPESO, { Fornitore: 'Fornitore Prova Gamma', Commessa: '', Stato: 'Sospeso', MotivoStato: MOTIVO_SOSPESO, RigheVerdi: 0, RigheGialle: 0, RigheRosse: 0 });
  conteggio(CHIAVE_EMESSO, { Fornitore: 'Fornitore Prova Alfa', Stato: 'Emesso', NumeroSal: 2, RigheVerdi: 1, RigheGialle: 0, RigheRosse: 0 });
  righe(CHIAVE_EMESSO, ['Verde']);
  // Righe sospese (dalla 0.63.1): 4, di cui 3 aperte; una senza commessa e
  // senza conteggio agganciato, una chiusa.
  const sospesa = campi => d.RigheSospeseSalProva.push({
    ID: id++, Commessa: '', Conteggio: '', ChiaveConteggio: '', RigaConteggio: '', Importo: null, Motivo: MOTIVO_SOSPESA, PropostaRun: '',
    Decisione: '', DettaglioDecisione: '', Esito: '', Aperta: true, UltimoGiro: '2026-12-09T19:00:00Z', ...campi,
  });
  sospesa({
    Title: 'RS-PROVA-001', Fornitore: 'Fornitore Prova Alfa', Commessa: 'SNZ2.2', Conteggio: '202612091948ConteggioProva1.xlsx', ChiaveConteggio: CHIAVE_A,
    RigaConteggio: 'Riga 7: voce di prova fuori listino', Importo: 250, PropostaRun: 'Chiedere la scheda al fornitore.\nNel frattempo lasciare fuori la riga.',
  });
  sospesa({
    Title: 'RS-PROVA-002', Fornitore: 'Fornitore Prova Alfa', Commessa: 'SNZ2.2', Conteggio: '202611161000ConteggioProva0.xlsx', ChiaveConteggio: CHIAVE_EMESSO,
    RigaConteggio: 'Riga 2', Importo: 90, Decisione: 'Pagare', DettaglioDecisione: 'Prezzo concordato a voce, confermato per iscritto.', Esito: 'Chiusa nel SAL 2', Aperta: false,
  });
  sospesa({
    Title: 'RS-PROVA-003', Fornitore: 'Fornitore Prova Beta', Commessa: 'MNG', Conteggio: '202612091950ConteggioProva2.xlsx', ChiaveConteggio: CHIAVE_B,
    RigaConteggio: 'Riga 4', Importo: 1200.5,
  });
  sospesa({ Title: 'RS-PROVA-004', Fornitore: 'Fornitore Prova Gamma', Motivo: 'Cantiere non certo.\nLa voce vale per due commesse.' });
  // SAL emessi (dalla 0.63.1): 3, in ordine di ID diverso da quello di data.
  const emesso = campi => d.SalEmessiSalProva.push({
    ID: id++, SerieSal: 'Serie di prova', Genere: 'Lavori', PeriodoDa: '', PeriodoA: '', Credito: null, Ritenuta: null, ChiaveConteggio: '',
    EmessoIl: '', UltimoGiro: '2026-12-09T19:00:00Z', ...campi,
  });
  // Dalla 0.63.2 le colonne dell'invio (si leggono solo con `stato.invio`):
  // Alfa ha gli indirizzi (inventati, dominio .invalid), Beta no; Alfa 2 è già inviato.
  const A_ALFA = 'A: ufficio@alfa-prova.invalid | Cc: amministrazione@alfa-prova.invalid';
  emesso({
    Title: '202610151200SalProvaAlfa1', Fornitore: 'Fornitore Prova Alfa', Commessa: 'SNZ2.2', NumeroSal: 1, DataSal: '2026-10-15T12:00:00Z',
    ImportoSal: 500, Credito: 475, Ritenuta: 25, PercorsoPdf: 'Archivio/SL/202610151200SalProvaAlfa1.pdf', EmessoIl: '2026-10-15T15:00:00Z',
    InvioNome: 'Alfa Prova srl', InvioA: A_ALFA,
  });
  emesso({
    Title: '202612011200SalProvaBeta1', Fornitore: 'Fornitore Prova Beta', Commessa: 'MNG', Genere: 'Noleggio', NumeroSal: 1, DataSal: '2026-12-01T12:00:00Z',
    ImportoSal: 300, Credito: 285, Ritenuta: 15, PercorsoPdf: 'Archivio/SL/202612011200SalProvaBeta1.pdf',
    InvioNome: 'Beta Prova srl', InvioA: '',
  });
  emesso({
    Title: '202611201200SalProvaAlfa2', Fornitore: 'Fornitore Prova Alfa', Commessa: 'SNZ2.2', NumeroSal: 2, DataSal: '2026-11-20T12:00:00Z',
    PeriodoDa: '2026-11-01T12:00:00Z', PeriodoA: '2026-11-15T12:00:00Z', ImportoSal: 800, Credito: 760, Ritenuta: 40,
    PercorsoPdf: 'Archivio/SL/202611201200SalProvaAlfa2.pdf', EmessoIl: '2026-11-20T16:00:00Z', ChiaveConteggio: CHIAVE_EMESSO,
    InvioNome: 'Alfa Prova srl', InvioA: A_ALFA, InviatoIl: '2026-11-21T09:30:00Z', InviatoA: A_ALFA, EsitoInvio: 'Inviato',
  });
  return d;
}

// Una mail della posta inviata nella raccolta finta (dalla 0.65.0): un PDF per
// titolo e, se `mail` non è null, il `Mail.json` (testo; DATI INVENTATI, domini
// .invalid). Come il flusso: tutti col prefisso `prefisso`.
let prossimoFile = 50000;
// Un PDF di prova: «%PDF-» in testa e il testo che dice di chi è.
export const pdfFinto = testo => new Uint8Array(Buffer.from(`%PDF-1.4\n% PDF di prova: ${testo}\n%%EOF\n`, 'utf8'));
// `cartella` (dalla 0.65.1): dove stanno i file, se la raccolta ha un altro nome nell'indirizzo.
export function aggiungiEmissione(dati, prefisso, titoli, mail, cartella = CARTELLA_EMISSIONI) {
  const file = nome => {
    const ref = `${cartella}/${nome}`;
    dati.EmissioniSal.push({ ID: prossimoFile++, FileLeafRef: nome, FileRef: ref, Modified: '2026-12-10T08:00:00Z' });
    return ref;
  };
  // Dalla 0.65.1 («Apri il PDF») ogni PDF ha i suoi byte: un PDF minimo inventato.
  for (const t of titoli) {
    const ref = file(`${prefisso}_${t}.pdf`);
    if (dati.FilePdf) dati.FilePdf[ref] = pdfFinto(`${prefisso} ${t}`);
  }
  if (mail !== null) dati.ContenutiFile[file(`${prefisso}_Mail.json`)] = typeof mail === 'string' ? mail : JSON.stringify(mail);
}

// --- Un interprete del poco OData che serve ------------------------------------
function chiusa(s) {
  let p = 0; let dentro = false;
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === '\'') dentro = !dentro;
    if (dentro) continue;
    if (s[i] === '(') p += 1;
    if (s[i] === ')') { p -= 1; if (p === 0) return i; }
  }
  return -1;
}
function dividi(s, op) {
  const parti = []; let p = 0; let da = 0; let dentro = false;
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === '\'') dentro = !dentro;
    if (dentro) continue;
    if (s[i] === '(') p += 1;
    if (s[i] === ')') p -= 1;
    if (p === 0 && s.startsWith(op, i)) { parti.push(s.slice(da, i)); da = i + op.length; i += op.length - 1; }
  }
  parti.push(s.slice(da));
  return parti;
}
function valuta(espr, riga) {
  const s = espr.trim();
  if (s.startsWith('(') && chiusa(s) === s.length - 1) return valuta(s.slice(1, -1), riga);
  for (const op of [' or ', ' and ']) {
    const parti = dividi(s, op);
    if (parti.length > 1) return op === ' or ' ? parti.some(p => valuta(p, riga)) : parti.every(p => valuta(p, riga));
  }
  // Un sì/no: `Campo eq 1` (o 0), come lo scrive src/liste-sal.js per `Aperta`.
  const b = /^([A-Za-z_]+)\s+eq\s+([01])$/.exec(s);
  if (b) return (riga[b[1]] === true || riga[b[1]] === 1) === (b[2] === '1');
  const m = /^([A-Za-z_]+)\s+eq\s+'((?:[^']|'')*)'$/.exec(s);
  if (!m) throw Object.assign(new Error(`filtro non capito: ${s}`), { stato: 400 });
  return String(riga[m[1]] ?? '') === m[2].replace(/''/g, "'");
}

export function creaListeSalFinte({ dati = datiSalInventati(), colonne = COLONNE } = {}) {
  const stato = {
    richieste: [], // ogni indirizzo chiamato, col metodo
    negata: '', // nome di una lista che risponde 403
    scritturaNegata: '', // nome di una lista che rifiuta le scritture
    senza: null, // { lista, colonna } tolta
    pagina: 500,
    // Le colonne della decisione dei Sospeso in RichiesteGiroSalProva (dalla
    // 0.63.1): finché non ci sono, la decisione non si scrive.
    decisione: false,
    // Dalla 0.63.2: le colonne dell'invio in SalEmessiSalProva, `Nota` in
    // RichiesteGiroSalProva e la scelta «InviaSal» di `Tipo` (`sceltaInvio`,
    // se non detto uguale a `invio`).
    invio: false,
    sceltaInvio: undefined,
    // Dalla 0.65.1: la colonna `Pagamento` in ValidazioniSalProva (decisioni
    // dell'importo; il giro la crea quando la conosce).
    pagamento: false,
    // Dalla 0.83.0: `PartitaIvaFornitore` in SalEmessiSalProva (la scriverà il giro; la tabella
    // del database ce l'ha già).
    fornitore: false,
    // Dalla 0.65.1: la cartella radice della raccolta EmissioniSal come la dice
    // SharePoint (RootFolder). Può avere un nome diverso dal titolo.
    cartellaEmissioni: CARTELLA_EMISSIONI,
  };
  let prossimoId = 10000;
  async function chiama(indirizzo, { metodo = 'GET', corpo } = {}) {
    stato.richieste.push(`${metodo} ${indirizzo}`);
    const u = new URL(indirizzo);
    // Un file della raccolta EmissioniSal (dalla 0.65.0): il contenuto letto
    // come JSON, come fa `chiama` in esercizio (src/index.js).
    const f = /GetFileByServerRelativeUrl\('(.*)'\)\/\$value$/.exec(decodeURIComponent(u.pathname));
    if (f) {
      if (stato.negata === 'EmissioniSal') throw Object.assign(new Error('SharePoint GET 403'), { stato: 403 });
      const ref = f[1].replace(/''/g, "'");
      if (!(ref in dati.ContenutiFile)) throw Object.assign(new Error('SharePoint GET 404'), { stato: 404 });
      return JSON.parse(dati.ContenutiFile[ref]);
    }
    // La cartella radice di una raccolta (dalla 0.65.1).
    const rf = /getbytitle\('([^']+)'\)\/RootFolder$/.exec(decodeURIComponent(u.pathname));
    if (rf) {
      if (stato.negata === rf[1]) throw Object.assign(new Error('SharePoint GET 403'), { stato: 403 });
      if (rf[1] !== 'EmissioniSal') throw Object.assign(new Error(`SharePoint GET 404 lista ${rf[1]}`), { stato: 404 });
      return { ServerRelativeUrl: stato.cartellaEmissioni };
    }
    const m = /getbytitle\('([^']+)'\)\/(fields|items)$/.exec(decodeURIComponent(u.pathname));
    if (!m) throw Object.assign(new Error(`indirizzo non capito: ${indirizzo}`), { stato: 400 });
    const [, lista, cosa] = m;
    if (!dati[lista]) throw Object.assign(new Error(`SharePoint GET 404 lista ${lista}`), { stato: 404 });
    if (stato.negata === lista) throw Object.assign(new Error('SharePoint GET 403'), { stato: 403 });
    const cols = [...colonne[lista], ...(stato.decisione && lista === 'RichiesteGiroSalProva' ? ['Scelta', 'TestoScelta', 'Nota'] : [])]
      .concat(stato.invio && lista === 'RichiesteGiroSalProva' && !stato.decisione ? ['Nota'] : [])
      .concat(stato.invio && lista === 'SalEmessiSalProva' ? ['InvioNome', 'InvioA', 'InviatoIl', 'InviatoA', 'EsitoInvio', 'MotivoInvio'] : [])
      .concat(stato.fornitore && lista === 'SalEmessiSalProva' ? ['PartitaIvaFornitore'] : [])
      .concat(stato.pagamento && lista === 'ValidazioniSalProva' ? ['Pagamento'] : [])
      .filter(c => !(stato.senza && stato.senza.lista === lista && stato.senza.colonna === c));
    if (cosa === 'fields') {
      // Le scelte di `Tipo` (dalla 0.63.2), come le dà il REST in nometadata.
      const scelte = ['PreparaBozza', 'DecisioneSospeso', ...((stato.sceltaInvio ?? stato.invio) ? ['InviaSal'] : [])];
      return { value: cols.map(c => ({ InternalName: c, ...(c === 'Tipo' ? { Choices: scelte } : {}) })) };
    }
    if (metodo === 'POST' && lista === 'RichiesteGiroSalProva' && corpo.Tipo && !['PreparaBozza', 'DecisioneSospeso', ...((stato.sceltaInvio ?? stato.invio) ? ['InviaSal'] : [])].includes(corpo.Tipo)) {
      throw Object.assign(new Error('SharePoint POST 400 scelta di Tipo'), { stato: 400 });
    }
    if (metodo === 'POST') {
      if (stato.scritturaNegata === lista) throw Object.assign(new Error('SharePoint POST 403'), { stato: 403 });
      const fuori = Object.keys(corpo).filter(k => !cols.includes(k));
      if (fuori.length) throw Object.assign(new Error(`SharePoint POST 400 colonne ${fuori.join(',')}`), { stato: 400 });
      const nuova = { ID: prossimoId++, ...corpo };
      dati[lista].push(nuova);
      return nuova;
    }
    const q = u.searchParams;
    let righe = [...dati[lista]];
    const filtro = q.get('$filter');
    if (filtro) righe = righe.filter(r => valuta(filtro, r));
    const ordine = q.get('$orderby') || 'ID asc';
    righe.sort((a, b) => (ordine.endsWith('desc') ? b.ID - a.ID : a.ID - b.ID));
    const salto = q.get('$skiptoken');
    if (salto) {
      const dopo = Number(/p_ID=(\d+)/.exec(salto)[1]);
      righe = righe.filter(r => (ordine.endsWith('desc') ? r.ID < dopo : r.ID > dopo));
    }
    const top = Math.min(Number(q.get('$top') || 100), stato.pagina);
    const pagina = righe.slice(0, top);
    const sel = (q.get('$select') || '').split(',').filter(Boolean);
    const value = pagina.map(r => Object.fromEntries(sel.map(c => [c, r[c] === undefined ? null : r[c]])));
    const risposta = { value };
    if (righe.length > top) {
      const resto = new URL(indirizzo);
      resto.searchParams.set('$skiptoken', `Paged=TRUE&p_ID=${pagina[pagina.length - 1].ID}`);
      risposta['odata.nextLink'] = resto.toString();
    }
    return risposta;
  }
  // Un file in byte (dalla 0.65.1, «Apri il PDF»), come `leggiFileSharePoint`
  // in src/index.js: { byte }, 404 se non c'è, 403 con la raccolta negata,
  // `troppoGrande` oltre `massimo`. Conta le richieste come `chiama`.
  async function leggiFile(indirizzo, { massimo }) {
    stato.richieste.push(`GET ${indirizzo}`);
    const f = /GetFileByServerRelativePath\(decodedurl='(.*)'\)\/\$value$/.exec(decodeURIComponent(new URL(indirizzo).pathname));
    if (!f) throw Object.assign(new Error(`indirizzo non capito: ${indirizzo}`), { stato: 400 });
    if (stato.negata === 'EmissioniSal') throw Object.assign(new Error('SharePoint GET 403'), { stato: 403 });
    const ref = f[1].replace(/''/g, "'");
    const byte = (dati.FilePdf || {})[ref];
    if (!byte) throw Object.assign(new Error('SharePoint GET 404'), { stato: 404 });
    if (byte.length > massimo) throw Object.assign(new Error(`file di ${byte.length} byte`), { troppoGrande: true });
    return { byte };
  }
  return {
    chiama, leggiFile, stato, dati,
  };
}
