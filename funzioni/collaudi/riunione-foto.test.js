// Le foto «Per la riunione» senza un database: interruttore, chi può fare cosa (con la firma
// vera), richieste e risposte, i tre casi delle due strade (il segno prima della foto, foto di
// più di sette giorni, foto sparita), e ogni chiamata confrontata col file SQL. Le regole sulle
// procedure vere le prova, dove c'è LocalDB, funzioni/strumenti/CollaudoRiunioneDatabase.mjs.
// Dati inventati.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { creaRiunione, AZIONI_RIUNIONE, MASSIMO_ELENCO, MASSIMO_CONTATE, RIGA_MASSIMA } from '../src/riunione.js';
import { creaDatabaseRiunione, riunioneAccesaDa } from '../src/riunione-database.js';
import { creaMemoria } from '../src/memoria.js';
import { creaArchivioSharePoint } from '../src/sharepoint.js';
import { leggi, MASSIMO_INTERA } from '../src/regole.js';
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi } from '../src/identita.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { TIPI_AMMESSI } from '../src/dati-sql.js';

const SQL = readFileSync(new URL('../strumenti/RiunioneDatabase.sql', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const CAMPIONE = readFileSync(new URL('./jpeg/base420.jpg', import.meta.url));
const TOKEN = 'token-di-prova-lungo-abbastanza';
const ORA = Date.parse('2026-12-29T15:00:00Z');
let n = 0;
const id = () => `cccccccc-0000-4000-8000-${String(++n).padStart(12, '0')}`;

// --- Chi firma --------------------------------------------------------------------
// «Riunione» è scritta com'era nella semina: Foto fra i moduli, ma senza `firma`, quindi
// senza il livello. «Senza Foto» ha tutto il resto.
const PERSONE = [
  { nome: 'Persona Uno', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto'], ruoli: ['firma'] },
  { nome: 'Senza Foto', ufficio: '', tipo: 'persona', moduli: ['bolle', 'segnalazioni'], ruoli: ['firma', 'amministra'] },
  { nome: 'Riunione', ufficio: '', tipo: 'servizio', moduli: ['bolle', 'foto', 'segnalazioni'], ruoli: ['apre', 'riceve'] },
];
const ID_PERSONE = { uno: 'persona-uno', senza: 'senza-foto', sala: 'riunione' };
const tabellaNonce = creaTabellaInMemoria();
const dispositivi = creaTelefoniInMemoria();
const identita = creaIdentita({
  dispositivi, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
  nonce: creaNonceTabella(tabellaNonce), ora: () => ORA, personeIniziali: PERSONE,
});
const telefoni = {};
for (const [chi, persona] of [...Object.entries(ID_PERSONE), ['ignoto', '']]) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  telefoni[chi] = { privateKey, impronta: improntaDi(spki) };
  await dispositivi.scrivi('abilitati', telefoni[chi].impronta, { ChiavePubblica: spki, Nome: chi, Persona: persona });
}
function richiesta(chi, azione, parametri = {}, campi = {}) {
  const d = { token: TOKEN, azione, impronta: telefoni[chi].impronta, istante: ORA, nonce: crypto.randomBytes(16).toString('base64url'), parametri };
  d.firma = crypto.sign('sha256', Buffer.from(testoDaFirmare(d), 'utf8'), { key: telefoni[chi].privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return { ...d, ...campi };
}

// --- Il database finto: righe messe dal collaudo, chiamate segnate -----------------
const riga = (idFoto, campi = {}) => ({ IdFoto: idFoto, Commessa: 'AAA', Riga: null, SegnataDa: 'Persona Uno', SegnataIl: new Date('2026-12-29T09:00:00Z'), VistaDa: null, VistaIl: null, ...campi });
function archivioFinto(righe = [], rispondi = () => ({ esito: 'ok', vistaIl: null, vistaDa: '' })) {
  const chiamate = [];
  const scrittura = nome => async p => { chiamate.push([nome, p]); return rispondi(nome, p); };
  return {
    righe,
    chiamate,
    segna: scrittura('segna'),
    togli: scrittura('togli'),
    vista: scrittura('vista'),
    rimetti: scrittura('rimetti'),
    async daVedere(commessa, quante) { chiamate.push(['daVedere', commessa, quante]); return righe.filter(r => !r.VistaIl).slice(0, quante); },
    async storico(dal, al, commessa, quante) { chiamate.push(['storico', dal.toISOString(), al.toISOString(), commessa]); return righe.filter(r => r.VistaIl >= dal && r.VistaIl < al).slice(0, quante); },
    async cerca(idFoto) { chiamate.push(['cerca', idFoto]); return righe.find(r => r.IdFoto === idFoto) || null; },
  };
}
function ambiente({ righe = [], rispondi, accesa = true, raccolta = creaMemoria() } = {}) {
  const archivio = archivioFinto(righe, rispondi);
  const registro = [];
  const servizio = creaRiunione({ identita, archivio, raccolta, token: TOKEN, accesa, ora: () => ORA });
  const manda = d => servizio.gestisci(d, { registra: (p, e) => registro.push(`${p}: ${e.message}`) });
  return { archivio, raccolta, registro, manda, chiedi: (chi, azione, parametri) => manda(richiesta(chi, azione, parametri)) };
}
const inRaccolta = (raccolta, idFoto, { giorniFa = 0, byte = CAMPIONE, ...campi } = {}) => {
  const ref = `/sites/Prova/FotoCantiere/${idFoto}.jpg`;
  if (byte) raccolta.fileFoto.set(ref, byte);
  const r = { IdClient: idFoto, Commessa: 'AAA', Fase: 'Murature', Piano: 'P1', Operatore: 'Persona Uno', DataScatto: '20261229095500', Genere: 'foto', Created: new Date(ORA - giorniFa * 86400000).toISOString(), FileRef: ref, File: { Length: '10' }, ...campi };
  raccolta.invii.foto.push(r);
  return r;
};
const segno = (campi = {}) => ({ idFoto: id(), commessa: 'AAA', riga: 'diametro diverso?', dataSegno: '2026-12-29T10:00:00+01:00', idRichiesta: id(), ...campi });
const esito = r => `${r.stato} ${r.binario ? 'foto intera' : r.corpo.esito}`;
const VALIDI = () => ({ segna: segno(), togli: { idFoto: id(), idRichiesta: id() }, vista: { idFoto: id() }, rimetti: { idFoto: id(), idRichiesta: id() }, elenco: {}, storico: {}, foto: { idFoto: id(), formato: 'intera' } });

// --- Interruttore ------------------------------------------------------------------
test('interruttore: assente, vuoto o «spento» = spento; un valore sbagliato è spento e lo dice', () => {
  const note = [];
  const registra = (p, e) => note.push(`${p} ${e.message}`);
  assert.deepEqual([undefined, null, '', ' ', 'spento', ' Spento '].map(v => riunioneAccesaDa(v, registra)), Array(6).fill(false));
  assert.deepEqual(['database', ' DATABASE '].map(v => riunioneAccesaDa(v, registra)), [true, true]);
  assert.equal(note.length, 0);
  assert.deepEqual(['databse', 'lista', 'true'].map(v => riunioneAccesaDa(v, registra)), [false, false, false]);
  assert.equal(note.length, 3);
  assert.match(note[0], /RIUNIONE_FOTO: valore sconosciuto/);
});

test('spento: a chi legge 200 «spento», a chi scrive 503, e non si apre niente', async () => {
  const servizio = creaRiunione({ identita: null, archivio: null, raccolta: null, token: TOKEN });
  const firme = tabellaNonce.righe.size;
  for (const [azione, p] of Object.entries(VALIDI())) {
    const r = await servizio.gestisci(richiesta('uno', azione, p));
    assert.deepEqual(r, { stato: ['segna', 'togli', 'vista', 'rimetti'].includes(azione) ? 503 : 200, corpo: { esito: 'spento' } }, azione);
  }
  assert.equal(tabellaNonce.righe.size, firme, 'la firma non si consuma');
  assert.equal(esito(await servizio.gestisci(richiesta('uno', 'elenco', {}, { token: 'altro' }))), '401 token_non_valido');
});

// --- Serrature e permessi ------------------------------------------------------------
test('serrature: codice, azione, firma, dispositivo senza persona, richiesta ripetuta', async () => {
  const a = ambiente();
  assert.equal(esito(await a.manda(null)), '400 payload_incompleto');
  assert.equal(esito(await a.manda(richiesta('uno', 'elenco', {}, { token: 'altro' }))), '401 token_non_valido');
  assert.equal((await a.manda(richiesta('uno', 'cancella'))).corpo.campo, 'azione');
  assert.equal((await a.manda({ token: TOKEN, azione: 'elenco' })).corpo.campo, 'impronta', 'senza firma non si legge niente');
  assert.equal(esito(await a.manda({ ...richiesta('uno', 'elenco'), parametri: { commessa: 'CCC' } })), '401 firma_non_valida');
  assert.equal(esito(await a.chiedi('ignoto', 'elenco')), '403 dispositivo_non_registrato');
  const d = richiesta('uno', 'elenco');
  assert.deepEqual([esito(await a.manda(d)), esito(await a.manda(d))], ['200 ok', '401 nonce_ripetuto']);
});

test('chi può: con Foto tutto; «Riunione» elenco, vista, rimetti, storico e foto; senza Foto niente', async () => {
  const visti = {};
  for (const chi of ['uno', 'sala', 'senza']) {
    visti[chi] = [];
    for (const [azione, p] of Object.entries(VALIDI())) {
      const a = ambiente();
      const r = await a.chiedi(chi, azione, p);
      if (r.corpo.esito === 'modulo_spento') {
        assert.deepEqual([r.stato, r.corpo.modulo, a.archivio.chiamate.length], [403, 'foto', 0], `${chi} ${azione}`);
      } else visti[chi].push(azione);
    }
  }
  assert.deepEqual(visti, { uno: ['segna', 'togli', 'vista', 'rimetti', 'elenco', 'storico', 'foto'], sala: ['vista', 'rimetti', 'elenco', 'storico', 'foto'], senza: [] });
  assert.deepEqual([...visti.uno].sort(), [...AZIONI_RIUNIONE].sort());
  // Perché serve questa strada: da quella delle «Ultime foto» la sala è rifiutata.
  const sala = await identita.contestoDi(await dispositivi.leggi(telefoni.sala.impronta));
  assert.deepEqual([sala.firma, sala.registrato, sala.moduli.includes('foto')], ['Riunione', true, false]);
});

// --- Le scritture ----------------------------------------------------------------------
test('segna: chi è lo dice la firma, l\'ora è quella del tocco, la riga è una e corta', async () => {
  const a = ambiente();
  const p = segno({ riga: `  tubo\n da   guardare ${'x'.repeat(300)}`, operatore: 'Un Altro' });
  assert.deepEqual(await a.chiedi('uno', 'segna', p), { stato: 200, corpo: { esito: 'ok', idFoto: p.idFoto } });
  const scritto = a.archivio.chiamate[0][1];
  assert.deepEqual([scritto.chi, scritto.commessa, scritto.idFoto, scritto.idRichiesta], ['Persona Uno', 'AAA', p.idFoto, p.idRichiesta]);
  assert.equal(scritto.quando.toISOString(), '2026-12-29T09:00:00.000Z');
  assert.ok(scritto.riga.startsWith('tubo da guardare xxx') && scritto.riga.length === RIGA_MASSIMA, scritto.riga);
  await a.chiedi('uno', 'segna', segno({ dataSegno: '2027-06-01T10:00:00+02:00' }));
  assert.equal(a.archivio.chiamate[1][1].quando.toISOString(), new Date(ORA).toISOString(), 'un orologio avanti non va nel futuro');
});

test('richieste incomplete: 400 col campo, e il database non si tocca', async () => {
  const a = ambiente();
  const casi = [
    ['segna', segno({ idFoto: "x' or 1=1" }), 'idFoto'], ['segna', segno({ idRichiesta: undefined }), 'idRichiesta'], ['segna', segno({ commessa: '' }), 'commessa'], ['segna', segno({ commessa: "A'A" }), 'commessa'],
    ['segna', segno({ dataSegno: 'ieri' }), 'dataSegno'], ['segna', segno({ riga: { a: 1 } }), 'riga'], ['togli', { idFoto: id() }, 'idRichiesta'], ['vista', {}, 'idFoto'], ['rimetti', { idFoto: id() }, 'idRichiesta'], ['rimetti', { idRichiesta: id() }, 'idFoto'],
    ['elenco', { commessa: '' }, 'commessa'], ['storico', { giorno: '2026-02-30' }, 'giorno'], ['foto', { idFoto: id() }, 'formato'], ['foto', { formato: 'intera' }, 'idFoto'],
  ];
  for (const [azione, p, campo] of casi) assert.deepEqual(await a.chiedi('uno', azione, p), { stato: 400, corpo: { esito: 'payload_incompleto', campo } }, `${azione} ${campo}`);
  assert.equal(a.archivio.chiamate.length, 0);
});

test('gli esiti delle procedure: le ripetizioni sono riuscite, i rifiuti 409, un guasto 500', async () => {
  const VISTA = { vistaIl: new Date('2026-12-28T17:00:00Z'), vistaDa: 'Riunione' };
  const prova = async (azione, esitoSql, altro = {}) => esito(await ambiente({ rispondi: () => ({ esito: esitoSql, vistaIl: null, vistaDa: '', ...altro }) }).chiedi('uno', azione, VALIDI()[azione]));
  for (const e of ['gia_presente', 'gia_segnata']) assert.equal(await prova('segna', e), `200 ${e}`);
  for (const e of ['gia_vista', 'cantiere_sconosciuto', 'cantiere_diverso']) assert.equal(await prova('segna', e, e === 'gia_vista' ? VISTA : {}), `409 ${e}`);
  for (const [e, s] of [['gia_presente', 200], ['gia_tolta', 200], ['gia_vista', 409], ['foto_non_segnata', 409]]) assert.equal(await prova('togli', e), `${s} ${e}`);
  assert.equal(await prova('vista', 'foto_non_segnata'), '409 foto_non_segnata');
  for (const [e, s] of [['ok', 200], ['gia_presente', 200], ['gia_da_vedere', 200], ['foto_non_segnata', 409]]) assert.equal(await prova('rimetti', e), `${s} ${e}`);
  const rotto = ambiente({ rispondi: () => { throw new Error('rete'); } });
  for (const azione of ['segna', 'togli', 'vista', 'rimetti']) assert.equal(esito(await rotto.chiedi('uno', azione, VALIDI()[azione])), '500 errore_scrittura_riunione');
  assert.deepEqual(rotto.registro, ['segna: rete', 'togli: rete', 'vista: rete', 'rimetti: rete']);
});

test('«Vista» due volte: la seconda risponde col primo giorno', async () => {
  const a = ambiente({ rispondi: () => ({ esito: 'gia_vista', vistaIl: new Date('2026-12-28T17:00:00Z'), vistaDa: 'Riunione' }) });
  const idFoto = id();
  assert.deepEqual(await a.chiedi('sala', 'vista', { idFoto }), { stato: 200, corpo: { esito: 'gia_vista', idFoto, vistaDa: 'Riunione', vistaIl: '2026-12-28T17:00:00.000Z' } });
});

test('rimetti: anche dalla sala, col nome di chi firma e il codice del tocco', async () => {
  const a = ambiente();
  const p = { idFoto: id(), idRichiesta: id() };
  assert.deepEqual(await a.chiedi('sala', 'rimetti', { ...p, chi: 'Un Altro' }), { stato: 200, corpo: { esito: 'ok', idFoto: p.idFoto } });
  assert.deepEqual(a.archivio.chiamate, [['rimetti', { idFoto: p.idFoto, chi: 'Riunione', idRichiesta: p.idRichiesta }]]);
});

// --- I tre casi delle due strade ---------------------------------------------------------
test('1. il segno prima della foto: la riga c\'è e dice «non arrivata»; arrivata la foto, cambia da sé', async () => {
  const f = id();
  const a = ambiente({ righe: [riga(f, { Riga: 'da guardare' })] });
  const prima = (await a.chiedi('sala', 'elenco')).corpo;
  assert.equal(prima.totale, 1);
  assert.deepEqual(prima.cantieri[0].foto[0], { idFoto: f, commessa: 'AAA', riga: 'da guardare', segnataDa: 'Persona Uno', segnataIl: '2026-12-29T09:00:00.000Z', foto: { stato: 'non_arrivata' } });
  assert.equal(esito(await a.chiedi('sala', 'foto', { idFoto: f, formato: 'miniatura' })), '404 foto_non_arrivata');
  inRaccolta(a.raccolta, f);
  const dopo = (await a.chiedi('sala', 'elenco')).corpo.cantieri[0].foto[0].foto;
  assert.deepEqual([dopo.stato, dopo.fase, dopo.piano, dopo.operatore, dopo.dataScatto], ['arrivata', 'Murature', 'P1', 'Persona Uno', '20261229095500']);
  assert.ok(a.archivio.chiamate.every(([nome]) => ['daVedere', 'cerca'].includes(nome)), 'leggere non scrive niente');
});

test('2. foto di 30 giorni: fuori dalle «Ultime foto», ma da qui si legge, intera e in miniatura', async () => {
  const f = id();
  const a = ambiente({ righe: [riga(f)] });
  inRaccolta(a.raccolta, f, { giorniFa: 30 });
  assert.equal((await a.raccolta.fotoCantiere('AAA', new Date(ORA - 7 * 86400000))).length, 0, 'la lettura a sette giorni non la vede');
  assert.equal((await a.chiedi('sala', 'elenco')).corpo.cantieri[0].foto[0].foto.stato, 'arrivata');
  const intera = await a.chiedi('sala', 'foto', { idFoto: f, formato: 'intera' });
  assert.deepEqual([intera.stato, intera.tipo, Buffer.compare(intera.binario, CAMPIONE)], [200, 'image/jpeg', 0]);
  const m = (await a.chiedi('sala', 'foto', { idFoto: f, formato: 'miniatura' })).corpo.miniature[0];
  assert.ok(m.nome === f && m.dati && m.tipo === 'image/jpeg');
  // Nella riunione la miniatura è più grande (1/4 della foto); altrove resta com'era (1/8).
  assert.deepEqual([m.larghezza, m.altezza], [83, 63]);
  const altrove = (await leggi({ token: TOKEN, foto: 'cantiere', commessa: 'AAA', formato: 'miniatura', nome: f }, a.raccolta, { token: TOKEN })).corpo.miniature[0];
  assert.deepEqual([altrove.larghezza, altrove.altezza], [42, 32]);
  // Anche la strada di oggi, per chi ha il modulo Foto, cerca per identificativo e non per giorno.
  const diOggi = await leggi({ token: TOKEN, foto: 'cantiere', commessa: 'AAA', formato: 'intera', nome: f }, a.raccolta, { token: TOKEN });
  assert.equal(diOggi.stato, 200);
});

test('3. foto tolta dalla raccolta o mai arrivata: le altre ci sono tutte', async () => {
  const [mai, c1, c2] = [id(), id(), id()];
  const a = ambiente({ righe: [riga(mai), riga(c1), riga(c2)] });
  for (const f of [c1, c2]) inRaccolta(a.raccolta, f);
  const r = await a.chiedi('sala', 'elenco');
  assert.deepEqual([r.stato, r.corpo.totale, r.corpo.cantieri[0].foto.map(f => f.foto.stato)], [200, 3, ['non_arrivata', 'arrivata', 'arrivata']]);
  assert.equal(esito(await a.chiedi('uno', 'togli', { idFoto: mai, idRichiesta: id() })), '200 ok', 'e si può togliere');
  a.raccolta.fileFoto.clear();
  assert.equal((await a.chiedi('sala', 'foto', { idFoto: c1, formato: 'miniatura' })).corpo.miniature[0].errore, 'allegato_sparito', 'riga senza file: la frase che c\'è già');
});

test('la raccolta non risponde: l\'elenco arriva lo stesso, e lo dice', async () => {
  const a = ambiente({ righe: [riga(id()), riga(id())] });
  a.raccolta.stato.guasto = 'fotoCantierePerId';
  const r = await a.chiedi('sala', 'elenco');
  assert.equal(esito(r), '200 ok');
  assert.deepEqual([r.stato, r.corpo.cantieri[0].foto.map(f => f.foto)], [200, [{ stato: 'non_letta' }, { stato: 'non_letta' }]]);
  assert.deepEqual(a.registro, ['raccolta: guasto simulato: fotoCantierePerId']);
  a.raccolta.stato.guasto = 'fotoCantierePerId';
  assert.equal(esito(await a.chiedi('sala', 'foto', { idFoto: a.archivio.righe[0].IdFoto, formato: 'intera' })), '500 errore_lettura_foto');
});

// --- Le letture -----------------------------------------------------------------------------
test('elenco: per cantiere nell\'ordine del più nuovo, un cantiere solo se lo si chiede, e dice se è tagliato', async () => {
  const [x, y, z] = [id(), id(), id()];
  const a = ambiente({ righe: [riga(x, { Commessa: 'CCC' }), riga(y), riga(z, { Commessa: 'CCC' })] });
  const r = (await a.chiedi('uno', 'elenco')).corpo;
  assert.deepEqual(r.cantieri.map(c => [c.commessa, c.foto.map(f => f.idFoto)]), [['CCC', [x, z]], ['AAA', [y]]]);
  assert.deepEqual([r.totale, r.troncato, r.letto], [3, false, new Date(ORA).toISOString()]);
  await a.chiedi('uno', 'elenco', { commessa: 'CCC' });
  assert.deepEqual(a.archivio.chiamate, [['daVedere', '', MASSIMO_CONTATE], ['daVedere', 'CCC', MASSIMO_CONTATE]]);
  const tante = (await ambiente({ righe: Array.from({ length: MASSIMO_ELENCO + 14 }, () => riga(id())) }).chiedi('uno', 'elenco')).corpo;
  assert.deepEqual([tante.totale, tante.troncato, tante.cantieri[0].foto.length], [MASSIMO_ELENCO + 14, true, MASSIMO_ELENCO], 'il totale è quello vero, le foto le più nuove');
  const guasto = ambiente();
  guasto.archivio.daVedere = async () => { throw new Error('rete'); };
  assert.equal(esito(await guasto.chiedi('uno', 'elenco')), '500 errore_lettura_riunione', 'mai un elenco vuoto al posto di un guasto');
});

test('cantiere corretto dall\'ufficio nella raccolta: la foto si vede, e si dice dove sta', async () => {
  const [f, g] = [id(), id()];
  const a = ambiente({ righe: [riga(f), riga(g)] });
  inRaccolta(a.raccolta, f, { Commessa: 'CCC' });
  inRaccolta(a.raccolta, g);
  const [uno, due] = (await a.chiedi('sala', 'elenco')).corpo.cantieri[0].foto;
  assert.deepEqual([uno.commessa, uno.foto.stato, uno.foto.commessa], ['AAA', 'arrivata', 'CCC']);
  assert.equal('commessa' in due.foto, false);
  assert.equal((await a.chiedi('sala', 'foto', { idFoto: f, formato: 'intera' })).stato, 200);
});

test('storico: per giorno italiano, anche a cavallo della mezzanotte', async () => {
  const [x, y] = [id(), id()];
  const vista = quando => ({ VistaDa: 'Riunione', VistaIl: new Date(quando) });
  const a = ambiente({ righe: [riga(x, vista('2026-12-28T23:30:00Z')), riga(y, vista('2026-12-28T17:00:00Z'))] });
  const tutto = (await a.chiedi('sala', 'storico')).corpo;
  assert.deepEqual(tutto.giorni.map(g => [g.giorno, g.foto.map(f => [f.idFoto, f.vistaDa])]), [['2026-12-29', [[x, 'Riunione']]], ['2026-12-28', [[y, 'Riunione']]]]);
  const uno = (await a.chiedi('sala', 'storico', { giorno: '2026-12-28', commessa: 'AAA' })).corpo;
  assert.deepEqual(uno.giorni.map(g => [g.giorno, g.foto.length]), [['2026-12-28', 1]]);
  await a.chiedi('sala', 'storico', { giorno: '2026-07-01' });
  assert.deepEqual(a.archivio.chiamate.slice(1), [['storico', '2026-12-27T23:00:00.000Z', '2026-12-28T23:00:00.000Z', 'AAA'], ['storico', '2026-06-30T22:00:00.000Z', '2026-07-01T22:00:00.000Z', '']]);
});

test('da qui si leggono solo le foto segnate; video e foto troppo grandi come sempre', async () => {
  const [segnata, no, video, grande] = [id(), id(), id(), id()];
  const a = ambiente({ righe: [riga(segnata), riga(video), riga(grande)] });
  for (const f of [segnata, no]) inRaccolta(a.raccolta, f);
  inRaccolta(a.raccolta, video, { Genere: 'video' });
  inRaccolta(a.raccolta, grande, { File: { Length: String(MASSIMO_INTERA + 1) } });
  assert.equal((await a.chiedi('sala', 'foto', { idFoto: segnata, formato: 'intera' })).stato, 200);
  for (const chi of ['sala', 'uno']) assert.equal(esito(await a.chiedi(chi, 'foto', { idFoto: no, formato: 'intera' })), '404 foto_non_segnata', chi);
  assert.equal((await a.chiedi('sala', 'foto', { idFoto: video, formato: 'miniatura' })).corpo.miniature[0].errore, 'video');
  assert.equal(esito(await a.chiedi('sala', 'foto', { idFoto: grande, formato: 'intera' })), '413 foto_troppo_grande');
});

test('index.js: senza l\'impostazione «spento» e nessuna uscita; con «database» la funzione parte', async () => {
  const finte = new URL('../strumenti/funzioni-finte.mjs', import.meta.url).href;
  registerHooks({ resolve: (s, contesto, prossimo) => (s === '@azure/functions' ? { url: finte, shortCircuit: true } : prossimo(s, contesto)) });
  const registrate = globalThis.__funzioniRegistrate || (globalThis.__funzioniRegistrate = []);
  await import('../src/index.js');
  const { handler } = registrate.find(f => f.nome === 'riunione').opzioni;
  const vecchia = globalThis.fetch;
  const uscite = [];
  globalThis.fetch = async i => { uscite.push(String(i)); throw new Error('nessuna rete nel collaudo'); };
  for (const nome of ['AzureWebJobsStorage', 'SITO_URL', 'DATI_SQL_SERVER', 'DATI_SQL_DB', 'RIUNIONE_FOTO']) delete process.env[nome];
  process.env.TOKEN_SEGNALAZIONI = TOKEN;
  const note = [];
  const chiama = async azione => { const r = await handler({ json: async () => ({ token: TOKEN, azione }) }, { log() {}, error: t => note.push(t) }); return `${r.status} ${r.jsonBody.esito}`; };
  try {
    assert.deepEqual([await chiama('elenco'), await chiama('segna'), note.length], ['200 spento', '503 spento', 0]);
    process.env.RIUNIONE_FOTO = 'databse';
    assert.deepEqual([await chiama('elenco'), note.length], ['200 spento', 1]);
    process.env.RIUNIONE_FOTO = 'database';
    assert.equal(await chiama('elenco'), '500 errore_avvio', 'qui non c\'è nessuna memoria: prova che non si ferma allo spento');
    assert.deepEqual(uscite, []);
  } finally {
    globalThis.fetch = vecchia;
    delete process.env.RIUNIONE_FOTO;
    delete process.env.TOKEN_SEGNALAZIONI;
  }
});

// --- Il file SQL e SharePoint ------------------------------------------------------------------
const procedure = Object.fromEntries([...SQL.matchAll(/CREATE OR ALTER PROCEDURE riunione\.(\w+)([\s\S]*?)\nAS\n/g)]
  .map(([, nome, firma]) => [nome, [...firma.matchAll(/@(\w+) [a-z]/g)].map(m => m[1]).sort()]));

test('ogni chiamata è una procedura del file SQL, con tutti i suoi parametri; un esito sconosciuto è un errore', async () => {
  const visti = {};
  const db = risposta => creaDatabaseRiunione({
    interroga: async (testo, parametri) => {
      const nome = (/^EXEC riunione\.(\w+) /.exec(testo) || [])[1];
      assert.ok(procedure[nome], `solo procedure: ${testo}`);
      for (const [k, v] of Object.entries(parametri)) {
        assert.ok(testo.includes(`@${k} = @${k}`), `${nome}: @${k} non passa`);
        assert.ok(TIPI_AMMESSI.includes(v.tipo), `${nome}: @${k} senza tipo ammesso`);
      }
      visti[nome] = Object.keys(parametri).sort();
      return { righe: risposta };
    },
  });
  const ok = db([{ Esito: 'ok', VistaIl: null, VistaDa: null }]);
  assert.deepEqual(await ok.segna({ idFoto: id(), commessa: 'AAA', riga: '', chi: 'x', quando: new Date(ORA), idRichiesta: id() }), { esito: 'ok', vistaIl: null, vistaDa: '' });
  await ok.togli({ idFoto: id(), chi: 'x', idRichiesta: id() });
  await ok.vista({ idFoto: id(), chi: 'x' });
  await ok.rimetti({ idFoto: id(), chi: 'x', idRichiesta: id() });
  await ok.daVedere('', 5);
  await ok.storico(new Date(ORA), new Date(ORA), '', 5);
  await ok.cerca(id());
  assert.deepEqual(visti, procedure);
  for (const righe of [[], [{ Esito: 'boh' }], [{ Esito: 'gia_segnata' }]]) await assert.rejects(() => db(righe).vista({ idFoto: id(), chi: 'x' }), /risposta non riconosciuta/);
});

test('il file SQL: solo ASCII, nessuna cancellazione, solo EXECUTE e a un ruolo solo', () => {
  assert.ok(/^[\x00-\x7f]*$/.test(SQL));
  assert.equal(/^\s*(DELETE|DROP|TRUNCATE|MERGE)\b/im.test(SQL.replace(/--.*$/gm, '')), false);
  const permessi = [...SQL.matchAll(/^GRANT (.+?) ON (?:SCHEMA::)?riunione\.?(\w*) TO (\w+);/gm)].map(m => m.slice(1));
  assert.equal(permessi.length, (SQL.replace(/--.*$/gm, '').match(/\bGRANT\b/g) || []).length, 'tutti riconosciuti');
  assert.deepEqual(permessi.map(([cosa, , ruolo]) => `${cosa} ${ruolo}`), Array(7).fill('EXECUTE riunione_app'));
  assert.deepEqual(permessi.map(p => p[1]).sort(), Object.keys(procedure).sort());
  assert.equal(/ADD MEMBER|database\.windows\.net|EXTERNAL PROVIDER/.test(SQL), false, 'i membri stanno in un file a parte');
});

test('SharePoint: per identificativo, venti per lettura, nessun filtro sul giorno, sola lettura', async () => {
  const vecchia = globalThis.fetch;
  const richieste = [];
  process.env.IDENTITY_ENDPOINT = 'http://identita.locale/token';
  process.env.IDENTITY_HEADER = 'segreto-della-piattaforma';
  globalThis.fetch = async (indirizzo, opzioni = {}) => {
    if (String(indirizzo).startsWith('http://identita.locale')) return new Response(JSON.stringify({ access_token: 'T', expires_on: String(Math.floor(Date.now() / 1000) + 3600) }));
    richieste.push([String(indirizzo), opzioni.method || 'GET']);
    return new Response(JSON.stringify({ value: [{ IdClient: `riga-${richieste.length}` }] }));
  };
  try {
    const a = creaArchivioSharePoint({ SITO_URL: 'https://esempio.sharepoint.com/sites/Prova/' });
    const ids = Array.from({ length: 41 }, id);
    assert.equal((await a.fotoCantierePerId(ids)).length, 3);
    assert.deepEqual(richieste.map(([i]) => (i.match(/IdClient eq '/g) || []).length), [20, 20, 1]);
    assert.deepEqual(richieste.flatMap(([i]) => [...i.matchAll(/IdClient eq '([^']+)'/g)].map(m => m[1])), ids);
    for (const [i, metodo] of richieste) {
      assert.ok(i.includes("getbytitle('FotoCantiere')/items?$select=") && i.includes('FileRef,File/Length&$expand=File&$filter=') && !/Created ge|Commessa eq/.test(i), i);
      assert.ok(metodo === 'GET' && i.length < 2000, `${metodo} ${i.length}`);
    }
  } finally {
    globalThis.fetch = vecchia;
  }
});
