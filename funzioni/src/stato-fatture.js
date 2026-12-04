// La funzione dello Stato fatture (dalla 0.50.0, specifica 0.50.0 §3).
//
//   POST /api/stato-fatture   { token, azione, impronta, istante, nonce,
//                               parametri, firma, [chiavePubblica] }
//
// Tre serrature: la chiave della funzione nell'indirizzo (`?code=`), il codice
// di accesso nel corpo (lo stesso delle segnalazioni, TOKEN_SEGNALAZIONI: il QR
// di configurazione resta uno e non si rifà niente sui telefoni) e la FIRMA del
// telefono. Ogni richiesta porta `impronta`, `azione`, `istante`, `nonce` e i
// `parametri`, firmati con la chiave privata del telefono, che non esce mai dal
// browser (ECDSA P-256, SHA-256, firma r||s di WebCrypto). La funzione verifica
// con la chiave pubblica registrata, scarta un `istante` più lontano di 2
// minuti e un `nonce` già visto.
//
// Azioni:
//   chiedi           registra la richiesta (chiave pubblica, idDispositivo,
//                    nome, data) in `in-attesa`, con un codice da confrontare
//   stato            abilitato? amministratore? (e gli stati della lista, per
//                    il menù: l'app non ne tiene una copia)
//   abilita, revoca  solo se firmate da un telefono amministratore
//   elenco-telefoni  solo per un amministratore
//   cerca            legge la lista, solo per un telefono abilitato
//
// Chi è amministratore lo dice l'impostazione STATO_FATTURE_AMMINISTRATORI
// (impronte separate da virgola), scritta dal PC 24/7 al rilascio. Un
// amministratore è anche lettore.
//
// Questo file non sa niente di Azure: riceve i telefoni (src/tabelle.js in
// esercizio, la memoria nei collaudi) e la lista (src/lista-stato-fatture.js,
// o la lista finta dei collaudi).
import crypto from 'node:crypto';
import { tokenValido } from './regole.js';
import { causaErroreLista } from './lista-stato-fatture.js';

export const FINESTRA_MS = 2 * 60 * 1000;
export const AZIONI = ['chiedi', 'stato', 'abilita', 'revoca', 'elenco-telefoni', 'cerca'];
export const VERSIONE_FIRMA = 'llitalia-stato-fatture-1';
const IMPRONTA = /^[A-Za-z0-9_-]{43}$/;
const NONCE = /^[A-Za-z0-9_-]{16,64}$/;
const FIRMA = /^[A-Za-z0-9_-]{86}$/;
const ID_DISPOSITIVO = /^[A-Za-z0-9-]{8,64}$/;
const CHIAVE_PUBBLICA = /^[A-Za-z0-9_-]{80,200}$/;
// Il codice della richiesta, mostrato sotto il QR: senza lettere che si
// confondono (0/O, 1/I/L).
// Dalla revisione del Designer (0.50.0): il codice si scrive anche a mano,
// quindi niente caratteri che si confondono — né 0/O, 1/I/L, né 8/B.
export const ALFABETO_CODICE = 'ACDEFGHJKMNPQRSTUVWXYZ2345679';
const CODICE = /^[ACDEFGHJKMNPQRSTUVWXYZ2345679]{6}$/;

const risposta = (stato, corpo) => ({ stato, corpo });

// --- La stringa che si firma ---------------------------------------------------
// La stessa, carattere per carattere, in modules/stato-fatture/firma.js: il
// collaudo 42 le confronta. Oggetti con le chiavi in ordine, così l'ordine in
// cui l'app ha scritto i parametri non cambia la firma.
export function ordinato(v) {
  if (Array.isArray(v)) return v.map(ordinato);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.keys(v).sort().map(k => [k, ordinato(v[k])]));
  }
  return v;
}

export function testoDaFirmare({ azione, impronta, istante, nonce, parametri }) {
  return `${VERSIONE_FIRMA}\n${JSON.stringify(ordinato({ azione, impronta, istante, nonce, parametri: parametri || {} }))}`;
}

// --- Chiavi e firme ----------------------------------------------------------------
export const improntaDi = spkiB64url => crypto.createHash('sha256').update(Buffer.from(spkiB64url, 'base64url')).digest('base64url');

// La chiave pubblica, solo se è davvero una P-256: un'altra curva o un tipo
// diverso valgono «chiave non valida».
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
  const byte = casuale(6);
  return [...byte].map(b => ALFABETO_CODICE[b % ALFABETO_CODICE.length]).join('');
}

// I nonce visti, finché non scade la loro finestra. Stanno nella memoria
// dell'istanza: vedi i punti aperti del ritorno 0.50.0 (più istanze).
export function creaNonceVisti() {
  const visti = new Map(); // nonce → scade (ms)
  return {
    visti,
    // Vero se il nonce è nuovo (e da ora è visto).
    segna(nonce, ora) {
      for (const [n, scade] of visti) if (scade < ora) visti.delete(n);
      if (visti.has(nonce)) return false;
      visti.set(nonce, ora + 2 * FINESTRA_MS);
      return true;
    },
  };
}

export const amministratoriDa = testo => String(testo || '').split(',').map(s => s.trim()).filter(s => IMPRONTA.test(s));

// --- La funzione ------------------------------------------------------------------
export function creaStatoFatture({
  telefoni, lista, token, amministratori = [], registra = () => {}, accesso = () => {}, nonce = creaNonceVisti(), ora = () => Date.now(),
}) {
  const admin = new Set(amministratori);
  const eAdmin = impronta => admin.has(impronta);
  const abilitato = riga => Boolean(riga) && (riga.partizione === 'abilitati' || (eAdmin(riga.impronta) && riga.partizione !== 'revocati'));

  // Le tre serrature del corpo: token, campi, firma. Restituisce la riga del
  // telefono (o, per `chiedi`, la chiave che porta) oppure la risposta di rifiuto.
  async function verifica(d, log) {
    if (!d || !tokenValido(token, d.token)) return { rifiuto: risposta(401, { esito: 'token_non_valido' }) };
    if (!AZIONI.includes(d.azione)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'azione' }) };
    for (const [campo, forma] of [['impronta', IMPRONTA], ['nonce', NONCE], ['firma', FIRMA]]) {
      if (!forma.test(String(d[campo] || ''))) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo }) };
    }
    if (!Number.isSafeInteger(d.istante)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'istante' }) };
    if (d.parametri !== undefined && (typeof d.parametri !== 'object' || d.parametri === null || Array.isArray(d.parametri))) {
      return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'parametri' }) };
    }
    const adesso = ora();
    if (Math.abs(adesso - d.istante) > FINESTRA_MS) return { rifiuto: risposta(401, { esito: 'istante_fuori_finestra', scarto: adesso - d.istante }) };

    let riga = null;
    let spki;
    try {
      riga = await telefoni.leggi(d.impronta);
    } catch (e) {
      log.registra('telefoni_lettura', e);
      return { rifiuto: risposta(500, { esito: 'errore_telefoni' }) };
    }
    if (d.azione === 'chiedi') {
      spki = String(d.chiavePubblica || '');
      if (!CHIAVE_PUBBLICA.test(spki)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'chiavePubblica' }) };
      if (improntaDi(spki) !== d.impronta) return { rifiuto: risposta(400, { esito: 'impronta_diversa' }) };
    } else {
      if (!riga) return { rifiuto: risposta(403, { esito: 'telefono_sconosciuto' }) };
      spki = riga.ChiavePubblica;
    }
    const chiave = chiavePubblica(spki);
    if (!chiave) return { rifiuto: risposta(400, { esito: 'chiave_non_valida' }) };
    if (!firmaValida(chiave, testoDaFirmare(d), d.firma)) return { rifiuto: risposta(401, { esito: 'firma_non_valida' }) };
    // Il nonce si segna solo DOPO la firma: richieste non firmate non devono
    // poter riempire la memoria dei nonce.
    if (!nonce.segna(d.nonce, adesso)) return { rifiuto: risposta(401, { esito: 'nonce_ripetuto' }) };
    return { riga, spki };
  }

  async function chiedi(d, riga, spki, log) {
    const p = d.parametri || {};
    const nome = String(p.nome || '').trim();
    if (!nome || nome.length > 60 || /[\u0000-\u001f<>]/.test(nome)) return risposta(400, { esito: 'payload_incompleto', campo: 'nome' });
    if (!ID_DISPOSITIVO.test(String(p.idDispositivo || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idDispositivo' });
    if (abilitato(riga)) return risposta(200, { esito: 'gia_abilitato', abilitato: true, amministratore: eAdmin(d.impronta) });
    const codice = nuovoCodice();
    const campi = {
      ChiavePubblica: spki, IdDispositivo: p.idDispositivo, Nome: nome, Codice: codice, Richiesta: new Date(ora()).toISOString(),
    };
    try {
      // Un telefono revocato che chiede di nuovo torna in attesa: la riga si
      // sposta, e la data della revoca resta scritta.
      if (riga) await telefoni.sposta(riga, 'in-attesa', campi);
      else await telefoni.scrivi('in-attesa', d.impronta, campi);
    } catch (e) {
      log.registra('telefoni_scrittura', e);
      return risposta(500, { esito: 'errore_telefoni' });
    }
    return risposta(200, { esito: 'in_attesa', codice });
  }

  async function abilitaORevoca(d, chi, log) {
    if (!eAdmin(d.impronta)) return risposta(403, { esito: 'non_amministratore' });
    const p = d.parametri || {};
    if (!IMPRONTA.test(String(p.telefono || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'telefono' });
    let riga;
    try {
      riga = await telefoni.leggi(p.telefono);
    } catch (e) {
      log.registra('telefoni_lettura', e);
      return risposta(500, { esito: 'errore_telefoni' });
    }
    if (!riga) return risposta(404, { esito: 'telefono_sconosciuto' });
    const adesso = new Date(ora()).toISOString();
    try {
      if (d.azione === 'abilita') {
        if (riga.partizione === 'abilitati') return risposta(200, { esito: 'gia_abilitato' });
        if (riga.partizione !== 'in-attesa') return risposta(409, { esito: 'non_in_attesa', partizione: riga.partizione });
        if (!CODICE.test(String(p.codice || '')) || p.codice !== riga.Codice) return risposta(409, { esito: 'codice_diverso' });
        await telefoni.sposta(riga, 'abilitati', { Abilitato: adesso, AbilitatoDa: chi });
        return risposta(200, { esito: 'ok', telefono: p.telefono, nome: riga.Nome });
      }
      if (eAdmin(p.telefono)) return risposta(409, { esito: 'amministratore_non_revocabile' });
      if (riga.partizione === 'revocati') return risposta(200, { esito: 'gia_revocato' });
      await telefoni.sposta(riga, 'revocati', { Revocato: adesso, RevocatoDa: chi });
      return risposta(200, { esito: 'ok', telefono: p.telefono, nome: riga.Nome });
    } catch (e) {
      log.registra('telefoni_scrittura', e);
      return risposta(500, { esito: 'errore_telefoni' });
    }
  }

  async function elencoTelefoni(d, log) {
    if (!eAdmin(d.impronta)) return risposta(403, { esito: 'non_amministratore' });
    let righe;
    try {
      righe = await telefoni.elenca();
    } catch (e) {
      log.registra('telefoni_lettura', e);
      return risposta(500, { esito: 'errore_telefoni' });
    }
    // Niente chiavi pubbliche né id dei dispositivi verso il telefono, e
    // nemmeno il codice della richiesta: il codice lo legge Francesco sullo
    // schermo di chi chiede (nel QR o scritto sotto), ed è la prova che ha il
    // telefono davanti. Se lo desse il server, «Abilita» dall'elenco non
    // proverebbe niente (rilievo del revisore sulla 0.50.0).
    const vista = r => ({
      telefono: r.impronta, nome: r.Nome || '', richiesta: r.Richiesta || '',
      abilitato: r.Abilitato || (eAdmin(r.impronta) ? r.Richiesta || '' : ''), revocato: r.Revocato || '', ultimoUso: r.UltimoUso || '', amministratore: eAdmin(r.impronta),
    });
    // L'amministratore legge anche lui, ma la sua riga resta dove l'ha messa la
    // richiesta: si mostra fra gli abilitati, non fra le richieste da abilitare.
    const posto = r => (eAdmin(r.impronta) && r.partizione === 'in-attesa' ? 'abilitati' : r.partizione);
    const di = partizione => righe.filter(r => posto(r) === partizione).map(vista)
      .sort((a, b) => String(b.abilitato || b.richiesta).localeCompare(String(a.abilitato || a.richiesta)));
    return risposta(200, { esito: 'ok', abilitati: di('abilitati'), inAttesa: di('in-attesa'), revocati: di('revocati') });
  }

  async function cerca(d, riga, log) {
    if (!abilitato(riga)) return risposta(403, { esito: 'non_abilitato' });
    const p = d.parametri || {};
    const filtri = {};
    if (p.cantiere) {
      if (!/^[A-Z0-9.]{2,12}$/.test(String(p.cantiere))) return risposta(400, { esito: 'payload_incompleto', campo: 'cantiere' });
      filtri.cantiere = String(p.cantiere);
    }
    if (p.fornitore) {
      const f = String(p.fornitore).trim();
      if (f.length < 3 || f.length > 60) return risposta(400, { esito: 'fornitore_corto' });
      filtri.fornitore = f;
    }
    if (p.stato) {
      if (!lista.STATI.includes(p.stato)) return risposta(400, { esito: 'payload_incompleto', campo: 'stato' });
      filtri.stato = String(p.stato);
    }
    if (Object.keys(filtri).length === 0) return risposta(400, { esito: 'filtro_mancante' });
    if (p.continua !== undefined && p.continua !== '' && !lista.continuaValido(p.continua)) return risposta(400, { esito: 'payload_incompleto', campo: 'continua' });
    // Il registro: chi ha guardato cosa (non i risultati).
    log.accesso(`cerca impronta=${d.impronta} nome=${JSON.stringify(riga.Nome || '')} filtri=${JSON.stringify(filtri)}${p.continua ? ' (altre)' : ''}`);
    let esito;
    try {
      esito = await lista.cerca(filtri, p.continua || '');
    } catch (e) {
      log.registra('lista', e);
      return risposta(502, { esito: causaErroreLista(e) });
    }
    // L'ultimo uso, nella riga dove sta (anche quella dell'amministratore, che
    // può essere rimasta in `in-attesa`): se non si scrive, la ricerca risponde
    // lo stesso.
    try {
      await telefoni.aggiorna(riga.partizione, riga.impronta, { UltimoUso: new Date(ora()).toISOString() });
    } catch (e) {
      log.registra('telefoni_ultimo_uso', e);
    }
    return risposta(200, { esito: 'ok', ...esito });
  }

  return {
    // `chiamata` porta il registro di questa chiamata (in esercizio quello del
    // contesto della funzione): due richieste insieme non si scambiano le righe.
    async gestisci(d, chiamata = {}) {
      const log = { registra: chiamata.registra || registra, accesso: chiamata.accesso || accesso };
      const v = await verifica(d, log);
      if (v.rifiuto) return v.rifiuto;
      const { riga, spki } = v;
      switch (d.azione) {
        case 'chiedi': return chiedi(d, riga, spki, log);
        case 'stato': return risposta(200, {
          esito: 'ok', abilitato: abilitato(riga), amministratore: eAdmin(d.impronta), partizione: riga.partizione, nome: riga.Nome || '',
          codice: riga.partizione === 'in-attesa' ? riga.Codice || '' : '', stati: lista.STATI,
        });
        case 'abilita':
        case 'revoca': return abilitaORevoca(d, d.impronta, log);
        case 'elenco-telefoni': return elencoTelefoni(d, log);
        default: return cerca(d, riga, log);
      }
    },
  };
}
