// Il registro di ogni richiesta: un file per giorno nella cartella dei
// registri (l'unica che lo sportello può scrivere), una riga JSON per
// richiesta, anche per quelle rifiutate. Mai il contenuto dei file.
// Se la riga non si può scrivere la richiesta non si serve: senza traccia non
// si apre niente.
import fs from 'node:fs/promises';
import path from 'node:path';

const due = n => String(n).padStart(2, '0');
export const giornoDi = d => `${d.getFullYear()}${due(d.getMonth() + 1)}${due(d.getDate())}`;
export const nomeRegistro = d => `SportelloRegistro${giornoDi(d)}.log`;

// Ora locale con scarto, letta dall'orologio del PC.
export function oraLocaleIso(d) {
  const s = -d.getTimezoneOffset();
  const segno = s >= 0 ? '+' : '-';
  const a = Math.abs(s);
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}T${due(d.getHours())}:${due(d.getMinutes())}:${due(d.getSeconds())}${segno}${due(Math.floor(a / 60))}:${due(a % 60)}`;
}

const pulito = (v, max = 200) => String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').slice(0, max);

export function creaRegistro({ cartella, ora = () => new Date() }) {
  let creata = false;
  return {
    async scrivi({ impronta = '', tipo = '', conteggio = '', file = '', byte = 0, esito, motivo = '' }) {
      const d = ora();
      if (!creata) {
        await fs.mkdir(cartella, { recursive: true });
        creata = true;
      }
      const riga = JSON.stringify({
        ora: oraLocaleIso(d), impronta: pulito(impronta, 60), tipo: pulito(tipo, 20), conteggio: pulito(conteggio, 255), file: pulito(file, 200), byte: Number(byte) || 0, esito: pulito(esito, 40), motivo: pulito(motivo, 80),
      });
      await fs.appendFile(path.join(cartella, nomeRegistro(d)), `${riga}\n`, 'utf8');
    },
  };
}
