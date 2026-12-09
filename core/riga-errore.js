// La riga in errore della scheda «Oggi» (Bolle e Foto), dalla 0.62.0.
//
// Testi decisi dal Designer il 09/12/2026 alle 01:41 (passaggio
// AppRitornoTestiErroreInvioEF60620DaGrafica…): una frase per ogni causa che
// chi usa l'app distingue, nella forma «cosa è successo: cosa succede o cosa
// fai»; niente codici, «server» o «HTTP» sullo schermo. Il motivo tecnico
// preciso resta nel record (`ultimoErrore`, con `erroreCaso` ed
// `erroreStato`), da dove lo leggono il registro tecnico e Informazioni.
//
// Il caso si riconosce dall'esito del ponte (`erroreCaso`) e, per gli errori
// che non ne hanno uno, dal messaggio tecnico che il codice di invio lancia
// (modules/*/invio.js, modules/foto/caricamento.js, core/ponte.js,
// core/coda-invio.js). Il collaudo 57 costruisce ogni messaggio con le stesse
// funzioni che lo lanciano e controlla che abbia la sua frase: un caso nuovo
// senza la sua frase lo fa fallire.


const ORA_MS = 60 * 60 * 1000;

// I comandi della riga: «Riprova» dove riprovare può servire, «Apri le
// impostazioni» dove la correzione sta lì, niente dove dal telefono non si
// corregge.
export const COMANDI_RIGA = { riprova: 'riprova', impostazioni: 'impostazioni', nessuno: '' };

const nomeModulo = { bolle: 'Bolle', foto: 'Foto cantiere' };
const cosaPlurale = { bolle: 'bolle', foto: 'foto' };

// Le frasi per gruppo di casi (numerati come nell'elenco dei 27 casi).
export const FRASI_RIGA = {
  rete: () => 'Nessuna rete: riparte da sola.',                                         // A1
  nessunaRisposta: () => 'Nessuna risposta: riparte da sola.',                          // A2
  nonParteDaUnOra: () => 'Non parte da un’ora: avvisa Francesco.',                      // A2 quando dura
  scaduto: minuti => `Nessuna risposta in ${minuti} ${minuti === 1 ? 'minuto' : 'minuti'}: riparte da sola.`, // A3
  nonCollegato: modulo => `${nomeModulo[modulo]} non è collegato: apri le impostazioni.`, // B1
  nonAutorizzato: dispositivo => `${dispositivo === 'PC' ? 'PC' : 'Telefono'} non autorizzato: chiedi a Francesco il QR per collegarlo.`, // B2, D2
  oraSbagliata: dispositivo => `L’ora del ${dispositivo} è sbagliata: correggila e riparte.`, // B3
  nonRegistrato: dispositivo => `${dispositivo === 'PC' ? 'PC' : 'Telefono'} non registrato: registralo dalle impostazioni.`, // B4
  registrazioneNonValida: dispositivo => `Registrazione non valida: registra di nuovo il ${dispositivo} dalle impostazioni.`, // B5
  spente: modulo => `Le ${cosaPlurale[modulo]} sono spente per te: chiedi a Francesco.`, // B6
  nonFirma: (modulo, dispositivo) => `Da questo ${dispositivo} non puoi inviare ${cosaPlurale[modulo]}: chiedi a Francesco.`, // B7
  servizioNonRisponde: () => 'Il servizio non risponde: riparte da sola.',             // C1, C2, E2–E4 se 5xx
  nonAccettataRiparte: () => 'Il servizio non l’ha accettata: riparte da sola.',        // C3
  nonRiconosciuto: dispositivo => `${dispositivo === 'PC' ? 'PC' : 'Telefono'} non riconosciuto: riparte da sola.`, // C4
  nonAccettata: () => 'Non accettata: avvisa Francesco.',                               // D1, D5, E2–E4 se non 5xx
  troppoGrande: () => 'File troppo grande per l’invio: avvisa Francesco.',              // D3, E1
  nonConfigurato: () => 'Invio non configurato: avvisa Francesco.',                     // D4
  illeggibile: () => 'Foto illeggibile: rifalla.',                                      // F1
};

// Gli esiti del ponte (core/ponte.js, FRASI_PONTE) e il loro gruppo.
export const GRUPPO_DEL_CASO = {
  token_non_valido: 'nonAutorizzato',
  istante_fuori_finestra: 'oraSbagliata',
  solo_registrati: 'nonRegistrato',
  chiave_non_valida: 'registrazioneNonValida',
  modulo_spento: 'spente',
  senza_firma: 'nonFirma',
  flow_non_raggiungibile: 'servizioNonRisponde',
  flow_scaduto: 'servizioNonRisponde',
  errore_identita: 'nonAccettataRiparte',
  errore_nonce: 'nonAccettataRiparte',
  errore_telefoni: 'nonAccettataRiparte',
  firma_non_valida: 'nonAccettataRiparte',
  nonce_ripetuto: 'nonAccettataRiparte',
  dispositivo_non_registrato: 'nonRiconosciuto',
  telefono_sconosciuto: 'nonRiconosciuto',
  payload_incompleto: 'nonConfigurato',
  ponte_non_configurato: 'nonConfigurato',
  funzione_assente: 'nonConfigurato',
  chiave_funzione_rifiutata: 'nonConfigurato',
  errore_avvio: 'nonConfigurato',
  flow_rifiuta_token: 'nonConfigurato',
  flow_non_trovato: 'nonConfigurato',
};

const COMANDO_DEL_GRUPPO = {
  rete: 'riprova', nessunaRisposta: 'riprova', nonParteDaUnOra: '', scaduto: 'riprova',
  nonCollegato: 'impostazioni', nonAutorizzato: '', oraSbagliata: '', nonRegistrato: 'impostazioni',
  registrazioneNonValida: 'impostazioni', spente: '', nonFirma: '',
  servizioNonRisponde: 'riprova', nonAccettataRiparte: 'riprova', nonRiconosciuto: 'riprova',
  nonAccettata: '', troppoGrande: '', nonConfigurato: '',
  // F1: il testo deciso chiede «Correggi»; sulle righe in errore «Correggi»
  // non c'è ancora (rifare la foto da lì è un flusso nuovo, nella 0.63.0).
  illeggibile: '',
};

// Il gruppo da uno stato della risposta del flow.
function gruppoDaStato(stato) {
  if (stato >= 500) return 'servizioNonRisponde';
  if (stato === 401 || stato === 403) return 'nonAutorizzato';
  if (stato === 413) return 'troppoGrande';
  return 'nonAccettata';
}

// Il gruppo di un record in errore, e l'eventuale numero che la frase usa.
export function gruppoErrore(record, ora = Date.now()) {
  const caso = record.erroreCaso || '';
  if (caso && GRUPPO_DEL_CASO[caso]) return { gruppo: GRUPPO_DEL_CASO[caso] };
  const m = String(record.ultimoErrore || '');
  if (m === 'Rete non disponibile') return { gruppo: 'rete' };
  if (/^Invio bloccato: nessuna risposta/.test(m)) {
    const dal = Number.isFinite(record.accodatoIl) ? record.accodatoIl : record.creatoIl;
    return { gruppo: Number.isFinite(dal) && ora - dal >= ORA_MS ? 'nonParteDaUnOra' : 'nessunaRisposta' };
  }
  const scad = /^Invio interrotto: nessuna risposta dopo (\d+) (minut|second)/.exec(m);
  if (scad) return { gruppo: 'scaduto', minuti: scad[2] === 'minut' ? Number(scad[1]) : 1 };
  if (/^Endpoint non configurato/.test(m)) return { gruppo: 'nonCollegato' };
  if (/caricamento a blocchi/.test(m)) return { gruppo: 'troppoGrande' };
  if (m === 'Lettura della foto non riuscita') return { gruppo: 'illeggibile' };
  const stato = Number(record.erroreStato) || Number((/^(?:Errore del server|Il flow non ha preparato il caricamento|Blocco rifiutato dal server|Byte caricati, ma il flow non ha scritto i dati): (\d{3})/.exec(m) || [])[1]);
  if (stato) return { gruppo: gruppoDaStato(stato) };
  return { gruppo: 'nonAccettata', sconosciuto: true };
}

// Frase e comando della riga. `modulo`: 'bolle' o 'foto'; `daPc`: l'invio
// parte da un PC (R8: «telefono» diventa «PC»).
export function rigaErrore(record, { modulo, daPc = false, ora = Date.now() } = {}) {
  const dispositivo = daPc ? 'PC' : 'telefono';
  const { gruppo, minuti, sconosciuto } = gruppoErrore(record, ora);
  const f = FRASI_RIGA[gruppo];
  const frase = gruppo === 'scaduto' ? f(minuti)
    : gruppo === 'nonCollegato' || gruppo === 'spente' ? f(modulo)
      : gruppo === 'nonFirma' ? f(modulo, dispositivo)
        : f(dispositivo);
  return { gruppo, frase, comando: COMANDO_DEL_GRUPPO[gruppo], sconosciuto: Boolean(sconosciuto) };
}

