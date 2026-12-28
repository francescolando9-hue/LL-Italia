// Collaudi delle correzioni della rilettura del 22/12/2026 (previsione: PrevisioneCollaudo.md,
// sezione G): le cartelle sopra (B1), il relay che rifiuta il primo collegamento (m2), «non
// trovata» distinta dagli altri errori di az (m3), l'account senza valore predefinito (m4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { creaRelayFinto } from './relay-finto.js';
import { banco, cartellaDiProva, icacls } from './banco-azure.js';

const QUI = path.dirname(fileURLToPath(import.meta.url));
const STRUMENTI = path.join(QUI, '..', 'strumenti');
const su = process.platform === 'win32';
const q = s => `'${s.replace(/'/g, "''")}'`;

// --- B1 -----------------------------------------------------------------------------------
// I problemi di ogni cartella, un elenco per riga. `finta`: [cartella, SDDL della cartella sopra].
function problemi(voci) {
  const righe = voci.map(({ cartella, sddl, dueSopra = '' }) => (sddl === undefined
    ? `Remove-Item function:Get-Acl -ErrorAction SilentlyContinue; Get-ProblemiSopra -Cartella ${q(cartella)} | ForEach-Object { $_ }; '---'`
    : `$global:CartellaFinta=${q(cartella)}; $global:SopraFinta=${q(sddl)}; $global:DueSopraFinta=${q(dueSopra)}; . ${q(path.join(QUI, 'acl-finta.ps1'))}; Get-ProblemiSopra -Cartella ${q(cartella)} | ForEach-Object { $_ }; '---'`));
  const comando = `Set-StrictMode -Version Latest; $ErrorActionPreference='Stop'; . ${q(path.join(STRUMENTI, 'CartelleSopra.ps1'))}; ${righe.join('; ')}`;
  const testo = execFileSync('pwsh', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', comando], { encoding: 'utf8' });
  return testo.split(/---\r?\n/).slice(0, -1).map(t => t.split(/\r?\n/).filter(Boolean));
}
const AMM = 'O:BAG:SYD:PAI(A;;FA;;;SY)(A;;FA;;;BA)';
const UTENTE = 'S-1-5-21-1111111111-2222222222-3333333333-1234';
const SOPRA_CATTIVE = {
  proprietario: [`O:${UTENTE}G:SYD:PAI(A;;FA;;;SY)(A;;FA;;;BA)`, /il proprietario e' S-1-5-21-1111111111/],
  scrittura: [`${AMM}(A;;0x1301bf;;;AU)`, /puo' modificarla/],
  'sola cancellazione dei figli': [`${AMM}(A;;0x40;;;BU)`, /puo' modificarla/],
  'cambio dei permessi': [`${AMM}(A;;WD;;;${UTENTE})`, /puo' modificarla S-1-5-21-1111111111/],
  'creazione di cartelle': [`${AMM}(A;;0x4;;;AU)`, /puo' modificarla/],
};
test('B1a cartelle sopra: coi permessi di <Radice> passa; proprietario o scrittura di altri no', { skip: !su }, () => {
  const base = cartellaDiProva('sportello-sopra-');
  const cartella = path.join(base, 'chiavi');
  fs.mkdirSync(cartella);
  const cattive = Object.entries(SOPRA_CATTIVE);
  const r = problemi([
    { cartella, sddl: '' },
    { cartella, sddl: `${AMM}(A;;0x1200a9;;;BU)` },
    ...cattive.map(([, [sddl]]) => ({ cartella, sddl })),
  ]);
  assert.deepEqual(r.slice(0, 2), [[], []]);
  for (const [i, [nome, [, frase]]] of cattive.entries()) {
    assert.equal(r[i + 2].length, 1, `${nome}: ${r[i + 2].join('; ')}`);
    assert.match(r[i + 2][0], frase, nome);
    assert.ok(r[i + 2][0].startsWith(`${base}:`), nome);
  }
  fs.rmSync(base, { recursive: true, force: true });
});
test('B1b cartelle vere, senza finta: la temporanea è di chi lancia, Program Files solo per CREATOR OWNER, giunzioni e rete no', { skip: !su }, () => {
  const base = cartellaDiProva('sportello-sopra-');
  const giunzione = path.join(base, 'giunzione');
  fs.mkdirSync(path.join(base, 'vera', 'chiavi'), { recursive: true });
  fs.symlinkSync(path.join(base, 'vera'), giunzione, 'junction');
  const [temporanea, buona, assente, collegata, rete, relativa] = problemi([
    { cartella: path.join(base, 'vera', 'chiavi') },
    { cartella: path.join(process.env.ProgramFiles, 'Common Files') },
    { cartella: path.join(process.env.ProgramFiles, 'CartellaCheNonEsiste') },
    { cartella: path.join(giunzione, 'chiavi') },
    { cartella: ['', '', 'server-finto', 'cartella'].join('\\') },
    { cartella: 'cartella\\chiavi' },
  ]);
  assert.ok(temporanea.some(x => /il proprietario e'/.test(x)), temporanea.join('; '));
  for (const p of [buona, assente]) {
    assert.equal(p.length, 1, p.join('; '));
    assert.ok(p[0].startsWith(`${process.env.ProgramFiles}: fa ereditare la scrittura a `), p[0]);
  }
  assert.ok(collegata.some(x => /collegamento/.test(x)), collegata.join('; '));
  assert.match(rete.join(), /non e' un percorso completo/);
  assert.match(relativa.join(), /non e' un percorso completo/);
  fs.unlinkSync(giunzione);
  fs.rmSync(base, { recursive: true, force: true });
});
test('B1e regole «solo per i figli»: contano sulla cartella subito sopra, non più in alto', { skip: !su }, () => {
  const base = cartellaDiProva('sportello-sopra-');
  const cartella = path.join(base, 'radice', 'Programma');
  fs.mkdirSync(cartella, { recursive: true });
  const cattive = [`(A;OICIIO;0x1301bf;;;${UTENTE})`, '(A;OICIIO;GA;;;CO)', '(A;OICIIO;0x40;;;AU)'];
  const buone = ['(A;OICIIO;GXGR;;;BU)', '(A;OICIIO;GA;;;BA)(A;OICIIO;GA;;;SY)'];
  const r = problemi([
    ...cattive.map(x => ({ cartella, sddl: AMM + x })),
    ...buone.map(x => ({ cartella, sddl: AMM + x })),
    { cartella, sddl: AMM, dueSopra: AMM + cattive[0] },
    // Controprova: la cartella due più su viene davvero letta con i permessi scelti.
    { cartella, sddl: AMM, dueSopra: `${AMM}(A;;0x1301bf;;;${UTENTE})` },
  ]);
  for (const [i, x] of cattive.entries()) {
    assert.equal(r[i].length, 1, `${x}: ${r[i].join('; ')}`);
    assert.ok(r[i][0].startsWith(`${path.join(base, 'radice')}: fa ereditare la scrittura a `), r[i][0]);
  }
  assert.deepEqual(r.slice(3, 6), [[], [], []]);
  assert.equal(r[6].length, 1);
  assert.ok(r[6][0].startsWith(`${base}: puo' modificarla `), r[6][0]);
  fs.rmSync(base, { recursive: true, force: true });
});
test('B1c Crea e Completa: se la cartella sopra è di un utente si fermano senza toccare niente', { skip: !su }, () => {
  const b = banco();
  b.cambia({ sopra: SOPRA_CATTIVE.proprietario[0] });
  for (const fase of ['Crea', 'Completa']) {
    const r = b.lancia(fase);
    assert.ok(!r.ok);
    assert.match(r.testo, /si puo' sostituire da sopra/);
  }
  assert.match(b.lancia('Piano').testo, /PROBLEMA: .*il proprietario e'/);
  assert.deepEqual(b.stato().scritture, []);
  assert.deepEqual(b.file(), []);
  b.chiudi();
});
test('B1d l\'installatore si ferma se la radice sta sotto una cartella di un utente', { skip: !su }, () => {
  const base = cartellaDiProva('sportello-installa-');
  const commit = '0123456789abcdef0123456789abcdef01234567';
  const sorgente = path.join(base, `LL-Italia-${commit}`);
  for (const c of ['sportello/src', 'sportello/strumenti', 'sportello/azure']) fs.cpSync(path.join(QUI, '..', '..', c), path.join(sorgente, c), { recursive: true });
  const radice = path.join(base, 'radice');
  fs.mkdirSync(radice);
  icacls(radice, '/inheritance:r', '/grant:r', '*S-1-5-18:(OI)(CI)F', '/grant:r', '*S-1-5-32-544:(OI)(CI)F', '/grant:r', `${process.env.USERDOMAIN}\\${process.env.USERNAME}:(OI)(CI)RX`);
  const installa = `& ${q(path.join(sorgente, 'sportello', 'strumenti', 'InstallaSportello.ps1'))} -Commit ${commit} -PcSportello ${q(os.hostname())} -Radice ${q(radice)} -NomeAttivita SportelloFileInesistente -Fase`;
  const lancia = comando => { const r = spawnSync('pwsh', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', comando], { encoding: 'utf8' }); return { ok: r.status === 0, testo: `${r.stdout}${r.stderr}` }; };
  for (const fase of ['Piano', 'Programma']) {
    const vera = lancia(`${installa} ${fase}`);
    assert.ok(!vera.ok);
    assert.match(vera.testo, /si potrebbe sostituire/);
  }
  assert.deepEqual(fs.readdirSync(radice), []);
  const buona = lancia(`$global:CartellaFinta=${q(path.join(radice, 'Programma'))}; $global:SopraFinta=''; . ${q(path.join(QUI, 'acl-finta.ps1'))}; ${installa} Piano`);
  assert.ok(buona.ok, buona.testo);
  assert.match(buona.testo, /PIANO \(nessuna modifica fatta\)/);
  icacls(radice, '/reset');
  fs.rmSync(base, { recursive: true, force: true });
});

// --- m2 -----------------------------------------------------------------------------------
test('m2 il servizio rifiuta il primo collegamento: il programma resta vivo e il secondo riesce', async () => {
  const relay = await creaRelayFinto({ ascoltiRifiutati: 1 });
  // In un processo separato: il difetto era che il programma usciva, e qui il relay finto
  // terrebbe vivo il processo del collaudo.
  const codice = `
    import { avviaAscolto } from ${JSON.stringify(pathToFileURL(path.join(QUI, '..', 'src', 'relay.js')).href)};
    avviaAscolto({
      host: ${JSON.stringify(relay.host)}, schema: 'ws', connessione: ${JSON.stringify(relay.connessione)}, regola: 'ascolta', chiave: 'chiave-finta', attese: [0.05, 0.1],
      gestisci: async () => ({ stato: 200, corpo: {} }),
      evento: (nome, d) => { console.log(nome, d.stato || ''); if (nome === 'connesso') process.exit(7); },
    });`;
  const figlio = spawn(process.execPath, ['--input-type=module', '-e', codice]);
  let testo = '';
  figlio.stdout.on('data', d => { testo += d; });
  figlio.stderr.on('data', d => { testo += d; });
  const orologio = setTimeout(() => figlio.kill(), 15000);
  const uscita = await new Promise(r => figlio.on('close', r));
  clearTimeout(orologio);
  await relay.chiudi();
  assert.equal(uscita, 7, `uscito senza collegarsi: ${testo}`);
  assert.match(testo, /rifiutato_dal_servizio 503[\s\S]*caduto[\s\S]*connesso/);
  assert.equal(relay.stato.ascoltiRifiutati, 1);
  assert.equal(relay.stato.connessioniAscolto, 1);
});

// --- m3 -----------------------------------------------------------------------------------
test('m3a Spegni: accesso mancante, altro errore di az o gruppo sbagliato non sono «niente da spegnere»', { skip: !su }, () => {
  const b = banco();
  for (const [guasto, frase] of [[{ senzaAccesso: true }, /az login/], [{ guastoSpazio: true }, /Non so se la risorsa esiste/], [{ gruppoManca: true }, /Non so se il relay e' acceso/]]) {
    b.cambia({ spazio: true, senzaAccesso: false, guastoSpazio: false, gruppoManca: false, ...guasto });
    const r = b.lancia('Spegni', { conferma: 'spazio-finto' });
    assert.ok(!r.ok, r.testo);
    assert.match(r.testo, frase);
    assert.ok(!/niente da spegnere/.test(r.testo));
    assert.equal(b.stato().spazio, true);
    assert.deepEqual(b.stato().scritture, []);
  }
  b.chiudi();
});
test('m3b Spegni: se lo spazio non c\'è lo dice; se c\'è vuole la conferma, poi lo elimina', { skip: !su }, () => {
  const b = banco();
  const assente = b.lancia('Spegni');
  assert.ok(assente.ok, assente.testo);
  assert.match(assente.testo, /niente da spegnere/);
  b.cambia({ spazio: true });
  const senza = b.lancia('Spegni');
  assert.ok(!senza.ok);
  assert.match(senza.testo, /-ConfermaNome spazio-finto/);
  assert.deepEqual(b.stato().scritture, []);
  const con = b.lancia('Spegni', { conferma: 'spazio-finto' });
  assert.ok(con.ok, con.testo);
  assert.deepEqual(b.stato().scritture, ['spazio eliminato']);
  b.chiudi();
});

// --- m4 -----------------------------------------------------------------------------------
test('m4 senza -AccountServizio Crea e Completa si fermano; lo script non ha un nome predefinito', { skip: !su }, () => {
  const b = banco();
  for (const fase of ['Crea', 'Completa']) {
    const r = b.lancia(fase, { account: '' });
    assert.ok(!r.ok);
    assert.match(r.testo, /Manca -AccountServizio/);
  }
  assert.deepEqual(b.stato().scritture, []);
  for (const f of ['../azure/CreaSportelloAzure.ps1', '../strumenti/InstallaSportello.ps1']) assert.match(fs.readFileSync(path.join(QUI, f), 'utf8'), /\[string\] \$AccountServizio = '',/);
  b.chiudi();
});
