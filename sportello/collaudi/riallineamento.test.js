// Collaudi del 22/12/2026 (previsione: PrevisioneCollaudo.md, sezione F): l'account che
// legge solo la SL (P1-P4), l'ordine dei passi e il PC giusto nello script Azure (N1, N2,
// con un az finto), la prova breve del relay (N3, col relay finto).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { creaRelayFinto } from './relay-finto.js';
import { leggiDocumento, modelloDa } from '../src/percorso.js';
import { creaSportello } from '../src/servi.js';
import { creaRegistro, nomeRegistro } from '../src/registro.js';
import { provaRelay, PASSI } from '../strumenti/prova-relay.mjs';

const QUI = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(QUI, '..', 'azure', 'CreaSportelloAzure.ps1');
const su = process.platform === 'win32';
const io = `${process.env.USERDOMAIN}\\${process.env.USERNAME}`;
const icacls = (...a) => execFileSync('icacls', a, { encoding: 'utf8' });
const cartellaDiProva = nome => fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), nome)));

// --- P: l'account vede la SL, non le cartelle sopra ------------------------------------
const PDF = Buffer.from('%PDF-1.4 prova di permessi');
const SL = 'Archivio/Commessa1/Fornitori/Alfa/SL';
// `prepara(sl, esterno)` mette i file; poi alle cartelle sopra la SL resta il solo SYSTEM.
async function conSopraNegate(prepara, prova) {
  const base = cartellaDiProva('sportello-negate-');
  const radice = path.join(base, 'condivisione');
  const esterno = path.join(base, 'esterno');
  const sl = path.join(radice, ...SL.split('/'));
  fs.mkdirSync(esterno);
  fs.mkdirSync(path.dirname(sl), { recursive: true });
  const daRipristinare = prepara(sl, esterno) || [];
  const sopra = SL.split('/').slice(0, -1).reduce((v, s) => [...v, path.join(v[v.length - 1], s)], [radice]);
  if (!fs.lstatSync(sl).isSymbolicLink()) icacls(sl, '/inheritance:r', '/grant:r', `${io}:(OI)(CI)M`);
  for (const c of [...sopra].reverse()) icacls(c, '/inheritance:r', '/grant:r', '*S-1-5-18:(OI)(CI)F');
  try {
    // La prova vale solo se le cartelle sopra sono davvero negate.
    await assert.rejects(fs.promises.realpath(radice), e => e.code === 'EPERM' || e.code === 'EACCES');
    await prova({ radice, sl });
  } finally {
    for (const c of [...sopra, ...daRipristinare]) icacls(c, '/reset');
    fs.rmSync(base, { recursive: true, force: true });
  }
}
const leggi = (radice, nome) => leggiDocumento({ tipo: 'pdf', riferimento: `${SL}/${nome}`, radice, modelli: [modelloDa('Archivio/Commessa1/Fornitori/*/SL')] });

test('P1 SL leggibile, radice e cartelle sopra negate: il file si serve', { skip: !su }, async () => {
  await conSopraNegate(sl => { fs.mkdirSync(sl); fs.writeFileSync(path.join(sl, 'Sal.pdf'), PDF); }, async ({ radice }) => {
    const d = await leggi(radice, 'Sal.pdf');
    assert.ok(d.byte.equals(PDF));
  });
});
test('P2 come P1, ma la SL è una giunzione che porta fuori: rifiutata', { skip: !su }, async () => {
  await conSopraNegate((sl, esterno) => { fs.writeFileSync(path.join(esterno, 'Sal.pdf'), PDF); fs.symlinkSync(esterno, sl, 'junction'); }, async ({ radice }) => {
    await assert.rejects(leggi(radice, 'Sal.pdf'), e => e.esito === 'collegamento_fuori' && e.stato === 403);
  });
});
test('P3 come P1, ma il file è negato: accesso_negato', { skip: !su }, async () => {
  await conSopraNegate(sl => {
    const f = path.join(sl, 'Sal.pdf');
    fs.mkdirSync(sl);
    fs.writeFileSync(f, PDF);
    icacls(f, '/inheritance:r', '/grant:r', '*S-1-5-18:F');
    return [f];
  }, async ({ radice }) => {
    await assert.rejects(leggi(radice, 'Sal.pdf'), e => e.esito === 'accesso_negato' && e.stato === 403);
  });
});
test('P4 registro e file di fermo sotto cartelle negate: la riga si scrive e lo sportello non è fermo', { skip: !su }, async () => {
  await conSopraNegate(sl => { fs.mkdirSync(sl); }, async ({ radice, sl }) => {
    const sportello = creaSportello({
      configurazione: { radice, modelli: [], fileDiFermo: path.join(sl, 'FERMO') }, verifica: () => ({ esito: 'sigillo_mancante' }), registro: creaRegistro({ cartella: sl }), chiaveSigillo: Buffer.alloc(32),
    });
    const r = await sportello.gestisci({ metodo: 'POST', corpoTesto: '{}' });
    assert.equal(r.corpo.esito, 'sigillo_mancante');
    assert.equal(fs.readFileSync(path.join(sl, nomeRegistro(new Date())), 'utf8').trim().split('\n').length, 1);
  });
});

// --- N1, N2: lo script Azure con un az finto ----------------------------------------------
function banco() {
  const base = cartellaDiProva('sportello-azure-');
  const chiavi = path.join(base, 'chiavi');
  const stato = path.join(base, 'stato.json');
  fs.mkdirSync(chiavi);
  icacls(chiavi, '/inheritance:r', '/grant:r', `${io}:(OI)(CI)F`, '/grant:r', '*S-1-5-18:(OI)(CI)F', '/grant:r', '*S-1-5-32-544:(OI)(CI)F');
  const leggiStato = () => JSON.parse(fs.readFileSync(stato, 'utf8').replace(/^\uFEFF/, ''));
  const scriviStato = s => fs.writeFileSync(stato, JSON.stringify(s));
  scriviStato({
    spazio: false, connessione: false, regole: [], impostazioni: { GIA_PRESENTE: 'valore' }, scritture: [], guastaImpostazioni: false, fileAllaScrittura: -1, formato: '',
  });
  return {
    chiavi,
    stato: leggiStato,
    cambia: c => scriviStato({ ...leggiStato(), scritture: [], ...c }),
    file: () => fs.readdirSync(chiavi).sort(),
    chiave: n => fs.readFileSync(path.join(chiavi, n), 'utf8'),
    lancia(fase, { pc = os.hostname(), cartella = chiavi, shell = 'pwsh' } = {}) {
      const r = spawnSync(shell, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(QUI, 'az-finto.ps1'), SCRIPT, stato, cartella, fase, ...(pc ? [pc] : [])], { encoding: 'utf8' });
      return { ok: r.status === 0, testo: `${r.stdout}${r.stderr}` };
    },
    chiudi: () => fs.rmSync(base, { recursive: true, force: true }),
  };
}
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
  for (const nome of ['InstallaSportello.ps1', 'ProvaRelay.ps1']) {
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
  const lancia = vietata => {
    const r = spawnSync(process.execPath, [path.join(QUI, '..', 'strumenti', 'prova-vista.mjs'), configurazione, `${SL}/Sal.pdf`, 'pdf', vietata], { encoding: 'utf8' });
    return { codice: r.status, file: fs.readFileSync(path.join(registri, 'ProvaVistaSportello.txt'), 'utf8') };
  };
  scrivi({});
  icacls(negata, '/inheritance:r', '/grant:r', '*S-1-5-18:(OI)(CI)F');
  const buona = lancia('Archivio/Riservata');
  icacls(negata, '/reset');
  assert.equal(buona.codice, 0, buona.file);
  assert.match(buona.file, /^\d{4}-\d\d-\d\dT.*\r\n[\s\S]*byte 26[\s\S]*negata da Windows[\s\S]*PROVA RIUSCITA/);
  const aperta = lancia('Archivio/Riservata');
  assert.equal(aperta.codice, 1);
  assert.match(aperta.file, /NON negata, LEGGIBILE[\s\S]*PROVA NON RIUSCITA/);
  assert.match(lancia('Archivio/Refuso').file, /NON negata, ENOENT/);
  scrivi({ spazioRelay: '' });
  assert.match(lancia('Archivio/Riservata').file, /fermata: spazioRelay[\s\S]*PROVA NON RIUSCITA/);
  fs.rmSync(base, { recursive: true, force: true });
});
