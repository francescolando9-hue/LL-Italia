// Il gestionale delle persone e dei dispositivi (dalla 0.57.0, specifica
// identità §6): solo per chi amministra; assorbe «Telefoni abilitati» dello
// Stato fatture.
//
// Grafica e testi: ritorno del Designer del 07/12/2026 16:27 (§1C, §1D e i
// testi definitivi §7a), con le sei scelte approvate da Francesco: persone da PC
// in due colonne (elenco e persona aperta), «Fatture visibili» tolto finché il
// filtro non c'è, «Inquadra un dispositivo» sempre pieno, i servizi in fondo,
// «Solo dispositivi registrati» a due tasti con conferma per accenderlo.
//
// Ogni modifica va alla funzione `accesso` (core/accesso.js), che la scrive nel
// registro con chi e quando. Qui solo la vista: niente copie dei dati fuori
// dalla pagina.
import { scappaHtml } from './impostazioni.js';
import { daPc } from './schermo.js';
import { partiAmbiente } from './ambiente.js';
import { nascondiTecnico, FRASE_ELENCO_NON_AGGIORNATO } from './tecnico.js';
import { amministra, chiamaAccesso, fraseAccesso, aggiornaAccesso, FRASI_ACCESSO, FRASI_BREVI, tecnicoAccesso } from './accesso.js';
import { assicuraStileIdentita, SPUNTA, PREFISSO_QR } from './registrazione.js';
import {
  linkInvito, ricordaInvito, segretoDi, dimenticaInviti, disegnaQrInvito,
} from './invito.js';

const PREFISSO_QR_STATO_FATTURE = 'LLISF1';
const ALFABETO_CODICE = 'ACDEFGHJKMNPQRSTUVWXYZ2345679';
const CODICE_VALIDO = new RegExp(`^[${ALFABETO_CODICE}]{6}$`);
const SECONDO_TOCCO_MS = 5000;
export const FRASE_NOME_MANCANTE = 'Scrivi il nome.';
const SALVATO_MS = 3000;
// Con un invito aperto da qui, il gestionale rilegge l'elenco ogni 10 secondi:
// usato, il riquadro sparisce e il dispositivo nuovo compare (Designer, 19:44).
const RILETTURA_INVITO_MS = 10000;
// Testi proposti qui e mandati al Designer (non nel suo passaggio).
const FRASE_QR_ALTROVE = 'Il QR si vede solo nella finestra che ha creato l\'invito.';
const FRASE_COPIA_NO = 'Copia non riuscita: fai inquadrare il QR.';
const DURATA_INVITO_MS = 15 * 60 * 1000;
// «[Nome], ecco l'invito all'app LL Italia. Aprilo dal telefono entro le [hh:mm] di oggi: [link]» (n. 69).
// Per una persona il nome è il primo; per un uso condiviso, la firma intera.
const messaggioInvito = (p, inv, link) => `${p.tipo === 'servizio' ? p.firma : String(p.nome || p.firma).split(' ')[0]}, ecco l'invito all'app LL Italia. Aprilo dal telefono entro le ${ora(new Date(inv.scade))} di oggi: ${link}`;

// Nomi a video, nell'ordine del Designer.
export const ETICHETTE_MODULI = { bolle: 'Bolle', foto: 'Foto cantiere', segnalazioni: 'Segnalazioni', 'stato-fatture': 'Stato fatture', 'validazione-fatture': 'Validazione fatture', magazzino: 'Magazzino', sal: 'SAL', decisioni: 'Decisioni', 'giro-fatture': 'Giro fatture', 'da-pagare': 'Da pagare' };
const CORTI_MODULI = { bolle: 'Bolle', foto: 'Foto', segnalazioni: 'Segnalazioni', 'stato-fatture': 'Stato fatture', 'validazione-fatture': 'Validazione', magazzino: 'Magazzino', sal: 'SAL', decisioni: 'Decisioni', 'giro-fatture': 'Giro fatture', 'da-pagare': 'Da pagare' };

// --- Permessi per modulo e livello (dalla 0.63.0, consegna §9 B) ---------------
// Schema e conversione approvati da Francesco il 09/12/2026 («Sì, approvo», con
// le scelte 2 e 4). I livelli si sommano. Quali livelli ha ogni modulo lo dice
// il server (`livelliDelModulo` dell'elenco); questa copia serve solo se manca.
// Testi provvisori, dalla tabella del §2: vanno al Designer per la rilettura.
export const LIVELLI_DEL_MODULO = {
  bolle: ['lavora'], foto: ['lavora'], segnalazioni: ['vede', 'lavora', 'supervisiona'], 'stato-fatture': ['vede'],
  'validazione-fatture': ['lavora', 'supervisiona'], magazzino: ['vede'], sal: ['lavora', 'supervisiona'], decisioni: ['lavora'],
  // Dalla 0.71.0 (Francesco, 17/12/2026): il giro delle fatture e «Da pagare».
  'giro-fatture': ['lavora', 'supervisiona'], 'da-pagare': ['vede'],
};
export const ETICHETTE_LIVELLI = { vede: 'Vede', lavora: 'Lavora', supervisiona: 'Supervisiona' };
// Una riga per modulo e livello: che cosa permette, comprese le cose dei livelli sotto.
export const SPIEGAZIONI_LIVELLI = {
  bolle: { lavora: 'Invia le bolle a suo nome.' },
  foto: { lavora: 'Invia le foto a suo nome.' },
  segnalazioni: {
    vede: 'Riceve e passa le segnalazioni, con note e data prevista.',
    lavora: 'Tutto quello di «Vede»; in più apre segnalazioni e cambia la data dei to do.',
    supervisiona: 'Tutto quello di «Lavora»; in più chiude e riapre le segnalazioni.',
  },
  'stato-fatture': { vede: 'Cerca e legge tutte le fatture.' },
  'validazione-fatture': {
    lavora: 'Valida le fatture che riceve.',
    supervisiona: 'Tutto quello di «Lavora»; in più gira le fatture e vede le validazioni di tutti.',
  },
  magazzino: { vede: 'Legge ordini, bolle e carichi.' },
  sal: {
    lavora: 'Valida i conteggi del SAL che riceve.',
    supervisiona: 'Tutto quello di «Lavora»; in più vede tutti i conteggi, li gira e chiede la bozza del SAL.',
  },
  decisioni: { lavora: 'Legge le decisioni che aspettano la sua risposta e risponde dall\'app.' },
  'giro-fatture': {
    lavora: 'Codifica le fatture del giro: commessa, fase, attività e lavorazione.',
    supervisiona: 'Tutto quello di «Lavora»; in più autorizza le fatture, chiude il giro e ne chiede uno straordinario.',
  },
  'da-pagare': { vede: 'Legge le fatture autorizzate da pagare e riceve l\'avviso alla chiusura del giro.' },
};
export const ETICHETTE_CASELLE = { todo: 'Riceve i to do', amministra: 'Amministra l\'app' };
export const SPIEGAZIONI_CASELLE = {
  todo: 'Un to do per ogni segnalazione che tocca a questa persona.',
  amministra: 'Gestisce persone, dispositivi e inviti.',
};
const RANGO_LIVELLO = { vede: 1, lavora: 2, supervisiona: 3 };
// «Può: …» detto coi livelli: un verbo per modulo acceso.
const VERBI_LIVELLI = {
  bolle: { lavora: 'inviare bolle a suo nome' },
  foto: { lavora: 'inviare foto a suo nome' },
  segnalazioni: { vede: 'ricevere e passare segnalazioni', lavora: 'aprire, ricevere e passare segnalazioni', supervisiona: 'aprire, ricevere, passare, chiudere e riaprire segnalazioni' },
  'stato-fatture': { vede: 'cercare le fatture' },
  'validazione-fatture': { lavora: 'validare le fatture che riceve', supervisiona: 'girare e validare le fatture' },
  magazzino: { vede: 'leggere il magazzino' },
  sal: { lavora: 'validare i conteggi del SAL che riceve', supervisiona: 'girare e validare i conteggi del SAL' },
  decisioni: { lavora: 'rispondere alle decisioni che aspettano la sua risposta' },
  'giro-fatture': { lavora: 'codificare le fatture del giro', supervisiona: 'codificare e autorizzare le fatture del giro' },
  'da-pagare': { vede: 'leggere le fatture da pagare' },
};
// I livelli di una persona come li manda il server; per una riga senza livelli
// (un elenco di prima), ricavati dai moduli e dai ruoli con la stessa tabella
// della conversione (funzioni/src/livelli.js, livelliDaRuoli).
export function livelliDi(p) {
  if (p && p.livelli && typeof p.livelli === 'object' && !Array.isArray(p.livelli)) return p.livelli;
  const moduli = (p && p.moduli) || [];
  const ruoli = (p && p.ruoli) || [];
  const ha = m => moduli.includes(m);
  const amm = ruoli.includes('amministra');
  const l = {};
  if (ha('bolle') && ruoli.includes('firma')) l.bolle = 'lavora';
  if (ha('foto') && ruoli.includes('firma')) l.foto = 'lavora';
  if (ha('segnalazioni')) l.segnalazioni = ruoli.includes('coordina') || amm ? 'supervisiona' : ruoli.includes('apre') ? 'lavora' : 'vede';
  if (ha('stato-fatture')) l['stato-fatture'] = 'vede';
  if (amm) l['validazione-fatture'] = 'supervisiona'; else if (ha('validazione-fatture')) l['validazione-fatture'] = 'lavora';
  if (ha('magazzino')) l.magazzino = 'vede';
  if (amm) l.sal = 'supervisiona'; else if (ha('sal')) l.sal = 'lavora';
  if (ha('decisioni')) l.decisioni = 'lavora';
  if (ha('giro-fatture')) l['giro-fatture'] = 'lavora';
  if (ha('da-pagare')) l['da-pagare'] = 'vede';
  return l;
}
export const caselleDi = p => (p && Array.isArray(p.caselle) ? p.caselle : ((p && p.ruoli) || []).filter(r => r in ETICHETTE_CASELLE));
export const rangoLivello = v => RANGO_LIVELLO[v] || 0;
export const ETICHETTE_RUOLI = {
  firma: 'Firma bolle e foto', apre: 'Apre segnalazioni', riceve: 'Riceve segnalazioni', coordina: 'Coordina (riapre)', todo: 'Riceve i to do', amministra: 'Amministra',
};
const FRASE_RETE = 'Non salvato: serve la connessione. Riprova.';
// GE6 (testi decisi, 08/12/2026 23:38): il legame fra moduli e ruoli detto a
// parole. «Può: …» elenca ciò che i ruoli accesi permettono davvero, cioè con
// il loro modulo acceso; un ruolo grigio dice quale modulo gli serve.
// Testi del Designer (09/12/2026 08:24): «Può: inviare bolle e foto a suo nome ·
// aprire e ricevere segnalazioni · riaprire segnalazioni · ricevere i to do ·
// amministrare l'app». «Firmare» è una parola tecnica.
const VERBI_RUOLI = {
  firma: 'inviare bolle e foto a suo nome', apre: 'aprire', riceve: 'ricevere', coordina: 'riaprire segnalazioni', todo: 'ricevere i to do', amministra: 'amministrare l\'app',
};
// Fino alla 0.62.0 «Può: …» si ricavava dai ruoli (VERBI_RUOLI, sotto, resta per
// le righe del registro). Dalla 0.63.0 si ricava dai livelli: un verbo per
// modulo, poi le caselle «ricevere i to do» e «amministrare l'app».
export function frasePuo(p) {
  // Una persona disattivata non può niente (revisione C, 6).
  if (p.attiva === false) return '';
  const l = livelliDi(p);
  // Designer, 09/12/2026 19:05: con Bolle e Foto tutte e due accese, una voce sola.
  const insieme = l.bolle === 'lavora' && l.foto === 'lavora';
  const parti = Object.keys(VERBI_LIVELLI).filter(m => l[m] && VERBI_LIVELLI[m][l[m]] && !(insieme && m === 'foto'))
    .map(m => (insieme && m === 'bolle' ? 'inviare bolle e foto a suo nome' : VERBI_LIVELLI[m][l[m]]));
  const c = caselleDi(p);
  if (c.includes('todo') && l.segnalazioni) parti.push(VERBI_RUOLI.todo);
  if (c.includes('amministra')) parti.push(VERBI_RUOLI.amministra);
  return parti.length ? `Può: ${parti.join(' · ')}` : '';
}
// Prova a occhi nuovi, rilievi 68 e 69: le differenze dette dove si sceglie.
// Servizio: chi non compare fra i nomi a cui passare una segnalazione né fra le
// persone della validazione (funzioni/src/identita.js e validazione.js).
export const FRASE_PERSONA_SERVIZIO = 'Persona: chi usa l\'app col proprio nome. Uso condiviso: un dispositivo di tutti, come il Telefono aziendale; non compare fra i nomi a cui passare il lavoro.';

const h = scappaHtml;
const giorno = d => d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
const ora = d => d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const dataIt = iso => { const d = new Date(iso || ''); return Number.isNaN(d.getTime()) ? '' : giorno(d); };
// «oggi alle 15:40», «ieri alle 17:05», altrimenti la data.
export function quandoIt(iso) {
  const d = new Date(iso || '');
  if (Number.isNaN(d.getTime())) return '';
  const oggi = new Date();
  const ieri = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() - 1);
  if (giorno(d) === giorno(oggi)) return `oggi alle ${ora(d)}`;
  if (giorno(d) === giorno(ieri)) return `ieri alle ${ora(d)}`;
  return giorno(d);
}
const tipoIt = t => (t === 'pc' ? 'PC' : t === 'telefono' ? 'telefono' : '');
// Un salvataggio non riuscito nel gestionale: «Non salvato: » più la frase del
// caso, corta, e il codice tecnico fra parentesi (scelta A del Responsabile
// App del 07/12/2026, per la regola di gruppo «Un messaggio d'errore dice il
// caso preciso»: niente frase unica per cause diverse). La frase della
// connessione solo se il dispositivo è senza rete (revisore). Dove la frase
// comune è lunga, qui ce n'è una corta per lo stesso caso.
// Dalla 0.59.0 FRASI_BREVI sta in core/accesso.js, comune con registrazione e
// invito.
const minuscola = s => s.charAt(0).toLowerCase() + s.slice(1);

// L'elenco del gestionale che non si legge. C19 (Francesco, 09/12/2026; G9
// della prova): un guasto del server o della lista, cioè un caso senza frase
// propria, è «Elenco non aggiornato. Riprova tra poco.» con «Riprova»; il
// codice va nel title e in console (core/tecnico.js). Un caso che ha la sua
// frase la tiene: mai una frase unica per cause diverse.
export function fraseElencoGestione(e) {
  const guasto = Boolean(e) && e.caso !== 'rete' && (!(e.caso in FRASI_ACCESSO) || e.caso === 'inatteso');
  return { guasto, frase: guasto ? nascondiTecnico(FRASE_ELENCO_NON_AGGIORNATO, tecnicoAccesso(e)) : fraseAccesso(e) };
}

export function fraseGestione(e) {
  if (e && e.caso === 'rete') return FRASE_RETE;
  const caso = e && e.caso in FRASI_ACCESSO ? e.caso : 'inatteso';
  const testo = FRASI_BREVI[caso] || minuscola(FRASI_ACCESSO[caso]);
  const tecnico = tecnicoAccesso(e);
  // C19: il codice tecnico nel title e in console, non a video (core/tecnico.js).
  return nascondiTecnico(`Non salvato: ${testo}`, tecnico);
}
const frase = fraseGestione;

// --- Ordini e righe -------------------------------------------------------------
// Le persone in ordine alfabetico, i servizi in fondo (scelta 5 approvata).
export const ordinePersone = persone => [...persone].sort((a, b) => (a.tipo === 'servizio') - (b.tipo === 'servizio')
  || a.firma.localeCompare(b.firma, 'it', { sensitivity: 'base' }));

function sottoPersona(p) {
  const n = p.dispositivi.length;
  const disp = n === 0 ? 'nessun dispositivo' : n === 1 ? '1 dispositivo' : `${n} dispositivi`;
  const amm = p.ruoli.includes('amministra') ? ' · amministra' : '';
  if (p.moduli.length === 0) return `<span class="persona-sotto">Nessun modulo · ${disp}${amm}</span>`;
  return `<span class="persona-sotto">${p.moduli.map(m => CORTI_MODULI[m]).join(' · ')}</span><span class="persona-sotto">${n === 0 ? 'Nessun dispositivo' : disp}${amm}</span>`;
}
export function testaPersona(p) {
  return `<span class="persona-testa"><span class="persona-nome">${h(p.firma)}</span>${p.tipo === 'servizio' ? ' <span class="badge">condiviso</span>' : ''}${p.attiva ? '' : ' <span class="badge">disattivata</span>'}${sottoPersona(p)}</span>`;
}
const opzioniPersona = persone => `<option value="" selected>Scegli…</option>${ordinePersone(persone).filter(p => p.attiva)
  .map(p => `<option value="${h(p.id)}">${h(p.firma)}</option>`).join('')}`;

// La conferma dell'interruttore quando nessuno usa l'app senza registrazione.
// Dalla 0.58.0 Bolle e Foto passano dal ponte e si contano anche loro: la
// frase vale per tutti i moduli (fino alla 0.57.0: «Nessuno manda segnalazioni
// senza registrazione. Bolle e Foto si contano dalla 0.58.0.»).
export const FRASE_NESSUNO_FUORI = 'Nessuno usa l\'app senza registrazione.';
export const FRASE_INVII_COSA = '«Invii» conta le bolle, le foto e le operazioni sulle segnalazioni (apertura, passaggio, chiusura, cambio di data) mandate da un dispositivo non registrato con quel nome. Il numero può risultare più basso del vero.';
export const FRASE_INVITO_SE_SCADE = 'Se scade prima di essere usato, riapri questa pagina e tocca «Crea l\'invito» per farne uno nuovo.';
// Chi non si conta: l'app vecchia e i telefoni che non conoscono l'indirizzo
// delle funzioni (configurati con le sole bolle o foto) vanno diretti ai flow.
// Sta dentro la conferma dell'interruttore, in una riga, e non sotto la tabella
// (proposta del Designer del 07/12/2026: ciò che succede lo dice la conferma).
export const FRASE_NON_CONTATI = 'Non si contano i telefoni con l\'app prima della 0.58.0 o senza Segnalazioni.';

// «Cosa cambia coi livelli nuovi» (dalla 0.63.0, decisione di Francesco del
// 09/12/2026): per chi amministra, le persone non ancora salvate col gestionale
// nuovo e ciò che i livelli ricavati cambiano per loro, frase per frase (le
// frasi le scrive il server, funzioni/src/livelli.js, cosaCambia). Testi del
// Designer (09/12/2026 19:05) e consegna §10: «Conferma» su ogni riga e
// «Conferma tutte» scrivono i livelli che il server ha già ricavato, senza
// cambiare nessun permesso (azione `conferma`); il riquadro resta finché
// qualcuno non è confermato o salvato, poi sparisce. Il nome apre la persona.
export const FRASE_COSA_CAMBIA = 'Per queste persone cambia qualcosa. Conferma, oppure apri la persona e cambia il livello.';
export function sezioneCosaCambia(persone) {
  const con = ordinePersone((persone || []).filter(p => p.attiva !== false && Array.isArray(p.cosaCambia) && p.cosaCambia.length));
  if (!con.length) return '';
  return `<section class="scheda" id="g-cosa-cambia">
    <h2>Cosa cambia coi livelli nuovi · <span class="g-conta">${con.length}</span></h2>
    <p class="aiuto tenue">${scappaHtml(FRASE_COSA_CAMBIA)}</p>
    ${con.map(p => `<div class="g-riga g-cosa-cambia-riga" data-persona-cambia="${scappaHtml(p.id)}"><div><button type="button" class="g-nome-invito g-riga-nome" data-apri-cambia="${scappaHtml(p.id)}">${scappaHtml(p.firma)}</button><span class="g-riga-sotto">${scappaHtml(p.cosaCambia.map(f => f.charAt(0).toUpperCase() + f.slice(1)).join('. '))}.</span></div>
      <div class="gruppo-pulsanti g-comandi"><button class="btn btn-secondario btn-riga" type="button" data-conferma-livelli="${scappaHtml(p.id)}">Conferma</button></div>
      <div class="g-esito-riga"></div></div>`).join('')}
    ${con.length > 1 ? '<div class="gruppo-pulsanti g-comandi g-comandi-conferma"><button class="btn btn-secondario btn-riga" type="button" id="g-conferma-tutte">Conferma tutte</button></div>' : ''}
    <div class="g-esito-riga" id="g-esito-cosa-cambia"></div>
  </section>`;
}
// La riga di un elenco «senza registrazione»: un nome, l'ultimo invio, gli invii.
export function senzaRegistrazionePerNome(righe) {
  const perNome = new Map();
  for (const r of righe || []) {
    const g = perNome.get(r.nome) || { nome: r.nome, ultimo: '', invii: 0 };
    if (String(r.ultimo) > g.ultimo) g.ultimo = String(r.ultimo);
    g.invii += Number(r.invii) || 0;
    perNome.set(r.nome, g);
  }
  return [...perNome.values()].sort((a, b) => b.ultimo.localeCompare(a.ultimo));
}

// La riga del registro: «07/12 16:05 · Francesco Lando · Bolle accese per …».
const dataOra = iso => { const d = new Date(iso || ''); return Number.isNaN(d.getTime()) ? '' : ora(d); };
// Prova a occhi nuovi, rilievo 73: il server scrive i cambiamenti di una persona
// con le chiavi («apre sì», «bolle acceso»); qui diventano le parole che si
// leggono sugli interruttori. Si traduce a video, così valgono anche le righe vecchie.
export function cambiamentiInChiaro(dettaglio) {
  return String(dettaglio || '').split(', ').map(parte => {
    // Dalla 0.63.0: «segnalazioni supervisiona», «todo sì», «livelli nuovi».
    if (parte === 'livelli nuovi') return 'Salvata coi livelli nuovi';
    // Testi del Designer (09/12/2026 19:05): «voce: valore».
    const tolto = /^(\S+) tolto$/.exec(parte);
    if (tolto && ETICHETTE_MODULI[tolto[1]]) return `${ETICHETTE_MODULI[tolto[1]]}: tolto`;
    const lv = /^(\S+) (vede|lavora|supervisiona)$/.exec(parte);
    if (lv && ETICHETTE_MODULI[lv[1]]) return `${ETICHETTE_MODULI[lv[1]]}: ${ETICHETTE_LIVELLI[lv[2]]}`;
    const cs = /^(todo|amministra) (sì|no)$/.exec(parte);
    if (cs) return `${ETICHETTE_CASELLE[cs[1]]}: ${cs[2]}`;
    const m = /^(\S+) (sì|no|acceso|spento)$/.exec(parte);
    if (!m) return parte.replace(/^tipo (persona|servizio)$/, 'ora è un $1');
    const acceso = m[2] === 'sì' || m[2] === 'acceso';
    if (ETICHETTE_RUOLI[m[1]]) return `«${ETICHETTE_RUOLI[m[1]]}» ${acceso ? 'acceso' : 'spento'}`;
    if (ETICHETTE_MODULI[m[1]]) return `modulo ${ETICHETTE_MODULI[m[1]]} ${acceso ? 'acceso' : 'spento'}`;
    return parte;
  }).join(', ');
}

export function rigaRegistro(r) {
  const d = new Date(r.quando);
  const quando = Number.isNaN(d.getTime()) ? '' : `${d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })} ${ora(d)}`;
  const cosa = {
    abilita: `${r.oggetto} abilitato ${r.dettaglio}`,
    assegna: `${r.oggetto} assegnato ${r.dettaglio}`,
    rinomina: `${r.oggetto} rinominato, ${r.dettaglio}`,
    revoca: `${r.oggetto} revocato`,
    aggiungi: `${r.oggetto} aggiunta`,
    interruttore: `Solo dispositivi registrati ${r.dettaglio}`,
    // Gli inviti (0.58.0; Designer: «Invito creato per Mario Rossi»).
    'invito creato': `Invito creato per ${r.oggetto}${dataOra(r.dettaglio) ? `, scade alle ${dataOra(r.dettaglio)}` : ''}`,
    'invito annullato': `Invito per ${r.oggetto} annullato${r.dettaglio ? `, ${r.dettaglio}` : ''}`,
    // Rilievo 73: «Telefono di Mario, registrato con l'invito di Mario Rossi».
    'invito usato': `${r.oggetto}, registrato con l'invito di ${String(r.dettaglio || '').replace(/^a /, '')}`,
    persona: `${r.oggetto}: ${cambiamentiInChiaro(r.dettaglio)}`,
  }[r.azione] || `${r.oggetto}: ${r.dettaglio}`;
  return [quando, r.chi, cosa.trim()].filter(Boolean).join(' · ');
}

// --- La vista -------------------------------------------------------------------
export async function vistaGestione(el) {
  assicuraStileIdentita();
  if (!amministra()) {
    el.innerHTML = `<section class="scheda"><h2>Persone e dispositivi</h2><p class="avviso avviso-attenzione">${h(fraseAccesso({ caso: 'non_amministratore' }))}</p></section>
      <a class="btn btn-secondario" href="#/impostazioni">Torna alle impostazioni</a>`;
    return;
  }
  const pc = daPc();
  if (pc) el.classList.add('vista-larga', 'vista-scorre');
  el.innerHTML = '<section class="scheda"><h2>Persone e dispositivi</h2><p class="tenue" id="g-lettura">Lettura&hellip;</p></section>';
  const pagina = {
    dati: null, aperta: '', trovata: null, aggiungi: false, conferma: false, attesi: {}, registrato: '',
  };
  // L'outlet è lo stesso per tutte le rotte: una vista vecchia (si è usciti e
  // rientrati) riconosce di non essere più lei dal suo contrassegno (revisore).
  const contrassegno = `${Date.now()}-${Math.random()}`;
  el.dataset.gestione = contrassegno;
  const viva = () => el.isConnected && el.dataset.gestione === contrassegno && el.querySelector('#gestione');

  // `silenziosa`: la rilettura mentre un invito è aperto. Se non riesce, la
  // pagina resta com'è e si riprova al giro dopo.
  async function ricarica(silenziosa = false) {
    let nuovi;
    try {
      nuovi = await chiamaAccesso('elenco');
    } catch (e) {
      if (silenziosa) return false;
      const { guasto, frase: fraseElenco } = fraseElencoGestione(e);
      el.innerHTML = `<section class="scheda" id="gestione"><h2>Persone e dispositivi</h2><p class="avviso avviso-${e.caso === 'rete' ? 'attenzione' : 'errore'}" id="g-errore">${h(fraseElenco)}</p>${guasto ? '<button class="btn btn-secondario" type="button" id="g-riprova">Riprova</button>' : ''}</section>
        <a class="btn btn-secondario" href="#/impostazioni">Torna alle impostazioni</a>`;
      const riprova = el.querySelector('#g-riprova');
      if (riprova) riprova.addEventListener('click', () => { riprova.disabled = true; ricarica(); });
      return false;
    }
    if (!viva() && silenziosa) return false;
    if (!Array.isArray(nuovi.inviti)) nuovi.inviti = [];
    // La rilettura silenziosa non tocca la pagina finché nessun invito seguito
    // da qui si è chiuso (usato, scaduto, annullato): niente ridisegni sotto le
    // dita, tendine e pannelli aperti restano com'erano (revisore).
    if (silenziosa && Object.keys(pagina.attesi).every(id => nuovi.inviti.some(i => i.id === id))) return false;
    pagina.dati = nuovi;
    if (pc && !pagina.aperta) pagina.aperta = '';
    invitiChiusi();
    disegna();
    if (!silenziosa) rileggiPiuTardi();
    return true;
  }

  // Gli inviti creati da qui che non sono più aperti: se la persona ha un
  // dispositivo nuovo, è stato usato e lo si segna «✓ Registrato».
  function invitiChiusi() {
    const aperti = pagina.dati.inviti.map(i => i.id);
    for (const [id, prima] of Object.entries(pagina.attesi)) {
      if (aperti.includes(id)) continue;
      delete pagina.attesi[id];
      const p = personaDi(prima.idPersona);
      const nuovo = p && p.dispositivi.find(r => !prima.dispositivi.includes(r.dispositivo));
      if (nuovo) pagina.registrato = nuovo.dispositivo;
    }
    dimenticaInviti(aperti);
    // Un invito creato da qui in una visita di prima (QR ancora in memoria
    // della scheda): lo si segue da adesso.
    for (const i of pagina.dati.inviti) {
      const p = personaDi(i.idPersona);
      if (!pagina.attesi[i.id] && p && segretoDi(i.id)) pagina.attesi[i.id] = { idPersona: p.id, dispositivi: p.dispositivi.map(d => d.dispositivo) };
    }
  }

  let rilettura = null;
  function rileggiPiuTardi() {
    clearTimeout(rilettura);
    if (!Object.keys(pagina.attesi).length) return;
    rilettura = setTimeout(async () => {
      if (!viva()) return;
      // Non si ridisegna sotto le dita: con un campo aperto si aspetta il giro dopo.
      const scrive = el.querySelector('.g-aperto input, #g-form-aggiungi, [data-conferma="si"]') || pagina.conferma || lettoreAttivo
        || [...el.querySelectorAll('input[type="text"]')].some(c => c.value.trim());
      if (!scrive) await ricarica(true);
      rileggiPiuTardi();
    }, RILETTURA_INVITO_MS);
  }

  const personaDi = id => pagina.dati.persone.find(p => p.id === id);

  // Una riga di dati separati da «·» va a capo solo al punto mediano: ogni parte
  // sta in uno span che non si spezza (Designer, 13/12/2026).
  // Il «·» sta dentro lo span della parte che precede: così la riga nuova non
  // comincia mai con un punto mediano.
  const parti = elenco => {
    const pieni = elenco.filter(Boolean);
    return pieni.map((p, i) => `<span class="g-parte">${h(p)}${i < pieni.length - 1 ? ' ·' : ''}</span>`).join(' ');
  };

  // Il telefono nel registro (dalla 0.66.2): sistema, browser, app installata o dal browser.
  // È un dato del dispositivo, non testo fisso: `data-dato`.
  const sottoAmbiente = r => {
    const elenco = partiAmbiente(r);
    return elenco.length ? `<span class="g-riga-sotto g-ambiente" data-dato>${parti(elenco)}</span>` : '';
  };

  // --- Richieste in attesa
  function rigaRichiesta(r) {
    const trovata = pagina.trovata && pagina.trovata.dispositivo === r.dispositivo;
    const codice = trovata
      ? `<p class="valore-unico codice-letto" data-codice="${h(pagina.trovata.codice)}">${h(pagina.trovata.codice)}</p>`
      : `<input class="codice-scritto" id="g-codice-${h(r.dispositivo)}" data-codice-di="${h(r.dispositivo)}" type="text" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text">`;
    return `<div class="g-riga${trovata ? ' g-riga-trovata' : ''}" data-richiesta="${h(r.dispositivo)}">
      <div><span class="g-riga-nome">${h(r.nome)}</span><span class="g-riga-sotto">${parti([tipoIt(r.tipo), r.richiesta ? `chiesto il ${dataIt(r.richiesta)} alle ${ora(new Date(r.richiesta))}` : ''])}</span>${sottoAmbiente(r)}</div>
      <div class="g-campi">
        <div class="campo"><label${trovata ? '' : ` for="g-codice-${h(r.dispositivo)}"`}>Codice</label>${codice}</div>
        <div class="campo"><label for="g-persona-${h(r.dispositivo)}">Persona</label><select id="g-persona-${h(r.dispositivo)}" data-persona-di="${h(r.dispositivo)}">${opzioniPersona(pagina.dati.persone)}</select></div>
      </div>
      <div class="gruppo-pulsanti g-comandi"><button class="btn btn-secondario btn-riga" type="button" data-abilita="${h(r.dispositivo)}">Abilita</button></div>
      <div class="g-esito-riga"></div>
    </div>`;
  }
  function sezioneRichieste() {
    const d = pagina.dati;
    const richieste = [...d.inAttesa];
    if (pagina.trovata) richieste.sort((a, b) => (b.dispositivo === pagina.trovata.dispositivo) - (a.dispositivo === pagina.trovata.dispositivo));
    return `<section class="scheda" id="g-richieste">
      <h2>Richieste in attesa${richieste.length ? ` <span class="g-conta">(${richieste.length})</span>` : ''}</h2>
      <button class="btn btn-primario g-largo" id="g-inquadra" type="button">Inquadra un dispositivo</button>
      <div id="g-lettore" class="nascosto">
        <video id="g-video" class="g-video" playsinline muted></video>
        <button class="btn btn-secondario" id="g-chiudi-lettore" type="button">Chiudi la fotocamera</button>
      </div>
      <div id="g-esito-qr">${pagina.trovata ? '<p class="avviso avviso-info">Richiesta trovata: scegli la persona.</p>' : ''}</div>
      ${richieste.length ? `<div class="g-righe">${richieste.map(rigaRichiesta).join('')}</div>` : '<p class="tenue" id="g-nessuna-richiesta">Nessuna richiesta.</p>'}
    </section>`;
  }

  // --- Inviti aperti (c'è solo se ce n'è almeno uno; Designer, 19:44)
  const scadeAlle = iso => `scade alle ${ora(new Date(iso))}`;
  function sezioneInviti() {
    const inviti = pagina.dati.inviti;
    if (!inviti.length) return '';
    return `<section class="scheda" id="g-inviti">
      <h2>Inviti aperti <span class="g-conta">(${inviti.length})</span></h2>
      <div class="g-righe-inviti">${inviti.map(i => `<div class="g-riga g-riga-invito" data-invito-aperto="${h(i.id)}">
        <div><button type="button" class="g-nome-invito" data-apri-invito="${h(i.idPersona)}">${h(i.persona)}</button><span class="g-riga-sotto">${h(scadeAlle(i.scade))}</span></div>
        <div class="gruppo-pulsanti g-comandi"><button class="btn btn-secondario btn-riga" type="button" data-annulla-invito="${h(i.id)}">Annulla l'invito</button></div>
        <div class="g-esito-riga"></div>
      </div>`).join('')}</div>
    </section>`;
  }
  // Il riquadro dell'invito dentro la persona, al posto di «Invita».
  function riquadroInvito(p, inv) {
    const segreto = segretoDi(inv.id);
    const link = segreto ? linkInvito(segreto, p.firma) : '';
    // Riaprendo la persona il link non si recupera (resta così per sicurezza, n. 22): al posto del QR
    // si dice quando è nato e quando scade, e se ne crea uno nuovo (annulla il vecchio). L'invito dura
    // SCADENZA_INVITO_MS (15 minuti, funzioni/src/accesso.js): l'ora di creazione è la scadenza meno quelli.
    const creato = ora(new Date(new Date(inv.scade).getTime() - DURATA_INVITO_MS));
    if (!link) {
      return `<div class="g-invito" data-invito="${h(inv.id)}">
      <h3>Invito per ${h(p.firma)}</h3>
      <p class="tenue g-invito-scade" id="g-invito-creato">${h(`Invito creato alle ${creato} · scade alle ${ora(new Date(inv.scade))}`)}</p>
      <div class="gruppo-pulsanti g-comandi">
        <button class="btn btn-secondario btn-riga" type="button" data-invita="${h(p.id)}">Crea un nuovo invito</button>
        <button class="btn btn-secondario btn-riga" type="button" data-annulla-invito="${h(inv.id)}">Annulla l'invito</button>
      </div>
      <div class="g-esito-riga"></div>
    </div>`;
    }
    const messaggio = messaggioInvito(p, inv, link);
    return `<div class="g-invito" data-invito="${h(inv.id)}">
      <h3>Invito per ${h(p.firma)}</h3>
      <div class="qr-invito" data-qr-invito="${h(inv.id)}" role="img" aria-label="Codice QR dell'invito"></div>
      <p class="tenue g-invito-scade">${h(`${scadeAlle(inv.scade).replace(/^s/, 'S')} · si usa una volta`)}</p>
      <div class="g-messaggio" id="g-messaggio">
        <h4>Messaggio da mandare</h4>
        <p class="g-messaggio-testo" id="g-messaggio-testo">${h(messaggio)}</p>
      </div>
      <p class="tenue g-invito-se-scade">${h(FRASE_INVITO_SE_SCADE)}</p>
      <div class="gruppo-pulsanti g-comandi">
        <button class="btn btn-secondario btn-riga g-copia-messaggio" type="button" data-copia-messaggio>Copia il messaggio</button>
        <button class="btn btn-secondario btn-riga" type="button" data-copia-invito>Copia il link</button>
        <button class="btn btn-secondario btn-riga" type="button" data-annulla-invito="${h(inv.id)}">Annulla l'invito</button>
      </div>
      <div class="g-esito-riga"></div>
    </div>`;
  }
  function invitoPersona(p) {
    const inv = pagina.dati.inviti.find(i => i.idPersona === p.id);
    if (inv) return riquadroInvito(p, inv);
    if (!p.attiva) return '';
    // Senza moduli non si invita (n. 69): il pulsante è spento e lo dice dentro.
    const senzaModuli = Object.keys(livelliDi(p)).length === 0;
    return `<div class="g-invita-riga"><button class="btn btn-secondario btn-riga" type="button" data-invita="${h(p.id)}"${senzaModuli ? ' disabled' : ''}>${senzaModuli ? 'Scegli prima i moduli' : 'Crea l\'invito'}</button><div class="g-esito-riga"></div></div>`;
  }

  // --- Da assegnare (c'è solo finché ne resta uno)
  function sezioneDaAssegnare() {
    const d = pagina.dati;
    if (!d.daAssegnare.length) return '';
    return `<section class="scheda" id="g-da-assegnare">
      <h2>Dispositivi da assegnare <span class="g-conta">(${d.daAssegnare.length})</span></h2>
      <div class="g-righe g-righe-assegna">${d.daAssegnare.map(r => `<div class="g-riga" data-da-assegnare="${h(r.dispositivo)}">
        <div><span class="g-riga-nome">${h(tipoIt(r.tipo) ? `${tipoIt(r.tipo).replace(/^t/, 'T')} abilitato il ${dataIt(r.abilitato)}` : `${r.nome || 'Dispositivo'} abilitato il ${dataIt(r.abilitato)}`)}</span>
          <span class="g-riga-sotto">${parti([r.nomeDichiarato ? `aveva chiesto come ${r.nomeDichiarato}` : '', r.ultimoUso ? `ultimo uso ${quandoIt(r.ultimoUso)}` : ''])}</span></div>
        <div class="campo"><label for="g-assegna-${h(r.dispositivo)}">Persona</label><select id="g-assegna-${h(r.dispositivo)}" data-assegna-a="${h(r.dispositivo)}">${opzioniPersona(d.persone)}</select></div>
        <div class="gruppo-pulsanti g-comandi"><button class="btn btn-secondario btn-riga" type="button" data-assegna="${h(r.dispositivo)}">Assegna</button></div>
        <div class="g-esito-riga"></div>
      </div>`).join('')}</div>
    </section>`;
  }

  // --- Una persona aperta
  function interruttore(gruppo, chiave, etichetta, acceso, spento = false, sotto = '') {
    return `<div class="g-interruttore-riga" data-riga="${gruppo}-${chiave}">
      <label class="g-interruttore${spento ? ' g-spento' : ''}"><input type="checkbox" aria-label="${h(etichetta)}" data-gruppo="${gruppo}" data-chiave="${h(chiave)}"${acceso ? ' checked' : ''}${spento ? ' disabled' : ''}><span class="g-nome">${h(etichetta)}</span><span class="g-salvato nascosto">${SPUNTA}Salvato</span></label>
      ${sotto ? `<p class="g-serve tenue">${h(sotto)}</p>` : ''}
      <div class="g-esito-riga"></div>
    </div>`;
  }
  function rigaDispositivo(r) {
    return `<div class="g-riga g-dispositivo" data-dispositivo="${h(r.dispositivo)}">
      <div><span class="g-riga-nome">${h(r.nome || r.nomeDichiarato || 'Dispositivo')}</span>${pagina.registrato === r.dispositivo ? `<span class="g-salvato g-registrato" id="g-registrato">${SPUNTA}Registrato</span>` : ''}<span class="g-riga-sotto">${parti([tipoIt(r.tipo), r.abilitato ? `abilitato il ${dataIt(r.abilitato)}` : '', r.ultimoUso ? `ultimo uso ${quandoIt(r.ultimoUso)}` : ''])}</span>${sottoAmbiente(r)}</div>
      <div class="gruppo-pulsanti g-comandi">
        <button class="btn btn-secondario btn-riga" type="button" data-rinomina="${h(r.dispositivo)}">Rinomina</button>
        <button class="btn btn-secondario btn-riga" type="button" data-riassegna="${h(r.dispositivo)}">Riassegna</button>
        ${r.amministratore ? '' : `<button class="btn btn-secondario btn-riga btn-distruttivo g-revoca" type="button" data-revoca="${h(r.dispositivo)}">Revoca</button>`}
      </div>
      <div class="g-aperto"></div>
      <div class="g-esito-riga"></div>
    </div>`;
  }
  // I livelli che ha il modulo: quelli del server, altrimenti la copia qui.
  const livelliModulo = m => ((pagina.dati && pagina.dati.livelliDelModulo && pagina.dati.livelliDelModulo[m]) || LIVELLI_DEL_MODULO[m] || []);
  // Una riga per modulo (§9 B): la spunta «ha il modulo», accanto il livello
  // (solo se il modulo ne ha più di uno) e sotto, in una riga, che cosa permette.
  function rigaModulo(p, m) {
    const l = livelliDi(p)[m] || '';
    const possibili = livelliModulo(m);
    const spento = !p.attiva;
    const scelta = l && possibili.length > 1
      ? `<div class="selettore-tema g-livelli" role="radiogroup" aria-label="${h(`Livello in ${ETICHETTE_MODULI[m]}`)}">${possibili.map(v => `<button type="button" role="radio" data-livello="${v}" data-modulo="${h(m)}" aria-checked="${v === l ? 'true' : 'false'}"${spento ? ' disabled' : ''}>${ETICHETTE_LIVELLI[v]}</button>`).join('')}</div>`
      : '';
    const sotto = l && SPIEGAZIONI_LIVELLI[m] ? SPIEGAZIONI_LIVELLI[m][l] || '' : '';
    return `<div class="g-interruttore-riga g-riga-modulo" data-riga="moduli-${h(m)}">
      <label class="g-interruttore${spento ? ' g-spento' : ''}"><input type="checkbox" aria-label="${h(ETICHETTE_MODULI[m])}" data-gruppo="moduli" data-chiave="${h(m)}"${l ? ' checked' : ''}${spento ? ' disabled' : ''}><span class="g-nome">${h(ETICHETTE_MODULI[m])}</span><span class="g-salvato nascosto">${SPUNTA}Salvato</span></label>
      ${scelta}
      ${sotto ? `<p class="g-serve tenue">${h(sotto)}</p>` : ''}
      <div class="g-esito-riga"></div>
    </div>`;
  }
  function dentroPersona(p) {
    const moduli = Object.keys(ETICHETTE_MODULI).map(m => rigaModulo(p, m)).join('');
    const c = caselleDi(p);
    const caselle = Object.keys(ETICHETTE_CASELLE).map(k => interruttore('caselle', k, ETICHETTE_CASELLE[k], c.includes(k), !p.attiva, SPIEGAZIONI_CASELLE[k])).join('');
    const disp = p.dispositivi.length ? p.dispositivi.map(rigaDispositivo).join('') : '<p class="tenue">Nessun dispositivo.</p>';
    const puo = frasePuo(p);
    return `<div class="g-persona" data-persona="${h(p.id)}">
      ${puo ? `<p class="g-puo tenue">${h(puo)}</p>` : ''}
      <div class="g-sezione"><h3>Moduli e livelli</h3>${moduli}</div>
      <div class="g-sezione"><h3>Altri permessi</h3>${caselle}</div>
      <div class="g-sezione g-sezione-intera"><h3>Dispositivi</h3>${disp}${invitoPersona(p)}</div>
      <div class="g-fondo-persona">
        ${p.attiva
    ? '<button class="btn btn-secondario btn-riga btn-distruttivo" type="button" data-disattiva>Disattiva la persona</button>'
    : '<button class="btn btn-secondario btn-riga" type="button" data-riattiva>Riattiva la persona</button>'}
        <div class="g-esito-riga"></div>
      </div>
    </div>`;
  }
  function formAggiungi() {
    if (!pagina.aggiungi) return '<button class="btn btn-secondario" id="g-aggiungi" type="button">Aggiungi una persona</button>';
    return `<div class="g-aggiungi scheda-interna" id="g-form-aggiungi">
      <div class="campo"><label for="g-nuovo-nome">Nome</label><input id="g-nuovo-nome" type="text" maxlength="40" autocomplete="off"></div>
      <div class="campo"><label for="g-nuovo-ufficio">Ufficio (facoltativo)</label><input id="g-nuovo-ufficio" type="text" maxlength="30" autocomplete="off"></div>
      <div class="campo"><span class="etichetta-campo" id="g-tipo-etichetta">Tipo</span>
        <div class="selettore-tema selettore-due" role="radiogroup" aria-labelledby="g-tipo-etichetta">
          <button type="button" role="radio" data-tipo="persona" aria-checked="true">Persona</button>
          <button type="button" role="radio" data-tipo="servizio" aria-checked="false">Uso condiviso</button>
        </div>
        <p class="aiuto tenue" id="g-tipo-aiuto">${FRASE_PERSONA_SERVIZIO}</p></div>
      <button class="btn btn-secondario" id="g-aggiungi-conferma" type="button">Aggiungi</button>
      <div class="g-esito-riga" id="g-esito-aggiungi"></div>
    </div>`;
  }
  function sezionePersone() {
    const persone = ordinePersone(pagina.dati.persone);
    if (pc) {
      const scelta = personaDi(pagina.aperta);
      return `<section class="g-persone-pc" id="g-persone">
        <h2 class="g-titolo-pc">Persone <span class="g-conta">(${persone.length})</span></h2>
        <div class="g-due-colonne">
          <div><div class="g-elenco">${persone.map(p => `<button type="button" class="g-voce${scelta && scelta.id === p.id ? ' g-voce-aperta' : ''}${p.attiva ? '' : ' g-off'}" data-apri="${h(p.id)}"${scelta && scelta.id === p.id ? ' aria-current="true"' : ''}>${testaPersona(p)}<span class="g-freccia" aria-hidden="true">›</span></button>`).join('')}</div>
            ${formAggiungi()}</div>
          <div>${scelta ? `<section class="scheda" id="g-persona-aperta"><h2>${h(scelta.firma)}</h2>${dentroPersona(scelta)}</section>`
    : '<section class="scheda"><p class="tenue" id="g-scegli-persona">Scegli una persona dall\'elenco.</p></section>'}</div>
        </div>
      </section>`;
    }
    return `<section class="scheda" id="g-persone">
      <h2>Persone <span class="g-conta">(${persone.length})</span></h2>
      ${persone.map(p => `<details class="g-apribile${p.attiva ? '' : ' g-off'}" data-apri="${h(p.id)}"${pagina.aperta === p.id ? ' open' : ''}><summary>${testaPersona(p)}</summary>
        <div class="g-dentro">${pagina.aperta === p.id ? dentroPersona(p) : ''}</div></details>`).join('')}
      ${formAggiungi()}
    </section>`;
  }

  // --- Solo dispositivi registrati
  function sezioneInterruttore() {
    const d = pagina.dati;
    const fuori = senzaRegistrazionePerNome(d.senzaRegistrazione);
    const conferma = pagina.conferma ? `<div class="avviso avviso-attenzione" id="g-conferma">${fuori.length
      ? h(fuori.length === 1
        ? `Se accendi, ${fuori[0].nome} vedrà nell'app solo la pagina di registrazione, finché non registra il suo dispositivo.`
        : `Se accendi, le ${fuori.length} persone dell'elenco «Ancora senza registrazione» vedranno nell'app solo la pagina di registrazione, finché non registrano il loro dispositivo.`)
      : FRASE_NESSUNO_FUORI}
      <p class="g-non-contati" id="g-non-contati">${FRASE_NON_CONTATI}</p>
      <div class="gruppo-pulsanti g-comandi g-comandi-conferma"><button class="btn btn-secondario btn-riga${fuori.length ? ' btn-distruttivo' : ''}" type="button" id="g-accendi">${fuori.length ? 'Accendi lo stesso' : 'Accendi'}</button><button class="btn btn-secondario btn-riga" type="button" id="g-annulla">Annulla</button></div></div>` : '';
    return `<section class="scheda" id="g-interruttore">
      <h2>Solo dispositivi registrati</h2>
      <div class="selettore-tema selettore-due g-largo" role="radiogroup" aria-label="Solo dispositivi registrati">
        <button type="button" role="radio" data-solo="spento" aria-checked="${d.soloRegistrati ? 'false' : 'true'}">Spento</button>
        <button type="button" role="radio" data-solo="acceso" aria-checked="${d.soloRegistrati ? 'true' : 'false'}"${pagina.conferma ? ' class="in-conferma"' : ''}>Acceso</button>
      </div>
      ${conferma}
      <div class="g-esito-riga" id="g-esito-interruttore"></div>
      <h3 class="g-sottotitolo">Ancora senza registrazione · ultimi 14 giorni</h3>
      ${fuori.length ? `<p class="tenue" id="g-invii-cosa">${FRASE_INVII_COSA}</p>` : ''}
      ${fuori.length ? `<table class="g-tabellina" id="g-senza-registrazione"><thead><tr><th>Nome dichiarato</th><th>Ultimo invio</th><th class="g-num">Invii</th></tr></thead>
        <tbody>${fuori.map(r => `<tr><td>${h(r.nome)}</td><td>${h(dataIt(r.ultimo))}</td><td class="g-num">${r.invii}</td></tr>`).join('')}</tbody></table>`
    : '<p class="tenue" id="g-senza-registrazione">Nessuno.</p>'}
    </section>`;
  }

  function disegna() {
    const d = pagina.dati;
    el.innerHTML = `
      <div id="gestione">
      <h2 class="g-titolo-pagina">Persone e dispositivi</h2>
      ${sezioneRichieste()}
      ${sezioneInviti()}
      ${sezioneDaAssegnare()}
      ${sezioneCosaCambia(d.persone)}
      ${sezionePersone()}
      ${sezioneInterruttore()}
      ${d.revocati.length ? `<details class="scheda g-chiusa" id="g-revocati"><summary>Revocati <span class="g-conta">(${d.revocati.length})</span></summary>
        <div>${d.revocati.map(r => `<div class="g-riga"><span class="g-riga-nome">${h(r.nome || r.nomeDichiarato || 'Dispositivo')}</span><span class="g-riga-sotto">${h([tipoIt(r.tipo), r.revocato ? `revocato il ${dataIt(r.revocato)}` : ''].filter(Boolean).join(' · '))}</span></div>`).join('')}</div></details>` : ''}
      <details class="scheda g-chiusa" id="g-registro"><summary>Registro delle modifiche</summary><div id="g-registro-righe"></div></details>
      </div>
      <a class="btn btn-secondario g-largo" href="#/impostazioni">Torna alle impostazioni</a>`;
    collega();
  }

  // --- Comportamenti (§1D)
  const esitoSotto = (dove, testo) => {
    const riga = dove && dove.querySelector(':scope > .g-esito-riga');
    if (riga) riga.innerHTML = testo ? `<p class="avviso avviso-errore g-errore-riga">${h(testo)}</p>` : '';
  };
  // Distruttivi a due tocchi: il secondo scade dopo 5 secondi o toccando altrove.
  function dueTocchi(b, testoConferma, azione) {
    if (b.dataset.conferma !== 'si') {
      const prima = b.textContent;
      b.dataset.conferma = 'si';
      b.textContent = testoConferma;
      b.classList.add('g-in-conferma');
      const torna = () => {
        if (!b.isConnected || b.dataset.conferma !== 'si') return;
        b.dataset.conferma = '';
        b.textContent = prima;
        b.classList.remove('g-in-conferma');
        document.removeEventListener('pointerdown', altrove, true);
      };
      const altrove = ev => { if (ev.target !== b) torna(); };
      setTimeout(torna, SECONDO_TOCCO_MS);
      setTimeout(() => document.addEventListener('pointerdown', altrove, true), 0);
      return;
    }
    b.dataset.conferma = '';
    azione();
  }

  async function salvaPersona(p, modifiche, riga, casella) {
    const nuova = { livelli: { ...livelliDi(p) }, caselle: [...caselleDi(p)], ...p, ...modifiche };
    try {
      // Dalla 0.63.0 si salvano livelli e caselle, senza moduli né ruoli: il
      // server ricava questi ultimi (funzioni/src/livelli.js, ruoliDaLivelli).
      const r = await chiamaAccesso('persona', {
        id: p.id, nome: nuova.nome, ufficio: nuova.ufficio, tipo: nuova.tipo, attiva: nuova.attiva, livelli: nuova.livelli, caselle: nuova.caselle,
      });
      Object.assign(p, {
        moduli: r.persona.moduli, ruoli: r.persona.ruoli, livelli: r.persona.livelli || nuova.livelli, caselle: r.persona.caselle || nuova.caselle, attiva: r.persona.attiva, convertita: true, cosaCambia: [],
      });
      // Il proprio dispositivo cambia: lo stato locale si ricontrolla.
      aggiornaAccesso().catch(() => null);
      return true;
    } catch (e) {
      if (casella) casella.checked = !casella.checked;
      esitoSotto(riga, frase(e));
      return false;
    }
  }

  function ridisegnaPersona(p, salvata = '') {
    const box = el.querySelector(`.g-persona[data-persona="${CSS.escape(p.id)}"]`);
    if (!box) { disegna(); return; }
    box.outerHTML = dentroPersona(p);
    // La riga chiusa (moduli e dispositivi) cambia con lei.
    for (const t of el.querySelectorAll(`[data-apri="${CSS.escape(p.id)}"] .persona-testa`)) t.outerHTML = testaPersona(p);
    collega();
    if (salvata) {
      const s = el.querySelector(`.g-persona[data-persona="${CSS.escape(p.id)}"] [data-riga="${salvata}"] .g-salvato`);
      if (s) {
        s.classList.remove('nascosto');
        setTimeout(() => s.classList.add('nascosto'), SALVATO_MS);
      }
    }
  }

  // «✓ Salvato» + «Annulla» accanto al modulo appena tolto, per 5 secondi: Annulla riscrive i livelli di prima.
  const ANNULLA_MODULO_MS = 5000;
  function mostraAnnullaModulo(p, modulo, livelliPrima) {
    const riga = el.querySelector(`.g-persona[data-persona="${CSS.escape(p.id)}"] [data-riga="moduli-${CSS.escape(modulo)}"]`);
    if (!riga) return;
    const s = riga.querySelector('.g-salvato');
    s.classList.remove('nascosto');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-secondario btn-riga g-annulla-modulo';
    b.dataset.annullaModulo = modulo;
    b.textContent = 'Annulla';
    s.after(b);
    const togli = () => { if (s.isConnected) s.classList.add('nascosto'); b.remove(); };
    const t = setTimeout(togli, ANNULLA_MODULO_MS);
    b.onclick = async () => {
      clearTimeout(t);
      b.disabled = true;
      const ok = await salvaPersona(p, { livelli: livelliPrima }, riga);
      if (ok) ridisegnaPersona(p, `moduli-${modulo}`);
      else togli();
    };
  }

  async function letto(testo) {
    const m = new RegExp(`^(?:${PREFISSO_QR}|${PREFISSO_QR_STATO_FATTURE}):([A-Za-z0-9_-]{43}):([${ALFABETO_CODICE}]{6})$`).exec(String(testo).trim());
    const dove = el.querySelector('#g-esito-qr');
    if (!m) {
      dove.innerHTML = '<p class="avviso avviso-attenzione">Questo non è il codice QR di una richiesta.</p>';
      return;
    }
    await ricarica();
    const r = pagina.dati && pagina.dati.inAttesa.find(x => x.dispositivo === m[1]);
    if (!r) {
      el.querySelector('#g-esito-qr').innerHTML = '<p class="avviso avviso-attenzione">Nessuna richiesta in attesa per questo dispositivo: deve registrarsi di nuovo.</p>';
      return;
    }
    pagina.trovata = { dispositivo: m[1], codice: m[2] };
    disegna();
    const riga = el.querySelector(`[data-richiesta="${CSS.escape(m[1])}"]`);
    if (riga) riga.scrollIntoView({ block: 'center' });
  }

  let flusso = null;
  let lettoreAttivo = false;
  const chiudiLettore = () => {
    lettoreAttivo = false;
    if (flusso) flusso.getTracks().forEach(t => t.stop());
    flusso = null;
    const l = el.querySelector('#g-lettore');
    if (l) l.classList.add('nascosto');
  };
  window.addEventListener('hashchange', chiudiLettore, { once: true });

  function collega() {
    if (!viva()) return;
    // L'invito usato: «✓ Registrato» accanto al dispositivo nuovo per 3 secondi.
    if (pagina.registrato) {
      setTimeout(() => {
        pagina.registrato = '';
        const s = el.querySelector('#g-registrato');
        if (s) s.remove();
      }, SALVATO_MS);
    }
    // I QR degli inviti creati da qui.
    for (const q of el.querySelectorAll('[data-qr-invito]')) {
      const box = q.closest('.g-invito');
      const p = personaDi(box.closest('.g-persona').dataset.persona);
      disegnaQrInvito(q, linkInvito(segretoDi(q.dataset.qrInvito), p.firma));
    }
    // Invita un dispositivo
    for (const b of el.querySelectorAll('[data-invita]')) {
      b.onclick = async () => {
        const riga = b.closest('.g-invita-riga') || b.closest('.g-invito');
        const p = personaDi(b.dataset.invita);
        b.disabled = true;
        esitoSotto(riga, '');
        try {
          const r = await chiamaAccesso('invita', { persona: p.id });
          ricordaInvito(r.id, r.invito);
          pagina.attesi[r.id] = { idPersona: p.id, dispositivi: p.dispositivi.map(d => d.dispositivo) };
          pagina.dati.inviti = [...pagina.dati.inviti.filter(i => i.idPersona !== p.id), { id: r.id, persona: r.persona || p.firma, idPersona: p.id, scade: r.scade }]
            .sort((a, c) => a.scade.localeCompare(c.scade));
          disegna();
          rileggiPiuTardi();
        } catch (e) {
          esitoSotto(riga, frase(e));
          b.disabled = false;
        }
      };
    }
    // Copia il link: «✓ Copiato» per 3 secondi.
    for (const b of el.querySelectorAll('[data-copia-invito]')) {
      b.onclick = async () => {
        const box = b.closest('.g-invito');
        const p = personaDi(box.closest('.g-persona').dataset.persona);
        esitoSotto(box, '');
        try {
          await navigator.clipboard.writeText(linkInvito(segretoDi(box.dataset.invito), p.firma));
        } catch {
          esitoSotto(box, FRASE_COPIA_NO);
          return;
        }
        b.textContent = '✓ Copiato';
        setTimeout(() => { if (b.isConnected) b.textContent = 'Copia il link'; }, SALVATO_MS);
      };
    }
    // Copia il messaggio: stesso «✓ Copiato» per 3 secondi.
    for (const b of el.querySelectorAll('[data-copia-messaggio]')) {
      b.onclick = async () => {
        const box = b.closest('.g-invito');
        esitoSotto(box, '');
        try {
          await navigator.clipboard.writeText(box.querySelector('#g-messaggio-testo').textContent);
        } catch {
          esitoSotto(box, FRASE_COPIA_NO);
          return;
        }
        b.textContent = '✓ Copiato';
        setTimeout(() => { if (b.isConnected) b.textContent = 'Copia il messaggio'; }, SALVATO_MS);
      };
    }
    // Annulla l'invito: un tocco (dal riquadro della persona o da «Inviti aperti»).
    for (const b of el.querySelectorAll('[data-annulla-invito]')) {
      b.onclick = async () => {
        const riga = b.closest('.g-invito, .g-riga-invito');
        const id = b.dataset.annullaInvito;
        b.disabled = true;
        esitoSotto(riga, '');
        try {
          await chiamaAccesso('annullaInvito', { invito: id });
          delete pagina.attesi[id];
          pagina.dati.inviti = pagina.dati.inviti.filter(i => i.id !== id);
          dimenticaInviti(pagina.dati.inviti.map(i => i.id));
          disegna();
        } catch (e) {
          esitoSotto(riga, frase(e));
          b.disabled = false;
        }
      };
    }
    // Il nome in «Inviti aperti» apre la persona.
    for (const b of el.querySelectorAll('[data-apri-invito]')) {
      b.onclick = () => {
        pagina.aperta = b.dataset.apriInvito;
        disegna();
        const dove = el.querySelector(`.g-persona[data-persona="${CSS.escape(pagina.aperta)}"] .g-invito`)
          || el.querySelector(`.g-persona[data-persona="${CSS.escape(pagina.aperta)}"]`);
        if (dove) dove.scrollIntoView({ block: 'center' });
      };
    }
    // «Cosa cambia coi livelli nuovi» (0.63.0, §10): il nome apre la persona;
    // «Conferma» e «Conferma tutte» scrivono i livelli già ricavati dal server.
    for (const b of el.querySelectorAll('[data-apri-cambia]')) {
      b.onclick = () => {
        pagina.aperta = b.dataset.apriCambia;
        disegna();
        const dove = el.querySelector(`.g-persona[data-persona="${CSS.escape(pagina.aperta)}"]`);
        if (dove) dove.scrollIntoView({ block: 'center' });
      };
    }
    const confermaLivelli = async (ids, b, riga) => {
      b.disabled = true;
      esitoSotto(riga, '');
      try {
        const r = await chiamaAccesso('conferma', { persone: ids });
        for (const id of [...ids, ...((r && r.confermate) || [])]) {
          const p = personaDi(id);
          if (p) Object.assign(p, { convertita: true, cosaCambia: [] });
        }
        disegna();
      } catch (e) {
        b.disabled = false;
        esitoSotto(riga, frase(e));
      }
    };
    for (const b of el.querySelectorAll('[data-conferma-livelli]')) {
      b.onclick = () => confermaLivelli([b.dataset.confermaLivelli], b, b.closest('.g-cosa-cambia-riga'));
    }
    const tutte = el.querySelector('#g-conferma-tutte');
    if (tutte) {
      tutte.onclick = () => confermaLivelli([...el.querySelectorAll('[data-conferma-livelli]')].map(x => x.dataset.confermaLivelli), tutte, el.querySelector('#g-cosa-cambia'));
    }
    // Inquadra
    const inquadra = el.querySelector('#g-inquadra');
    inquadra.onclick = async () => {
      const dove = el.querySelector('#g-esito-qr');
      dove.innerHTML = '';
      if (!('BarcodeDetector' in window)) {
        dove.innerHTML = '<p class="avviso avviso-attenzione">Questo browser non legge i codici QR: scrivi il codice nella richiesta.</p>';
        return;
      }
      let lettore;
      try {
        const formati = await window.BarcodeDetector.getSupportedFormats();
        if (!formati.includes('qr_code')) throw new Error('qr_code non supportato');
        lettore = new window.BarcodeDetector({ formats: ['qr_code'] });
        flusso = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      } catch {
        dove.innerHTML = '<p class="avviso avviso-attenzione">Fotocamera o lettore dei QR non disponibili: scrivi il codice nella richiesta.</p>';
        return;
      }
      const video = el.querySelector('#g-video');
      video.srcObject = flusso;
      el.querySelector('#g-lettore').classList.remove('nascosto');
      await video.play().catch(() => {});
      lettoreAttivo = true;
      const giro = async () => {
        if (!lettoreAttivo) return;
        try {
          const codici = await lettore.detect(video);
          if (codici.length > 0) {
            chiudiLettore();
            await letto(codici[0].rawValue);
            return;
          }
        } catch { /* fotogramma non pronto */ }
        setTimeout(giro, 250);
      };
      giro();
    };
    el.querySelector('#g-chiudi-lettore').onclick = chiudiLettore;

    // Abilita
    for (const b of el.querySelectorAll('[data-abilita]')) {
      b.onclick = async () => {
        const riga = b.closest('.g-riga');
        const letto = riga.querySelector('.codice-letto');
        const campo = riga.querySelector('[data-codice-di]');
        const codice = String(letto ? letto.dataset.codice : (campo && campo.value) || '').trim().toUpperCase();
        const persona = riga.querySelector('[data-persona-di]').value;
        if (!persona) { esitoSotto(riga, 'Scegli la persona.'); return; }
        if (!CODICE_VALIDO.test(codice)) { esitoSotto(riga, 'Codice sbagliato: rileggilo sul suo schermo.'); return; }
        b.disabled = true;
        esitoSotto(riga, '');
        try {
          await chiamaAccesso('abilita', { dispositivo: b.dataset.abilita, codice, persona });
          pagina.trovata = null;
          await ricarica();
        } catch (e) {
          esitoSotto(riga, e.caso === 'codice_diverso' ? 'Codice sbagliato: rileggilo sul suo schermo.' : frase(e));
          b.disabled = false;
        }
      };
    }
    // Assegna
    for (const b of el.querySelectorAll('[data-assegna]')) {
      b.onclick = async () => {
        const riga = b.closest('.g-riga');
        const persona = riga.querySelector('[data-assegna-a]').value;
        if (!persona) { esitoSotto(riga, 'Scegli la persona.'); return; }
        b.disabled = true;
        try {
          await chiamaAccesso('assegna', { dispositivo: b.dataset.assegna, persona });
          await ricarica();
        } catch (e) {
          esitoSotto(riga, frase(e));
          b.disabled = false;
        }
      };
    }
    // Persone: aprire (PC: la colonna di destra; telefono: la scheda)
    for (const v of el.querySelectorAll('button[data-apri]')) {
      v.onclick = () => {
        pagina.aperta = v.dataset.apri;
        disegna();
        // La scheda si apre in testa, non in fondo (n. 69): la colonna di destra torna in cima.
        const scheda = el.querySelector('#g-persona-aperta');
        if (scheda) scheda.scrollIntoView({ block: 'start' });
      };
    }
    for (const det of el.querySelectorAll('details[data-apri]')) {
      det.ontoggle = () => {
        if (!det.open) {
          if (pagina.aperta === det.dataset.apri) pagina.aperta = '';
          return;
        }
        const p = personaDi(det.dataset.apri);
        const dentro = det.querySelector('.g-dentro');
        if (p && !dentro.firstElementChild) {
          pagina.aperta = p.id;
          dentro.innerHTML = dentroPersona(p);
          collega();
        }
      };
    }
    // Moduli (spunta), livelli e caselle: si salvano al tocco, «Salvato» accanto.
    // Un modulo acceso parte dal livello più basso che ha; spento, perde il livello.
    for (const c of el.querySelectorAll('.g-persona input[type="checkbox"]')) {
      c.onchange = async () => {
        const p = personaDi(c.closest('.g-persona').dataset.persona);
        const riga = c.closest('.g-interruttore-riga');
        esitoSotto(riga, '');
        const k = c.dataset.chiave;
        let modifiche;
        const livelliPrima = { ...livelliDi(p) };
        if (c.dataset.gruppo === 'moduli') {
          const livelli = { ...livelliDi(p) };
          if (c.checked) livelli[k] = livelliModulo(k)[0]; else delete livelli[k];
          modifiche = { livelli };
        } else {
          const caselle = new Set(caselleDi(p));
          if (c.checked) caselle.add(k); else caselle.delete(k);
          modifiche = { caselle: [...caselle] };
        }
        c.disabled = true;
        const ok = await salvaPersona(p, modifiche, riga, c);
        c.disabled = false;
        if (ok && c.dataset.gruppo === 'moduli' && !c.checked) {
          // Una spunta che TOGLIE un modulo: «✓ Salvato» e «Annulla» per 5 secondi (n. 34).
          ridisegnaPersona(p);
          mostraAnnullaModulo(p, k, livelliPrima);
        } else if (ok) ridisegnaPersona(p, `${c.dataset.gruppo}-${k}`);
      };
    }
    for (const b of el.querySelectorAll('.g-persona [data-livello]')) {
      b.onclick = async () => {
        const p = personaDi(b.closest('.g-persona').dataset.persona);
        const m = b.dataset.modulo;
        if (livelliDi(p)[m] === b.dataset.livello) return;
        const riga = b.closest('.g-interruttore-riga');
        esitoSotto(riga, '');
        const bottoni = riga.querySelectorAll('[data-livello]');
        for (const x of bottoni) x.disabled = true;
        const ok = await salvaPersona(p, { livelli: { ...livelliDi(p), [m]: b.dataset.livello } }, riga);
        for (const x of bottoni) x.disabled = false;
        if (ok) ridisegnaPersona(p, `moduli-${m}`);
      };
    }
    // Dispositivi: rinomina, riassegna, revoca
    for (const b of el.querySelectorAll('[data-rinomina]')) {
      b.onclick = () => {
        const riga = b.closest('.g-riga');
        const attuale = riga.querySelector('.g-riga-nome').textContent;
        riga.querySelector('.g-aperto').innerHTML = `
          <div class="campo"><label for="g-nome-${h(b.dataset.rinomina)}">Nome del dispositivo</label><input id="g-nome-${h(b.dataset.rinomina)}" type="text" maxlength="40" value="${h(attuale)}"></div>
          <div class="gruppo-pulsanti g-comandi"><button class="btn btn-secondario btn-riga" type="button" data-salva-nome>Salva il nome</button><button class="btn btn-secondario btn-riga" type="button" data-annulla>Annulla</button></div>`;
        riga.querySelector('[data-annulla]').onclick = () => { riga.querySelector('.g-aperto').innerHTML = ''; esitoSotto(riga, ''); };
        riga.querySelector('[data-salva-nome]').onclick = async ev => {
          ev.currentTarget.disabled = true;
          try {
            await chiamaAccesso('rinomina', { dispositivo: b.dataset.rinomina, nome: riga.querySelector('input').value.trim() });
            await ricarica();
          } catch (e) {
            esitoSotto(riga, frase(e));
            if (ev.currentTarget) ev.currentTarget.disabled = false;
          }
        };
      };
    }
    for (const b of el.querySelectorAll('[data-riassegna]')) {
      b.onclick = () => {
        const riga = b.closest('.g-riga');
        riga.querySelector('.g-aperto').innerHTML = `
          <div class="campo"><label for="g-riassegna-${h(b.dataset.riassegna)}">Persona</label><select id="g-riassegna-${h(b.dataset.riassegna)}">${opzioniPersona(pagina.dati.persone)}</select></div>
          <div class="gruppo-pulsanti g-comandi"><button class="btn btn-secondario btn-riga" type="button" data-conferma-riassegna>Riassegna</button></div>`;
        riga.querySelector('[data-conferma-riassegna]').onclick = async ev => {
          const persona = riga.querySelector('select').value;
          if (!persona) { esitoSotto(riga, 'Scegli la persona.'); return; }
          ev.currentTarget.disabled = true;
          try {
            await chiamaAccesso('assegna', { dispositivo: b.dataset.riassegna, persona });
            await ricarica();
          } catch (e) {
            esitoSotto(riga, frase(e));
          }
        };
      };
    }
    for (const b of el.querySelectorAll('[data-revoca]')) {
      b.onclick = () => dueTocchi(b, 'Conferma la revoca', async () => {
        const riga = b.closest('.g-riga');
        b.disabled = true;
        try {
          await chiamaAccesso('revoca', { dispositivo: b.dataset.revoca });
          await ricarica();
        } catch (e) {
          esitoSotto(riga, frase(e));
          b.disabled = false;
          b.textContent = 'Revoca';
          b.classList.remove('g-in-conferma');
        }
      });
    }
    // Disattiva (due tocchi) e riattiva (uno)
    for (const b of el.querySelectorAll('[data-disattiva], [data-riattiva]')) {
      const fondo = b.closest('.g-fondo-persona');
      const p = personaDi(b.closest('.g-persona').dataset.persona);
      const fai = async attiva => {
        b.disabled = true;
        if (await salvaPersona(p, { attiva }, fondo)) disegna();
        else b.disabled = false;
      };
      b.onclick = b.hasAttribute('data-disattiva') ? () => dueTocchi(b, 'Conferma: disattiva', () => fai(false)) : () => fai(true);
    }
    // Aggiungi una persona
    const aggiungi = el.querySelector('#g-aggiungi');
    if (aggiungi) aggiungi.onclick = () => { pagina.aggiungi = true; disegna(); el.querySelector('#g-nuovo-nome').focus(); };
    for (const t of el.querySelectorAll('[data-tipo]')) {
      t.onclick = () => { for (const a of el.querySelectorAll('[data-tipo]')) a.setAttribute('aria-checked', a === t ? 'true' : 'false'); };
    }
    const conferma = el.querySelector('#g-aggiungi-conferma');
    if (conferma) {
      conferma.onclick = async () => {
        const form = el.querySelector('#g-form-aggiungi');
        const tipo = (el.querySelector('[data-tipo][aria-checked="true"]') || {}).dataset.tipo || 'persona';
        // Il nome vuoto si dice qui, senza andare al server (dalla 0.62.0, prova a
        // occhi nuovi, rilievo 67: tornava «payload_incompleto, HTTP 400»).
        if (!el.querySelector('#g-nuovo-nome').value.trim()) {
          esitoSotto(form, FRASE_NOME_MANCANTE);
          el.querySelector('#g-nuovo-nome').focus();
          return;
        }
        conferma.disabled = true;
        try {
          const r = await chiamaAccesso('persona', {
            nome: el.querySelector('#g-nuovo-nome').value.trim(), ufficio: el.querySelector('#g-nuovo-ufficio').value.trim(), tipo, livelli: {}, caselle: [], attiva: true,
          });
          pagina.aggiungi = false;
          pagina.aperta = r.persona.id;
          await ricarica();
        } catch (e) {
          esitoSotto(form, frase(e));
          conferma.disabled = false;
        }
      };
    }
    // Solo dispositivi registrati: spegnere subito, accendere con conferma.
    for (const t of el.querySelectorAll('[data-solo]')) {
      t.onclick = async () => {
        const vuole = t.dataset.solo === 'acceso';
        if (vuole === Boolean(pagina.dati.soloRegistrati) && !pagina.conferma) return;
        if (vuole) { pagina.conferma = true; disegna(); return; }
        pagina.conferma = false;
        await cambiaInterruttore(false);
      };
    }
    const accendi = el.querySelector('#g-accendi');
    if (accendi) accendi.onclick = () => cambiaInterruttore(true);
    const annulla = el.querySelector('#g-annulla');
    if (annulla) annulla.onclick = () => { pagina.conferma = false; disegna(); };
    // Registro: si legge quando lo si apre.
    const registro = el.querySelector('#g-registro');
    registro.ontoggle = async () => {
      if (!registro.open) return;
      const dove = el.querySelector('#g-registro-righe');
      dove.innerHTML = '<p class="tenue">Lettura&hellip;</p>';
      try {
        const r = await chiamaAccesso('registro');
        dove.innerHTML = r.registro.length ? r.registro.map(x => `<p class="g-registro-riga">${h(rigaRegistro(x))}</p>`).join('') : '<p class="tenue">Nessuna modifica.</p>';
      } catch (e) {
        // Una lettura: niente «Non salvato».
        dove.innerHTML = `<p class="avviso avviso-errore">${h(fraseAccesso(e))}</p>`;
      }
    };
  }

  async function cambiaInterruttore(acceso) {
    const sezione = el.querySelector('#g-interruttore');
    try {
      const r = await chiamaAccesso('interruttore', { acceso });
      pagina.dati.soloRegistrati = r.soloRegistrati;
      pagina.conferma = false;
      disegna();
    } catch (e) {
      const dove = sezione && sezione.querySelector('#g-esito-interruttore');
      if (dove) dove.innerHTML = `<p class="avviso avviso-errore g-errore-riga">${h(frase(e))}</p>`;
    }
  }

  await ricarica();
}
