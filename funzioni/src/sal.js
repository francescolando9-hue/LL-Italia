// La funzione del SAL (dalla 0.63.0, consegna 0.63.0 §1–6): la validazione dei
// conteggi dei fornitori, sullo stile della validazione delle fatture.
//
//   POST /api/sal   { token, azione, impronta, istante, nonce, parametri, firma }
//
// Parole di Francesco (09/12/2026): «arrivano i conteggi, claude code li
// verifica e noi li validiamo in app con il compare fra conteggio inviato,
// prezzo da contratto/listino e quantità dichiarate vs da progetto secondo
// Revit»; «vorrei poi che mi fosse segnalato che c'è un conteggio da guardare»;
// «lo posso girare a Domenico». Col riquadro: chi vede «Chi viene girato»,
// validazione «Riga per riga», «Claude prepara il SAL», lista «ValidazioniSal a
// parte»; le soglie dei colori le applica il giro: qui si mostra l'`Esito`.
//
// Tre serrature, come il Magazzino: chiave della funzione (`?code=`), codice di
// accesso nel corpo (TOKEN_SEGNALAZIONI), firma del dispositivo (`llitalia-1`).
//
// Chi fa cosa (consegna §3 e §4; livelli del §9 B: SAL «Lavora» e
// «Supervisiona», e chi amministrava supervisiona dalla conversione):
//   - chi SUPERVISIONA il SAL vede tutti i conteggi, gira, valida, chiede la
//     bozza;
//   - chi LAVORA nel SAL vede un conteggio, le sue righe e le validazioni degli
//     altri SOLO se gli è stato girato, e valida solo quelli. Il controllo si fa
//     PRIMA di leggere il conteggio e prima di ogni scrittura: prezzi e importi
//     sono riservati.
//
// Azioni (parametri):
//   elenco        {}                       i conteggi (tutti, o i girati a me)
//   conta         {}                       i numeri per la barra e la Home
//   scheda        { chiave }               conteggio, righe, validazioni, giri, bozza
//   persone       {}                       (supervisiona) a chi si può girare
//   gira          { chiave, persona, nota?, idEvento }
//   valida        { chiave (della riga), esito, nota?, idEvento }
//   valida-verdi  { chiave, eventi: [{ chiaveRiga, idEvento }] }
//   bozza         { chiave }               (supervisiona) «Prepara la bozza»
//   verifica      { scrivi? }              (supervisiona) le liste si leggono e,
//                                          solo sulle gemelle, si scrivono
//   sospese       {}                       (dalla 0.63.1) le righe sospese
//   emessi        {}                       (dalla 0.63.1) i SAL emessi; dalla
//                                          0.65.0, per chi supervisiona, gli
//                                          invii passati dalla raccolta
//                                          EmissioniSal (`invioDallaPosta`)
//   decidi        { chiave, scelta, nota? } (dalla 0.63.1, supervisiona) la
//                                          scelta per un conteggio Sospeso
//   invia         { id, nota?, ancora? }   (dalla 0.63.2, supervisiona) «Manda
//                                          al fornitore»: una richiesta InviaSal;
//                                          dalla 0.65.1 409 sal_della_storia e
//                                          gia_inviato_posta (regola di `emessi`)
//   correggi      { chiave, tipo, valori, nota?, idEvento } (modulo rifatto) una
//                                          correzione della riga (src/correzioni-sal.js),
//                                          solo con SAL_CORREZIONI=database; chi la fa
//                                          è chi può validare quel conteggio
//   pdf-inviato   { id }                   (dalla 0.65.1) «Apri il PDF»: i byte del
//                                          PDF mandato al fornitore, dalla
//                                          raccolta EmissioniSal, per chi vede
//                                          quel SAL (la regola di `emessi`)
//   documento     { tipo, chiave }         (sportello dei file) i byte di
//                                          un file del server, letto dal PC 24/7 attraverso
//                                          il relay di Azure e mai copiato: `tipo` è
//                                          bozza, pdf o conteggio, `chiave` la ChiaveConteggio.
//                                          Il telefono NON manda percorsi né riferimenti
//                                          (un `riferimento` si rifiuta): il riferimento lo
//                                          ricava la funzione dal campo della lista e lo
//                                          manda al PC dentro la parte sigillata
//                                          (src/sportello.js). Solo per chi è in SPORTELLO_PERSONE.
//
// Righe sospese e SAL emessi (consegna 0.63.1 §1–3) si leggono e basta: le
// scrive il giro. Hanno importi, quindi la stessa riservatezza dei conteggi:
// chi supervisiona le vede tutte; chi lavora solo quelle agganciate
// (ChiaveConteggio) a un conteggio girato a lui, e niente senza giri.
//
// L'app NON scrive mai in ConteggiSal né in RigheConteggiSal: le riscrive il
// giro. «Girato» e «validato» si ricavano da ValidazioniSal (consegna §2).
// Il giro di un conteggio intero si registra in ValidazioniSal come per le
// fatture: `ChiaveRiga` = la chiave del conteggio (senza «|n»), `Esito` vuoto,
// `IdPersona` di chi riceve, `GiratoDa` e `GiratoIl` (accordo con SAL, 09/12
// sera, provato dal giro col collaudo V1).
import { createHash } from 'node:crypto';
import { tokenValido } from './regole.js';
import { TIPI_DOCUMENTO, riferimentoDa } from './sportello.js';
import { firmaDi, ID_PERSONA } from './identita.js';
import {
  causaErroreSal, ESITI_VALIDAZIONE, ESITI_RIGA, STATI_CONTEGGIO, STATI_RICHIESTA, GENERI_SAL, TIPO_INVIO, ESITI_INVIO, MAIL_PER_RICHIESTA,
  COLONNA_PAGAMENTO, PAGAMENTI, ESITO_RIMANDATA,
} from './liste-sal.js';
import {
  TIPI_CORREZIONE, TIPO_BOZZA, CHIAVE_RIGA_CORRETTA, conteggioDiChiave, chiaveAggiunta, valoriCorrezione, applicaCorrezioni, contaRighe, totaleDaPagare, rispostaGuastoCorrezioni,
} from './correzioni-sal.js';

// Gli esiti che si leggono (dalla 0.65.1): quelli di sempre, che restano nella
// storia, più «Rimandata» (scritta solo con le decisioni accese).
export const ESITI_LETTI = [...ESITI_VALIDAZIONE, ESITO_RIMANDATA];
// Le tre decisioni dell'importo che l'app manda in `valida` (parametro
// `pagamento`, dalla 0.65.1): «Pago il dichiarato», «Pago il riferimento»,
// «Non la pago in questo SAL».
export const DECISIONI_PAGAMENTO = ['dichiarato', 'riferimento', 'rimandata'];
// Le decisioni che valgono solo con l'impostazione accesa (409 `decisione_non_attiva`).
export const DECISIONI_CON_IMPOSTAZIONE = ['riferimento', 'rimandata'];
// Una riga è decisa: «Va bene» (pagata), «Non va bene» (contestata) o
// «Rimandata» (al prossimo SAL). «Da rivedere», della storia, non lo è.
export const ESITI_DECISI = ['Va bene', 'Non va bene', ESITO_RIMANDATA];

export const AZIONI_SAL = ['elenco', 'conta', 'scheda', 'persone', 'gira', 'valida', 'valida-verdi', 'bozza', 'verifica', 'sospese', 'emessi', 'decidi', 'invia', 'pdf-inviato', 'correggi', 'documento'];

// «Apri il PDF» (dalla 0.65.1; decisione di Francesco: «Subito i PDF, poi
// copie»; chi apre: «Chi vede il SAL nell'app», nessun permesso SharePoint alle
// persone). Il codice e l'esito di ogni guasto della lettura del file (i casi
// di src/copia-fattura.js, con nomi del SAL): fuori dalla raccolta o sparito
// 404, troppo pesante 413, non un PDF o lettura negata 502.
export const ESITI_PDF = {
  copia_assente: { stato: 404, esito: 'pdf_non_trovato' },
  copia_non_trovata: { stato: 404, esito: 'pdf_non_trovato' },
  copia_troppo_grande: { stato: 413, esito: 'pdf_troppo_grande' },
  copia_non_pdf: { stato: 502, esito: 'pdf_non_pdf' },
  copia_accesso_negato: { stato: 502, esito: 'pdf_accesso_negato' },
  errore_copia: { stato: 502, esito: 'errore_pdf' },
};

// La risposta HTTP della funzione `sal` (src/index.js). Il PDF va in binario,
// da mostrare nella pagina e non da salvare: niente cache condivise né del
// browser, come la copia delle fatture. Tutte le altre in JSON, `no-store`.
export function rispostaHttpSal(esito) {
  if (esito.binario) {
    return {
      status: esito.stato,
      body: esito.binario,
      headers: {
        'Content-Type': esito.tipo, 'Cache-Control': 'private, no-store', 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff',
      },
    };
  }
  return { status: esito.stato, jsonBody: esito.corpo, headers: { 'Cache-Control': 'no-store' } };
}
// I testi lunghi del registro delle righe sospese (motivo, proposta, dettaglio).
export const TESTO_SOSPESA_MAX = 8000;
export const MODULO = 'sal';
export const NOTA_MAX = 500;
// L'idEvento del segnale `bozza` di un conteggio: stabile (dalla chiave), nella forma di un UUID.
export function idEventoBozza(chiaveConteggio) {
  const h = createHash('sha256').update(`bozza|${chiaveConteggio}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}
export const ID_EVENTO =/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// Le chiavi (ModuloAppSal.psm1, Test-ChiaveConteggio e Test-ChiaveRiga):
// `[Cartella]/[file]|[Commessa]` e `…|[n]`. La commessa vuota è dei conteggi
// fermi interi (Sospeso o Sostituito, senza righe).
export const CHIAVE_CONTEGGIO = /^[^/\\|]+\/[^/\\|]+\|[^|]*$/;
export const CHIAVE_RIGA = /^([^/\\|]+\/[^/\\|]+\|[^|]+)\|([1-9][0-9]{0,4})$/;
const CHIAVE_MAX = 255;
// Gli stati in cui un conteggio si gira e si valida: ci sono le righe e il giro
// non le riscrive più da sé (Arrivato e Sospeso non sono ancora pronti;
// Sostituito ed Emesso sono chiusi).
export const STATI_LAVORABILI = ['Verificato', 'Girato', 'Validato', 'BozzaPronta'];
// Gli stati da cui il giro prepara la bozza (Get-StatoValidazioneConteggi).
export const STATI_BOZZA = ['Verificato', 'Girato', 'Validato'];
export const MAX_VERDI = 300;
export const MOTIVO_STATO_MAX = 8000;
// Quanti conteggi girati a una persona si leggono al massimo.
export const MAX_GIRATI = 100;

const risposta = (stato, corpo) => ({ stato, corpo });
const testoValido = s => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/.test(s);
const testo = (v, max = 400) => String(v === null || v === undefined ? '' : v).trim().slice(0, max);
const numero = v => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const chiaveConteggioValida = k => typeof k === 'string' && k.length <= CHIAVE_MAX && CHIAVE_CONTEGGIO.test(k);
const chiaveRigaValida = k => typeof k === 'string' && k.length <= CHIAVE_MAX && CHIAVE_RIGA.test(k);
export const conteggioDellaRiga = k => (CHIAVE_RIGA.exec(String(k)) || [])[1] || '';
const numeroRiga = k => Number((CHIAVE_RIGA.exec(String(k)) || [])[2] || 0);

// --- Le righe delle liste come le usa l'app ------------------------------------------
export function vistaConteggio(f) {
  return {
    chiave: testo(f.Title, CHIAVE_MAX),
    fornitore: testo(f.Fornitore, 160),
    commessa: testo(f.Commessa, 12),
    serie: testo(f.SerieSal, 80),
    numero: numero(f.NumeroSal),
    periodoDa: testo(f.PeriodoDa, 30),
    periodoA: testo(f.PeriodoA, 30),
    arrivato: testo(f.Arrivato, 30),
    stato: STATI_CONTEGGIO.includes(f.Stato) ? f.Stato : '',
    // Il resoconto del giro sui Sospeso, su più righe (1.213 caratteri in un caso
    // vero): «il mini report deve essere visibile in app» (Francesco, 09/12/2026).
    motivoStato: testo(f.MotivoStato, MOTIVO_STATO_MAX),
    totaleDichiarato: numero(f.TotaleDichiarato),
    totaleRicalcolato: numero(f.TotaleRicalcolato),
    verdi: numero(f.RigheVerdi) || 0,
    gialle: numero(f.RigheGialle) || 0,
    rosse: numero(f.RigheRosse) || 0,
    file: testo(f.FileConteggio, 1000),
    bozza: testo(f.BozzaSal, 1000),
    ultimoGiro: testo(f.UltimoGiro, 30),
  };
}

export function vistaRiga(f) {
  const dichiarata = numero(f.QuantitaDichiarata);
  const gia = numero(f.QuantitaGiaContabilizzata);
  return {
    chiave: testo(f.Title, CHIAVE_MAX),
    n: numeroRiga(f.Title),
    voceFornitore: testo(f.VoceFornitore, 2000),
    voceDizionario: testo(f.VoceDizionario, 255),
    fase: testo(f.Fase, 120),
    attivita: testo(f.Attivita, 120),
    lavorazione: testo(f.Lavorazione, 120),
    posizione: testo(f.Posizione, 255),
    scala: testo(f.Scala, 40),
    piano: testo(f.Piano, 40),
    unita: testo(f.Unita, 40),
    um: testo(f.UM, 20),
    quantitaDichiarata: dichiarata,
    quantitaGia: gia,
    // Il confronto col progetto si fa sul cumulato (ritorno SAL del 09/12 10:10).
    quantitaCumulata: dichiarata === null ? null : dichiarata + (gia || 0),
    quantitaProgetto: numero(f.QuantitaProgetto),
    fonteQuantita: testo(f.FonteQuantita, 255),
    prezzoDichiarato: numero(f.PrezzoDichiarato),
    prezzoRiferimento: numero(f.PrezzoRiferimento),
    fontePrezzo: testo(f.FontePrezzo, 40),
    documentoPrezzo: testo(f.DocumentoPrezzo, 255),
    importoDichiarato: numero(f.ImportoDichiarato),
    importoRicalcolato: numero(f.ImportoRicalcolato),
    esito: ESITI_RIGA.includes(f.Esito) ? f.Esito : '',
    motivoEsito: testo(f.MotivoEsito, 2000),
    sospesa: testo(f.RigaSospesa, 80) !== '',
  };
}

export function vistaEvento(f) {
  return {
    id: Number(f.ID) || 0,
    idEvento: testo(f.Title, 80),
    chiaveRiga: testo(f.ChiaveRiga, CHIAVE_MAX),
    idPersona: testo(f.IdPersona, 80),
    persona: testo(f.Persona, 120),
    esito: ESITI_LETTI.includes(f.Esito) ? f.Esito : '',
    // Dalla 0.65.1: quale importo paga un «Va bene» (vuota vale «Dichiarato»);
    // la colonna si legge solo con le decisioni accese.
    pagamento: f.Esito === 'Va bene' ? (f[COLONNA_PAGAMENTO] === PAGAMENTI.riferimento ? PAGAMENTI.riferimento : PAGAMENTI.dichiarato) : '',
    nota: testo(f.Nota, NOTA_MAX),
    quando: testo(f.Quando, 30),
    giratoDa: testo(f.GiratoDa, 120),
    giratoIl: testo(f.GiratoIl, 30),
  };
}

// Più recente prima: `Quando`, a parità il Title più alto (la stessa regola di
// Get-UltimeValidazioniSal del giro, così app e giro contano la stessa ultima).
const ordineDi = q => {
  const t = Date.parse(q);
  return Number.isFinite(t) ? t : -Infinity;
};
export const piuRecente = (a, b) => (ordineDi(b.quando) - ordineDi(a.quando)) || (b.idEvento > a.idEvento ? 1 : b.idEvento < a.idEvento ? -1 : 0);

const eGiro = ev => !ev.esito && chiaveConteggioValida(ev.chiaveRiga) && Boolean(ev.idPersona);
const eValidazione = ev => Boolean(ev.esito) && chiaveRigaValida(ev.chiaveRiga);

// Ultima validazione per riga: Map chiaveRiga → evento.
export function ultimeValidazioni(eventi) {
  const m = new Map();
  for (const ev of [...eventi].filter(eValidazione).sort(piuRecente)) if (!m.has(ev.chiaveRiga)) m.set(ev.chiaveRiga, ev);
  return m;
}

// Le righe con l'ultima validazione «Da rivedere», per conteggio: Map chiave → n
// (0.65.1, punto 1). Una riga così ferma la bozza (statoBozza): il conteggio
// non è «Approvato» finché c'è. Si conta dalle validazioni già lette, senza
// leggere le righe.
export function daRivederePerConteggio(ultime) {
  const m = new Map();
  for (const [chiave, ev] of ultime) {
    if (ev.esito !== 'Da rivedere') continue;
    const k = conteggioDellaRiga(chiave);
    m.set(k, (m.get(k) || 0) + 1);
  }
  return m;
}

// I giri: Map chiaveConteggio → Map idPersona → giro più recente.
export function giriPerConteggio(eventi) {
  const m = new Map();
  for (const ev of [...eventi].filter(eGiro).sort(piuRecente)) {
    if (!m.has(ev.chiaveRiga)) m.set(ev.chiaveRiga, new Map());
    const per = m.get(ev.chiaveRiga);
    if (!per.has(ev.idPersona)) per.set(ev.idPersona, ev);
  }
  return m;
}

// Le righe validate (almeno una validazione) per conteggio: Map chiave → n.
export function validatePerConteggio(eventi, { idPersona = '' } = {}) {
  const viste = new Map();
  for (const ev of eventi) {
    if (!eValidazione(ev) || (idPersona && ev.idPersona !== idPersona)) continue;
    const k = conteggioDellaRiga(ev.chiaveRiga);
    if (!viste.has(k)) viste.set(k, new Set());
    viste.get(k).add(ev.chiaveRiga);
  }
  return new Map([...viste].map(([k, s]) => [k, s.size]));
}

// Pronto per la bozza? La stessa regola del giro (Get-StatoValidazioneConteggi):
// stato Verificato, Girato o Validato; ogni riga non sospesa con l'ultima
// validazione «Va bene» o «Non va bene»; almeno una «Va bene». La consegna dice
// «tutte le righe hanno almeno una validazione»: con la regola del giro una
// riga rimasta «Da rivedere» ferma la richiesta qui, invece di farla rifiutare
// dal PC 24/7 un quarto d'ora dopo.
// Dalla 0.65.1 (seconda parte, SAL 11/12/2026): «Rimandata» non blocca la bozza
// e resta fuori dal SAL; se nessuna riga si paga (tutte «Rimandata» o «Non va
// bene») il motivo è `nessuna_da_pagare`, «nessuna riga da pagare».
export function statoBozza(conteggio, righe, ultime) {
  const n = {
    approvate: 0, contestate: 0, rimandate: 0, daRivedere: 0, mancanti: 0, sospese: 0,
  };
  for (const r of righe) {
    const v = ultime.get(r.chiave);
    if (r.sospesa) n.sospese += 1;
    else if (!v) n.mancanti += 1;
    else if (v.esito === 'Va bene') n.approvate += 1;
    else if (v.esito === 'Non va bene') n.contestate += 1;
    else if (v.esito === ESITO_RIMANDATA) n.rimandate += 1;
    else n.daRivedere += 1;
  }
  let motivo = '';
  if (!STATI_BOZZA.includes(conteggio.stato)) motivo = 'stato';
  else if (righe.length === 0) motivo = 'senza_righe';
  else if (n.mancanti > 0) motivo = 'mancanti';
  else if (n.daRivedere > 0) motivo = 'da_rivedere';
  else if (n.approvate === 0) motivo = 'nessuna_da_pagare';
  return { pronto: motivo === '', motivo, ...n };
}

// L'importo che si paga per una riga con la sua ultima validazione (dalla
// 0.65.1, seconda parte; la stessa regola di modules/sal/importi.js, che il
// collaudo confronta): «Va bene» paga il dichiarato, o il riferimento (il
// ricalcolato) se `Pagamento` dice «Riferimento»; «Non va bene» e «Rimandata»
// zero; una riga non ancora decisa (o «Da rivedere», della storia) quello che
// propone il giro, il ricalcolato se c'è. Le sospese non entrano.
const finito = v => typeof v === 'number' && Number.isFinite(v);
export function importoPagato(r, ultima) {
  if (r.sospesa) return 0;
  const dich = finito(r.importoDichiarato) ? r.importoDichiarato : null;
  const ric = finito(r.importoRicalcolato) ? r.importoRicalcolato : null;
  const esito = ultima ? ultima.esito : '';
  if (esito === 'Non va bene' || esito === ESITO_RIMANDATA) return 0;
  if (esito === 'Va bene') return (ultima.pagamento === PAGAMENTI.riferimento ? ric ?? dich : dich ?? ric) || 0;
  return ric ?? dich ?? 0;
}
export const daPagareDi = (righe, ultime) => Math.round(righe.reduce((s, r) => s + importoPagato(r, ultime.get(r.chiave)), 0) * 100) / 100;

// Una riga sospesa (RigheSospeseSal). `Aperta` è sì/no; se mancasse, aperta
// vuol dire «Esito vuoto» (formato del registro).
export function vistaSospesa(f) {
  const esito = testo(f.Esito, 255);
  const a = f.Aperta;
  let aperta = esito === '';
  if (a === true || a === 1 || a === '1' || a === 'true') aperta = true;
  else if (a === false || a === 0 || a === '0' || a === 'false') aperta = false;
  return {
    id: testo(f.Title, CHIAVE_MAX),
    fornitore: testo(f.Fornitore, 160),
    commessa: testo(f.Commessa, 12),
    conteggio: testo(f.Conteggio, 255),
    chiaveConteggio: chiaveConteggioValida(String(f.ChiaveConteggio || '')) ? String(f.ChiaveConteggio) : '',
    rigaConteggio: testo(f.RigaConteggio, 2000),
    importo: numero(f.Importo),
    motivo: testo(f.Motivo, TESTO_SOSPESA_MAX),
    proposta: testo(f.PropostaRun, TESTO_SOSPESA_MAX),
    decisione: testo(f.Decisione, 255),
    dettaglioDecisione: testo(f.DettaglioDecisione, TESTO_SOSPESA_MAX),
    esito,
    aperta,
    ultimoGiro: testo(f.UltimoGiro, 30),
  };
}

// Un SAL emesso (SalEmessiSal).
export function vistaEmesso(f) {
  return {
    id: testo(f.Title, CHIAVE_MAX),
    fornitore: testo(f.Fornitore, 160),
    commessa: testo(f.Commessa, 12),
    serie: testo(f.SerieSal, 80),
    genere: GENERI_SAL.includes(f.Genere) ? f.Genere : '',
    numero: numero(f.NumeroSal),
    data: testo(f.DataSal, 30),
    periodoDa: testo(f.PeriodoDa, 30),
    periodoA: testo(f.PeriodoA, 30),
    importo: numero(f.ImportoSal),
    credito: numero(f.Credito),
    ritenuta: numero(f.Ritenuta),
    pdf: testo(f.PercorsoPdf, 1000),
    emessoIl: testo(f.EmessoIl, 30),
    chiaveConteggio: chiaveConteggioValida(String(f.ChiaveConteggio || '')) ? String(f.ChiaveConteggio) : '',
    ultimoGiro: testo(f.UltimoGiro, 30),
    // Dalla 0.63.2 (lo scrive il lanciatore; vuoto finché la lista non ha le colonne).
    invio: {
      nome: testo(f.InvioNome, 160),
      a: testo(f.InvioA, 2000),
      inviatoIl: testo(f.InviatoIl, 30),
      inviatoA: testo(f.InviatoA, 2000),
      esito: ESITI_INVIO.includes(f.EsitoInvio) ? f.EsitoInvio : '',
      motivo: testo(f.MotivoInvio, 2000),
    },
  };
}
// Dal più recente: data del SAL, poi «emesso il», poi il nome del file.
const tempo = v => {
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : -Infinity;
};
const differenza = (a, b) => (a === b ? 0 : b - a);
export const emessoPiuRecente = (a, b) => differenza(tempo(a.data), tempo(b.data)) || differenza(tempo(a.emessoIl), tempo(b.emessoIl)) || b.id.localeCompare(a.id);

// --- Gli invii passati (dalla 0.65.0, revisione di Francesco, punti 2 e 7) ------------
// Decisione di Francesco: «Tutti inviati, data se c'è». Due fonti, oltre a ciò
// che scrive l'invio dell'app in SalEmessiSal (InviatoIl, InviatoA, EsitoInvio):
//   1. la raccolta EmissioniSal (src/liste-sal.js): se `InviatoIl` è vuoto e c'è
//      un PDF `[prefisso]_[Title].pdf`, il `[prefisso]_Mail.json` dà
//      `inviatoIl` = `Inviata` e `inviatoA` = `A`, con `fonte` = 'posta'. Il
//      Title si confronta senza badare alle maiuscole. Se lo stesso SAL è in
//      più mail, vale la PRIMA (il prefisso più basso con un Mail.json
//      leggibile): è il primo invio. Un PDF senza Mail.json leggibile dice
//      comunque che la mail è partita: `fonte` = 'posta', data vuota;
//   2. la regola della storia (`storico`): CRITERIO. Il «primo invio
//      dell'app» è il più vecchio `InviatoIl` fra le righe con `EsitoInvio` =
//      'Inviato' (oggi le scrive solo l'invio dell'app, InvioSal.psm1; se un
//      giorno le scrivesse anche il giro con quell'esito, il criterio va
//      rivisto). Un SAL è storico se l'app non ci ha mai provato (`EsitoInvio`
//      vuoto) e il suo PDF è nato prima di quel primo invio; la nascita è
//      `EmessoIl`, se manca `DataSal`; senza nessuna delle due il SAL è storico
//      (nel dubbio non si propone un secondo invio: un SAL nuovo senza date lo
//      si manda a mano, uno vecchio rimandato al fornitore non si ritira). Se
//      l'app non ha mai mandato niente, tutti i SAL senza esito sono storici.
//      Un SAL con un esito dell'app (Inviato, Errore, Rifiutato) non è mai
//      storico: vale il suo esito, così un primo tentativo andato male resta
//      da rifare.
// `inviato` riassume: esito 'Inviato', oppure trovato nella posta, oppure
// storico. L'app non propone «Invia al fornitore» se `inviato` è vero.
const istanteIso = v => {
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : '';
};
// Il confine della storia quando l'app non ha ancora mandato niente (0.65.0).
export const INIZIO_INVII_APP = Date.parse('2026-12-11T00:00:00Z');
export function primoInvioDallApp(sal) {
  let primo = Infinity;
  for (const x of sal) {
    if (!x.invio || x.invio.esito !== 'Inviato') continue;
    const t = Date.parse(x.invio.inviatoIl);
    if (Number.isFinite(t) && t < primo) primo = t;
  }
  return Number.isFinite(primo) ? primo : null;
}
const nascitaDi = x => {
  for (const v of [x.emessoIl, x.data]) {
    const t = Date.parse(v);
    if (Number.isFinite(t)) return t;
  }
  return null;
};
export function eStorico(x, primo) {
  if (x.invio && x.invio.esito) return false;
  if (primo === null) return true;
  const n = nascitaDi(x);
  return n === null || n < primo;
}
// Il confine della storia dai SAL letti (almeno tutti quelli con esito
// 'Inviato'): il primo invio riuscito dell'app, o l'avvio della 0.65.0.
export const confineDellaStoria = sal => primoInvioDallApp(sal) ?? INIZIO_INVII_APP;
// Il riassunto dell'invio, la regola unica di `emessi` e di `invia` (0.65.1).
export const eInviato = v => v.esito === 'Inviato' || v.fonte === 'posta' || v.storico === true;

// --- I mesi del contributo magazzino (dalla 0.65.1, punto 9 della consegna) -----------
// Il contributo magazzino (350 € al mese, `LAV01240`; registro dei prezzi
// concordati, una riga del registro, commessa vuota: «si imputa alla commessa del SAL del
// mese») si paga una volta al mese per fornitore. Nessuna colonna delle liste
// porta il mese: lo si legge dalla voce del fornitore (`VoceFornitore`), dove
// il fornitore lo scrive («Contributo magazzino Zeta/LL Novembre 2026»,
// «… (luglio e agosto 2026)»). Una voce senza mese paga il mese prima del SAL
// (lettura delle Fatture, 10/12/2026: «le voci col mese scritto pagano il mese
// prima del SAL»): il mese si deduce dall'arrivo del conteggio, e lo si dice
// (`dedotto`). Il controllo vale solo per i SAL da dicembre 2026 (decisione di
// Francesco, 10/12/2026: in regola fino a novembre).
export const LAVORAZIONE_CONTRIBUTO = 'LAV01240';
export const CONTROLLO_MESI_DAL = Date.parse('2026-12-01T00:00:00+01:00');
const NOMI_MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
// I confini di parola con `String.raw`, senza le due barre di fila nel sorgente.
const RE_MESE = new RegExp(String.raw`\b(${NOMI_MESI.join('|')})\b`, 'gi');
const RE_ANNO = /\b(20\d\d)\b/g;
const RE_MESE_NUMERO = /\b(0?[1-9]|1[0-2])[/.-](20\d\d)\b/g;
const RE_FINO_A = /^\s*(-|–|a|al|fino\s+a)\s*$/i;
const RE_VOCE_CONTRIBUTO = /\bcontribut[oi](\s+[a-zà-ù]+){0,2}?\s+magazzin[oi]\b/i;
const aaaamm = (a, m) => `${a}-${String(m).padStart(2, '0')}`;
// Anno e mese (1–12) di un istante, all'ora italiana.
function annoMeseDi(v) {
  const t = Date.parse(v);
  if (!Number.isFinite(t)) return null;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit' })
    .formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return { anno: Number(p.year), mese: Number(p.month) };
}
// Una riga del contributo magazzino? La lavorazione del giro (il codice o, col
// modulo nuovo, il nome) o, se il giro non l'ha assegnata, la voce.
export function eContributoMagazzino(r) {
  const lav = String(r.lavorazione || '').trim();
  return lav.toUpperCase() === LAVORAZIONE_CONTRIBUTO || /^contributo\s+magazzino$/i.test(lav) || RE_VOCE_CONTRIBUTO.test(String(r.voceFornitore || ''));
}
// I mesi scritti in un testo, «AAAA-MM» in ordine. Un mese prende l'anno
// scritto dopo di lui («luglio e agosto 2026»), se no quello prima; senza anno,
// l'ultimo mese non oltre `riferimento` (l'arrivo del conteggio). «da luglio a
// settembre» vale anche per agosto.
export function mesiScritti(testo, riferimento = '') {
  const t = String(testo || '');
  const mesi = [...t.matchAll(RE_MESE)].map(m => ({ mese: NOMI_MESI.indexOf(m[1].toLowerCase()) + 1, da: m.index, a: m.index + m[0].length }));
  const anni = [...t.matchAll(RE_ANNO)].map(m => ({ anno: Number(m[1]), da: m.index }));
  const rif = annoMeseDi(riferimento);
  const trovati = new Set();
  let prima = null;
  for (const m of mesi) {
    const dopo = anni.find(y => y.da >= m.a);
    const avanti = [...anni].reverse().find(y => y.da < m.da);
    let anno = dopo ? dopo.anno : avanti ? avanti.anno : null;
    if (anno === null && rif) anno = m.mese > rif.mese ? rif.anno - 1 : rif.anno;
    if (anno !== null) {
      // «da luglio a settembre 2026»: i mesi in mezzo, se fra i due c'è solo «a», «-», «fino a».
      if (prima && RE_FINO_A.test(t.slice(prima.a, m.da))) {
        for (let k = prima.anno * 12 + prima.mese; k < anno * 12 + m.mese - 1; k += 1) trovati.add(aaaamm(Math.floor(k / 12), (k % 12) + 1));
      }
      trovati.add(aaaamm(anno, m.mese));
      prima = { ...m, anno };
    }
  }
  for (const m of t.matchAll(RE_MESE_NUMERO)) trovati.add(aaaamm(Number(m[2]), Number(m[1])));
  return [...trovati].sort();
}
// L'istante di un conteggio per il contributo: l'arrivo, se manca la fine del periodo.
const istanteConteggio = x => (Number.isFinite(Date.parse(x.arrivato)) ? x.arrivato : x.periodoA);
// I mesi che una riga del contributo paga: { mesi, dedotto }.
export function mesiDelContributo(r, conteggio) {
  const rif = istanteConteggio(conteggio);
  const scritti = mesiScritti(r.voceFornitore, rif);
  if (scritti.length > 0) return { mesi: scritti, dedotto: false };
  const am = annoMeseDi(rif);
  if (!am) return { mesi: [], dedotto: false };
  return { mesi: [am.mese === 1 ? aaaamm(am.anno - 1, 12) : aaaamm(am.anno, am.mese - 1)], dedotto: true };
}
export const nelControlloMesi = conteggio => {
  const t = Date.parse(istanteConteggio(conteggio));
  return Number.isFinite(t) && t >= CONTROLLO_MESI_DAL;
};
const stessoFornitore = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase() && String(a || '').trim() !== '';
// I mesi doppi delle righe del contributo di `conteggio`, confrontate con le
// righe del contributo degli altri conteggi dello stesso fornitore (tutte le
// commesse: il contributo è uno al mese per fornitore) e con le altre righe
// del contributo dello stesso conteggio. `altri`: [{ conteggio, righe }].
// Map chiave della riga → { mesi, dedotto, doppi: [{ mese, altroSal, precedente }] };
// vuota fuori dal controllo. `altroSal` è il primo arrivato degli altri SAL
// con quel mese; `precedente` dice se è arrivato prima di questo conteggio.
export function mesiDoppi(conteggio, righe, altri) {
  const esito = new Map();
  if (!nelControlloMesi(conteggio)) return esito;
  const tempoDi = x => { const t = Date.parse(istanteConteggio(x)); return Number.isFinite(t) ? t : Infinity; };
  const visti = [];
  for (const a of altri) {
    if (a.conteggio.chiave === conteggio.chiave || a.conteggio.stato === 'Sostituito' || !stessoFornitore(a.conteggio.fornitore, conteggio.fornitore)) continue;
    for (const r of a.righe.filter(eContributoMagazzino)) {
      for (const mese of mesiDelContributo(r, a.conteggio).mesi) visti.push({ mese, conteggio: a.conteggio, n: r.n });
    }
  }
  visti.sort((x, y) => tempoDi(x.conteggio) - tempoDi(y.conteggio) || x.n - y.n);
  const nostre = righe.filter(eContributoMagazzino).map(r => ({ r, ...mesiDelContributo(r, conteggio) }));
  const sintesi = (x, n) => ({
    chiave: x.chiave, commessa: x.commessa, serie: x.serie, numero: x.numero, arrivato: x.arrivato, stato: x.stato, riga: n,
  });
  for (const { r, mesi, dedotto } of nostre) {
    const doppi = [];
    for (const mese of mesi) {
      const fuori = visti.find(v => v.mese === mese);
      const dentro = nostre.find(o => o.r !== r && o.mesi.includes(mese));
      if (fuori) doppi.push({ mese, altroSal: sintesi(fuori.conteggio, fuori.n), precedente: tempoDi(fuori.conteggio) <= tempoDi(conteggio) });
      else if (dentro) doppi.push({ mese, altroSal: sintesi(conteggio, dentro.r.n), precedente: false });
    }
    esito.set(r.chiave, { mesi, dedotto, doppi });
  }
  return esito;
}
// Quanti mesi distinti sono doppi (l'unione dei `doppi[].mese` di tutte le
// righe), dal risultato di `mesiDoppi`.
export const contaMesiDoppi = perRiga => new Set([...perRiga.values()].flatMap(v => v.doppi.map(dd => dd.mese))).size;
const destinatari = a => testo(Array.isArray(a) ? a.join('; ') : a, 2000);

export function vistaRichiesta(f) {
  return {
    id: Number(f.ID) || 0,
    tipo: testo(f.Tipo, 40),
    richiesta: testo(f.Richiesta, 30),
    stato: STATI_RICHIESTA.includes(f.Stato) ? f.Stato : '',
    esito: testo(f.Esito, 2000),
  };
}
const ultimaRichiesta = righe => righe.map(vistaRichiesta).sort((a, b) => b.id - a.id)[0] || null;
// Le scelte di un conteggio Sospeso (formato di SAL · Responsabile, 10/12/2026):
// nel resoconto (MotivoStato) la riga che comincia con «Da decidere:», a pezzi
// «(1) … (2) … (3) …». [{ n, testo }], vuoto se non c'è.
export function scelteDi(motivo) {
  const riga = String(motivo || '').split(/\r?\n/).map(x => x.trim()).find(x => /^da decidere\s*:/i.test(x));
  if (!riga) return [];
  const resto = riga.replace(/^da decidere\s*:/i, '');
  const scelte = [];
  const re = /\((\d{1,2})\)\s*([\s\S]*?)(?=\s*\(\d{1,2}\)|$)/g;
  let m = re.exec(resto);
  while (m) {
    const testoScelta = m[2].trim().replace(/[;,]\s*$/, '');
    if (testoScelta) scelte.push({ n: Number(m[1]), testo: testo(testoScelta, 500) });
    m = re.exec(resto);
  }
  return scelte;
}
export const richiestaAperta = r => Boolean(r) && (r.stato === 'Nuova' || r.stato === 'Presa');

// --- La funzione ----------------------------------------------------------------
// La condivisione per «Apri in Excel»: solo server e condivisione, con le due
// barre rovesce in testa e una in mezzo; niente altro.
export function condivisioneExcel(v) {
  const s = String(v || '').trim().replace(/\\+$/, '');
  return /^\\\\[A-Za-z0-9._-]+\\[A-Za-z0-9._$ -]+$/.test(s) ? s : '';
}

export function creaSal({
  identita, liste, token, ora = () => Date.now(), excel = '', correzioni = null, sportello = null,
}) {
  const apriExcel = condivisioneExcel(excel);
  // I tipi di file che questa persona può aprire dallo sportello (vuoto = nessun pulsante).
  const tipiSportello = c => (sportello && c.persona ? sportello.tipiPer(c.persona.id) : []);
  const conSportello = c => (tipiSportello(c).length > 0 ? { sportello: tipiSportello(c) } : {});
  const sv = c => (Array.isArray(c.supervisiona) ? c.supervisiona.includes(MODULO) : c.amministra === true);

  function rifiutoDi(c) {
    if (sv(c)) return null;
    if (c.persona && !c.persona.attiva) return risposta(403, { esito: 'persona_non_attiva' });
    if (!c.registrato) return risposta(403, { esito: 'dispositivo_non_registrato' });
    if (!Array.isArray(c.moduli) || !c.moduli.includes(MODULO)) return risposta(403, { esito: 'modulo_spento', modulo: MODULO });
    return null;
  }

  async function chi(d, log) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'corpo' }) };
    if (!tokenValido(token, d.token)) return { rifiuto: risposta(401, { esito: 'token_non_valido' }) };
    if (!AZIONI_SAL.includes(d.azione)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'azione' }) };
    if (!identita) return { rifiuto: risposta(500, { esito: 'errore_identita' }) };
    const v = await identita.verifica(d, { log });
    if (v.rifiuto) return v;
    let c;
    try {
      c = await identita.contestoDi(v.riga);
    } catch (e) {
      log.registra('persone_lettura', e);
      return { rifiuto: risposta(500, { esito: 'errore_telefoni' }) };
    }
    const no = rifiutoDi(c);
    if (no) return { rifiuto: no };
    if (c.registrato) await identita.ultimoUso(v.riga, log);
    return { contesto: c };
  }

  const guasto = (e, log, passo) => {
    log.registra(passo, e);
    const caso = causaErroreSal(e);
    return risposta(caso === 'occupato' ? 503 : 502, {
      esito: caso, ...(e && e.lista ? { lista: e.lista } : {}), ...(e && e.campiMancanti ? { campi: e.campiMancanti } : {}),
    });
  };

  function notaDi(p, obbligatoria = false) {
    const nota = String(p.nota === undefined || p.nota === null ? '' : p.nota).trim();
    if (nota.length > NOTA_MAX) return { rifiuto: risposta(400, { esito: 'nota_lunga', massimo: NOTA_MAX }) };
    if (!testoValido(nota)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'nota' }) };
    if (obbligatoria && !nota) return { rifiuto: risposta(400, { esito: 'nota_obbligatoria' }) };
    return { nota };
  }

  // Il giro di questo conteggio a questa persona, o null (dagli eventi già letti).
  const giroA = (eventi, chiave, idPersona) => (giriPerConteggio(eventi).get(chiave) || new Map()).get(idPersona) || null;

  // Il controllo «girato a te» PRIMA di leggere il conteggio: gli eventi della
  // chiave del conteggio (i giri) dall'indice ChiaveRiga.
  async function accessoAlConteggio(c, chiave) {
    const { righe } = await liste.validazioniPer([chiave]);
    const eventi = righe.map(vistaEvento);
    if (sv(c)) return { ok: true, eventiGiro: eventi, giro: c.persona ? giroA(eventi, chiave, c.persona.id) : null };
    const giro = giroA(eventi, chiave, c.persona.id);
    return { ok: Boolean(giro), eventiGiro: eventi, giro };
  }

  async function leggiConteggio(chiave) {
    const { righe } = await liste.conteggi([chiave]);
    const f = righe.find(r => String(r.Title) === chiave);
    return f ? vistaConteggio(f) : null;
  }

  // --- elenco e conta -----------------------------------------------------------
  // Quanti conteggi letti al più per il controllo dei mesi del contributo.
  const MAX_CON_SOSPESE = 20;
  // Dalla 0.65.1 (seconda parte, «Da fare»): le righe dei conteggi in
  // lavorazione si leggono UNA volta per richiesta, per tutto quello che la
  // tabella dice. Prima erano tre letture (sospese, pronti per la bozza, righe
  // da decidere). Al più MAX_RIGHE_ELENCO conteggi, i più recenti; per gli
  // altri restano i numeri del giro (`daDecidere`, `daPagare`, `lavorazioni` null).
  // Per ogni conteggio letto:
  //   - `totale` e `validate` senza le righe sospese (non si validano, 409);
  //   - `daDecidere`: le gialle e rosse senza validazione (come dalla 0.65.0);
  //   - `nonDecise` e `daVerificareRighe`: le righe non ancora decise
  //     (ESITI_DECISI; «Da rivedere» della storia va ancora decisa), tutte e
  //     solo quelle che il giro non dà per buone;
  //   - `daPagare`: «Da pagare, con le decisioni di oggi» (importoPagato);
  //   - `motivoBozza` e `prontoBozza` (statoBozza; pronto solo per chi
  //     supervisiona, che chiede la bozza, e senza una richiesta aperta);
  //   - `lavorazioni`: i codici delle lavorazioni scritti dal giro, con la riga
  //     ([{ n, codice }]). Il master delle lavorazioni lo ha l'app: un codice
  //     che non ci trova manda il conteggio fra «Conteggi da sistemare».
  // Con `raccogli` torna anche le righe da verificare, per «Serve una tua verifica».
  const MAX_RIGHE_ELENCO = 40;
  // Le correzioni di alcuni conteggi: { elenco, segnale, bozze }. Spente: elenco vuoto, segnale null;
  // guasto: elenco vuoto e { letto: false, esito } (la pagina lo dice, i numeri restano quelli del giro).
  // `bozze`: le chiavi dei conteggi che hanno già il segnale `bozza` (non è una correzione: resta fuori da `elenco` e da `n`).
  async function correzioniDi(chiavi, log) {
    if (!correzioni || chiavi.length === 0) return { elenco: [], segnale: correzioni ? { letto: true, n: 0 } : null, bozze: new Set() };
    try {
      const tutti = await correzioni.perConteggi(chiavi, { conSegnali: true });
      const elenco = tutti.filter(x => x.tipo !== TIPO_BOZZA);
      const bozze = new Set(tutti.filter(x => x.tipo === TIPO_BOZZA).map(x => x.chiaveConteggio));
      return { elenco, segnale: { letto: true, n: elenco.length }, bozze };
    } catch (e) {
      log.registra('correzioni lettura', e);
      return { elenco: [], segnale: { letto: false, esito: rispostaGuastoCorrezioni(e).esito }, bozze: new Set() };
    }
  }
  // Il «Quando» della correzione più recente (testo com'è), o '': l'app lo confronta con `ultimoGiro` per sapere se la bozza è già in coda dopo una correzione (0.72.1).
  const quandoUltima = lista => lista.reduce((m, k) => ((Date.parse(k.quando) || 0) > (Date.parse(m) || 0) ? k.quando : m), '');
  const CODICE_LAV = /^LAV\d{5}$/;
  async function leggiRigheElenco(conteggi, ultime, log, { raccogli = false, supervisiona = false } = {}) {
    const trovate = [];
    for (const x of conteggi) {
      x.daDecidere = x.gialle + x.rosse > 0 && !x.validato && STATI_LAVORABILI.includes(x.stato) ? null : 0;
      x.daPagare = null;
      x.lavorazioni = null;
      x.nonDecise = null;
      x.daVerificareRighe = null;
      x.conCorrezioni = false;
      x.motivoBozza = '';
      x.segnaleBozza = false;
      x.ultimaCorrezione = '';
    }
    const candidati = conteggi.filter(x => STATI_LAVORABILI.includes(x.stato)).slice(0, MAX_RIGHE_ELENCO);
    // Le correzioni dei conteggi letti, in una lettura sola; un guasto lascia i numeri di prima.
    const corrette = await correzioniDi(candidati.map(x => x.chiave), log);
    await Promise.all(candidati.map(async x => {
      let righe;
      try {
        righe = (await liste.righeDi(x.chiave)).righe.map(vistaRiga).filter(r => conteggioDellaRiga(r.chiave) === x.chiave);
      } catch (e) {
        log.registra('elenco righe', e);
        return;
      }
      const attive = righe.filter(r => !r.sospesa);
      const qui = corrette.elenco.filter(k => k.chiaveConteggio === x.chiave);
      // Le correzioni contano come decisioni (0.71.2, guasto n. 48): una riga corretta, tolta,
      // aggiunta o divisa è decisa. Il calcolo è uno solo (contaRighe); senza correzioni le
      // righe sono quelle del giro e i numeri sono quelli di sempre.
      const applicate = qui.length ? applicaCorrezioni(attive, ultime, qui) : null;
      const c = contaRighe(applicate ? applicate.filter(r => !r.daPagare.divisa) : attive, ultime, ESITI_DECISI);
      x.totale = c.totale;
      x.validate = c.validate;
      x.validato = x.totale > 0 && x.validate >= x.totale;
      if (x.validato) x.daGuardare = false;
      x.nonDecise = c.nonDecise;
      // Con righe corrette la bozza non è del giro di oggi ma dello script (bozza_da_script): l'app non offre «Approva».
      x.conCorrezioni = qui.length > 0;
      x.daVerificareRighe = c.daVerificareRighe;
      const daDecidere = c.daDecidereRighe;
      x.daDecidere = c.daDecidere;
      x.ultimaCorrezione = quandoUltima(qui);
      x.daPagare = applicate ? totaleDaPagare(applicate) : daPagareDi(attive, ultime);
      x.lavorazioni = attive.filter(r => CODICE_LAV.test(r.lavorazione)).map(r => ({ n: r.n, codice: r.lavorazione }));
      const s = statoBozza(x, righe, ultime);
      x.motivoBozza = s.motivo;
      // Segnale `bozza` già scritto: la bozza è del generatore, niente più «Approva» (stato stabile dopo il tocco).
      x.segnaleBozza = corrette.bozze.has(x.chiave);
      x.prontoBozza = supervisiona && s.pronto && !richiestaAperta(x.richiesta) && !x.segnaleBozza;
      if (raccogli) {
        for (const r of daDecidere) {
          trovate.push({
            chiaveConteggio: x.chiave, fornitore: x.fornitore, commessa: x.commessa, numero: x.numero,
            n: r.n, chiave: r.chiave, voce: r.voceFornitore, esito: r.esito, motivo: r.motivoEsito,
            lavorazione: r.lavorazione, importo: r.importoDichiarato, importoRicalcolato: r.importoRicalcolato,
          });
        }
      }
    }));
    return trovate;
  }


  async function elencoSupervisore(log, opz = {}) {
    const [cont, val, ric, sospeseConta] = await Promise.all([
      liste.conteggiRecenti(), liste.validazioniUltime(), liste.richiesteUltime(), sospeseAperteOppureNull(log),
    ]);
    const eventi = val.righe.map(vistaEvento);
    const giri = giriPerConteggio(eventi);
    const validate = validatePerConteggio(eventi);
    const ultime = ultimeValidazioni(eventi);
    const rivedere = daRivederePerConteggio(ultime);
    const richieste = new Map();
    for (const r of [...ric.righe].sort((a, b) => (Number(b.ID) || 0) - (Number(a.ID) || 0))) {
      const k = String(r.Title || '');
      if (!richieste.has(k)) richieste.set(k, vistaRichiesta(r));
    }
    const conteggi = cont.righe.map(vistaConteggio).map(x => {
      const g = giri.get(x.chiave) || new Map();
      const totale = x.verdi + x.gialle + x.rosse;
      const nValidate = validate.get(x.chiave) || 0;
      const validato = totale > 0 && nValidate >= totale;
      return {
        ...x,
        girati: [...g.values()].map(ev => ({ persona: ev.persona, idPersona: ev.idPersona, giratoIl: ev.giratoIl, giratoDa: ev.giratoDa })),
        girato: g.size > 0,
        validate: nValidate,
        totale,
        validato,
        daRivedere: rivedere.get(x.chiave) || 0,
        daGuardare: x.stato === 'Verificato' && g.size === 0 && !validato,
        richiesta: richieste.get(x.chiave) || null,
        prontoBozza: false,
      };
    });
    const daVerificare = await leggiRigheElenco(conteggi, ultime, log, { ...opz, supervisiona: true });
    return {
      conteggi, ...(opz.raccogli ? { daVerificare } : {}), troncato: cont.troncato, validazioniTroncate: val.troncato, sospeseAperte: sospeseConta ? sospeseConta.aperte : null, sospeseFornitori: sospeseConta ? sospeseConta.fornitori : null,
    };
  }

  // Quante righe sospese sono aperte, per la Home di chi supervisiona (consegna
  // 0.63.1 §4). Un guasto della lista nuova non toglie l'elenco: null.
  async function sospeseAperteOppureNull(log) {
    try {
      return await liste.contaSospeseAperte();
    } catch (e) {
      log.registra('elenco sospese', e);
      return null;
    }
  }

  async function elencoPersona(c, log, opz = {}) {
    const val = await liste.validazioniDi(c.persona.id);
    const eventi = val.righe.map(vistaEvento);
    const giri = giriPerConteggio(eventi);
    const chiavi = [...giri.keys()].filter(k => giri.get(k).has(c.persona.id)).slice(0, MAX_GIRATI);
    if (chiavi.length === 0) return { conteggi: [], troncato: false, validazioniTroncate: val.troncato };
    const cont = await liste.conteggi(chiavi);
    const mie = validatePerConteggio(eventi, { idPersona: c.persona.id });
    const ultime = ultimeValidazioni(eventi);
    const rivedere = daRivederePerConteggio(ultime);
    const conteggi =cont.righe.map(vistaConteggio).map(x => {
      const g = giri.get(x.chiave).get(c.persona.id);
      const totale = x.verdi + x.gialle + x.rosse;
      const nMie = mie.get(x.chiave) || 0;
      return {
        ...x,
        girati: [{ persona: g.persona, idPersona: g.idPersona, giratoIl: g.giratoIl }],
        giratoDa: g.giratoDa,
        giratoIl: g.giratoIl,
        notaGiro: g.nota,
        girato: true,
        validate: nMie,
        totale,
        validato: totale > 0 && nMie >= totale,
        daRivedere: rivedere.get(x.chiave) || 0,
        daGuardare: false,
        richiesta: null,
        prontoBozza: false,
      };
    }).sort((a, b) => String(b.giratoIl).localeCompare(String(a.giratoIl)));
    const daVerificare = await leggiRigheElenco(conteggi, ultime, log, opz);
    return { conteggi, ...(opz.raccogli ? { daVerificare } : {}), troncato: cont.troncato || val.troncato, validazioniTroncate: val.troncato };
  }

  async function elenco(d, c, log) {
    try {
      const r = sv(c) ? await elencoSupervisore(log) : await elencoPersona(c, log);
      log.accesso(`elenco persona=${JSON.stringify(c.firma || '')} conteggi=${r.conteggi.length}`);
      return risposta(200, {
        esito: 'ok',
        supervisiona: sv(c),
        modalita: liste.modalita,
        ...r,
        daGuardare: r.conteggi.filter(x => x.daGuardare).length,
        daValidare: sv(c) ? 0 : r.conteggi.filter(x => !x.validato && STATI_LAVORABILI.includes(x.stato)).length,
        // Per «Apri in Excel» dal riepilogo (0.64.1), come nella scheda.
        apriExcel: apriExcel ? { unita: 'L:', condivisione: apriExcel } : null,
        // Dalla 0.65.1: «Pago il riferimento» e «Non la pago in questo SAL»
        // ci sono solo con l'impostazione SAL_DECISIONI_IMPORTO accesa.
        decisioniImporto: liste.decisioniImporto === true,
        letto: new Date(ora()).toISOString(),
      });
    } catch (e) {
      return guasto(e, log, 'elenco');
    }
  }

  async function conta(d, c, log) {
    const r = await elenco(d, c, log);
    if (r.stato !== 200) return r;
    const {
      daGuardare, daValidare, supervisiona, sospeseAperte,
    } = r.corpo;
    return risposta(200, {
      esito: 'ok', supervisiona, daGuardare, daValidare, ...(supervisiona ? { sospeseAperte } : {}),
    });
  }

  // --- scheda -------------------------------------------------------------------
  // I mesi doppi del contributo magazzino (dalla 0.65.1). Si calcolano nella
  // scheda, che le righe le legge già: nell'elenco servirebbero le righe di
  // tutti i conteggi. Solo se il conteggio è nel controllo e ha una riga del
  // contributo: allora si leggono i conteggi recenti (la stessa lettura
  // dell'elenco) e le righe di quelli dello stesso fornitore, al più
  // MAX_CON_SOSPESE, i più recenti. Chi lavora vede il mese e quale SAL, non
  // la chiave dell'altro conteggio (che non gli è stato girato).
  // null = niente da controllare; { letto: false } = liste non lette.
  async function contributoMagazzino(conteggio, righe, supervisiona, log) {
    if (!nelControlloMesi(conteggio) || !righe.some(eContributoMagazzino)) return { segnale: null, perRiga: new Map() };
    try {
      const cont = await liste.conteggiRecenti();
      const stessi = cont.righe.map(vistaConteggio)
        .filter(x => x.chiave !== conteggio.chiave && x.stato !== 'Sostituito' && stessoFornitore(x.fornitore, conteggio.fornitore));
      const letti = stessi.slice(0, MAX_CON_SOSPESE);
      const altri = await Promise.all(letti.map(async x => ({
        conteggio: x,
        righe: (await liste.righeDi(x.chiave)).righe.map(vistaRiga).filter(r => conteggioDellaRiga(r.chiave) === x.chiave),
      })));
      const perRiga = mesiDoppi(conteggio, righe, altri);
      if (!supervisiona) {
        for (const v of perRiga.values()) for (const dd of v.doppi) { delete dd.altroSal.chiave; delete dd.altroSal.arrivato; }
      }
      return {
        segnale: {
          letto: true,
          // I MESI doppi, non le righe (decisione di Francesco, 11/12/2026): due
          // righe con lo stesso mese doppio fanno 1; una riga con due mesi doppi 2.
          mesiDoppi: contaMesiDoppi(perRiga),
          confrontati: letti.length,
          incompleto: cont.troncato || stessi.length > letti.length,
        },
        perRiga,
      };
    } catch (e) {
      log.registra('scheda contributo', e);
      return { segnale: { letto: false }, perRiga: new Map() };
    }
  }

  async function scheda(d, c, log) {
    const chiave = String((d.parametri || {}).chiave || '');
    if (!chiaveConteggioValida(chiave)) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    let accesso;
    try {
      accesso = await accessoAlConteggio(c, chiave);
    } catch (e) {
      return guasto(e, log, 'validazioni');
    }
    if (!accesso.ok) {
      log.accesso(`scheda rifiutata persona=${JSON.stringify(c.firma || '')} chiave=${JSON.stringify(chiave)}`);
      return risposta(403, { esito: 'non_girato' });
    }
    let conteggio; let righe; let eventi; let richieste;
    try {
      conteggio = await leggiConteggio(chiave);
      if (!conteggio) return risposta(404, { esito: 'conteggio_non_trovato' });
      const r = await liste.righeDi(chiave);
      righe = r.righe.map(vistaRiga).filter(x => conteggioDellaRiga(x.chiave) === chiave).sort((a, b) => a.n - b.n);
      eventi = (await liste.validazioniPer(righe.map(x => x.chiave))).righe.map(vistaEvento);
      richieste = (await liste.richiesteDi(chiave)).righe;
    } catch (e) {
      return guasto(e, log, 'scheda');
    }
    // I SAL emessi e le righe sospese di questo conteggio (dalla 0.63.1): un
    // guasto delle liste nuove non toglie la scheda (null = non letto).
    let emessiQui = null; let sospeseQui = null;
    try {
      emessiQui = (await liste.emessiPer([chiave])).righe.map(vistaEmesso).filter(x => x.chiaveConteggio === chiave).sort(emessoPiuRecente);
    } catch (e) {
      log.registra('scheda emessi', e);
    }
    try {
      sospeseQui = (await liste.sospesePer([chiave])).righe.map(vistaSospesa).filter(x => x.chiaveConteggio === chiave);
    } catch (e) {
      log.registra('scheda sospese', e);
    }
    const ultime = ultimeValidazioni(eventi);
    const corrette = await correzioniDi([chiave], log);
    const applicate = applicaCorrezioni(righe, ultime, corrette.elenco);
    const contributo = await contributoMagazzino(conteggio, righe, sv(c), log);
    const mio = id => Boolean(c.persona) && id === c.persona.id;
    const perRiga = new Map();
    for (const ev of eventi.filter(eValidazione).sort(piuRecente)) {
      if (!perRiga.has(ev.chiaveRiga)) perRiga.set(ev.chiaveRiga, []);
      perRiga.get(ev.chiaveRiga).push({
        persona: ev.persona, mia: mio(ev.idPersona), esito: ev.esito, pagamento: ev.pagamento, nota: ev.nota, quando: ev.quando,
      });
    }
    const giri = giriPerConteggio(accesso.eventiGiro).get(chiave) || new Map();
    const bozza = statoBozza(conteggio, righe, ultime);
    // Una sola richiesta aperta per conteggio, di qualunque tipo; il blocco della
    // bozza mostra solo le sue (PreparaBozza, o senza tipo: le prime).
    const richiesta = ultimaRichiesta(richieste);
    const richiestaBozza = ultimaRichiesta(richieste.filter(x => x.Tipo !== 'DecisioneSospeso'));
    // Un Sospeso si decide da qui (chi supervisiona): le scelte del resoconto.
    let sospeso = null;
    if (conteggio.stato === 'Sospeso') {
      let attiva = false;
      if (sv(c)) {
        try { attiva = await liste.decisioneAttiva(); } catch (e) { log.registra('scheda decisione', e); }
      }
      const aperta = richiestaAperta(richiesta) ? richiesta : null;
      sospeso = {
        scelte: scelteDi(conteggio.motivoStato), attiva, richiesta: aperta, puoDecidere: sv(c) && attiva && !aperta,
      };
    }
    log.accesso(`scheda persona=${JSON.stringify(c.firma || '')} chiave=${JSON.stringify(chiave)}`);
    return risposta(200, {
      esito: 'ok',
      supervisiona: sv(c),
      ...conSportello(c),
      conteggio: { ...conteggio, ultimaCorrezione: quandoUltima(corrette.elenco) },
      righe: applicate.map(x => {
        const u = ultime.get(x.chiave);
        return {
          ...x,
          validazione: u ? {
            persona: u.persona, mia: mio(u.idPersona), esito: u.esito, pagamento: u.pagamento, nota: u.nota, quando: u.quando,
          } : null,
          storico: perRiga.get(x.chiave) || [],
          // Dalla 0.65.1: solo sulle righe del contributo magazzino nel controllo.
          contributoMagazzino: contributo.perRiga.get(x.chiave) || null,
        };
      }),
      // Dalla 0.65.1: { letto, mesiDoppi, confrontati, incompleto } o null.
      contributoMagazzino: contributo.segnale,
      // La nota del giro la legge solo chi l'ha ricevuta, e chi supervisiona.
      girati: [...giri.values()].map(g => ({
        persona: g.persona, idPersona: g.idPersona, mio: mio(g.idPersona), giratoDa: g.giratoDa, giratoIl: g.giratoIl,
        nota: sv(c) || mio(g.idPersona) ? g.nota : '',
      })),
      bozza: { ...bozza, richiesta: richiestaBozza, puoChiedere: sv(c) && bozza.pronto && !richiestaAperta(richiesta) && !corrette.bozze.has(chiave) },
      // Dal 19/12/2026: il segnale `bozza` è già scritto (la bozza la prepara il generatore del SAL); false con le correzioni spente.
      segnaleBozza: corrette.bozze.has(chiave),
      sospeso,
      // «Apri in Excel» (da PC): l'unità L: e la condivisione che ci sta dietro.
      apriExcel: apriExcel ? { unita: 'L:', condivisione: apriExcel } : null,
      // Dalla 0.65.1: le decisioni dell'importo accese (come in `elenco`) e
      // «Da pagare, con le decisioni di oggi» (importoPagato).
      decisioniImporto: liste.decisioniImporto === true,
      daPagare: corrette.elenco.length ? totaleDaPagare(applicate) : daPagareDi(righe.filter(x => !x.sospesa), ultime),
      // Modulo rifatto: null = correzioni spente; { letto, n } o { letto: false, esito }.
      correzioni: corrette.segnale,
      emessi: emessiQui && emessiQui.map(x => ({
        id: x.id, numero: x.numero, serie: x.serie, genere: x.genere, data: x.data, importo: x.importo,
      })),
      sospese: sospeseQui && { aperte: sospeseQui.filter(x => x.aperta).length, totale: sospeseQui.length },
      letto: new Date(ora()).toISOString(),
    });
  }

  // --- righe sospese e SAL emessi (dalla 0.63.1) ------------------------------------
  // Chi supervisiona legge tutto; chi lavora solo ciò che è agganciato ai
  // conteggi girati a lui (gli stessi dell'elenco).
  async function leggiPerChi(c, tutte, perChiavi) {
    if (sv(c)) return tutte();
    const val = await liste.validazioniDi(c.persona.id);
    const giri = giriPerConteggio(val.righe.map(vistaEvento));
    const chiavi = [...giri.keys()].filter(k => giri.get(k).has(c.persona.id)).slice(0, MAX_GIRATI);
    if (chiavi.length === 0) return { righe: [], troncato: false };
    const r = await perChiavi(chiavi);
    return { righe: r.righe.filter(x => chiavi.includes(String(x.ChiaveConteggio || ''))), troncato: r.troncato };
  }

  async function sospese(d, c, log) {
    try {
      // Le aperte sempre tutte (filtro sul server); con `chiuse` anche le più
      // recenti chiuse, senza doppioni.
      const chiuse = (d.parametri || {}).chiuse === true;
      const tutteDiSv = async () => {
        if (!chiuse) return liste.righeSospese();
        const [a, t] = await Promise.all([liste.righeSospese(), liste.righeSospese({ chiuse: true })]);
        const viste = new Set(a.righe.map(x => String(x.Title)));
        return { righe: [...a.righe, ...t.righe.filter(x => !viste.has(String(x.Title)))], troncato: a.troncato || t.troncato };
      };
      const r = await leggiPerChi(c, tutteDiSv, liste.sospesePer);
      const righe = r.righe.map(vistaSospesa).filter(x => chiuse || x.aperta);
      // «Serve una tua verifica» (0.65.0): insieme al registro, le righe gialle
      // e rosse dei conteggi non ancora decise. Un guasto qui non toglie il
      // registro: `daVerificare` null.
      let daVerificare = null;
      try {
        const el = sv(c) ? await elencoSupervisore(log, { raccogli: true }) : await elencoPersona(c, log, { raccogli: true });
        daVerificare = el.daVerificare || [];
      } catch (e) {
        log.registra('sospese da verificare', e);
      }
      log.accesso(`sospese persona=${JSON.stringify(c.firma || '')} righe=${righe.length} daVerificare=${daVerificare ? daVerificare.length : 'n/d'}`);
      return risposta(200, {
        esito: 'ok', supervisiona: sv(c), righe, aperte: righe.filter(x => x.aperta).length, daVerificare, troncato: r.troncato, letto: new Date(ora()).toISOString(),
      });
    } catch (e) {
      return guasto(e, log, 'sospese');
    }
  }

  // Gli invii passati (dalla 0.65.0; regole sopra, a `primoInvioDallApp`). Solo
  // lettura. Un guasto della raccolta non toglie l'elenco (come
  // `sospeseAperteOppureNull`): `storico` si calcola lo stesso, dalla sola
  // lista, e la risposta dice { letta: false }. Un `Mail.json` illeggibile si
  // salta (resta la fonte 'posta' senza data). { letta, incompleta }.
  // `primo`: il confine già calcolato (da `invia`, che legge un SAL solo).
  // `leggiPosta`: la lettura dei nomi della raccolta, da condividere con chi la
  // chiede dopo nella stessa richiesta (`emessi`, per `pdfInviato`).
  async function invioDallaPosta(sal, log, { primo = confineDellaStoria(sal), leggiPosta = () => liste.emissioniPosta() } = {}) {
    // Se l'app non ha mai mandato niente (in esercizio, al 10/12/2026: 361 SAL,
    // nessun esito d'invio), il confine della storia è l'avvio della 0.65.0:
    // senza, nessun PDF nuovo si potrebbe mai mandare dall'app.
    for (const x of sal) {
      x.invio.fonte = x.invio.inviatoIl ? 'app' : '';
      x.invio.storico = eStorico(x, primo);
    }
    let letta = true;
    let incompleta = false;
    try {
      const posta = await leggiPosta();
      incompleta = posta.troncato;
      let letture = 0;
      for (const x of sal) {
        if (x.invio.inviatoIl) continue;
        const prefissi = posta.pdf.get(x.id.toLowerCase());
        if (!prefissi) continue;
        x.invio.fonte = 'posta';
        for (const p of prefissi) {
          const file = posta.mail.get(p);
          if (!file) continue;
          if (letture >= MAIL_PER_RICHIESTA) { incompleta = true; break; }
          letture += 1;
          let m;
          try {
            m = await liste.mailEmissione(file);
          } catch (e) {
            log.registra('emessi mail', e);
            continue;
          }
          const quando = istanteIso(m && m.Inviata);
          if (!quando) continue;
          x.invio.inviatoIl = quando;
          x.invio.inviatoA = destinatari(m.A);
          break;
        }
      }
    } catch (e) {
      log.registra('emessi posta', e);
      letta = false;
    }
    for (const x of sal) x.invio.inviato = eInviato(x.invio);
    return { letta, incompleta };
  }

  async function emessi(d, c, log) {
    try {
      const r = await leggiPerChi(c, liste.salEmessi, liste.emessiPer);
      const sal = r.righe.map(vistaEmesso).sort(emessoPiuRecente);
      // «Manda al fornitore» (dalla 0.63.2): solo chi supervisiona vede gli
      // indirizzi e lo stato dell'invio; per gli altri il blocco non c'è.
      let invioAttivo = false;
      // La raccolta EmissioniSal (dalla 0.65.0): null se non si è letta.
      let posta = null;
      // I nomi della raccolta si leggono una volta sola per richiesta.
      let elencoPosta = null;
      const leggiPosta = () => {
        if (!elencoPosta) elencoPosta = liste.emissioniPosta();
        return elencoPosta;
      };
      if (sv(c)) {
        invioAttivo = await liste.invioAttivo();
        if (invioAttivo) {
          const ultime = new Map();
          for (const x of (await liste.richiesteInvio()).righe.map(f => ({ title: String(f.Title || ''), ...vistaRichiesta(f) }))) {
            const prima = ultime.get(x.title);
            if (!prima || x.id > prima.id) ultime.set(x.title, x);
          }
          for (const x of sal) {
            const q = ultime.get(x.id);
            x.invio.richiesta = q ? { id: q.id, stato: q.stato, esito: q.esito, richiesta: q.richiesta, aperta: richiestaAperta(q) } : null;
          }
          posta = await invioDallaPosta(sal, log, { leggiPosta });
        }
      }
      if (!invioAttivo) for (const x of sal) delete x.invio;
      // «Apri il PDF» (dalla 0.65.1): `pdfInviato` vero se il PDF mandato al
      // fornitore è nella raccolta EmissioniSal (quello che `pdf-inviato`
      // legge), per tutti quelli che vedono il SAL; solo i nomi dei file, e solo
      // se c'è almeno un SAL. Un guasto della raccolta non toglie l'elenco: il
      // campo non c'è e l'app resta a «Copia il percorso».
      if (sal.length > 0) {
        try {
          const p = await leggiPosta();
          for (const x of sal) x.pdfInviato = p.pdf.has(x.id.toLowerCase());
        } catch (e) {
          if (!posta) log.registra('emessi pdf', e);
        }
      }
      log.accesso(`emessi persona=${JSON.stringify(c.firma || '')} sal=${sal.length}`);
      return risposta(200, {
        esito: 'ok', supervisiona: sv(c), ...conSportello(c), invioAttivo, sal, troncato: r.troncato, posta, letto: new Date(ora()).toISOString(),
      });
    } catch (e) {
      return guasto(e, log, 'emessi');
    }
  }

  // --- pdf-inviato (dalla 0.65.1): «Apri il PDF» ---------------------------------------
  // Il PDF del SAL come è partito per posta, dalla raccolta EmissioniSal
  // (`[AAAAMMGGhhmmss]_[Title].pdf`): se ce n'è più d'uno (mandato più volte),
  // il più recente. Il file si sceglie dai nomi della raccolta, mai da un
  // percorso mandato dall'app; si legge con l'identità della funzione, solo
  // dentro la raccolta, «%PDF-» in testa e al più PDF_MAX (src/copia-fattura.js),
  // e torna in binario senza conservarlo (rispostaHttpSal: `no-store`).
  // Chi lo apre: chi vede il SAL nell'app, con la regola di `emessi`
  // (leggiPerChi): chi supervisiona tutti; chi lavora solo quelli agganciati a
  // un conteggio girato a lui. Per gli altri il SAL «non c'è» (404
  // sal_non_trovato, come uno che non esiste): non si dice che esiste.
  async function pdfInviato(d, c, log) {
    const id = String((d.parametri || {}).id || '');
    if (!id || id.length > CHIAVE_MAX || !testoValido(id)) return risposta(400, { esito: 'payload_incompleto', campo: 'id' });
    let riga;
    try {
      const unSal = async () => {
        const f = await liste.emessoDi(id);
        return { righe: f && String(f.Title) === id ? [f] : [], troncato: false };
      };
      riga = (await leggiPerChi(c, unSal, unSal)).righe[0] || null;
    } catch (e) {
      return guasto(e, log, 'pdf-inviato');
    }
    if (!riga) {
      log.accesso(`pdf-inviato rifiutato persona=${JSON.stringify(c.firma || '')} sal=${JSON.stringify(id)}`);
      return risposta(404, { esito: 'sal_non_trovato' });
    }
    let ref = '';
    try {
      const posta = await liste.emissioniPosta();
      const k = id.toLowerCase();
      const prefissi = posta.pdf.get(k) || [];
      if (prefissi.length > 0) ref = posta.refPdf.get(`${k}|${prefissi[prefissi.length - 1]}`) || '';
    } catch (e) {
      return guasto(e, log, 'pdf-inviato posta');
    }
    if (!ref) {
      log.accesso(`pdf-inviato non mandato persona=${JSON.stringify(c.firma || '')} sal=${JSON.stringify(id)}`);
      return risposta(404, { esito: 'pdf_non_inviato' });
    }
    try {
      const byte = await liste.pdfEmissione(ref);
      log.accesso(`pdf-inviato persona=${JSON.stringify(c.firma || '')} sal=${JSON.stringify(id)} byte=${byte.length}`);
      return { stato: 200, binario: byte, tipo: 'application/pdf' };
    } catch (e) {
      log.registra('pdf-inviato', e);
      const x = ESITI_PDF[e && e.caso] || ESITI_PDF.errore_copia;
      return risposta(x.stato, { esito: x.esito });
    }
  }

  // --- documento (sportello dei file): lo sportello dei file --------------------------------
  // Il file sta sul server e nessuna copia lo lascia: la funzione chiede al PC 24/7,
  // attraverso il relay, e i byte tornano al telefono senza fermarsi. La richiesta
  // del telefono porta solo tipo e chiave; il riferimento lo legge la funzione dal
  // campo della lista (BozzaSal, FileConteggio, PercorsoPdf) e lo manda al PC nella
  // parte sigillata, dove viene comunque ricontrollato. Ordine dei rifiuti: forma
  // (400), persona (403, senza dire se lo sportello è acceso), interruttore (503),
  // conteggio (404), campo (404/422), relay.
  async function documento(d, c, log) {
    const p = d.parametri || {};
    const nome = c.firma ? JSON.stringify(c.firma) : '""';
    for (const k of Object.keys(p)) {
      if (k !== 'tipo' && k !== 'chiave') return risposta(400, { esito: 'payload_incompleto', campo: k });
    }
    if (typeof p.tipo !== 'string' || !TIPI_DOCUMENTO.includes(p.tipo)) return risposta(400, { esito: 'payload_incompleto', campo: 'tipo' });
    if (!chiaveConteggioValida(p.chiave) || !testoValido(p.chiave)) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    const chiave = p.chiave;
    const idPersona = c.persona ? c.persona.id : '';
    if (!sportello || !sportello.abilitata(idPersona, p.tipo)) {
      log.accesso(`documento rifiutato persona=${nome} tipo=${p.tipo}`);
      return risposta(403, { esito: 'sportello_non_abilitato' });
    }
    if (!sportello.attivo()) return risposta(503, { esito: 'sportello_non_attivo' });
    let percorso = '';
    try {
      // La stessa regola di `scheda`: chi supervisiona vede tutto, gli altri solo i conteggi girati a loro.
      const accesso = await accessoAlConteggio(c, chiave);
      if (!accesso.ok) {
        log.accesso(`documento rifiutato persona=${nome} tipo=${p.tipo} chiave=${JSON.stringify(chiave)} esito=non_girato`);
        return risposta(403, { esito: 'non_girato' });
      }
      const conteggio = await leggiConteggio(chiave);
      if (!conteggio) {
        log.accesso(`documento persona=${nome} tipo=${p.tipo} chiave=${JSON.stringify(chiave)} esito=conteggio_non_trovato`);
        return risposta(404, { esito: 'conteggio_non_trovato' });
      }
      if (p.tipo === 'bozza') percorso = conteggio.bozza;
      else if (p.tipo === 'conteggio') percorso = conteggio.file;
      else {
        const emessi = ((await liste.salEmessi()).righe || []).map(vistaEmesso).filter(x => x.chiaveConteggio === chiave);
        const ultimo = [...emessi].sort(emessoPiuRecente)[0];
        percorso = ultimo ? ultimo.pdf : '';
      }
    } catch (e) {
      return guasto(e, log, 'documento');
    }
    if (!percorso) return risposta(404, { esito: 'documento_non_disponibile' });
    const riferimento = riferimentoDa(percorso);
    if (!riferimento) return risposta(422, { esito: 'percorso_non_ammesso' });
    const esito = await sportello.chiedi({
      tipo: p.tipo, chiave, riferimento, impronta: c.riga && c.riga.impronta ? String(c.riga.impronta).slice(0, 12) : '', registra: log.registra,
    });
    log.accesso(`documento persona=${nome} tipo=${p.tipo} chiave=${JSON.stringify(chiave)} stato=${esito.stato}${esito.binario ? ` byte=${esito.binario.length}` : ` esito=${esito.corpo && esito.corpo.esito}`}`);
    return esito;
  }

  // --- persone e gira -------------------------------------------------------------
  async function persone(d, c, log) {
    if (!sv(c)) return risposta(403, { esito: 'non_supervisore' });
    let tutte;
    try {
      tutte = await identita.elencoPersone();
    } catch (e) {
      log.registra('persone_lettura', e);
      return risposta(500, { esito: 'errore_telefoni' });
    }
    return risposta(200, {
      esito: 'ok',
      persone: tutte.filter(p => p.attiva && p.tipo === 'persona' && p.moduli.includes(MODULO))
        .map(p => ({ id: p.id, firma: firmaDi(p) }))
        .sort((a, b) => a.firma.localeCompare(b.firma, 'it')),
    });
  }

  async function gira(d, c, log) {
    if (!sv(c)) return risposta(403, { esito: 'non_supervisore' });
    const p = d.parametri || {};
    const chiave = String(p.chiave || '');
    if (!chiaveConteggioValida(chiave)) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    if (!ID_PERSONA.test(String(p.persona || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'persona' });
    if (!ID_EVENTO.test(String(p.idEvento || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idEvento' });
    const n = notaDi(p);
    if (n.rifiuto) return n.rifiuto;
    let persona;
    try {
      persona = await identita.persona(p.persona);
    } catch (e) {
      log.registra('persone_lettura', e);
      return risposta(500, { esito: 'errore_telefoni' });
    }
    if (!persona) return risposta(404, { esito: 'persona_sconosciuta' });
    if (!persona.attiva) return risposta(409, { esito: 'persona_disattivata', persona: firmaDi(persona) });
    // Si gira solo a persone (non ai servizi), come nell'elenco di «persone».
    if (persona.tipo !== 'persona' || !persona.moduli.includes(MODULO)) return risposta(409, { esito: 'persona_senza_sal', persona: firmaDi(persona) });
    try {
      const gia = await liste.validazionePerEvento(p.idEvento);
      if (gia) {
        const ev = vistaEvento(gia);
        return risposta(200, { esito: 'ok', gia: true, persona: ev.persona, giratoIl: ev.giratoIl });
      }
      const conteggio = await leggiConteggio(chiave);
      if (!conteggio) return risposta(404, { esito: 'conteggio_non_trovato' });
      if (!STATI_LAVORABILI.includes(conteggio.stato)) return risposta(409, { esito: 'conteggio_non_lavorabile', stato: conteggio.stato });
      const eventi = (await liste.validazioniPer([chiave])).righe.map(vistaEvento);
      const prima = giroA(eventi, chiave, persona.id);
      if (prima) return risposta(409, { esito: 'gia_girato', persona: firmaDi(persona), giratoIl: prima.giratoIl });
      const adesso = new Date(ora()).toISOString();
      await liste.scriviValidazione({
        Title: p.idEvento, ChiaveRiga: chiave, IdPersona: persona.id, Persona: firmaDi(persona), Nota: n.nota,
        Quando: adesso, GiratoDa: c.firma || 'Amministratore', GiratoIl: adesso, Dispositivo: d.impronta,
      });
      log.accesso(`gira da=${JSON.stringify(c.firma || '')} a=${persona.id} chiave=${JSON.stringify(chiave)}`);
      return risposta(200, { esito: 'ok', persona: firmaDi(persona), giratoIl: adesso });
    } catch (e) {
      return guasto(e, log, 'gira');
    }
  }

  // --- valida e valida-verdi ----------------------------------------------------------
  // Il conteggio di una validazione: accesso, stato, righe ed eventi già letti.
  async function perValidare(c, chiaveConteggio) {
    const accesso = await accessoAlConteggio(c, chiaveConteggio);
    if (!accesso.ok) return { rifiuto: risposta(403, { esito: 'non_girato' }) };
    const conteggio = await leggiConteggio(chiaveConteggio);
    if (!conteggio) return { rifiuto: risposta(404, { esito: 'conteggio_non_trovato' }) };
    if (!STATI_LAVORABILI.includes(conteggio.stato)) return { rifiuto: risposta(409, { esito: 'conteggio_non_lavorabile', stato: conteggio.stato }) };
    return { accesso, conteggio };
  }

  async function valida(d, c, log) {
    // La validazione si firma: serve una persona.
    if (!c.registrato) return risposta(403, { esito: 'dispositivo_non_registrato' });
    const p = d.parametri || {};
    const chiave = String(p.chiave || '');
    if (!chiaveRigaValida(chiave)) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    // Dalla 0.65.1 (seconda parte) la decisione dell'importo: `pagamento`
    // dichiarato | riferimento | rimandata, che vale l'esito («Va bene» o
    // «Rimandata»). Senza `pagamento` resta l'esito di prima (storia e collaudi).
    const pagamento = p.pagamento === undefined || p.pagamento === null || p.pagamento === '' ? '' : String(p.pagamento);
    if (pagamento && !DECISIONI_PAGAMENTO.includes(pagamento)) return risposta(400, { esito: 'payload_incompleto', campo: 'pagamento' });
    const esitoScritto = pagamento ? (pagamento === 'rimandata' ? ESITO_RIMANDATA : 'Va bene') : p.esito;
    if (!pagamento && !ESITI_VALIDAZIONE.includes(p.esito)) return risposta(400, { esito: 'esito_mancante' });
    if (!ID_EVENTO.test(String(p.idEvento || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idEvento' });
    // «Pago il riferimento» e «Non la pago in questo SAL» solo quando il giro
    // dei SAL li conosce (impostazione SAL_DECISIONI_IMPORTO).
    if (DECISIONI_CON_IMPOSTAZIONE.includes(pagamento) && !liste.decisioniImporto) return risposta(409, { esito: 'decisione_non_attiva' });
    // `Pagamento` si scrive solo con l'esito «Va bene» e con le decisioni accese.
    const colonnaPagamento = liste.decisioniImporto && esitoScritto === 'Va bene'
      ? { [COLONNA_PAGAMENTO]: pagamento === 'riferimento' ? PAGAMENTI.riferimento : PAGAMENTI.dichiarato } : {};
    const n = notaDi(p, esitoScritto === 'Non va bene');
    if (n.rifiuto) return n.rifiuto;
    try {
      // Prima l'accesso, poi l'idEvento: chi non ha il conteggio non sa niente
      // nemmeno degli eventi altrui (revisore, 0.63.0).
      const v = await perValidare(c, conteggioDellaRiga(chiave));
      if (v.rifiuto) return v.rifiuto;
      const gia = await liste.validazionePerEvento(p.idEvento);
      if (gia) {
        if (String(gia.ChiaveRiga) !== chiave || String(gia.IdPersona) !== c.persona.id) return risposta(400, { esito: 'payload_incompleto', campo: 'idEvento' });
        return risposta(200, { esito: 'ok', gia: true, quando: vistaEvento(gia).quando });
      }
      const righe = (await liste.righeDi(v.conteggio.chiave)).righe.map(vistaRiga);
      const riga = righe.find(x => x.chiave === chiave);
      if (!riga) return risposta(404, { esito: 'riga_non_trovata' });
      if (riga.sospesa) return risposta(409, { esito: 'riga_sospesa' });
      // «Pago il riferimento» non si offre su una riga senza prezzo di
      // riferimento (SAL, 11/12/2026): né nell'app né qui.
      if (pagamento === 'riferimento' && riga.prezzoRiferimento === null) return risposta(409, { esito: 'riferimento_assente' });
      // Un doppio tocco non fa «Storico 2» (Francesco, 09/12/2026, sulla 0.63.0):
      // se l'ultima validazione della riga è già questa persona con lo stesso
      // esito, lo stesso importo e la stessa nota, non si scrive un'altra riga.
      const ultimaQui = ultimeValidazioni((await liste.validazioniPer([chiave])).righe.map(vistaEvento)).get(chiave);
      const pagamentoQui = colonnaPagamento[COLONNA_PAGAMENTO] || (esitoScritto === 'Va bene' ? PAGAMENTI.dichiarato : '');
      if (ultimaQui && ultimaQui.idPersona === c.persona.id && ultimaQui.esito === esitoScritto && ultimaQui.nota === n.nota && ultimaQui.pagamento === pagamentoQui) {
        return risposta(200, { esito: 'ok', gia: true, quando: ultimaQui.quando });
      }
      const adesso = new Date(ora()).toISOString();
      const g = v.accesso.giro;
      await liste.scriviValidazione({
        Title: p.idEvento, ChiaveRiga: chiave, IdPersona: c.persona.id, Persona: c.firma, Esito: esitoScritto, Nota: n.nota,
        Quando: adesso, GiratoDa: g ? g.giratoDa : '', GiratoIl: g ? g.giratoIl : '', Dispositivo: d.impronta, ...colonnaPagamento,
      });
      log.accesso(`valida persona=${JSON.stringify(c.firma)} riga=${JSON.stringify(chiave)} esito=${JSON.stringify(esitoScritto)}${pagamento ? ` pagamento=${pagamento}` : ''}`);
      return risposta(200, { esito: 'ok', quando: adesso });
    } catch (e) {
      return guasto(e, log, 'valida');
    }
  }

  // --- correggi (modulo rifatto) ------------------------------------------------------------
  // Una correzione della riga, come evento nel database (src/correzioni-sal.js). Prima i
  // controlli di forma, poi l'accesso al conteggio (403 prima di ogni lettura del database),
  // poi l'idEvento (stesso evento: `gia`), poi la riga com'è oggi, con le correzioni di prima.
  async function correggi(d, c, log) {
    if (!c.registrato) return risposta(403, { esito: 'dispositivo_non_registrato' });
    const p = d.parametri || {};
    const tipo = String(p.tipo || '');
    if (!TIPI_CORREZIONE.includes(tipo)) return risposta(400, { esito: 'payload_incompleto', campo: 'tipo' });
    const chiave = String(p.chiave || '');
    const chiaveOk = tipo === 'aggiungi' ? chiaveConteggioValida(chiave) && chiave.split('|')[1] !== '' : chiave.length <= CHIAVE_MAX && CHIAVE_RIGA_CORRETTA.test(chiave);
    if (!chiaveOk) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    const valori = valoriCorrezione(tipo, p.valori === undefined ? {} : p.valori);
    if (!valori) return risposta(400, { esito: 'payload_incompleto', campo: 'valori' });
    if (!ID_EVENTO.test(String(p.idEvento || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idEvento' });
    const n = notaDi(p);
    if (n.rifiuto) return n.rifiuto;
    if (!correzioni) return risposta(409, { esito: 'correzioni_non_attive' });
    const chiaveConteggio = tipo === 'aggiungi' ? chiave : conteggioDiChiave(chiave);
    let v;
    try {
      v = await perValidare(c, chiaveConteggio);
    } catch (e) {
      return guasto(e, log, 'correggi');
    }
    if (v.rifiuto) return v.rifiuto;
    const chiaveRiga = tipo === 'aggiungi' ? chiaveAggiunta(chiave, p.idEvento) : chiave;
    try {
      const gia = await correzioni.perEvento(p.idEvento);
      if (gia) {
        if (gia.chiaveRiga !== chiaveRiga || gia.idPersona !== c.persona.id || gia.tipo !== tipo) return risposta(400, { esito: 'payload_incompleto', campo: 'idEvento' });
        return risposta(200, { esito: 'ok', gia: true, quando: gia.quando, chiaveRiga });
      }
    } catch (e) {
      log.registra('correggi evento', e);
      const g = rispostaGuastoCorrezioni(e);
      return risposta(g.stato, { esito: g.esito, ...(g.lista ? { lista: g.lista } : {}) });
    }
    if (tipo !== 'aggiungi') {
      let applicate;
      try {
        const righe = (await liste.righeDi(chiaveConteggio)).righe.map(vistaRiga).filter(x => conteggioDellaRiga(x.chiave) === chiaveConteggio);
        const eventi = (await liste.validazioniPer(righe.map(x => x.chiave))).righe.map(vistaEvento);
        applicate = { righe, eventi };
      } catch (e) {
        return guasto(e, log, 'correggi');
      }
      let prima;
      try {
        prima = applicaCorrezioni(applicate.righe, ultimeValidazioni(applicate.eventi), await correzioni.perConteggi([chiaveConteggio]));
      } catch (e) {
        log.registra('correggi lettura', e);
        const g = rispostaGuastoCorrezioni(e);
        return risposta(g.stato, { esito: g.esito, ...(g.lista ? { lista: g.lista } : {}) });
      }
      const riga = prima.find(x => x.chiave === chiave);
      if (!riga) return risposta(404, { esito: 'riga_non_trovata' });
      if (riga.sospesa) return risposta(409, { esito: 'riga_sospesa' });
      if (tipo !== 'ripristina' && riga.daPagare.divisa) return risposta(409, { esito: 'riga_divisa' });
      if (tipo === 'dividi' && riga.divisaDa) return risposta(409, { esito: 'riga_divisa' });
    }
    try {
      const scritta = await correzioni.scrivi({
        idEvento: p.idEvento, chiaveConteggio, chiaveRiga, tipo, valori, nota: n.nota, idPersona: c.persona.id, persona: c.firma, dispositivo: d.impronta,
      });
      log.accesso(`correggi persona=${JSON.stringify(c.firma)} riga=${JSON.stringify(chiaveRiga)} tipo=${tipo}`);
      return risposta(200, { esito: 'ok', quando: scritta ? scritta.quando : new Date(ora()).toISOString(), chiaveRiga });
    } catch (e) {
      log.registra('correggi scrittura', e);
      const g = rispostaGuastoCorrezioni(e);
      return risposta(g.stato, { esito: g.esito, ...(g.lista ? { lista: g.lista } : {}) });
    }
  }

  // «Va bene per tutte le verdi»: un evento «Va bene» per ogni riga verde ancora
  // senza validazione. L'app manda gli idEvento (uno per riga): una richiesta
  // ripetuta non raddoppia, perché un idEvento già scritto si salta.
  async function validaVerdi(d, c, log) {
    if (!c.registrato) return risposta(403, { esito: 'dispositivo_non_registrato' });
    const p = d.parametri || {};
    const chiave = String(p.chiave || '');
    if (!chiaveConteggioValida(chiave)) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    const chieste = Array.isArray(p.eventi) ? p.eventi : null;
    if (!chieste || chieste.length === 0 || chieste.length > MAX_VERDI
      || chieste.some(x => !x || !chiaveRigaValida(String(x.chiaveRiga || '')) || conteggioDellaRiga(x.chiaveRiga) !== chiave || !ID_EVENTO.test(String(x.idEvento || '')))) {
      return risposta(400, { esito: 'payload_incompleto', campo: 'eventi' });
    }
    try {
      const v = await perValidare(c, chiave);
      if (v.rifiuto) return v.rifiuto;
      const righe = new Map((await liste.righeDi(chiave)).righe.map(vistaRiga).map(x => [x.chiave, x]));
      const eventi = (await liste.validazioniPer([...righe.keys()])).righe.map(vistaEvento);
      const ultime = ultimeValidazioni(eventi);
      const scritti = new Set(eventi.map(x => x.idEvento));
      const g = v.accesso.giro;
      let scritte = 0; let gia = 0; let saltate = 0;
      const fatte = new Set();
      for (const x of chieste) {
        const r = righe.get(x.chiaveRiga);
        if (scritti.has(x.idEvento)) { gia += 1; continue; }
        // Dalla 0.65.1 una verde rimasta «Da rivedere» (storia) si decide qui come le altre.
        if (!r || r.esito !== 'Verde' || r.sospesa || ESITI_DECISI.includes((ultime.get(r.chiave) || {}).esito) || fatte.has(r.chiave)) { saltate += 1; continue; }
        await liste.scriviValidazione({
          Title: x.idEvento, ChiaveRiga: r.chiave, IdPersona: c.persona.id, Persona: c.firma, Esito: 'Va bene', Nota: '',
          Quando: new Date(ora()).toISOString(), GiratoDa: g ? g.giratoDa : '', GiratoIl: g ? g.giratoIl : '', Dispositivo: d.impronta,
          // «Va bene per le N righe che tornano» = «Pago il dichiarato» (dalla 0.65.1).
          ...(liste.decisioniImporto ? { [COLONNA_PAGAMENTO]: PAGAMENTI.dichiarato } : {}),
        });
        fatte.add(r.chiave);
        scritte += 1;
      }
      log.accesso(`valida-verdi persona=${JSON.stringify(c.firma)} chiave=${JSON.stringify(chiave)} scritte=${scritte} gia=${gia} saltate=${saltate}`);
      return risposta(200, { esito: 'ok', scritte, gia, saltate });
    } catch (e) {
      return guasto(e, log, 'valida-verdi');
    }
  }

  // --- bozza --------------------------------------------------------------------------
  async function bozza(d, c, log) {
    if (!sv(c)) return risposta(403, { esito: 'non_supervisore' });
    const chiave = String((d.parametri || {}).chiave || '');
    if (!chiaveConteggioValida(chiave)) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    try {
      const conteggio = await leggiConteggio(chiave);
      if (!conteggio) return risposta(404, { esito: 'conteggio_non_trovato' });
      const aperta = ultimaRichiesta((await liste.richiesteDi(chiave)).righe);
      // Una sola richiesta Nuova o Presa per conteggio: una ripetuta risponde con quella.
      if (richiestaAperta(aperta)) return risposta(200, { esito: 'ok', gia: true, richiesta: aperta });
      const righe = (await liste.righeDi(chiave)).righe.map(vistaRiga).filter(x => conteggioDellaRiga(x.chiave) === chiave);
      const ultime = ultimeValidazioni((await liste.validazioniPer(righe.map(x => x.chiave))).righe.map(vistaEvento));
      // Modulo rifatto: un conteggio con righe corrette non va al giro di oggi, che le
      // correzioni non le legge; Excel e PDF li fa il generatore dell'area SAL, senza Claude.
      // Dal 19/12/2026 («Tutto dal generatore») anche un conteggio senza correzioni: l'app scrive
      // il segnale `bozza` in sal.Correzioni e non più la richiesta PreparaBozza.
      let senzaEventi = false;
      if (correzioni) {
        let eventi;
        try {
          // Con i segnali: un conteggio che ha già un evento qualunque (anche solo `bozza`) non ne scrive un altro.
          eventi = await correzioni.perConteggi([chiave], { conSegnali: true });
        } catch (e) {
          log.registra('bozza correzioni', e);
          const g = rispostaGuastoCorrezioni(e);
          return risposta(g.stato, { esito: g.esito, ...(g.lista ? { lista: g.lista } : {}) });
        }
        if (eventi.length > 0) return risposta(409, { esito: 'bozza_da_script' });
        senzaEventi = true;
      }
      const s = statoBozza(conteggio, righe, ultime);
      if (!s.pronto) return risposta(409, { esito: 'bozza_non_pronta', motivo: s.motivo, mancanti: s.mancanti, daRivedere: s.daRivedere, stato: conteggio.stato });
      if (senzaEventi) {
        // Il segnale: un evento `bozza` sulla chiave del conteggio, senza valori. L'idEvento deriva dalla chiave:
        // due tocchi insieme scrivono lo stesso evento, e la procedura ne tiene una riga sola.
        try {
          await correzioni.scrivi({
            idEvento: idEventoBozza(chiave), chiaveConteggio: chiave, chiaveRiga: chiave, tipo: TIPO_BOZZA, valori: {}, nota: '',
            idPersona: c.persona.id, persona: c.firma, dispositivo: d.impronta,
          });
        } catch (e) {
          log.registra('bozza segnale', e);
          const g = rispostaGuastoCorrezioni(e);
          return risposta(g.stato, { esito: g.esito, ...(g.lista ? { lista: g.lista } : {}) });
        }
        log.accesso(`bozza segnale da=${JSON.stringify(c.firma || '')} chiave=${JSON.stringify(chiave)}`);
        return risposta(409, { esito: 'bozza_da_script' });
      }
      const adesso = new Date(ora()).toISOString();
      const scritta = await liste.scriviRichiesta({ Title: chiave, Tipo: 'PreparaBozza', Richiesta: adesso, Stato: 'Nuova' });
      log.accesso(`bozza da=${JSON.stringify(c.firma || '')} chiave=${JSON.stringify(chiave)}`);
      return risposta(200, { esito: 'ok', richiesta: vistaRichiesta(scritta) });
    } catch (e) {
      return guasto(e, log, 'bozza');
    }
  }

  // --- decidi (dalla 0.63.1): la scelta per un conteggio Sospeso ------------------------
  // Scrive in RichiesteGiroSal una riga DecisioneSospeso / Nuova; il giro la
  // applica al passaggio dopo (conteggio a Verificato o a Sostituito). Una sola
  // richiesta aperta per conteggio: una ripetuta (doppio tocco) risponde con quella.
  async function decidi(d, c, log) {
    if (!sv(c)) return risposta(403, { esito: 'non_supervisore' });
    const p = d.parametri || {};
    const chiave = String(p.chiave || '');
    if (!chiaveConteggioValida(chiave)) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    const n = notaDi(p);
    if (n.rifiuto) return n.rifiuto;
    try {
      const conteggio = await leggiConteggio(chiave);
      if (!conteggio) return risposta(404, { esito: 'conteggio_non_trovato' });
      if (conteggio.stato !== 'Sospeso') return risposta(409, { esito: 'conteggio_non_sospeso', stato: conteggio.stato });
      const scelta = scelteDi(conteggio.motivoStato).find(x => x.n === Number(p.scelta));
      if (!scelta) return risposta(400, { esito: 'payload_incompleto', campo: 'scelta' });
      if (!(await liste.decisioneAttiva())) return risposta(409, { esito: 'decisione_non_attiva' });
      const aperta = ultimaRichiesta((await liste.richiesteDi(chiave)).righe);
      if (richiestaAperta(aperta)) return risposta(200, { esito: 'ok', gia: true, richiesta: aperta });
      const adesso = new Date(ora()).toISOString();
      const scritta = await liste.scriviRichiesta({
        Title: chiave, Tipo: 'DecisioneSospeso', Scelta: scelta.n, TestoScelta: scelta.testo, Nota: n.nota, Richiesta: adesso, Stato: 'Nuova',
      });
      log.accesso(`decidi da=${JSON.stringify(c.firma || '')} chiave=${JSON.stringify(chiave)} scelta=${scelta.n}`);
      return risposta(200, { esito: 'ok', richiesta: vistaRichiesta(scritta) });
    } catch (e) {
      return guasto(e, log, 'decidi');
    }
  }

  // --- invia (dalla 0.63.2): «Manda al fornitore» --------------------------------------
  // Scrive in RichiesteGiroSal una riga InviaSal / Nuova con Title = la Title di
  // SalEmessiSal e la Nota facoltativa; la mail la manda il lanciatore SAL dalla
  // casella dell'assistente (contratto del SAL, 10/12/2026 10:27). Una sola
  // richiesta aperta per SAL: una ripetuta (doppio tocco) risponde con quella.
  // Già inviato: serve `ancora` («Manda di nuovo», conferma esplicita).
  async function invia(d, c, log) {
    if (!sv(c)) return risposta(403, { esito: 'non_supervisore' });
    const p = d.parametri || {};
    const id = String(p.id || '');
    if (!id || id.length > CHIAVE_MAX || !testoValido(id)) return risposta(400, { esito: 'payload_incompleto', campo: 'id' });
    const n = notaDi(p);
    if (n.rifiuto) return n.rifiuto;
    try {
      if (!(await liste.invioAttivo())) return risposta(409, { esito: 'invio_non_attivo' });
      const riga = await liste.emessoDi(id);
      if (!riga) return risposta(404, { esito: 'sal_non_trovato' });
      const x = vistaEmesso(riga);
      const aperta = ultimaRichiesta((await liste.richiesteDi(id)).righe.filter(f => f.Tipo === TIPO_INVIO));
      if (richiestaAperta(aperta)) return risposta(200, { esito: 'ok', gia: true, richiesta: aperta });
      // Dalla 0.65.1 il blocco della storia anche qui, con la regola di
      // `emessi` (invioDallaPosta, eStorico, eInviato), non solo nell'app. Il
      // confine viene dai SAL con esito 'Inviato' (una lettura filtrata, poche
      // righe); la raccolta EmissioniSal si legge come in `emessi` (i nomi dei
      // file e, per questo SAL, al più le sue mail, che restano in memoria).
      // Un guasto della lista ferma l'invio (502); un guasto della raccolta no,
      // come in `emessi`: lì l'app mostra «Invia» allo stesso modo.
      const confine = confineDellaStoria((await liste.inviiRiusciti()).righe.map(vistaEmesso));
      await invioDallaPosta([x], log, { primo: confine });
      // Della storia e già inviati per posta: mai di nuovo dall'app, nemmeno con `ancora`
      // (l'app non propone né «Invia» né «Manda di nuovo», invio.js statoInvio).
      if (x.invio.esito !== 'Inviato' && eInviato(x.invio)) {
        if (x.invio.storico) return risposta(409, { esito: 'sal_della_storia', fonte: x.invio.fonte, inviatoIl: x.invio.inviatoIl });
        return risposta(409, { esito: 'gia_inviato_posta', inviatoIl: x.invio.inviatoIl, inviatoA: x.invio.inviatoA });
      }
      if (!x.invio.a) return risposta(409, { esito: 'manca_indirizzo' });
      if (!x.pdf) return risposta(409, { esito: 'manca_pdf' });
      if (x.invio.esito === 'Inviato' && p.ancora !== true) return risposta(409, { esito: 'gia_inviato', inviatoIl: x.invio.inviatoIl, inviatoA: x.invio.inviatoA });
      // `controlla`: tutti i controlli, senza scrivere (l'app lo chiede mentre
      // gira la rotellina, prima dei 5 secondi di «Annulla»).
      if (p.controlla === true) return risposta(200, { esito: 'ok', pronto: true });
      const adesso = new Date(ora()).toISOString();
      const scritta = await liste.scriviRichiesta({ Title: id, Tipo: TIPO_INVIO, Nota: n.nota, Richiesta: adesso, Stato: 'Nuova' });
      log.accesso(`invia da=${JSON.stringify(c.firma || '')} sal=${JSON.stringify(id)}${p.ancora === true ? ' ancora' : ''}`);
      return risposta(200, { esito: 'ok', richiesta: vistaRichiesta(scritta) });
    } catch (e) {
      return guasto(e, log, 'invia');
    }
  }

  // --- verifica (consegna §2, «Primo compito») --------------------------------------
  // Le quattro liste si leggono? E, solo sulle gemelle e solo se chiesto, si
  // scrivono? Le righe di prova hanno nomi riconoscibili, per toglierle a mano:
  // in ValidazioniSalProva `ChiaveRiga` «verifica-app», in RichiesteGiroSalProva
  // Title «verifica-app» con Stato «Rifiutata» (il PC 24/7 prende solo le Nuova).
  async function verifica(d, c, log) {
    if (!sv(c)) return risposta(403, { esito: 'non_supervisore' });
    const scrivi = (d.parametri || {}).scrivi === true;
    if (scrivi && liste.modalita !== 'prova') return risposta(409, { esito: 'solo_gemelle' });
    const esiti = {};
    const prova = async (nome, fn) => {
      try {
        const r = await fn();
        esiti[nome] = { ok: true, ...(r === undefined ? {} : { righe: r }) };
      } catch (e) {
        log.registra(`verifica ${nome}`, e);
        esiti[nome] = { ok: false, caso: causaErroreSal(e), ...(e && e.campiMancanti ? { campi: e.campiMancanti } : {}) };
      }
    };
    await prova('conteggi', async () => (await liste.conteggiRecenti()).righe.length);
    await prova('righe', async () => {
      const k = (await liste.conteggiRecenti()).righe.map(x => String(x.Title))[0];
      return k ? (await liste.righeDi(k)).righe.length : 0;
    });
    await prova('validazioni', async () => (await liste.validazioniUltime()).righe.length);
    await prova('richieste', async () => (await liste.richiesteUltime()).righe.length);
    await prova('sospese', async () => (await liste.righeSospese()).righe.length);
    await prova('emessi', async () => (await liste.salEmessi()).righe.length);
    if (scrivi) {
      const adesso = new Date(ora()).toISOString();
      await prova('scrittura_validazioni', async () => {
        await liste.scriviValidazione({ Title: String((d.parametri || {}).idEvento || `verifica-${ora()}`).slice(0, 80), ChiaveRiga: 'verifica-app', IdPersona: c.persona ? c.persona.id : 'scorta', Persona: c.firma || 'Amministratore', Nota: 'prova di scrittura dell\'app, da togliere', Quando: adesso, Dispositivo: d.impronta });
      });
      await prova('scrittura_richieste', async () => {
        await liste.scriviRichiesta({ Title: 'verifica-app', Tipo: 'PreparaBozza', Richiesta: adesso, Stato: 'Rifiutata' });
      });
    }
    log.accesso(`verifica modalita=${liste.modalita} scrivi=${scrivi} ${JSON.stringify(esiti)}`);
    return risposta(200, { esito: 'ok', modalita: liste.modalita, liste: liste.nomi, verifiche: esiti });
  }

  async function gestisci(dati, { registra = () => {}, accesso = () => {} } = {}) {
    const log = { registra, accesso };
    const c = await chi(dati, log);
    if (c.rifiuto) return c.rifiuto;
    const ctx = c.contesto;
    switch (dati.azione) {
      case 'elenco': return elenco(dati, ctx, log);
      case 'conta': return conta(dati, ctx, log);
      case 'scheda': return scheda(dati, ctx, log);
      case 'persone': return persone(dati, ctx, log);
      case 'gira': return gira(dati, ctx, log);
      case 'valida': return valida(dati, ctx, log);
      case 'valida-verdi': return validaVerdi(dati, ctx, log);
      case 'bozza': return bozza(dati, ctx, log);
      case 'sospese': return sospese(dati, ctx, log);
      case 'emessi': return emessi(dati, ctx, log);
      case 'decidi': return decidi(dati, ctx, log);
      case 'invia': return invia(dati, ctx, log);
      case 'pdf-inviato': return pdfInviato(dati, ctx, log);
      case 'documento': return documento(dati, ctx, log);
      case 'correggi': return correggi(dati, ctx, log);
      default: return verifica(dati, ctx, log);
    }
  }

  return { gestisci };
}
