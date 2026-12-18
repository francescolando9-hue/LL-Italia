// Uno zip minimo (voci «stored», senza compressione) coi nomi delle voci
// scritti COSÌ COME SONO, barre rovesciate comprese: serve ai collaudi degli
// script del pacchetto (dalla 0.70.0), perché `Compress-Archive` e `zip` non
// scrivono mai una voce con `\` e il guasto da riconoscere va costruito a mano.
import zlib from 'node:zlib';

// voci: [{ nome, contenuto (stringa o Buffer) }] → Buffer dello zip.
export function zipFinto(voci) {
  const locali = [];
  const centrali = [];
  let posizione = 0;
  for (const v of voci) {
    const nome = Buffer.from(v.nome, 'utf8');
    const dati = Buffer.isBuffer(v.contenuto) ? v.contenuto : Buffer.from(String(v.contenuto || ''), 'utf8');
    const crc = zlib.crc32(dati);
    const locale = Buffer.alloc(30);
    locale.writeUInt32LE(0x04034b50, 0);
    locale.writeUInt16LE(20, 4);
    locale.writeUInt16LE(0x0800, 6); // nomi in UTF-8
    locale.writeUInt16LE(0, 8);
    locale.writeUInt16LE(0, 10);
    locale.writeUInt16LE(0x21, 12);
    locale.writeUInt32LE(crc, 14);
    locale.writeUInt32LE(dati.length, 18);
    locale.writeUInt32LE(dati.length, 22);
    locale.writeUInt16LE(nome.length, 26);
    locale.writeUInt16LE(0, 28);
    const centrale = Buffer.alloc(46);
    centrale.writeUInt32LE(0x02014b50, 0);
    centrale.writeUInt16LE(20, 4);
    centrale.writeUInt16LE(20, 6);
    centrale.writeUInt16LE(0x0800, 8);
    centrale.writeUInt16LE(0, 10);
    centrale.writeUInt16LE(0, 12);
    centrale.writeUInt16LE(0x21, 14);
    centrale.writeUInt32LE(crc, 16);
    centrale.writeUInt32LE(dati.length, 20);
    centrale.writeUInt32LE(dati.length, 24);
    centrale.writeUInt16LE(nome.length, 28);
    centrale.writeUInt32LE(posizione, 42);
    locali.push(locale, nome, dati);
    centrali.push(centrale, nome);
    posizione += locale.length + nome.length + dati.length;
  }
  const cd = Buffer.concat(centrali);
  const fine = Buffer.alloc(22);
  fine.writeUInt32LE(0x06054b50, 0);
  fine.writeUInt16LE(voci.length, 8);
  fine.writeUInt16LE(voci.length, 10);
  fine.writeUInt32LE(cd.length, 12);
  fine.writeUInt32LE(posizione, 16);
  return Buffer.concat([...locali, cd, fine]);
}
