// Le liste del SAL (dalla 0.63.0, consegna 0.63.0 §2): `ConteggiSal`,
// `RigheConteggiSal`, `ValidazioniSal`, `RichiesteGiroSal`, sul sito Cantieri LL.
//
// UNICO punto di accesso alle liste del SAL (quattro nella 0.63.0, sei dalla 0.63.1) (Responsabile App, 09/12/2026: «il
// codice SAL deve accedere alle liste da una sola funzione, così il ripiego su
// Graph costa poco»). Tutte le letture e le scritture passano da `chiama`, che
// in esercizio è il fetch col token dell'identità gestita (src/index.js) e nei
// collaudi la lista finta. Per passare a Graph si cambiano questo file e
// `chiama`, non src/sal.js.
//
// Fonte unica di nomi e colonne: `Moduli\ModuloAppSal.psm1` del repository del
// giro SAL (ramo modulo-app, commit 4ac2497). Qui si copiano SOLO i nomi che
// l'app legge o scrive; il collaudo delle funzioni li confronta con un estratto
// di quelle definizioni (funzioni/collaudi/sal.test.js), e una differenza lo
// fa fallire.
//
// Chi scrive cosa (consegna §2):
//   - ConteggiSal e RigheConteggiSal: SOLO il giro. Qui si leggono e basta;
//     non c'è nessuna funzione che li scriva;
//   - ValidazioniSal: l'app, una riga per evento (giro a una persona o
//     validazione di una riga), mai riscritta né cancellata;
//   - RichiesteGiroSal: l'app crea la riga `PreparaBozza` / `Nuova`; lo stato
//     dopo lo scrive il PC 24/7.
//
// Gemelle di prova: con SAL_LISTE diverso da `esercizio` (anche vuota) si usano
// le «…Prova». Le liste vere si accendono solo col sì di Francesco
// (consegna §2, «Prova»): l'impostazione è sul server, non nell'app.

// Dalla 0.63.1 (consegna 0.63.1 §1) anche `RigheSospeseSal` (copia del
// registro delle righe sospese) e `SalEmessiSal` (i SAL emessi, dalle SL): SOLO
// lettura, le scrive il giro. Nomi e colonne da ModuloAppSal.psm1 (ramo
// modulo-app, commit ab66eff).
import { creaLettoreCopie } from './copia-fattura.js';

export const NOMI = {
  prova: {
    conteggi: 'ConteggiSalProva', righe: 'RigheConteggiSalProva', validazioni: 'ValidazioniSalProva', richieste: 'RichiesteGiroSalProva',
    sospese: 'RigheSospeseSalProva', emessi: 'SalEmessiSalProva',
  },
  esercizio: {
    conteggi: 'ConteggiSal', righe: 'RigheConteggiSal', validazioni: 'ValidazioniSal', richieste: 'RichiesteGiroSal',
    sospese: 'RigheSospeseSal', emessi: 'SalEmessiSal',
  },
};
export const modalitaDa = v => (String(v || '').trim().toLowerCase() === 'esercizio' ? 'esercizio' : 'prova');

// Le colonne lette (e che devono esistere) per lista. `FornitoreRif` non si
// legge: il nome del fornitore c'è già in `Fornitore` (testo scritto dal giro).
export const CAMPI = {
  conteggi: ['ID', 'Title', 'Fornitore', 'Commessa', 'SerieSal', 'NumeroSal', 'PeriodoDa', 'PeriodoA', 'Arrivato', 'Stato', 'MotivoStato',
    'TotaleDichiarato', 'TotaleRicalcolato', 'RigheVerdi', 'RigheGialle', 'RigheRosse', 'FileConteggio', 'BozzaSal', 'UltimoGiro'],
  righe: ['ID', 'Title', 'ChiaveConteggio', 'VoceFornitore', 'VoceDizionario', 'Fase', 'Attivita', 'Lavorazione', 'Posizione', 'Scala', 'Piano', 'Unita', 'UM',
    'QuantitaDichiarata', 'QuantitaGiaContabilizzata', 'QuantitaProgetto', 'FonteQuantita', 'PrezzoDichiarato', 'PrezzoRiferimento', 'FontePrezzo',
    'DocumentoPrezzo', 'ImportoDichiarato', 'ImportoRicalcolato', 'Esito', 'MotivoEsito', 'RigaSospesa'],
  validazioni: ['ID', 'Title', 'ChiaveRiga', 'IdPersona', 'Persona', 'Esito', 'Nota', 'Quando', 'GiratoDa', 'GiratoIl', 'Dispositivo'],
  // `RichiestaDa` è di tipo persona (utente di Microsoft 365): l'app non la
  // scrive, perché le persone dell'app non sono utenti del sito. Chi ha
  // chiesto resta nel registro della funzione (punto aperto nel ritorno).
  // Le colonne della decisione dei Sospeso (CAMPI_DECISIONE) non si leggono:
  // finché non esistono, leggerle romperebbe anche la bozza.
  richieste: ['ID', 'Title', 'Tipo', 'Richiesta', 'Stato', 'Esito'],
  sospese: ['ID', 'Title', 'Fornitore', 'Commessa', 'Conteggio', 'ChiaveConteggio', 'RigaConteggio', 'Importo', 'Motivo', 'PropostaRun',
    'Decisione', 'DettaglioDecisione', 'Esito', 'Aperta', 'UltimoGiro'],
  emessi: ['ID', 'Title', 'Fornitore', 'Commessa', 'SerieSal', 'Genere', 'NumeroSal', 'DataSal', 'PeriodoDa', 'PeriodoA', 'ImportoSal', 'Credito',
    'Ritenuta', 'PercorsoPdf', 'EmessoIl', 'ChiaveConteggio', 'UltimoGiro'],
};
// Le colonne che l'app scrive (devono esistere anche loro).
export const SCRITTE = {
  validazioni: ['Title', 'ChiaveRiga', 'IdPersona', 'Persona', 'Esito', 'Nota', 'Quando', 'GiratoDa', 'GiratoIl', 'Dispositivo'],
  richieste: ['Title', 'Tipo', 'Richiesta', 'Stato'],
};

// Le scelte delle liste (ModuloAppSal.psm1), per riconoscere i valori.
export const STATI_CONTEGGIO = ['Arrivato', 'Verificato', 'Girato', 'Validato', 'BozzaPronta', 'Emesso', 'Sospeso', 'Sostituito'];
export const ESITI_RIGA = ['Verde', 'Giallo', 'Rosso'];
export const FONTI_PREZZO = ['ListinoFirmato', 'SchedaFornitore', 'Contratto', 'UltimoCertificato', 'Modello', 'Nessuno'];
export const ESITI_VALIDAZIONE = ['Va bene', 'Da rivedere', 'Non va bene'];
export const STATI_RICHIESTA = ['Nuova', 'Presa', 'Fatta', 'Rifiutata', 'Errore'];
// La decisione di un conteggio Sospeso dall'app (dalla 0.63.1; formato di SAL ·
// Responsabile, 10/12/2026): in RichiesteGiroSal Tipo «DecisioneSospeso» con tre
// colonne nuove. Finché la lista non le ha, la decisione non si scrive: le
// altre richieste (PreparaBozza) continuano come prima.
export const TIPI_RICHIESTA = ['PreparaBozza', 'DecisioneSospeso', 'InviaSal'];
export const CAMPI_DECISIONE = ['Scelta', 'TestoScelta', 'Nota'];
// «Manda al fornitore» (dalla 0.63.2; contratto di SAL · Responsabile,
// 02Passaggi\AppPassaggioModelloMailInviaSalDaSal202612101027Claude.md): sei
// colonne nuove in SalEmessiSal che scrive il lanciatore, e in RichiesteGiroSal
// la scelta «InviaSal» di `Tipo` (con `Nota`). Finché non ci sono tutte, le
// colonne non si leggono e la richiesta non si scrive: il pulsante non compare.
// La partita IVA del fornitore di un SAL emesso (dalla 0.83.0): la scriverà il giro dei SAL. Si
// legge se la lista o la tabella ce l'ha; finché manca, il SAL non si lega a nessun fornitore.
export const CAMPO_FORNITORE = 'PartitaIvaFornitore';
export const CAMPI_INVIO = ['InvioNome', 'InvioA', 'InviatoIl', 'InviatoA', 'EsitoInvio', 'MotivoInvio'];
export const TIPO_INVIO = 'InviaSal';
export const ESITI_INVIO = ['Inviato', 'Errore', 'Rifiutato'];
// --- La decisione dell'importo sulla riga (dalla 0.65.1, seconda parte) -----------------
// Scelta di Francesco (11/12/2026): sulla riga si decide l'importo, «Pago il
// dichiarato», «Pago il riferimento», «Non la pago in questo SAL». Nomi decisi
// dalla SAL (11/12/2026): in ValidazioniSal la colonna nuova `Pagamento`
// («Dichiarato» o «Riferimento»; vuota vale «Dichiarato»), scritta solo con
// l'esito «Va bene» (la colonna `Esito`, che la SAL chiama «Validazione»); e
// l'esito nuovo «Rimandata» (non blocca la bozza, resta fuori dal SAL).
// Il giro dei SAL non le conosce ancora: si leggono e si scrivono SOLO con
// l'impostazione della funzione SAL_DECISIONI_IMPORTO = `attiva`. Spenta (oggi),
// la colonna non si legge (leggere una colonna che non c'è romperebbe tutto,
// come CAMPI_DECISIONE) e «riferimento» e «rimandata» rispondono 409
// `decisione_non_attiva`. I nomi stanno qui, in un posto solo.
export const COLONNA_PAGAMENTO = 'Pagamento';
export const PAGAMENTI = { dichiarato: 'Dichiarato', riferimento: 'Riferimento' };
export const ESITO_RIMANDATA = 'Rimandata';
export const IMPOSTAZIONE_DECISIONI = 'SAL_DECISIONI_IMPORTO';
export const decisioniAttiveDa = v => String(v || '').trim().toLowerCase() === 'attiva';
export const GENERI_SAL =['Lavori', 'Noleggio', 'Finale', 'Svincolo'];
export const MOTIVI_SENZA_QUANTITA = ['non nel modello', 'modello parziale', 'posizione non certa'];
export const NON_CERTO = 'N/D';

export const MASSIMI = {
  conteggi: 500, righe: 2000, validazioni: 2000, richieste: 500, sospese: 2000, emessi: 1000,
};

// La raccolta documenti `EmissioniSal` (dalla 0.65.0, revisione di Francesco,
// punti 2 e 7; passaggio del SAL del 10/12/2026 17:28, sezione a): il flusso
// «Emissioni SAL - Posta inviata» ci deposita, per ogni mail con un
// certificato, `[AAAAMMGGhhmmss]_[Title di SalEmessiSal].pdf` (uno per SAL,
// anche più d'uno per mail) e `[AAAAMMGGhhmmss]_Mail.json` con `Inviata`
// (UTC), `A`, `Cc`, `Oggetto`, `IdMessaggio`. SOLO lettura: qui non c'è niente
// che la scriva.
// Gemella di prova: non c'è. Con SAL_LISTE diverso da `esercizio` si legge la
// STESSA raccolta, in sola lettura: i Title delle gemelle sono inventati e non
// si abbinano a nessun PDF vero, quindi in prova l'abbinamento resta vuoto.
export const RACCOLTA_EMISSIONI = 'EmissioniSal';
// Quanti file si elencano al massimo (il 10/12/2026: 9 mail e 14 PDF) e quanti
// `Mail.json` si leggono al massimo in una richiesta (gli altri alla prossima:
// i file letti restano in memoria, perché il flusso non li riscrive).
export const MASSIMO_FILE_EMISSIONI = 2000;
export const MAIL_PER_RICHIESTA = 40;
// Il nome di un file della raccolta: prefisso di 14 cifre, `_`, il resto.
export const FILE_EMISSIONE = /^(\d{14})_(.+)\.(pdf|json)$/i;
// Quante chiavi in un filtro `ChiaveRiga eq … or …` (l'indirizzo resta corto).
export const CHIAVI_PER_FILTRO = 20;
const RILETTURA_CAMPI_MS = 10 * 60 * 1000;
const SKIPTOKEN = /^Paged=TRUE(&[A-Za-z_]+=[^&]{0,80}){0,4}$/;
const odata = v => `'${String(v).replace(/'/g, "''")}'`;

// Perché una lista del SAL non risponde, in un codice per l'app.
export function causaErroreSal(e) {
  if (e && e.campiMancanti) return 'campi_mancanti';
  // Il database (src/archivio-sal.js) dice già il suo caso.
  if (e && e.casoDatabase) return e.casoDatabase;
  if (e && e.stato === 404) return 'lista_non_trovata';
  if (e && (e.stato === 401 || e.stato === 403)) return e.scrittura ? 'scrittura_negata' : 'lettura_negata';
  if (e && (e.stato === 429 || e.stato === 503)) return 'occupato';
  if (e && /threshold|SPQueryThrottledException/i.test(String(e.message || ''))) return 'soglia';
  return 'errore_lista';
}

// `leggiBinario(indirizzo, { massimo })` (dalla 0.65.1, «Apri il PDF»): legge un
// file in byte, come il `chiama` delle copie delle fatture (src/index.js); dà
// { byte } o lancia un errore con `stato` o `troppoGrande`. Senza, il PDF
// inviato non si legge (`pdfEmissione` lancia `errore_copia`).
// `decisioniImporto` (dalla 0.65.1): l'impostazione SAL_DECISIONI_IMPORTO
// accesa (`attiva`): la colonna `Pagamento` di ValidazioniSal si legge e si scrive.
export function creaListeSal({
  sito, chiama, modalita = 'prova', ora = () => Date.now(), leggiBinario = null, decisioniImporto = false,
}) {
  const nomi = NOMI[modalitaDa(modalita)];
  const radice = String(sito).replace(/\/+$/, '');
  // Il PDF mandato al fornitore si legge SOLO dentro EmissioniSal: lo stesso
  // controllo delle copie leggibili delle fatture (percorsoNellaRaccolta, «%PDF-»,
  // tetto PDF_MAX), con la cartella radice della raccolta (RootFolder, chiesta
  // alla raccolta stessa) al posto di sito + nome.
  const lettorePdf = leggiBinario ? creaLettoreCopie({ sito: radice, raccolta: RACCOLTA_EMISSIONI, chiama: leggiBinario }) : null;
  const base = quale => `${radice}/_api/web/lists/getbytitle('${encodeURIComponent(nomi[quale])}')`;
  const campiLetti = {};
  const decisioni = decisioniImporto === true;
  // Le colonne lette e scritte di una lista: con le decisioni accese anche
  // `Pagamento` in ValidazioniSal.
  const conPagamento = (quale, campi) => (decisioni && quale === 'validazioni' ? [...campi, COLONNA_PAGAMENTO] : campi);
  const campiDi = quale => conPagamento(quale, CAMPI[quale]);
  const scritteDi = quale => conPagamento(quale, SCRITTE[quale] || []);

  async function controllaCampi(quale) {
    const c = campiLetti[quale];
    if (!c || ora() - c.quando > RILETTURA_CAMPI_MS) {
      let r;
      try {
        r = await chiama(`${base(quale)}/fields?$select=InternalName`);
      } catch (e) {
        if (e && typeof e === 'object') e.lista = quale;
        throw e;
      }
      campiLetti[quale] = { quando: ora(), presenti: new Set(((r && r.value) || []).map(x => x.InternalName)) };
    }
    const servono = [...new Set([...campiDi(quale), ...scritteDi(quale)])];
    const mancanti = servono.filter(x => !campiLetti[quale].presenti.has(x));
    if (mancanti.length > 0) {
      campiLetti[quale] = null;
      const e = new Error(`campi mancanti nella lista ${nomi[quale]}: ${mancanti.join(', ')}`);
      e.campiMancanti = mancanti;
      e.lista = quale;
      throw e;
    }
  }

  // Tutte le pagine di una lettura, fino a `massimo`. { righe, troncato }.
  async function tutte(quale, {
    filtro = '', ordine = 'ID desc', massimo = MASSIMI[quale], campi = campiDi(quale),
  } = {}) {
    await controllaCampi(quale);
    const primo = [
      `$select=${campi.join(',')}`,
      ...(filtro ? [`$filter=${encodeURIComponent(filtro)}`] : []),
      `$orderby=${encodeURIComponent(ordine)}`,
      `$top=${Math.min(500, massimo)}`,
    ].join('&');
    return pagine(`${base(quale)}/items`, primo, massimo, quale);
  }

  // Le pagine di una lettura da `items`, fino a `massimo`. { righe, troncato }.
  async function pagine(items, primo, massimo, quale) {
    const righe = [];
    let indirizzo = `${items}?${primo}`;
    let troncato = false;
    while (indirizzo) {
      let p;
      try {
        p = await chiama(indirizzo);
      } catch (e) {
        if (e && typeof e === 'object') e.lista = quale;
        throw e;
      }
      righe.push(...((p && p.value) || []));
      let salto = '';
      const dopo = p && p['odata.nextLink'];
      if (dopo) {
        try {
          salto = new URL(dopo).searchParams.get('$skiptoken') || '';
        } catch {
          salto = '';
        }
        if (!SKIPTOKEN.test(salto)) { troncato = true; break; }
      }
      if (righe.length >= massimo) { troncato = troncato || Boolean(salto) || righe.length > massimo; break; }
      indirizzo = salto ? `${items}?${primo}&$skiptoken=${encodeURIComponent(salto)}` : '';
    }
    return { righe: righe.slice(0, massimo), troncato };
  }

  // --- EmissioniSal (dalla 0.65.0): i file della posta inviata, sola lettura ---
  // I nomi dei file (non i PDF): `FileLeafRef` e `FileRef` sono colonne di
  // sistema di ogni raccolta documenti, quindi non si controllano i campi.
  // { pdf: Map titolo minuscolo → [prefissi crescenti], mail: Map prefisso →
  //   { ref, modificato }, troncato }.
  async function emissioniPosta() {
    const items = `${radice}/_api/web/lists/getbytitle('${encodeURIComponent(RACCOLTA_EMISSIONI)}')/items`;
    const primo = ['$select=ID,FileLeafRef,FileRef,Modified', `$orderby=${encodeURIComponent('ID desc')}`, '$top=500'].join('&');
    const { righe, troncato } = await pagine(items, primo, MASSIMO_FILE_EMISSIONI, 'emissioni');
    const pdf = new Map();
    const mail = new Map();
    // Dalla 0.65.1 anche dove sta ogni PDF: `${titolo minuscolo}|${prefisso}` → FileRef.
    const refPdf = new Map();
    for (const r of righe) {
      const m = FILE_EMISSIONE.exec(String(r.FileLeafRef || ''));
      if (!m) continue;
      const [, prefisso, resto, est] = m;
      if (est.toLowerCase() === 'json') {
        if (resto === 'Mail') mail.set(prefisso, { ref: String(r.FileRef || ''), modificato: String(r.Modified || '') });
      } else {
        const k = resto.toLowerCase();
        if (!pdf.has(k)) pdf.set(k, []);
        pdf.get(k).push(prefisso);
        refPdf.set(`${k}|${prefisso}`, String(r.FileRef || ''));
      }
    }
    for (const v of pdf.values()) v.sort();
    return {
      pdf, mail, refPdf, troncato,
    };
  }

  // I byte del PDF di EmissioniSal che sta a `ref` (il FileRef letto dalla
  // raccolta, mai un percorso mandato dall'app). Il percorso si ricontrolla:
  // dentro la raccolta, niente risalite, `.pdf`; poi «%PDF-» e il tetto.
  // Gli errori hanno `caso` come quelli delle copie (STATO_COPIA).
  // Dalla 0.65.1 (seconda parte) la cartella è quella che la raccolta dice di
  // sé (RootFolder), non `sito` + titolo: il nome nell'indirizzo di una
  // raccolta può essere diverso dal titolo. Si chiede una volta e si tiene in
  // memoria come i campi (10 minuti); un guasto si rilancia col caso
  // `errore_copia` (502 errore_pdf), senza leggere niente.
  let cartellaLetta = null;
  async function cartellaEmissioni() {
    if (cartellaLetta && ora() - cartellaLetta.quando <= RILETTURA_CAMPI_MS) return cartellaLetta.cartella;
    let r;
    try {
      r = await chiama(`${radice}/_api/web/lists/getbytitle('${encodeURIComponent(RACCOLTA_EMISSIONI)}')/RootFolder?$select=ServerRelativeUrl`);
    } catch (e) {
      throw Object.assign(new Error(`cartella della raccolta non letta: ${e && e.message}`), { caso: e && (e.stato === 401 || e.stato === 403) ? 'copia_accesso_negato' : 'errore_copia' });
    }
    const cartella = String((r && r.ServerRelativeUrl) || '').replace(/\/+$/, '');
    if (!cartella.startsWith('/') || /(^|\/)\.\.(\/|$)/.test(cartella)) throw Object.assign(new Error('cartella della raccolta non valida'), { caso: 'errore_copia' });
    cartellaLetta = { quando: ora(), cartella };
    return cartella;
  }

  async function pdfEmissione(ref) {
    if (!lettorePdf) throw Object.assign(new Error('lettura dei file non configurata'), { caso: 'errore_copia' });
    let origine;
    try {
      origine = new URL(radice).origin;
    } catch {
      throw Object.assign(new Error('sito non valido'), { caso: 'errore_copia' });
    }
    const percorso = String(ref || '');
    if (!percorso.startsWith('/')) throw Object.assign(new Error('percorso non valido'), { caso: 'copia_assente' });
    const cartella = await cartellaEmissioni();
    return lettorePdf.leggi(`${origine}${percorso.split('/').map(encodeURIComponent).join('/')}`, { cartella });
  }

  // Il contenuto di un `Mail.json` (l'oggetto, già letto come JSON da `chiama`),
  // tenuto in memoria per file e data di modifica.
  const mailInMemoria = new Map();
  async function mailEmissione({ ref, modificato }) {
    const chiave = `${ref}|${modificato}`;
    if (mailInMemoria.has(chiave)) return mailInMemoria.get(chiave);
    const percorso = String(ref).split('/').map(p => encodeURIComponent(p.replace(/'/g, "''"))).join('/');
    let r;
    try {
      r = await chiama(`${radice}/_api/web/GetFileByServerRelativeUrl('${percorso}')/$value`);
    } catch (e) {
      if (e && typeof e === 'object') e.lista = 'emissioni';
      throw e;
    }
    if (mailInMemoria.size >= MASSIMO_FILE_EMISSIONI) mailInMemoria.clear();
    mailInMemoria.set(chiave, r);
    return r;
  }

  // Le righe di `quale` con `campo` uguale a una delle chiavi, a gruppi.
  async function perChiavi(quale, campo, chiavi, campi = campiDi(quale)) {
    const uniche = [...new Set(chiavi.map(String))];
    const righe = [];
    let troncato = false;
    for (let i = 0; i < uniche.length; i += CHIAVI_PER_FILTRO) {
      const gruppo = uniche.slice(i, i + CHIAVI_PER_FILTRO);
      const r = await tutte(quale, { filtro: gruppo.map(k => `(${campo} eq ${odata(k)})`).join(' or '), campi });
      // Un filtro che la lista ignorasse non deve portare righe d'altri.
      righe.push(...r.righe.filter(x => gruppo.includes(String(x[campo] || ''))));
      troncato = troncato || r.troncato;
    }
    return { righe, troncato };
  }

  async function scrivi(quale, campi) {
    await controllaCampi(quale);
    const corpo = Object.fromEntries(Object.entries(campi).filter(([, v]) => v !== '' && v !== null && v !== undefined));
    try {
      const r = await chiama(`${base(quale)}/items`, { metodo: 'POST', corpo });
      return { ...corpo, ID: r && (r.ID || r.Id) };
    } catch (e) {
      if (e && typeof e === 'object') { e.scrittura = true; e.lista = quale; }
      throw e;
    }
  }

  return {
    modalita: modalitaDa(modalita),
    nomi,
    // Dalla 0.65.1: la decisione dell'importo sulla riga è accesa?
    decisioniImporto: decisioni,
    controllaCampi,
    // I conteggi più recenti (per chi supervisiona).
    conteggiRecenti: () => tutte('conteggi'),
    // I conteggi di queste chiavi.
    conteggi: chiavi => perChiavi('conteggi', 'Title', chiavi),
    // Le righe di un conteggio (filtro sull'indice ChiaveConteggio).
    righeDi: chiave => tutte('righe', { filtro: `ChiaveConteggio eq ${odata(chiave)}`, ordine: 'ID asc' }),
    // Gli eventi di validazione: di una persona, di alcune chiavi, gli ultimi.
    validazioniDi: idPersona => tutte('validazioni', { filtro: `IdPersona eq ${odata(idPersona)}` }),
    validazioniPer: chiavi => perChiavi('validazioni', 'ChiaveRiga', chiavi),
    validazioniUltime: () => tutte('validazioni'),
    validazionePerEvento: async idEvento => (await tutte('validazioni', { filtro: `Title eq ${odata(idEvento)}`, massimo: 1 })).righe[0] || null,
    // Le richieste di bozza: di un conteggio, o le ultime.
    richiesteDi: chiave => tutte('richieste', { filtro: `Title eq ${odata(chiave)}` }),
    richiesteUltime: () => tutte('richieste'),
    // Le righe sospese e i SAL emessi (dalla 0.63.1): tutte le più recenti, o
    // quelle agganciate a questi conteggi (indice ChiaveConteggio).
    // Le aperte si filtrano sul server (indice su `Aperta`): il registro non
    // cancella mai e le aperte sono spesso le più vecchie (revisore, 0.63.1).
    righeSospese: ({ chiuse = false } = {}) => tutte('sospese', chiuse ? {} : { filtro: 'Aperta eq 1' }),
    // Quante sono aperte e di quanti fornitori (per la Home): niente note lunghe.
    contaSospeseAperte: async () => {
      const { righe } = await tutte('sospese', { filtro: 'Aperta eq 1', campi: ['ID', 'Fornitore'] });
      return { aperte: righe.length, fornitori: new Set(righe.map(x => String(x.Fornitore || ''))).size };
    },
    sospesePer: chiavi => perChiavi('sospese', 'ChiaveConteggio', chiavi),
    // Dalla 0.63.2 con le colonne dell'invio, se la lista le ha già.
    salEmessi: async () => tutte('emessi', { campi: await campiEmessi() }),
    emessiPer: async chiavi => perChiavi('emessi', 'ChiaveConteggio', chiavi, await campiEmessi()),
    emessoDi: async id => (await perChiavi('emessi', 'Title', [id], await campiEmessi())).righe[0] || null,
    // I SAL inviati dall'app con successo (dalla 0.65.1, per il confine della
    // storia in `invia`): poche colonne, solo le righe con EsitoInvio 'Inviato'.
    // Solo con l'invio attivo (le colonne ci sono).
    inviiRiusciti: () => tutte('emessi', { filtro: `EsitoInvio eq ${odata('Inviato')}`, campi: ['ID', 'Title', 'InviatoIl', 'EsitoInvio'] }),
    // Le richieste d'invio dei SAL emessi (Tipo «InviaSal»), le più recenti.
    richiesteInvio: () => tutte('richieste', { filtro: `Tipo eq ${odata(TIPO_INVIO)}` }),
    scriviValidazione: campi => scrivi('validazioni', campi),
    scriviRichiesta: campi => scrivi('richieste', campi),
    // RichiesteGiroSal ha già le colonne della decisione dei Sospeso?
    decisioneAttiva: async () => {
      await controllaCampi('richieste');
      return CAMPI_DECISIONE.every(x => campiLetti.richieste.presenti.has(x));
    },
    // «Manda al fornitore» si può chiedere? (dalla 0.63.2) Le sei colonne in
    // SalEmessiSal, `Nota` in RichiesteGiroSal e la scelta «InviaSal» di `Tipo`.
    invioAttivo,
    // La raccolta EmissioniSal (dalla 0.65.0): i nomi dei file e un `Mail.json`.
    emissioniPosta,
    mailEmissione,
    // Dalla 0.65.1: i byte di un PDF della raccolta («Apri il PDF»).
    pdfEmissione,
  };

  async function campiEmessi() {
    await controllaCampi('emessi');
    return [...CAMPI.emessi, ...[...CAMPI_INVIO, CAMPO_FORNITORE].filter(x => campiLetti.emessi.presenti.has(x))];
  }

  // Le scelte di `Tipo` si rileggono con le colonne (ogni 10 minuti).
  async function invioAttivo() {
    await controllaCampi('emessi');
    await controllaCampi('richieste');
    if (!CAMPI_INVIO.every(x => campiLetti.emessi.presenti.has(x)) || !campiLetti.richieste.presenti.has('Nota')) return false;
    const c = campiLetti.richieste;
    if (c.sceltaInvio === undefined) {
      let r;
      try {
        r = await chiama(`${base('richieste')}/fields?$select=InternalName,Choices&$filter=${encodeURIComponent("InternalName eq 'Tipo'")}`);
      } catch (e) {
        if (e && typeof e === 'object') e.lista = 'richieste';
        throw e;
      }
      const campo = ((r && r.value) || []).find(x => x.InternalName === 'Tipo');
      const scelte = campo && campo.Choices ? (Array.isArray(campo.Choices) ? campo.Choices : campo.Choices.results || []) : [];
      c.sceltaInvio = scelte.includes(TIPO_INVIO);
    }
    return c.sceltaInvio;
  }
}
