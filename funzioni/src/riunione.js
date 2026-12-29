// Le foto «Per la riunione» (decisione di Francesco del 29/12/2026): chi scatta segna la
// foto, in riunione si apre l'elenco e si tocca «Vista».
//
//   POST /api/riunione   { token, azione, impronta, istante, nonce, parametri, firma }
//
// Tre serrature, come il Magazzino: la chiave della funzione nell'indirizzo (`?code=`), il
// codice di accesso nel corpo e la FIRMA del dispositivo. Senza firma niente.
//
// Azioni (parametri), e chi:
//   segna    { idFoto, commessa, riga?, dataSegno, idRichiesta }   modulo Foto
//   togli    { idFoto, idRichiesta }                               modulo Foto
//   elenco   { commessa? }                    modulo Foto, o il dispositivo «Riunione»
//   vista    { idFoto }                       come sopra
//   rimetti  { idFoto, idRichiesta }          come sopra: annulla una «Vista» toccata per errore
//   storico  { giorno?, commessa? }           come sopra
//   foto     { idFoto, formato }              come sopra, SOLO le foto segnate
//
// Due strade diverse: la FOTO passa dal flusso di SharePoint, il SEGNO da qui. Il segno può
// arrivare prima, e una foto può sparire dalla raccolta. Per questo il segno non controlla la
// foto, e chi legge l'elenco guarda ogni volta la raccolta, per identificativo e senza limite di
// giorni: `foto.stato` è `arrivata`, `non_arrivata` (mai arrivata o tolta: da qui non si
// distinguono) o `non_letta` (la raccolta non ha risposto). Mai un errore al posto dell'elenco.
//
// Il dispositivo «Riunione» non ha il modulo Foto (senza `firma` il livello non c'è,
// src/livelli.js) e non lo prende: legge le foto da qui, e solo quelle segnate.
import {
  tokenValido, ID_VALIDO, dataPrevistaValida, rigaFotoCantiere, rispostaFileFoto,
} from './regole.js';
import { DESTINATARIO_SEMPRE } from './identita.js';
import { istanteDi, cifreItaliane } from './segnalazioni-database.js';
import { COMMESSA } from './magazzino.js';
import { RIUNIONE } from './miniature.js';

export const AZIONI_RIUNIONE = ['segna', 'togli', 'elenco', 'vista', 'rimetti', 'storico', 'foto'];
export const SCRITTURE_RIUNIONE = ['segna', 'togli', 'vista', 'rimetti'];
// Ciò che può fare il dispositivo «Riunione» senza il modulo Foto.
export const AZIONI_SALA = ['elenco', 'vista', 'rimetti', 'storico', 'foto'];
export const RIGA_MASSIMA = 200;
// Quante foto in una risposta. Oltre, `troncato`: si chiede un cantiere solo.
export const MASSIMO_ELENCO = 120;
// Quante righe si contano per il `totale` delle foto da vedere («120 di 134»): solo righe del
// database; la raccolta si legge per le prime MASSIMO_ELENCO.
export const MASSIMO_CONTATE = 1000;
// Lo storico senza un giorno: gli ultimi 60, come lo storico degli invii.
export const GIORNI_STORICO_RIUNIONE = 60;

const risposta = (stato, corpo) => ({ stato, corpo });
const iso = v => (v ? new Date(v).toISOString() : '');
// Il giorno italiano di un istante, AAAA-MM-GG.
const giornoItaliano = v => cifreItaliane(v).slice(0, 8).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
const mezzanotteItaliana = giorno => istanteDi(`${giorno}T00:00:00`);
const giornoDopo = giorno => new Date(Date.parse(`${giorno}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);

// `identita`: src/identita.js. `archivio`: src/riunione-database.js. `raccolta`: src/sharepoint.js
// (`fotoCantierePerId`, `scaricaFile`). `accesa`: l'interruttore; spento non si apre niente.
export function creaRiunione({
  identita, archivio, raccolta, token, accesa = false, ora = () => Date.now(),
}) {
  async function chi(d, log) {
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
    if (!c.registrato) return { rifiuto: risposta(403, { esito: 'dispositivo_non_registrato' }) };
    const inSala = c.firma === DESTINATARIO_SEMPRE && AZIONI_SALA.includes(d.azione);
    if (!c.moduli.includes('foto') && !inSala) return { rifiuto: risposta(403, { esito: 'modulo_spento', modulo: 'foto' }) };
    await identita.ultimoUso(v.riga, log);
    return { persona: c.firma };
  }

  // Le righe del database con accanto ciò che dice la raccolta in questo momento.
  async function conFoto(righe, log) {
    let trovate = null;
    try {
      const lette = righe.length ? await raccolta.fotoCantierePerId(righe.map(r => r.IdFoto)) : [];
      trovate = new Map(lette.map(r => [String(r.IdClient || '').toLowerCase(), r]));
    } catch (e) {
      log.registra('raccolta', e);
    }
    return righe.map(r => {
      const f = trovate && trovate.get(r.IdFoto.toLowerCase());
      const foto = !trovate ? { stato: 'non_letta' } : !f ? { stato: 'non_arrivata' } : { stato: 'arrivata', ...rigaFotoCantiere(f) };
      // Il cantiere corretto dall'ufficio nella raccolta: la foto si vede lo stesso, e si dice.
      if (f && f.Commessa && f.Commessa !== r.Commessa) foto.commessa = f.Commessa;
      return {
        idFoto: r.IdFoto, commessa: r.Commessa, riga: r.Riga || '', segnataDa: r.SegnataDa, segnataIl: iso(r.SegnataIl),
        ...(r.VistaIl ? { vistaDa: r.VistaDa, vistaIl: iso(r.VistaIl) } : {}),
        foto,
      };
    });
  }

  // Gruppi nell'ordine in cui compaiono: con le righe già in ordine di tempo, prima il più nuovo.
  function aGruppi(righe, chiave, valoreDi) {
    const gruppi = new Map();
    for (const r of righe) {
      const v = valoreDi(r);
      if (!gruppi.has(v)) gruppi.set(v, { [chiave]: v, foto: [] });
      gruppi.get(v).foto.push(r);
    }
    return [...gruppi.values()];
  }

  async function scrivi(azione, p, persona, log) {
    const adesso = new Date(ora());
    let r;
    try {
      if (azione === 'segna') {
        // L'ora del tocco. Un telefono con l'orologio avanti non resta in cima all'elenco per giorni.
        const tocco = istanteDi(p.dataSegno, { ora: adesso, registra: log.registra });
        r = await archivio.segna({
          idFoto: p.idFoto, commessa: p.commessa, riga: String(p.riga || '').replace(/\s+/g, ' ').trim().slice(0, RIGA_MASSIMA),
          chi: persona, quando: tocco > adesso ? adesso : tocco, idRichiesta: p.idRichiesta,
        });
      } else if (azione === 'togli') {
        r = await archivio.togli({ idFoto: p.idFoto, chi: persona, idRichiesta: p.idRichiesta });
      } else if (azione === 'rimetti') {
        r = await archivio.rimetti({ idFoto: p.idFoto, chi: persona, idRichiesta: p.idRichiesta });
      } else {
        r = await archivio.vista({ idFoto: p.idFoto, chi: persona });
      }
    } catch (e) {
      log.registra(azione, e);
      return risposta(500, { esito: 'errore_scrittura_riunione' });
    }
    const corpo = { esito: r.esito, idFoto: p.idFoto, ...(r.vistaIl ? { vistaDa: r.vistaDa, vistaIl: iso(r.vistaIl) } : {}) };
    // Riuscite anche le ripetizioni: ciò che si voleva c'è già. Il resto è un rifiuto definitivo.
    const riuscita = ['ok', 'gia_presente', 'gia_segnata', 'gia_tolta', 'gia_da_vedere'].includes(r.esito) || (azione === 'vista' && r.esito === 'gia_vista');
    return risposta(riuscita ? 200 : 409, corpo);
  }

  // Il campo che manca o non va, o ''.
  function campoSbagliato(azione, p) {
    if (['segna', 'togli', 'vista', 'rimetti', 'foto'].includes(azione) && !ID_VALIDO.test(String(p.idFoto || ''))) return 'idFoto';
    if (['segna', 'togli', 'rimetti'].includes(azione) && !ID_VALIDO.test(String(p.idRichiesta || ''))) return 'idRichiesta';
    if (azione === 'segna' || (p.commessa !== undefined && ['elenco', 'storico'].includes(azione))) {
      if (!COMMESSA.test(String(p.commessa || ''))) return 'commessa';
    }
    if (azione === 'segna' && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(String(p.dataSegno || ''))) return 'dataSegno';
    if (azione === 'segna' && p.riga !== undefined && p.riga !== null && typeof p.riga !== 'string') return 'riga';
    if (azione === 'storico' && p.giorno !== undefined && !dataPrevistaValida(p.giorno)) return 'giorno';
    if (azione === 'foto' && !['miniatura', 'intera'].includes(p.formato)) return 'formato';
    return '';
  }

  async function leggiFoto(p, log) {
    let f;
    try {
      if (!await archivio.cerca(p.idFoto)) return risposta(404, { esito: 'foto_non_segnata' });
      [f] = await raccolta.fotoCantierePerId([p.idFoto]);
    } catch (e) {
      log.registra('foto', e);
      return risposta(500, { esito: 'errore_lettura_foto' });
    }
    if (!f) return risposta(404, { esito: 'foto_non_arrivata' });
    return rispostaFileFoto(f, p.idFoto, p.formato, raccolta, log.registra, RIUNIONE);
  }

  async function gestisci(dati, { registra = () => {}, accesso = () => {} } = {}) {
    const log = { registra };
    if (!dati || typeof dati !== 'object' || Array.isArray(dati)) return risposta(400, { esito: 'payload_incompleto', campo: 'corpo' });
    if (!tokenValido(token, dati.token)) return risposta(401, { esito: 'token_non_valido' });
    const { azione } = dati;
    if (!AZIONI_RIUNIONE.includes(azione)) return risposta(400, { esito: 'payload_incompleto', campo: 'azione' });
    // Spento: a chi legge si dice di non mostrare niente; a chi scrive di riprovare più tardi
    // (503), così un segno già in coda non si perde. La firma non si consuma.
    if (!accesa) return risposta(SCRITTURE_RIUNIONE.includes(azione) ? 503 : 200, { esito: 'spento' });
    const c = await chi(dati, log);
    if (c.rifiuto) return c.rifiuto;
    const p = dati.parametri || {};
    const campo = campoSbagliato(azione, p);
    if (campo) return risposta(400, { esito: 'payload_incompleto', campo });
    accesso(`${c.persona} ${azione} ${p.idFoto || p.commessa || ''}`.trim());
    if (SCRITTURE_RIUNIONE.includes(azione)) return scrivi(azione, p, c.persona, log);
    if (azione === 'foto') return leggiFoto(p, log);
    const letto = new Date(ora()).toISOString();
    try {
      if (azione === 'elenco') {
        const righe = await archivio.daVedere(p.commessa || '', MASSIMO_CONTATE);
        const foto = await conFoto(righe.slice(0, MASSIMO_ELENCO), log);
        return risposta(200, { esito: 'ok', totale: righe.length, troncato: righe.length > MASSIMO_ELENCO, cantieri: aGruppi(foto, 'commessa', r => r.commessa), letto });
      }
      const oggi = giornoItaliano(new Date(ora()));
      const dal = p.giorno ? mezzanotteItaliana(p.giorno) : new Date(ora() - GIORNI_STORICO_RIUNIONE * 86400000);
      const al = mezzanotteItaliana(giornoDopo(p.giorno || oggi));
      const righe = await archivio.storico(dal, al, p.commessa || '', MASSIMO_ELENCO + 1);
      const foto = await conFoto(righe.slice(0, MASSIMO_ELENCO), log);
      return risposta(200, { esito: 'ok', totale: foto.length, troncato: righe.length > MASSIMO_ELENCO, giorni: aGruppi(foto, 'giorno', r => giornoItaliano(r.vistaIl)), letto });
    } catch (e) {
      log.registra(azione, e);
      return risposta(500, { esito: 'errore_lettura_riunione' });
    }
  }

  return { gestisci };
}
