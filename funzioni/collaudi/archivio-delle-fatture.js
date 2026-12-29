// Su quale archivio girano stato-fatture.test.js, validazione.test.js e fornitore.test.js: le liste
// finte, come sempre, o il database finto vivo sulle stesse righe quando li lancia
// fatture-dal-database.test.js. Gli attesi sono gli stessi; `suLista` tiene da parte solo ciò che
// guarda gli indirizzi di SharePoint.
import { creaListaStatoFatture } from '../src/lista-stato-fatture.js';
import { creaListaValidazioni } from '../src/lista-validazioni.js';
import { creaListaEsitiRighe } from '../src/lista-esiti-righe.js';
import { creaDatabaseFatture } from '../src/archivio-fatture.js';
import { creaDatabaseSulleListe } from './database-fatture-finto.js';

export const suLista = process.env.COLLAUDO_FATTURE_ARCHIVIO !== 'database';
export function lettoriDi({ finta, vfinta = null, rfinta = null, sito, ora }) {
  if (suLista) {
    return {
      lista: creaListaStatoFatture({ sito, chiama: finta.chiama, ora }),
      validazioni: vfinta && creaListaValidazioni({ sito, chiama: vfinta.chiama, ora }),
      righe: rfinta && creaListaEsitiRighe({ sito, chiama: rfinta.chiama, ora }),
    };
  }
  return creaDatabaseFatture({ interroga: creaDatabaseSulleListe({ finta, vfinta, rfinta }).interroga, sito, ora });
}
