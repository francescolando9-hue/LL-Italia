# Sportello dei file — previsione del collaudo

Scritta il 19/12/2026 alle 16:29, **prima** di scrivere il codice, dalla tabella del §4 del disegno e dalle richieste cattive della consegna. Si confronta con i numeri veri nel ritorno. Un numero diverso si spiega prima di andare avanti.

Dati di prova: tutti inventati, in cartelle temporanee create dal collaudo. Niente percorsi, nomi o chiavi veri.

## A. Programma sullo sportello (richieste vere, attraverso un relay finto locale)

Il relay finto parla come il relay di Azure (control channel, `request`, rendezvous per le risposte sopra 64 kB). Non è Azure: prova il protocollo come scritto nella pagina Microsoft letta il 19/12/2026, non il servizio.

| # | Caso | Atteso |
|---|---|---|
| B1 | PDF piccolo, tipo `pdf` | 200, byte uguali (impronta) |
| B2 | Excel, tipo `bozza` | 200, byte uguali |
| B3 | Excel, tipo `conteggio` | 200, byte uguali |
| B4 | file di 100 kB (risposta su rendezvous) | 200, byte uguali |
| B5 | file di esattamente 8 MiB (rendezvous) | 200, byte uguali, sotto 3 s in locale |
| B6 | richiesta buona dopo aver tolto il file di fermo | 200 |
| C1 | chiave con formato non valido | 400 `richiesta_non_valida` |
| C2 | tipo non ammesso | 400 `tipo_non_ammesso` |
| C3 | riferimento con `..` | 403 `percorso_non_ammesso` |
| C4 | riferimento con lettera di unità | 403 `percorso_non_ammesso` |
| C5 | riferimento di rete (doppia barra) | 403 `percorso_non_ammesso` |
| C6 | riferimento con flusso alternativo (`:`) | 403 `percorso_non_ammesso` |
| C7 | nome riservato di Windows | 403 `percorso_non_ammesso` |
| C8 | cartella `Soci` | 403 `cartella_esclusa` |
| C9 | cartella `Amministrazione` | 403 `cartella_esclusa` |
| C10 | cartella `Configurazione` | 403 `cartella_esclusa` |
| C11 | cartella fuori dall'elenco | 403 `cartella_non_ammessa` |
| C12 | sottocartella dentro una SL | 403 `cartella_non_ammessa` |
| C13 | estensione `.docx` | 403 `estensione_non_ammessa` |
| C14 | estensione `.xlsm` | 403 `estensione_non_ammessa` |
| C15 | tipo `pdf` su un `.xlsx` | 403 `estensione_non_ammessa` |
| C16 | giunzione di cartella che porta fuori | 403 `collegamento_fuori` |
| C17 | collegamento a file che porta fuori | 403 `collegamento_fuori` (saltato e dichiarato se il sistema non lascia crearlo) |
| C18 | file mancante | 404 `file_non_trovato` |
| C19 | file di 8 MiB + 1 byte | 413 `file_troppo_grande` |
| C20 | `.pdf` che dentro non è un PDF | 422 `contenuto_non_valido` |
| C21 | sigillo mancante | 401 `sigillo_mancante` |
| C22 | sigillo sbagliato | 401 `sigillo_non_valido` |
| C23 | sigillo scaduto (10 minuti prima) | 401 `sigillo_scaduto` |
| C24 | stessa richiesta ripetuta (stesso nonce) | 401 `sigillo_ripetuto` |
| C25 | file di fermo presente | 503 `sportello_fermato` |
| C26 | corpo che non è JSON | 400 `richiesta_non_valida` |
| C27 | metodo GET | 405 |
| C28 | corpo oltre 8 kB | 400 `richiesta_non_valida` |

**Conti attesi:** 6 buone e 28 cattive = **34 richieste, 34 righe nel registro del giorno** (33 e 33 se C17 non si può creare), una per richiesta, anche per quelle rifiutate prima di leggere il corpo. Righe con esito `ok`: 6. Righe con motivo di rifiuto: 28. Nessun file scritto fuori dalla cartella dei registri. Nessuna scrittura sulle cartelle servite (confronto dell'elenco e delle date prima e dopo).

## B. Funzione `documento` (relay finto, liste finte, identità finta)

| # | Caso | Atteso | Chiamate al relay |
|---|---|---|---|
| F1 | persona abilitata, `bozza` | 200, byte uguali; la richiesta porta un sigillo valido e un riferimento senza lettera di unità | 1 |
| F2 | persona abilitata, `pdf` emesso (per chiave del conteggio, il più recente) | 200 | 1 |
| F3 | persona abilitata, `conteggio` | 200 | 1 |
| F4 | conteggio inesistente | 404 `conteggio_non_trovato` | 0 |
| F5 | tipo non ammesso | 400 `payload_incompleto` | 0 |
| F6 | persona del SAL ma non abilitata allo sportello | 403 `sportello_non_abilitato` | 0 |
| F7 | telefono non registrato | rifiuto dell'identità (403) | 0 |
| F8 | firma mancante | 400 `payload_incompleto` | 0 |
| F9 | codice di accesso sbagliato | 401 `token_non_valido` | 0 |
| F10 | interruttore spento | 503 `sportello_non_attivo` | 0 |
| F11 | relay risponde 502 (PC spento) | 503 `sportello_spento`, sotto 5 s | 1 |
| F12 | relay risponde 504 | 504 `sportello_scaduto` | 1 |
| F13 | il PC risponde `file_non_trovato` | 404 `file_non_trovato` | 1 |
| F14 | campo del file vuoto nella lista | 404 `documento_non_disponibile` | 0 |
| F15 | campo con percorso di rete, non su unità | 422 `percorso_non_ammesso` | 0 |
| F16 | il client manda un `riferimento` nei parametri | 400 `payload_incompleto` (campo `riferimento`) | 0 |
| F17 | il relay risponde con un tipo non ammesso | 502 `risposta_non_valida` | 1 |
| F18 | il relay risponde con più di 8 MiB | 413 `documento_troppo_grande` | 1 |

**Conti attesi:** 18 casi, **8 chiamate al relay** in tutto (F1–F3, F11–F13, F17, F18), 10 casi a zero chiamate. Scritture sulle liste: **0**. Richieste di rete dalla funzione: solo verso l'indirizzo del relay (0 verso SharePoint).

## C. Prove di pezzi (sigillo, configurazione, protocollo)

- Sigillo: 6 prove (valido, manomesso in un campo, istante passato, istante futuro, nonce ripetuto, confronto a tempo costante).
- Configurazione: 5 prove (chiavi mancanti, cartella ammessa che contiene un nome escluso, tetto fuori scala, file di esempio che si legge, valori del repository che non contengono percorsi veri).
- Protocollo del relay: 6 prove (ascolto, risposta piccola sul canale, risposta grande sul rendezvous, rinnovo del gettone, riconnessione dopo una caduta, indirizzo di rendezvous fuori dallo spazio rifiutato).

## D. Serie intera

- Funzioni: oggi **397 su 397** (misurato oggi, prima di scrivere). Attese: 397 + 18 + 11 = **426 su 426** circa; le funzioni esistenti non cambiano esito.
- Sportello: 34 + 17 = **51 su 51** (50 se C17 è saltato).
- App (`node collaudi/esegui.js`): la serie di oggi, tutta verde, più i casi del pulsante (visibile solo a chi è abilitato; per gli altri non c'è).
- `riservatezza`: verde, e nessun percorso vero nel repository.

## E. Ciò che questo collaudo non può misurare (resta da fare col relay vero, dopo l'ok di Francesco)

- Tempo dal tocco al PDF su 4G (previsto sotto 4 s) e 8 MB entro 20 s: richiedono rete e Azure veri.
- PC spento: 502 dal relay vero entro 5 s (in locale lo simulo, non lo misuro).
- Che la 443 in uscita dal PC 24/7 arrivi al relay, che l'account gestito veda la condivisione e attraversi le cartelle sopra le SL, che le sole SL siano leggibili e Clienti no.
- Copia temporanea del PDF su iPhone.

## F. Riallineamento a 0.72.4 e punti N1–N3 (previsione scritta il 22/12/2026, prima di lanciare)

Serie dello sportello prima di queste aggiunte: **60**. Aggiunte: 4 + 8 + 2 + 1 = **15**. Attesi: **75 su 75**.

Misura (22/12/2026): Node ne conta **76**, perché N1c–N1f stanno in un collaudo contenitore che conta anche sé stesso (errore mio di conto nella previsione, non un caso in più). Al primo lancio 2 rossi, i B2 di prima: lanciavano `powershell -File` senza dire il criterio di esecuzione e su un PC al valore predefinito di Windows gli script non partono; corretto nel collaudo. C17 (collegamento a file) saltato dove il sistema non lascia creare il collegamento.

**Account che legge la SL ma non le cartelle sopra** (è il caso vero: il permesso si dà alle sole SL). Misurato il 22/12/2026 sul codice di prima (`3da1467`), con i permessi tolti alle cartelle di passaggio: ogni richiesta finiva in `radice_non_raggiungibile`, quindi lo sportello non avrebbe aperto nessun file.

| # | Caso | Atteso |
|---|---|---|
| P1 | SL leggibile, radice e cartelle sopra negate | 200, byte uguali |
| P2 | come P1, ma la SL è una giunzione che porta fuori | 403 `collegamento_fuori` |
| P3 | come P1, ma il file è negato | 403 `accesso_negato` |
| P4 | registro e file di fermo sotto cartelle negate | riga scritta, non fermo |

**Script Azure con un `az` finto** (nessuna chiamata vera; il finto tiene lo stato in un file e conta le scritture)

| # | Caso | Atteso |
|---|---|---|
| N1a | Crea, tutto bene (PowerShell 7) | 5 creazioni o impostazioni (spazio, connessione, 2 regole, funzione); quando la funzione si imposta sul PC ci sono 0 chiavi; alla fine 2; il file per `az` è un oggetto nome/valore, senza `slotSetting`; nessuna chiave nell'uscita |
| N1b | lo stesso con Windows PowerShell 5.1 | uguale |
| N1c | `appsettings set` fallisce | si ferma, 0 file di chiave, la frase dice `-Fase Completa` |
| N1d | Completa dopo N1c | 1 sola scrittura (la funzione), 2 file, sigillo uguale nei due posti |
| N1e | Completa a lavoro finito | 0 scritture, file uguali |
| N1f | Completa con una chiave «ascolta» vecchia sul PC | si ferma, 0 scritture |
| N2a | nome del PC mancante o di un altro PC, in Crea e in Completa | si ferma, 0 scritture |
| N2b | cartella delle chiavi su un percorso di rete | si ferma, 0 scritture |

**Prova breve del relay** (`strumenti/prova-relay.mjs`) contro il relay finto

| # | Caso | Atteso |
|---|---|---|
| N3a | relay che inoltra tutto | 7 passi su 7 |
| N3b | relay che toglie `X-Sportello-Sigillo` | 4 su 7: cadono i tre file, e la riga dice «ASSENTE» |

**Aggiunte dopo la revisione del 22/12** (previsione: +2, da 76 a **78**; misura: 78, di cui 1 saltato, 0 rossi)

| # | Caso | Atteso |
|---|---|---|
| N1e | in più: un file temporaneo con chiavi rimasto da un lancio ucciso | si ferma e lo dice |
| N3c | cade la rete all'ultimo passo della prova del relay | 6 su 7, non riuscita |
| V | la prova di vista, lanciata come programma, senza chiavi | riuscita con la cartella vietata negata; non riuscita se è leggibile, se non esiste, se la configurazione è sbagliata; il file dell'esito si riscrive sempre |

**Script nuovi**: solo ASCII e 0 errori del parser (1 collaudo per `InstallaSportello.ps1` e `ProvaRelay.ps1`).

## G. Correzioni della rilettura del 22/12/2026 (previsione scritta prima del codice)

Serie prima di queste aggiunte: **78** (77 verdi, C17 saltato). Aggiunte: B1 4, m2 1, m3 2, m4 1 = **8**. Attesi: **86**, di cui 1 saltato e 0 rossi. Il caso V cambia forma e non aggiunge collaudi. Funzioni: m5 ne aggiunge 1, da 440 a **441**.

**B1, le cartelle sopra.** Il controllo sta in `strumenti/CartelleSopra.ps1` e lo usano i due script. Le cartelle temporanee sono di chi lancia i collaudi, quindi il controllo vero le rifiuta: è giusto, e lo script non ha nessuna opzione per saltarlo. Per provare il resto, `collaudi/acl-finta.ps1` mette davanti a `Get-Acl` una funzione che, per le sole cartelle sopra quella di prova, risponde con permessi scelti dal collaudo. Un caso gira senza la finta, su cartelle vere.

| # | Caso | Atteso |
|---|---|---|
| B1a | permessi scelti sulla cartella sopra: come `Program Files`; scrittura solo ereditabile | nessun problema |
| B1a | proprietario un utente; scrittura, sola cancellazione dei figli, cambio dei permessi o creazione di cartelle a chi non è amministratore | un problema ciascuno, col nome della cartella |
| B1b | senza finta: cartella temporanea; `C:\Program Files` | rifiutata per il proprietario; accettata |
| B1b | senza finta: giunzione fra le cartelle sopra; percorso di rete o relativo | rifiutati |
| B1c | Crea e Completa con la cartella sopra di un utente | si fermano, 0 scritture, 0 file di chiave |
| B1d | `InstallaSportello.ps1`: radice vera in una cartella temporanea; la stessa con la finta | si ferma; il Piano si legge |

**m2, m3, m4**

| # | Caso | Atteso |
|---|---|---|
| m2 | in un processo separato: primo collegamento rifiutato con 503, il secondo riesce | `rifiutato_dal_servizio`, `caduto`, `connesso`; 2 tentativi; prima della correzione il processo esce al primo |
| m3a | Spegni senza accesso ad Azure, con l'accesso ma un errore diverso da «non trovata», col gruppo che non esiste | si ferma ogni volta; mai «niente da spegnere» |
| m3b | Spegni con lo spazio che davvero non c'è (codice 3); con lo spazio che c'è | «niente da spegnere», esce bene; senza `-ConfermaNome` si ferma, con il nome lo elimina |
| m4 | Crea e Completa senza `-AccountServizio` | si fermano, 0 scritture; nello script nessun nome predefinito |

Codici di `az` misurati il 22/12/2026 su Azure CLI 2.94.1, in sola lettura: risorsa inesistente 3 (spazio del relay, funzione); accesso mancante 1; permesso negato 1.

**m5** (`funzioni/collaudi/sportello.test.js`): `id:`, `id: `, `id:+`, `id:refuso` non abilitano nessuno; `id` da solo abilita i tre tipi; `id:pdf+refuso` il solo PDF.

**m6**, la prova di vista con un elenco: riuscita solo se ogni file si legge, ogni cartella vietata è negata e ogni cartella ammessa della configurazione ha almeno un file provato.

Misura (22/12/2026): sportello **86**, 85 verdi e C17 saltato, come previsto; funzioni 441, 440 verdi (rosso già noto e estraneo: la copia SQL delle Fatture). I collaudi nuovi lanciati sul codice di prima danno 5 rossi (B1c, B1d, m2, m3a, m4) e 3 verdi, che lì devono restare verdi: B1a e B1b provano il controllo da solo, m3b il comportamento che non cambia. Al primo lancio 3 rossi non previsti (N1b e i due B2 di prima): Windows PowerShell 5.1 avviato da PowerShell 7 ne eredita `PSModulePath` e non carica `Get-Acl`; corretto nei collaudi (`ambienteShell`), gli script non c'entrano. L'installatore è stato provato per intero in una cartella temporanea, con Node scaricato davvero e i soli permessi delle cartelle sopra simulati: 20 file, impronte uguali.

## H. Riallineamento a 0.74.1 e regole «solo per i figli» (previsione scritta il 28/12/2026, prima del codice)

**Cosa cambia nel controllo delle cartelle sopra.** Una regola «solo per i figli» (`InheritOnly`) non vale sulla cartella che la porta, ma passa a ciò che ci nasce dentro. Finora si saltava a ogni livello. Sulla cartella **subito sopra** quella controllata, che nei due script è `<Radice>`, invece conta: darebbe la scrittura su `Programma` e su `node`. Da ora lì si guarda; più in alto resta saltata, perché Windows ne mette di serie sulla radice del disco e su `Program Files`, e `<Radice>` non eredita (l'installatore lo controlla).

Vale anche per `CREATOR OWNER`: chi crea una cartella ne avrebbe il controllo con il proprio nome. Conseguenza voluta: una cartella messa **direttamente** in `Program Files` si rifiuta, perché `Program Files` ha quella regola; lo sportello sta in una cartella sua, coi suoi permessi.

**Collaudi rivisti insieme al codice.**
- `acl-finta.ps1`: la cartella subito sopra, quando il collaudo non sceglie niente, ha i permessi che diamo a `<Radice>` (SYSTEM e amministratori pieni, un utente in sola lettura); quelle più in alto restano come `Program Files`, con la sua `CREATOR OWNER`. Così ogni caso buono prova anche che più in alto si salta.
- B1a: la «scrittura solo ereditabile» esce dai casi buoni.
- B1b, senza finta: `Program Files` subito sopra dà **un** problema solo, quello di `CREATOR OWNER`; niente su proprietario e scrittura diretta.

| # | Caso | Atteso |
|---|---|---|
| B1e | regola «solo per i figli» sulla cartella subito sopra: modifica a un utente; `CREATOR OWNER` pieno; sola cancellazione | un problema ciascuna, «fa ereditare la scrittura», col nome della cartella |
| B1e | la stessa regola in sola lettura, o data ad amministratori e SYSTEM | nessun problema |
| B1e | la regola di modifica due cartelle più su | nessun problema |

**Numeri attesi.** Sportello: 86 + 1 (B1e) = **87**, 86 verdi e C17 saltato. Sul codice di prima, coi collaudi nuovi: **2 rossi**, B1b e B1e. Funzioni: 441 + 12 arrivati da `main` = **453**, 452 verdi e un rosso estraneo: la copia SQL delle Fatture, perché l'originale è già quello della modifica in attesa. App: 111 + 3 arrivati da `main` = **114** file; il collaudo dello sportello passa da 126 a **137**, perché `main` ha già un 126 e una modifica in attesa arriva al 136. Il 105 resta intermittente.

## I. Riallineamento a 0.75.1 e fine delle due tolleranze (previsione scritta il 28/12/2026, prima del codice)

**Cosa cambia.** Finora, se l'account non vedeva la radice o una cartella di passaggio (quelle sopra la cartella ammessa), il programma proseguiva col solo confronto del percorso vero. Da ora rifiuta, con un esito suo: 403 `passaggio_negato`. `accesso_negato` resta per la cartella ammessa e per il file. Le cartelle di passaggio si guardano **prima** del percorso vero del file: così l'esito dice quale permesso manca, e un collegamento si rifiuta prima di seguirlo. L'account vuole quindi due permessi: lettura sulla cartella ammessa, soli attributi `(RA,S,X)` sulla radice e su ogni cartella di passaggio.

**Misurato prima di scrivere** (disco locale, Node 26.13.1): con `(RA,S,X)` percorso vero e `lstat` riescono e l'elenco della cartella resta negato. Senza permessi il percorso vero è negato; `lstat` è negato solo se anche la cartella sopra non si può elencare, altrimenti Windows prende gli attributi dall'elenco di quella sopra: in quel caso il controllo ha visto la cartella, e non c'è niente da rifiutare.

| # | Caso | Atteso | Sul codice di prima |
|---|---|---|---|
| P1 (cambia) | SL leggibile, radice e cartelle sopra negate | 403 `passaggio_negato` (era 200) | rosso |
| P2, P3 (cambiano) | SL giunzione che porta fuori; file negato: ora con `(RA,S,X)` sul passaggio | `collegamento_fuori`; `accesso_negato`, come prima | verdi |
| P4 | registro e file di fermo sotto cartelle negate | invariato: non passano da questo controllo | verde |
| P5 | `(RA,S,X)` su radice e passaggio, lettura sulla SL | 200, byte uguali; radice e passaggio non elencabili | verde |
| P6 | negata la sola radice | 403 `passaggio_negato` | rosso |
| P7 | negata una sola cartella di passaggio, le altre con `(RA,S,X)` | 403 `passaggio_negato` | rosso |
| P8 | giunzione su una cartella di passaggio, col percorso vero che non la dice (come può fare una condivisione di rete): senza permesso; con `(RA,S,X)` | `passaggio_negato`; `collegamento_fuori` | rosso (serviva il file dell'altra cartella) |
| V (cresce) | cartella del fornitore con `(RA,S,X)` messa fra le vietate; la stessa senza permesso | negata e prova riuscita; prova non riuscita, e la riga dice quale cartella | rosso |
| E1 (funzioni) | ogni esito che `percorso.js` può dare sta in `ESITI_SPORTELLO`, e ogni esito di `ESITI_SPORTELLO` ha la sua frase nell'app | nessuno scoperto | rosso senza le due righe nuove |

**Numeri attesi.** Sportello: 87 + 4 (P5–P8) = **91**, 90 verdi e C17 saltato; col solo `percorso.js` di prima **5 rossi** (P1, P6, P7, P8, V). Funzioni: 494 misurati dopo l'unione, tutti verdi (il rosso della copia SQL delle Fatture si è chiuso con `main`), + 1 (E1) = **495 su 495**. App: **125** file, tutti verdi; «Apri dal server» passa da 137 a **140**, perché `main` ha preso 137, 138 e 139. Il 105 resta intermittente.

Misura (28/12/2026): sportello **91**, 90 verdi e C17 saltato; funzioni **495 su 495**; sul codice di prima i 5 rossi previsti (P1, P6, P7, P8, V) ed E1. Nessuno scarto. L'app è nel testo della PR.
