// Il fornitore per numero (0.83.0, pagina «Fornitore»): l'app manda il numero dell'anagrafica
// (`IdLista`), il server lo traduce in partita IVA. Mai per nome. Dati inventati.
//
// PREVISIONE, scritta prima del codice.
//   A. Anagrafica: numero → { id, nome, partitaIva, gruppo }; stesso gruppo = stesso capofila,
//      senza sé stesso; partita IVA → numero; una lettura sola ogni dieci minuti; un numero che
//      non c'è fa rileggere (il fornitore può essere nuovo), ma non più di una volta al minuto.
//   B. Magazzino, `ordini` e `arrivato` con { fornitore }: tutte le commesse, solo quel numero,
//      ogni riga con la sua `commessa`; dalla lista e dal database le stesse righe; un nome uguale
//      con un altro numero resta fuori; numero scritto male o insieme alla commessa → 400; numero
//      fuori anagrafica → 404 `fornitore_sconosciuto`; anagrafica che non si legge → le righe
//      escono lo stesso, `fornitore` col solo numero; modulo spento → 403 e nessuna lettura.
//   C. Stato fatture, `cerca` con { idFornitore }: solo le fatture della sua partita IVA, anche
//      se il nome sulla fattura è diverso; «Ancora da pagare» prende i quattro stati; con testo
//      e numero insieme → 400; anagrafica che non si legge → 502 `anagrafica_non_letta`, mai
//      un elenco senza filtro; la partita IVA non sta nel registro. Ogni riga di una ricerca
//      qualsiasi porta `idFornitore` se la sua partita IVA è in anagrafica; se l'anagrafica non
//      si legge la ricerca risponde lo stesso, senza numeri.
//   D. Cantiere: una fattura divisa si trova in ogni suo cantiere, e `SNZ` non trova `SNZ2.1`;
//      dalla lista vale con uno stato aperto o un fornitore; se la lista rifiuta il filtro si
//      ripiega sul cantiere principale e la risposta lo dice (`soloPrincipale`).
//   E. SAL emessi: `idFornitore` solo dalla colonna `PartitaIvaFornitore`, se la lista ce l'ha;
//      senza colonna, 0 su tutti e nessun errore. La partita IVA delle righe non esce.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaAnagraficaFornitori } from '../src/anagrafica-fornitori.js';
import { creaListeMagazzino } from '../src/liste-magazzino.js';
import { creaMagazzino } from '../src/magazzino.js';
import { conArchivioCarichi, creaDatabaseCarichi } from '../src/carichi-database.js';
import { creaListaStatoFatture, filtroDi } from '../src/lista-stato-fatture.js';
import { creaDatabaseFatture } from '../src/archivio-fatture.js';
import { creaStatoFatture } from '../src/stato-fatture.js';
import { creaListeSal } from '../src/liste-sal.js';
import { creaSal } from '../src/sal.js';
import { creaListeMagazzinoFinte, datiInventati } from './liste-magazzino-finte.js';
import { creaDatabaseCarichiFinto, daListaADatabase } from './database-carichi-finto.js';
import { creaListaFinta, righeInventate } from './lista-finta.js';
import { creaDatabaseSulleListe } from './database-fatture-finto.js';
import { creaListeSalFinte, datiSalInventati, COLONNE as COLONNE_SAL } from './liste-sal-finte.js';

const TOKEN = 'LLI-SEGN-collaudo-0830';
const SITO = 'https://esempio.sharepoint.invalid/sites/prova';
const ADESSO = Date.UTC(2026, 11, 30, 10, 0, 0);

// L'anagrafica finta: 41 e 45 sono dello stesso gruppo (capofila 41), 46 sta da solo.
const ANAGRAFICA = [
  { PartitaIva: 'ZZPROVA005', IdLista: 41, IdListaGruppo: null, Nome: 'Alfa Laterizi srl' },
  { PartitaIva: 'ZZPROVA006', IdLista: 45, IdListaGruppo: 41, Nome: 'Alfa Trasporti srl' },
  { PartitaIva: 'ZZPROVA007', IdLista: 46, IdListaGruppo: null, Nome: 'Omega srl' },
  { PartitaIva: 'ZZPROVA008', IdLista: null, IdListaGruppo: null, Nome: 'Senza numero srl' },
];
function creaAnagrafica({ righe = ANAGRAFICA, guasto = false, ora = () => ADESSO } = {}) {
  const domande = [];
  const anagrafica = creaAnagraficaFornitori({
    ora,
    interroga: async (testo, parametri) => {
      domande.push({ testo, parametri });
      if (guasto) throw Object.assign(new Error('connessione caduta'), { code: 'ESOCKET' });
      return { righe: righe.map(r => ({ ...r })) };
    },
  });
  return { anagrafica, domande, righe };
}
// Chi chiede: la firma e il gestionale li provano gli altri collaudi, qui conta il contesto.
const identitaDi = contesto => ({
  verifica: async d => ({ riga: { impronta: d.impronta || 'I', partizione: 'abilitati', Nome: 'Prova' } }),
  contestoDi: async () => ({ registrato: true, firma: 'Persona di prova', persona: { id: 'persona-di-prova', attiva: true }, moduli: [], supervisiona: [], ...contesto }),
  ultimoUso: async () => {},
  dispositivi: { aggiorna: async () => {} },
  scorta: new Set(),
});
const chiedi = (funzione, azione, parametri, registro = [], accessi = []) => funzione.gestisci({ token: TOKEN, azione, parametri }, {
  registra: (p, e) => registro.push(`${p}: ${e && e.message}`), accesso: t => accessi.push(t),
});

// --- A ---------------------------------------------------------------------------------
test('A: dal numero alla partita IVA e al gruppo, con una lettura sola', async () => {
  let adesso = ADESSO;
  const env = creaAnagrafica({ ora: () => adesso });
  assert.deepEqual(await env.anagrafica.perNumero(41), { id: 41, nome: 'Alfa Laterizi srl', partitaIva: 'ZZPROVA005', gruppo: [{ id: 45, nome: 'Alfa Trasporti srl' }] });
  assert.deepEqual((await env.anagrafica.perNumero(45)).gruppo, [{ id: 41, nome: 'Alfa Laterizi srl' }]);
  assert.deepEqual((await env.anagrafica.perNumero(46)).gruppo, []);
  assert.deepEqual([...await env.anagrafica.numeri(['ZZPROVA006', 'zzprova007', 'ZZPROVA008', 'ZZPROVA999', ''])], [['ZZPROVA006', 45], ['zzprova007', 46]]);
  assert.equal(env.domande.length, 1);
  assert.ok(!/\b(INSERT|UPDATE|DELETE|MERGE|EXEC)\b/i.test(env.domande[0].testo));
  assert.equal(await env.anagrafica.perNumero(99), null);
  assert.equal(env.domande.length, 1, 'appena letta: non si rilegge');
  adesso += 61 * 1000;
  env.righe.push({ PartitaIva: 'ZZPROVA009', IdLista: 99, IdListaGruppo: null, Nome: 'Nuovo srl' });
  try {
    assert.equal((await env.anagrafica.perNumero(99)).nome, 'Nuovo srl');
  } finally { env.righe.pop(); }
  assert.equal(env.domande.length, 2);
  adesso += 11 * 60 * 1000;
  await env.anagrafica.perNumero(41);
  assert.equal(env.domande.length, 3);
});

test('A: un guasto si dice col suo nome e non resta in memoria', async () => {
  let giu = true;
  const anagrafica = creaAnagraficaFornitori({ ora: () => ADESSO, interroga: async () => { if (giu) throw new Error('giù'); return { righe: ANAGRAFICA }; } });
  await assert.rejects(anagrafica.perNumero(41), e => e.anagrafica === true);
  giu = false;
  assert.equal((await anagrafica.perNumero(41)).id, 41);
});

// --- B ---------------------------------------------------------------------------------
function magazzino({ archivio = 'lista', contesto = { moduli: ['magazzino'] }, guasto = false, dati = datiInventati() } = {}) {
  const finte = creaListeMagazzinoFinte({ dati });
  const db = creaDatabaseCarichiFinto(daListaADatabase(dati.Carichi));
  const liste = conArchivioCarichi({
    archivio, liste: creaListeMagazzino({ sito: SITO, chiama: finte.chiama, ora: () => ADESSO, attendi: async () => {} }), database: () => creaDatabaseCarichi({ interroga: db.interroga }),
  });
  const registro = [];
  const { anagrafica } = creaAnagrafica({ guasto });
  const f = creaMagazzino({ identita: identitaDi(contesto), liste, anagrafica, token: TOKEN, ora: () => ADESSO });
  return { finte, db, dati, registro, chiedi: (azione, p) => chiedi(f, azione, p, registro) };
}

test('B: ordini aperti di un fornitore in tutti i cantieri, per numero e mai per nome', async () => {
  const dati = datiInventati();
  // Stesso nome, altro numero; e un ordine senza anagrafica.
  Object.assign(dati.Ordini.find(o => o.Commessa === 'MNG' && o.FornitoreRifId === 42), { FornitoreRif: { Title: 'Alfa Laterizi srl' } });
  Object.assign(dati.Ordini.find(o => o.Commessa === 'MNG' && o.FornitoreRifId === 43), { FornitoreRif: null, FornitoreRifId: null });
  const env = magazzino({ dati });
  const r = await env.chiedi('ordini', { fornitore: 41 });
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.deepEqual(r.corpo.ordini.map(o => [o.commessa, o.idFornitore, o.righe.length]).sort(), [['MNG', 41, 3], ['SNZ2.2', 41, 3]]);
  assert.deepEqual(r.corpo.fornitore, { id: 41, nome: 'Alfa Laterizi srl', partitaIva: 'ZZPROVA005', gruppo: [{ id: 45, nome: 'Alfa Trasporti srl' }] });
  assert.equal(r.corpo.commessa, undefined);
  const filtri = env.finte.stato.richieste.filter(u => u.includes("'Ordini')/items")).map(u => new URL(u).searchParams.get('$filter'));
  assert.deepEqual(filtri, ["(FornitoreRifId eq 41) and (Stato ne 'Evaso')"]);
});

test('B: gli arrivi di un fornitore sono gli stessi dalla lista e dal database', async () => {
  const uscite = [];
  for (const archivio of ['lista', 'database']) {
    const env = magazzino({ archivio });
    const r = await env.chiedi('arrivato', { fornitore: 41 });
    assert.equal(r.stato, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo.carichi.length, 4, 'due per commessa');
    assert.ok(r.corpo.carichi.every(c => c.idFornitore === 41 && ['MNG', 'SNZ2.2'].includes(c.commessa)));
    uscite.push(r.corpo.carichi.map(c => ({ ...c, natura: '' })).sort((a, b) => a.id - b.id));
    if (archivio === 'database') assert.deepEqual(env.db.stato.richieste[0].parametri, { fornitore: { tipo: 'Int', valore: 41 } });
  }
  assert.deepEqual(uscite[1], uscite[0]);
});

test('B: numeri scritti male, fuori anagrafica, anagrafica giù, modulo spento', async () => {
  const env = magazzino();
  for (const fornitore of ['x', 0, -1, 1.5, '41 or 1 eq 1', {}, 99999999999]) {
    const r = await env.chiedi('ordini', { fornitore });
    assert.deepEqual([r.stato, r.corpo.esito, r.corpo.campo], [400, 'payload_incompleto', 'fornitore'], String(fornitore));
  }
  assert.equal((await env.chiedi('ordini', { fornitore: 41, commessa: 'MNG' })).corpo.campo, 'fornitore');
  assert.equal((await env.chiedi('bolle', { fornitore: 41 })).corpo.campo, 'commessa');
  assert.equal(env.finte.stato.richieste.length, 0);
  const no = await env.chiedi('arrivato', { fornitore: 999 });
  assert.deepEqual([no.stato, no.corpo.esito], [404, 'fornitore_sconosciuto']);

  const giu = magazzino({ guasto: true });
  const r = await giu.chiedi('ordini', { fornitore: 41 });
  assert.deepEqual([r.stato, r.corpo.ordini.length, r.corpo.fornitore], [200, 2, { id: 41 }]);
  assert.ok(giu.registro.some(x => x.startsWith('anagrafica')));

  const spento = magazzino({ contesto: { moduli: ['stato-fatture'], statoFatture: true } });
  assert.deepEqual([(await spento.chiedi('ordini', { fornitore: 41 })).stato, spento.finte.stato.richieste.length], [403, 0]);
});

// --- C e D -----------------------------------------------------------------------------
const APERTI = ['Da pagare', 'Autorizzata, ancora da pagare', 'Scaduta', 'Scaduta, autorizzata'];
const SOGLIA = Object.assign(new Error('exceeds the list view threshold'), { stato: 500 });
function fatture({ archivio = 'lista', righe = righeInventate(6000), guasto = false, contesto = { statoFatture: true }, rifiuta = null, erroreLista = SOGLIA, elenco = ANAGRAFICA } = {}) {
  const finta = creaListaFinta({ righe });
  const chiama = async u => {
    if (rifiuta && rifiuta(new URL(u).searchParams.get('$filter') || '')) throw erroreLista;
    return finta.chiama(u);
  };
  const lista = archivio === 'lista'
    ? creaListaStatoFatture({ sito: SITO, chiama, ora: () => ADESSO })
    : creaDatabaseFatture({ interroga: creaDatabaseSulleListe({ finta }).interroga, sito: SITO, ora: () => ADESSO }).lista;
  const env = creaAnagrafica({ guasto, righe: elenco });
  const registro = []; const accessi = [];
  const f = creaStatoFatture({ identita: identitaDi(contesto), lista, anagrafica: env.anagrafica, token: TOKEN, ora: () => ADESSO });
  return { finta, registro, accessi, chiedi: (azione, p) => chiedi(f, azione, p, registro, accessi) };
}
async function tutte(env, parametri) {
  const righe = [];
  let continua = '';
  do {
    const r = await env.chiedi('cerca', { ...parametri, ...(continua ? { continua } : {}) });
    assert.equal(r.stato, 200, JSON.stringify(r.corpo));
    righe.push(...r.corpo.righe);
    continua = r.corpo.continua;
  } while (continua);
  return righe;
}
const chiavi = righe => righe.map(r => r.chiave || r.Chiave).sort();

for (const archivio of ['lista', 'database']) {
  test(`C (${archivio}): le fatture ancora da pagare di un fornitore, per partita IVA`, async () => {
    const righe = righeInventate(6000);
    // Lo stesso nome su un'altra partita IVA, e un nome diverso sulla sua.
    righe.find(r => r.Chiave.startsWith('ZZPROVA007|')).Title = 'Fornitore di prova 005';
    righe.find(r => r.Chiave.startsWith('ZZPROVA005|') && APERTI.includes(r.Stato)).Title = 'Nome scritto in un altro modo';
    const env = fatture({ archivio, righe });
    const viste = await tutte(env, { idFornitore: 41, stato: 'Ancora da pagare' });
    const attese = righe.filter(r => r.Chiave.startsWith('ZZPROVA005|') && APERTI.includes(r.Stato));
    assert.ok(attese.length > 0);
    assert.deepEqual(chiavi(viste), chiavi(attese));
    assert.ok(viste.every(r => r.idFornitore === 41));
    const r = await env.chiedi('cerca', { idFornitore: 41 });
    assert.deepEqual([r.corpo.fornitore.id, r.corpo.fornitore.nome], [41, 'Alfa Laterizi srl']);
    assert.ok(!env.accessi.join().includes('ZZPROVA'), 'la partita IVA non sta nel registro');
  });

  test(`D (${archivio}): una fattura divisa si trova in ogni suo cantiere`, async () => {
    const righe = righeInventate(300, { MNG: 60, 'SNZ2.1': 60 });
    Object.assign(righe[61], { Commessa: 'SNZ2.1', Commesse: 'SNZ2.1, MNG', Stato: 'Da pagare' });
    Object.assign(righe[62], { Commessa: 'SNZ2.1', Commesse: 'SNZ2.1; SNZ', Stato: 'Da pagare' });
    const env = fatture({ archivio, righe });
    const delCantiere = c => righe.filter(r => APERTI.includes(r.Stato) && (r.Commessa === c || String(r.Commesse).split(/[^A-Za-z0-9.]+/).includes(c)));
    for (const c of ['MNG', 'SNZ2.1', 'SNZ']) {
      assert.deepEqual(chiavi(await tutte(env, { cantiere: c, stato: 'Ancora da pagare' })), chiavi(delCantiere(c)), c);
    }
    assert.deepEqual(chiavi(delCantiere('SNZ')), [righe[62].Chiave], 'SNZ non è SNZ2.1');
    const aperte = await env.chiedi('cerca', { cantiere: 'MNG', stato: 'Da pagare' });
    assert.equal(aperte.corpo.soloPrincipale, false);
    // Senza stato la lista filtra solo sul cantiere principale: lo dice. Il database no.
    const senza = await env.chiedi('cerca', { cantiere: 'MNG' });
    assert.equal(senza.corpo.soloPrincipale, archivio === 'lista');
  });
}

test('C: testo e numero insieme, numero male, fuori anagrafica, anagrafica giù', async () => {
  const env = fatture();
  assert.equal((await env.chiedi('cerca', { idFornitore: 41, fornitore: 'prova' })).corpo.campo, 'idFornitore');
  assert.equal((await env.chiedi('cerca', { idFornitore: 'x' })).corpo.campo, 'idFornitore');
  assert.deepEqual([(await env.chiedi('cerca', { idFornitore: 999 })).stato, env.finta.stato.richieste.length], [404, 0]);
  const giu = fatture({ guasto: true });
  const r = await giu.chiedi('cerca', { idFornitore: 41, stato: 'Da pagare' });
  assert.deepEqual([r.stato, r.corpo.esito, r.corpo.righe, giu.finta.stato.richieste.length], [502, 'anagrafica_non_letta', undefined, 0]);
  // In anagrafica ma con una partita IVA che non si usa: non è «sconosciuto», e nessuna lettura.
  const senzaIva = fatture({ elenco: [{ PartitaIva: '', IdLista: 41, IdListaGruppo: null, Nome: 'Alfa Laterizi srl' }] });
  const x = await senzaIva.chiedi('cerca', { idFornitore: 41 });
  assert.deepEqual([x.stato, x.corpo.esito, senzaIva.finta.stato.richieste.length], [502, 'anagrafica_non_letta', 0]);
  // Una ricerca qualsiasi non si ferma per l'anagrafica: le righe escono senza numero.
  const altra = await giu.chiedi('cerca', { cantiere: 'BRU' });
  assert.deepEqual([altra.stato, altra.corpo.righe.length, altra.corpo.righe.some(x => 'idFornitore' in x)], [200, 50, false]);
  const no = fatture({ contesto: { statoFatture: false, moduli: ['magazzino'] } });
  assert.deepEqual([(await no.chiedi('cerca', { idFornitore: 41 })).stato, no.finta.stato.richieste.length], [403, 0]);
});

test('C: ogni riga porta il numero del suo fornitore, solo se è in anagrafica', async () => {
  const r = await fatture().chiedi('cerca', { fornitore: 'prova 00' });
  const conNumero = new Map(ANAGRAFICA.filter(a => a.IdLista).map(a => [a.PartitaIva, a.IdLista]));
  assert.ok(r.corpo.righe.some(x => x.idFornitore) && r.corpo.righe.some(x => !x.idFornitore));
  for (const x of r.corpo.righe) assert.equal(x.idFornitore, conNumero.get(x.chiave.split('|')[0]), x.chiave);
});

test('D: se la lista rifiuta il filtro largo si torna al cantiere principale, e lo si dice', async () => {
  // Anche col 400 che SharePoint dà se la colonna non si può filtrare (testo su più righe).
  const nonFiltrabile = Object.assign(new Error('The field cannot be used in the query filter expression'), { stato: 400 });
  for (const erroreLista of [SOGLIA, nonFiltrabile]) {
    const env = fatture({ rifiuta: f => f.includes('substringof'), erroreLista });
    const r = await env.chiedi('cerca', { cantiere: 'BRU', stato: 'Da pagare' });
    assert.deepEqual([r.stato, r.corpo.soloPrincipale], [200, true], JSON.stringify(r.corpo));
    assert.ok(r.corpo.righe.length > 0 && r.corpo.righe.every(x => x.commessa === 'BRU'));
  }
  // Un accesso negato non si riprova.
  const negato = fatture({ rifiuta: () => true, erroreLista: Object.assign(new Error('403'), { stato: 403 }) });
  assert.equal((await negato.chiedi('cerca', { cantiere: 'BRU', stato: 'Da pagare' })).corpo.esito, 'lista_accesso_negato');
  assert.equal(filtroDi({ stato: 'Da pagare', cantiere: 'MNG', tutteLeCommesse: true }), "Stato eq 'Da pagare' and (Commessa eq 'MNG' or substringof('MNG',Commesse))");
  assert.equal(filtroDi({ partitaIva: 'ZZPROVA005', stato: 'Da pagare' }), "startswith(Chiave,'ZZPROVA005|') and Stato eq 'Da pagare'");
});

// --- E ---------------------------------------------------------------------------------
test('E: SAL emessi, il fornitore solo dalla sua colonna', async () => {
  const sal = conColonna => {
    const dati = datiSalInventati();
    dati.SalEmessiSalProva.forEach((x, i) => { x.PartitaIvaFornitore = i === 0 ? 'ZZPROVA005' : null; });
    const finte = creaListeSalFinte({ dati, colonne: conColonna ? { ...COLONNE_SAL, SalEmessiSalProva: [...COLONNE_SAL.SalEmessiSalProva, 'PartitaIvaFornitore'] } : COLONNE_SAL });
    const f = creaSal({
      identita: identitaDi({ moduli: ['sal'], supervisiona: ['sal'], amministra: true }), anagrafica: creaAnagrafica().anagrafica, token: TOKEN, ora: () => ADESSO,
      liste: creaListeSal({ sito: SITO, chiama: finte.chiama, ora: () => ADESSO }),
    });
    return { f, primo: dati.SalEmessiSalProva[0].Title };
  };
  const con = sal(true);
  const r = await chiedi(con.f, 'emessi', {});
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.deepEqual(r.corpo.sal.filter(x => x.idFornitore).map(x => [x.id, x.idFornitore]), [[con.primo, 41]]);
  assert.ok(r.corpo.sal.every(x => typeof x.idFornitore === 'number'));
  assert.ok(!JSON.stringify(r.corpo).includes('ZZPROVA'));
  const senza = await chiedi(sal(false).f, 'emessi', {});
  assert.equal(senza.stato, 200, JSON.stringify(senza.corpo));
  assert.ok(senza.corpo.sal.length > 0 && senza.corpo.sal.every(x => x.idFornitore === 0));
});
