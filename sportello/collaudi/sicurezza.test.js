// Collaudi della rilettura di sicurezza (20/12/2026): B1 (un nome solo per i file
// delle chiavi), B2 (lo script controlla i permessi PRIMA di scrivere), B3 (il file
// di fermo ferma anche se non si vede), M1 (sigillo di ritorno).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { creaAlbero, avviaTutto, CHIAVE_CONTEGGIO } from './aiuto.js';
import { ambienteShell } from './banco-azure.js';
import { NOMI_CHIAVI, leggiConfigurazione } from '../src/configurazione.js';
import { firmaRitorno } from '../src/sigillo.js';

const QUI = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(QUI, '..', 'azure', 'CreaSportelloAzure.ps1');
const testoScript = fs.readFileSync(SCRIPT, 'utf8');

// --- B1 -------------------------------------------------------------------------
test('B1 i nomi dei file delle chiavi sono gli stessi nel programma e nello script', () => {
  const ascolta = /\$NomeFileAscolta = '([^']+)'/.exec(testoScript);
  const sigillo = /\$NomeFileSigillo = '([^']+)'/.exec(testoScript);
  assert.ok(ascolta && sigillo, 'lo script dichiara i due nomi');
  assert.equal(ascolta[1], NOMI_CHIAVI.ascolta);
  assert.equal(sigillo[1], NOMI_CHIAVI.sigillo);
  assert.equal(NOMI_CHIAVI.ascolta, 'RelayAscolta.chiave');
  assert.equal(NOMI_CHIAVI.sigillo, 'Sigillo.chiave');
});
test('B2 la chiave «chiedi» non finisce in nessun file del PC: lo script non ha un file per lei', () => {
  assert.ok(!/RelayChiedi\.chiave/.test(testoScript));
  assert.ok(!/Write-Segreto[^\n]*[Cc]hiedi/.test(testoScript));
  // va direttamente nelle impostazioni della funzione
  assert.ok(/SPORTELLO_RELAY_CHIAVE = \[string\] \$kChiedi\.primaryKey/.test(testoScript));
});
test('B2 lo script è solo ASCII e il parser di PowerShell dà 0 errori', { skip: process.platform !== 'win32' }, () => {
  assert.ok(!/[^\x00-\x7F]/.test(testoScript), 'solo ASCII');
  const comando = `$e=$null;$t=$null;[void][System.Management.Automation.Language.Parser]::ParseFile('${SCRIPT.replace(/'/g, "''")}',[ref]$t,[ref]$e);$e.Count`;
  const fuori = execFileSync('powershell', ['-NoProfile', '-Command', comando], { encoding: 'utf8' }).trim();
  assert.equal(fuori, '0');
});

// --- B2: il controllo dei permessi, eseguito davvero ----------------------------------
function proviPermessi(cartella, preparazione) {
  // Estrae dallo script le sole due funzioni dei permessi e le esegue su una cartella.
  const prova = path.join(path.dirname(cartella), `prova-${crypto.randomBytes(4).toString('hex')}.ps1`);
  fs.writeFileSync(prova, `
$ErrorActionPreference = 'Stop'
$t = $null; $e = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile('${SCRIPT.replace(/'/g, "''")}', [ref]$t, [ref]$e)
$funzioni = $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and ($n.Name -eq 'Get-ProblemiPermessi' -or $n.Name -eq 'Get-IdentitaConsentite') }, $true)
foreach ($f in $funzioni) { Invoke-Expression $f.Extent.Text }
${preparazione}
$p = @(Get-ProblemiPermessi -Cartella '${cartella.replace(/'/g, "''")}' -Consentite (Get-IdentitaConsentite -Servizio 'conto.finto$'))
$p -join '|'
`);
  return execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', prova], { encoding: 'utf8', env: ambienteShell() }).trim();
}
const su = process.platform === 'win32';
test('B2 cartella con ereditarietà attiva: il controllo trova il problema', { skip: !su }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sportello-acl-'));
  const c = path.join(dir, 'chiavi');
  fs.mkdirSync(c);
  const fuori = proviPermessi(c, '');
  assert.match(fuori, /ereditarieta/);
  fs.rmSync(dir, { recursive: true, force: true });
});
test('B2 cartella protetta (ereditarietà tolta, solo chi lancia e gli amministratori): nessun problema; con «Everyone» in più, il problema c\'è', { skip: !su }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sportello-acl-'));
  const c = path.join(dir, 'chiavi');
  fs.mkdirSync(c);
  const io = `${process.env.USERDOMAIN}\\${process.env.USERNAME}`;
  // Senza /T: la cartella sola (lezione 120/121 di ll-microsoft).
  execFileSync('icacls', [c, '/inheritance:r', '/grant:r', `${io}:(OI)(CI)F`, '/grant:r', '*S-1-5-18:(OI)(CI)F', '/grant:r', '*S-1-5-32-544:(OI)(CI)F'], { encoding: 'utf8' });
  assert.equal(proviPermessi(c, ''), '', 'cartella protetta: nessun problema');
  execFileSync('icacls', [c, '/grant', '*S-1-1-0:(OI)(CI)R'], { encoding: 'utf8' });
  assert.match(proviPermessi(c, ''), /non consentita/);
  fs.rmSync(dir, { recursive: true, force: true });
});

// --- B3 -------------------------------------------------------------------------
let albero;
let banco;
before(async () => {
  albero = creaAlbero();
  banco = await avviaTutto(albero);
});
after(async () => {
  await banco.chiudi();
  fs.rmSync(albero.base, { recursive: true, force: true });
});
test('B3 il file di fermo che non si può vedere ferma lo sportello (ogni errore tranne ENOENT vale «fermo»)', async () => {
  const sportello = banco.prova.sportello;
  const corpo = banco.prova.corpo({ tipo: 'pdf', riferimento: 'Archivio/Commessa1/Fornitori/Alfa/SL/Sal01.pdf' });
  // Il file non c'è, la cartella sì: non fermo.
  const buona = await sportello.gestisci({ metodo: 'POST', corpoTesto: JSON.stringify(corpo) });
  assert.equal(buona.stato, 200);
  // Un percorso del fermo che non si può nemmeno interrogare (scritto male: su Windows
  // un errore diverso da ENOENT; i permessi negati e la condivisione irraggiungibile
  // seguono la stessa via): fermo.
  const { creaSportello } = await import('../src/servi.js');
  const cieco = creaSportello({
    configurazione: { ...banco.prova.configurazione, fileDiFermo: `${path.join(albero.base, 'FERMO')}\0sbagliato` },
    verifica: () => ({ esito: 'ok' }),
    registro: banco.prova.registro,
    chiaveSigillo: banco.prova.chiaveSigillo,
  });
  const r = await cieco.gestisci({ metodo: 'POST', corpoTesto: JSON.stringify(banco.prova.corpo({ tipo: 'pdf', riferimento: 'Archivio/Commessa1/Fornitori/Alfa/SL/Sal01.pdf' })) });
  assert.equal(r.stato, 503);
  assert.equal(r.corpo.esito, 'sportello_fermato');
});
test('B3 all\'avvio la cartella del file di fermo deve essere leggibile, se no lo sportello non parte', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sportello-conf-'));
  const chiavi = path.join(dir, 'chiavi');
  fs.mkdirSync(chiavi);
  fs.writeFileSync(path.join(chiavi, NOMI_CHIAVI.sigillo), crypto.randomBytes(32).toString('base64url'));
  fs.writeFileSync(path.join(chiavi, NOMI_CHIAVI.ascolta), crypto.randomBytes(32).toString('base64'));
  const base = {
    spazioRelay: 'spazio-finto-di-prova', connessione: 'sportello-finto', regolaAscolta: 'ascolta', radice: dir, cartelleAmmesse: ['A/B/*/SL'], cartellaRegistri: path.join(dir, 'reg'), cartellaChiavi: chiavi,
  };
  const scrivi = fermo => { const f = path.join(dir, 'c.json'); fs.writeFileSync(f, JSON.stringify({ ...base, fileDiFermo: fermo })); return f; };
  assert.ok(leggiConfigurazione(scrivi(path.join(dir, 'FERMO'))), 'cartella leggibile: parte');
  assert.throws(() => leggiConfigurazione(scrivi(path.join(dir, 'non-esiste', 'FERMO'))), /fermo/);
  const unFile = path.join(dir, 'unfile');
  fs.writeFileSync(unFile, 'x');
  assert.throws(() => leggiConfigurazione(scrivi(path.join(unFile, 'FERMO'))), /fermo/);
  fs.rmSync(dir, { recursive: true, force: true });
});

// --- M1: il PC firma la risposta ----------------------------------------------------
test('M1 ogni risposta buona porta il sigillo di ritorno, che regge solo con quei byte, quel tipo e quel nonce', async () => {
  const corpo = banco.prova.corpo({ tipo: 'pdf', riferimento: 'Archivio/Commessa1/Fornitori/Alfa/SL/Sal01.pdf' });
  const r = await banco.relay.chiedi(corpo);
  assert.equal(r.stato, 200);
  assert.ok(r.sigillo, 'intestazione del sigillo presente');
  assert.equal(r.sigillo, firmaRitorno(banco.prova.chiaveSigillo, { nonce: corpo.nonce, byte: r.corpo, tipo: r.tipo }));
  assert.notEqual(r.sigillo, firmaRitorno(banco.prova.chiaveSigillo, { nonce: 'un-altro-nonce-0000000', byte: r.corpo, tipo: r.tipo }));
  assert.notEqual(r.sigillo, firmaRitorno(banco.prova.chiaveSigillo, { nonce: corpo.nonce, byte: Buffer.concat([r.corpo, Buffer.from('x')]), tipo: r.tipo }));
  assert.notEqual(r.sigillo, firmaRitorno(crypto.randomBytes(32), { nonce: corpo.nonce, byte: r.corpo, tipo: r.tipo }));
  // un rifiuto non porta byte e non porta sigillo
  const no = await banco.relay.chiedi(banco.prova.corpo({ tipo: 'pdf', chiave: CHIAVE_CONTEGGIO, riferimento: 'Archivio/Commessa1/Altro/SL/Fuori.pdf' }));
  assert.equal(no.stato, 403);
  assert.ok(!no.sigillo);
});
