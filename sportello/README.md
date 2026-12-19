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

Servono, **dopo l'ok di Francesco Lando**, questi passi sul PC (non si fanno da qui):

1. **Node 24.19.0 portatile** in una cartella fissa (versione fissata in `package.json`),
   poi `npm ci --omit=dev` dentro `sportello/` (dipendenza unica: `ws` 8.23.4).
2. Una **cartella delle chiavi** fuori dal repository, leggibile solo dall'account
   del servizio e dagli amministratori (non dagli altri utenti del PC), con due file
   di testo: la chiave del sigillo e la chiave «ascolta» del relay. Vengono scritte
   dallo script `azure/CreaSportelloAzure.ps1` o a mano; **non passano da chat né da file del repository**.
3. Un **file di configurazione** fuori dal repository, sul modello di
   `configurazione.esempio.json` (segnaposto finti): radice, cartelle ammesse per
   tipo, cartella dei registri, file di fermo, spazio e nome della connessione del relay.
   Le cartelle ammesse non si scrivono nel repository, che è pubblico.
4. Un **account gestito** (gMSA) con **sola lettura** sulle cartelle ammesse e
   **modifica solo** sulla cartella dei registri.
5. Un'**attività pianificata** all'avvio del PC con quell'account, senza limite di
   durata (`ExecutionTimeLimit` a zero: il valore predefinito la fermerebbe dopo 3 giorni)
   e con riavvio automatico in caso di arresto. Comando: `node src/avvio.js --configurazione <file>`.
6. Verifica della rete: il PC raggiunge in uscita `*.servicebus.windows.net` sulla 443.

## Come si ferma

In ordine, dal più rapido:

1. **File di fermo**: creane uno nel percorso scritto in configurazione; il programma
   lo vede alla richiesta successiva e rifiuta tutto (cancellalo per riprendere).
2. **Spegnere l'azione**: nelle impostazioni delle funzioni `SPORTELLO_ATTIVO` diverso da `si`.
   L'app smette di mostrare i pulsanti; la funzione risponde «sportello non attivo».
3. **Chiudere il relay**: rigenerare o togliere la chiave «ascolta» in Azure.
4. **Fermare l'attività** sul PC (`Disable-ScheduledTask`).
5. Costo: il relay costa finché esiste (vedi `azure/CreaSportelloAzure.ps1`); per smettere di pagare si elimina la risorsa, con l'ok di Francesco.

## Cosa non è provato

Il protocollo del relay è scritto dalla documentazione Microsoft e provato **solo contro il
relay finto**. Prima dell'uso vero vanno rilette contro il servizio vero: il formato della
firma d'accesso (`sr=`), il limite di dimensione dei messaggi sul canale di controllo, il
passaggio dei file grandi sul canale d'incontro. Si fa con una prova breve a sportello
isolato (un file di prova), prima di accendere `SPORTELLO_ATTIVO`.
