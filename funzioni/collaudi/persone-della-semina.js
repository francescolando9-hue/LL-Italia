// Le persone con cui si seminava la tabella `Persone` vuota fino alla 0.63.x
// (dalla 0.57.0, specifica identità §7). SOLO PER I COLLAUDI.
//
// Dalla 0.64.0 (consegna 0.64.0, parte B, punto 3: pulizia della semina) il
// server non semina più nessuno: la tabella in esercizio è piena dal 07/12/2026
// e una tabella vuota parte senza persone, con chi amministra dalla scorta
// (STATO_FATTURE_AMMINISTRATORI) che le aggiunge dal gestionale. Gli elenchi
// NOMI_DI_OGGI, APRONO_ALLA_SEMINA e COORDINANO_ALLA_SEMINA, e l'amministra
// dato per nome, non stanno più in funzioni/src/identita.js: restano qui, come
// dato dei collaudi che li usavano, passati a creaIdentita con
// `personeIniziali`.
import { MODULI } from '../src/identita.js';
import { SENZA_TODO } from '../src/todo.js';

const COME_OGGI = ['bolle', 'foto', 'segnalazioni'];
const NOMI = [
  'Alessio Ferrara', 'Andrea Gondos', 'Domenico Caminiti', 'Emanuele Zaccaro', 'Enzo Santovito', 'Florin Zaharia',
  'Francesco Lando', 'Giovanni Lippolis', 'Maurizio Lando', 'Paolo Sanzarello', 'Riccardo Zaccaro', 'Roberto Borinschi',
  'Rosario Incarbone',
];
const APRONO = [
  'Andrea Gondos', 'Domenico Caminiti', 'Enzo Santovito', 'Florin Zaharia', 'Francesco Lando', 'Paolo Sanzarello',
  'Roberto Borinschi', 'Rosario Incarbone',
];
const COORDINANO = ['Francesco Lando', 'Paolo Sanzarello'];
const ruoli = nome => [
  'firma', 'riceve',
  ...(APRONO.includes(nome) ? ['apre'] : []),
  ...(COORDINANO.includes(nome) ? ['coordina'] : []),
  ...(SENZA_TODO.includes(nome) ? [] : ['todo']),
  ...(nome === 'Francesco Lando' ? ['amministra'] : []),
];
export const PERSONE_DELLA_SEMINA = [
  ...NOMI.map(nome => ({
    nome, ufficio: '', tipo: 'persona',
    moduli: nome === 'Francesco Lando' ? [...MODULI] : [...COME_OGGI],
    ruoli: ruoli(nome),
  })),
  { nome: 'Roberta', ufficio: 'Contabilità', tipo: 'persona', moduli: ['bolle', 'segnalazioni', 'stato-fatture'], ruoli: ['firma', 'apre', 'riceve', 'todo'] },
  { nome: 'Alessia', ufficio: 'Segreteria', tipo: 'persona', moduli: ['bolle', 'segnalazioni', 'stato-fatture'], ruoli: ['firma', 'apre', 'riceve', 'todo'] },
  { nome: 'Riunione', ufficio: '', tipo: 'servizio', moduli: [...COME_OGGI], ruoli: ['apre', 'riceve'] },
  { nome: 'Telefono aziendale', ufficio: '', tipo: 'servizio', moduli: ['bolle'], ruoli: ['firma'] },
];
