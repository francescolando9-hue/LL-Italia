// I campi che le funzioni chiedono alle raccolte devono esistere davvero.
//
// Perché c'è (dalla 0.47.0): la memoria di prova (src/memoria.js) accetta
// qualunque campo, e lo storico delle bolle della 0.46.0 chiedeva `IdBolla`,
// `Pagina` e `Pagine`, che in `BolleInArrivo` non esistono. Tutti i collaudi
// erano verdi; sul sito la funzione rispondeva 500 (riscontrato il 02/12/2026
// alle 17:5x: «Il campo o la proprietà 'IdBolla' non esiste»).
//
// Qui si guarda l'indirizzo che src/sharepoint.js manderebbe e si controlla
// ogni campo di $select, $filter e $orderby contro l'elenco dei campi VERI
// delle raccolte. L'elenco è scritto a mano, con la fonte e la data del
// riscontro: quando una colonna nasce o sparisce, si aggiorna qui insieme al
// codice che la usa.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { creaArchivioSharePoint } from '../src/sharepoint.js';

// Colonne di sistema di ogni lista o raccolta di SharePoint.
const DI_SISTEMA = ['ID', 'Title', 'Created', 'Modified'];
// Colonne di sistema delle raccolte di documenti. La dimensione del file NON
// è una colonna: `File_x0020_Size` sul sito risponde 400 «Il campo o la
// proprietà 'File_x0020_Size' non esiste» (riscontro del Responsabile App il
// 02/12/2026 dopo il rilascio delle 18:55). Si legge da `File/Length` con
// `$expand=File`, che risponde 200 con `{"File":{"Length":"2952389"}}`.
const DEI_DOCUMENTI = ['FileLeafRef', 'FileRef', 'File'];

export const CAMPI_VERI = {
  // Riscontro sul sito Cantieri LL del 02/12/2026 alle 17:5x (specifica
  // 0.47.0 §1). La raccolta è del Magazzino: qui si legge soltanto.
  BolleInArrivo: [
    ...DI_SISTEMA, ...DEI_DOCUMENTI,
    'Commessa', 'Operatore', 'IdClient', 'Stato', 'MotivoScarto', 'RigheGenerate', 'Progressivo',
    'DataScatto', 'IdDispositivo', 'VersioneApp', 'EsitoVerifica', 'NotaVerifica', 'RighePreviste',
    'RiepilogoRighe', 'Fase', 'FaseProposta', 'FaseCorretta',
  ],
  // docs/FotoCantiereBriefingRicevente.md (12 colonne, collaudo del
  // 10/09/2026); le colonne che l'archiviatore in esercizio legge ogni giro
  // (Fase, ScattoStimato, Piano, Unita, Prospetto, Scala); CorreggeIdClient
  // creata il 02/12/2026 alle 17:5x. Lo storico delle foto con queste colonne
  // risponde 200 sul sito dal 02/12/2026 alle 16:52.
  FotoCantiere: [
    ...DI_SISTEMA, ...DEI_DOCUMENTI,
    'Tipo', 'Commessa', 'Operatore', 'Nota', 'DataScatto', 'IdClient', 'IdDispositivo', 'Progressivo',
    'VersioneApp', 'Genere', 'DurataSecondi', 'DataScarico',
    'Fase', 'ScattoStimato', 'Piano', 'Unita', 'Prospetto', 'Scala', 'CorreggeIdClient',
  ],
};

const SITO = 'https://esempio.sharepoint.com/sites/Prova';
let richieste = [];

beforeEach(() => {
  richieste = [];
  process.env.IDENTITY_ENDPOINT = 'http://identita.locale/token';
  process.env.IDENTITY_HEADER = 'x';
  globalThis.fetch = async indirizzo => {
    richieste.push(String(indirizzo));
    if (String(indirizzo).startsWith('http://identita.locale')) {
      return new Response(JSON.stringify({ access_token: 'T', expires_on: String(Math.floor(Date.now() / 1000) + 3600) }));
    }
    return new Response(JSON.stringify({ value: [] }));
  };
});

// I campi nominati in un indirizzo OData: quelli del $select, i nomi a
// sinistra di un confronto nel $filter, quelli del $orderby.
export function campiChiesti(indirizzo) {
  const query = decodeURIComponent(String(indirizzo).split('?')[1] || '');
  const parti = Object.fromEntries(query.split('&').map(p => {
    const i = p.indexOf('=');
    return [p.slice(0, i), p.slice(i + 1)];
  }));
  const campi = new Set();
  for (const c of String(parti.$select || '').split(',').filter(Boolean)) campi.add(c.split('/')[0]);
  for (const m of String(parti.$filter || '').matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s+(?:eq|ne|ge|gt|le|lt)\s/g)) campi.add(m[1]);
  for (const c of String(parti.$orderby || '').split(',').filter(Boolean)) campi.add(c.trim().split(/\s+/)[0]);
  return [...campi];
}

const raccoltaDi = indirizzo => (/getbytitle\('([^']+)'\)/.exec(decodeURIComponent(indirizzo)) || [])[1];

function controlla(indirizzi) {
  const fuori = [];
  for (const indirizzo of indirizzi) {
    const raccolta = raccoltaDi(indirizzo);
    const veri = CAMPI_VERI[raccolta];
    assert.ok(veri, `raccolta senza elenco dei campi veri: ${raccolta}`);
    for (const campo of campiChiesti(indirizzo)) if (!veri.includes(campo)) fuori.push(`${raccolta}.${campo}`);
    // Un campo di un oggetto collegato (`File/Length`) vuole il suo $expand.
    const query = decodeURIComponent(String(indirizzo).split('?')[1] || '');
    const scelti = (/(?:^|&)\$select=([^&]*)/.exec(query) || [])[1] || '';
    const espansi = ((/(?:^|&)\$expand=([^&]*)/.exec(query) || [])[1] || '').split(',');
    for (const c of scelti.split(',').filter(x => x.includes('/'))) {
      if (!espansi.includes(c.split('/')[0])) fuori.push(`${raccolta}.${c} senza $expand=${c.split('/')[0]}`);
    }
  }
  return fuori;
}

const archivio = () => creaArchivioSharePoint({ SITO_URL: SITO });
const sulSito = () => richieste.filter(r => r.startsWith(SITO));

test('il lettore dei campi trova $select, $filter e $orderby', () => {
  assert.deepEqual(
    campiChiesti(`${SITO}/_api/web/lists/getbytitle('X')/items?$select=A,B,File/Length&$filter=(C eq 'x') and (D ge datetime'2026-01-01T00:00:00Z')&$orderby=E desc&$top=5`).sort(),
    ['A', 'B', 'C', 'D', 'E', 'File'],
  );
});

test('storico delle bolle: chiede solo campi che BolleInArrivo ha', async () => {
  await archivio().storicoInvii('bolle', 'disp-0001-abcd', new Date('2026-10-03T08:00:00Z'));
  const indirizzi = sulSito();
  assert.equal(indirizzi.length, 1);
  assert.equal(raccoltaDi(indirizzi[0]), 'BolleInArrivo');
  assert.deepEqual(controlla(indirizzi), [], 'campi che la raccolta non ha');
});

test('storico delle foto: chiede solo campi che FotoCantiere ha', async () => {
  await archivio().storicoInvii('foto', 'disp-0001-abcd', new Date('2026-10-03T08:00:00Z'));
  assert.deepEqual(controlla(sulSito()), [], 'campi che la raccolta non ha');
});

test('ultime foto del cantiere e file di una foto: solo campi che FotoCantiere ha', async () => {
  const a = archivio();
  if (typeof a.fotoCantiere === 'function') await a.fotoCantiere('MNG', new Date('2026-11-25T08:00:00Z'));
  if (typeof a.fileFotoCantiere === 'function') await a.fileFotoCantiere('MNG', '00000000-0000-4000-8000-000000000001').catch(() => {});
  const letture = sulSito().filter(r => /\/items\?/.test(r));
  assert.deepEqual(controlla(letture), [], 'campi che la raccolta non ha');
});

// Dalla 0.48.0 le funzioni leggono e scrivono anche la lista `Task` del
// Cronoprogramma e leggono `TaskRif` delle segnalazioni. Riscontro dello schema
// del 03/12/2026 alle 13:5x (Graph, sola lettura) dal Responsabile App:
// `TaskRif` è una ricerca a più valori verso `Task`; col REST si legge e si
// scrive come `TaskRifId`.
CAMPI_VERI.Task = [
  ...DI_SISTEMA, 'IdTask', 'Commessa', 'Descrizione', 'Assegnatario', 'Scadenza', 'Bucket', 'Origine', 'Stato',
  'IdTaskPlanner', 'DataCreazioneTask', 'Esito',
];
CAMPI_VERI.Segnalazioni = [
  ...DI_SISTEMA, 'IdSegnalazione', 'IdClient', 'Commessa', 'Ambito', 'Piano', 'Unita', 'ParteComune', 'Testo', 'ApertaDa',
  'ApertaIl', 'Stato', 'ToccaA', 'UltimoIntervento', 'UltimoOperatore', 'UltimaNota', 'ChiusaDa', 'ChiusaIl', 'NumeroFoto',
  'StatoCodifica', 'Titolo', 'TaskRif', 'TaskRifId',
];

test('to do: le letture di Task e di TaskRif chiedono solo campi che le liste hanno', async () => {
  globalThis.fetch = async (indirizzo, opzioni = {}) => {
    richieste.push(String(indirizzo));
    if (String(indirizzo).startsWith('http://identita.locale')) {
      return new Response(JSON.stringify({ access_token: 'T', expires_on: String(Math.floor(Date.now() / 1000) + 3600) }));
    }
    if (/items\(\d+\)\?/.test(String(indirizzo)) || /getbytitle\('Segnalazioni'\)\/items\?/.test(String(indirizzo))) {
      return new Response(JSON.stringify({ ID: 7, TaskRifId: [3, 4], value: [{ ID: 7, TaskRifId: [3, 4] }] }));
    }
    return new Response(JSON.stringify({ value: [], ID: 9 }), { status: opzioni.method === 'POST' ? 201 : 200 });
  };
  const a = archivio();
  await a.cercaTask('SegnalazioneAbcd1234202612031245-01');
  assert.deepEqual(await a.taskRifDi(7), [3, 4]);
  await a.taskDellaSegnalazione('seg-00000001');
  const letture = sulSito().filter(r => /\/items(\(\d+\))?\?/.test(r));
  assert.equal(letture.length, 4, letture.join('\n'));
  assert.deepEqual(controlla(letture), [], 'campi che le liste non hanno');
});

// Dalla 0.66.7 la funzione del Magazzino legge la foto della bolla da
// `BolleInArrivo` (src/liste-magazzino.js, `fileBolla`): solo colonne che la
// raccolta ha, con `$expand=File` per `File/Length`.
test('foto della bolla dal Magazzino: chiede solo campi che BolleInArrivo ha', async () => {
  const { creaListeMagazzino } = await import('../src/liste-magazzino.js');
  const lette = [];
  const liste = creaListeMagazzino({ sito: SITO, chiama: async indirizzo => { lette.push(indirizzo); return { value: [] }; } });
  assert.equal(await liste.fileBolla('MNG', 12), null);
  assert.equal(lette.length, 1);
  assert.equal(raccoltaDi(lette[0]), 'BolleInArrivo');
  assert.deepEqual(controlla(lette), [], 'campi che la raccolta non ha');
});
