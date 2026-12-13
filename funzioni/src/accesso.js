// La funzione dell'accesso (dalla 0.57.0, specifica identità §5 e §6).
//
//   POST /api/accesso   { token, azione, impronta, istante, nonce, parametri,
//                         firma, [chiavePubblica] }
//
// Le stesse tre serrature dello Stato fatture (chiave della funzione, codice
// nel corpo, firma del dispositivo), con la firma unica `llitalia-1`.
//
// Azioni di ogni dispositivo:
//   chiedi        la registrazione: nome di riconoscimento, tipo, idDispositivo;
//                 risponde col codice da far inquadrare
//   stato         chi è questo dispositivo: persona, moduli, ruoli, interruttore
// Azioni di chi amministra (il gestionale):
//   elenco        richieste, dispositivi da assegnare, persone coi dispositivi,
//                 revocati, interruttore, chi usa l'app senza registrazione
//   abilita       { dispositivo, codice, persona }
//   assegna       { dispositivo, persona }  (anche «riassegna»)
//   rinomina      { dispositivo, nome }
//   revoca        { dispositivo }
//   persona       { id?, nome, ufficio, tipo, moduli, ruoli, attiva }
//   interruttore  { acceso }
//   registro      le ultime modifiche
//   invita        { persona }   un invito usa e getta, 15 minuti (dalla 0.58.0)
//   annullaInvito { invito }    l'id dell'invito (la sua impronta)
// Azione di un dispositivo nuovo, con la sua chiave come `chiedi` (dalla 0.58.0):
//   accetta       { invito, nome, tipo, idDispositivo }: abilitato subito a
//                 nome della persona dell'invito
// Ogni modifica del gestionale va nel registro, con chi e quando (§6).
//
// L'invito (aggiunta alla consegna 0.58.0). Il segreto viaggia nell'hash del
// link (`#/invito?…`), che il browser non manda a nessun server, e arriva qui
// solo nel corpo firmato di `accetta`. In tabella c'è soltanto la sua impronta
// (SHA-256), con persona, scadenza, chi l'ha creato e, a parte, l'uso. L'uso si
// segna con un inserimento che riesce una volta sola: due richieste insieme
// con lo stesso invito non passano tutte e due.
//
// Il riscatto senza la chiave comune (dalla 0.66.0, correzione degli accessi
// decisa da Francesco il 12/12/2026). Fino alla 0.65.x il link dell'invito
// portava la chiave delle funzioni e il codice di accesso, uguali per tutti:
// un link o un QR inoltrato o fotografato li consegnava a chiunque. Dalla
// 0.66.0 il link porta solo il segreto dell'invito, l'indirizzo delle funzioni
// e il nome; il dispositivo invitato chiama `riscatta` (funzione
// `accesso-invito`, senza chiave della funzione: il segreto dell'invito è la
// sola serratura) e chiave e codice li riceve qui, nella risposta di un
// riscatto riuscito: richiesta firmata, invito valido, non usato, non scaduto.
// `accetta` dalla funzione `accesso` (chiave e codice) resta, per le app di
// prima. La chiave la legge la funzione dall'impostazione INVITO_CHIAVE_FUNZIONI
// (`collegamento.chiave`): senza, il riscatto risponde 503 prima di consumare
// l'invito.
//
// La ripresa del collegamento (dalla 0.66.2, decisione di Francesco del
// 13/12/2026). Chiave delle funzioni e codice si devono poter CAMBIARE senza
// reinvitare i telefoni. Dopo il cambio la chiave vecchia del telefono è
// rifiutata da Azure prima di arrivare al codice: per questo la ripresa sta qui,
// nella funzione `accesso-invito` senza chiave, con l'azione `rinnova`. La
// richiesta è firmata dal dispositivo (`llitalia-1`, nonce, finestra); il
// dispositivo deve essere abilitato, con una persona attiva. Risponde
// `collegamento: { chiave, token }` presi da INVITO_CHIAVE_FUNZIONI e
// TOKEN_SEGNALAZIONI. Un dispositivo sconosciuto, revocato, in attesa o senza
// persona attiva riceve lo stesso rifiuto, `rinnovo_rifiutato`, senza il
// perché. Stesso tetto di richieste al minuto del riscatto (contatore comune) e
// stesso registro, senza segreti.
//
// I dati tecnici del dispositivo (dalla 0.66.2): alla registrazione (`chiedi`,
// `accetta`) e al `rinnova` l'app manda `ambiente: { sistema, browser,
// dallaHome }`, soli dati tecnici del browser. Si salvano nella riga del
// dispositivo (colonne Sistema, Browser, DallaHome, AmbienteIl), validati e
// corti; un valore che non torna si scarta senza rifiutare la richiesta.
import crypto from 'node:crypto';
import { tokenValido } from './regole.js';
import {
  nuovoCodice, firmaDi, idPersonaDa, MODULI, RUOLI, TIPI_PERSONA, TIPI_DISPOSITIVO, ID_DISPOSITIVO, IMPRONTA, CODICE, ID_PERSONA,
} from './identita.js';
import {
  livelliNonValidi, livelliDaRuoli, caselleDaRuoli, ruoliDaLivelli, cosaCambia, CASELLE, LIVELLI_DEL_MODULO,
} from './livelli.js';

export const AZIONI_ACCESSO = ['chiedi', 'stato', 'elenco', 'abilita', 'assegna', 'rinomina', 'revoca', 'persona', 'conferma', 'interruttore', 'registro', 'invita', 'annullaInvito', 'accetta'];
const DI_CHI_AMMINISTRA = ['elenco', 'abilita', 'assegna', 'rinomina', 'revoca', 'persona', 'conferma', 'interruttore', 'registro', 'invita', 'annullaInvito'];
export const SCADENZA_INVITO_MS = 15 * 60 * 1000;
// Quanto indietro si leggono le tabelle degli inviti (0.59.0, consegna punto 4).
export const LETTURA_INVITI_MS = 30 * 24 * 60 * 60 * 1000;
const INVITO = /^[A-Za-z0-9_-]{43}$/;
const improntaInvito = segreto => crypto.createHash('sha256').update(String(segreto), 'utf8').digest('base64url');
const NOME_DISPOSITIVO = /^[^\u0000-\u001f<>]{3,40}$/;
const NOME_PERSONA = /^[^\u0000-\u001f<>(),]{2,40}$/;
const UFFICIO = /^[^\u0000-\u001f<>(),]{0,30}$/;

const risposta = (stato, corpo) => ({ stato, corpo });

// --- I dati tecnici del dispositivo (dalla 0.66.2) ------------------------------
// Sistema e browser: lettere, cifre, spazio e . _ ( ) - , da 1 a 30 caratteri
// (es. «Android 14», «iOS 17.4», «Chrome 131»). Niente modello né identificativi.
export const AMBIENTE_TESTO = /^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,29}$/;
export function ambienteDa(a, adessoIso = new Date().toISOString()) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return {};
  const campi = {};
  const sistema = typeof a.sistema === 'string' ? a.sistema.trim() : '';
  const browser = typeof a.browser === 'string' ? a.browser.trim() : '';
  if (AMBIENTE_TESTO.test(sistema)) campi.Sistema = sistema;
  if (AMBIENTE_TESTO.test(browser)) campi.Browser = browser;
  if (typeof a.dallaHome === 'boolean') campi.DallaHome = a.dallaHome;
  if (Object.keys(campi).length) campi.AmbienteIl = adessoIso;
  return campi;
}

// Le azioni della funzione senza chiave: il riscatto e la ripresa.
export const AZIONI_SENZA_CHIAVE = ['accetta', 'rinnova'];
// I rifiuti della firma che, nella ripresa, non si raccontano: chi non è un
// dispositivo registrato non sa se esiste, se è revocato o in attesa.
const RIFIUTI_NASCOSTI_RINNOVO = ['telefono_sconosciuto', 'firma_non_valida', 'chiave_non_valida'];
const rifiutoRinnovo = () => risposta(403, { esito: 'rinnovo_rifiutato' });

// Il riscatto è senza chiave della funzione: chiunque lo raggiunge. Prima di
// leggere una tabella si contano le richieste dell'ultimo minuto, per istanza;
// oltre il tetto si risponde 429 senza toccare niente. Un invito vero si
// riscatta una volta: il tetto non lo sente nessuno, e il segreto (32 byte
// casuali) non si indovina a tentativi.
export const RISCATTI_AL_MINUTO = 20;
// Una risposta di riscatto andata persa (rete caduta dopo l'«ok»): lo stesso
// dispositivo con lo stesso invito riceve di nuovo chiave e codice, SENZA
// limite di tempo (rilettura della 0.66.0, punto 3). Con un limite, un telefono
// che riprova dopo resterebbe registrato ma senza collegamento, con «riprova»
// all'infinito. Il rischio non cresce: «lo stesso dispositivo» è l'impronta
// della chiave di firma che ha usato l'invito (riga `inviti-usati`), e la
// richiesta deve essere firmata da quella chiave; serve inoltre che sia ancora
// registrato (`gia_abilitato`), quindi un dispositivo revocato non li riceve
// più. Chiave e codice sono quelli che quel dispositivo ha già diritto di
// avere. Un altro dispositivo, anche con il link, non li riceve mai.

export function creaAccesso({
  identita, token, ora = () => Date.now(), registra: registraLog = () => {}, collegamento = { chiave: '' },
}) {
  const adessoIso = () => new Date(ora()).toISOString();
  const riscatti = [];

  const vistaDispositivo = (r, persone = new Map()) => ({
    dispositivo: r.impronta,
    nome: r.Nome || '',
    tipo: TIPI_DISPOSITIVO.includes(r.Tipo) ? r.Tipo : '',
    persona: r.Persona || '',
    personaFirma: persone.has(r.Persona) ? firmaDi(persone.get(r.Persona)) : '',
    richiesta: r.Richiesta || '',
    abilitato: r.Abilitato || '',
    revocato: r.Revocato || '',
    ultimoUso: r.UltimoUso || '',
    migrato: Boolean(r.Migrato),
    nomeDichiarato: r.NomeDichiarato || '',
    leggevaStatoFatture: Boolean(r.LeggevaStatoFatture),
    amministratore: identita.scorta.has(r.impronta),
    // I dati tecnici (dalla 0.66.2): riletti con la stessa regola della scrittura.
    sistema: AMBIENTE_TESTO.test(String(r.Sistema || '')) ? r.Sistema : '',
    browser: AMBIENTE_TESTO.test(String(r.Browser || '')) ? r.Browser : '',
    dallaHome: typeof r.DallaHome === 'boolean' ? r.DallaHome : null,
  });

  async function stato(c, riga) {
    return risposta(200, {
      esito: 'ok',
      partizione: riga.partizione,
      codice: riga.partizione === 'in-attesa' ? riga.Codice || '' : '',
      registrato: c.registrato,
      abilitato: c.abilitato,
      amministra: c.amministra,
      // `abilitato` (dalla grafica della 0.57.0): «registrato il …» in Impostazioni.
      dispositivo: { nome: riga.Nome || '', tipo: riga.Tipo || '', abilitato: riga.Abilitato || '' },
      persona: c.persona && c.registrato ? {
        id: c.persona.id, nome: c.persona.nome, ufficio: c.persona.ufficio, tipo: c.persona.tipo, firma: c.firma,
      } : null,
      moduli: c.moduli,
      ruoli: c.ruoli,
      livelli: c.livelli,
      caselle: c.caselle,
      supervisiona: c.supervisiona,
      statoFatture: c.statoFatture,
      // Dalla 0.60.0: la tessera dello Stato fatture si vede anche a chi valida.
      validaFatture: c.validaFatture,
      soloRegistrati: await identita.soloRegistrati(),
    });
  }

  async function chiedi(d, riga, spki, c) {
    const p = d.parametri || {};
    const nome = String(p.nome || '').trim();
    if (!NOME_DISPOSITIVO.test(nome)) return risposta(400, { esito: 'payload_incompleto', campo: 'nome' });
    if (!TIPI_DISPOSITIVO.includes(p.tipo)) return risposta(400, { esito: 'payload_incompleto', campo: 'tipo' });
    if (!ID_DISPOSITIVO.test(String(p.idDispositivo || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idDispositivo' });
    // Già registrato: niente da chiedere. Abilitato senza persona (veniva dallo
    // Stato fatture): la richiesta resta possibile, e il dispositivo continua a
    // leggere lo Stato fatture finché Francesco non lo assegna.
    if (c.registrato) return risposta(200, { esito: 'gia_abilitato', registrato: true });
    if (riga && riga.partizione === 'abilitati') {
      await identita.dispositivi.aggiorna('abilitati', riga.impronta, { Nome: nome, Tipo: p.tipo, IdDispositivo: p.idDispositivo, ...ambienteDa(p.ambiente, adessoIso()) });
      return risposta(200, { esito: 'gia_abilitato', registrato: false });
    }
    const codice = nuovoCodice();
    const campi = {
      ChiavePubblica: spki, IdDispositivo: p.idDispositivo, Nome: nome, Tipo: p.tipo, Codice: codice, Richiesta: adessoIso(), ...ambienteDa(p.ambiente, adessoIso()),
    };
    if (riga) await identita.dispositivi.sposta(riga, 'in-attesa', campi);
    else await identita.dispositivi.scrivi('in-attesa', d.impronta, campi);
    return risposta(200, { esito: 'in_attesa', codice });
  }

  // --- Il gestionale -------------------------------------------------------------
  async function leggiDispositivo(impronta) {
    if (!IMPRONTA.test(String(impronta || ''))) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'dispositivo' }) };
    const r = await identita.dispositivo(impronta);
    if (!r) return { rifiuto: risposta(404, { esito: 'telefono_sconosciuto' }) };
    return { riga: r };
  }

  async function leggiPersona(id) {
    if (!ID_PERSONA.test(String(id || ''))) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'persona' }) };
    const p = await identita.persona(id);
    if (!p) return { rifiuto: risposta(404, { esito: 'persona_sconosciuta' }) };
    if (!p.attiva) return { rifiuto: risposta(409, { esito: 'persona_disattivata' }) };
    return { persona: p };
  }

  // Un dispositivo che leggeva lo Stato fatture prima della 0.57.0 non smette
  // quando lo si assegna (§3, «Lo Stato fatture di chi è già abilitato non si
  // interrompe»): se la persona non ce l'ha acceso, si accende, e si scrive.
  async function conservaStatoFatture(riga, p, chi) {
    if (!riga.LeggevaStatoFatture || p.moduli.includes('stato-fatture')) return '';
    // Una persona non ancora convertita resta coi moduli e i ruoli di prima.
    await identita.salvaPersona(p.convertita
      ? { ...p, livelli: { ...p.livelli, 'stato-fatture': 'vede' }, scriviLivelli: true }
      : { ...p, moduli: [...p.moduliDiPrima, 'stato-fatture'], ruoli: p.ruoliDiPrima });
    await identita.registra(chi, 'modulo', firmaDi(p), `Stato fatture acceso: il dispositivo «${riga.Nome || riga.NomeDichiarato || ''}» lo leggeva già`);
    return 'stato-fatture';
  }

  async function elenco() {
    await identita.migra();
    const persone = await identita.elencoPersone();
    const perId = new Map(persone.map(p => [p.id, p]));
    const righe = await identita.dispositivi.elenca();
    // La riga più prudente per impronta (uno spostamento a metà lascia due righe).
    const prudenza = ['revocati', 'in-attesa', 'abilitati'];
    const unaPer = new Map();
    for (const r of righe) {
      const gia = unaPer.get(r.impronta);
      if (!gia || prudenza.indexOf(r.partizione) < prudenza.indexOf(gia.partizione)) unaPer.set(r.impronta, r);
    }
    const tutte = [...unaPer.values()];
    // Un amministratore di scorta rimasto in attesa vale abilitato.
    const posto = r => (identita.abilitato(r) ? 'abilitati' : r.partizione);
    const piuNuove = (a, b) => String(b.abilitato || b.richiesta).localeCompare(String(a.abilitato || a.richiesta));
    const abilitati = tutte.filter(r => posto(r) === 'abilitati');
    return risposta(200, {
      esito: 'ok',
      inAttesa: tutte.filter(r => posto(r) === 'in-attesa').map(r => vistaDispositivo(r, perId)).sort(piuNuove),
      daAssegnare: abilitati.filter(r => !perId.has(r.Persona)).map(r => vistaDispositivo(r, perId)).sort(piuNuove),
      revocati: tutte.filter(r => posto(r) === 'revocati').map(r => vistaDispositivo(r, perId)).sort(piuNuove),
      // «Cosa cambia coi livelli nuovi» (dalla 0.63.0): per chi non è ancora
      // stato salvato col gestionale nuovo, calcolato dai suoi Moduli e Ruoli veri.
      persone: persone.map(({ moduliDiPrima, ruoliDiPrima, ...p }) => ({
        ...p, firma: firmaDi(p),
        cosaCambia: p.convertita || !p.attiva ? [] : cosaCambia({ moduli: moduliDiPrima, ruoli: ruoliDiPrima, tipo: p.tipo }),
        dispositivi: abilitati.filter(r => r.Persona === p.id).map(r => vistaDispositivo(r, perId)).sort(piuNuove),
      })).sort((a, b) => a.firma.localeCompare(b.firma, 'it', { sensitivity: 'base' })),
      moduli: MODULI,
      ruoli: RUOLI,
      livelliDelModulo: LIVELLI_DEL_MODULO,
      caselle: CASELLE,
      soloRegistrati: await identita.soloRegistrati(),
      senzaRegistrazione: await identita.elencoSenzaRegistrazione(),
      // Gli inviti aperti (dalla 0.58.0): mai l'invito, solo il suo id.
      inviti: await invitiAperti(perId),
      // Il filtro delle fatture aspetta la colonna dell'area Fatture (§7).
      filtroFattureAttivo: false,
    });
  }

  async function abilita(p, chi) {
    const d = await leggiDispositivo(p.dispositivo);
    if (d.rifiuto) return d.rifiuto;
    const riga = d.riga;
    if (riga.partizione === 'abilitati') return risposta(200, { esito: 'gia_abilitato' });
    if (riga.partizione !== 'in-attesa') return risposta(409, { esito: 'non_in_attesa', partizione: riga.partizione });
    if (!CODICE.test(String(p.codice || '')) || p.codice !== riga.Codice) return risposta(409, { esito: 'codice_diverso' });
    const lp = await leggiPersona(p.persona);
    if (lp.rifiuto) return lp.rifiuto;
    await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: adessoIso(), AbilitatoDa: chi.impronta, Persona: lp.persona.id });
    await identita.registra(chi, 'abilita', riga.Nome || '', `a ${firmaDi(lp.persona)}`);
    const acceso = await conservaStatoFatture(riga, lp.persona, chi);
    return risposta(200, { esito: 'ok', nome: riga.Nome || '', persona: firmaDi(lp.persona), acceso });
  }

  async function assegna(p, chi) {
    const d = await leggiDispositivo(p.dispositivo);
    if (d.rifiuto) return d.rifiuto;
    if (!identita.abilitato(d.riga)) return risposta(409, { esito: 'non_abilitato' });
    const lp = await leggiPersona(p.persona);
    if (lp.rifiuto) return lp.rifiuto;
    // Chi amministra non toglie a sé stesso il dispositivo da cui lavora.
    if (d.riga.impronta === chi.impronta && !lp.persona.ruoli.includes('amministra') && !identita.scorta.has(chi.impronta)) {
      return risposta(409, { esito: 'non_su_se_stesso' });
    }
    await identita.dispositivi.aggiorna(d.riga.partizione, d.riga.impronta, { Persona: lp.persona.id });
    await identita.registra(chi, 'assegna', d.riga.Nome || d.riga.NomeDichiarato || '', `a ${firmaDi(lp.persona)}`);
    const acceso = await conservaStatoFatture(d.riga, lp.persona, chi);
    return risposta(200, { esito: 'ok', persona: firmaDi(lp.persona), acceso });
  }

  async function rinomina(p, chi) {
    const d = await leggiDispositivo(p.dispositivo);
    if (d.rifiuto) return d.rifiuto;
    const nome = String(p.nome || '').trim();
    if (!NOME_DISPOSITIVO.test(nome)) return risposta(400, { esito: 'payload_incompleto', campo: 'nome' });
    await identita.dispositivi.aggiorna(d.riga.partizione, d.riga.impronta, { Nome: nome });
    await identita.registra(chi, 'rinomina', d.riga.Nome || '', `ora «${nome}»`);
    return risposta(200, { esito: 'ok', nome });
  }

  async function revoca(p, chi) {
    const d = await leggiDispositivo(p.dispositivo);
    if (d.rifiuto) return d.rifiuto;
    if (identita.scorta.has(d.riga.impronta)) return risposta(409, { esito: 'amministratore_non_revocabile' });
    if (d.riga.impronta === chi.impronta) return risposta(409, { esito: 'non_su_se_stesso' });
    if (d.riga.partizione === 'revocati') return risposta(200, { esito: 'gia_revocato' });
    await identita.dispositivi.sposta(d.riga, 'revocati', { Revocato: adessoIso(), RevocatoDa: chi.impronta });
    await identita.registra(chi, 'revoca', d.riga.Nome || d.riga.NomeDichiarato || '', '');
    return risposta(200, { esito: 'ok', nome: d.riga.Nome || '' });
  }

  async function salvaPersona(p, chi, cChi) {
    const nome = String(p.nome || '').trim();
    const ufficio = String(p.ufficio || '').trim();
    if (!NOME_PERSONA.test(nome)) return risposta(400, { esito: 'payload_incompleto', campo: 'nome' });
    if (!UFFICIO.test(ufficio)) return risposta(400, { esito: 'payload_incompleto', campo: 'ufficio' });
    if (!TIPI_PERSONA.includes(p.tipo)) return risposta(400, { esito: 'payload_incompleto', campo: 'tipo' });
    // Dalla 0.63.0 il gestionale manda livelli e caselle (§9 B); le app di prima
    // mandano ancora moduli e ruoli, che si traducono in livelli con la stessa
    // tabella della conversione.
    let livelli;
    let caselle;
    // Chi manda i moduli o i ruoli parla come le app di prima, anche se nel corpo
    // ci sono i livelli letti dall'elenco: valgono i moduli e i ruoli.
    if (p.livelli !== undefined && p.moduli === undefined && p.ruoli === undefined) {
      const campo = livelliNonValidi(p.livelli, p.caselle);
      if (campo) return risposta(400, { esito: 'payload_incompleto', campo });
      livelli = { ...p.livelli };
      caselle = [...new Set(p.caselle)];
    } else {
      if (!Array.isArray(p.moduli) || p.moduli.some(m => !MODULI.includes(m))) return risposta(400, { esito: 'payload_incompleto', campo: 'moduli' });
      if (!Array.isArray(p.ruoli) || p.ruoli.some(r => !RUOLI.includes(r))) return risposta(400, { esito: 'payload_incompleto', campo: 'ruoli' });
      livelli = livelliDaRuoli({ moduli: p.moduli, ruoli: p.ruoli });
      caselle = caselleDaRuoli(p.ruoli);
    }
    if (p.filtroFatture) return risposta(409, { esito: 'filtro_non_attivo' });
    const { moduli, ruoli } = ruoliDaLivelli(livelli, caselle);
    const nuova = {
      nome, ufficio, tipo: p.tipo, moduli, ruoli, livelli, caselle, scriviLivelli: true, filtroFatture: '', attiva: p.attiva !== false,
    };
    const tutte = await identita.elencoPersone();
    let prima = null;
    if (p.id) {
      prima = tutte.find(x => x.id === p.id);
      if (!prima) return risposta(404, { esito: 'persona_sconosciuta' });
    }
    const id = prima ? prima.id : idPersonaDa(firmaDi(nuova));
    if (!ID_PERSONA.test(id)) return risposta(400, { esito: 'payload_incompleto', campo: 'nome' });
    // Due persone con lo stesso nome firmerebbero uguale: una sola.
    if (tutte.some(x => x.id !== id && firmaDi(x).toLowerCase() === firmaDi(nuova).toLowerCase())) return risposta(409, { esito: 'persona_doppia' });
    if (!prima && tutte.some(x => x.id === id)) return risposta(409, { esito: 'persona_doppia' });
    // Chi amministra non toglie a sé stesso il gestionale (né spegne sé stesso):
    // resterebbe fuori, e per rientrare servirebbe la scorta.
    if (prima && cChi.persona && cChi.persona.id === id && (!nuova.ruoli.includes('amministra') || !nuova.attiva) && !identita.scorta.has(chi.impronta)) {
      return risposta(409, { esito: 'non_su_se_stesso' });
    }
    await identita.salvaPersona({ ...nuova, id });
    // Disattivata: i suoi inviti aperti si annullano da soli (decisione di
    // Francesco del 07/12/2026), ognuno con la sua riga nel registro.
    if (prima && prima.attiva && !nuova.attiva) await annullaApertiDi(id, firmaDi(nuova), chi, 'persona disattivata');
    const cosa = !prima ? 'nuova persona'
      : [
        ...MODULI.filter(m => (prima.livelli[m] || '') !== (nuova.livelli[m] || '')).map(m => (nuova.livelli[m] ? `${m} ${nuova.livelli[m]}` : `${m} spento`)),
        ...CASELLE.filter(x => prima.caselle.includes(x) !== nuova.caselle.includes(x)).map(x => `${x} ${nuova.caselle.includes(x) ? 'sì' : 'no'}`),
        ...(!prima.convertita ? ['livelli nuovi'] : []),
        ...(prima.attiva !== nuova.attiva ? [nuova.attiva ? 'riattivata' : 'disattivata'] : []),
        ...(firmaDi(prima) !== firmaDi(nuova) ? [`era «${firmaDi(prima)}»`] : []),
        ...(prima.tipo !== nuova.tipo ? [`tipo ${nuova.tipo}`] : []),
      ].join(', ') || 'nessun cambiamento';
    await identita.registra(chi, prima ? 'persona' : 'aggiungi', firmaDi(nuova), cosa);
    const { scriviLivelli, ...vista } = nuova;
    void scriviLivelli;
    return risposta(200, { esito: 'ok', persona: { ...vista, id, convertita: true, firma: firmaDi(nuova) } });
  }

  // «Conferma» del riquadro «Cosa cambia coi livelli nuovi» (0.63.0, consegna
  // §10): scrive in `Livelli` i livelli che il server ha già ricavato dai
  // `Ruoli`, come un salvataggio dal gestionale senza cambiare nulla. Confermare
  // non dà né toglie accessi: i livelli e le caselle restano quelli letti. Una
  // persona già convertita non si tocca.
  async function confermaLivelli(p, chi) {
    const ids = Array.isArray(p.persone) ? [...new Set(p.persone)] : [];
    if (!ids.length || ids.some(id => !ID_PERSONA.test(String(id || '')))) return risposta(400, { esito: 'payload_incompleto', campo: 'persone' });
    const tutte = await identita.elencoPersone();
    const trovate = ids.map(id => tutte.find(x => x.id === id));
    if (trovate.some(x => !x)) return risposta(404, { esito: 'persona_sconosciuta' });
    const confermate = [];
    for (const prima of trovate) {
      if (prima.convertita) continue;
      const { moduliDiPrima, ruoliDiPrima, ...resto } = prima;
      void moduliDiPrima; void ruoliDiPrima;
      await identita.salvaPersona({ ...resto, livelli: { ...prima.livelli }, caselle: [...prima.caselle], scriviLivelli: true });
      await identita.registra(chi, 'persona', firmaDi(prima), 'livelli nuovi');
      confermate.push(prima.id);
    }
    return risposta(200, { esito: 'ok', confermate });
  }

  // --- Gli inviti (dalla 0.58.0) ------------------------------------------------
  async function invita(p, chi) {
    const lp = await leggiPersona(p.persona);
    if (lp.rifiuto) return lp.rifiuto;
    // Un invito aperto per persona (Designer, 19:44): quello di prima si annulla,
    // anche se l'ha creato un'altra scheda.
    await annullaApertiDi(lp.persona.id, firmaDi(lp.persona), chi, 'sostituito da uno nuovo');
    const segreto = crypto.randomBytes(32).toString('base64url');
    const id = improntaInvito(segreto);
    const scade = new Date(ora() + SCADENZA_INVITO_MS).toISOString();
    await identita.gestione.scrivi('inviti', id, { Persona: lp.persona.id, Scade: scade, Creato: adessoIso(), CreatoDa: chi.firma });
    await identita.registra(chi, 'invito creato', firmaDi(lp.persona), scade);
    return risposta(200, { esito: 'ok', invito: segreto, id, scade, persona: firmaDi(lp.persona) });
  }

  // Annulla gli inviti ancora aperti di una persona, con il motivo nel registro.
  async function annullaApertiDi(idPersona, firma, chi, motivo) {
    const { usati, inviti } = await invitiRecenti();
    for (const r of inviti) {
      if (r.Persona !== idPersona || r.Annullato || usati.has(r.rk) || !(Date.parse(r.Scade) > ora())) continue;
      await identita.gestione.scrivi('inviti', r.rk, { Persona: r.Persona, Scade: r.Scade, Creato: r.Creato, CreatoDa: r.CreatoDa, Annullato: adessoIso() });
      await identita.registra(chi, 'invito annullato', firma, motivo);
    }
  }

  async function annullaInvito(p, chi) {
    if (!INVITO.test(String(p.invito || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'invito' });
    const r = await identita.gestione.leggi('inviti', p.invito);
    if (!r) return risposta(404, { esito: 'invito_non_valido' });
    if (r.Annullato) return risposta(200, { esito: 'gia_annullato' });
    await identita.gestione.scrivi('inviti', p.invito, { Persona: r.Persona, Scade: r.Scade, Creato: r.Creato, CreatoDa: r.CreatoDa, Annullato: adessoIso() });
    const per = await identita.persona(r.Persona).catch(() => null);
    await identita.registra(chi, 'invito annullato', per ? firmaDi(per) : r.Persona, '');
    return risposta(200, { esito: 'ok' });
  }

  // Le tabelle degli inviti non si puliscono (non si cancella niente): dalla
  // 0.59.0 si leggono solo gli inviti con la scadenza negli ultimi 30 giorni e
  // gli usi dello stesso periodo (un uso viene prima della scadenza, al più di
  // 15 minuti: il margine lo copre). Gli aperti sono tutti dentro.
  async function invitiRecenti() {
    const da = new Date(ora() - LETTURA_INVITI_MS).toISOString();
    const daUsi = new Date(ora() - LETTURA_INVITI_MS - SCADENZA_INVITO_MS).toISOString();
    const usati = new Set((await identita.gestione.elenca('inviti-usati', { dal: { campo: 'Usato', da: daUsi } })).map(r => r.rk));
    const inviti = await identita.gestione.elenca('inviti', { dal: { campo: 'Scade', da } });
    return { usati, inviti };
  }

  async function invitiAperti(perId) {
    const adesso = ora();
    const { usati, inviti } = await invitiRecenti();
    return inviti
      .filter(r => !r.Annullato && !usati.has(r.rk) && Date.parse(r.Scade) > adesso)
      .map(r => ({ id: r.rk, persona: perId.has(r.Persona) ? firmaDi(perId.get(r.Persona)) : r.Persona, idPersona: r.Persona, scade: r.Scade }))
      .sort((a, b) => a.scade.localeCompare(b.scade));
  }

  async function accetta(d, riga, spki, c) {
    const p = d.parametri || {};
    if (!INVITO.test(String(p.invito || ''))) return risposta(400, { esito: 'invito_non_valido' });
    const nome = String(p.nome || '').trim();
    if (!NOME_DISPOSITIVO.test(nome)) return risposta(400, { esito: 'payload_incompleto', campo: 'nome' });
    if (!TIPI_DISPOSITIVO.includes(p.tipo)) return risposta(400, { esito: 'payload_incompleto', campo: 'tipo' });
    if (!ID_DISPOSITIVO.test(String(p.idDispositivo || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idDispositivo' });
    // Già registrato: l'invito non serve e non si consuma.
    if (c.registrato) return risposta(200, { esito: 'gia_abilitato', registrato: true, persona: c.firma });
    const id = improntaInvito(p.invito);
    const inv = await identita.gestione.leggi('inviti', id);
    if (!inv) return risposta(404, { esito: 'invito_non_valido' });
    // La persona dell'invito disattivata: lo si dice prima di «annullato»,
    // perché è la causa (la disattivazione annulla gli inviti aperti).
    const perInvito = ID_PERSONA.test(String(inv.Persona || '')) ? await identita.persona(inv.Persona) : null;
    if (perInvito && !perInvito.attiva) return risposta(409, { esito: 'invito_persona_disattivata' });
    if (inv.Annullato) return risposta(410, { esito: 'invito_annullato' });
    if (await identita.gestione.leggi('inviti-usati', id)) return risposta(409, { esito: 'invito_usato' });
    if (!(Date.parse(inv.Scade) > ora())) return risposta(410, { esito: 'invito_scaduto' });
    const lp = await leggiPersona(inv.Persona);
    if (lp.rifiuto) return lp.rifiuto;
    // L'uso si segna PRIMA di abilitare, con un inserimento: chi arriva secondo
    // trova la riga e si ferma qui.
    if (!(await identita.gestione.inserisci('inviti-usati', id, { Usato: adessoIso(), Dispositivo: d.impronta }))) {
      return risposta(409, { esito: 'invito_usato' });
    }
    const campi = {
      ChiavePubblica: spki, IdDispositivo: p.idDispositivo, Nome: nome, Tipo: p.tipo,
      Richiesta: adessoIso(), Abilitato: adessoIso(), AbilitatoDa: `invito ${inv.CreatoDa || ''}`.trim(), Persona: lp.persona.id,
      ...ambienteDa(p.ambiente, adessoIso()),
    };
    if (riga) await identita.dispositivi.sposta(riga, 'abilitati', campi);
    else await identita.dispositivi.scrivi('abilitati', d.impronta, campi);
    const chiUsa = { firma: firmaDi(lp.persona), dispositivo: nome };
    await identita.registra(chiUsa, 'invito usato', nome, `a ${firmaDi(lp.persona)}`);
    // Un dispositivo che leggeva lo Stato fatture non smette (§3), come in
    // abilita e assegna.
    const acceso = riga ? await conservaStatoFatture(riga, lp.persona, chiUsa) : '';
    return risposta(200, { esito: 'ok', nome, persona: firmaDi(lp.persona), acceso });
  }

  async function interruttore(p, chi) {
    if (typeof p.acceso !== 'boolean') return risposta(400, { esito: 'payload_incompleto', campo: 'acceso' });
    await identita.impostaInterruttore(p.acceso);
    await identita.registra(chi, 'interruttore', 'Solo dispositivi registrati', p.acceso ? 'acceso' : 'spento');
    return risposta(200, { esito: 'ok', soloRegistrati: p.acceso });
  }

  // Chiave e codice per il dispositivo appena registrato (0.66.0).
  const conCollegamento = r => ({ ...r, corpo: { ...r.corpo, collegamento: { chiave: collegamento.chiave, token } } });

  // La ripresa del collegamento (dalla 0.66.2): vedi il commento in testa.
  // Il dispositivo deve esistere, firmare con la sua chiave registrata, essere
  // abilitato e avere una persona attiva (`registrato`); ogni altro caso di
  // identità risponde `rinnovo_rifiutato`, uguale per tutti.
  async function rinnova(d, log) {
    if (!collegamento || !collegamento.chiave || !token) return risposta(503, { esito: 'riscatto_non_configurato' });
    const v = await identita.verifica(d, { log });
    if (v.rifiuto) return RIFIUTI_NASCOSTI_RINNOVO.includes(v.rifiuto.corpo.esito) ? rifiutoRinnovo() : v.rifiuto;
    const c = await identita.contestoDi(v.riga);
    if (!c.registrato || v.riga.partizione === 'revocati') return rifiutoRinnovo();
    const p = d.parametri && typeof d.parametri === 'object' ? d.parametri : {};
    // I dati tecnici e l'ultimo uso: una scrittura che non riesce non ferma la
    // ripresa (il telefono senza collegamento è il guasto peggiore).
    try {
      await identita.dispositivi.aggiorna(v.riga.partizione, v.riga.impronta, { ...ambienteDa(p.ambiente, adessoIso()), UltimoUso: adessoIso(), Rinnovato: adessoIso() });
    } catch (e) {
      log.registra('accesso_rinnova_riga', e);
    }
    return risposta(200, { esito: 'ok', collegamento: { chiave: collegamento.chiave, token } });
  }

  return {
    // --- La funzione senza chiave (dalla 0.66.0; `rinnova` dalla 0.66.2) -------
    // `accetta` (il riscatto di un invito) e `rinnova` (la ripresa del
    // collegamento). Niente codice nel corpo (il dispositivo non lo ha ancora, o
    // ha quello vecchio): le serrature sono la firma del dispositivo, il segreto
    // dell'invito o la registrazione, e il tetto di richieste al minuto, comune
    // alle due azioni. `chiamata.accesso` scrive nel log della funzione l'esito
    // di ogni tentativo, mai il segreto, la chiave o il codice.
    async riscatta(d, chiamata = {}) {
      const log = { registra: chiamata.registra || registraLog };
      const scrivi = chiamata.accesso || (() => {});
      const voce = d && typeof d === 'object' && d.azione === 'rinnova' ? 'rinnovo' : 'riscatto';
      const adesso = ora();
      while (riscatti.length && adesso - riscatti[0] > 60 * 1000) riscatti.shift();
      if (riscatti.length >= RISCATTI_AL_MINUTO) {
        scrivi(`${voce} troppi_tentativi`);
        return risposta(429, { esito: 'troppi_tentativi' });
      }
      riscatti.push(adesso);
      const esito = await (async () => {
        if (!d || typeof d !== 'object' || !AZIONI_SENZA_CHIAVE.includes(d.azione)) return risposta(400, { esito: 'payload_incompleto', campo: 'azione' });
        if (d.azione === 'rinnova') {
          try {
            return await rinnova(d, log);
          } catch (e) {
            log.registra('accesso_rinnova', e);
            return risposta(500, { esito: 'errore_gestione' });
          }
        }
        const p = d.parametri && typeof d.parametri === 'object' ? d.parametri : {};
        if (!INVITO.test(String(p.invito || ''))) return risposta(400, { esito: 'invito_non_valido' });
        // Senza chiave o codice nelle impostazioni il dispositivo resterebbe
        // registrato ma senza collegamento: ci si ferma PRIMA di consumare l'invito.
        if (!collegamento || !collegamento.chiave || !token) return risposta(503, { esito: 'riscatto_non_configurato' });
        const v = await identita.verifica(d, { nuovaChiave: true, log });
        if (v.rifiuto) return v.rifiuto;
        try {
          const c = await identita.contestoDi(v.riga);
          const r = await accetta(d, v.riga, v.spki, c);
          if (r.corpo.esito === 'ok') return conCollegamento(r);
          // Già registrato: chiave e codice di nuovo solo se è lo stesso
          // dispositivo che ha usato questo invito (risposta persa), in
          // qualunque momento: vedi il commento sotto RISCATTI_AL_MINUTO.
          if (r.corpo.esito === 'gia_abilitato') {
            const uso = await identita.gestione.leggi('inviti-usati', improntaInvito(p.invito));
            if (uso && uso.Dispositivo === d.impronta) return conCollegamento(r);
          }
          return r;
        } catch (e) {
          log.registra('accesso_riscatta', e);
          return risposta(500, { esito: 'errore_gestione' });
        }
      })();
      scrivi(`${voce} ${esito.corpo.esito}${esito.corpo.collegamento ? ' con collegamento' : ''} dispositivo ${String((d && d.impronta) || '').slice(0, 8)}`);
      return esito;
    },

    async gestisci(d, chiamata = {}) {
      const log = { registra: chiamata.registra || registraLog };
      if (!d || !tokenValido(token, d.token)) return risposta(401, { esito: 'token_non_valido' });
      if (!AZIONI_ACCESSO.includes(d.azione)) return risposta(400, { esito: 'payload_incompleto', campo: 'azione' });
      const v = await identita.verifica(d, { nuovaChiave: d.azione === 'chiedi' || d.azione === 'accetta', log });
      if (v.rifiuto) return v.rifiuto;
      try {
        const c = await identita.contestoDi(v.riga);
        if (d.azione === 'chiedi') return await chiedi(d, v.riga, v.spki, c);
        if (d.azione === 'accetta') return await accetta(d, v.riga, v.spki, c);
        if (d.azione === 'stato') {
          if (c.abilitato) await identita.ultimoUso(v.riga, log);
          return await stato(c, v.riga);
        }
        if (DI_CHI_AMMINISTRA.includes(d.azione) && !c.amministra) return risposta(403, { esito: 'non_amministratore' });
        const p = d.parametri || {};
        const chi = { impronta: d.impronta, firma: c.firma || 'amministratore di scorta', dispositivo: v.riga.Nome || '' };
        switch (d.azione) {
          case 'elenco': return await elenco();
          case 'abilita': return await abilita(p, chi);
          case 'assegna': return await assegna(p, chi);
          case 'rinomina': return await rinomina(p, chi);
          case 'revoca': return await revoca(p, chi);
          case 'persona': return await salvaPersona(p, chi, c);
          case 'conferma': return await confermaLivelli(p, chi);
          case 'interruttore': return await interruttore(p, chi);
          case 'invita': return await invita(p, chi);
          case 'annullaInvito': return await annullaInvito(p, chi);
          default: return risposta(200, { esito: 'ok', registro: await identita.leggiRegistro() });
        }
      } catch (e) {
        log.registra(`accesso_${d.azione}`, e);
        return risposta(500, { esito: 'errore_gestione' });
      }
    },
  };
}
