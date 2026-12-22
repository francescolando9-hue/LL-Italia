# Lo sportello dei file

Un programma piccolo che gira su un PC sempre acceso della sede e fa aprire
dall'app (solo a chi è abilitato dal server) alcuni file di un archivio interno,
**senza copie su SharePoint**. Prima i file dei SAL: la bozza, il conteggio, il PDF.

```
telefono / PC ──(firma del dispositivo)──▶ funzione `sal`, azione `documento`
                                              │  controlla chi è, il tipo, il conteggio;
                                              │  toglie la lettera d'unità al percorso;
                                              │  sigilla (HMAC) tipo, chiave, riferimento, istante, nonce
                                              ▼
                                   relay di Azure (Hybrid Connections)
                                              ▲  il PC apre lui il collegamento, in uscita (443)
                                              │
                                   questo programma (account in sola lettura)
```

Nessuna porta in ingresso. Il PC non legge SharePoint e non scrive niente
sull'archivio: legge un file, lo rimanda, scrive una riga nel suo registro.

## Cosa fa e cosa non fa

* Risponde solo a richieste con un **sigillo** valido (finestra di 2 minuti, ogni
  `nonce` una volta sola) e di tipo **ammesso** (`bozza`, `pdf`, `conteggio`).
* Il **riferimento** al file arriva dalla funzione, dentro la parte sigillata, ed è
  relativo alla radice; il telefono manda solo tipo e chiave. Il programma lo tratta
  comunque come non fidato: lo normalizza, lo risolve, **ricontrolla** il percorso
  vero (`realpath`) contro la radice, rifiuta `..`, nomi riservati di Windows,
  collegamenti (symlink, giunzioni) che portano fuori, cartelle escluse, estensioni
  non previste per quel tipo, file oltre **8 MiB**, contenuto che non corrisponde
  all'estensione (`%PDF-`, `PK`).
* **Sola lettura.** Un solo posto in cui scrive: il registro.
* A ogni richiesta rilegge il **file di fermo**: se c'è, rifiuta tutto.
* Un **registro per giorno**, una riga per richiesta: istante, tipo, chiave, esito,
  nome del file (mai il percorso). Se non riesce a scrivere il registro, non risponde.

## Come si prova (senza Azure)

```
cd sportello
npm ci
npm test
```

Il collaudo gira contro un **relay finto** in locale (`collaudi/relay-finto.js`,
scritto dalla pagina Microsoft del protocollo) e un albero di cartelle temporaneo:
richieste buone e cattive, collegamenti che escono, limiti, registro, riconnessione.

## Come si installa sul PC sempre acceso (non lo fa il repository)

Tutto si lancia **dal PC dove starà lo sportello**, dopo l'ok di Francesco Lando: le chiavi nascono
lì e non passano mai da un PC all'altro. Ordine:

1. Un **account gestito** (gMSA) con **sola lettura** sulle cartelle ammesse e **modifica solo** sulla
   cartella dei registri. Le cartelle SOPRA quelle ammesse possono restargli negate: il programma le
   attraversa senza leggerle (vedi «L'account vede solo le cartelle ammesse»).
2. La **cartella dello sportello** sotto `C:\Program Files`, non sotto una cartella creata da un utente: il
   proprietario di una cartella sopra può rinominare quella protetta e metterne un'altra al suo posto, con un suo
   programma che partirebbe con l'account del servizio. I due script controllano proprietario e permessi di ogni
   cartella fino alla radice del disco (`strumenti/CartelleSopra.ps1`) e si fermano se non sono solo di SYSTEM,
   amministratori o TrustedInstaller. Lì dentro, una **cartella delle chiavi**, fuori dal repository, con l'ereditarietà dei permessi
   disattivata e leggibile solo dall'account del servizio, da SYSTEM, dagli amministratori e da chi
   lancia lo script (non dagli altri utenti del PC, nemmeno da chi lavora con Claude). Ci finiscono **due
   file** dai nomi fissi: `RelayAscolta.chiave` e `Sigillo.chiave`. La chiave «chiedi» non ha nessun file.
3. `strumenti/InstallaSportello.ps1`, fase `Piano` e poi `Programma`: copia i soli file che servono in una
   cartella protetta, con Node 24.19.0 portatile (impronta controllata) e `ws` 8.23.4. Il programma gira
   da quella copia, non da una cartella di lavoro scrivibile da altri.
4. Un **file di configurazione** fuori dal repository, sul modello di `configurazione.esempio.json`.
   Le cartelle ammesse non si scrivono nel repository, che è pubblico. La radice va scritta nella forma
   vera (niente nomi corti, niente collegamenti).
5. `strumenti/prova-vista.mjs` lanciato con l'account gestito, **prima di Azure** (non vuole chiavi): legge i file veri
   di un elenco, almeno uno per ogni cartella ammessa della configurazione, controlla che le cartelle vietate siano
   negate da Windows e scrive l'esito nella cartella dei registri. Fra le vietate va messa anche una cartella
   subito sopra una ammessa.
6. `azure/CreaSportelloAzure.ps1`, fasi `Piano`, `Provider`, `Crea`, sempre con `-PcSportello <nome del PC>` e
   `-AccountServizio <account>` (il nome dell'account non sta nel repository):
   se il nome non è quello del PC su cui gira, o se la cartella delle chiavi è su un percorso di rete,
   `Crea` e `Completa` si fermano prima di toccare qualunque cosa (il `Piano` lo segnala; `Provider` non scrive chiavi).
   L'ordine dentro `Crea` è: relay, regole, **impostazioni della funzione**, rilettura, e **per ultimi i
   file delle chiavi**. Se le impostazioni falliscono, sul PC non resta nessuna chiave: si rilancia con
   `-Fase Completa`, che finisce il lavoro e si può ripetere (a lavoro finito non cambia niente).
   Ogni fase vuole `az` collegata: senza accesso si ferma. «Non esiste» lo dice solo quando lo dice Azure, così
   `Spegni` non scambia un accesso scaduto per un relay già spento.
7. `strumenti/ProvaRelay.ps1`: la **prova breve del relay vero**, con file inventati e un sigillo usa e getta.
   Sette passi; l'ultima riga dice `PROVA RIUSCITA: 7 su 7`. Il passo che conta di più è il primo file:
   verifica che il relay inoltri l'intestazione `X-Sportello-Sigillo`, senza la quale la funzione rifiuterebbe
   ogni risposta. Si fa a programma spento.
8. `InstallaSportello.ps1`, fase `Attivita`: attività pianificata con l'account gestito, all'avvio e ogni
   5 minuti se non è già in corso, senza limite di durata. Nasce **spenta**.

L'attività si accende dopo la prova del relay, e `SPORTELLO_ATTIVO` per ultimo. Gli script si lanciano con
`pwsh -NoProfile -ExecutionPolicy Bypass -File …`, che vale solo per quel lancio.

### L'account vede solo le cartelle ammesse

Il permesso si dà alle sole cartelle ammesse, non a quelle sopra. Allora il percorso vero della radice e lo
stato delle cartelle di passaggio non si possono leggere (`EPERM`/`EACCES`). Il programma:

* prende la radice com'è scritta nella configurazione;
* tollera il «negato» **solo** sulle cartelle di passaggio, mai sull'ultima cartella né sul file;
* continua a confrontare il percorso vero del file con radice e modelli: un collegamento che porta fuori
  resta rifiutato (collaudi P1–P3).

Quello che si perde: su una cartella di passaggio negata manca il secondo controllo (`lstat`). Se la giunzione è
stata creata *sul server* e la condivisione la risolve senza dirlo, anche il confronto del percorso vero può non
vederla: il file di un'altra cartella `SL`, leggibile dall'account, verrebbe servito. Servono il diritto di scrivere
nell'archivio e il permesso dell'account sulla destinazione; dalla sola richiesta non ci si arriva.

**Il dubbio aperto, da sciogliere per primo.** Su una condivisione di rete Windows può ricostruire il percorso vero
interrogando le cartelle una per una, e rispondere «negato» se l'account non legge anche una sola di quelle sopra (pagina
Microsoft di `GetFinalPathNameByHandle`). Allora ogni file finirebbe in `accesso_negato`: il programma si ferma dal lato
sicuro, ma non serve niente. I collaudi girano su disco locale e non lo vedono. Lo dice `prova-vista.mjs` alla riga
«percorso vero», prima di spendere un euro in Azure. Rimedio, se capita: dare all'account, sulle sole cartelle di
passaggio, il permesso di leggerne gli attributi, senza ereditarietà e senza elenco
(`icacls <cartella> /grant '<account>:(RA,S,X)'`): non vede né i nomi né i contenuti. Provato su disco locale, non
su SMB. È una scelta di Francesco.

## Come si ferma

In ordine, dal più rapido:

1. **File di fermo**: creane uno nel percorso scritto in configurazione; il programma
   lo vede alla richiesta successiva e rifiuta tutto (toglilo per riprendere). Conta come
   «fermo» anche un file che il programma non riesce a vedere (permesso negato, condivisione
   irraggiungibile, percorso sbagliato): solo «non c'è» vale «non fermo». All'avvio la cartella
   del fermo deve essere leggibile, altrimenti il programma non parte.
2. **Spegnere l'azione**: nelle impostazioni delle funzioni `SPORTELLO_ATTIVO` diverso da `si`.
   L'app smette di mostrare i pulsanti; la funzione risponde «sportello non attivo».
3. **Chiudere il relay**: rigenerare o togliere la chiave «ascolta» in Azure.
4. **Fermare l'attività** sul PC (`Disable-ScheduledTask`).
5. Costo: Hybrid Connections si paga a ore **per ascoltatore** collegato (pagina dei prezzi letta il 20/12/2026; gli importi nella pagina letta erano oscurati), non per spazio dei nomi: con un ascoltatore sempre acceso circa 8,9 € al mese IVA esclusa, 5 GB al mese inclusi. A programma fermo non ci sono ascoltatori: costo atteso vicino a zero, da riscontrare sulla prima fattura. Per smettere del tutto si elimina la risorsa, con l'ok di Francesco.

## Cosa non è provato

Il protocollo del relay è scritto dalla documentazione Microsoft e provato **solo contro il
relay finto**. Contro il servizio vero restano da vedere: il formato della firma d'accesso (`sr=`), il
passaggio dei file grandi sul canale d'incontro, l'inoltro di `X-Sportello-Sigillo`. Li prova
`strumenti/ProvaRelay.ps1`, prima di accendere `SPORTELLO_ATTIVO`.

Altri punti non provati sul sistema vero:
- **Collegamenti sulla condivisione.** Il programma rifiuta i collegamenti simbolici e le giunzioni con il confronto
  del percorso vero e con `lstat` di ogni segmento. Una giunzione creata *sul server* può non vedersi dal client
  SMB, e un collegamento fisso (hard link) non si distingue. La serratura che conta è il permesso NTFS dell'account:
  nella prova va verificato che l'account non legga le cartelle sensibili e che i gruppi larghi (per esempio gli
  utenti autenticati e i computer del dominio, di cui un account gestito fa parte) non abbiano lettura su quelle cartelle.
- **La lettura con l'account gestito attraverso la condivisione di rete**: il caso delle cartelle sopra negate è
  provato su disco locale, non su SMB. Lo dice `prova-vista.mjs`.
- **Le impostazioni della funzione**: il formato di `--settings @file` è riscontrato su Azure CLI 2.94.1 eseguita
  contro un servizio finto (22/12/2026). Si passa un oggetto nome/valore: con l'elenco e `slotSetting` la CLI fa
  una scrittura in più, sulla configurazione degli slot. La scrittura sull'app vera non è provata.
- **Le chiavi della funzione** stanno in impostazioni in chiaro, leggibili da chi ha ruolo di collaboratore sulla
  funzione: è la prassi già in uso per le altre chiavi; Key Vault sarebbe più pulito.
- **La regola di gestione** (`RootManageSharedAccessKey`) che Azure crea nello spazio dei nomi: lo script la
  mostra nel Piano; se si può togliere è da provare.
