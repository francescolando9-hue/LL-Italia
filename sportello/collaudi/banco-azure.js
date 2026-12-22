// Il banco dei collaudi di CreaSportelloAzure.ps1: una cartella delle chiavi protetta e lo stato
// di un Azure finto (az-finto.ps1). Le cartelle sopra le simula acl-finta.ps1.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const QUI = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(QUI, '..', 'azure', 'CreaSportelloAzure.ps1');
export const io = `${process.env.USERDOMAIN}\\${process.env.USERNAME}`;
export const icacls = (...a) => execFileSync('icacls', a, { encoding: 'utf8' });
// Windows PowerShell 5.1 lanciato da PowerShell 7 ne eredita la cartella dei moduli e non
// carica più i suoi (Get-Acl): senza la variabile usa quella giusta, da ovunque si lanci.
export const ambienteShell = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== 'psmodulepath'));
export const cartellaDiProva = nome => fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), nome)));

export function banco() {
  const base = cartellaDiProva('sportello-azure-');
  const chiavi = path.join(base, 'chiavi');
  const stato = path.join(base, 'stato.json');
  fs.mkdirSync(chiavi);
  icacls(chiavi, '/inheritance:r', '/grant:r', `${io}:(OI)(CI)F`, '/grant:r', '*S-1-5-18:(OI)(CI)F', '/grant:r', '*S-1-5-32-544:(OI)(CI)F');
  const leggiStato = () => JSON.parse(fs.readFileSync(stato, 'utf8').replace(/^\uFEFF/, ''));
  const scriviStato = s => fs.writeFileSync(stato, JSON.stringify(s));
  scriviStato({
    spazio: false, connessione: false, regole: [], impostazioni: { GIA_PRESENTE: 'valore' }, scritture: [], guastaImpostazioni: false, fileAllaScrittura: -1, formato: '', sopra: '', senzaAccesso: false, guastoSpazio: false, gruppoManca: false,
  });
  return {
    chiavi,
    stato: leggiStato,
    cambia: c => scriviStato({ ...leggiStato(), scritture: [], ...c }),
    file: () => fs.readdirSync(chiavi).sort(),
    chiave: n => fs.readFileSync(path.join(chiavi, n), 'utf8'),
    lancia(fase, { pc = os.hostname(), cartella = chiavi, shell = 'pwsh', account = 'conto.finto$', conferma = '' } = {}) {
      const r = spawnSync(shell, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(QUI, 'az-finto.ps1'), SCRIPT, stato, cartella, fase, pc, account, conferma], { encoding: 'utf8', env: ambienteShell() });
      return { ok: r.status === 0, testo: `${r.stdout}${r.stderr}` };
    },
    chiudi: () => fs.rmSync(base, { recursive: true, force: true }),
  };
}
