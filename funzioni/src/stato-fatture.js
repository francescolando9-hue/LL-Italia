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
//   stato            abilitato? amministratore? (e le scelte del filtro Stato,
//                    per il menù: dalla 0.58.1 STATI_FILTRO, non tutta la lista)
//   abilita, revoca  solo se firmate da un telefono amministratore
//   elenco-telefoni  solo per un amministratore
//   cerca            legge la lista, solo per un telefono abilitato. Dalla 0.83.0 anche
//                    { idFornitore }, il numero in anagrafica: la partita IVA la trova il
//                    server (src/anagrafica-fornitori.js) e non sta né negli indirizzi
//                    dell'app né nel registro
//
// Chi è amministratore lo dice l'impostazione STATO_FATTURE_AMMINISTRATORI
// (impronte separate da virgola), scritta dal PC 24/7 al rilascio. Un
// amministratore è anche lettore.
//
// Questo file non sa niente di Azure: riceve i telefoni (src/tabelle.js in
// esercizio, la memoria nei collaudi) e la lista (src/lista-stato-fatture.js,
// o la lista finta dei collaudi).
//
// Dalla 0.57.0 (specifica identità §3 e §4) i telefoni sono i DISPOSITIVI di
// src/identita.js: la stessa tabella per tutta l'app, con la persona assegnata
// dal gestionale. Qui resta lo Stato fatture: le azioni di prima (i telefoni
// ancora alla 0.56.0 le usano), la firma nuova `llitalia-1` e quella vecchia,
// accettata durante il passaggio. Chi legge: un dispositivo abilitato la cui
// persona ha lo Stato fatture acceso, o — senza persona, perché abilitato prima
// della 0.57.0 e non ancora assegnato — come prima.
import { tokenValido } from './regole.js';
import { ANCORA_DA_PAGARE, PARTITA_IVA, causaErroreLista, partitaIvaDi } from './lista-stato-fatture.js';
import { numeroFornitore } from './anagrafica-fornitori.js';
import { creaValidazione, AZIONI_VALIDAZIONE } from './validazione.js';
import {
  creaIdentita, creaNonceVisti, VERSIONE_FIRMA as VERSIONE_UNICA, VERSIONE_FIRMA_STATO_FATTURE, IMPRONTA, ID_DISPOSITIVO, CODICE,
  testoDaFirmare as testoUnico, nuovoCodice,
} from './identita.js';

export {
  FINESTRA_MS, ALFABETO_CODICE, ordinato, improntaDi, chiavePubblica, firmaValida, nuovoCodice, creaNonceVisti, amministratoriDa,
} from './identita.js';
// Dalla 0.60.0 anche le azioni della validazione (src/validazione.js).
// Una fattura «tutta UFF» (spese generali e tecniche): la commessa principale è
// UFF e fra tutte le commesse non ce n'è un'altra. Il separatore di `Commesse`
// non è fissato qui: vale qualsiasi carattere che non sia lettera, cifra o punto.
export function tuttaUff(r) {
  const uff = v => String(v || '').trim().toUpperCase() === 'UFF';
  if (!uff(r.commessa)) return false;
  const tutte = String(r.commesse || '').split(/[^A-Za-z0-9.]+/).filter(Boolean);
  return tutte.every(uff);
}

export const AZIONI = ['chiedi', 'stato', 'abilita', 'revoca', 'elenco-telefoni', 'cerca', ...AZIONI_VALIDAZIONE];
// La firma di prima (0.50.0–0.56.0), ancora accettata qui.
export const VERSIONE_FIRMA = VERSIONE_FIRMA_STATO_FATTURE;
export const VERSIONI_ACCETTATE = [VERSIONE_UNICA, VERSIONE_FIRMA_STATO_FATTURE];

const risposta = (stato, corpo) => ({ stato, corpo });

// La stringa della firma di prima (i telefoni alla 0.56.0, e il collaudo 42) e
// quella unica (dalla 0.57.0).
export const testoDaFirmare = d => testoUnico(d, VERSIONE_FIRMA_STATO_FATTURE);
export const testoDaFirmareUnica = d => testoUnico(d, VERSIONE_UNICA);

// --- La funzione ------------------------------------------------------------------
// `telefoni` è la tabella dei dispositivi (in esercizio `Dispositivi`);
// `vecchiTelefoni` quella dello Stato fatture, letta solo per la migrazione.
// `identita` si passa quando è condivisa con l'accesso e le segnalazioni.
export function creaStatoFatture({
  telefoni, vecchiTelefoni = null, identita = null, lista, validazioni = null, copie = null, righe = null, anagrafica = null, token, amministratori = [], registra = () => {}, accesso = () => {}, nonce = creaNonceVisti(), ora = () => Date.now(),
}) {
  const id = identita || creaIdentita({
    dispositivi: telefoni, vecchiTelefoni, amministratori, nonce, ora,
  });
  // `validazioni` è la lista ValidazioniFatture (src/lista-validazioni.js):
  // senza, le azioni della validazione rispondono `validazione_non_configurata`.
  // `copie` legge i PDF (src/copia-fattura.js) per l'azione `copia`.
  const validazione = validazioni ? creaValidazione({
    lista, validazioni, identita: id, copie, righe, ora,
  }) : null;
  telefoni = id.dispositivi; // eslint-disable-line no-param-reassign
  const eAdmin = impronta => id.scorta.has(impronta);
  const abilitato = riga => id.abilitato(riga);

  // Le tre serrature del corpo: token, campi, firma.
  async function verifica(d, log) {
    if (!d || !tokenValido(token, d.token)) return { rifiuto: risposta(401, { esito: 'token_non_valido' }) };
    if (!AZIONI.includes(d.azione)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'azione' }) };
    return id.verifica(d, { versioni: VERSIONI_ACCETTATE, nuovaChiave: d.azione === 'chiedi', log: { registra: (passo, e) => log.registra(passo.replace('dispositivi', 'telefoni'), e) } });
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

  async function abilitaORevoca(d, chi, log, c) {
    if (!c.amministra) return risposta(403, { esito: 'non_amministratore' });
    const p = d.parametri || {};
    if (!IMPRONTA.test(String(p.telefono || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'telefono' });
    let riga;
    try {
      riga = await id.dispositivo(p.telefono);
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

  async function elencoTelefoni(d, log, c) {
    if (!c.amministra) return risposta(403, { esito: 'non_amministratore' });
    let righe;
    try {
      await id.migra();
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

  // Il numero in anagrafica del fornitore di ogni riga. Serve solo ai collegamenti: se
  // l'anagrafica non si legge, le righe escono senza.
  async function conNumeri(righeViste, log) {
    if (!anagrafica || righeViste.length === 0) return righeViste;
    try {
      const numeri = await anagrafica.numeri(righeViste.map(r => partitaIvaDi(r.chiave)).filter(Boolean));
      return righeViste.map(r => (numeri.has(partitaIvaDi(r.chiave)) ? { ...r, idFornitore: numeri.get(partitaIvaDi(r.chiave)) } : r));
    } catch (e) {
      log.registra('anagrafica', e);
      return righeViste;
    }
  }

  async function cerca(d, riga, log, c) {
    if (!c.statoFatture) return risposta(403, { esito: 'non_abilitato' });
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
      // Dalla 0.58.1 solo le cinque scelte del filtro: un valore della lista che
      // non è fra queste (o un'app vecchia) ha il suo caso, non un errore generico.
      if (p.stato !== ANCORA_DA_PAGARE && !lista.STATI_FILTRO.includes(p.stato)) return risposta(400, { esito: 'stato_non_filtrabile', campo: 'stato' });
      filtri.stato = String(p.stato);
    }
    const idFornitore = p.idFornitore === undefined ? 0 : numeroFornitore(p.idFornitore);
    if (p.idFornitore !== undefined && (!idFornitore || filtri.fornitore)) return risposta(400, { esito: 'payload_incompleto', campo: 'idFornitore' });
    if (Object.keys(filtri).length === 0 && !idFornitore) return risposta(400, { esito: 'filtro_mancante' });
    if (p.senzaUff !== undefined && typeof p.senzaUff !== 'boolean') return risposta(400, { esito: 'payload_incompleto', campo: 'senzaUff' });
    const senzaUff = p.senzaUff === true;
    if (p.continua !== undefined && p.continua !== '' && !lista.continuaValido(p.continua)) return risposta(400, { esito: 'payload_incompleto', campo: 'continua' });
    // Il registro: chi ha guardato cosa (non i risultati).
    log.accesso(`cerca impronta=${d.impronta} nome=${JSON.stringify(riga.Nome || '')}${c.firma ? ` persona=${JSON.stringify(c.firma)}` : ''} filtri=${JSON.stringify({ ...filtri, ...(idFornitore ? { idFornitore } : {}) })}${p.continua ? ' (altre)' : ''}`);
    let fornitore = null;
    if (idFornitore) {
      try {
        if (!anagrafica) throw new Error('anagrafica non collegata');
        fornitore = await anagrafica.perNumero(idFornitore);
      } catch (e) {
        log.registra('anagrafica', e);
        return risposta(502, { esito: 'anagrafica_non_letta' });
      }
      if (!fornitore) return risposta(404, { esito: 'fornitore_sconosciuto' });
      // C'è, ma la sua partita IVA non si usa: le fatture non si possono cercare, e non è «sconosciuto».
      if (!PARTITA_IVA.test(fornitore.partitaIva)) return risposta(502, { esito: 'anagrafica_non_letta' });
      filtri.partitaIva = fornitore.partitaIva;
    }
    let esito;
    try {
      esito = await lista.cerca(filtri, p.continua || '');
      // Dalla 0.61.0, al telefono (`senzaUff`): via le fatture tutte UFF. Una
      // pagina rimasta vuota non dice niente: si legge la successiva, fino a 5.
      if (senzaUff) {
        esito = { ...esito, righe: esito.righe.filter(r => !tuttaUff(r)) };
        for (let giri = 1; esito.righe.length === 0 && esito.continua && giri < 5; giri += 1) {
          const dopo = await lista.cerca(filtri, esito.continua);
          esito = { ...esito, righe: dopo.righe.filter(r => !tuttaUff(r)), continua: dopo.continua };
        }
      }
      esito = { ...esito, righe: await conNumeri(esito.righe, log), ...(fornitore ? { fornitore } : {}) };
    } catch (e) {
      // Nessun fornitore o troppi: è la risposta, non un guasto della lista.
      if (e && e.esitoRicerca) return risposta(e.statoRicerca, { esito: e.esitoRicerca, cercato: e.cercato, ...(e.quanti ? { quanti: e.quanti } : {}) });
      log.registra('lista', e);
      return risposta(502, { esito: causaErroreLista(e) });
    }
    // Quante righe ha letto l'elenco dei fornitori, e in quanto tempo (misura
    // chiesta dalla consegna): nel registro degli accessi, senza i nomi.
    if (filtri.fornitore && typeof lista.elencoNomi === 'function' && lista.elencoNomi()) {
      log.accesso(`elenco fornitori ${JSON.stringify(lista.elencoNomi())}`);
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
      if (d.azione === 'chiedi') return chiedi(d, riga, spki, log);
      let c;
      try {
        c = await id.contestoDi(riga);
      } catch (e) {
        log.registra('persone_lettura', e);
        return risposta(500, { esito: 'errore_telefoni' });
      }
      switch (d.azione) {
        // `abilitato` qui vuol dire «legge lo Stato fatture»: la tessera in
        // home dipende da questo. `persona` dalla 0.57.0, per chi è registrato.
        case 'stato': return risposta(200, {
          esito: 'ok', abilitato: c.statoFatture, amministratore: c.amministra, partizione: riga.partizione, nome: riga.Nome || '',
          codice: riga.partizione === 'in-attesa' ? riga.Codice || '' : '', stati: lista.STATI_FILTRO, persona: c.firma,
          // Dalla 0.60.0: valida le fatture girate a lui (modulo acceso).
          validaFatture: c.validaFatture,
        });
        case 'abilita':
        case 'revoca': return abilitaORevoca(d, d.impronta, log, c);
        case 'elenco-telefoni': return elencoTelefoni(d, log, c);
        case 'cerca': return cerca(d, riga, log, c);
        default:
          if (!validazione) return risposta(503, { esito: 'validazione_non_configurata' });
          return validazione.gestisci(d, c, log);
      }
    },
  };
}
