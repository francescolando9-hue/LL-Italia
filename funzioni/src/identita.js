// L'identità per dispositivo (dalla 0.57.0, specifica «identità per dispositivo
// e gestionale», §3 e §4).
//
// Decisione di Francesco del 07/12/2026: «la gente la prima volta registra il
// dispositivo creando una qualche chiave. Questo abbinamento persona telefono
// garantisce l'identità della persona e da lì tutto a cascata.»
//
// Cosa c'è qui, senza niente di Azure (le tabelle arrivano da fuori: src/tabelle.js
// in esercizio, la memoria nei collaudi):
//   - la FIRMA UNICA `llitalia-1` e la vecchia dello Stato fatture, accettata
//     durante il passaggio (§4);
//   - i DISPOSITIVI (tabella `Dispositivi`, stessa forma di `TelefoniStatoFatture`:
//     partizioni abilitati / in-attesa / revocati, spostamento prudente) e la
//     loro MIGRAZIONE dalla tabella vecchia, che resta com'è;
//   - le PERSONE (tabella `Persone`): nome, ufficio, tipo, moduli, ruoli, filtro
//     fatture, attiva. Si seminano da `PERSONE_INIZIALI` la prima volta;
//   - i NONCE in tabella (`NonceFirme`), con l'inserimento che il servizio
//     rifiuta se la riga c'è già: regge più istanze;
//   - l'INTERRUTTORE «Solo dispositivi registrati» e il REGISTRO del gestionale
//     (tabella `Gestione`), e chi usa ancora l'app senza registrazione
//     (`UsiSenzaRegistrazione`).
import crypto from 'node:crypto';
import { SENZA_TODO } from './todo.js';
import {
  livelliDaRuoli, caselleDaRuoli, ruoliDaLivelli, livelliDaTesto, livelliVersoTesto, almeno, MODULI_CON_LIVELLI,
} from './livelli.js';

export const FINESTRA_MS = 2 * 60 * 1000;
export const VERSIONE_FIRMA = 'llitalia-1';
// La firma dello Stato fatture della 0.50.0: accettata durante il passaggio,
// solo sulla funzione `stato-fatture` (i telefoni ancora alla 0.56.0).
export const VERSIONE_FIRMA_STATO_FATTURE = 'llitalia-stato-fatture-1';

// `validazione-fatture` (dalla 0.60.0, specifica del pannello di validazione
// §2.5): chi lo ha acceso vede SOLO le fatture girate a lui e le precedenti
// dello stesso fornitore, e le valida. Non è lo Stato fatture: quello dà la
// ricerca su tutta la lista, e chi valida non deve averla.
// `magazzino` (dalla 0.62.0, consegna §B): sola lettura di ordini, bolle e
// carichi di tutti i cantieri («Tutti tutto», Francesco 08/12/2026), per chi
// non l'ha spento nel gestionale: dalla 0.62.0 parte acceso per tutte le
// persone, anche quelle già in tabella (vedi moduliDaRiga).
// sal (dalla 0.63.0, consegna «modulo SAL»): spento per tutti finché Francesco
// non lo accende; chi amministra lo ha a livello Supervisiona (scelta 4 del §9 B).
export const MODULI = ['bolle', 'foto', 'segnalazioni', 'stato-fatture', 'validazione-fatture', 'magazzino', 'sal'];
// firma: firma bolle e foto; apre: apre segnalazioni; riceve: gli si passa una
// segnalazione; coordina: riapre; todo: riceve il to do; amministra: gestionale.
export const RUOLI = ['firma', 'apre', 'riceve', 'coordina', 'todo', 'amministra'];
export const TIPI_PERSONA = ['persona', 'servizio'];
export const TIPI_DISPOSITIVO = ['telefono', 'pc'];

export const IMPRONTA = /^[A-Za-z0-9_-]{43}$/;
export const NONCE = /^[A-Za-z0-9_-]{16,64}$/;
export const FIRMA = /^[A-Za-z0-9_-]{86}$/;
export const ID_DISPOSITIVO = /^[A-Za-z0-9-]{8,64}$/;
export const CHIAVE_PUBBLICA = /^[A-Za-z0-9_-]{80,200}$/;
export const ID_PERSONA = /^[a-z0-9-]{2,60}$/;
// Il codice della richiesta (dalla 0.50.0): niente 0/O, 1/I/L, 8/B.
export const ALFABETO_CODICE = 'ACDEFGHJKMNPQRSTUVWXYZ2345679';
export const CODICE = /^[ACDEFGHJKMNPQRSTUVWXYZ2345679]{6}$/;

export const TABELLE = {
  persone: 'Persone', dispositivi: 'Dispositivi', gestione: 'Gestione', nonce: 'NonceFirme', senzaRegistrazione: 'UsiSenzaRegistrazione',
};
// Il registro: righe più nuove prima (RowKey a tempo rovesciato).
const MASSIMO_MS = 9999999999999;
export const RIGHE_REGISTRO = 50;
// Chi usa l'app senza registrazione: una scrittura per nome e dispositivo al
// massimo ogni ora per istanza, e si mostrano gli ultimi 14 giorni.
export const GIORNI_SENZA_REGISTRAZIONE = 14;
const OGNI_SENZA_REGISTRAZIONE_MS = 60 * 60 * 1000;
// L'interruttore si rilegge al massimo ogni minuto per istanza.
const RILETTURA_INTERRUTTORE_MS = 60 * 1000;

// --- Le persone iniziali (§7 e consegna, «Decisioni da rispettare») ----------
//
// Quelle di core/operatori.js più Roberta (Contabilità) e Alessia (Segreteria),
// con Segnalazioni (aprono e ricevono), Bolle, Stato fatture; il «Telefono
// aziendale» (servizio: solo Bolle, firma, niente segnalazioni né to do); la
// «Riunione» (servizio, come oggi, niente to do). Le altre persone partono come
// oggi: Bolle, Foto e Segnalazioni accese, Stato fatture spento (oggi lo apre
// solo il telefono abilitato, e chi era abilitato lo ritrova: vedi `assegna`).
// I ruoli vengono dagli elenchi di allora (chi apriva, SENZA_TODO).
// `apre` e `coordina` alla prima semina: dalla 0.63.0 non ci sono più gli
// elenchi POSSONO_APRIRE e COORDINANO; restano solo qui, come dato della semina
// della tabella vuota, e non valgono per chi non è registrato. Da togliere con
// la pulizia della 0.64.0 (Responsabile App, 09/12/2026).
// `coordina` alla prima semina: dalla 0.63.0 non c'è più l'elenco COORDINANO
// (consegna §12); resta solo qui, come dato della semina della tabella vuota
// (decisione 8 del 20/11/2026), e non vale per chi non è registrato.
const COME_OGGI = ['bolle', 'foto', 'segnalazioni'];
const NOMI_DI_OGGI = [
  'Alessio Ferrara', 'Andrea Gondos', 'Domenico Caminiti', 'Emanuele Zaccaro', 'Enzo Santovito', 'Florin Zaharia',
  'Francesco Lando', 'Giovanni Lippolis', 'Maurizio Lando', 'Paolo Sanzarello', 'Riccardo Zaccaro', 'Roberto Borinschi',
  'Rosario Incarbone',
];
const APRONO_ALLA_SEMINA = [
  'Andrea Gondos', 'Domenico Caminiti', 'Enzo Santovito', 'Florin Zaharia', 'Francesco Lando', 'Paolo Sanzarello',
  'Roberto Borinschi', 'Rosario Incarbone',
];
const COORDINANO_ALLA_SEMINA = ['Francesco Lando', 'Paolo Sanzarello'];
const ruoliDiOggi = nome => [
  'firma', 'riceve',
  ...(APRONO_ALLA_SEMINA.includes(nome) ? ['apre'] : []),
  ...(COORDINANO_ALLA_SEMINA.includes(nome) ? ['coordina'] : []),
  ...(SENZA_TODO.includes(nome) ? [] : ['todo']),
  ...(nome === 'Francesco Lando' ? ['amministra'] : []),
];
export const PERSONE_INIZIALI = [
  ...NOMI_DI_OGGI.map(nome => ({
    nome, ufficio: '', tipo: 'persona',
    moduli: nome === 'Francesco Lando' ? [...MODULI] : [...COME_OGGI],
    ruoli: ruoliDiOggi(nome),
  })),
  { nome: 'Roberta', ufficio: 'Contabilità', tipo: 'persona', moduli: ['bolle', 'segnalazioni', 'stato-fatture'], ruoli: ['firma', 'apre', 'riceve', 'todo'] },
  { nome: 'Alessia', ufficio: 'Segreteria', tipo: 'persona', moduli: ['bolle', 'segnalazioni', 'stato-fatture'], ruoli: ['firma', 'apre', 'riceve', 'todo'] },
  { nome: 'Riunione', ufficio: '', tipo: 'servizio', moduli: [...COME_OGGI], ruoli: ['apre', 'riceve'] },
  { nome: 'Telefono aziendale', ufficio: '', tipo: 'servizio', moduli: ['bolle'], ruoli: ['firma'] },
];

// Il destinatario che c'è sempre, oltre alle persone (decisione dell'08/12/2026).
export const DESTINATARIO_SEMPRE = 'Riunione';

// Il nome con cui si firma: «Roberta (Contabilità)», «Paolo Sanzarello».
export const firmaDi = p => (p && p.ufficio ? `${p.nome} (${p.ufficio})` : String((p && p.nome) || ''));

// L'id stabile di una persona, dal nome con cui si firma: «roberta-contabilita».
export function idPersonaDa(testo) {
  return String(testo || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

// --- La stringa che si firma -----------------------------------------------
// Uguale, carattere per carattere, in core/firma.js: il collaudo 49 le confronta.
export function ordinato(v) {
  if (Array.isArray(v)) return v.map(ordinato);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.keys(v).sort().map(k => [k, ordinato(v[k])]));
  }
  return v;
}

export function testoDaFirmare({ azione, impronta, istante, nonce, parametri }, versione = VERSIONE_FIRMA) {
  return `${versione}\n${JSON.stringify(ordinato({ azione, impronta, istante, nonce, parametri: parametri || {} }))}`;
}

export const improntaDi = spkiB64url => crypto.createHash('sha256').update(Buffer.from(spkiB64url, 'base64url')).digest('base64url');

export function chiavePubblica(spkiB64url) {
  let chiave;
  try {
    chiave = crypto.createPublicKey({ key: Buffer.from(spkiB64url, 'base64url'), format: 'der', type: 'spki' });
  } catch {
    return null;
  }
  if (chiave.asymmetricKeyType !== 'ec' || chiave.asymmetricKeyDetails.namedCurve !== 'prime256v1') return null;
  return chiave;
}

export function firmaValida(chiave, testo, firmaB64url) {
  try {
    return crypto.verify('sha256', Buffer.from(testo, 'utf8'), { key: chiave, dsaEncoding: 'ieee-p1363' }, Buffer.from(firmaB64url, 'base64url'));
  } catch {
    return false;
  }
}

export function nuovoCodice(casuale = crypto.randomBytes) {
  return [...casuale(6)].map(b => ALFABETO_CODICE[b % ALFABETO_CODICE.length]).join('');
}

export const amministratoriDa = testo => String(testo || '').split(',').map(s => s.trim()).filter(s => IMPRONTA.test(s));

const elencoDa = v => (Array.isArray(v) ? v : String(v || '').split(',')).map(s => String(s).trim()).filter(Boolean);

// --- I nonce ------------------------------------------------------------------
// In memoria (una sola istanza: i collaudi e la funzione di prima).
export function creaNonceVisti() {
  const visti = new Map();
  return {
    visti,
    segna(nonce, ora) {
      for (const [n, scade] of visti) if (scade < ora) visti.delete(n);
      if (visti.has(nonce)) return false;
      // Il doppio della finestra più lunga, quella del ponte (10 minuti): con la
      // sola finestra di 2 minuti un invio ripetuto fra 4 e 10 minuti passava.
      visti.set(nonce, ora + 2 * Math.max(FINESTRA_MS, 10 * 60 * 1000));
      return true;
    },
  };
}

// In tabella: partizione = la fetta di 10 minuti dell'istante FIRMATO, riga = il
// nonce. Una richiesta ripetuta ha lo stesso istante, quindi la stessa fetta, e
// l'inserimento la rifiuta su qualunque istanza. Fuori dalla finestra (2
// minuti, 10 per i ponti di Bolle e Foto) la firma è già scartata: le righe vecchie non servono più a niente, e
// restano (punto aperto: la pulizia).
export function creaNonceTabella(tabella) {
  return {
    async segna(nonce, ora, istante = ora) {
      return tabella.inserisci(`n${Math.floor(istante / 600000)}`, nonce, { Visto: new Date(ora).toISOString() });
    },
  };
}

const risposta = (stato, corpo) => ({ stato, corpo });

// --- L'identità ------------------------------------------------------------------
export function creaIdentita({
  dispositivi, // forma di creaTelefoniTabelle / creaTelefoniInMemoria
  vecchiTelefoni = null, // TelefoniStatoFatture, solo in lettura (migrazione)
  persone = null, // creaTabella / creaTabellaInMemoria
  gestione = null,
  senzaRegistrazione = null,
  nonce = creaNonceVisti(),
  amministratori = [], // STATO_FATTURE_AMMINISTRATORI: avvio e scorta
  ora = () => Date.now(),
  personeIniziali = PERSONE_INIZIALI,
} = {}) {
  const scorta = new Set(amministratori);
  let seminate = false;
  let interruttore = { valore: null, letto: 0 };
  const scrittiSenzaRegistrazione = new Map();
  let sequenza = 0;

  // --- Persone
  // «Tutti tutto» (Francesco, 08/12/2026): il Magazzino è acceso per ogni
  // persona (non per i servizi) finché chi amministra non lo spegne. Lo spento
  // si scrive nella riga come SPENTO_MAGAZZINO; una riga che non ne dice niente
  // (le persone già in tabella prima della 0.62.0) lo ha acceso, senza doverla
  // riscrivere.
  const SPENTO_MAGAZZINO = 'senza-magazzino';
  const moduliDaRiga = r => {
    const scritti = elencoDa(r.Moduli);
    const moduli = scritti.filter(m => MODULI.includes(m));
    const persona = !TIPI_PERSONA.includes(r.Tipo) || r.Tipo === 'persona';
    if (persona && !moduli.includes('magazzino') && !scritti.includes(SPENTO_MAGAZZINO)) moduli.push('magazzino');
    return moduli;
  };
  // Dalla 0.63.0 (consegna §9 B) i permessi sono livelli per modulo, nella
  // colonna `Livelli` («-» per una persona salvata senza moduli). Una riga senza
  // `Livelli` ha i livelli ricavati da `Moduli` e `Ruoli` (src/livelli.js); in
  // tutte e due i casi `moduli` e `ruoli` restano, ricavati dai livelli, così il
  // resto del server e le app di prima leggono come prima.
  const convertita = r => r.Livelli !== undefined && r.Livelli !== null && String(r.Livelli) !== '';
  const daRigaPersona = r => {
    const tipo = TIPI_PERSONA.includes(r.Tipo) ? r.Tipo : 'persona';
    const ruoliScritti = elencoDa(r.Ruoli).filter(x => RUOLI.includes(x));
    const moduliScritti = moduliDaRiga(r);
    const livelli = convertita(r) ? livelliDaTesto(r.Livelli) : livelliDaRuoli({ moduli: moduliScritti, ruoli: ruoliScritti });
    const caselle = caselleDaRuoli(ruoliScritti);
    const { moduli, ruoli } = ruoliDaLivelli(livelli, caselle);
    return {
      id: r.rk, nome: r.Nome || '', ufficio: r.Ufficio || '', tipo,
      moduli, ruoli, livelli, caselle, convertita: convertita(r),
      // Com'era prima della conversione: serve a «Cosa cambia coi livelli nuovi».
      ...(convertita(r) ? {} : { moduliDiPrima: moduliScritti, ruoliDiPrima: ruoliScritti }),
      filtroFatture: r.FiltroFatture || '', attiva: r.Attiva !== false,
    };
  };
  // Si scrive coi livelli quando lo chiede chi salva (scriviLivelli: il
  // gestionale dalla 0.63.0), altrimenti coi moduli e i ruoli (semina, app di
  // prima, una persona non ancora convertita): una riga scritta coi livelli ha
  // anche `Moduli` e `Ruoli` ricavati.
  const versoRiga = p => {
    let { moduli, ruoli } = p;
    let testoLivelli = null;
    if (p.scriviLivelli === true) {
      ({ moduli, ruoli } = ruoliDaLivelli(p.livelli, p.caselle || []));
      testoLivelli = livelliVersoTesto(p.livelli) || '-';
    }
    return {
      Nome: p.nome, Ufficio: p.ufficio || '', Tipo: p.tipo,
      Moduli: [...moduli, ...(p.tipo === 'persona' && !moduli.includes('magazzino') ? [SPENTO_MAGAZZINO] : [])].join(','),
      Ruoli: ruoli.join(','), FiltroFatture: p.filtroFatture || '', Attiva: p.attiva !== false,
      ...(testoLivelli !== null ? { Livelli: testoLivelli } : {}),
    };
  };

  // La prima volta la tabella si semina: `inserisci` non tocca una persona che
  // c'è già (cambiata da Francesco), quindi si può ripetere senza danni.
  async function semina() {
    if (seminate || !persone) return;
    const presenti = await persone.elenca('persone');
    if (presenti.length === 0) {
      for (const p of personeIniziali) {
        // Si semina come si legge: il Magazzino acceso per le persone.
        const moduli = p.tipo === 'persona' && !p.moduli.includes('magazzino') ? [...p.moduli, 'magazzino'] : p.moduli;
        await persone.inserisci('persone', idPersonaDa(firmaDi(p)), versoRiga({ ...p, moduli, attiva: true }));
      }
    }
    seminate = true;
  }

  async function elencoPersone() {
    if (!persone) return [];
    await semina();
    return (await persone.elenca('persone')).map(daRigaPersona);
  }

  async function persona(id) {
    if (!persone || !ID_PERSONA.test(String(id || ''))) return null;
    await semina();
    const r = await persone.leggi('persone', id);
    return r ? daRigaPersona(r) : null;
  }

  async function salvaPersona(p) {
    // Una persona nuova (nessuna riga) nasce col Magazzino acceso, come le
    // seminate: lo spegne poi chi amministra (revisore 0.62.0, bloccante 1).
    const nuova = !(await persone.leggi('persone', p.id));
    if (p.scriviLivelli === true) {
      const livelli = nuova && p.tipo === 'persona' && !p.livelli.magazzino ? { ...p.livelli, magazzino: 'vede' } : p.livelli;
      await persone.scrivi('persone', p.id, versoRiga({ ...p, livelli }));
      return;
    }
    const moduli = nuova && p.tipo === 'persona' && !p.moduli.includes('magazzino') ? [...p.moduli, 'magazzino'] : p.moduli;
    await persone.scrivi('persone', p.id, versoRiga({ ...p, moduli }));
  }

  // --- Dispositivi, con la migrazione dalla tabella dello Stato fatture
  const vistaMigrata = r => {
    const { partizione, impronta, ...campi } = r;
    void partizione; void impronta;
    return { ...campi, Migrato: true, NomeDichiarato: r.Nome || '', LeggevaStatoFatture: r.partizione === 'abilitati' };
  };

  async function migraUno(vecchia) {
    await dispositivi.scrivi(vecchia.partizione, vecchia.impronta, vistaMigrata(vecchia));
    return { partizione: vecchia.partizione, impronta: vecchia.impronta, ...vistaMigrata(vecchia) };
  }

  // Un dispositivo, preso dalla tabella nuova o, se non c'è ancora, copiato da
  // quella vecchia: chi leggeva lo Stato fatture non si interrompe.
  async function dispositivo(impronta) {
    if (!IMPRONTA.test(String(impronta || ''))) return null;
    const riga = await dispositivi.leggi(impronta);
    if (riga || !vecchiTelefoni) return riga;
    const vecchia = await vecchiTelefoni.leggi(impronta);
    return vecchia ? migraUno(vecchia) : null;
  }

  // Tutte le righe vecchie che mancano nella nuova: rieseguibile, una riga già
  // copiata si salta. Restituisce quante ne ha copiate.
  async function migra() {
    if (!vecchiTelefoni) return 0;
    const nuove = new Set((await dispositivi.elenca()).map(r => r.impronta));
    let copiate = 0;
    for (const vecchia of await vecchiTelefoni.elenca()) {
      if (nuove.has(vecchia.impronta)) continue;
      await migraUno(vecchia);
      nuove.add(vecchia.impronta);
      copiate += 1;
    }
    return copiate;
  }

  // --- Chi è un dispositivo: la sua persona, i moduli, i ruoli
  const abilitato = riga => Boolean(riga) && (riga.partizione === 'abilitati' || (scorta.has(riga.impronta) && riga.partizione !== 'revocati'));

  async function contestoDi(riga) {
    const p = riga && riga.Persona ? await persona(riga.Persona) : null;
    const su = abilitato(riga);
    const registrato = su && Boolean(p) && p.attiva;
    const amministra = (su && scorta.has(riga.impronta)) || (registrato && p.ruoli.includes('amministra'));
    return {
      riga, persona: p, abilitato: su, registrato, amministra,
      firma: registrato ? firmaDi(p) : '',
      moduli: registrato ? p.moduli : [],
      ruoli: registrato ? p.ruoli : [],
      // Dalla 0.63.0 (§9 B): i livelli per modulo e i moduli dove supervisiona.
      // La scorta di chi amministra senza persona supervisiona dappertutto.
      livelli: registrato ? p.livelli : {},
      caselle: registrato ? p.caselle : [],
      supervisiona: (su && scorta.has(riga.impronta)) ? [...MODULI_CON_LIVELLI]
        : registrato ? MODULI_CON_LIVELLI.filter(m => almeno(p.livelli, m, 'supervisiona')) : [],
      // Lo Stato fatture: con una persona, se ce l'ha acceso; senza (dispositivo
      // abilitato prima della 0.57.0 e non ancora assegnato), come prima.
      statoFatture: su && (p ? (p.attiva && p.moduli.includes('stato-fatture')) : true),
      // La validazione delle fatture (dalla 0.60.0): solo con una persona
      // attiva che ce l'ha accesa. Senza persona no: la validazione si firma.
      validaFatture: registrato && p.moduli.includes('validazione-fatture'),
    };
  }

  // --- La firma ---------------------------------------------------------------
  // Le serrature comuni a ogni richiesta firmata. `d` porta azione, impronta,
  // istante, nonce, parametri e firma. Restituisce `{ riga, spki, versione }` o
  // `{ rifiuto }`. Con `nuovaChiave` (la richiesta d'accesso) la chiave pubblica
  // arriva nel corpo e deve corrispondere all'impronta.
  // `finestraMs` (dalla 0.58.0): i ponti di Bolle e Foto la allargano, perché la
  // firma si fa prima di caricare la foto, e su una rete di cantiere il
  // caricamento può durare più di 2 minuti. Una richiesta ripetuta resta
  // rifiutata: il nonce sta in tabella nella fetta dell'istante firmato.
  // La firma della funzione resta su UNA riga: il collaudo 42 ritaglia il corpo
  // di `verifica` fino alla prima riga «  }», per contarne gli esiti.
  async function verifica(d, { versioni = [VERSIONE_FIRMA], nuovaChiave = false, log = { registra() {} }, finestraMs = FINESTRA_MS } = {}) {
    for (const [campo, forma] of [['impronta', IMPRONTA], ['nonce', NONCE], ['firma', FIRMA]]) {
      if (!forma.test(String(d[campo] || ''))) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo }) };
    }
    if (!Number.isSafeInteger(d.istante)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'istante' }) };
    if (d.parametri !== undefined && (typeof d.parametri !== 'object' || d.parametri === null || Array.isArray(d.parametri))) {
      return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'parametri' }) };
    }
    const adesso = ora();
    if (Math.abs(adesso - d.istante) > finestraMs) return { rifiuto: risposta(401, { esito: 'istante_fuori_finestra', scarto: adesso - d.istante }) };
    let riga;
    try {
      riga = await dispositivo(d.impronta);
    } catch (e) {
      log.registra('dispositivi_lettura', e);
      return { rifiuto: risposta(500, { esito: 'errore_telefoni' }) };
    }
    let spki;
    if (nuovaChiave) {
      spki = String(d.chiavePubblica || '');
      if (!CHIAVE_PUBBLICA.test(spki)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'chiavePubblica' }) };
      if (improntaDi(spki) !== d.impronta) return { rifiuto: risposta(400, { esito: 'impronta_diversa' }) };
    } else {
      if (!riga) return { rifiuto: risposta(403, { esito: 'telefono_sconosciuto' }) };
      spki = riga.ChiavePubblica;
    }
    const chiave = chiavePubblica(spki);
    if (!chiave) return { rifiuto: risposta(400, { esito: 'chiave_non_valida' }) };
    const versione = versioni.find(v => firmaValida(chiave, testoDaFirmare(d, v), d.firma));
    if (!versione) return { rifiuto: risposta(401, { esito: 'firma_non_valida' }) };
    // Il nonce DOPO la firma: richieste non firmate non riempiono la tabella.
    let nuovo;
    try {
      nuovo = await nonce.segna(d.nonce, adesso, d.istante);
    } catch (e) {
      log.registra('nonce', e);
      return { rifiuto: risposta(500, { esito: 'errore_nonce' }) };
    }
    if (!nuovo) return { rifiuto: risposta(401, { esito: 'nonce_ripetuto' }) };
    return { riga, spki, versione };
  }

  // --- La firma dentro un invio (Segnalazioni e il loro elenco) --------------
  // Il corpo resta quello di sempre; la firma viaggia in `firmaDispositivo`
  // ({ impronta, istante, nonce, firma }) e copre tutto il resto del corpo
  // tranne il codice (`token`). Restituisce:
  //   { contesto }  firma buona: chi è, coi suoi moduli e ruoli;
  //   { libero }    niente firma, interruttore spento: come prima della 0.57.0;
  //   { rifiuto }   firma cattiva, dispositivo non registrato, o niente firma
  //                 con l'interruttore acceso.
  async function perInvio(d, azione, { log = { registra() {} }, finestraMs = FINESTRA_MS } = {}) {
    const f = d && d.firmaDispositivo;
    if (f === undefined) {
      if (await soloRegistrati(log)) return { rifiuto: risposta(401, { esito: 'solo_registrati' }) };
      return { libero: true };
    }
    if (!f || typeof f !== 'object') return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'firmaDispositivo' }) };
    const { token, firmaDispositivo, ...parametri } = d;
    void token; void firmaDispositivo;
    const v = await verifica({ ...f, azione, parametri }, { log, finestraMs });
    if (v.rifiuto) return v;
    const c = await contestoDi(v.riga);
    if (!c.registrato) return { rifiuto: risposta(403, { esito: 'dispositivo_non_registrato' }) };
    await ultimoUso(v.riga, log);
    return { contesto: c };
  }

  async function ultimoUso(riga, log) {
    try {
      await dispositivi.aggiorna(riga.partizione, riga.impronta, { UltimoUso: new Date(ora()).toISOString() });
    } catch (e) {
      log.registra('dispositivi_ultimo_uso', e);
    }
  }

  // --- Interruttore -----------------------------------------------------------
  async function soloRegistrati(log = { registra() {} }) {
    if (!gestione) return false;
    if (interruttore.valore !== null && ora() - interruttore.letto < RILETTURA_INTERRUTTORE_MS) return interruttore.valore;
    try {
      const r = await gestione.leggi('config', 'solo-registrati');
      interruttore = { valore: Boolean(r && r.Acceso), letto: ora() };
    } catch (e) {
      // Una lettura che non riesce lascia l'ultimo valore letto; mai letto:
      // spento, cioè come prima della 0.57.0.
      log.registra('interruttore', e);
      if (interruttore.valore === null) return false;
    }
    return interruttore.valore;
  }

  async function impostaInterruttore(acceso) {
    await gestione.scrivi('config', 'solo-registrati', { Acceso: Boolean(acceso), Cambiato: new Date(ora()).toISOString() });
    interruttore = { valore: Boolean(acceso), letto: ora() };
  }

  // --- Chi usa ancora l'app senza registrazione -------------------------------
  async function segnaSenzaRegistrazione(nome, idDispositivo, servizio, log = { registra() {} }) {
    if (!senzaRegistrazione) return;
    const n = String(nome || '').trim().slice(0, 60);
    const id = ID_DISPOSITIVO.test(String(idDispositivo || '')) ? String(idDispositivo) : 'senza-id';
    if (!n) return;
    const chiave = `${Buffer.from(n, 'utf8').toString('hex')}-${id}`;
    const adesso = ora();
    // Gli invii si contano in memoria e si sommano alla riga quando si scrive
    // (al massimo ogni ora per istanza). Il numero è per difetto: gli invii
    // contati da un'istanza che si spegne prima di scrivere si perdono.
    const s = scrittiSenzaRegistrazione.get(chiave) || { scritto: 0, daSommare: 0 };
    s.daSommare += 1;
    scrittiSenzaRegistrazione.set(chiave, s);
    if (adesso - s.scritto < OGNI_SENZA_REGISTRAZIONE_MS) return;
    const daSommare = s.daSommare;
    s.scritto = adesso;
    s.daSommare = 0;
    try {
      const prima = await senzaRegistrazione.leggi('usi', chiave);
      const invii = (prima && Number(prima.Invii)) || 0;
      await senzaRegistrazione.scrivi('usi', chiave, {
        Nome: n, IdDispositivo: id, Servizio: servizio, Ultimo: new Date(adesso).toISOString(), Invii: invii + daSommare,
      });
    } catch (e) {
      s.daSommare += daSommare;
      log.registra('senza_registrazione', e);
    }
  }

  // --- A chi può passare una segnalazione (dalla 0.62.0) -----------------------
  // Decisione di Francesco dell'08/12/2026 («Sì, dal gestionale»): il menù «Deve
  // passare a» dei dispositivi registrati sono le persone attive con le
  // Segnalazioni accese, più «Riunione»; solo i nomi, nella forma con cui si
  // firma. Il server controlla il destinatario dei passi firmati con lo stesso
  // elenco (src/regole.js).
  async function destinatariSegnalazioni() {
    const nomi = (await elencoPersone())
      .filter(p => p.attiva && p.tipo === 'persona' && p.moduli.includes('segnalazioni'))
      .map(firmaDi);
    return [...new Set([...nomi, DESTINATARIO_SEMPRE])].sort((a, b) => a.localeCompare(b, 'it'));
  }

  // I supervisori delle Segnalazioni (dalla 0.63.0, consegna §8): chi può
  // chiuderle, cioè le persone attive a livello Supervisiona. A loro si passa
  // «Lavoro finito». Se non ce n'è nessuno, il ripiego sono le persone attive
  // col ruolo amministra (consegna §12): niente nomi nel codice.
  async function supervisoriSegnalazioni({ conRipiego = true } = {}) {
    const persone = await elencoPersone();
    const ordina = l => l.map(firmaDi).sort((a, b) => a.localeCompare(b, 'it'));
    const sup = persone.filter(p => p.attiva && almeno(p.livelli, 'segnalazioni', 'supervisiona'));
    if (sup.length > 0 || !conRipiego) return ordina(sup);
    return ordina(persone.filter(p => p.attiva && p.tipo === 'persona' && p.ruoli.includes('amministra')));
  }

  async function elencoSenzaRegistrazione() {
    if (!senzaRegistrazione) return [];
    const dal = ora() - GIORNI_SENZA_REGISTRAZIONE * 86400000;
    return (await senzaRegistrazione.elenca('usi'))
      .filter(r => Date.parse(r.Ultimo) >= dal)
      .map(r => ({ nome: r.Nome || '', servizio: r.Servizio || '', ultimo: r.Ultimo || '', invii: Number(r.Invii) || 0 }))
      .sort((a, b) => b.ultimo.localeCompare(a.ultimo));
  }

  // --- Registro del gestionale ---------------------------------------------------
  async function registra(chi, azione, oggetto, dettaglio = '') {
    const adesso = ora();
    // Nello stesso millisecondo, la più nuova prima anche fra righe di questa
    // istanza (contatore che scende); fra istanze diverse decide il caso.
    sequenza = (sequenza + 1) % 1000000;
    const rk = `${String(MASSIMO_MS - adesso).padStart(13, '0')}-${String(999999 - sequenza).padStart(6, '0')}-${crypto.randomBytes(3).toString('hex')}`;
    await gestione.scrivi('registro', rk, {
      Quando: new Date(adesso).toISOString(), Chi: chi.firma || '', Dispositivo: chi.dispositivo || '', Azione: azione, Oggetto: oggetto, Dettaglio: String(dettaglio).slice(0, 500),
    });
  }

  async function leggiRegistro() {
    if (!gestione) return [];
    return (await gestione.elenca('registro', { quante: RIGHE_REGISTRO })).map(r => ({
      quando: r.Quando || '', chi: r.Chi || '', dispositivo: r.Dispositivo || '', azione: r.Azione || '', oggetto: r.Oggetto || '', dettaglio: r.Dettaglio || '',
    }));
  }

  return {
    scorta,
    abilitato,
    dispositivo,
    migra,
    contestoDi,
    verifica,
    perInvio,
    ultimoUso,
    soloRegistrati,
    impostaInterruttore,
    segnaSenzaRegistrazione,
    elencoSenzaRegistrazione,
    elencoPersone,
    destinatariSegnalazioni,
    supervisoriSegnalazioni,
    persona,
    salvaPersona,
    registra,
    leggiRegistro,
    dispositivi,
    // Gli inviti (dalla 0.58.0) stanno nella tabella della gestione.
    gestione,
  };
}
