// Modulo Segnalazioni (dalla 0.43.0).
//
// Fonte: la registrazione del 26/10/2026 fra Francesco e Paolo e le otto
// decisioni di Francesco del 20/11/2026; previsione approvata il 20/11/2026
// (versione 2). Il giro:
//   - il primo che passa da un alloggio o da una parte comune apre la
//     segnalazione, con un testo (anche dettato) e le foto che servono (dalla
//     0.44.0 senza limite: ogni foto parte da sola, dopo il suo passo);
//   - poi la chiude, o la passa a un altro: «ho fatto la mia parte, deve
//     passare X»;
//   - chi deve intervenire la trova IN CIMA ALL'APP, appena la apre («Tocca a
//     te»): niente mail, niente Teams;
//   - ogni passo resta tracciato sul server.
// Fase, attività e «a carico di» NON li sceglie chi apre: li propone l'IA nel
// giro delle 20:00 e li conferma Francesco. Per questo qui non c'è nessun menù
// della fase.
import { aDavanti } from '../../core/parole.js';
import { mettiComandoCaso } from '../../core/storico-server.js';
import * as coda from './coda.js';
import * as invio from './invio.js';
import {
  impostazioniSegnalazioni, salvaImpostazioniSegnalazioni, configurato, elencoSalvato, storiaSalvata,
  normalizzaEndpoint, cambiate, togliCambiata,
} from './impostazioni.js';
import { vistaConfigura, vistaCondividi, configurazione } from './configurazione.js';
import { collegaDettatura } from './dettatura.js';
import { preparaFoto } from './immagini.js';
import { impostazioniApp, scappaHtml } from '../../core/impostazioni.js';
import { personaDelDispositivo, haRuolo, moduloAcceso, tipoDispositivo, supervisiona, esterno } from '../../core/accesso.js';
import { naviga } from '../../core/router.js';
import { daPc } from '../../core/schermo.js';
import { riquadroRiepilogo, MASSIME_RIGHE } from '../../core/home.js';
import { creaVistaPc } from './da-pc.js';
import { OPERATORI } from '../../core/operatori.js';
import { CANTIERI, etichettaCantiere } from '../../core/cantieri.js';
import {
  anagraficaNota, eUrbanizzazione, unitaDi, pianiDi, corpiDistinti, scaleDi, etichettaScala,
} from '../../core/anagrafica.js';
import { messaggioSalvataggio, fraseMancanti } from '../../core/errori.js';
import { registraAccessoServer } from '../../core/storico-server.js';
import { miniatureSegnalazione, unaMiniatura, FRASI_FOTO } from '../../core/foto-server.js';
import {
  todoDelPasso, righeTodo, cambiaScadenza, scadenzaDaCampo, dicituraTodo,
  previsioneTodo, todoDelTelefono, righeTodoTelefono, FRASI_STATO_TODO, scadenzaDaDataPrevista, rigaTodoDelPasso,
} from './todo.js';
import { sezioneNotifiche, attivaNotifiche } from './notifiche.js';
import { mostraAnnulla, SECONDI_ANNULLA } from './annulla.js';
import { confermaFatto } from '../../core/conferma.js';
import { paroleInCoda } from '../../core/coda-invio.js';
import { quando } from '../../core/orario.js';
import { nascondiTecnico, tecnicoDi, FRASE_ELENCO_NON_AGGIORNATO } from '../../core/tecnico.js';
import {
  datiTecnici, aggiornaStatoCollegamento, seguiConferma, mostraConferma, fraseNonCollegatoHtml,
} from '../../core/dati-tecnici.js';
import {
  assicuraStileFoto, aGruppi, cellaMiniatura, apriVisore, MINIATURE_INSIEME, avvisaFotoNonCaricate,
} from '../../core/foto-vista.js';

const ROTTA = '#/segnalazioni';
// Ogni quanto, al massimo, l'apertura dell'app rilegge l'elenco dal server.
const RILETTURA_MINIMA_MS = 60 * 1000;

function assicuraStile() {
  // Miniature e foto intera della scheda: il loro foglio sta nella shell.
  assicuraStileFoto();
  if (!document.getElementById('stile-segnalazioni')) {
    const collegamento = document.createElement('link');
    collegamento.id = 'stile-segnalazioni';
    collegamento.rel = 'stylesheet';
    collegamento.href = './modules/segnalazioni/segnalazioni.css';
    document.head.appendChild(collegamento);
  }
  // Da PC (0.53.0): l'elenco e la scheda a due colonne. Il foglio vale solo da 1024 px.
  if (!document.getElementById('stile-segnalazioni-pc')) {
    const pc = document.createElement('link');
    pc.id = 'stile-segnalazioni-pc';
    pc.rel = 'stylesheet';
    pc.href = './modules/segnalazioni/da-pc.css';
    document.head.appendChild(pc);
  }
}

// --- Piccoli aiuti ---------------------------------------------------------------

// Testi della 0.63.0 (§8), provvisori: vanno al Designer per la rilettura.
// Dalla 0.66.5 non c'è più «Lavoro finito, lo controlla» (un solo «Passa»).
export const FRASE_DATA_PREVISTA = 'Data prevista dell\'intervento (facoltativa)';
// Dalla 0.66.5, i due gruppi dell'elenco unico di «Passa» (testi del Designer,
// 15/12/2026): in cima chi supervisiona le Segnalazioni nel gestionale.
export const GRUPPO_RESPONSABILI = 'Possono chiudere';
export const GRUPPO_TUTTI = 'Altri';

const io = () => impostazioniApp.autore;
// Dalla 0.57.0, su un dispositivo registrato (sempre chiamate col nome di chi
// usa l'app): i ruoli della persona (`apre`, `coordina`), che il server
// ricontrolla dalla firma. Dalla 0.63.0 chi non è registrato non apre e non
// coordina: niente elenchi di nomi.
const daPersona = nome => personaDelDispositivo() && personaDelDispositivo().firma === nome;
// Le frasi di chi non può aprire (0.63.0): testi definitivi del Designer
// (ritorno del 09/12/2026 alle 22:04). Telefono o PC come nelle C19 (R8).
export const FRASI_APRIRE = {
  nonRegistrato: 'Per aprire segnalazioni, registra questo telefono.',
  nonRegistratoPc: 'Per aprire segnalazioni, registra questo PC.',
  apriImpostazioni: 'Apri le impostazioni',
  senzaPermesso: 'Non puoi aprire segnalazioni: se ti serve, chiedi a Francesco.',
  elenco: 'Quelle che toccano a te sono nell\'elenco.',
};
export const puoAprire = nome => Boolean(daPersona(nome) && haRuolo('apre'));
// Dalla 0.63.0 (consegna §8 e §9 B) chi coordina è chi supervisiona le
// Segnalazioni: chiude, risolve e riapre. Lo dice il server; il ruolo
// `coordina` resta, ricavato dal livello, per le risposte di prima.
// Dalla 0.63.0 (§12) chi non è registrato non coordina: niente elenco di nomi.
export const coordina = nome => Boolean(daPersona(nome) && (haRuolo('coordina') || supervisiona('segnalazioni')));

// Le date dal server sono 14 cifre AAAAMMGGHHMMSS (il server non passa mai al
// connettore un valore che somigli a una data). A video «GG/MM/AAAA alle HH:MM».
export function dataLeggibile(cifre) {
  const t = String(cifre || '');
  if (!/^\d{12,14}$/.test(t)) return '';
  return `${t.slice(6, 8)}/${t.slice(4, 6)}/${t.slice(0, 4)} alle ${t.slice(8, 10)}:${t.slice(10, 12)}`;
}

export function giorniDa(cifre, ora = new Date()) {
  const t = String(cifre || '');
  if (!/^\d{8}/.test(t)) return null;
  const giorno = new Date(Number(t.slice(0, 4)), Number(t.slice(4, 6)) - 1, Number(t.slice(6, 8)));
  const oggi = new Date(ora.getFullYear(), ora.getMonth(), ora.getDate());
  return Math.max(0, Math.round((oggi - giorno) / 86400000));
}

function fraseGiorni(n) {
  if (n === null) return '';
  if (n === 0) return 'da oggi';
  if (n === 1) return 'da ieri';
  return `da ${n} giorni`;
}

// Dove: l'unità per un alloggio, la descrizione per una parte comune.
export function luogo(s) {
  if (s.ambito === 'Alloggio') return s.unita ? `alloggio ${s.unita}` : 'alloggio';
  return s.parteComune || 'parti comuni';
}

// Il titolo (dalla 0.46.0, obbligatorio all'apertura, fino a 40 caratteri).
// Le segnalazioni aperte prima non ce l'hanno: si mostrano le prime parole del
// testo, fino a 40 caratteri, tagliate a una parola intera quando si può.
export const TITOLO_MASSIMO = 40;

export function titoloDi(s) {
  const titolo = String(s.titolo || '').trim();
  if (titolo) return titolo.slice(0, TITOLO_MASSIMO);
  const testo = String(s.testo || '').replace(/\s+/g, ' ').trim();
  if (testo.length <= TITOLO_MASSIMO) return testo;
  const taglio = testo.slice(0, TITOLO_MASSIMO);
  const spazio = taglio.lastIndexOf(' ');
  return `${(spazio >= 15 ? taglio.slice(0, spazio) : taglio).trim()}…`;
}

// La «zona» di una segnalazione per il filtro «Alloggio»: l'alloggio, oppure
// le parti comuni (che comprendono tutto il cantiere: «Tutto l'edificio»). Un solo
// luogo per tutto il cantiere, decisione di Francesco del 02/12/2026: `TuttoCantiere`
// l'app non lo manda; il filtro lo offre solo se arrivasse nei dati.
export function zonaDi(s) {
  if (s.ambito === 'Alloggio') return s.unita ? `u:${s.unita}` : 'u:';
  if (s.ambito === 'TuttoCantiere') return 'tc';
  return 'pc';
}

// La storia di una segnalazione con le foto al loro posto (dalla 0.44.0). Ogni
// foto è una riga `foto` sul server; a video non compare da sola: si conta nel
// passo a cui appartiene («Apertura · Paolo · … · 5 foto»), riconosciuto da
// `idPasso`, sommata alle foto che un passo di una 0.43.x portava dentro. Le
// foto il cui passo non è nella storia (un passo rifiutato, una storia letta a
// metà) stanno in una riga «Foto» per passo, dove compare la prima.
export function raggruppaStoria(interventi) {
  const passi = interventi.filter(i => i.azione !== 'foto');
  const perIdClient = new Map();
  const righe = [];
  for (const i of interventi) {
    if (i.azione !== 'foto') {
      const riga = { ...i, numeroFoto: Number(i.numeroFoto) || 0 };
      if (i.idClient) perIdClient.set(i.idClient, riga);
      righe.push(riga);
    }
  }
  const orfane = new Map();
  interventi.forEach((i, posizione) => {
    if (i.azione !== 'foto') return;
    const passo = i.idPasso ? perIdClient.get(i.idPasso) : null;
    if (passo) { passo.numeroFoto += 1; return; }
    const chiave = i.idPasso || `foto-${posizione}`;
    if (!orfane.has(chiave)) {
      const riga = { azione: 'foto', operatore: i.operatore || '', data: i.data || '', testo: '', passaA: '', numeroFoto: 0, posizione };
      orfane.set(chiave, riga);
    }
    orfane.get(chiave).numeroFoto += 1;
  });
  if (orfane.size === 0) return righe;
  // Le orfane al posto della loro prima foto. `righe` e `passi` vanno di pari
  // passo: la riga n è il passo n.
  const tutte = [
    ...righe.map((r, n) => ({ r, posizione: interventi.indexOf(passi[n]) })),
    ...[...orfane.values()].map(r => ({ r, posizione: r.posizione })),
  ];
  return tutte.sort((a, b) => a.posizione - b.posizione).map(({ r }) => {
    const riga = { ...r };
    delete riga.posizione;
    return riga;
  });
}

function oraLeggibile(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} alle ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// «Elenco aggiornato alle 21:02», con la data solo se non è oggi (testo deciso
// dal Designer, H6, 08/12/2026 23:38).
// Punto 16 (Designer, 09/12 10:09): se l'aggiornamento non riesce, una frase
// sola, con l'ora dell'elenco che si vede; il codice resta nel title.
export function fraseElencoNonAggiornato(ms, errore = null, adesso = new Date()) {
  const q = ms ? quando(ms, adesso) : null;
  const frase = !q ? FRASE_ELENCO_NON_AGGIORNATO
    : q.oggi ? `Elenco non aggiornato: è quello delle ${q.ora}. Riprova tra poco.`
      : `Elenco non aggiornato: è quello del ${q.data} alle ${q.ora}. Riprova tra poco.`;
  // Un errore senza caso (rete, DNS, `Failed to fetch`): il suo messaggio è il tecnico.
  const messaggio = errore ? String(errore.message || '') : '';
  return nascondiTecnico(frase, tecnicoDi(messaggio) || (errore && !errore.caso ? messaggio : ''));
}
// Seconda revisione 0.62.0, B1: la frase sola vale anche quando la risposta
// non arriva (rete, DNS, scadenza), non solo per la risposta non 2xx. I casi
// con una frase propria (identità, configurazione) restano com'erano.
export const senzaElencoNuovo = errore => Boolean(errore) && (errore.caso === 'elenco_non_aggiornato' || !errore.caso);
export function fraseElencoAggiornato(ms, adesso = new Date()) {
  const q = quando(ms, adesso);
  return q.oggi ? `Elenco aggiornato alle ${q.ora}` : `Elenco aggiornato il ${q.data} alle ${q.ora}`;
}

// Le segnalazioni come le vede il telefono: quelle del server, più quelle
// aperte da qui e non ancora arrivate, con i passi in coda già applicati. Così
// una segnalazione appena passata a Enzo sparisce subito da «Tocca a te» di chi
// l'ha passata, invece di restarci finché il passo non arriva.
//
// Dalla 0.50.1: un'apertura già arrivata al server ricostruisce la segnalazione
// solo finché l'elenco non è stato riletto dopo il suo arrivo. Se l'elenco
// letto dopo (oltre il margine) non la contiene, per il server non c'è più:
// tolta in ufficio, o chiusa da più di 30 giorni. Prima la ricostruiva per
// sempre, e «Ho capito, togli» sulla chiusura rifiutata la rimetteva in «Tocca
// a te» (telefono di Francesco, 04/12/2026: un giro chiudi → rifiuto → togli).
// Il margine copre una lettura partita prima che l'apertura arrivasse.
export const MARGINE_ELENCO_MS = 2 * 60 * 1000;

export function segnalazioniDelTelefono(dalServer, elementi, lettoIl = 0) {
  const perId = new Map(dalServer.map(s => [s.idSegnalazione, { ...s }]));
  const sparitaDalServer = p => p.stato === 'inviata' && p.inviatoIl > 0 && lettoIl > p.inviatoIl + MARGINE_ELENCO_MS;
  // Le foto (dalla 0.44.0 elementi a sé) non cambiano lo stato: contano solo
  // nel numero delle foto di una segnalazione aperta da qui e non ancora arrivata.
  // Dalla 0.48.0 anche il to do è un elemento a sé, e non cambia lo stato.
  const passi = elementi.filter(p => !invio.eAccessorio(p));
  const fotoLocali = idSeg => elementi.filter(p => invio.eFoto(p) && p.idSegnalazione === idSeg
    && !(p.stato === 'inviata' && invio.RIFIUTI_DEFINITIVI[p.esitoServer])).length;
  // Dalla 0.49.1: una segnalazione che il server ha detto tolta (un suo passo è
  // stato rifiutato con `segnalazione_tolta`) non si ricostruisce dall'apertura
  // rimasta in coda: resterebbe in «Tocca a te» per sempre.
  const tolte = new Set(elementi.filter(p => p.esitoServer === 'segnalazione_tolta').map(p => p.idSegnalazione));
  for (const p of passi) {
    if (p.stato === 'inviata' && p.esitoServer !== 'ok' && p.esitoServer !== 'gia_presente') continue;
    let s = perId.get(p.idSegnalazione);
    if (p.azione === 'apertura' && !s && !tolte.has(p.idSegnalazione) && !sparitaDalServer(p)) {
      s = {
        id: null, idSegnalazione: p.idSegnalazione, commessa: p.commessa, ambito: p.ambito, piano: p.piano,
        unita: p.unita, parteComune: p.parteComune, titolo: p.titolo || '', testo: p.testo, apertaDa: p.autore, apertaIl: '',
        stato: 'Aperta', toccaA: p.passaA || p.autore, numeroFoto: (p.foto || []).length + fotoLocali(p.idSegnalazione),
        ultimoOperatore: p.autore, ultimaNota: p.testo, locale: true,
      };
      perId.set(p.idSegnalazione, s);
    }
    if (!s || p.stato === 'inviata') continue;
    // Il passo non è ancora arrivato: si applica alla copia del telefono.
    if (p.azione === 'passaggio') s.toccaA = p.passaA;
    if (p.azione === 'chiusura') { s.stato = 'Chiusa'; s.toccaA = ''; s.chiusaDa = p.autore; }
    if (p.azione === 'riapertura') { s.stato = 'Aperta'; s.toccaA = p.passaA || p.autore; }
    s.inInvio = true;
  }
  return [...perId.values()];
}

export function toccanoA(segnalazioni, nome) {
  return segnalazioni.filter(s => s.stato === 'Aperta' && s.toccaA === nome);
}

async function statoAttuale() {
  const passi = await coda.elenca().catch(() => []);
  const elenco = elencoSalvato();
  return { passi, elenco, segnalazioni: segnalazioniDelTelefono(elenco.segnalazioni, passi, elenco.lettoIl) };
}

// --- In cima all'app: «Tocca a te» --------------------------------------------
// La Home da PC chiama questa funzione per ogni zona. Disegna subito con
// l'ultimo elenco salvato, poi lo rilegge dal server e ridisegna. Dalla 0.66.5
// la Home la chiama solo da PC (Francesco, 15/12/2026: al telefono solo le
// tessere dei moduli); `pc` resta nel contratto della shell.
let ultimaRilettura = 0;

export async function inCima(el, { pc = false, zona = 'tocca' } = {}) {
  if (!pc) { el.innerHTML = ''; return false; }
  assicuraStile();
  const disegna = async () => {
    if (!configurato() || !io()) { el.innerHTML = ''; return; }
    const { elenco, segnalazioni } = await statoAttuale();
    if (!el.isConnected) return;
    // Una zona per volta (dalla 0.63.0, consegna §11): «Tocca a te», le
    // segnalazioni che hai passato tu, «Aperte nei tuoi cantieri». «Niente tocca
    // a te» lo mette la shell quando nessun modulo ha niente in «Tocca a te».
    if (zona === 'tocca') {
      const mie = toccanoA(segnalazioni, io());
      el.innerHTML = mie.length === 0 ? ''
        : riquadroToccaATe(mie, { letto: elenco.lettoIl, titolo: 'Che toccano a te' });
    } else if (zona === 'girato') {
      el.innerHTML = riquadroPassateDaTe(passateDa(segnalazioni, io()));
    } else if (zona === 'cantieri') {
      el.innerHTML = riquadroAperteNeiCantieri(segnalazioni, io());
    }
  };
  // Da PC le zone sono tre riquadri dello stesso elenco: una lettura dal server
  // le ridisegna tutte (prima lo rileggeva chi la chiedeva per primo, e gli
  // altri restavano col vecchio).
  disegnatori.set(el, disegna);
  await disegna();
  if (configurato() && navigator.onLine && Date.now() - ultimaRilettura > RILETTURA_MINIMA_MS) {
    ultimaRilettura = Date.now();
    try {
      await invio.leggiElenco();
      for (const [dove, ridisegna] of [...disegnatori]) {
        if (dove.isConnected) await ridisegna();
        else disegnatori.delete(dove);
      }
    } catch {
      // Senza rete o col server che non risponde resta l'ultimo elenco letto,
      // con la sua ora: è quello che c'è, e lo si dice.
    }
  }
  return Boolean(configurato() && io());
}
const disegnatori = new Map();

// --- Da PC, «Hai girato tu»: le segnalazioni che hai passato (dalla 0.63.0) ------
// Consegna §11: «quello che la persona ha passato o girato ad altri e che è
// ancora aperto, con chi lo ha adesso e da quanti giorni». Dall'elenco che il
// server già manda (niente dati nuovi): aperte, l'ultimo passo è tuo e ce l'ha
// un altro. Se dopo di te l'ha passata qualcun altro, l'ultimo passo non è più
// tuo e qui non c'è: la palla non l'hai più girata tu. Più vecchie in cima.
export function passateDa(segnalazioni, nome) {
  if (!nome) return [];
  return segnalazioni
    .filter(s => s.stato === 'Aperta' && s.ultimoOperatore === nome && s.toccaA && s.toccaA !== nome)
    .sort((a, b) => pesoAttesa(b) - pesoAttesa(a) || titoloDi(a).localeCompare(titoloDi(b)));
}

export function riquadroPassateDaTe(passate) {
  return riquadroRiepilogo({
    id: 'segnalazioni-passate',
    // Dentro l'area «Segnalazioni» (0.65.0) il titolo non ripete l'area.
    titolo: 'Che hai passato',
    altri: 'segnalazioni',
    // «Vedi tutte» apre l'elenco già filtrato su «Passate da te».
    tutte: `${ROTTA}/cantiere?c=&passate=me`,
    righe: passate.map(s => ({
      href: `${ROTTA}/scheda?id=${encodeURIComponent(s.idSegnalazione)}`,
      titolo: titoloDi(s),
      sotto: `${etichettaCantiere(s.commessa)} · ${luogo(s)} · tocca a ${s.toccaA}`,
      giorni: urgenzaDi(s).giorni,
    })),
  });
}

// --- Il riquadro «Tocca a te» (dalla 0.49.0) ------------------------------------
// Rifatto da capo su richiesta di Francesco (03/12/2026: «più elegante, moderna
// e facile da capire su quali cantieri e con quale urgenza devo intervenire»).
// Le segnalazioni si raggruppano per cantiere, ognuno col suo conteggio; in
// testa una riga che dice quante, dove e quante sono ferme da tanto.
//
// L'urgenza si ricava SOLO da un dato che c'è davvero nell'elenco del server:
// i giorni dall'ultimo intervento (o dall'apertura, se nessuno è ancora
// intervenuto). Non è una priorità decisa da qualcuno — quel campo non esiste —
// ma quanto la segnalazione sta aspettando chi ha il telefono in mano. Per
// questo a video si legge «ferma da N giorni» e non «urgente». Le soglie:
// fino a 2 giorni normale, da 3 a 6 da guardare, da 7 in su ferma da più di
// una settimana. La scadenza del to do NON è nell'elenco (vive solo nella
// scheda): usarla richiederebbe un campo nuovo lato server, proposto a parte.
export const SOGLIA_ATTENZIONE = 3;
export const SOGLIA_FERMA = 7;

export function urgenzaDi(s, ora = new Date()) {
  // Un passo fatto da questo telefono e non ancora arrivato (apertura,
  // passaggio, riapertura): l'attesa che conta è quella del telefono, e una
  // riapertura di una segnalazione chiusa da dieci giorni non è «ferma».
  if (s.locale || s.inInvio) return { livello: 'invio', giorni: null };
  const giorni = giorniDa(s.ultimoIntervento || s.apertaIl, ora);
  if (giorni === null) return { livello: 'normale', giorni: null };
  if (giorni >= SOGLIA_FERMA) return { livello: 'ferma', giorni };
  if (giorni >= SOGLIA_ATTENZIONE) return { livello: 'attenzione', giorni };
  return { livello: 'normale', giorni };
}

// Più giorni di attesa, più in alto; a parità, il titolo e il codice del
// cantiere, così l'ordine non cambia da una lettura all'altra.
const pesoAttesa = s => { const u = urgenzaDi(s); return u.giorni === null ? -1 : u.giorni; };

export function gruppiToccaATe(mie) {
  const gruppi = new Map();
  for (const s of mie) {
    if (!gruppi.has(s.commessa)) gruppi.set(s.commessa, []);
    gruppi.get(s.commessa).push(s);
  }
  return [...gruppi.entries()].map(([commessa, elenco]) => {
    elenco.sort((a, b) => pesoAttesa(b) - pesoAttesa(a) || titoloDi(a).localeCompare(titoloDi(b)));
    return { commessa, elenco, attesaMassima: pesoAttesa(elenco[0]) };
  }).sort((a, b) => b.attesaMassima - a.attesaMassima || String(a.commessa).localeCompare(String(b.commessa)));
}

export function sintesiToccaATe(mie) {
  const cantieri = new Set(mie.map(s => s.commessa)).size;
  const ferme = mie.filter(s => urgenzaDi(s).livello === 'ferma').length;
  const quante = `${mie.length} ${mie.length === 1 ? 'segnalazione' : 'segnalazioni'}`;
  const dove = cantieri === 1 ? 'in 1 cantiere' : `in ${cantieri} cantieri`;
  const ferma = ferme === 0 ? ''
    : ` · ${ferme} ${ferme === 1 ? 'ferma' : 'ferme'} da più di una settimana`;
  return `${quante} ${dove}${ferma}`;
}

function fraseAttesa(u) {
  if (u.livello === 'invio') return 'in invio';
  if (u.giorni === null) return '';
  if (u.livello === 'normale') return fraseGiorni(u.giorni);
  return `ferma da ${u.giorni} giorni`;
}

const gruppoHtml = g => `
        <div class="segn-tocca-cantiere" data-commessa="${scappaHtml(g.commessa)}">
          <h3><span class="segn-tocca-nome">${scappaHtml(etichettaCantiere(g.commessa))}</span><span class="segn-tocca-numero" title="${g.elenco.length} da fare in questo cantiere">${g.elenco.length}</span></h3>
          <ul class="segn-elenco">${g.elenco.map(rigaSegnalazione).join('')}</ul>
        </div>`;

// «Che toccano a te» nella Home da PC. Dalla 0.63.0 (consegna §11, punto 2) al
// massimo MASSIME_RIGHE, le più ferme, raggruppate per cantiere; dalla 0.65.0
// (master, «Home per aree») poi «Altre N segnalazioni ›», che apre l'elenco
// filtrato su «Tocca a te». Dalla 0.66.5 non c'è più la forma del telefono
// (le ferme in vista e la riga «Altre N segnalazioni» che si apre, alternativa
// A del 04/12/2026): al telefono la Home ha solo le tessere dei moduli.
export function riquadroToccaATe(mie, { letto = '', titolo = 'Tocca a te' } = {}) {
  let visibili = mie;
  let vediTutte = '';
  if (mie.length > MASSIME_RIGHE) {
    visibili = [...mie].sort((a, b) => pesoAttesa(b) - pesoAttesa(a) || titoloDi(a).localeCompare(titoloDi(b))).slice(0, MASSIME_RIGHE);
    const resto = mie.length - MASSIME_RIGHE;
    vediTutte = `<a class="rie-tutte rie-altri" id="tocca-a-te-tutte" href="${ROTTA}/cantiere?c=&amp;tocca=me"><span>${resto === 1 ? 'Un\'altra segnalazione' : `Altre ${resto} segnalazioni`}</span><span class="rie-freccia" aria-hidden="true">›</span></a>`;
  }
  return `
    <section class="segn-tocca" id="tocca-a-te">
      <div class="segn-tocca-testa">
        <h2>${titolo} · <span class="segn-conta-testo">${mie.length}</span></h2>
      </div>
      ${gruppiToccaATe(visibili).map(gruppoHtml).join('')}
      ${vediTutte}
      <p class="tenue segn-letto">${letto ? fraseElencoAggiornato(letto) : 'Elenco non ancora letto'}</p>
    </section>`;
}

// Da PC, senza segnalazioni che ti toccano: dalla 0.63.0 «Niente tocca a te» lo
// disegna la shell (core/home.js), perché in «Tocca a te» ci sono anche altri moduli.

// Da PC, in Home sotto «Tocca a te» (dalla 0.54.0): un elenco per cantiere, col
// nome e il numero di segnalazioni aperte; ogni riga porta all'elenco filtrato
// sul cantiere, come «Aperte per cantiere» della barra. Gli stessi conti della
// barra (contaPerCantiere): una verità sola.
export function riquadroAperteNeiCantieri(segnalazioni, nome) {
  const conti = contaPerCantiere(segnalazioni, nome);
  // Dalla 0.65.0 (master, «Home per aree»): tre righe, poi «Altri N cantieri ›»;
  // il totale in `data-numero`, per il riassunto dell'area.
  const visibili = conti.slice(0, MASSIME_RIGHE);
  const resto = conti.length - visibili.length;
  const totale = conti.reduce((t, c) => t + c.aperte, 0);
  // Niente di aperto: la parte non c'è, e l'area si spegne se non ha altro.
  if (conti.length === 0) return '';
  return `
    <section class="segn-tocca segn-aperte-cantieri" id="aperte-nei-cantieri" data-numero="${totale}">
      <div class="segn-tocca-testa"><h2>Aperte nei tuoi cantieri <span class="rie-punto">·</span> <span class="rie-conta">${totale}</span></h2></div>
      <ul class="segn-elenco">${visibili.map(c => `
        <li>
          <a class="segn-aperte-riga" href="${ROTTA}/cantiere?c=${encodeURIComponent(c.commessa)}" data-commessa="${scappaHtml(c.commessa)}">
            <span class="segn-aperte-nome" title="${scappaHtml(etichettaCantiere(c.commessa))}">${scappaHtml(etichettaCantiere(c.commessa))}</span>
            <span class="segn-aperte-numero">${c.aperte} ${c.aperte === 1 ? 'aperta' : 'aperte'}</span>
            <span class="segn-freccia" aria-hidden="true">›</span>
          </a>
        </li>`).join('')}
      </ul>
      ${resto > 0 ? `<a class="rie-tutte rie-altri" id="aperte-altri" href="${ROTTA}"><span>${resto === 1 ? 'Un altro cantiere' : `Altri ${resto} cantieri`}</span><span class="rie-freccia" aria-hidden="true">›</span></a>` : ''}
    </section>`;
}

// Una riga: il titolo, sotto il luogo e da chi arriva, a destra da quanto
// aspetta. Il numero della segnalazione non c'è più (dalla 0.49.0, proposta
// 15): resta nella scheda e nei dati dell'ufficio.
// «aperta da» o «passata da» (testi decisi dal Designer, S10, 08/12/2026): l'ultimo
// passo è ancora l'apertura quando l'ha fatto chi l'ha aperta e porta la data
// o il testo dell'apertura (il server, all'apertura, scrive UltimoIntervento e
// UltimaNota uguali ad ApertaIl e Testo).
export function eAncoraApertura(s) {
  if (!s.ultimoOperatore || s.ultimoOperatore !== s.apertaDa) return false;
  if (s.ultimoIntervento && s.apertaIl) return s.ultimoIntervento === s.apertaIl;
  return (s.ultimaNota || '') === (s.testo || '');
}

// Dalla 0.66.7 (proposta 1A del Designer, 15/12/2026) la seconda riga dice a chi
// tocca, non da chi arriva: «alloggio 2B · tocca a Operaio Due», o «tocca a te»
// in semibold. Escono «passata da …», «aperta da …» e la terza riga con
// l'ultima nota (al telefono il tetto è di due righe): l'ultimo passaggio sta
// in cima alla scheda. «Cambiata» (pillola grigia, al posto dell'età) quando
// dall'ultima lettura un altro ha cambiato chi la tiene; sparisce aprendola.
export function rigaSegnalazione(s) {
  const u = urgenzaDi(s);
  const cambiata = s.stato === 'Aperta' && u.livello !== 'invio' && cambiate().has(s.idSegnalazione);
  const attesa = cambiata ? 'Cambiata' : fraseAttesa(u);
  const tuo = Boolean(s.toccaA) && s.toccaA === io();
  const tocca = s.stato === 'Aperta' && s.toccaA
    ? ` <span class="segn-parte">· <span class="segn-nome segn-tocca-a${tuo ? ' segn-tocca-te' : ''}">tocca a ${tuo ? 'te' : scappaHtml(s.toccaA)}</span></span>` : '';
  return `
    <li>
      <a class="segn-riga segn-urgenza-${u.livello}" href="${ROTTA}/scheda?id=${encodeURIComponent(s.idSegnalazione)}" data-urgenza="${u.livello}"${cambiata ? ' data-cambiata="true"' : ''}>
        <span class="segn-riga-dati">
          <span class="segn-riga-corpo">
            <span class="segn-titolo">${scappaHtml(titoloDi(s))}</span>
            <span class="segn-meta tenue"><span class="segn-parte">${scappaHtml(luogo(s))}</span>${tocca}${s.id ? '' : ' <span class="segn-parte">· nuova</span>'}${s.stato === 'Aperta' && dataPrevistaLeggibile(s.dataPrevista) ? ` <span class="segn-parte segn-data-prevista">· intervento previsto il ${dataPrevistaLeggibile(s.dataPrevista)}</span>` : ''}</span>
          </span>
          ${attesa ? `<span class="segn-attesa${cambiata ? ' segn-cambiata' : u.livello === 'normale' ? ' segn-attesa-testo' : ''}">${scappaHtml(attesa)}</span>` : ''}
        </span>
        <span class="segn-freccia" aria-hidden="true">›</span>
      </a>
    </li>`;
}

// --- La tessera: l'elenco ------------------------------------------------------

let radice = null;

// L'elemento in cui il router disegna è UNO per tutte le schermate: una
// lettura dell'elenco che finisce, o un passo della coda che cambia stato,
// non deve ridisegnare l'elenco delle segnalazioni sopra la home o sopra
// un altro modulo in cui l'operatore è passato nel frattempo. Si ridisegna
// solo se la schermata in vista è ancora questa (difetto trovato dal
// collaudo 29 il 20/11/2026: la home copriva sé stessa con l'elenco).
function inVista(rotta = ROTTA) {
  return (location.hash || '').split('?')[0] === rotta;
}

// Le pagine che da PC hanno elenco e scheda affiancati.
function inDueColonne() {
  return [ROTTA, `${ROTTA}/cantiere`, `${ROTTA}/scheda`, `${ROTTA}/nuova`].includes((location.hash || '').split('?')[0]);
}

// La barra dei moduli mostra il numero di «Tocca a te»: va rinfrescata quando
// l'elenco cambia (0.53.0).
function avvisaBarra() {
  window.dispatchEvent(new Event('llitalia:elenco'));
}

async function vista(el) {
  assicuraStile();
  radice = el;
  if (!configurato()) {
    el.innerHTML = `
      <section class="scheda">
        <h2>Segnalazioni</h2>
        <p class="tenue">${tipoDispositivo() === 'pc' ? fraseNonCollegatoHtml() : 'Fatti mostrare il codice QR da chi le usa già: Impostazioni ⚙ → «Configura un altro telefono».'}</p>
      </section>`;
    return;
  }
  // Da PC (0.53.0): elenco a sinistra e scheda a destra. Al telefono (P15, dalla
  // 0.62.0) lo stesso elenco coi quattro filtri, in una colonna.
  await pc.vistaElenco(el);
  invio.avvia();
  try {
    await invio.leggiElenco();
    avvisaBarra();
    await ridisegna();
  } catch (errore) {
    if (!inVista()) return;
    const avviso = el.querySelector('#segn-lettura');
    if (avviso) avviso.textContent = senzaElencoNuovo(errore)
      ? fraseElencoNonAggiornato(elencoSalvato().lettoIl, errore)
      : `${avviso.textContent} — non riletto adesso: ${errore.message}.`;
  }
}

async function ridisegna() {
  // L'elenco sta a sinistra in tutte le pagine delle Segnalazioni che da PC hanno
  // le due colonne, e al telefono (P15) nelle pagine dell'elenco; un ridisegno ne
  // rinfresca solo l'elenco, mai la scheda aperta. Dove l'elenco non c'è, non fa niente.
  if (inDueColonne()) await pc.ridisegnaElenco();
}

// I comandi dell'elenco: attiva notifiche, aggiorna, riprova, togli. Li usano
// la pagina del telefono e l'elenco da PC (0.53.0), che passa il suo ridisegno.
function collegaElenco(el, nome, ridisegna) {
  // «Attiva le notifiche» (dalla 0.48.0): il permesso si chiede solo qui, al tocco.
  const attiva = el.querySelector('#attiva-notifiche');
  if (attiva) {
    attiva.addEventListener('click', async () => {
      attiva.disabled = true;
      attiva.textContent = 'Attivazione in corso…';
      await attivaNotifiche(nome);
      await ridisegna();
    });
  }

  el.querySelector('#aggiorna').addEventListener('click', async () => {
    const avviso = el.querySelector('#segn-lettura');
    avviso.textContent = 'Lettura in corso…';
    try {
      await invio.leggiElenco();
      await ridisegna();
    } catch (errore) {
      avviso.textContent = senzaElencoNuovo(errore) ? fraseElencoNonAggiornato(elencoSalvato().lettoIl, errore) : `Elenco non riletto: ${errore.message}.`;
    }
  });
  el.querySelectorAll('[data-riprova]').forEach(b => b.addEventListener('click', async () => {
    for (const id of b.dataset.riprova.split(',')) await invio.riprova(id);
  }));
  // «Togli la riga» (dalla 0.66.7): la riga lascia il posto a «Riga tolta: non si
  // rimanda niente.» con «Annulla»; la coda si tocca solo allo scadere dei 5
  // secondi. Se la pagina si chiude prima, la riga resta: non si perde niente.
  el.querySelectorAll('[data-togli]').forEach(b => b.addEventListener('click', async () => {
    const chiave = b.dataset.togli;
    if (togliInCorso.has(chiave)) return;
    togliInCorso.set(chiave, setTimeout(async () => {
      togliInCorso.delete(chiave);
      await togliDallaCoda(chiave.split(','));
      ridisegna();
    }, SECONDI_ANNULLA * 1000));
    await ridisegna();
  }));
  el.querySelectorAll('[data-annulla-togli]').forEach(b => b.addEventListener('click', async () => {
    const chiave = b.dataset.annullaTogli;
    clearTimeout(togliInCorso.get(chiave));
    togliInCorso.delete(chiave);
    await ridisegna();
  }));
}

async function togliDallaCoda(ids) {
  {
    // Un'apertura rifiutata si toglie insieme alle sue foto non ancora partite:
    // senza, la foto non troverebbe più il passo e partirebbe da sola verso una
    // segnalazione che non c'è. Restano fra i «Non registrati», da togliere a
    // loro volta: non si perdono in silenzio. Le foto degli altri passi
    // rifiutati partono lo stesso (invio.fotoScartateConIlPasso).
    const elementi = await coda.elenca();
    const aperture = elementi.filter(x => ids.includes(x.id) && !invio.eFoto(x) && invio.fotoScartateConIlPasso(x)).map(x => x.id);
    for (const f of elementi.filter(x => invio.eFoto(x) && aperture.includes(x.idPasso) && x.stato !== 'inviata')) {
      f.stato = 'inviata';
      f.esitoServer = 'passo_non_registrato';
      f.inviatoIl = Date.now();
      await coda.aggiorna(f);
    }
    // Il to do di un passo rifiutato, qualunque passo (dalla 0.48.0): senza il
    // passo non si manda più.
    for (const t of elementi.filter(x => invio.eTodo(x) && ids.includes(x.idPasso) && x.stato !== 'inviata')) {
      t.stato = 'inviata';
      t.esitoServer = 'todo_passo_rifiutato';
      t.inviatoIl = Date.now();
      await coda.aggiorna(t);
    }
    for (const id of ids) await coda.elimina(id);
  }
}

// --- Le aperte per cantiere (dalla 0.46.0) ----------------------------------------
// Il conto delle aperte e di quelle che toccano a chi ha il dispositivo, per
// cantiere: lo usano la Home e la barra. Dalla 0.62.0 (P15) al telefono non c'è
// più il passo della scelta del cantiere: il cantiere è uno dei quattro filtri
// dell'elenco unico (da-pc.js).

export function contaPerCantiere(segnalazioni, nome) {
  const conti = new Map();
  for (const s of segnalazioni) {
    if (s.stato !== 'Aperta') continue;
    if (!conti.has(s.commessa)) conti.set(s.commessa, { commessa: s.commessa, aperte: 0, mie: 0 });
    const c = conti.get(s.commessa);
    c.aperte += 1;
    if (nome && s.toccaA === nome) c.mie += 1;
  }
  return [...conti.values()].sort((a, b) => String(a.commessa).localeCompare(String(b.commessa)));
}

// I filtri «Tocca a» e «Alloggio» dell'elenco unico (da-pc.js, che scrive i testi
// dei menù). Ognuno ha le sue opzioni, ricavate
// dalle segnalazioni dello stato e del cantiere scelti, e la sua prova; si combinano (vale la
// segnalazione che passa tutti). Il valore '' è sempre «Tutti».
//
// Posto per il terzo filtro: «a carico di» (l'impresa), che arriverà col campo
// omonimo (specifica 0.46.0 §6: non si disegna adesso). Basterà aggiungere qui
// un oggetto come gli altri due, con `chiave: 'impresa'`.
const ETICHETTE_ZONA = { pc: 'Parti comuni', tc: 'Tutto il cantiere' };

export const FILTRI = [
  {
    chiave: 'tocca',
    etichetta: 'Tocca a',
    opzioni(aperte, nome) {
      const persone = [...new Set(aperte.map(s => s.toccaA).filter(Boolean))].sort((a, b) => a.localeCompare(b));
      return persone.map(p => ({ valore: p, testo: p === nome ? `${p} (tu)` : p }));
    },
    passa: (s, valore) => s.toccaA === valore,
  },
  {
    chiave: 'alloggio',
    etichetta: 'Alloggio',
    opzioni(aperte) {
      const zone = new Set(aperte.map(zonaDi));
      const alloggi = [...zone].filter(z => z.startsWith('u:') && z.length > 2).sort((a, b) => a.localeCompare(b, 'it', { numeric: true }));
      const opzioni = alloggi.map(z => ({ valore: z, testo: z.slice(2) }));
      opzioni.push({ valore: 'pc', testo: ETICHETTE_ZONA.pc });
      if (zone.has('tc')) opzioni.push({ valore: 'tc', testo: ETICHETTE_ZONA.tc });
      return opzioni;
    },
    passa: (s, valore) => zonaDi(s) === valore,
  },
];

export function filtra(segnalazioni, scelte) {
  return segnalazioni.filter(s => FILTRI.every(f => !scelte[f.chiave] || f.passa(s, scelte[f.chiave])));
}

// #/segnalazioni/cantiere?c=MNG[&tocca=me]: l'elenco già filtrato sul cantiere,
// da PC e al telefono (P15, dalla 0.62.0: al telefono non c'è più la pagina del
// cantiere con i suoi due filtri, c'è l'elenco unico coi quattro).
async function vistaCantiere(el, _sotto, parametri) {
  assicuraStile();
  fermaDettatura();
  await pc.vistaCantiere(el, parametri);
  if (configurato() && navigator.onLine) {
    try { await invio.leggiElenco(); avvisaBarra(); await pc.ridisegnaElenco(); } catch { /* resta l'elenco salvato */ }
  }
}

const NOMI_AZIONE = {
  apertura: 'Apertura', passaggio: 'Passaggio', chiusura: 'Chiusura', riapertura: 'Riapertura', foto: 'Foto',
};
const DEL_PASSO = {
  apertura: 'dell\'apertura', passaggio: 'del passaggio', chiusura: 'della chiusura', riapertura: 'della riapertura',
};

function badgeStato(p, ids = [p.id]) {
  // Un to do che aspetta il suo passo non è un guasto (come le foto, sotto).
  if (p.stato === 'errore' && p.ultimoErrore === invio.MESSAGGIO_ATTESA_PASSO) return `<span class="badge badge-coda">${paroleInCoda()}</span>`;
  return p.stato === 'errore'
    ? `<span class="badge badge-errore">Errore</span> <span class="segn-errore">${scappaHtml(p.ultimoErrore)}</span>
       ${p.ultimoErrore === invio.FRASE_NON_ACCETTATA ? '' : `<button class="btn btn-piccolo btn-secondario" type="button" data-riprova="${ids.join(',')}">Riprova</button>`}`
    : p.stato === 'invio' ? '<span class="badge badge-invio">Invio in corso</span>' : `<span class="badge badge-coda">${paroleInCoda()}</span>`;
}

// Il to do in coda, detto nella riga del suo passo (dalla 0.66.7, proposta 2A
// del Designer): «To do per Operaio Due: in attesa di invio, parte con il
// passo.», «To do per te: …» se tocca a chi usa il dispositivo.
const nomeTodo = t => (t.destinatario && t.destinatario === io() ? 'te' : (t.destinatario || ''));
function fraseTodoInCoda(t) {
  const momento = t.stato === 'invio' ? 'invio'
    : t.stato === 'errore' && t.ultimoErrore && t.ultimoErrore !== invio.MESSAGGIO_ATTESA_PASSO ? 'riprova' : 'in_coda';
  return rigaTodoDelPasso(nomeTodo(t), FRASI_STATO_TODO[momento]);
}

// Un collegamento: dall'indirizzo e dal testo (già HTML) al suo HTML.
const legame = (href, html, classe = '') => `<a class="segn-legame${classe ? ` ${classe}` : ''}" href="${href}">${html}</a>`;
const legameCantiere = (commessa, html, classe) => legame(`${ROTTA}/cantiere?c=${encodeURIComponent(commessa)}`, html, classe);

// `nota`: la segnalazione è fra quelle che il telefono ha, e la sua scheda si apre.
function rigaPasso(p, todo = null, nota = false) {
  const conScheda = dove => (nota ? legame(`${ROTTA}/scheda?id=${encodeURIComponent(p.idSegnalazione)}`, dove) : dove);
  if (invio.eTodo(p)) {
    // Per un esterno il to do non esiste (n. 73): la riga sparisce.
    if (esterno()) return '';
    // Un to do il cui passo non è più in coda (arrivato, e il to do no): resta
    // una riga sua, perché ha ancora da partire e può avere il suo «Riprova».
    return `
    <li class="segn-passo segn-todo-coda" data-id="${p.id}">
      <span class="segn-dove">${conScheda(dicituraTodo(p))}</span>
      <span class="segn-testo segn-todo-passo">${scappaHtml(fraseTodoInCoda(p))}</span>
      <span class="segn-meta">${badgeStato(p)}</span>
    </li>`;
  }
  const verso = p.azione === 'passaggio' ? ` ${aDavanti(p.passaA)} ${scappaHtml(p.passaA)}` : '';
  return `
    <li class="segn-passo" data-id="${p.id}">
      <span class="segn-dove">${conScheda(`${NOMI_AZIONE[p.azione] || p.azione}${verso} · ${scappaHtml(p.commessa || '')} ${p.azione === 'apertura' ? scappaHtml(luogo(p)) : ''}`)}</span>
      <span class="segn-testo">${scappaHtml(String(p.testo || '').slice(0, 90))}</span>
      ${todo && !esterno() ? `<span class="segn-testo segn-todo-passo">${scappaHtml(fraseTodoInCoda(todo))}</span>` : ''}
      <span class="segn-meta">${badgeStato(p)}${(p.foto || []).length ? ` · ${p.foto.length} foto` : ''}</span>
    </li>`;
}

// Le foto in coda (dalla 0.44.0 un elemento per foto): dodici righe uguali
// coprirebbero il resto. Quelle dello stesso passo, nello stesso stato e con lo
// stesso errore stanno in una riga sola, «Foto della chiusura · MNG · 5 foto ·
// In coda», con un solo «Riprova» che vale per tutte. Una foto con un errore
// diverso dalle altre ha la sua riga.
function raggruppaFoto(elementi, chiaveDi) {
  const righe = [];
  const gruppi = new Map();
  for (const p of elementi) {
    if (!invio.eFoto(p)) { righe.push({ p, ids: [p.id] }); continue; }
    const chiave = chiaveDi(p);
    if (!gruppi.has(chiave)) {
      const gruppo = { p, ids: [] };
      gruppi.set(chiave, gruppo);
      righe.push(gruppo);
    }
    gruppi.get(chiave).ids.push(p.id);
  }
  return righe;
}

function dicituraFoto(p) {
  return `Foto${DEL_PASSO[p.azionePasso] ? ` ${DEL_PASSO[p.azionePasso]}` : ''} · ${scappaHtml(p.commessa || '')}`;
}

// Una foto che aspetta il suo passo non è un guasto: il motore la segna in
// errore col messaggio dell'attesa, ma a video sta con le foto in coda dello
// stesso passo, senza «Riprova» (riparte da sola dopo il passo). Senza, una
// stessa infornata si spezzava fra «In coda» ed «Errore» secondo il momento in
// cui si guarda.
const inAttesa = p => p.stato !== 'errore' || p.ultimoErrore === invio.MESSAGGIO_ATTESA_PASSO;

// `note`: gli idSegnalazione che hanno una scheda da aprire.
export function righeCoda(elementi, note = new Set()) {
  // Il to do del passo in coda va nella riga del passo (0.66.7): non ha una riga sua.
  const passiInCoda = new Set(elementi.filter(p => !invio.eAccessorio(p)).map(p => p.id));
  const todoDi = new Map(elementi.filter(p => invio.eTodo(p) && passiInCoda.has(p.idPasso)).map(t => [t.idPasso, t]));
  const daMostrare = elementi.filter(p => !(invio.eTodo(p) && passiInCoda.has(p.idPasso)));
  return raggruppaFoto(daMostrare, p => `${p.idPasso}|${inAttesa(p) ? 'attesa' : `errore|${p.ultimoErrore}`}`)
    .map(({ p, ids }) => {
      if (!invio.eFoto(p)) return rigaPasso(p, todoDi.get(p.id) || null, note.has(p.idSegnalazione));
      const gruppo = elementi.filter(x => ids.includes(x.id));
      const badge = !inAttesa(p) ? badgeStato(p, ids)
        : gruppo.some(x => x.stato === 'invio') ? '<span class="badge badge-invio">Invio in corso</span>'
          : `<span class="badge badge-coda">${paroleInCoda()}</span>`;
      return `
    <li class="segn-passo segn-foto-coda" data-id="${p.id}" data-passo="${scappaHtml(p.idPasso || '')}">
      <span class="segn-dove">${dicituraFoto(p)}</span>
      <span class="segn-meta">${badge} · <span class="segn-quante">${ids.length}</span> foto</span>
    </li>`;
    });
}

// «Non accettati» (dalla 0.66.7, proposta 2A del Designer, 15/12/2026): una riga
// per passo rifiutato. Il to do e le foto che con lui non partono non hanno
// più righe loro: lo dice la riga del passo, in secondario, coi numeri veri
// («Con il passo non partono il to do e 2 foto.»). Le foto di un passo che non
// è un'apertura partono lo stesso (decisione del 20/11/2026,
// invio.fotoScartateConIlPasso) e non si contano. Restano righe a sé solo gli
// accessori il cui passo non è fra i rifiutati: il to do rifiutato col passo
// arrivato sta nella riga del passo, con la frase del rifiuto; le foto orfane
// nella loro. «Ho capito, togli» diventa «Togli la riga»; dopo il tocco, al
// posto della riga, «Riga tolta: non si rimanda niente.» con «Annulla» per 5
// secondi, come dopo «Passa» (SECONDI_ANNULLA).
// `elementi`: i rifiutati; `tutti`: la coda intera (per i passi arrivati e per
// to do e foto del passo non ancora scartati dal motore).
export const FRASE_RIGA_TOLTA = 'Riga tolta: non si rimanda niente.';
const togliInCorso = new Map();

function nonPartono(passo, tutti) {
  const todo = !esterno() && tutti.some(x => invio.eTodo(x) && x.idPasso === passo.id);
  const foto = invio.fotoScartateConIlPasso(passo) ? tutti.filter(x => invio.eFoto(x) && x.idPasso === passo.id).length : 0;
  const cose = [...(todo ? ['il to do'] : []), ...(foto ? [`${foto} foto`] : [])];
  if (cose.length === 0) return '';
  const una = cose.length === 1 && (todo || foto === 1);
  return `Con il passaggio non ${una ? 'parte' : 'partono'} ${cose.join(' e ')}.`;
}

const versoPasso = p => (p.azione === 'passaggio' ? ` ${aDavanti(p.passaA)} ${scappaHtml(p.passaA)}` : '');

export function righeRifiutati(elementiTutti, tutti = elementiTutti) {
  // Un esterno non vede i rifiuti del to do: non può farci niente (n. 73). Il passaggio rifiutato resta.
  const elementi = esterno() ? elementiTutti.filter(x => !invio.eTodo(x)) : elementiTutti;
  const passoRifiutato = p => !invio.eAccessorio(p) && Boolean(invio.RIFIUTI_DEFINITIVI[p.esitoServer]);
  const passiRifiutati = new Set(elementi.filter(passoRifiutato).map(p => p.id));
  const righe = [];
  const giaInRiga = new Set();
  for (const p of elementi) {
    if (!passoRifiutato(p) || giaInRiga.has(p.id)) continue;
    const accessori = elementi.filter(x => invio.eAccessorio(x) && x.idPasso === p.id);
    const ids = [p.id, ...accessori.map(x => x.id)];
    ids.forEach(id => giaInRiga.add(id));
    righe.push(rigaRifiuto({
      ids,
      dove: `${NOMI_AZIONE[p.azione] || p.azione}${versoPasso(p)}${p.commessa ? ` · ${scappaHtml(p.commessa)}` : ''}`,
      frase: invio.RIFIUTI_DEFINITIVI[p.esitoServer],
      secondaria: nonPartono(p, tutti),
    }));
  }
  // Gli accessori il cui passo non è fra i rifiutati.
  const orfani = elementi.filter(x => invio.eAccessorio(x) && invio.RIFIUTI_DEFINITIVI[x.esitoServer] && !passiRifiutati.has(x.idPasso) && !giaInRiga.has(x.id));
  for (const t of orfani.filter(invio.eTodo)) {
    const passo = tutti.find(x => x.id === t.idPasso) || { azione: t.azionePasso, passaA: t.destinatario, commessa: t.commessa };
    const prima = passo.azione === 'passaggio' && passo.passaA ? `Passata ${aDavanti(passo.passaA)} ${passo.passaA}. ` : '';
    righe.push(rigaRifiuto({
      ids: [t.id],
      dove: `${NOMI_AZIONE[passo.azione] || 'To do'}${versoPasso(passo)}${passo.commessa ? ` · ${scappaHtml(passo.commessa)}` : ''}`,
      frase: `${prima}${invio.RIFIUTI_DEFINITIVI[t.esitoServer]}`,
    }));
  }
  for (const { p, ids } of raggruppaFoto(orfani.filter(invio.eFoto), x => `${x.idPasso}|${x.esitoServer}`)) {
    righe.push(rigaRifiuto({
      ids,
      dove: `${dicituraFoto(p)} · <span class="segn-quante">${ids.length}</span> foto`,
      frase: invio.RIFIUTI_DEFINITIVI[p.esitoServer],
    }));
  }
  return righe;
}

function rigaRifiuto({ ids, dove, frase, secondaria = '' }) {
  const chiave = ids.join(',');
  if (togliInCorso.has(chiave)) {
    return `
    <li class="segn-passo" data-tolta="${chiave}">
      <p class="avviso avviso-info segn-riga-tolta" role="status"><span>${FRASE_RIGA_TOLTA}</span><button class="btn btn-secondario segn-togli-riga" type="button" data-annulla-togli="${chiave}">Annulla</button></p>
    </li>`;
  }
  return `
    <li class="segn-passo">
      <span class="segn-dove">${dove}</span>
      <span class="segn-testo">${scappaHtml(frase)}</span>
      ${secondaria ? `<span class="segn-testo segn-todo-passo">${scappaHtml(secondaria)}</span>` : ''}
      <button class="btn btn-secondario segn-togli-riga" type="button" data-togli="${chiave}">Ho visto</button>
    </li>`;
}

// --- Nuova segnalazione ---------------------------------------------------------

let fotoNuove = [];
let fermaDettatura = () => {};

function campiFoto(prefisso = '') {
  return `
    <div class="campo">
      <label>Foto</label>
      <div class="segn-foto" id="${prefisso}anteprime"></div>
      <div class="segn-pulsanti">
        <label class="btn btn-secondario btn-piccolo" for="${prefisso}scatta">📷 Fotografa</label>
        <input id="${prefisso}scatta" class="nascosto" type="file" accept="image/*" capture="environment">
        <label class="btn btn-secondario btn-piccolo" for="${prefisso}galleria">🖼️ Scegli dalla galleria</label>
        <input id="${prefisso}galleria" class="nascosto" type="file" accept="image/*" multiple>
      </div>
      <p class="avviso avviso-attenzione nascosto" id="${prefisso}avviso-foto"></p>
    </div>`;
}

// Le foto si preparano subito, una per volta: chi ne sceglie una che il
// telefono non sa leggere lo vede adesso, invece di scoprirlo all'invio. Dalla
// 0.44.0 non c'è un massimo.
function collegaFoto(el, prefisso) {
  const anteprime = el.querySelector(`#${prefisso}anteprime`);
  const avviso = el.querySelector(`#${prefisso}avviso-foto`);
  const disegna = () => {
    anteprime.innerHTML = fotoNuove.map((f, i) => `
      <span class="segn-miniatura">
        <img alt="Foto ${i + 1}" src="${f.url}" class="segn-miniatura-apri" data-indice="${i}" role="button" tabindex="0" aria-label="Apri la foto ${i + 1}">
        <button type="button" class="segn-togli" data-indice="${i}" aria-label="Togli la foto ${i + 1}">✕</button>
      </span>`).join('');
    // Dalla 0.66.6 la foto scelta si apre e si scorre col visore comune: prima di
    // mandarla si può controllare che sia leggibile (le foto di questo passo).
    const apri = img => {
      assicuraStileFoto();
      apriVisore(fotoNuove.map((f, i) => ({ blob: f.blob, didascalia: `Foto ${i + 1} da mandare` })), Number(img.dataset.indice), 'Foto da mandare');
    };
    anteprime.querySelectorAll('.segn-miniatura-apri').forEach(img => {
      img.addEventListener('click', () => apri(img));
      img.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); apri(img); } });
    });
    anteprime.querySelectorAll('.segn-togli').forEach(b => b.addEventListener('click', () => {
      const [tolta] = fotoNuove.splice(Number(b.dataset.indice), 1);
      URL.revokeObjectURL(tolta.url);
      avviso.classList.add('nascosto');
      disegna();
    }));
  };
  const aggiungi = async file => {
    try {
      const blob = await preparaFoto(file);
      fotoNuove.push({ blob, url: URL.createObjectURL(blob) });
      disegna();
    } catch (errore) {
      avviso.textContent = errore.message;
      avviso.classList.remove('nascosto');
    }
  };
  for (const id of [`${prefisso}scatta`, `${prefisso}galleria`]) {
    const input = el.querySelector(`#${id}`);
    input.addEventListener('change', async () => {
      avviso.classList.add('nascosto');
      for (const file of [...input.files]) await aggiungi(file);
      input.value = '';
    });
  }
  disegna();
}

function azzeraFoto() {
  for (const f of fotoNuove) URL.revokeObjectURL(f.url);
  fotoNuove = [];
}

// `esclusi`: un nome o un elenco. Dalla 0.63.0 (consegna §8, Francesco
// 09/12/2026: «la segnalazione dovrebbe essere libera con le persone a cui lo
// si vuole assegnare, indipendentemente da chi è assegnata») il menù «deve
// passare» offre tutti, compresi chi ce l'ha in carico e chi la passa; il
// rilievo 43 della 0.62.0 è superato.
// Dalla 0.62.0 (decisione di Francesco dell'08/12/2026): su un dispositivo
// registrato i nomi sono quelli del gestionale letti dal server (invio.js,
// leggiDestinatari); finché non sono stati letti, e sui non registrati, resta
// l'elenco fisso.
export function nomiPassaggio() {
  return (personaDelDispositivo() && invio.destinatariSalvati()) || OPERATORI;
}
// I supervisori, in cima all'elenco di «Passa» (dalla 0.66.5; dalla 0.63.0 alla
// 0.66.4 erano il menù di «Lavoro finito»): quelli letti dal server (invio.js, leggiDestinatari), che se nessuno
// supervisiona dà chi amministra. Finché non sono stati letti, e sui non
// registrati, nessuno: dalla 0.63.0 (§12) non c'è un elenco fisso di nomi.
export function supervisoriPassaggio() {
  return (personaDelDispositivo() && invio.supervisoriSalvati()) || [];
}
// La data prevista a video: «14/12/2026», da AAAA-MM-GG.
export function dataPrevistaLeggibile(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}
// Un solo «Passa» dalla 0.66.5 (Francesco, 15/12/2026: «Ok un solo Passa»):
// l'elenco è uno, e chi supervisiona le Segnalazioni nel gestionale sta in
// cima, nel gruppo dei responsabili che possono chiudere. I supervisori li dice
// il server (`supervisori` di leggiDestinatari, dal livello Supervisiona del
// gestionale): nessun nome nel codice. Senza supervisori letti l'elenco è
// quello di sempre, senza gruppi. Ogni nome compare una volta sola.
export function opzioniPassaggio(esclusi, segnaposto) {
  const fuori = (Array.isArray(esclusi) ? esclusi : [esclusi]).filter(Boolean);
  const opzione = n => `<option value="${scappaHtml(n)}">${scappaHtml(n)}</option>`;
  const nomi = nomiPassaggio().filter(n => !fuori.includes(n));
  const responsabili = supervisoriPassaggio().filter(n => !fuori.includes(n));
  const vuota = `<option value="">${segnaposto}</option>`;
  if (responsabili.length === 0) return vuota + nomi.map(opzione).join('');
  const altri = nomi.filter(n => !responsabili.includes(n));
  return `${vuota}<optgroup label="${scappaHtml(GRUPPO_RESPONSABILI)}">${responsabili.map(opzione).join('')}</optgroup>`
    + (altri.length ? `<optgroup label="${scappaHtml(GRUPPO_TUTTI)}">${altri.map(opzione).join('')}</optgroup>` : '');
}

// «Scrivi l'alloggio, non il nome del cliente.» sta solo nella nuova
// segnalazione: dalla 0.66.7 (proposta 1A del Designer) esce dalla scheda, dove
// l'alloggio è già scelto. Il paragrafo resta, vuoto: ci scrive la dettatura.
function campiTesto(prefisso, etichetta, segnaposto) {
  return `
    <div class="campo">
      <label for="${prefisso}testo">${etichetta}</label>
      <textarea id="${prefisso}testo" rows="4" placeholder="${segnaposto}"></textarea>
      <div class="segn-pulsanti">
        <button class="btn btn-secondario btn-piccolo" type="button" id="${prefisso}detta" aria-pressed="false">🎤 Detta</button>
      </div>
      <p class="aiuto tenue" id="${prefisso}avviso-detta"></p>
    </div>`;
}

function vistaNuova(el) {
  const inPannello = el.id === 'pc-nuova';
  // Da PC è un pannello da destra sopra l'elenco: lo scheletro lo disegna da-pc.js,
  // che richiama questa funzione sul pannello (non sulla vista del router).
  if (daPc() && el.id === 'vista') { pc.vistaNuova(el); return; }
  assicuraStile();
  fermaDettatura();
  azzeraFoto();
  if (!puoAprire(io())) {
    const registrato = Boolean(personaDelDispositivo());
    const frase = registrato ? FRASI_APRIRE.senzaPermesso
      : (tipoDispositivo() === 'pc' ? FRASI_APRIRE.nonRegistratoPc : FRASI_APRIRE.nonRegistrato);
    el.innerHTML = `
      <section class="scheda">
        <h2>Nuova segnalazione</h2>
        <p id="segn-non-apre">${frase}</p>
        ${registrato ? '' : `<a class="btn btn-secondario" id="segn-apri-impostazioni" href="#/impostazioni">${FRASI_APRIRE.apriImpostazioni}</a>`}
        <p>${FRASI_APRIRE.elenco}</p>
      </section>
      <a class="btn btn-secondario" href="${ROTTA}">Torna alle segnalazioni</a>`;
    return;
  }
  const cantieri = CANTIERI.map(c => `<option value="${scappaHtml(c.codice)}">${scappaHtml(c.etichetta)}</option>`).join('');
  el.innerHTML = `
    <section class="scheda">
      <h2>Nuova segnalazione</h2>
      <form id="form-nuova" novalidate>
        <div class="campo">
          <label for="commessa">Cantiere</label>
          <select id="commessa"><option value="" selected disabled>— scegli il cantiere —</option>${cantieri}</select>
        </div>
        <fieldset class="campo segn-ambito">
          <legend>Dove</legend>
          <label><input type="radio" name="ambito" value="Alloggio"> Un alloggio</label>
          <label><input type="radio" name="ambito" value="Parte comune"> Parti comuni o tutto il cantiere</label>
        </fieldset>
        <div id="dove"></div>
        <div class="campo">
          <label for="titolo">Titolo</label>
          <input id="titolo" type="text" maxlength="${TITOLO_MASSIMO}" autocomplete="off" placeholder="Per esempio: condizionatore non parte">
          <p class="aiuto tenue"><span id="titolo-conta">0</span>/${TITOLO_MASSIMO}</p>
        </div>
        ${campiTesto('', 'Cosa c\'è', 'Per esempio: il condizionatore non parte. Niente nomi di clienti.')}
        ${campiFoto('')}
        <div class="campo">
          <label for="passa-a">Deve passare</label>
          <select id="passa-a">${opzioniPassaggio('', '— la tengo io —')}</select>
        </div>
        <p class="tenue segn-todo-previsto" id="todo-previsto" aria-live="polite"></p>
        <div class="campo">
          <label for="n-data-prevista">${FRASE_DATA_PREVISTA}</label>
          <input id="n-data-prevista" type="date">
        </div>
        ${inPannello ? '' : `<p class="avviso avviso-errore nascosto" id="errore-nuova"></p>
        <button class="btn btn-successo" type="submit" id="invia-segnalazione" disabled>Invia la segnalazione</button>`}
      </form>
    </section>
    ${inPannello ? `
    <div class="pc-pannello-barra">
      <p class="avviso avviso-errore nascosto" id="errore-nuova"></p>
      <a class="btn btn-secondario" href="${ROTTA}" id="annulla">Annulla</a>
      <button class="btn btn-successo" type="submit" form="form-nuova" id="invia-segnalazione" disabled>Invia la segnalazione</button>
    </div>` : `<a class="btn btn-secondario" href="${ROTTA}" id="annulla">Annulla</a>`}`;

  const commessa = el.querySelector('#commessa');
  const dove = el.querySelector('#dove');
  const ambito = () => (el.querySelector('input[name="ambito"]:checked') || {}).value || '';

  // Il luogo si sceglie dall'anagrafica che l'app ha già (decisione 7). Una
  // commessa senza anagrafica — conclusa, o un'urbanizzazione — si scrive a
  // parole: meglio un «dove» scritto che una segnalazione che non si può aprire.
  const disegnaDove = () => {
    const c = commessa.value;
    const a = ambito();
    if (!c || !a) { dove.innerHTML = ''; return; }
    if (!anagraficaNota(c) || eUrbanizzazione(c)) {
      dove.innerHTML = `
        <div class="campo">
          <label for="dove-testo">${a === 'Alloggio' ? 'Quale alloggio' : 'Quale parte comune'}</label>
          <input id="dove-testo" type="text" maxlength="60" placeholder="${a === 'Alloggio' ? 'per esempio 3B' : 'per esempio scala B, ascensore'}">
        </div>`;
      return;
    }
    if (a === 'Alloggio') {
      const unita = unitaDi(c);
      dove.innerHTML = `
        <div class="campo">
          <label for="unita">Alloggio</label>
          <select id="unita"><option value="" selected disabled>— scegli l'alloggio —</option>
            ${unita.map(u => `<option value="${scappaHtml(u.codice)}" data-piano="${scappaHtml(u.piano)}">${scappaHtml(u.codice)} · ${scappaHtml(u.etichettaPiano)}</option>`).join('')}
          </select>
        </div>`;
      return;
    }
    const palazzine = corpiDistinti(c) ? scaleDi(c) : [];
    dove.innerHTML = `
      ${palazzine.length > 0 ? `
        <div class="campo">
          <label for="scala">Palazzina</label>
          <select id="scala"><option value="">Tutte le palazzine</option>
            ${palazzine.map(s => `<option value="${scappaHtml(s.codice)}">${scappaHtml(etichettaScala(s.codice))}</option>`).join('')}
          </select>
        </div>` : ''}
      <div class="campo">
        <label for="piano">Piano</label>
        <select id="piano"><option value="">Tutto l'edificio</option>
          ${pianiDi(c).map(p => `<option value="${scappaHtml(p.codice)}">${scappaHtml(p.etichetta)}</option>`).join('')}
        </select>
        <p class="aiuto tenue">Ascensore, scale, autorimessa: scrivilo nel testo qui sotto.</p>
      </div>`;
  };
  // Dalla 0.66.6: prima di premere, se questo passo crea un to do e per chi.
  // Dalla 0.66.7 la data prevista, se c'è, è la scadenza del to do (Francesco, 15/12/2026).
  const dataNuova = () => el.querySelector('#n-data-prevista').value || '';
  const disegnaPrevisione = () => {
    const p = previsioneTodo({ azione: 'apertura', commessa: commessa.value, destinatario: el.querySelector('#passa-a').value || io(), scadenza: scadenzaDaDataPrevista(dataNuova()) });
    const riga = el.querySelector('#todo-previsto');
    riga.textContent = p.frase;
    riga.dataset.caso = p.caso;
  };
  commessa.addEventListener('change', disegnaPrevisione);
  el.querySelector('#passa-a').addEventListener('change', disegnaPrevisione);
  for (const evento of ['input', 'change']) el.querySelector('#n-data-prevista').addEventListener(evento, disegnaPrevisione);
  disegnaPrevisione();
  commessa.addEventListener('change', disegnaDove);
  el.querySelectorAll('input[name="ambito"]').forEach(r => r.addEventListener('change', disegnaDove));

  fermaDettatura = collegaDettatura(el.querySelector('#detta'), el.querySelector('#testo'), el.querySelector('#avviso-detta'));
  collegaFoto(el, '');
  const campoTitolo = el.querySelector('#titolo');
  campoTitolo.addEventListener('input', () => {
    el.querySelector('#titolo-conta').textContent = String(campoTitolo.value.length);
  });

  // 4A (Designer, 15/12/2026; «Sì, tutte le A», Francesco, 15/12/2026), come in
  // Foto: ciò che manca si dice in una volta, nell'ordine della pagina e con le
  // etichette in minuscolo; il motivo si tocca e porta al primo campo che manca.
  // Sostituisce una frase per volta («Scegli il cantiere.», «Scrivi il titolo:
  // …»). La data prevista, chi deve passare e le foto non mancano mai.
  const formNuova = el.querySelector('#form-nuova');
  const campiMancanti = () => {
    const a = ambito();
    const testoDove = el.querySelector('#dove-testo');
    const unita = el.querySelector('#unita');
    let luogo = null;
    if (testoDove) {
      if (!testoDove.value.trim()) luogo = { parola: a === 'Alloggio' ? 'quale alloggio' : 'quale parte comune', va: '#dove-testo' };
    } else if (a === 'Alloggio' && !(unita && unita.value)) {
      luogo = { parola: 'alloggio', va: unita ? '#unita' : '#commessa' };
    }
    return [
      !commessa.value && { parola: 'cantiere', va: '#commessa' },
      !a && { parola: 'dove', va: 'input[name="ambito"]' },
      luogo,
      !campoTitolo.value.trim() && { parola: 'titolo', va: '#titolo' },
      !el.querySelector('#testo').value.trim() && { parola: 'cosa c\'è', va: '#testo' },
    ].filter(Boolean);
  };
  const vaiAlCampo = dove => {
    const campo = el.querySelector(dove);
    if (!campo) return;
    (campo.closest('fieldset') || campo).scrollIntoView({ block: 'center' });
    campo.focus({ preventScroll: true });
  };
  // Dalla 0.66.7, come in Foto e in Bolle (tavola 4A: «Invia non è mai verde
  // quando manca una risposta»; Responsabile App, 16/12/2026): «Invia la
  // segnalazione» resta spento finché manca qualcosa, e la frase compare appena
  // si è cominciato (uno dei campi che possono mancare), vicino a Invia — da PC
  // nella barra del pannello. Sostituisce Invia acceso con la frase solo al
  // primo tocco. Segue i campi: si accorcia, e sparisce quando non manca più
  // niente. Le foto, facoltative, non contano per «cominciato».
  let inviando = false;
  const SELETTORI_MANCA = ['#commessa', '#dove-testo', '#unita', '#titolo', '#testo'];
  const cominciato = () => Boolean(commessa.value || ambito() || campoTitolo.value.trim()
    || el.querySelector('#testo').value.trim());
  const diciMancanti = () => {
    const errore = el.querySelector('#errore-nuova');
    const tutti = campiMancanti();
    el.querySelector('#invia-segnalazione').disabled = inviando || tutti.length > 0;
    const mancanti = cominciato() ? tutti : [];
    const daSegnare = mancanti.map(m => m.va);
    for (const id of SELETTORI_MANCA) {
      const campo = el.querySelector(id);
      if (campo) campo.classList.toggle('segn-manca', daSegnare.includes(id));
    }
    errore.classList.replace('avviso-errore', 'avviso-attenzione');
    if (mancanti.length === 0) { errore.classList.add('nascosto'); errore.textContent = ''; return mancanti; }
    // Il pulsante si aggiorna, non si rifà: toccandolo, il campo che perde il
    // fuoco manda «change» e il ridisegno non deve togliere il pulsante da
    // sotto il dito prima del «click».
    let motivo = errore.querySelector('.segn-motivo');
    if (!motivo) {
      errore.textContent = '';
      motivo = document.createElement('button');
      motivo.type = 'button';
      motivo.className = 'segn-motivo';
      errore.append(motivo);
    }
    motivo.dataset.va = mancanti[0].va;
    motivo.textContent = fraseMancanti(mancanti.map(m => m.parola));
    errore.classList.remove('nascosto');
    return mancanti;
  };
  el.querySelector('#errore-nuova').addEventListener('click', evento => {
    const motivo = evento.target.closest('[data-va]');
    if (motivo) vaiAlCampo(motivo.dataset.va);
  });

  // R38 (2° giro della prova): la frase d'errore se ne va appena si tocca un
  // campo. Dalla 0.66.7 (4A) al suo posto, se manca qualcosa, la frase di ciò
  // che manca, che si accorcia.
  formNuova.addEventListener('input', diciMancanti);
  formNuova.addEventListener('change', diciMancanti);
  diciMancanti();

  formNuova.addEventListener('submit', async evento => {
    evento.preventDefault();
    const errore = el.querySelector('#errore-nuova');
    // R37 (2° giro della prova): da PC la frase finiva sotto la finestra; si porta in vista.
    const mostra = testo => {
      errore.classList.replace('avviso-attenzione', 'avviso-errore');
      errore.textContent = testo;
      errore.classList.remove('nascosto');
      if (typeof errore.scrollIntoView === 'function') errore.scrollIntoView({ block: 'center' });
    };
    // Invia è spento finché manca qualcosa; per un invio che arrivasse lo
    // stesso (Invio da tastiera) non parte niente e la frase resta.
    if (inviando || campiMancanti().length > 0) { diciMancanti(); return undefined; }
    errore.classList.add('nascosto');
    const c = commessa.value;
    const a = ambito();
    const testo = el.querySelector('#testo').value.trim();
    let piano = '';
    let unita = '';
    let parteComune = '';
    const testoDove = el.querySelector('#dove-testo');
    if (testoDove) {
      const scritto = testoDove.value.trim();
      if (a === 'Alloggio') unita = scritto; else parteComune = scritto;
    } else if (a === 'Alloggio') {
      const scelta = el.querySelector('#unita');
      unita = scelta.value;
      piano = scelta.selectedOptions[0].dataset.piano || '';
    } else {
      const scala = el.querySelector('#scala');
      const sceltaPiano = el.querySelector('#piano');
      piano = sceltaPiano.value;
      const pezzi = [];
      if (scala && scala.value) pezzi.push(etichettaScala(scala.value));
      pezzi.push(piano ? sceltaPiano.selectedOptions[0].textContent.trim() : 'Tutto l\'edificio');
      parteComune = pezzi.join(' · ');
    }
    const titolo = campoTitolo.value.replace(/\s+/g, ' ').trim().slice(0, TITOLO_MASSIMO);
    const passaA = el.querySelector('#passa-a').value;
    // Il to do (automatico dalla 0.48.2) va a chi tocca dopo l'apertura: chi
    // deve passare, o chi apre.
    // Dalla 0.66.7 con la data prevista (facoltativa), che il server accetta già
    // all'apertura (`dataPrevista`, funzioni/src/regole.js) ed è anche la
    // scadenza del to do.
    const dataPrevista = dataNuova();
    const todo = todoDelPasso(c, passaA || io(), scadenzaDaDataPrevista(dataPrevista));
    const bottone = el.querySelector('#invia-segnalazione');
    inviando = true;
    bottone.disabled = true;
    fermaDettatura();
    try {
      const passo = await coda.accoda({
        azione: 'apertura', autore: io(), passaA, titolo, testo, dataPrevista,
        commessa: c, ambito: a, piano, unita, parteComune, foto: fotoNuove.map(f => f.blob), todo,
      });
      aperturaDaConfermare = passo.id;
    } catch (e) {
      inviando = false;
      bottone.disabled = false;
      return mostra(messaggioSalvataggio(e, 'la segnalazione'));
    }
    azzeraFoto();
    invio.avvia();
    naviga(ROTTA);
    return undefined;
  });
}

// --- La scheda ------------------------------------------------------------------

// «Cambiata mentre la guardavi» (dalla 0.66.7, proposta 1A del Designer): la
// scheda si disegna con l'elenco salvato; se la rilettura trova che un altro
// l'ha passata, in testa l'avviso, col nome di chi la tiene adesso.
export const fraseCambiataMentre = nome => `Cambiata mentre la guardavi: ora tocca a ${nome}.`;

// «15/12 alle 07:30» da 14 cifre AAAAMMGGHHMMSS (la data breve dell'ultimo passaggio).
export function dataBreve(cifre) {
  const t = String(cifre || '');
  if (!/^\d{12,14}$/.test(t)) return '';
  return `${t.slice(6, 8)}/${t.slice(4, 6)} alle ${t.slice(8, 10)}:${t.slice(10, 12)}`;
}

// Una riga della storia (dalla 0.66.7, proposta 1A): chi ha fatto cosa a chi,
// «**Operaio Uno** la passa a **Operaio Due**», poi la data, poi la nota.
export function fraseStoria(i) {
  const chi = `<strong>${scappaHtml(i.operatore || '')}</strong>`;
  const a = i.passaA ? `<strong>${scappaHtml(i.passaA)}</strong>` : '';
  const altro = i.passaA && i.passaA !== i.operatore;
  if (i.azione === 'apertura') return `${chi} ${altro ? `la apre e la passa a ${a}` : 'la apre e la tiene'}`;
  if (i.azione === 'passaggio') return `${chi} la passa a ${a}`;
  if (i.azione === 'chiusura') return `${chi} la chiude`;
  if (i.azione === 'riapertura') return `${chi} ${altro ? `la riapre e la passa a ${a}` : 'la riapre e la tiene'}`;
  if (i.azione === 'foto') return `${chi} · foto`;
  return `${chi} · ${scappaHtml(i.azione || '')}`;
}

async function vistaScheda(el, _sotto, parametri, giaRiletta = false, cambiataMentre = '') {
  // Da PC la scheda sta a destra dell'elenco: lo scheletro è di da-pc.js, che
  // richiama questa funzione sul suo riquadro (non sulla vista del router).
  if (daPc() && el.id === 'vista') { await pc.vistaScheda(el, _sotto, parametri); return; }
  const pannelloPc = daPc();
  assicuraStile();
  fermaDettatura();
  azzeraFoto();
  const idSegnalazione = parametri.get('id') || '';
  // Aperta la scheda, «Cambiata» sparisce dall'elenco (0.66.7).
  togliCambiata(idSegnalazione);
  const { passi, segnalazioni } = await statoAttuale();
  if (!inVista(`${ROTTA}/scheda`)) return;
  const s = segnalazioni.find(x => x.idSegnalazione === idSegnalazione);
  if (!s) {
    el.innerHTML = `
      <section class="scheda">
        <h2>Segnalazione non trovata</h2>
        <p>Non è nell'ultimo elenco letto. Torna all'elenco e aggiornalo.</p>
      </section>
      <a class="btn btn-secondario" href="${ROTTA}">Torna alle segnalazioni</a>`;
    return;
  }
  const nome = io();
  const aperta = s.stato === 'Aperta';
  const puoAgire = aperta && (s.toccaA === nome || coordina(nome));
  const puoRiaprire = !aperta && coordina(nome);
  // Dalla 0.63.0 (consegna §8, Francesco 09/12/2026: «dovrebbe essere
  // risolvibile, chiudi, solo da me e Paolo»): «Risolto, chiudi» solo per chi
  // supervisiona le Segnalazioni; il server lo controlla. Fino alla 0.62.0
  // chiudeva anche chi la teneva. Dalla 0.66.5 (Francesco, 15/12/2026) un solo
  // «Passa»: chi non può chiudere passa e basta, anche a un responsabile, che
  // sta in cima all'elenco; a chi supervisiona, una segnalazione che gli arriva
  // offre sempre le due scelte, «Risolto, chiudi» o «Passa» ancora, quante
  // volte serve. Il modo «Lavoro finito, lo controlla» non c'è più: era lo
  // stesso passaggio, coi dati uguali, e le segnalazioni già passate così si
  // leggono come passate al supervisore.
  const puoChiudere = aperta && coordina(nome);
  const nonArrivati = passi.filter(p => p.idSegnalazione === idSegnalazione && p.stato !== 'inviata');
  const locali = nonArrivati.filter(p => !invio.eAccessorio(p));
  // I to do di questo telefono per questa segnalazione, anche gli inviati: la
  // scheda dice in che momento sono (0.66.6).
  const todoLocali = passi.filter(p => p.idSegnalazione === idSegnalazione && invio.eTodo(p));
  // Foto da questo telefono non ancora arrivate: elementi a sé dalla 0.44.0,
  // dentro i passi in una coda rimasta da una 0.43.x.
  const fotoInInvio = nonArrivati.reduce((n, p) => n + (invio.eFoto(p) ? 1 : (p.foto || []).length), 0);
  // Per una segnalazione già arrivata il server le conta; per una nuova sono già
  // nel numero che il telefono le attribuisce.
  const fotoArrivate = s.locale ? 0 : (Number(s.numeroFoto) || 0);
  // Le foto ancora sul telefono (in coda): si vedono, e si scorrono col visore
  // insieme a quelle del server (0.66.6).
  const blobLocali = nonArrivati.filter(p => !invio.eTodo(p)).flatMap(p => p.foto || []);
  for (const u of urlFotoLocali) URL.revokeObjectURL(u);
  urlFotoLocali = blobLocali.map(b => URL.createObjectURL(b));
  if (blobLocali.length > 0) assicuraStileFoto();

  // I pezzi della scheda. Sul telefono vanno uno sotto l'altro, come sempre; da
  // PC (0.53.0) si dividono in testa, contesto (cosa c'è) e lavorazione (cosa
  // fai tu), con la barra d'azione in fondo. Gli identificatori sono gli stessi.
  const titoloHtml = `<h2 id="segn-titolo-scheda">${scappaHtml(titoloDi(s))}</h2>`;
  const doveHtml = `<p class="segn-dove">${s.commessa ? legameCantiere(s.commessa, scappaHtml(s.commessa)) : ''} · ${scappaHtml(luogo(s))}</p>`;
  const metaHtml = `<p class="tenue segn-meta-scheda">${s.id ? `Segnalazione n. ${s.id}` : 'Segnalazione nuova, non ancora arrivata'}${s.apertaDa ? ` · aperta da ${scappaHtml(s.apertaDa)}` : ''}${s.apertaIl ? ` il ${dataLeggibile(s.apertaIl)}` : ''}</p>`;
  // In cima (dalla 0.66.7, proposta 1A del Designer, 15/12/2026): chi ce l'ha,
  // l'intervento previsto, poi a tutta larghezza l'ultimo passaggio (la nota, e
  // sotto chi l'ha passata a chi e quando). Il testo dell'apertura non sta più
  // in cima: è il primo passo della storia; solo se non è mai passata,
  // «Aperta da … il …» col testo dell'apertura. «Foto» solo se ce ne sono.
  const ultimoHtml = (() => {
    if (eAncoraApertura(s) || (!s.ultimoOperatore && !s.ultimaNota)) {
      const quando = dataBreve(s.apertaIl);
      return `<div class="segn-dati-largo" id="segn-ultimo"><dt>Aperta da ${scappaHtml(s.apertaDa || '')}${quando ? ` il ${quando}` : ''}</dt><dd class="segn-ultimo-nota"><span class="segn-testo-apertura">${scappaHtml(s.testo || '')}</span></dd></div>`;
    }
    const verso = aperta && s.toccaA && s.toccaA !== s.ultimoOperatore ? ` a ${scappaHtml(s.toccaA)}` : '';
    const quando = dataBreve(s.ultimoIntervento);
    return `<div class="segn-dati-largo" id="segn-ultimo"><dt>Ultimo passaggio</dt><dd class="segn-ultimo-nota">${scappaHtml(s.ultimaNota || '')}<span class="segn-dati-nota">${scappaHtml(s.ultimoOperatore || '')}${verso}${quando ? ` · ${quando}` : ''}</span></dd></div>`;
  })();
  const datiHtml = `
      <dl class="segn-dati">
        <div><dt>Stato</dt><dd id="segn-stato">${aperta ? 'Aperta' : 'Chiusa'}${s.inInvio ? ' (in invio)' : ''}</dd></div>
        ${aperta ? `<div><dt>Tocca a</dt><dd id="segn-tocca">${scappaHtml(s.toccaA || '—')}</dd></div>` : ''}
        ${aperta && s.dataPrevista ? `<div><dt>Intervento previsto</dt><dd id="segn-data-prevista">${dataPrevistaLeggibile(s.dataPrevista)}</dd></div>` : ''}
        ${fotoArrivate > 0 || fotoInInvio > 0 ? `<div><dt>Foto</dt><dd id="segn-numero-foto">${fotoArrivate}${fotoInInvio ? `<span class="segn-dati-nota">${fotoInInvio} in invio da questo telefono</span>` : ''}</dd></div>` : ''}
        ${!aperta && s.chiusaDa ? `<div class="segn-dati-largo"><dt>Chiusa da</dt><dd>${scappaHtml(s.chiusaDa)}${s.chiusaIl ? ` il ${dataLeggibile(s.chiusaIl)}` : ''}</dd></div>` : ''}
        ${ultimoHtml}
      </dl>
      ${fotoArrivate > 0 ? `
        <div class="segn-foto-server" id="segn-foto-server">
          <div class="segn-griglia" id="segn-griglia"></div>
          <p class="tenue" id="segn-foto-esito">Foto in arrivo…</p>
          <button class="btn btn-secondario btn-piccolo nascosto" type="button" id="segn-altre"></button>
        </div>` : ''}
      ${blobLocali.length > 0 ? `
        <div class="segn-foto-server" id="segn-foto-locali">
          <p class="tenue">${blobLocali.length === 1 ? '1 foto è ancora sul telefono, in invio: toccala per vederla.' : `${blobLocali.length} foto sono ancora sul telefono, in invio: toccane una per vederla.`}</p>
          <div class="segn-griglia">${urlFotoLocali.map((u, i) => `<button type="button" class="segn-mini" data-locale="${i}" aria-label="Apri la foto ${i + 1} in invio"><img src="${u}" alt="Foto ${i + 1} in invio"></button>`).join('')}</div>
        </div>` : ''}`;
  const todoHtml = `
    <details class="scheda nascosto" id="segn-todo-scheda">
      <summary><h2>To do</h2></summary>
      <ul class="segn-elenco" id="segn-todo-righe"></ul>
    </details>`;
  // La storia (dalla 0.66.7): «Storia · N passaggi», aperta all'ingresso, in
  // ordine di tempo. Id di prima (`segn-interventi`, `segn-storia`).
  const interventiHtml = `
    <details class="scheda segn-storia-scheda" id="segn-interventi" open>
      <summary><h2>Storia</h2></summary>
      <ol class="segn-storia" id="segn-storia"><li class="tenue">Lettura in corso…</li></ol>
      ${locali.length > 0 ? `<p class="tenue">${locali.length} ${locali.length === 1 ? 'passaggio' : 'passaggi'} da questo telefono non ancora arrivati.</p>` : ''}
    </details>`;
  const azioniHtml = puoAgire ? `
      <section class="scheda" id="segn-azioni">
        <h2>Il tuo intervento</h2>
        ${campiTesto('a-', 'Cosa hai fatto', 'Scrivi o detta')}
        ${campiFoto('a-')}
        <div class="campo">
          <label for="a-passa">A chi la passi</label>
          <select id="a-passa">${opzioniPassaggio('', 'Scegli…')}</select>
        </div>
        <p class="tenue segn-todo-previsto" id="a-todo-previsto" aria-live="polite"></p>
        <div class="campo">
          <label for="a-data-prevista">${FRASE_DATA_PREVISTA}</label>
          <input id="a-data-prevista" type="date" value="${scappaHtml(s.dataPrevista || '')}">
        </div>
        <p class="avviso avviso-errore nascosto" id="errore-azione"></p>
      </section>` : '';
  const riapriHtml = puoRiaprire ? `
      <section class="scheda" id="segn-riapri">
        <h2>Riapri</h2>
        ${campiTesto('r-', 'Perché', 'Per esempio: il cliente dice che perde ancora')}
        <div class="campo">
          <label for="r-passa">Deve passare</label>
          <select id="r-passa">${opzioniPassaggio('', '— la tengo io —')}</select>
        </div>
        <p class="tenue segn-todo-previsto" id="r-todo-previsto" aria-live="polite"></p>
        <p class="avviso avviso-errore nascosto" id="errore-riapri"></p>
        <button class="btn btn-primario" type="button" id="riapri">Riapri la segnalazione</button>
      </section>` : '';
  const tornaCantiereHtml = classe => (s.commessa ? `<a class="btn btn-secondario${classe}" id="torna-cantiere" href="${ROTTA}/cantiere?c=${encodeURIComponent(s.commessa)}">Torna a ${scappaHtml(etichettaCantiere(s.commessa))}</a>` : '');

  // «Cambiata mentre la guardavi» (0.66.7): in testa, avviso info.
  const cambiataHtml = cambiataMentre ? `<p class="avviso avviso-info" id="segn-cambiata" role="status">${scappaHtml(fraseCambiataMentre(cambiataMentre))}</p>` : '';
  if (pannelloPc) {
    // L'urgenza in testa alla scheda, nella stessa pillola dell'elenco.
    const urgenza = aperta ? urgenzaDi(s) : null;
    const pillola = urgenza && fraseAttesa(urgenza)
      ? `<span class="segn-urgenza-${urgenza.livello}"><span class="segn-attesa">${scappaHtml(fraseAttesa(urgenza))}</span></span>` : '';
    // Dalla 0.66.7 la storia è una parte a sé del corpo: sotto i 1620 px dati,
    // intervento, storia in colonna; da 1620 la storia sotto i dati, a sinistra,
    // e l'intervento a destra (da-pc.css).
    el.innerHTML = `
      ${cambiataHtml}
      <header class="pc-scheda-testa">
        ${doveHtml}
        ${titoloHtml}
        ${metaHtml}
        ${pillola}
      </header>
      <div class="pc-corpo">
        <div class="pc-contesto">
          <section class="scheda">${datiHtml}
          </section>
          ${todoHtml}
        </div>
        <div class="pc-lavorazione">
          ${azioniHtml}
          ${riapriHtml}
        </div>
        <div class="pc-storia">
          ${interventiHtml}
        </div>
      </div>
      ${puoAgire ? `
      <div class="barra-comandi" id="barra-scheda">
        ${tornaCantiereHtml(' pc-torna')}
        <button class="btn btn-primario" type="button" id="passa">Passa</button>
        ${puoChiudere ? '<button class="btn btn-successo" type="button" id="chiudi">Risolto, chiudi</button>' : ''}
      </div>` : (s.commessa ? `<div class="barra-comandi" id="barra-scheda">${tornaCantiereHtml(' pc-torna')}</div>` : '')}`;
  } else {
    // Al telefono (0.66.7): lo stato, poi il gesto, poi la storia. «Segnalazione
    // n. … · aperta da …» scende in fondo al riquadro.
    el.innerHTML = `
    ${cambiataHtml}
    <section class="scheda">
      ${titoloHtml}
      ${doveHtml}
      ${datiHtml}
      ${metaHtml}
    </section>
    ${puoAgire ? `${azioniHtml}
      <div class="barra-comandi" id="barra-scheda">
        <button class="btn btn-primario" type="button" id="passa">Passa</button>
        ${puoChiudere ? '<button class="btn btn-successo" type="button" id="chiudi">Risolto, chiudi</button>' : ''}
      </div>` : ''}
    ${riapriHtml}${interventiHtml}${todoHtml}
    ${tornaCantiereHtml('')}
    ${s.commessa ? '' : `<a class="btn btn-secondario" href="${ROTTA}">Torna alle segnalazioni</a>`}
    ${puoAgire ? '<div class="spazio-barra" aria-hidden="true"></div>' : ''}`;
  }

  // Sotto il passo che l'ha fatto nascere, la riga del suo to do (0.66.7), con
  // le frasi della 0.66.6: dalla lista `Task` (il numero -NN di IdTask è la
  // posizione del passo fra aperture, passaggi e riapertura) o, finché la lista
  // non lo porta, dalla coda del dispositivo (`idPasso`).
  const PASSI_CON_TODO = ['apertura', 'passaggio', 'riapertura'];
  const destinatarioDi = i => (i.azione === 'passaggio' ? i.passaA : (i.passaA || i.operatore)) || '';
  const todoDeiPassi = (crudi, storia) => {
    const righe = new Map();
    if (esterno()) return righe;
    const aggiungi = (idPasso, testoRiga) => {
      if (!idPasso) return;
      if (!righe.has(idPasso)) righe.set(idPasso, []);
      righe.get(idPasso).push(testoRiga);
    };
    const conTodo = crudi.filter(i => PASSI_CON_TODO.includes(i.azione));
    const letti = storia && Array.isArray(storia.todo) ? storia.todo : null;
    for (const t of letti || []) {
      const numero = Number(String(t.idTask || '').slice(-2));
      const passo = conTodo[numero - 1];
      if (passo) aggiungi(passo.idClient, rigaTodoDelPasso(destinatarioDi(passo), FRASI_STATO_TODO[t.stato] || t.stato || 'stato non letto'));
    }
    const delTelefono = todoDelTelefono(todoLocali, letti, esito => invio.RIFIUTI_DEFINITIVI[esito] || '', invio.MESSAGGIO_ATTESA_PASSO);
    for (const { p, frase } of delTelefono) aggiungi(p.idPasso, rigaTodoDelPasso(p.destinatario || '', frase));
    return righe;
  };
  const disegnaStoria = storia => {
    const lista = el.querySelector('#segn-storia');
    if (!lista) return;
    const crudi = storia && Array.isArray(storia.interventi) ? storia.interventi : [];
    const interventi = raggruppaStoria(crudi);
    const numeroPassi = interventi.filter(i => i.azione !== 'foto').length;
    const titolo = el.querySelector('#segn-interventi > summary h2');
    if (titolo) titolo.textContent = numeroPassi > 0 ? `Storia · ${numeroPassi} ${numeroPassi === 1 ? 'passaggio' : 'passaggi'}` : 'Storia';
    const todo = todoDeiPassi(crudi, storia);
    lista.innerHTML = interventi.length === 0
      ? `<li class="tenue">${s.locale ? 'Ancora nessuno: la segnalazione non è arrivata.' : 'Storia non disponibile senza rete.'}</li>`
      : interventi.map(i => `
        <li>
          ${fraseStoria(i)}
          <br><span class="tenue segn-storia-data">${dataLeggibile(i.data)}</span>
          ${i.testo ? `<br><span>${scappaHtml(i.testo)}</span>` : ''}
          ${Number(i.numeroFoto) ? `<br><span class="tenue segn-foto-passo">${i.numeroFoto} foto</span>` : ''}
          ${(todo.get(i.idClient) || []).map(r => `<br><span class="segn-todo-passo">${scappaHtml(r)}</span>`).join('')}
        </li>`).join('');
  };
  // I to do (dalla 0.48.0): letti con la storia dalle righe `Task`. Una riga in
  // Errore porta la frase di `Esito`; «Entro il» si cambia da qui.
  const disegnaTodo = storia => {
    const posto = el.querySelector('#segn-todo-scheda');
    if (!posto) return;
    const todo = storia && Array.isArray(storia.todo) ? storia.todo : [];
    const delTelefono = todoDelTelefono(todoLocali, storia && Array.isArray(storia.todo) ? storia.todo : null, esito => invio.RIFIUTI_DEFINITIVI[esito] || '', invio.MESSAGGIO_ATTESA_PASSO);
    posto.classList.toggle('nascosto', esterno() || (todo.length === 0 && delTelefono.length === 0));
    el.querySelector('#segn-todo-righe').innerHTML = righeTodo(todo, puoAprire(nome)) + righeTodoTelefono(delTelefono);
  };
  el.querySelector('#segn-todo-righe').addEventListener('click', async evento => {
    const bottone = evento.target.closest('[data-cambia-entro]');
    if (!bottone) return;
    const riga = bottone.closest('[data-id-task]');
    const storia = storiaSalvata(idSegnalazione);
    const t = ((storia && storia.todo) || []).find(x => x.idTask === riga.dataset.idTask);
    const esito = riga.querySelector('.segn-todo-cambio');
    const nuova = scadenzaDaCampo(riga.querySelector('[data-entro]').value);
    if (!t) return;
    if (nuova === null) { esito.textContent = 'La data non è valida.'; return; }
    bottone.disabled = true;
    esito.textContent = 'Cambio in corso…';
    const r = await cambiaScadenza({ idTask: t.idTask, operatore: nome, scadenzaPrima: t.scadenza || '', scadenza: nuova });
    bottone.disabled = false;
    esito.textContent = r.frase;
    esito.dataset.caso = r.caso;
    if (r.caso === 'ok' || r.caso === 'scadenza_cambiata') {
      // Si rilegge la storia: la data a video è quella del server.
      const nuovaStoria = await invio.leggiStoria(idSegnalazione);
      if (!inVista(`${ROTTA}/scheda`)) return;
      disegnaTodo(nuovaStoria);
      const dopo = el.querySelector(`[data-id-task="${CSS.escape(t.idTask)}"] .segn-todo-cambio`);
      if (dopo) { dopo.textContent = r.frase; dopo.dataset.caso = r.caso; }
    }
  });
  disegnaStoria(storiaSalvata(idSegnalazione));
  disegnaTodo(storiaSalvata(idSegnalazione));
  if (!s.locale) {
    invio.leggiStoria(idSegnalazione).then(storia => {
      if (inVista(`${ROTTA}/scheda`)) { disegnaStoria(storia); disegnaTodo(storia); }
    });
  }
  // Le foto arrivate, in piccolo: chieste al server adesso che la scheda è
  // aperta, mai nell'elenco (specifica 0.47.0 §2).
  // Un solo ascoltatore per le miniature della scheda, del server e del
  // telefono: il visore scorre fra tutte, nell'ordine «server, poi telefono».
  const didascaliaFoto = `${titoloDi(s)} · ${s.commessa}`;
  const apriDaScheda = evento => {
    const cella = evento.target.closest('button.segn-mini[data-nome], button.segn-mini[data-locale]');
    if (!cella) return;
    const dove = { foto: 'segnalazione', idSegnalazione };
    const nomiServer = fotoSchedaServer.id === idSegnalazione ? fotoSchedaServer.nomi : [];
    // «Passaggio 1 · Elena Conti · 14/12» (ritocco n. 66): le foto del server sono nell'ordine dei passaggi
    // della storia; se il conto non torna con i nomi letti, la didascalia resta quella comune.
    const perPassaggio = didascalieDeiPassaggi(storiaSalvata(idSegnalazione), nomiServer.length);
    const elementi = [
      ...nomiServer.map((nome, n) => ({ dove, nome, didascalia: perPassaggio[n] || undefined })),
      ...blobLocali.map(blob => ({ blob, didascalia: `${didascaliaFoto} · in invio` })),
    ];
    const posizione = cella.dataset.locale !== undefined
      ? nomiServer.length + Number(cella.dataset.locale)
      : Math.max(0, nomiServer.indexOf(cella.dataset.nome));
    apriVisore(elementi, posizione, didascaliaFoto);
  };
  for (const id of ['#segn-foto-server', '#segn-foto-locali']) {
    const blocco = el.querySelector(id);
    if (blocco) blocco.addEventListener('click', apriDaScheda);
  }
  if (fotoArrivate > 0) caricaFotoScheda(el, s);

  // La scheda si disegna subito con l'ultimo elenco salvato, che può essere
  // vecchio: un altro l'ha intanto passata o chiusa. Si rilegge, e se stato o
  // destinatario sono cambiati si ridisegna — ma non sopra un testo che
  // l'operatore sta già scrivendo: lì l'eventuale rifiuto del server
  // («già chiusa») lo dirà la coda.
  if (!giaRiletta && configurato() && navigator.onLine) {
    invio.leggiElenco().then(async () => {
      if (!inVista(`${ROTTA}/scheda`) || parametri.get('id') !== new URLSearchParams((location.hash.split('?')[1]) || '').get('id')) return;
      const { segnalazioni: aggiornate } = await statoAttuale();
      const nuova = aggiornate.find(x => x.idSegnalazione === idSegnalazione);
      const scritto = [...el.querySelectorAll('textarea')].some(t => t.value.trim()) || fotoNuove.length > 0;
      // «Cambiata mentre la guardavi» (0.66.7): un altro l'ha passata ad altri.
      const passataDaAltri = Boolean(nuova) && nuova.stato === 'Aperta' && nuova.toccaA && nuova.toccaA !== s.toccaA && nuova.ultimoOperatore !== nome;
      if (nuova && !scritto && (nuova.stato !== s.stato || nuova.toccaA !== s.toccaA)) {
        await vistaScheda(el, _sotto, parametri, true, passataDaAltri ? nuova.toccaA : '');
      } else if (passataDaAltri && !el.querySelector('#segn-cambiata')) {
        // Sopra un testo che si sta scrivendo la scheda non si ridisegna: l'avviso sì.
        el.insertAdjacentHTML('afterbegin', `<p class="avviso avviso-info" id="segn-cambiata" role="status">${scappaHtml(fraseCambiataMentre(nuova.toccaA))}</p>`);
        togliCambiata(idSegnalazione);
      }
    }).catch(() => {});
  }

  // Un tocco, un passo (dalla 0.48.2, decisione di Francesco del 03/12/2026):
  // i comandi della scheda si spengono SUBITO, prima di accodare, perché un
  // doppio tocco darebbe due passi e, col to do automatico, due to do. Si
  // riaccendono solo se il salvataggio non riesce.
  let inCorso = false;
  const comandi = () => ['#passa', '#chiudi', '#riapri'].map(q => el.querySelector(q)).filter(Boolean);
  const registra = async (dati, idErrore) => {
    if (inCorso) return;
    inCorso = true;
    comandi().forEach(b => { b.disabled = true; });
    const errore = el.querySelector(`#${idErrore}`);
    errore.classList.add('nascosto');
    fermaDettatura();
    // «Passa» e «Risolto, chiudi» aspettano 5 secondi, in cui si annullano.
    const annullabile = dati.azione === 'passaggio' || dati.azione === 'chiusura';
    const partireDopo = annullabile ? Date.now() + SECONDI_ANNULLA * 1000 : 0;
    let passo;
    try {
      passo = await coda.accoda({ idSegnalazione, autore: nome, commessa: s.commessa, ...dati, partireDopo, foto: fotoNuove.map(f => f.blob) });
    } catch (e) {
      inCorso = false;
      comandi().forEach(b => { b.disabled = false; });
      errore.textContent = messaggioSalvataggio(e, 'il passaggio');
      errore.classList.remove('nascosto');
      return;
    }
    azzeraFoto();
    invio.avvia();
    if (annullabile) {
      // Dopo un ritiro elenco, scheda e barra si ridisegnano subito (revisore B, 3).
      mostraAnnulla({ idPasso: passo.id, azione: dati.azione, passaA: dati.passaA || '', partireDopo, paginaDove: ROTTA, todo: Boolean(dati.todo) && !esterno(), dopo: () => invio.notifica() });
    }
    naviga(ROTTA);
  };

  const dataScelta = () => (el.querySelector('#a-data-prevista') || {}).value || '';
  // Dalla 0.66.6: la riga «crea un to do…» sotto il menù, prima di premere.
  const scriviPrevisione = (id, dati) => {
    const riga = el.querySelector(id);
    if (!riga) return;
    if (esterno()) { riga.textContent = ''; riga.dataset.caso = 'esterno'; return; }
    const p = previsioneTodo({ commessa: s.commessa, toccaA: s.toccaA, ...dati });
    riga.textContent = dati.azione === 'passaggio' && puoChiudere && p.frase ? `${p.frase} ${previsioneTodo({ azione: 'chiusura' }).frase}` : p.frase;
    riga.dataset.caso = p.caso;
  };
  if (puoAgire) {
    // Dalla 0.66.7 la data prevista è anche la scadenza del to do che nasce col passaggio.
    const passaggio = () => scriviPrevisione('#a-todo-previsto', { azione: 'passaggio', destinatario: el.querySelector('#a-passa').value, scadenza: scadenzaDaDataPrevista(dataScelta()) });
    el.querySelector('#a-passa').addEventListener('change', passaggio);
    for (const evento of ['input', 'change']) el.querySelector('#a-data-prevista').addEventListener(evento, passaggio);
    passaggio();
    fermaDettatura = collegaDettatura(el.querySelector('#a-detta'), el.querySelector('#a-testo'), el.querySelector('#a-avviso-detta'));
    collegaFoto(el, 'a-');
    el.querySelector('#passa').addEventListener('click', () => {
      const passaA = el.querySelector('#a-passa').value;
      if (!passaA) {
        const errore = el.querySelector('#errore-azione');
        errore.textContent = 'Scegli chi deve passare.';
        errore.classList.remove('nascosto');
        // La barra è fissa: «Passa» si preme da qualunque punto della pagina, e
        // l'errore sta in cima alla sezione. Lo si porta dove si vede.
        errore.scrollIntoView({ block: 'center' });
        return;
      }
      // Il to do va a chi tocca adesso: un secondo task, -02 e seguenti. Dalla
      // 0.63.0 (consegna §8) la si può ripassare a chi ce l'ha già, per aggiungere
      // dettagli: resta a lui, con un passaggio nuovo nella storia, senza un to do
      // in più.
      const todo = passaA === s.toccaA ? null : todoDelPasso(s.commessa, passaA, scadenzaDaDataPrevista(dataScelta()));
      registra({ azione: 'passaggio', passaA, testo: el.querySelector('#a-testo').value.trim(), dataPrevista: dataScelta(), todo }, 'errore-azione');
    });
    el.querySelector('#chiudi')?.addEventListener('click', () => {
      registra({ azione: 'chiusura', testo: el.querySelector('#a-testo').value.trim() }, 'errore-azione');
    });
  }
  if (puoRiaprire) {
    fermaDettatura = collegaDettatura(el.querySelector('#r-detta'), el.querySelector('#r-testo'), el.querySelector('#r-avviso-detta'));
    const riapertura = () => scriviPrevisione('#r-todo-previsto', { azione: 'riapertura', destinatario: el.querySelector('#r-passa').value || nome });
    el.querySelector('#r-passa').addEventListener('change', riapertura);
    riapertura();
    el.querySelector('#riapri').addEventListener('click', () => {
      const testo = el.querySelector('#r-testo').value.trim();
      if (!testo) {
        const errore = el.querySelector('#errore-riapri');
        errore.textContent = 'Scrivi perché la riapri.';
        errore.classList.remove('nascosto');
        return;
      }
      // Riaprire crea un to do nuovo (decisione di Francesco del 03/12/2026: «il
      // to do si passa e si evolve»), a chi tocca adesso: chi riceve, o chi riapre.
      const passaA = el.querySelector('#r-passa').value;
      const todo = todoDelPasso(s.commessa, passaA || nome);
      registra({ azione: 'riapertura', passaA, testo, todo }, 'errore-riapri');
    });
  }
}

// --- Le foto dal server nella scheda (0.47.0) -------------------------------------
// Specifica 0.47.0 §2. Le miniature arrivano solo quando si apre la scheda,
// mai nell'elenco; la foto intera solo al tocco. Niente si salva sul telefono:
// vedi core/foto-server.js. Miniature, foto intera e «Ultime foto del
// cantiere» stanno dalla 0.48.0 nella shell (core/foto-vista.js): le ultime
// foto si aprono da Foto cantiere (specifica 0.48.0 §1).

// Le foto della scheda aperta che stanno sul server, per il visore.
let fotoSchedaServer = { id: '', nomi: [] };

// Una didascalia per foto del server: «Passaggio N · Chi · GG/MM». Il numero è quello della Storia (i passaggi,
// senza le righe «foto» orfane). Vuota se il numero di foto della storia non è quello dei nomi letti.
export function didascalieDeiPassaggi(storia, quanteFoto) {
  const crudi = storia && Array.isArray(storia.interventi) ? storia.interventi : [];
  const righe = raggruppaStoria(crudi);
  const out = [];
  let numero = 0;
  for (const i of righe) {
    if (i.azione !== 'foto') numero += 1;
    const gg = /^\d{8}/.test(String(i.data || '')) ? `${String(i.data).slice(6, 8)}/${String(i.data).slice(4, 6)}` : '';
    const testo = [i.azione !== 'foto' ? `Passaggio ${numero}` : 'Foto', i.operatore || '', gg].filter(Boolean).join(' · ');
    for (let k = 0; k < (Number(i.numeroFoto) || 0); k += 1) out.push(testo);
  }
  return out.length === quanteFoto ? out : [];
}
// Gli indirizzi delle foto ancora sul telefono mostrate nella scheda: si
// rilasciano alla scheda dopo.
let urlFotoLocali = [];

async function caricaFotoScheda(el, s) {
  const griglia = el.querySelector('#segn-griglia');
  const esito = el.querySelector('#segn-foto-esito');
  const altre = el.querySelector('#segn-altre');
  if (!griglia) return;
  const dove = { foto: 'segnalazione', idSegnalazione: s.idSegnalazione };
  // Il tocco su una miniatura lo gestisce vistaScheda (visore unico, 0.66.6).
  let risultato;
  try {
    risultato = await miniatureSegnalazione(s.idSegnalazione);
  } catch (e) {
    if (!griglia.isConnected) return;
    esito.textContent = e.message;
    esito.className = 'avviso avviso-attenzione segn-foto-guasto';
    esito.dataset.caso = e.caso || '';
    mettiComandoCaso(esito, e.caso);
    // La frase dice di riprovare: il modo c'è, senza uscire dalla scheda.
    altre.textContent = 'Riprova a leggere le foto';
    altre.classList.remove('nascosto');
    altre.addEventListener('click', () => {
      altre.classList.add('nascosto');
      esito.className = 'tenue';
      esito.textContent = 'Foto in arrivo…';
      delete esito.dataset.caso;
      caricaFotoScheda(el, s);
    }, { once: true });
    return;
  }
  if (!griglia.isConnected) return;
  const { totale, escluse, nomi, miniature } = risultato;
  // I nomi di tutte le foto, anche quelle di cui non c'è ancora la miniatura:
  // il visore scorre fra tutte (0.66.6).
  fotoSchedaServer = { id: s.idSegnalazione, nomi: [...nomi] };
  griglia.innerHTML = miniature.map((m, i) => cellaMiniatura(m, i + 1)).join('');
  // Le foto col nome che il server non sa chiedere non spariscono in silenzio.
  const fuori = escluse
    ? ` · ${escluse} ${escluse === 1 ? 'foto ha' : 'foto hanno'} un nome che l'app non sa leggere: si vede${escluse === 1 ? '' : 'no'} solo dall'ufficio`
    : '';
  esito.className = 'tenue';
  esito.textContent = totale === 0
    ? `Non ci sono foto per questa segnalazione${fuori ? ` che l'app possa mostrare${fuori}` : ''}.`
    : `${totale} foto${fuori} · tocca una foto per vederla intera.`;
  // Le foto che mancano: un avviso solo sopra la griglia (Designer, 09/12 11:00).
  avvisaFotoNonCaricate(griglia, dove);
  const restanti = nomi.slice(miniature.length);
  if (restanti.length === 0) return;
  altre.textContent = `Altre ${restanti.length} foto`;
  altre.classList.remove('nascosto');
  altre.addEventListener('click', async () => {
    altre.classList.add('nascosto');
    const inizio = miniature.length;
    griglia.insertAdjacentHTML('beforeend', restanti.map(nome => cellaMiniatura({ nome })).join(''));
    await aGruppi(restanti.map((nome, i) => ({ nome, numero: inizio + i + 1 })), MINIATURE_INSIEME, async ({ nome, numero }) => {
      // Uscendo dalla scheda le richieste che restano non partono.
      if (!griglia.isConnected) return;
      let m;
      try {
        m = await unaMiniatura(dove, nome);
      } catch (e) {
        m = { nome, errore: e.caso && FRASI_FOTO[e.caso] ? e.caso : 'risposta_illeggibile', motivo: e.tecnico || '' };
      }
      const cella = [...griglia.querySelectorAll('[data-attesa]')].find(c => c.dataset.attesa === nome);
      if (cella) cella.outerHTML = cellaMiniatura(m, numero);
    });
    avvisaFotoNonCaricate(griglia, dove);
  }, { once: true });
}

// --- Impostazioni ---------------------------------------------------------------

function vistaImpostazioni(el) {
  assicuraStile();
  const i = impostazioniSegnalazioni();
  el.innerHTML = `
    <section class="scheda">
      <h2>Impostazioni Segnalazioni</h2>
      <form id="form-imp-segnalazioni">
        ${datiTecnici(configurato(), `
        <div class="campo">
          <label for="endpoint">Indirizzo di invio (URL)</label>
          <input id="endpoint" aria-label="Indirizzo di invio (URL)" type="url" inputmode="url" placeholder="https://&hellip;" value="${scappaHtml(i.endpoint)}">
        </div>
        <div class="campo">
          <label for="endpoint-elenco">Indirizzo dell'elenco (URL)</label>
          <input id="endpoint-elenco" aria-label="Indirizzo dell'elenco (URL)" type="url" inputmode="url" placeholder="https://&hellip;" value="${scappaHtml(i.endpointElenco)}">
          <p class="aiuto tenue">Tutti e due li comunica Francesco, o arrivano col codice da un altro telefono. Contengono una firma di accesso: vivono solo su questo dispositivo.</p>
        </div>
        <div class="campo">
          <label for="token">Codice di accesso</label>
          <input id="token" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" value="${scappaHtml(i.token)}">
        </div>`)}
        <button class="btn btn-primario" type="submit">Salva</button>
      </form>
      <p id="conferma" class="avviso avviso-info nascosto">Impostazioni salvate.</p>
    </section>
    <a class="btn btn-secondario" href="${ROTTA}">Torna alle segnalazioni</a>`;
  seguiConferma(el.querySelector('#form-imp-segnalazioni'), el.querySelector('#conferma'));
  el.querySelector('#form-imp-segnalazioni').addEventListener('submit', evento => {
    evento.preventDefault();
    const nuove = salvaImpostazioniSegnalazioni({
      endpoint: el.querySelector('#endpoint').value.trim(),
      endpointElenco: el.querySelector('#endpoint-elenco').value.trim(),
      token: el.querySelector('#token').value.trim(),
    });
    el.querySelector('#endpoint').value = nuove.endpoint ? normalizzaEndpoint(nuove.endpoint) : '';
    el.querySelector('#endpoint-elenco').value = nuove.endpointElenco ? normalizzaEndpoint(nuove.endpointElenco) : '';
    aggiornaStatoCollegamento(el, configurato());
    mostraConferma(el.querySelector('#conferma'), 'Impostazioni salvate.');
  });
}

// L'elenco e la scheda da PC (0.53.0): da-pc.js riceve da qui ciò che gli serve.
const pc = creaVistaPc({
  ROTTA, io, puoAprire, statoAttuale, toccanoA, passateDa, gruppiToccaATe, rigaSegnalazione, etichettaCantiere,
  titoloDi, luogo, FILTRI, ETICHETTE_ZONA, oraLeggibile, fraseElencoAggiornato, righeCoda, righeRifiutati, sezioneNotifiche,
  invio, collegaElenco, assicuraStile, daPc, legameCantiere,
  vistaScheda: (el, sotto, parametri) => vistaScheda(el, sotto, parametri),
  vistaNuova: el => vistaNuova(el),
});

// «Segnalazione inviata.» (P13, testo deciso dal Designer): si dice quando il
// server ha confermato l'apertura, non al tocco — senza rete l'apertura è solo
// in coda, e «inviata» sarebbe falso. Se arriva mentre si è altrove, non si dice.
let aperturaDaConfermare = '';
async function confermaApertura() {
  if (!aperturaDaConfermare) return;
  const passo = (await coda.elenca()).find(r => r.id === aperturaDaConfermare);
  if (!passo) { aperturaDaConfermare = ''; return; }
  if (passo.stato !== 'inviata') return;
  aperturaDaConfermare = '';
  if (passo.esitoServer && passo.esitoServer !== 'ok' && passo.esitoServer !== 'gia_presente') return;
  // Dalla 0.66.6 la conferma dice anche del to do, se il passo ne aveva uno.
  const todo = esterno() ? null : (await coda.elenca()).find(r => invio.eTodo(r) && r.idPasso === passo.id);
  const frase = todo ? `${FRASE_SEGNALAZIONE_INVIATA} ${FRASE_TODO_PARTITO(todo)}` : FRASE_SEGNALAZIONE_INVIATA;
  if (inVista()) confermaFatto({ frase, paginaDove: ROTTA });
}
const FRASE_TODO_PARTITO = todo => `Il to do per ${todo.destinatario} parte adesso.`;
export const FRASE_SEGNALAZIONE_INVIATA = 'Segnalazione inviata.';

invio.alCambiamento(() => { ridisegna(); avvisaBarra(); confermaApertura().catch(() => {}); });

export default {
  id: 'segnalazioni',
  titolo: 'Segnalazioni',
  descrizione: 'Problemi negli alloggi e nelle parti comuni: chi apre, chi passa, chi chiude',
  icona: '📋',
  // Dalla 0.57.0: spento per la persona del dispositivo registrato, sparisce da
  // home e barra (specifica identità §2.5). Non registrato: sempre, come prima.
  // L'indirizzo del server lo dà comunque (registraAccessoServer, qui sotto):
  // serve alla registrazione e agli altri moduli.
  visibile: () => moduloAcceso('segnalazioni'),
  // Dalla 0.62.0 (C18/P12): la shell lo chiede a ogni pagina del modulo.
  nonCollegato: {
    frase: 'Segnalazioni non è collegato: le segnalazioni non arrivano.',
    rotta: `${ROTTA}/impostazioni`,
    vero: () => !configurato(),
  },
  // La sua parte nel QR di configurazione completo (dalla 0.46.0).
  configurazione,
  registra(registraRotta) {
    // Lo storico di bolle e foto riletto dal server passa dall'indirizzo
    // dell'elenco e dal codice di questo modulo (dalla 0.46.0): la shell non
    // importa il modulo, è il modulo che le dice dove leggerli.
    // Dalla 0.66.2 anche chiave e codice ripresi dopo un cambio (core/ripresa.js):
    // la chiave nuova va nei due indirizzi, il codice al posto di quello vecchio.
    registraAccessoServer(() => {
      if (!configurato()) return null;
      const i = impostazioniSegnalazioni();
      return { indirizzo: normalizzaEndpoint(i.endpointElenco), token: i.token };
    }, ({ chiave, token }) => {
      if (!configurato()) return false;
      const i = impostazioniSegnalazioni();
      const conChiave = indirizzo => {
        const u = new URL(normalizzaEndpoint(indirizzo));
        u.searchParams.set('code', chiave);
        return u.toString();
      };
      salvaImpostazioniSegnalazioni({ endpoint: conChiave(i.endpoint), endpointElenco: conChiave(i.endpointElenco), token });
      return true;
    });
    registraRotta(ROTTA, vista);
    registraRotta(`${ROTTA}/cantiere`, vistaCantiere);
    // Dalla 0.48.0 le ultime foto stanno in Foto cantiere: un link vecchio a
    // questa rotta porta alla pagina nuova, col cantiere che aveva.
    registraRotta(`${ROTTA}/foto-cantiere`, (_el, _sotto, parametri) => {
      const c = parametri.get('c') || '';
      naviga(`#/foto/ultime${c ? `?c=${encodeURIComponent(c)}` : ''}`, true);
    });
    registraRotta(`${ROTTA}/nuova`, vistaNuova);
    registraRotta(`${ROTTA}/scheda`, vistaScheda);
    registraRotta(`${ROTTA}/impostazioni`, vistaImpostazioni);
    registraRotta(`${ROTTA}/configura`, vistaConfigura);
    registraRotta(`${ROTTA}/condividi`, vistaCondividi);
    window.addEventListener('online', () => invio.avvia());
    // I passi rimasti in coda partono anche senza aprire il modulo.
    if (configurato()) invio.avvia();
  },
  inCima,
  // Da PC (dalla 0.63.0) le tre zone della Home: core/home.js.
  zoneDaPc: ['tocca', 'girato', 'cantieri'],
  // Le pagine che da PC hanno un'altra forma (elenco e scheda affiancati): passando i
  // 1024 px solo queste si ridisegnano. «Nuova» e le impostazioni restano com'erano.
  cambiaConLoSchermo(hash) {
    return [ROTTA, `${ROTTA}/cantiere`, `${ROTTA}/scheda`].includes(hash);
  },
  // Per la barra laterale da PC (0.53.0): il numero di «Tocca a te» e, sotto la
  // voce, «Aperte per cantiere». La shell non sa com'è fatta la risposta: la
  // mostra. Senza modulo configurato o senza operatore non c'è niente da dire.
  async perBarra() {
    if (!configurato() || !io()) return { numero: 0, sotto: [] };
    const { segnalazioni } = await statoAttuale();
    return {
      numero: toccanoA(segnalazioni, io()).length,
      sotto: contaPerCantiere(segnalazioni, io()).map(c => ({
        href: `${ROTTA}/cantiere?c=${encodeURIComponent(c.commessa)}`,
        titolo: etichettaCantiere(c.commessa),
        nota: `${c.aperte} ${c.aperte === 1 ? 'aperta' : 'aperte'}${c.mie > 0 ? ` · ${c.mie} ${c.mie === 1 ? 'tocca' : 'toccano'} a te` : ''}`,
      })),
    };
  },
  // Dalla 0.44.0 una foto è un elemento della coda ma non è un passo: «In coda»
  // e «Bloccate» contano tutti gli elementi che devono ancora arrivare (anche
  // una foto ferma è una cosa che manca all'ufficio), «Oggi» conta passi e foto
  // a parte, e la riga «Foto in coda» dice quante di quelle in coda sono foto.
  async stato() {
    const passi = await coda.elenca().catch(() => []);
    const elenco = elencoSalvato();
    const oggi = coda.contatoriOggi();
    const fotoInCoda = passi.filter(p => invio.eFoto(p) && p.stato !== 'inviata').length;
    return {
      bozze: 0,
      inAttesa: passi.filter(p => p.stato === 'in_coda' || p.stato === 'invio').length,
      inErrore: passi.filter(p => p.stato === 'errore').length,
      oggi,
      oggiTesto: `${oggi.scattate} passaggi fatti, ${oggi.inviate} arrivati · ${oggi.foto} foto, ${oggi.fotoInviate} arrivate`,
      righe: [
        ['Foto in coda', String(fotoInCoda)],
        ['Elenco letto', elenco.lettoIl ? oraLeggibile(elenco.lettoIl) : 'mai'],
        ['Segnalazioni che toccano a te', String(toccanoA(segnalazioniDelTelefono(elenco.segnalazioni, passi, elenco.lettoIl), io()).length)],
      ],
    };
  },
};
