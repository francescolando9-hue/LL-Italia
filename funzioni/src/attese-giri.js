// La regola UNICA per dire se un giro va bene, è fermo o non è partito. La usano la
// Home (src/giri.js) e la notifica (src/controllo-giri.js); l'app non ne ha una sua.
//
// Fino a qui le regole erano due e diverse: la funzione aspettava la cadenza più un
// quarto, l'app la cadenza più 30 minuti. E nessuna delle due vedeva un giro che non
// aveva mai scritto, né descriveva un orario irregolare (mercoledì alle 16:00;
// venerdì alle 08:00, 10:00 e 16:00).
//
// Un giro in elenco (`giri.Attesi`) si giudica in uno di due modi:
//   - con la CADENZA, se in elenco ce l'ha: deve scrivere entro l'ultimo inizio (o
//     dall'accensione, se non ha mai scritto) più la cadenza più la tolleranza;
//   - con le ATTESE, se non ce l'ha: ogni partenza prevista è una riga di
//     `giri.CorseAttese`, scritta dal controllo sul PC che le legge da Windows. Serve
//     una riga per partenza, non un campo «prossima corsa» da riscrivere: appena passa
//     l'ora Windows dà già la partenza dopo, e quella mancata sparirebbe.
//
// La tolleranza comprende la durata del giro: la riga arriva a fine corsa.
// Un giro che non è in elenco, o è spento, si giudica con la cadenza che scrive da sé
// (solo per la Home: non si notifica).
export const TOLLERANZA_PREDEFINITA_MIN = 30;
// Una corsa partita poco prima dell'ora prevista è quella: gli orologi non sono uguali.
export const ANTICIPO_AMMESSO_MIN = 2;
// Un giro acceso, senza cadenza e senza nessuna partenza futura da più di così: nessuno
// si accorgerebbe che non gira più. Il controllo sul PC scrive ogni mezz'ora.
export const SENZA_PROGRAMMA_ORE = 2;

const MINUTO = 60000;
const ORA = 3600000;

// Il giro si riconosce da area e nome, senza badare a maiuscole e spazi in più.
export const chiaveGiro = (area, giro) => `${area}|${giro}`.toLowerCase().replace(/\s+/g, ' ').trim();

export const istanteDi = v => {
  if (v === null || v === undefined || v === '') return null;
  const t = v instanceof Date ? v.getTime() : (typeof v === 'number' ? v : Date.parse(String(v)));
  return Number.isFinite(t) ? t : null;
};

const positivo = v => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

export function tolleranzaDi(giro) {
  const n = giro && giro.tolleranzaMinuti;
  return (positivo(n) || TOLLERANZA_PREDEFINITA_MIN) * MINUTO;
}

// L'istante entro cui un giro a cadenza deve aver scritto, partendo da `da`.
export const entroCadenza = (da, cadenzaOre, tolleranza = TOLLERANZA_PREDEFINITA_MIN * MINUTO) => da + cadenzaOre * ORA + tolleranza;

// giro    { cadenzaOre, tolleranzaMinuti, attivoDal }  dall'elenco
// ultima  { inizio, esito } l'ultima corsa scritta, o null
// attese  le partenze previste del giro (istanti in ms), non annullate
// Restituisce { stato, entro, prossima }:
//   bene | fermo | nonPartito | maiPartito | senzaProgramma
//   entro     l'istante oltre il quale il giro è in ritardo (nonPartito, maiPartito)
//   prossima  la prossima partenza prevista, se c'è
export function valuta({ giro, ultima, attese = [], adesso }) {
  const inizio = ultima ? istanteDi(ultima.inizio) : null;
  const attivoDal = istanteDi(giro.attivoDal);
  const tolleranza = tolleranzaDi(giro);
  const cadenza = positivo(giro.cadenzaOre);
  const mancata = inizio === null ? 'maiPartito' : 'nonPartito';
  const fermo = Boolean(ultima) && ultima.esito === 'Fermo';

  if (cadenza) {
    const da = Math.max(inizio === null ? -Infinity : inizio, attivoDal === null ? -Infinity : attivoDal);
    const entro = Number.isFinite(da) ? entroCadenza(da, cadenza, tolleranza) : null;
    if (fermo) return { stato: 'fermo', entro: null, prossima: null };
    if (entro !== null && adesso >= entro) return { stato: mancata, entro, prossima: null };
    return { stato: 'bene', entro: null, prossima: null };
  }

  const ordinate = attese.filter(a => Number.isFinite(a) && (attivoDal === null || a >= attivoDal)).sort((a, b) => a - b);
  const futura = ordinate.find(a => a > adesso);
  const prossima = futura === undefined ? null : futura;
  if (fermo) return { stato: 'fermo', entro: null, prossima };
  // La più vecchia partenza prevista dopo l'ultima corsa: se è passata oltre la
  // tolleranza, il giro è in ritardo. Una corsa più recente chiude le mancate di prima.
  const scoperta = ordinate.find(a => inizio === null || a - ANTICIPO_AMMESSO_MIN * MINUTO > inizio);
  if (scoperta !== undefined && adesso >= scoperta + tolleranza) return { stato: mancata, entro: scoperta + tolleranza, prossima };
  if (prossima === null) {
    const segni = [ordinate[ordinate.length - 1], inizio, attivoDal].filter(x => Number.isFinite(x));
    if (segni.length > 0 && adesso >= Math.max(...segni) + tolleranza + SENZA_PROGRAMMA_ORE * ORA) return { stato: 'senzaProgramma', entro: null, prossima };
  }
  return { stato: 'bene', entro: null, prossima };
}

export const eGuasto = stato => stato !== 'bene';
