// Impostazioni del modulo Foto, persistite in localStorage del dispositivo.
// Endpoint e token sono quelli del PROPRIO flow, diverso da quello delle bolle:
// l'URL contiene una firma di accesso e non sta mai nel repo.
import { API_VERSION, normalizzaEndpoint, endpointDaCorreggere } from '../../core/endpoint.js';
import { registrato } from '../../core/accesso.js';

export { API_VERSION, normalizzaEndpoint, endpointDaCorreggere };

const CHIAVE = 'llitalia.foto';

const TOKEN_VECCHIO_PREDEFINITO = 'collaudo';

const PREDEFINITE = {
  endpoint: '',
  // Vuoto (dalla 0.62.0, prova a occhi nuovi, rilievo 17): fino alla 0.61.0
  // valeva «collaudo», un valore e non un segnaposto, che restava salvato e
  // faceva sembrare il modulo configurato. Il token vero lo dà l'ufficio.
  token: '',
  conservaUltime: 10,
  // `ultimaFase` (dalla 0.37.9) e `ultimaCommessa` (dalla 0.38.0) non ci sono
  // più: né la fase né il cantiere si ricordano. Sui telefoni che le avevano
  // le chiavi restano salvate, e non le legge nessuno.
  // Tetto di peso per un singolo invio, in MB. Serve ai video, che non si
  // possono comprimere nel browser: il contenuto viaggia in base64 dentro
  // JSON, che aggiunge un terzo, e oltre una certa taglia il flow rifiuta.
  // Meglio dirlo all'operatore prima di accodare che lasciarlo ritentare a
  // vuoto. Il valore giusto lo dice il collaudo sul flow vero.
  limiteMB: 20,
  // Caricamento in due fasi: il telefono chiede al flow dove mettere i byte e
  // li manda a blocchi. Spento per default, perché richiede un flow che sappia
  // rispondere: acceso su un flow che non lo sa fare non romperebbe nulla —
  // l'app ripiega sull'invio in una richiesta — ma non serve a niente.
  dueFasi: false,
  // Tetto quando le due fasi sono attive: qui il vincolo non è più la taglia
  // della richiesta, ma il tempo di caricamento in cantiere.
  limiteDueFasiMB: 200,
  // Taglia dei blocchi. Microsoft Graph vuole multipli di 320 KiB: il valore
  // viene arrotondato dal codice che carica.
  bloccoMB: 10,
};

export function impostazioniFoto() {
  let salvate;
  try {
    salvate = JSON.parse(localStorage.getItem(CHIAVE)) || {};
  } catch {
    salvate = {};
  }
  const impostazioni = { ...PREDEFINITE, ...salvate };
  // Il vecchio predefinito salvato sui dispositivi fino alla 0.61.0 non è un
  // token: il flow vero ne ha uno riservato (README, «Deciso e chiuso»).
  if (impostazioni.token === TOKEN_VECCHIO_PREDEFINITO) impostazioni.token = '';
  return impostazioni;
}

export function salvaImpostazioniFoto(modifiche) {
  const dati = { ...impostazioniFoto(), ...modifiche };
  if (dati.endpoint) dati.endpoint = normalizzaEndpoint(dati.endpoint);
  localStorage.setItem(CHIAVE, JSON.stringify(dati));
  return dati;
}

// Dalla 0.58.0 (specifica identità §4): sul dispositivo registrato l'URL firmato
// del flow e il suo token non servono più. Si tolgono al primo invio riuscito
// dal ponte, non prima: come per le bolle (modules/bolle/impostazioni.js).
export function dimenticaFlowFoto() {
  if (!registrato()) return;
  const attuali = impostazioniFoto();
  if (!attuali.endpoint && attuali.token === PREDEFINITE.token) return;
  salvaImpostazioniFoto({ endpoint: '', token: PREDEFINITE.token });
}
