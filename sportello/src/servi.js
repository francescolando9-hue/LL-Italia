// Il cuore dello sportello: una richiesta entra, una risposta esce. Non sa
// niente del relay: riceve metodo e corpo, restituisce stato e byte. Ogni
// richiesta lascia UNA riga nel registro, rifiutata o no; se la riga non si
// scrive, non si serve.
import fs from 'node:fs';
import { TIPI, MASSIMO_CORPO_BYTE, CHIAVE_CONTEGGIO } from './elenco.js';
import { leggiDocumento, Rifiuto } from './percorso.js';
import { firmaRitorno } from './sigillo.js';

const NOMI = ['v', 'tipo', 'chiave', 'riferimento', 'impronta', 'istante', 'nonce', 'sigillo'];

export function creaSportello({ configurazione, verifica, registro, chiaveSigillo }) {
  const { radice, modelli, fileDiFermo } = configurazione;

  async function chiudi(esito, stato, corpo, riga) {
    try {
      await registro.scrivi({ ...riga, esito: stato === 200 ? 'ok' : 'rifiutata', motivo: stato === 200 ? '' : esito });
    } catch {
      return { stato: 503, corpo: { esito: 'registro_non_scrivibile' } };
    }
    return corpo;
  }

  const rifiuto = (stato, esito, riga) => chiudi(esito, stato, { stato, corpo: { esito } }, riga);

  async function gestisci({ metodo, corpoTesto }) {
    // Il file di fermo si legge a ogni richiesta: toglierlo o metterlo
    // cambia subito, senza riavviare niente.
    // Solo «non c'è» (ENOENT) vale «non fermo»: ogni altro errore (permesso
    // negato, condivisione irraggiungibile, percorso sbagliato) vale «fermo».
    let fermo = false;
    try {
      fs.statSync(fileDiFermo);
      fermo = true;
    } catch (e) {
      fermo = !(e && e.code === 'ENOENT');
    }
    if (fermo) return rifiuto(503, 'sportello_fermato', {});
    if (metodo !== 'POST') return rifiuto(405, 'metodo_non_ammesso', {});
    const testo = typeof corpoTesto === 'string' ? corpoTesto : '';
    if (Buffer.byteLength(testo) > MASSIMO_CORPO_BYTE) return rifiuto(400, 'richiesta_non_valida', {});
    let corpo;
    try {
      corpo = JSON.parse(testo);
    } catch {
      return rifiuto(400, 'richiesta_non_valida', {});
    }
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return rifiuto(400, 'richiesta_non_valida', {});
    if (Object.keys(corpo).some(k => !NOMI.includes(k))) return rifiuto(400, 'richiesta_non_valida', {});

    const riga = {
      impronta: typeof corpo.impronta === 'string' ? corpo.impronta : '',
      tipo: typeof corpo.tipo === 'string' ? corpo.tipo : '',
      conteggio: typeof corpo.chiave === 'string' ? corpo.chiave : '',
    };
    // Prima di guardare cosa chiede, si guarda se la richiesta è della funzione.
    const s = verifica(corpo);
    if (!s.ok) return rifiuto(401, s.esito, riga);

    if (corpo.v !== 1) return rifiuto(400, 'richiesta_non_valida', riga);
    if (typeof corpo.tipo !== 'string' || !Object.hasOwn(TIPI, corpo.tipo)) return rifiuto(400, 'tipo_non_ammesso', riga);
    if (typeof corpo.chiave !== 'string' || corpo.chiave.length > 255 || !CHIAVE_CONTEGGIO.test(corpo.chiave)) return rifiuto(400, 'richiesta_non_valida', riga);

    try {
      const d = await leggiDocumento({ tipo: corpo.tipo, riferimento: corpo.riferimento, radice, modelli });
      return chiudi('ok', 200, { stato: 200, mime: d.mime, byte: d.byte, sigillo: firmaRitorno(chiaveSigillo, { nonce: corpo.nonce, byte: d.byte, tipo: d.mime }) }, { ...riga, file: d.nome, byte: d.byte.length });
    } catch (e) {
      if (e instanceof Rifiuto) {
        // Nel registro va il nome del file se c'è, non il percorso.
        const nome = typeof corpo.riferimento === 'string' ? corpo.riferimento.split(/[\\/]/).pop() : '';
        return rifiuto(e.stato, e.esito, { ...riga, file: nome });
      }
      return rifiuto(500, 'errore_interno', riga);
    }
  }

  return { gestisci };
}
