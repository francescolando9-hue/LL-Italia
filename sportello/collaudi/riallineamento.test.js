// Collaudi del 22/12/2026 (previsione: PrevisioneCollaudo.md, sezione F): l'account che
// legge solo la SL (P1-P8; dal 28/12/2026, sezione I, senza i soli attributi sulle cartelle
// sopra si rifiuta), l'ordine dei passi e il PC giusto nello script Azure (N1, N2,
// con un az finto), la prova breve del relay (N3, col relay finto).
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { creaRelayFinto } from './relay-finto.js';
import { banco, cartellaDiProva, icacls, io } from './banco-azure.js';
import { leggiDocumento, modelloDa } from '../src/percorso.js';
import { creaSportello } from '../src/servi.js';
import { creaRegistro, nomeRegistro } from '../src/registro.js';
import { provaRelay, PASSI } from '../strumenti/prova-relay.mjs';

const QUI = path.dirname(fileURLToPath(import.meta.url));
const su = process.platform === 'win32';

// --- P: l'account vede la SL, non le cartelle sopra ------------------------------------
const PDF = Buffer.from('%PDF-1.4 prova di permessi');
const SL = 'Archivio/Commessa1/Fornitori/Alfa/SL';
const RADICE = '';
const FORNITORE = SL.split('/').slice(0, -1).join('/');
// `prepara(sl, esterno, radice)` mette i file; poi alle cartelle sopra la SL resta SYSTEM, e a chi
// lancia i soli attributi (RA,S,X), come all'account vero. `negate`: quelle dove non ha niente
// (relative alla radice; 'tutte' per tutte).
async function conSopra({ negate = [] }, prepara, prova) {
  const base = cartellaDiProva('sportello-negate-');
  const radice = path.join(base, 'condivisione');
  const esterno = path.join(base, 'esterno');
  const sl = path.join(radice, ...SL.split('/'));
  fs.mkdirSync(esterno);
  fs.mkdirSync(path.dirname(sl), { recursive: true });
  const daRipristinare = prepara(sl, esterno, radice) || [];
  const sopra = SL.split('/').slice(0, -1).reduce((v, s) => [...v, path.join(v[v.length - 1], s)], [radice]);
  const negata = c => negate === 'tutte' || negate.includes(path.relative(radice, c).split(path.sep).join('/'));
  if (!fs.lstatSync(sl).isSymbolicLink()) icacls(sl, '/inheritance:r', '/grant:r', `${io}:(OI)(CI)M`);
  // `/L`: su una giunzione i permessi si danno alla giunzione, non a dove porta.
  for (const c of [...sopra].reverse()) icacls(c, '/L', '/inheritance:r', '/grant:r', '*S-1-5-18:(OI)(CI)F', ...(negata(c) ? [] : ['/grant:r', `${io}:(RA,S,X)`]));
  try {
    // La prova vale solo se le cartelle sopra sono davvero come le si vuole: mai elencabili,
    // e il percorso vero si legge solo dove ci sono i soli attributi.
    const nega = e => e.code === 'EPERM' || e.code === 'EACCES';
    for (const c of sopra) {
      if (fs.existsSync(c) && fs.lstatSync(c, { throwIfNoEntry: false })?.isSymbolicLink()) continue;
      assert.throws(() => fs.readdirSync(c), nega);
      if (negata(c)) await assert.rejects(fs.promises.realpath(c), nega);
      else await fs.promises.realpath(c);
    }
    await prova({ radice, sl });
  } finally {
    for (const c of [...sopra, ...daRipristinare]) icacls(c, '/L', '/reset');
    fs.rmSync(base, { recursive: true, force: true });
  }
}
const leggi = (radice, nome) => leggiDocumento({ tipo: 'pdf', riferimento: `${SL}/${nome}`, radice, modelli: [modelloDa('Archivio/Commessa1/Fornitori/*/SL')] });

const conFile = sl => { fs.mkdirSync(sl); fs.writeFileSync(path.join(sl, 'Sal.pdf'), PDF); };
const rifiuta = (radice, esito) => assert.rejects(leggi(radice, 'Sal.pdf'), e => e.esito === esito && e.stato === 403);

test('P1 SL leggibile, radice e cartelle sopra negate: passaggio_negato', { skip: !su }, async () => {
  await conSopra({ negate: 'tutte' }, conFile, ({ radice }) => rifiuta(radice, 'passaggio_negato'));
});
test('P2 la SL è una giunzione che porta fuori: rifiutata', { skip: !su }, async () => {
  await conSopra({}, (sl, esterno) => { fs.writeFileSync(path.join(esterno, 'Sal.pdf'), PDF); fs.symlinkSync(esterno, sl, 'junction'); }, ({ radice }) => rifiuta(radice, 'collegamento_fuori'));
});
test('P3 il passaggio si vede, ma il file è negato: accesso_negato', { skip: !su }, async () => {
  await conSopra({}, sl => {
    const f = path.join(sl, 'Sal.pdf');
    conFile(sl);
    icacls(f, '/inheritance:r', '/grant:r', '*S-1-5-18:F');
    return [f];
  }, ({ radice }) => rifiuta(radice, 'accesso_negato'));
});
test('P5 soli attributi su radice e passaggio, lettura sulla SL: il file si serve', { skip: !su }, async () => {
  await conSopra({}, conFile, async ({ radice }) => {
    assert.ok((await leggi(radice, 'Sal.pdf')).byte.equals(PDF));
  });
});
test('P6 negata la sola radice: passaggio_negato', { skip: !su }, async () => {
  await conSopra({ negate: [RADICE] }, conFile, ({ radice }) => rifiuta(radice, 'passaggio_negato'));
});
test('P7 negata una sola cartella di passaggio: passaggio_negato', { skip: !su }, async () => {
  await conSopra({ negate: ['Archivio/Commessa1'] }, conFile, ({ radice }) => rifiuta(radice, 'passaggio_negato'));
});
// La giunzione porta alla cartella di un altro fornitore. Su disco locale il percorso vero la dice;
// una condivisione di rete può risolverla senza dirlo: qui lo si simula, e resta solo `lstat`.
test('P8 giunzione su una cartella di passaggio che il percorso vero non dice: rifiutata, col permesso e senza', { skip: !su }, async () => {
  for (const [negate, esito] of [[[FORNITORE], 'passaggio_negato'], [[], 'collegamento_fuori']]) {
    await conSopra({ negate }, (sl, esterno) => {
      fs.mkdirSync(path.join(esterno, 'SL'));
      fs.writeFileSync(path.join(esterno, 'SL', 'Sal.pdf'), PDF);
      fs.rmdirSync(path.dirname(sl));
      fs.symlinkSync(esterno, path.dirname(sl), 'junction');
    }, async ({ radice }) => {
      const finto = mock.method(fs.promises, 'realpath', async p => path.resolve(p));
      try { await rifiuta(radice, esito); } finally { finto.mock.restore(); }
    });
  }
});
test('P4 registro e file di fermo sotto cartelle negate: la riga si scrive e lo sportello non è fermo', { skip: !su }, async () => {
  await conSopra({ negate: 'tutte' }, sl => { fs.mkdirSync(sl); }, async ({ radice, sl }) => {
    const sportello = creaSportello({
      configurazione: { radice, modelli: [], fileDiFermo: path.join(sl, 'FERMO') }, verifica: () => ({ esito: 'sigillo_mancante' }), registro: creaRegistro({ cartella: sl }), chiaveSigillo: Buffer.alloc(32),
    });
    const r = await sportello.gestisci({ metodo: 'POST', corpoTesto: '{}' });
    assert.equal(r.corpo.esito, 'sigillo_mancante');
    assert.equal(fs.readFileSync(path.join(sl, nomeRegistro(new Date())), 'utf8').trim().split('\n').length, 1);
  });
});

// --- N1, N2: lo script Azure con un az finto ----------------------------------------------
const DUE = ['RelayAscolta.chiave', 'Sigillo.chiave'];

for (const [sigla, shell] of [['N1a', 'pwsh'], ['N1b', 'powershell']]) {
  test(`${sigla} Crea (${shell}): la funzione si imposta quando sul PC non c'è ancora nessuna chiave`, { skip: !su }, () => {
    const b = banco();
    const r = b.lancia('Crea', { shell });
    assert.ok(r.ok, r.testo);
    const s = b.stato();
    assert.deepEqual(s.scritture, ['spazio', 'connessione', 'regola ascolta', 'regola chiedi', 'impostazioni']);
    assert.deepEqual(s.regole.map(x => `${x.nome}:${x.diritto}`), ['ascolta:Listen', 'chiedi:Send']);
    assert.equal(s.fileAllaScrittura, 0, 'nessuna chiave sul PC quando si imposta la funzione');
    assert.equal(s.formato, 'oggetto');
    assert.deepEqual(b.file(), DUE);
    assert.equal(s.impostazioni.GIA_PRESENTE, 'valore');
    assert.equal(s.impostazioni.SPORTELLO_SIGILLO, b.chiave('Sigillo.chiave'));
    assert.match(s.impostazioni.SPORTELLO_RELAY_CHIAVE, /^chiave-finta-chiedi/);
    assert.match(b.chiave('RelayAscolta.chiave'), /^chiave-finta-ascolta/);
    assert.ok(!('SPORTELLO_ATTIVO' in s.impostazioni) && !('SPORTELLO_PERSONE' in s.impostazioni), 'non accende e non abilita');
    assert.ok(!r.testo.includes('chiave-finta') && !r.testo.includes(b.chiave('Sigillo.chiave')), 'nessuna chiave stampata');
    b.chiudi();
  });
}
test('N1c-N1f le impostazioni falliscono: nessuna chiave sul PC, e Completa finisce il lavoro una volta sola', { skip: !su }, async t => {
  const b = banco();
  await t.test('N1c il lancio si ferma e dice come si riprende', () => {
    b.cambia({ guastaImpostazioni: true });
    const r = b.lancia('Crea');
    assert.ok(!r.ok);
    assert.match(r.testo, /Fermato a meta'/);
    assert.match(r.testo, /-Fase Completa/);
    assert.deepEqual(b.file(), []);
    // Un secondo Crea non rifà niente e indica la strada.
    b.cambia({});
    const due = b.lancia('Crea');
    assert.match(due.testo, /-Fase Completa/);
    assert.deepEqual(b.stato().scritture, []);
  });
  await t.test('N1d Completa scrive solo la funzione e poi i file', () => {
    b.cambia({ guastaImpostazioni: false });
    const r = b.lancia('Completa');
    assert.ok(r.ok, r.testo);
    assert.deepEqual(b.stato().scritture, ['impostazioni']);
    assert.equal(b.stato().fileAllaScrittura, 0);
    assert.deepEqual(b.file(), DUE);
    assert.equal(b.stato().impostazioni.SPORTELLO_SIGILLO, b.chiave('Sigillo.chiave'));
  });
  await t.test('N1e Completa a lavoro finito non cambia niente', () => {
    const sigillo = b.chiave('Sigillo.chiave');
    b.cambia({});
    const r = b.lancia('Completa');
    assert.ok(r.ok, r.testo);
    assert.deepEqual(b.stato().scritture, []);
    assert.equal(b.chiave('Sigillo.chiave'), sigillo);
    // Un file temporaneo rimasto da un lancio ucciso a metà si dice, non si ignora.
    const rimasto = path.join(b.chiavi, 'impostazioni-finto.tmp');
    fs.writeFileSync(rimasto, '{}');
    const due = b.lancia('Completa');
    assert.ok(!due.ok);
    assert.match(due.testo, /rimasto un file temporaneo/);
    fs.rmSync(rimasto);
  });
  await t.test('N1f una chiave «ascolta» vecchia sul PC ferma tutto prima di toccare la funzione', () => {
    fs.writeFileSync(path.join(b.chiavi, 'RelayAscolta.chiave'), 'una-chiave-di-prima-000000000000');
    b.cambia({ impostazioni: { GIA_PRESENTE: 'valore' } });
    const r = b.lancia('Completa');
    assert.ok(!r.ok);
    assert.match(r.testo, /non e' la chiave di adesso/);
    assert.deepEqual(b.stato().scritture, []);
  });
  b.chiudi();
});
test('N2a senza il nome del PC, o col nome di un altro, Crea e Completa si fermano senza toccare niente', { skip: !su }, () => {
  const b = banco();
  for (const fase of ['Crea', 'Completa']) {
    for (const [pc, frase] of [['', /manca -PcSportello/], ['ALTRO-PC-FINTO', /lo sportello sta su ALTRO-PC-FINTO/]]) {
      const r = b.lancia(fase, { pc });
      assert.ok(!r.ok);
      assert.match(r.testo, frase);
    }
  }
  assert.deepEqual(b.stato().scritture, []);
  assert.deepEqual(b.file(), []);
  b.chiudi();
});
test('N2b cartella delle chiavi su un percorso di rete: si ferma senza toccare niente', { skip: !su }, () => {
  const b = banco();
  const r = b.lancia('Crea', { cartella: ['', '', 'server-finto', 'cartella'].join('\\') });
  assert.ok(!r.ok);
  assert.match(r.testo, /percorso di rete/);
  assert.deepEqual(b.stato().scritture, []);
  b.chiudi();
});
test('gli script di installazione e di prova: solo ASCII e parser di PowerShell a 0 errori', { skip: !su }, () => {
  for (const nome of ['InstallaSportello.ps1', 'ProvaRelay.ps1', 'CartelleSopra.ps1']) {
    const f = path.join(QUI, '..', 'strumenti', nome);
    assert.ok(!/[^\x00-\x7F]/.test(fs.readFileSync(f, 'utf8')), `${nome}: solo ASCII`);
    const comando = `$e=$null;$t=$null;[void][System.Management.Automation.Language.Parser]::ParseFile('${f.replace(/'/g, "''")}',[ref]$t,[ref]$e);$e.Count`;
    assert.equal(execFileSync('pwsh', ['-NoProfile', '-Command', comando], { encoding: 'utf8' }).trim(), '0', nome);
  }
});

// --- N3: la prova breve, contro il relay finto ---------------------------------------------
async function provaColFinto({ togliSigillo = false, reteGiuAllaFine = false } = {}) {
  const relay = await creaRelayFinto();
  const righe = [];
  let richieste = 0;
  // La funzione parla con l'indirizzo vero: qui lo si gira sul relay finto. Il finto non
  // guarda il gettone di chi chiede, quindi il 401 di Azure si imita qui.
  const chiama = async (url, init) => {
    if (!init.headers.ServiceBusAuthorization) return new Response('', { status: 401 });
    richieste += 1;
    if (reteGiuAllaFine && richieste === 5) throw new TypeError('rete caduta');
    const r = await fetch(`http://${relay.host}/${relay.connessione}`, { method: init.method, headers: init.headers, body: init.body });
    if (!togliSigillo) return r;
    const h = new Headers(r.headers);
    h.delete('x-sportello-sigillo');
    return new Response(await r.arrayBuffer(), { status: r.status, headers: h });
  };
  try {
    const esito = await provaRelay({
      spazio: 'spazio-finto-di-prova', connessione: relay.connessione, chiaveAscolta: 'chiave-finta-di-ascolto', chiaveChiedi: 'chiave-finta-di-richiesta', host: relay.host, schema: 'ws', chiama, scrivi: r => righe.push(r), attesaMs: 5000,
    });
    return { ...esito, righe };
  } finally {
    await relay.chiudi();
  }
}
test('N3a prova del relay: sette passi su sette col relay che inoltra tutto', async () => {
  const r = await provaColFinto();
  assert.equal(PASSI, 7);
  assert.ok(r.ok, r.righe.join('\n'));
  assert.match(r.righe.at(-1), /PROVA RIUSCITA: 7 su 7/);
  assert.ok(!r.righe.join('\n').includes('chiave-finta'), 'nessuna chiave stampata');
});
test('N3b prova del relay: se il relay non inoltra il sigillo la prova lo dice', async () => {
  const r = await provaColFinto({ togliSigillo: true });
  assert.equal(r.ok, false);
  assert.equal(r.riusciti, 4, r.righe.join('\n'));
  assert.equal(r.righe.filter(x => /ASSENTE/.test(x)).length, 3);
});
test('N3c prova del relay: se all\'ultimo passo cade la rete non vale come «programma fermo»', async () => {
  const r = await provaColFinto({ reteGiuAllaFine: true });
  assert.equal(r.ok, false);
  assert.equal(r.riusciti, 6, r.righe.join('\n'));
});

// --- La prova di vista, lanciata come programma --------------------------------------------
test('V la prova di vista: senza chiavi legge il file, distingue la cartella leggibile, riscrive sempre l\'esito', { skip: !su }, () => {
  const base = cartellaDiProva('sportello-vista-');
  const radice = path.join(base, 'condivisione');
  const registri = path.join(base, 'registri');
  const negata = path.join(radice, 'Archivio', 'Riservata');
  fs.mkdirSync(path.join(radice, ...SL.split('/')), { recursive: true });
  fs.mkdirSync(registri);
  fs.mkdirSync(negata);
  fs.writeFileSync(path.join(radice, ...SL.split('/'), 'Sal.pdf'), PDF);
  const configurazione = path.join(base, 'configurazione.json');
  const scrivi = altro => fs.writeFileSync(configurazione, JSON.stringify({
    spazioRelay: 'spazio-finto-di-prova', connessione: 'sportello-finto', regolaAscolta: 'ascolta', radice, cartelleAmmesse: ['Archivio/Commessa1/Fornitori/*/SL'], cartellaRegistri: registri, cartellaChiavi: path.join(base, 'non-c-e'), fileDiFermo: path.join(registri, 'FERMO'), ...altro,
  }));
  const elenco = path.join(base, 'elenco.json');
  const lancia = (vietata, file = ['Sal.pdf']) => {
    fs.writeFileSync(elenco, JSON.stringify({ file: file.map(n => ({ tipo: 'pdf', riferimento: `${SL}/${n}` })), vietate: [].concat(vietata) }));
    const r = spawnSync(process.execPath, [path.join(QUI, '..', 'strumenti', 'prova-vista.mjs'), configurazione, elenco], { encoding: 'utf8' });
    return { codice: r.status, file: fs.readFileSync(path.join(registri, 'ProvaVistaSportello.txt'), 'utf8') };
  };
  scrivi({});
  icacls(negata, '/inheritance:r', '/grant:r', '*S-1-5-18:(OI)(CI)F');
  const buona = lancia('Archivio/Riservata');
  icacls(negata, '/reset');
  assert.equal(buona.codice, 0, buona.file);
  assert.match(buona.file, /^\d{4}-\d\d-\d\dT.*\r\n[\s\S]*byte 26[\s\S]*negata da Windows[\s\S]*file letti 1 su 1; cartelle vietate negate 1 su 1[\s\S]*PROVA RIUSCITA/);
  const aperta = lancia('Archivio/Riservata');
  assert.equal(aperta.codice, 1);
  assert.match(aperta.file, /NON negata, LEGGIBILE[\s\S]*PROVA NON RIUSCITA/);
  assert.match(lancia('Archivio/Refuso').file, /NON negata, ENOENT/);
  // Come sul server vero: soli attributi dalla radice alla cartella del fornitore, che sta fra le vietate.
  const passaggio = FORNITORE.split('/').reduce((v, x) => [...v, path.join(v.at(-1), x)], [radice]);
  const slVera = path.join(radice, ...SL.split('/'));
  icacls(slVera, '/inheritance:r', '/grant:r', `${io}:(OI)(CI)R`);
  for (const c of [...passaggio].reverse()) icacls(c, '/inheritance:r', '/grant:r', '*S-1-5-18:(OI)(CI)F', '/grant:r', `${io}:(RA,S,X)`);
  const soliAttributi = lancia(FORNITORE);
  icacls(passaggio.at(-1), '/remove', io);
  const senzaAttributi = lancia(FORNITORE);
  for (const c of [...passaggio, slVera]) icacls(c, '/reset');
  assert.equal(soliAttributi.codice, 0, soliAttributi.file);
  assert.match(soliAttributi.file, /negata da Windows[\s\S]*PROVA RIUSCITA/);
  assert.equal(senzaAttributi.codice, 1);
  assert.match(senzaAttributi.file, /NON letto, passaggio_negato[^\r\n]*cartella di passaggio negata: Archivio\/Commessa1\/Fornitori\/Alfa\)[\s\S]*PROVA NON RIUSCITA/);
  // Con una sola cosa storta su due la prova non riesce.
  icacls(negata, '/inheritance:r', '/grant:r', '*S-1-5-18:(OI)(CI)F');
  const mezza = lancia('Archivio/Riservata', ['Sal.pdf', 'Manca.pdf']);
  const dueVietate = lancia(['Archivio/Riservata', 'Archivio/Commessa1']);
  scrivi({ cartelleAmmesse: ['Archivio/Commessa1/Fornitori/*/SL', 'Archivio/Commessa2/Fornitori/*/SL'] });
  const scoperta = lancia('Archivio/Riservata');
  icacls(negata, '/reset');
  assert.match(mezza.file, /NON letto, file_non_trovato[\s\S]*file letti 1 su 2[\s\S]*PROVA NON RIUSCITA/);
  assert.match(dueVietate.file, /negate 1 su 2[\s\S]*PROVA NON RIUSCITA/);
  assert.match(scoperta.file, /SENZA un file di prova: archivio\/commessa2[\s\S]*PROVA NON RIUSCITA/);
  scrivi({});
  assert.match(lancia([]).file, /fermata: elenco[\s\S]*PROVA NON RIUSCITA/);
  scrivi({ spazioRelay: '' });
  assert.match(lancia('Archivio/Riservata').file, /fermata: spazioRelay[\s\S]*PROVA NON RIUSCITA/);
  fs.rmSync(base, { recursive: true, force: true });
});
