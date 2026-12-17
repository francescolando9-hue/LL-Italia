// I dati inventati del banco dell'usabilità (dalla B2 del 16/12/2026, per la
// seconda prova dei percorsi). DATI SOLO INVENTATI: persone, fornitori,
// articoli, numeri di bolla e immagini non vengono da nessun archivio. Le sigle
// dei cantieri sono quelle finte del banco (collaudi/banco-usabilita.js).
//
// Tre cose che il banco di prima non aveva:
//   - le PERSONE con livelli diversi (operaio, capo cantiere, acquisti,
//     amministratore, una persona col mestiere nel campo «Ufficio»);
//   - le DATE relative al giorno in cui il banco gira (oggi, ieri, settimana
//     scorsa), calcolate sul giorno di Roma;
//   - dati che si tengono fra loro: ogni carico viene da una bolla vera della
//     stessa commessa, con lo stesso giorno e lo stesso fornitore del suo ordine,
//     e la quantità arrivata di una riga d'ordine è la somma dei suoi carichi.
//
// Non è un collaudo (il nome non comincia con due cifre).

const GIORNO = 86400000;

// --- Persone -------------------------------------------------------------------
// `storico`: il dispositivo ha già mandato bolle e foto nei giorni scorsi (lo
// storico dal server non è vuoto). L'operaio è «al primo giorno» col telefono:
// nessuna bolla e nessuna foto a suo nome, né sul server né nel Magazzino (le
// segnalazioni in cui compare sono passate per le mani di altri).
// Mario Rossi, Operaio Uno e Operaio Due restano come prima: li usano i
// collaudi 78, 79, 80 e i banchi delle prove già fatte.
const PERSONE_BANCO = [
  {
    nome: 'Mario Rossi', ufficio: '', tipo: 'persona',
    moduli: ['bolle', 'foto', 'segnalazioni', 'stato-fatture', 'validazione-fatture', 'magazzino', 'sal'],
    ruoli: ['firma', 'amministra', 'apre', 'riceve', 'coordina'],
  },
  { nome: 'Operaio Uno', ufficio: '', tipo: 'persona', moduli: ['segnalazioni', 'validazione-fatture', 'sal'], ruoli: ['apre', 'riceve'] },
  { nome: 'Operaio Due', ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve'] },
  // Operaio: Bolle, Foto, Segnalazioni a livello Lavora; niente SAL né fatture.
  { nome: 'Giorgio Bianchi', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto', 'segnalazioni'], ruoli: ['firma', 'apre', 'riceve'], ruolo: 'operaio' },
  // Capo cantiere: Segnalazioni Supervisiona, Magazzino; Foto per sfogliarle e mandarle.
  { nome: 'Elena Conti', ufficio: '', tipo: 'persona', moduli: ['foto', 'segnalazioni', 'magazzino'], ruoli: ['firma', 'apre', 'riceve', 'coordina'], ruolo: 'capo', storico: true },
  // Acquisti: Bolle, Stato fatture, Magazzino.
  { nome: 'Anna Galli', ufficio: 'Acquisti', tipo: 'persona', moduli: ['bolle', 'stato-fatture', 'magazzino'], ruoli: ['firma'], ruolo: 'acquisti', storico: true },
  // Amministratore: amministra, più i moduli (Decisioni comprese, per i giri).
  {
    nome: 'Laura Ferri', ufficio: '', tipo: 'persona',
    moduli: ['bolle', 'foto', 'segnalazioni', 'stato-fatture', 'validazione-fatture', 'magazzino', 'sal', 'decisioni'],
    ruoli: ['firma', 'amministra', 'apre', 'riceve', 'coordina', 'todo'], ruolo: 'amministratore',
  },
  // Il mestiere: l'unico posto dove il gestionale lo tiene è «Ufficio», che
  // l'app mostra accanto al nome («Luca Neri (Idraulico)»).
  { nome: 'Luca Neri', ufficio: 'Idraulico', tipo: 'persona', moduli: ['foto', 'segnalazioni'], ruoli: ['firma', 'apre', 'riceve'], ruolo: 'mestiere', storico: true },
  // Dalla 0.69.0, solo nel banco del giro fatture (`creaBanco({ giroFatture: true })`):
  // la contabilità, che vede solo «Da pagare».
  { nome: 'Paola Riva', ufficio: 'Contabilità', tipo: 'persona', moduli: ['da-pagare'], ruoli: [], ruolo: 'contabile', soloGiroFatture: true },
];
// Il nome con cui si firma (come firmaDi di funzioni/src/identita.js).
const firma = p => (p.ufficio ? `${p.nome} (${p.ufficio})` : p.nome);
const personaDiNome = nome => PERSONE_BANCO.find(p => p.nome === nome || firma(p) === nome) || null;
// «Telefono di Elena Conti» → Elena Conti. Il nome più lungo vince.
function personaDaDispositivo(nomeDispositivo) {
  const n = String(nomeDispositivo || '');
  return [...PERSONE_BANCO].sort((a, b) => b.nome.length - a.nome.length).find(p => n.includes(p.nome)) || null;
}

// --- Date sul giorno di Roma -------------------------------------------------
const PARTI = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
function partiRoma(ms) {
  const p = Object.fromEntries(PARTI.formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return { a: Number(p.year), m: Number(p.month), g: Number(p.day), h: Number(p.hour), min: Number(p.minute), s: Number(p.second) };
}
// Lo scarto di Roma da UTC in minuti, in quell'istante (60 d'inverno, 120 d'estate).
function scartoRoma(ms) {
  const p = partiRoma(ms);
  return Math.round((Date.UTC(p.a, p.m - 1, p.g, p.h, p.min, p.s) - Math.floor(ms / 1000) * 1000) / 60000);
}
const due = n => String(n).padStart(2, '0');
// L'istante, a Roma, di `giorniFa` giorni DI CALENDARIO prima di `adesso` alle
// hh:mm (anche a cavallo del cambio d'ora: si conta sul giorno di Roma, non a
// blocchi di 24 ore). Per oggi un'ora che non è ancora venuta si schiaccia fra
// la mezzanotte e adesso, nello stesso ordine: nessun dato «di oggi» nel futuro.
function naiveRoma(a, m, g, hh, mm) {
  const prova = Date.UTC(a, m - 1, g, hh, mm);
  // Due passi: lo scarto letto all'istante trovato, non a uno fisso prima.
  const primo = prova - scartoRoma(prova) * 60000;
  return prova - scartoRoma(primo) * 60000;
}
function istanteRoma(adesso, giorniFa, hh, mm) {
  const p = partiRoma(adesso);
  const t = naiveRoma(p.a, p.m, p.g - giorniFa, hh, mm);
  if (giorniFa === 0 && t > adesso) {
    const mezzanotte = naiveRoma(p.a, p.m, p.g, 0, 0);
    return mezzanotte + Math.floor((t - mezzanotte) * (adesso - 60000 - mezzanotte) / GIORNO);
  }
  return t;
}
// «202612150914»: come il flow delle foto scrive `DataScatto` in raccolta
// (12 cifre AAAAMMGGHHMM, docs/FotoCantiereBriefingRicevente.md).
function cifreRoma(ms) {
  const p = partiRoma(ms);
  return `${p.a}${due(p.m)}${due(p.g)}${due(p.h)}${due(p.min)}`;
}
// «2026-12-15T09:14:00+01:00»: come l'app scrive `dataScatto`.
function isoRoma(ms) {
  const p = partiRoma(ms);
  const sc = scartoRoma(ms);
  return `${p.a}-${due(p.m)}-${due(p.g)}T${due(p.h)}:${due(p.min)}:${due(p.s)}${sc >= 0 ? '+' : '-'}${due(Math.floor(Math.abs(sc) / 60))}:${due(Math.abs(sc) % 60)}`;
}
// Una colonna Data di SharePoint: la mezzanotte di Roma, in UTC («2026-12-14T23:00:00Z»).
const mezzanotteRoma = (adesso, giorniFa) => new Date(istanteRoma(adesso, giorniFa, 0, 0)).toISOString().replace('.000Z', 'Z');
const utc = ms => new Date(ms).toISOString().replace('.000Z', 'Z');
const giornoRoma = ms => { const p = partiRoma(ms); return `${p.a}-${due(p.m)}-${due(p.g)}`; };

// --- Magazzino ---------------------------------------------------------------
const FORNITORI = ['Alfa Laterizi srl', 'Beta Edilizia srl', 'Gamma Idraulica srl', 'Delta Elettroforniture spa'];
// Un ordine per fornitore, coi suoi articoli; le bolle che lo consegnano (giorni
// fa, stato, quantità per riga, «Proposto» se l'attribuzione va confermata).
const MODELLO_ORDINI = [
  {
    fornitore: 1, giorniFa: 30, fase: 'Murature', consegna: null,
    righe: [['Cemento in sacchi 25 kg', 'sacchi', 50], ['Sabbia lavata', 'm³', 6]],
    bolle: [{ giorniFa: 6, stato: 'Lavorata', numero: 'B-77', quantita: [50, 6], da: 'Anna Galli (Acquisti)' }],
  },
  {
    fornitore: 0, giorniFa: 21, fase: 'Murature', consegna: -2,
    righe: [['Blocchi cellulari 30 cm', 'm²', 120], ['Malta collante', 'sacchi', 40]],
    bolle: [
      { giorniFa: 8, stato: 'Lavorata', numero: 'A-1187', quantita: [60, 20], da: 'Mario Rossi' },
      { giorniFa: 1, stato: 'Proposta', numero: 'A-1203', quantita: [40, 0], da: 'Anna Galli (Acquisti)', proposto: true },
    ],
  },
  {
    fornitore: 2, giorniFa: 14, fase: 'ImpiantoIdrosanitario', consegna: 3,
    righe: [['Tubo multistrato 20 mm', 'm', 200], ['Collettore 6 vie', 'pezzi', 8]],
    bolle: [{ giorniFa: 1, stato: 'Lavorata', numero: 'G-552', quantita: [200, 4], da: 'Mario Rossi' }],
  },
  {
    fornitore: 3, giorniFa: 10, fase: 'ImpiantoElettricoAlloggi', consegna: 0,
    righe: [['Cavo unipolare 2,5 mm²', 'm', 500], ['Scatola da incasso 503', 'pezzi', 60]],
    // Arrivata oggi e non ancora lavorata: niente righe di carico.
    bolle: [{ giorniFa: 0, stato: 'Nuova', numero: 'D-3310', quantita: [250, 30], da: 'Mario Rossi' }],
  },
];

// Le liste del Magazzino nella forma di funzioni/collaudi/liste-magazzino-finte.js
// (stesse colonne), coerenti fra loro e con le date relative ad `adesso`.
function datiMagazzino({ commesse = ['CED', 'DUN2'], adesso = Date.now() } = {}) {
  const d = { Ordini: [], OrdiniRighe: [], BolleInArrivo: [], Carichi: [] };
  let id = 1;
  commesse.forEach((commessa, c) => {
    const scala = c === 0 ? 1 : 2; // la seconda commessa ha quantità doppie
    MODELLO_ORDINI.forEach((o, i) => {
      const fornitore = FORNITORI[o.fornitore];
      const ordine = {
        ID: id++, Title: `ORD${giornoRoma(istanteRoma(adesso, o.giorniFa, 12, 0)).replace(/-/g, '')}${c}${i}`, Commessa: commessa,
        DataOrdine: mezzanotteRoma(adesso, o.giorniFa), FornitoreRif: { Title: fornitore }, Richiedente: 'Anna Galli',
        Created: utc(istanteRoma(adesso, o.giorniFa, 10, 5)), ConsegnaPrevista: o.consegna === null ? null : mezzanotteRoma(adesso, -o.consegna),
      };
      d.Ordini.push(ordine);
      const righe = o.righe.map(([articolo, unita, q]) => {
        const r = { ID: id++, OrdineId: ordine.ID, Title: articolo, Quantita: q * scala, UnitaMisura: unita, QuantitaConsegnata: 0 };
        d.OrdiniRighe.push(r);
        return r;
      });
      o.bolle.forEach((b, k) => {
        const scatto = istanteRoma(adesso, b.giorniFa, 8 + i, 10 + 7 * k);
        const idClient = `bolla-${commessa}-${i}-${k}`;
        const conRighe = b.stato === 'Lavorata' || b.stato === 'Proposta';
        const quante = b.quantita.filter(q => q > 0).length;
        d.BolleInArrivo.push({
          ID: id++, IdClient: idClient, Commessa: commessa, Operatore: b.da, DataScatto: isoRoma(scatto), Stato: b.stato,
          Fase: o.fase, FaseProposta: o.fase, FaseCorretta: null, RigheGenerate: conRighe ? quante : null,
          Created: utc(Math.min(scatto + 4 * 60000, adesso)), FileRef: `/sites/prova/BolleInArrivo/Bolla${commessa}${i}${k}.jpg`, File: { Length: '11173' },
          IdDispositivo: '', Progressivo: null,
        });
        if (!conRighe) return;
        b.quantita.forEach((q, n) => {
          if (!q) return;
          const riga = righe[n];
          riga.QuantitaConsegnata += q * scala;
          d.Carichi.push({
            ID: id++, Title: riga.Title, DataConsegna: mezzanotteRoma(adesso, b.giorniFa), FornitoreRif: { Title: fornitore },
            NumeroBolla: b.numero, Quantita: q * scala, UnitaMisura: riga.UnitaMisura, Commessa: commessa, Fase: { Title: o.fase },
            StatoAttribuzione: b.proposto ? 'Proposto' : 'Automatico', IdClient: idClient, Created: utc(Math.min(scatto + 3600000, adesso)),
          });
        });
      });
      // Lo stato dell'ordine dalle quantità: tutto arrivato = Evaso.
      const manca = righe.some(r => r.QuantitaConsegnata < r.Quantita);
      const qualcosa = righe.some(r => r.QuantitaConsegnata > 0);
      ordine.Stato = !manca ? 'Evaso' : (qualcosa ? 'Parziale' : 'Pending');
      for (const r of righe) if (!r.QuantitaConsegnata) r.QuantitaConsegnata = null;
    });
    // Una bolla scartata (foto mossa), tre giorni fa: niente righe.
    const scatto = istanteRoma(adesso, 3, 15, 40);
    d.BolleInArrivo.push({
      ID: id++, IdClient: `bolla-${commessa}-scartata`, Commessa: commessa, Operatore: 'Mario Rossi', DataScatto: isoRoma(scatto), Stato: 'Scartata',
      Fase: '', FaseProposta: '', FaseCorretta: null, RigheGenerate: null, Created: utc(scatto + 5 * 60000),
      FileRef: `/sites/prova/BolleInArrivo/Bolla${commessa}Scartata.jpg`, File: { Length: '11173' }, IdDispositivo: '', Progressivo: null,
    });
  });
  return d;
}

// --- Fatture: fornitori allineati al Magazzino, date relative -----------------
// Le righe di funzioni/collaudi/lista-finta.js hanno 120 «Fornitore di prova
// NNN»: quattro su sei diventano i fornitori del Magazzino (con una chiave sua),
// e le date si spostano così che l'ultima fattura sia di ieri.
function allineaFatture(righe, adesso = Date.now()) {
  const date = righe.map(r => Date.parse(r.DataFattura)).filter(Number.isFinite);
  const spostamento = date.length ? (istanteRoma(adesso, 1, 12, 0) - Math.max(...date)) : 0;
  const sposta = v => (v ? utc(Date.parse(v) + spostamento) : v);
  for (const r of righe) {
    const n = Number((/(\d+)$/.exec(r.Title || '') || [])[1]);
    if (Number.isFinite(n) && n % 6 < 4) {
      r.Title = FORNITORI[n % 6];
      if (r.Chiave) r.Chiave = r.Chiave.replace(/^[^|]+/, `ZZFORN00${n % 6}`);
    }
    r.DataFattura = sposta(r.DataFattura);
    r.Scadenza = sposta(r.Scadenza);
    r.PagataIl = sposta(r.PagataIl);
  }
  return righe;
}

// --- Giri: le corse di prova spostate su `adesso` ------------------------------
function giriRelativi(corse, oraCollaudo, adesso = Date.now()) {
  const delta = adesso - oraCollaudo;
  const sposta = v => (v ? utc(Date.parse(v) + delta) : v);
  return corse.map(r => {
    const Inizio = sposta(r.Inizio);
    return {
      ...r, Inizio, Fine: sposta(r.Fine), UltimoAggiornamento: sposta(r.UltimoAggiornamento),
      Title: `${r.Area}|${r.Giro}|${Inizio.replace(/\D/g, '').slice(0, 12)}`,
    };
  });
}

// --- Foto di cantiere (raccolta delle foto) -----------------------------------
// Righe con le colonne vere (funzioni/src/memoria.js, `invii.foto`): FileRef e
// `File.Length`, così le miniature e la foto intera si leggono.
const SCENE_FASE = { Murature: 'muro', ImpiantoIdrosanitario: 'tubi', ImpiantoElettricoAlloggi: 'corrugati', Strutture: 'solaio', FinituraAlloggi: 'intonaco' };
const MODELLO_FOTO = [
  // giorni fa, ora, chi, fase, piano, unità
  [0, '10:12', 'Elena Conti', 'Murature', 'P3', '3A'],
  [0, '09:40', 'Luca Neri (Idraulico)', 'ImpiantoIdrosanitario', 'P2', '2B'],
  [1, '16:05', 'Mario Rossi', 'Murature', 'P3', '3B'],
  [1, '11:30', 'Elena Conti', 'ImpiantoElettricoAlloggi', 'P2', '2A'],
  [2, '14:20', 'Luca Neri (Idraulico)', 'ImpiantoIdrosanitario', 'P1', '1A'],
  [3, '08:55', 'Laura Ferri', 'Strutture', 'P4', null],
  [4, '15:10', 'Elena Conti', 'FinituraAlloggi', 'P1', '1B'],
  [6, '10:45', 'Mario Rossi', 'Murature', 'P2', '2B'],
];
function rigaFoto({ commessa, idClient, giorniFa, ora, operatore, fase, piano, unita, adesso, idDispositivo = '', progressivo = null }) {
  const [hh, mm] = ora.split(':').map(Number);
  const scatto = istanteRoma(adesso, giorniFa, hh, mm);
  return {
    IdClient: idClient, IdDispositivo: idDispositivo, Commessa: commessa, Fase: fase, Piano: piano, Unita: unita, Prospetto: null, Scala: null,
    Operatore: operatore, DataScatto: cifreRoma(scatto), Progressivo: progressivo, Genere: 'foto', Tipo: 'ARCHIVIO', Nota: '',
    Created: new Date(Math.min(scatto + 3 * 60000, adesso)), FileRef: `/sites/prova/FotoCantiere/${idClient}.jpg`, File: { Length: '60000' },
    scena: SCENE_FASE[fase] || 'muro',
  };
}
function fotoCantiere({ commesse = ['CED', 'DUN2', 'BOS'], adesso = Date.now() } = {}) {
  const righe = [];
  commesse.forEach((commessa, c) => {
    MODELLO_FOTO.forEach(([giorniFa, ora, operatore, fase, piano, unita], i) => {
      if ((i + c) % 4 === 3 && c > 0) return; // le altre commesse ne hanno qualcuna in meno
      // Piani e unità P1–P4 / 1A–3B sono quelli di CED e DUN2 del banco; le
      // altre commesse hanno codici loro (BOS: 1.01…): lì niente piano né unità.
      const conMappa = commessa === 'CED' || commessa === 'DUN2';
      righe.push(rigaFoto({
        commessa, idClient: `f0b2${String(c).padStart(2, '0')}${String(i).padStart(2, '0')}-0000-4000-8000-000000000000`, giorniFa, ora, operatore, fase,
        piano: conMappa ? piano : null, unita: conMappa ? unita : null, adesso,
      }));
    });
  });
  return righe;
}

// Lo storico di un dispositivo che ha già lavorato: tre pagine di bolle e
// quattro foto nei giorni scorsi, firmate dalla sua persona. Le foto vanno
// anche nella raccolta: si vedono fra le ultime foto del cantiere.
function storicoDispositivo({ idDispositivo, persona, adesso = Date.now(), commessa = 'CED' }) {
  const chi = firma(persona);
  const base = idDispositivo.replace(/[^A-Za-z0-9]/g, '').slice(0, 8).padEnd(8, '0');
  const bolle = [];
  const foto = [];
  if (persona.moduli.includes('bolle')) {
    [[1, '07:50'], [1, '07:51'], [3, '13:15']].forEach(([giorniFa, ora], k) => {
      const [hh, mm] = ora.split(':').map(Number);
      const scatto = istanteRoma(adesso, giorniFa, hh, mm);
      bolle.push({
        IdClient: `${base}-b2b0-4000-8000-00000000000${k}`, IdDispositivo: idDispositivo, Commessa: commessa, Fase: 'Murature',
        Operatore: chi, DataScatto: isoRoma(scatto), Progressivo: k + 1, Created: new Date(scatto + 2 * 60000),
      });
    });
  }
  if (persona.moduli.includes('foto')) {
    const fase = persona.ufficio === 'Idraulico' ? 'ImpiantoIdrosanitario' : 'Murature';
    [[1, '09:20', 'P2', '2A'], [1, '09:21', 'P2', '2A'], [4, '14:00', 'P1', '1B'], [4, '14:02', 'P1', '1B']].forEach(([giorniFa, ora, piano, unita], k) => {
      foto.push(rigaFoto({
        commessa, idClient: `${base}-b2f0-4000-8000-00000000000${k}`, giorniFa, ora, operatore: chi, fase, piano, unita, adesso, idDispositivo, progressivo: k + 1,
      }));
    });
  }
  return { bolle, foto };
}

// --- Segnalazioni già in giro, con foto ------------------------------------------
// Passi come li manda l'app (funzioni/src/regole.js, riceviPasso), con le date
// relative. `foto`: le scene delle foto che accompagnano il passo.
function segnalazioniDiProva(adesso = Date.now()) {
  const quando = (giorniFa, hh, mm) => isoRoma(istanteRoma(adesso, giorniFa, hh, mm));
  return [
    {
      idSegnalazione: 'seg-banco-crepa',
      passi: [
        { azione: 'apertura', operatore: 'Elena Conti', passaA: 'Giorgio Bianchi', titolo: 'Crepa nell\'intonaco del soggiorno', testo: 'Crepa di circa un metro sopra la porta del soggiorno.', commessa: 'CED', ambito: 'Alloggio', piano: 'P2', unita: '2B', parteComune: '', dataIntervento: quando(5, 9, 30), foto: ['crepa', 'crepa'] },
        { azione: 'passaggio', operatore: 'Giorgio Bianchi', passaA: 'Elena Conti', testo: 'Crepa aperta e rete messa. Manca la rasatura.', dataIntervento: quando(2, 15, 10), foto: ['intonaco'] },
      ],
    },
    {
      idSegnalazione: 'seg-banco-perdita',
      passi: [
        { azione: 'apertura', operatore: 'Giorgio Bianchi', passaA: 'Luca Neri (Idraulico)', titolo: 'Perdita sotto il lavello della cucina', testo: 'Goccia continua dal raccordo sotto il lavello.', commessa: 'DUN2', ambito: 'Alloggio', piano: 'P1', unita: '1A', parteComune: '', dataIntervento: quando(2, 8, 45), foto: ['tubi'] },
        { azione: 'passaggio', operatore: 'Luca Neri (Idraulico)', passaA: 'Elena Conti', testo: 'Raccordo sostituito. Da controllare che non goccioli più.', dataIntervento: quando(1, 17, 20), foto: ['tubi'] },
      ],
    },
  ];
}

// --- Immagini inventate ----------------------------------------------------------
// Disegnate qui, pixel per pixel, e codificate con il codificatore JPEG delle
// funzioni (funzioni/src/miniature.js, `codificaJpeg`): JPEG baseline che il
// lettore delle miniature sa leggere. Scene semplici ma riconoscibili: un muro
// di blocchi, tubi, corrugati, un solaio coi ferri, una crepa, un intonaco, la
// pagina di una bolla.
function disegna(codificaJpeg, scena, seme = 1, larghezza = 960, altezza = 720) {
  const rgb = new Uint8ClampedArray(larghezza * altezza * 3);
  let s = (seme * 2654435761) >>> 0;
  const caso = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >> 8) & 255; };
  const punto = (x, y, [r, g, b]) => {
    if (x < 0 || y < 0 || x >= larghezza || y >= altezza) return;
    const i = (y * larghezza + x) * 3;
    rgb[i] = r; rgb[i + 1] = g; rgb[i + 2] = b;
  };
  const rett = (x0, y0, x1, y1, colore, rumore = 10) => {
    for (let y = Math.max(0, y0); y < Math.min(altezza, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(larghezza, x1); x++) {
        const n = (caso() % (2 * rumore + 1)) - rumore;
        punto(x, y, colore.map(v => v + n));
      }
    }
  };
  const linea = (x0, y0, x1, y1, colore, spessore = 3) => {
    const passi = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    for (let k = 0; k <= passi; k++) {
      const x = Math.round(x0 + (x1 - x0) * k / passi);
      const y = Math.round(y0 + (y1 - y0) * k / passi);
      rett(x - spessore, y - spessore, x + spessore, y + spessore, colore, 4);
    }
  };
  const W = larghezza;
  const H = altezza;
  if (scena === 'bolla') {
    rett(0, 0, W, H, [120, 96, 70], 14); // il tavolo
    rett(W * 0.12, H * 0.05, W * 0.88, H * 0.95, [236, 234, 226], 6); // il foglio
    rett(W * 0.16, H * 0.09, W * 0.45, H * 0.15, [40, 60, 120], 6); // intestazione
    for (let r = 0; r < 14; r++) {
      const y = Math.round(H * (0.24 + r * 0.045));
      rett(W * 0.16, y, W * (0.4 + (caso() % 40) / 100), y + 9, [70, 70, 75], 8);
      rett(W * 0.7, y, W * 0.82, y + 9, [70, 70, 75], 8);
    }
    linea(W * 0.6, H * 0.88, W * 0.8, H * 0.84, [30, 40, 110], 2); // la firma
  } else {
    // Parete o soffitto di fondo, luce dall'alto.
    const fondo = scena === 'intonaco' || scena === 'crepa' ? [214, 208, 196] : scena === 'solaio' ? [150, 150, 145] : [200, 200, 196];
    for (let y = 0; y < H; y++) rett(0, y, W, y + 1, fondo.map(v => v - Math.round(y * 30 / H)), 8);
    if (scena === 'muro' || scena === 'tubi' || scena === 'corrugati') {
      // Blocchi cellulari con i giunti.
      const bh = 70;
      const bw = 190;
      for (let r = 0; r * bh < H * 0.85; r++) {
        const sfasa = r % 2 ? bw / 2 : 0;
        for (let x = -sfasa; x < W; x += bw) rett(Math.round(x + 3), r * bh + 3, Math.round(x + bw - 3), r * bh + bh - 3, [226, 224, 216], 9);
      }
      rett(0, H * 0.85, W, H, [110, 104, 96], 18); // il pavimento grezzo
    }
    if (scena === 'tubi') {
      linea(W * 0.2, H * 0.1, W * 0.2, H * 0.85, [30, 90, 200], 7);
      linea(W * 0.3, H * 0.1, W * 0.3, H * 0.85, [200, 40, 40], 7);
      linea(W * 0.2, H * 0.55, W * 0.75, H * 0.55, [30, 90, 200], 7);
      linea(W * 0.3, H * 0.62, W * 0.75, H * 0.62, [200, 40, 40], 7);
      rett(W * 0.72, H * 0.5, W * 0.8, H * 0.68, [180, 160, 60], 6); // il collettore
    }
    if (scena === 'corrugati') {
      for (let k = 0; k < 4; k++) linea(W * (0.15 + k * 0.05), H * 0.02, W * (0.35 + k * 0.08), H * 0.6, [60 + k * 20, 140, 60], 5);
      rett(W * 0.45, H * 0.55, W * 0.53, H * 0.65, [90, 90, 90], 4); // la scatola
    }
    if (scena === 'solaio') {
      for (let x = 30; x < W; x += 60) linea(x, 0, x, H, [120, 70, 50], 3);
      for (let y = 30; y < H; y += 60) linea(0, y, W, y, [120, 70, 50], 3);
    }
    if (scena === 'crepa') {
      let x = W * 0.25;
      let y = H * 0.2;
      for (let k = 0; k < 24; k++) {
        const nx = x + 18 + (caso() % 14);
        const ny = y + (caso() % 30) - 8;
        linea(Math.round(x), Math.round(y), Math.round(nx), Math.round(ny), [70, 64, 58], 2);
        x = nx; y = ny;
      }
      rett(W * 0.6, H * 0.55, W * 0.95, H, [150, 110, 70], 10); // lo stipite della porta
    }
    if (scena === 'intonaco') rett(W * 0.2, H * 0.15, W * 0.7, H * 0.45, [236, 236, 236], 3); // la rete rasata
  }
  return codificaJpeg({ larghezza, altezza, rgb }, 78);
}

module.exports = {
  PERSONE_BANCO, FORNITORI, firma, personaDiNome, personaDaDispositivo,
  isoRoma, cifreRoma, mezzanotteRoma, istanteRoma, giornoRoma, partiRoma,
  datiMagazzino, allineaFatture, giriRelativi, fotoCantiere, storicoDispositivo, segnalazioniDiProva, disegna, GIORNO,
};
