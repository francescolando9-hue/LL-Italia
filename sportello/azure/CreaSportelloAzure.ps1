<#
.SYNOPSIS
  Prepara in Azure il relay dello sportello dei file. NON E' STATO LANCIATO.

.DESCRIPTION
  DOVE SI LANCIA: SOLO SUL PC DELLO SPORTELLO (il PC sempre acceso), nella
  sessione di Francesco Lando, da PowerShell 7 aperto come amministratore. Lo
  script scrive le chiavi in una cartella del PC dove gira: lanciato altrove, le
  chiavi andrebbero poi copiate da un PC all'altro, cosa che non si fa mai. Le
  fasi Crea e Completa vogliono -PcSportello col nome di quel PC e
  -AccountServizio con l'account dello sportello, e si fermano, senza toccare
  niente, se il nome non e' quello della macchina su cui girano, se la cartella
  delle chiavi non e' su un disco fisso locale o se una delle cartelle sopra e'
  di proprieta', o modificabile, di chi non e' amministratore.

  Cinque fasi, una per volta, ognuna col suo ok di Francesco Lando:

    Piano     (predefinita) Solo lettura. Dice cosa esiste gia', cosa verrebbe
              creato, quanto costa, come si spegne, e mostra due punti da
              decidere: chi ha ruoli di scrittura sul gruppo di risorse e la
              regola di gestione che Azure crea da sola nello spazio dei nomi.
              Non cambia niente.
    Provider  Registra il provider Microsoft.Relay sulla sottoscrizione.
              Passo SEPARATO: serve il suo ok.
    Crea      PRIMA controlla i permessi della cartella delle chiavi del PC
              (ereditarieta' disattivata, solo SYSTEM, Administrators, chi
              lancia lo script e l'account del servizio): se non tornano, si
              ferma SENZA creare niente. Poi crea lo spazio dei nomi del relay
              (Standard) e fa tutto cio' che fa Completa.
    Completa  Finisce un lavoro rimasto a meta', quante volte serve: guarda cosa
              c'e' gia' e fa solo cio' che manca, in quest'ordine: la connessione
              ibrida (autorizzazione del client obbligatoria); due regole,
              "ascolta" (solo Listen, per il PC) e "chiedi" (solo Send, per la
              funzione); le impostazioni della funzione, rilette dopo; PER ULTIMI
              i due file delle chiavi. Se le impostazioni non riescono, sul PC non
              resta nessuna chiave e si rilancia Completa. A lavoro finito,
              rilanciarla non cambia niente e non riavvia la funzione.
              Nella cartella del PC scrive SOLO RelayAscolta.chiave e
              Sigillo.chiave. La chiave "chiedi" e il sigillo vanno DIRETTAMENTE
              nelle impostazioni della funzione (SPORTELLO_RELAY_CHIAVE,
              SPORTELLO_SIGILLO): passano solo da un file temporaneo nella
              cartella delle chiavi, azzerato e tolto subito dopo. Il sigillo e' la stessa chiave nei due posti.
              Non stampa nessuna chiave.
    Spegni    Elimina lo spazio dei nomi (e con lui connessione e regole).
              Cancella: serve l'ok di Francesco e -ConfermaNome col nome esatto.

  COSTO (pagina dei prezzi di Azure Relay, letta il 20/12/2026): Hybrid
  Connections si paga PER ASCOLTATORE (listener) collegato, a ore (la pagina
  dice 730 ore al mese per il calcolo mensile), non per spazio dei nomi; 5 GB di
  traffico al mese inclusi e condivisi, poi un prezzo per GB; ogni connessione
  di un ascoltatore conta 64 KB; un ascoltatore fermo manda circa 1 KB al minuto
  (meno di 0,05 dollari al mese). Gli importi nella pagina letta erano oscurati:
  la cifra di circa 8,9 euro al mese IVA esclusa (0,0122 euro/ora, listino letto
  il 19/12/2026) vale per UN ascoltatore sempre acceso; a sportello fermo
  (programma spento) non ci sono ascoltatori e il costo atteso e' vicino a zero:
  DA RISCONTRARE SULLA PRIMA FATTURA. Le due pagine non concordano sul passo di
  fatturazione (un'ora intera o 5 minuti). Rileggi il listino prima di Crea.

  COME SI SPEGNE (dal piu' rapido): file di fermo sul server; impostazione
  SPORTELLO_ATTIVO delle funzioni diversa da "si"; rigenerare la chiave
  "ascolta" in Azure; Disable-ScheduledTask sul PC; fase Spegni.

  CHIAVI: nella cartella del PC solo RelayAscolta.chiave e Sigillo.chiave.
  Nessuna chiave viene stampata. Cambiare i permessi della cartella e'
  un passo a parte, con l'ok di Francesco, mai con /T insieme a /inheritance:r.

  Impostare le impostazioni della funzione riavvia la funzione: Crea e Completa lo
  fanno solo per le cinque impostazioni di collegamento (SPORTELLO_RELAY_SPAZIO,
  _CONNESSIONE, _REGOLA, _CHIAVE e SPORTELLO_SIGILLO) e verificano per nome che le
  altre impostazioni siano rimaste le stesse. NON accendono lo sportello
  (SPORTELLO_ATTIVO) e non abilitano nessuna persona (SPORTELLO_PERSONE).

  Richiede Azure CLI (az) gia' collegata con l'account giusto (az login): senza,
  ogni fase si ferma subito. "Non esiste" lo dice solo quando lo dice Azure.
  Il repository e' pubblico: qui non c'e' nessun identificativo.

.EXAMPLE
  # Solo il piano (non cambia niente):
  .\CreaSportelloAzure.ps1 -Sottoscrizione <ID> -GruppoRisorse <GRUPPO> -NomeSpazio <NOME> -CartellaChiavi <CARTELLA> -AppFunzioni <APP> -PcSportello <NOME DEL PC> -AccountServizio <ACCOUNT>
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)] [string] $Sottoscrizione,
  [Parameter(Mandatory = $true)] [string] $GruppoRisorse,
  [Parameter(Mandatory = $true)] [ValidatePattern('^[A-Za-z][A-Za-z0-9-]{4,48}[A-Za-z0-9]$')] [string] $NomeSpazio,
  [Parameter(Mandatory = $true)] [string] $CartellaChiavi,
  [Parameter(Mandatory = $true)] [string] $AppFunzioni,
  [ValidateSet('Piano', 'Provider', 'Crea', 'Completa', 'Spegni')] [string] $Fase = 'Piano',
  [string] $PcSportello = '',
  [string] $Regione = 'italynorth',
  [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$')] [string] $NomeConnessione = 'sportello',
  [string] $AccountServizio = '',
  [string] $ConfermaNome = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# I nomi dei file delle chiavi: gli stessi che legge il programma (sportello/src/configurazione.js,
# NOMI_CHIAVI). Un collaudo li confronta.
$NomeFileAscolta = 'RelayAscolta.chiave'
$NomeFileSigillo = 'Sigillo.chiave'

. (Join-Path (Split-Path -Parent $PSScriptRoot) 'strumenti\CartelleSopra.ps1')

# --- Funzioni di servizio ------------------------------------------------------------
# Lancia az e si ferma se il codice di uscita non e' 0. Restituisce l'oggetto JSON (o $null).
function Invoke-Az {
  param([Parameter(Mandatory = $true)] [string[]] $Argomenti, [switch] $SenzaJson)
  $ErrorActionPreference = 'Continue' # az scrive avvisi su stderr: non devono fermare lo script
  $uscita = & az @Argomenti '--subscription' $Sottoscrizione '-o' 'json' 2>&1
  if ($LASTEXITCODE -ne 0) { throw "az ha fallito (codice ${LASTEXITCODE}): $($Argomenti[0..3] -join ' ')" }
  if ($SenzaJson) { return $null }
  $testo = ($uscita | Where-Object { $_ -isnot [System.Management.Automation.ErrorRecord] }) -join "`n"
  if ([string]::IsNullOrWhiteSpace($testo)) { return $null }
  return ($testo | ConvertFrom-Json)
}

# Come sopra ma restituisce $null se la risorsa non c'e' (per i controlli di esistenza). Solo il
# codice 3 di az vuol dire "non trovata" (misurato il 22/12/2026 su Azure CLI 2.94.1): accesso
# scaduto, permesso negato e rete caduta escono con 1 e fermano lo script.
function Get-AzSeEsiste {
  param([Parameter(Mandatory = $true)] [string[]] $Argomenti)
  $ErrorActionPreference = 'Continue' # az scrive avvisi su stderr: non devono fermare lo script
  $uscita = & az @Argomenti '--subscription' $Sottoscrizione '-o' 'json' 2>&1
  if ($LASTEXITCODE -eq 3) { return $null }
  if ($LASTEXITCODE -ne 0) { throw "az non ha risposto (codice ${LASTEXITCODE}): $($Argomenti[0..3] -join ' '). Non so se la risorsa esiste, quindi mi fermo: controlla l'accesso (az login) e i permessi." }
  $testo = ($uscita | Where-Object { $_ -isnot [System.Management.Automation.ErrorRecord] }) -join "`n"
  if ([string]::IsNullOrWhiteSpace($testo)) { return $null }
  return ($testo | ConvertFrom-Json)
}

# I permessi di una cartella di chiavi: ereditarieta' disattivata e nessuna identita'
# oltre a quelle consentite. Restituisce l'elenco dei problemi (vuoto = a posto).
function Get-ProblemiPermessi {
  param([Parameter(Mandatory = $true)] [string] $Cartella, [string[]] $Consentite)
  $problemi = @()
  $acl = Get-Acl -LiteralPath $Cartella
  if (-not $acl.AreAccessRulesProtected) { $problemi += 'l''ereditarieta'' dei permessi e'' attiva' }
  foreach ($regola in $acl.Access) {
    $nome = $regola.IdentityReference.Value
    $ok = $false
    foreach ($c in $Consentite) {
      if ($c -and ($nome -ieq $c -or $nome -ilike "*\$c")) { $ok = $true }
    }
    if (-not $ok) { $problemi += "identita' non consentita: $nome" }
  }
  return $problemi
}

# Le identita' consentite: SYSTEM, Administrators, chi lancia lo script, l'account del servizio.
function Get-IdentitaConsentite {
  param([string] $Servizio)
  $io = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
  return @('NT AUTHORITY\SYSTEM', 'BUILTIN\Administrators', 'CREATOR OWNER', $io, $Servizio)
}

# N2: lo script scrive le chiavi sul PC dove gira, quindi deve girare sul PC dello sportello e
# la cartella deve stare su un suo disco. Restituisce l'elenco dei problemi (vuoto = a posto).
function Get-ProblemiMacchina {
  param([string] $PcAtteso, [string] $Cartella)
  $trovati = @()
  $questo = [System.Environment]::MachineName
  if ([string]::IsNullOrWhiteSpace($PcAtteso)) { $trovati += "manca -PcSportello col nome del PC dello sportello (questo PC si chiama ${questo})" }
  elseif ($PcAtteso.Trim() -ine $questo) { $trovati += "questo PC si chiama ${questo}, lo sportello sta su ${PcAtteso}: lancia lo script la', le chiavi non si copiano da un PC all'altro" }
  if ($Cartella -notmatch '^[A-Za-z]:\\') { $trovati += 'la cartella delle chiavi non e'' un percorso completo di un disco del PC (non vale un percorso di rete)' }
  elseif ((New-Object System.IO.DriveInfo($Cartella.Substring(0, 1))).DriveType -ne [System.IO.DriveType]::Fixed) { $trovati += 'la cartella delle chiavi non e'' su un disco fisso del PC (unita'' di rete o rimovibile)' }
  return $trovati
}

# Chi lancia lo script riesce a scrivere nella cartella? Si prova PRIMA di creare qualunque cosa,
# con un file vuoto che Windows toglie da solo alla chiusura.
function Test-Scrivibile {
  param([Parameter(Mandatory = $true)] [string] $Cartella)
  $nomeProva = Join-Path $Cartella ('prova-' + [guid]::NewGuid().ToString('N'))
  try {
    $flusso = New-Object System.IO.FileStream($nomeProva, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None, 1, [System.IO.FileOptions]::DeleteOnClose)
    $flusso.Dispose()
    return $true
  } catch { return $false }
}

# Un campo della risposta di az, in testa o sotto "properties" (cambia da comando a comando).
function Get-Campo {
  param($Oggetto, [string] $Nome)
  if ($null -eq $Oggetto) { return $null }
  if ($Oggetto.PSObject.Properties.Name -contains $Nome) { return $Oggetto.$Nome }
  if ($Oggetto.PSObject.Properties.Name -contains 'properties') { return (Get-Campo -Oggetto $Oggetto.properties -Nome $Nome) }
  return $null
}

# Scrive un segreto in un file di testo senza a capo, solo ASCII. Non lo stampa.
function Write-Segreto {
  param([string] $Percorso, [string] $Valore)
  if (Test-Path -LiteralPath $Percorso) { throw "Il file esiste gia': ${Percorso}. Non lo sovrascrivo (spostalo in archivio se va rifatto)." }
  [System.IO.File]::WriteAllText($Percorso, $Valore, (New-Object System.Text.ASCIIEncoding))
}

# Un segreto per le impostazioni della funzione: passa da un file temporaneo nella
# cartella delle chiavi, gia' protetta (non dalla riga di comando), riscritto con zeri e tolto subito
# dopo. Se la finestra si chiude proprio li' in mezzo il file resta: il lancio dopo se ne accorge.
function Set-ImpostazioniFunzione {
  param([hashtable] $Valori)
  $temp = Join-Path $CartellaChiavi ('impostazioni-' + [guid]::NewGuid().ToString('N') + '.tmp')
  try {
    # Formato del file: un oggetto JSON nome/valore. Riscontrato il 22/12/2026 sul codice di Azure
    # CLI 2.94.1 (update_app_settings con un cliente finto): l'elenco name/value/slotSetting farebbe
    # in piu' una scrittura sui nomi degli slot PRIMA delle impostazioni, che qui non serve.
    [System.IO.File]::WriteAllText($temp, (ConvertTo-Json -InputObject $Valori -Compress), (New-Object System.Text.ASCIIEncoding))
    Invoke-Az -Argomenti @('functionapp', 'config', 'appsettings', 'set', '--resource-group', $GruppoRisorse, '--name', $AppFunzioni, '--settings', "@$temp") -SenzaJson | Out-Null
  } finally {
    if (Test-Path -LiteralPath $temp) {
      $lunghezza = (Get-Item -LiteralPath $temp).Length
      [System.IO.File]::WriteAllBytes($temp, (New-Object byte[] $lunghezza))
      [System.IO.File]::Delete($temp)
    }
  }
}

# Le impostazioni della funzione, come tabella nome -> valore (in memoria, mai stampate).
function Get-ImpostazioniFunzione {
  $tabella = @{}
  foreach ($voce in @(Invoke-Az -Argomenti @('functionapp', 'config', 'appsettings', 'list', '--resource-group', $GruppoRisorse, '--name', $AppFunzioni))) {
    if ($null -ne $voce) { $tabella[[string] $voce.name] = [string] $voce.value }
  }
  return $tabella
}

# I controlli prima di toccare qualunque cosa, uguali per Crea e Completa. Si ferma con la frase del caso.
function Assert-Pronto {
  $macchina = @(Get-ProblemiMacchina -PcAtteso $PcSportello -Cartella $CartellaChiavi)
  if ($macchina.Count -gt 0) { throw "Non e' il posto giusto per lanciare lo script, non tocco niente:`n  - $($macchina -join "`n  - ")" }
  if ([string]::IsNullOrWhiteSpace($AccountServizio)) { throw 'Manca -AccountServizio con l''account dello sportello: serve per controllare i permessi delle chiavi. Non tocco niente.' }
  if ($registrazione -ne 'Registered') { throw 'Microsoft.Relay non e'' registrato: serve prima la fase Provider.' }
  if ($null -eq $gruppo) { throw "Il gruppo di risorse '$GruppoRisorse' non esiste: lo script non lo crea." }
  if (-not (Test-Path -LiteralPath $CartellaChiavi -PathType Container)) { throw "La cartella delle chiavi non esiste: ${CartellaChiavi}" }
  # I permessi PRIMA di creare qualunque cosa: se la cartella non e' protetta, nessuna chiave nasce.
  $problemi = @(Get-ProblemiPermessi -Cartella $CartellaChiavi -Consentite (Get-IdentitaConsentite -Servizio $AccountServizio))
  if ($problemi.Count -gt 0) { throw "La cartella delle chiavi non e' protetta, non creo niente:`n  - $($problemi -join "`n  - ")" }
  $sopra = @(Get-ProblemiSopra -Cartella $CartellaChiavi)
  if ($sopra.Count -gt 0) { throw "La cartella delle chiavi si puo' sostituire da sopra, non creo niente:`n  - $($sopra -join "`n  - ")" }
  $rimasti = @(Get-ChildItem -LiteralPath $CartellaChiavi -Filter 'impostazioni-*.tmp' -File)
  if ($rimasti.Count -gt 0) { throw "Nella cartella delle chiavi e' rimasto un file temporaneo con delle chiavi in chiaro (un lancio interrotto): $($rimasti.Name -join ', '). Toglilo e rilancia; non tocco niente." }
  if (-not (Test-Scrivibile -Cartella $CartellaChiavi)) { throw 'Non riesco a scrivere nella cartella delle chiavi: apri PowerShell come amministratore. Non creo niente.' }
  $funzione = Get-AzSeEsiste -Argomenti @('functionapp', 'show', '--resource-group', $GruppoRisorse, '--name', $AppFunzioni)
  if ($null -eq $funzione) { throw "La funzione '$AppFunzioni' non si trova nel gruppo '$GruppoRisorse': non creo niente." }
}

# La regola con quel nome e quel solo diritto: la crea se manca, si ferma se c'e' con altri diritti.
function Set-Regola {
  param([string] $Nome, [string] $Diritto)
  $comuni = @('--resource-group', $GruppoRisorse, '--namespace-name', $NomeSpazio, '--hybrid-connection-name', $NomeConnessione)
  $presente = @(Invoke-Az -Argomenti (@('relay', 'hyco', 'authorization-rule', 'list') + $comuni) | Where-Object { $null -ne $_ -and $_.name -eq $Nome })
  if ($presente.Count -eq 0) {
    Write-Host "Creo la regola $Nome (solo $Diritto)..."
    Invoke-Az -Argomenti (@('relay', 'hyco', 'authorization-rule', 'create') + $comuni + @('--name', $Nome, '--rights', $Diritto)) -SenzaJson | Out-Null
    return
  }
  $diritti = @(Get-Campo -Oggetto $presente[0] -Nome 'rights')
  if ($diritti.Count -ne 1 -or $diritti[0] -ne $Diritto) { throw "La regola $Nome esiste gia' con altri diritti ($($diritti -join ', ')): non la tocco." }
}

# Tutto cio' che viene dopo lo spazio dei nomi. Rieseguibile: fa solo cio' che manca.
# Ordine (N1): prima la funzione, riletta; i file delle chiavi per ultimi.
function Complete-Collegamento {
  $connessioni = @(Invoke-Az -Argomenti @('relay', 'hyco', 'list', '--resource-group', $GruppoRisorse, '--namespace-name', $NomeSpazio) | Where-Object { $null -ne $_ -and $_.name -eq $NomeConnessione })
  if ($connessioni.Count -eq 0) {
    Write-Host 'Creo la connessione ibrida...'
    Invoke-Az -Argomenti @('relay', 'hyco', 'create', '--resource-group', $GruppoRisorse, '--namespace-name', $NomeSpazio, '--name', $NomeConnessione, '--requires-client-authorization', 'true') -SenzaJson | Out-Null
  } elseif ((Get-Campo -Oggetto $connessioni[0] -Nome 'requiresClientAuthorization') -ne $true) {
    throw "La connessione '$NomeConnessione' esiste gia' ma non chiede l'autorizzazione del client: non la tocco."
  }
  Set-Regola -Nome 'ascolta' -Diritto 'Listen'
  Set-Regola -Nome 'chiedi' -Diritto 'Send'

  $kAscolta = Invoke-Az -Argomenti @('relay', 'hyco', 'authorization-rule', 'keys', 'list', '--resource-group', $GruppoRisorse, '--namespace-name', $NomeSpazio, '--hybrid-connection-name', $NomeConnessione, '--name', 'ascolta')
  if ($null -eq $kAscolta -or [string]::IsNullOrWhiteSpace([string] $kAscolta.primaryKey)) { throw 'Chiave della regola ascolta non letta.' }
  $kChiedi = Invoke-Az -Argomenti @('relay', 'hyco', 'authorization-rule', 'keys', 'list', '--resource-group', $GruppoRisorse, '--namespace-name', $NomeSpazio, '--hybrid-connection-name', $NomeConnessione, '--name', 'chiedi')
  if ($null -eq $kChiedi -or [string]::IsNullOrWhiteSpace([string] $kChiedi.primaryKey)) { throw 'Chiave della regola chiedi non letta.' }

  # Un file di chiave gia' scritto si tiene se vale ancora; se no ci si ferma prima di toccare la funzione.
  $fileAscolta = Join-Path $CartellaChiavi $NomeFileAscolta
  $fileSigillo = Join-Path $CartellaChiavi $NomeFileSigillo
  $ascoltaScritta = Test-Path -LiteralPath $fileAscolta
  $sigilloScritto = Test-Path -LiteralPath $fileSigillo
  if ($ascoltaScritta -and [System.IO.File]::ReadAllText($fileAscolta).Trim() -cne [string] $kAscolta.primaryKey) { throw "${NomeFileAscolta} c'e' gia' e non e' la chiave di adesso: spostalo in archivio e rilancia. Non tocco niente." }
  if ($sigilloScritto) {
    $sigillo = [System.IO.File]::ReadAllText($fileSigillo).Trim()
    if ($sigillo -notmatch '^[A-Za-z0-9_-]{43}$') { throw "${NomeFileSigillo} c'e' gia' ma non ha la forma attesa: spostalo in archivio e rilancia. Non tocco niente." }
  } else {
    $casuale = New-Object byte[] 32
    $generatore = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $generatore.GetBytes($casuale)
    $generatore.Dispose()
    $sigillo = [Convert]::ToBase64String($casuale).TrimEnd('=').Replace('+', '-').Replace('/', '_')
  }

  # La funzione PRIMA dei file: "chiedi" e il sigillo non passano da nessun file del PC che resti.
  $volute = @{
    SPORTELLO_RELAY_SPAZIO = $NomeSpazio
    SPORTELLO_RELAY_CONNESSIONE = $NomeConnessione
    SPORTELLO_RELAY_REGOLA = 'chiedi'
    SPORTELLO_RELAY_CHIAVE = [string] $kChiedi.primaryKey
    SPORTELLO_SIGILLO = $sigillo
  }
  $prima = Get-ImpostazioniFunzione
  $daFare = @($volute.Keys | Where-Object { -not $prima.ContainsKey($_) -or $prima[$_] -cne $volute[$_] })
  if ($daFare.Count -eq 0) { Write-Host 'La funzione e'' gia'' impostata: non la tocco (nessun riavvio).' }
  else {
    Write-Host 'Imposto la funzione (la riavvia)...'
    Set-ImpostazioniFunzione -Valori $volute
    $dopo = Get-ImpostazioniFunzione
    $perse = @($prima.Keys | Where-Object { -not $dopo.ContainsKey($_) })
    $nuove = @($dopo.Keys | Where-Object { -not $prima.ContainsKey($_) } | Sort-Object)
    Write-Host "Impostazioni della funzione: prima $($prima.Count), dopo $($dopo.Count); nuove: $($nuove -join ', '); perse: $(if ($perse.Count -eq 0) { 'nessuna' } else { $perse -join ', ' })"
    if ($perse.Count -gt 0) { Write-Host 'ATTENZIONE: qualche impostazione risulta persa: controlla subito.' }
    $sbagliate = @($volute.Keys | Where-Object { -not $dopo.ContainsKey($_) -or $dopo[$_] -cne $volute[$_] } | Sort-Object)
    if ($sbagliate.Count -gt 0) { throw "Rilette, queste impostazioni non hanno il valore scritto: $($sbagliate -join ', ')." }
  }

  # Per ultimi i file delle chiavi.
  if (-not $ascoltaScritta) { Write-Segreto -Percorso $fileAscolta -Valore ([string] $kAscolta.primaryKey) }
  if (-not $sigilloScritto) { Write-Segreto -Percorso $fileSigillo -Valore $sigillo }

  Write-Host ''
  Write-Host "Fatto. $NomeFileAscolta e $NomeFileSigillo sono nella cartella del PC (non stampati); la chiave chiedi e il sigillo sono nella funzione."
  Write-Host 'NON acceso: SPORTELLO_ATTIVO e SPORTELLO_PERSONE restano da impostare, ognuno con l''ok di Francesco.'
  foreach ($n in @($NomeFileAscolta, $NomeFileSigillo)) {
    $a = Get-Acl -LiteralPath (Join-Path $CartellaChiavi $n)
    Write-Host "Permessi di ${n}: $(($a.Access | ForEach-Object { $_.IdentityReference.ToString() }) -join ', ')"
  }
}

# Lancia Complete-Collegamento; se si ferma a meta' dice cosa c'e' sul PC e come si riprende.
function Invoke-Completamento {
  try { Complete-Collegamento }
  catch {
    $scritti = @(@($NomeFileAscolta, $NomeFileSigillo) | Where-Object { Test-Path -LiteralPath (Join-Path $CartellaChiavi $_) })
    throw "Fermato a meta': $($_.Exception.Message)`nFile di chiave sul PC: $(if ($scritti.Count -eq 0) { 'nessuno' } else { $scritti -join ', ' }). Lo sportello resta spento. Tolta la causa, rilancia con -Fase Completa: fa solo cio' che manca."
  }
}

if (-not (Get-Command az -ErrorAction SilentlyContinue)) { throw 'Azure CLI (az) non trovata nel PATH.' }

# Prima di tutto l'accesso: senza, ogni "non esiste" qui sotto sarebbe falso.
$conto = $null
try { $conto = Invoke-Az -Argomenti @('account', 'show') } catch { $conto = $null }
if ($null -eq $conto) { throw 'az non e'' collegata a questa sottoscrizione: prima az login. Non so cosa c''e'' in Azure e non tocco niente.' }

# --- Stato attuale (sola lettura, comune a tutte le fasi) --------------------------------
$stato = Get-AzSeEsiste -Argomenti @('provider', 'show', '--namespace', 'Microsoft.Relay')
$registrazione = if ($null -eq $stato) { 'sconosciuto' } else { [string] $stato.registrationState }
$spazio = Get-AzSeEsiste -Argomenti @('relay', 'namespace', 'show', '--resource-group', $GruppoRisorse, '--name', $NomeSpazio)
$gruppo = Get-AzSeEsiste -Argomenti @('group', 'show', '--name', $GruppoRisorse)

Write-Host ''
Write-Host "Provider Microsoft.Relay : $registrazione"
Write-Host "Gruppo di risorse        : $(if ($null -ne $gruppo) { 'esiste' } else { 'NON esiste (lo script non lo crea)' })"
Write-Host "Spazio dei nomi del relay: $(if ($null -ne $spazio) { 'esiste gia' } else { 'non esiste' })"

switch ($Fase) {

  'Piano' {
    Write-Host ''
    Write-Host 'PIANO (nessuna modifica fatta). Con la fase Crea verrebbe creato:'
    Write-Host "  - spazio dei nomi del relay '$NomeSpazio', SKU Standard, regione $Regione"
    Write-Host "  - connessione ibrida '$NomeConnessione', con autorizzazione del client obbligatoria"
    Write-Host "  - regola 'ascolta' (solo Listen) e regola 'chiedi' (solo Send)"
    Write-Host "  - due file di chiave in '$CartellaChiavi' ($NomeFileAscolta, $NomeFileSigillo)"
    Write-Host "  - cinque impostazioni nella funzione '$AppFunzioni' (collegamento al relay e sigillo; la chiave chiedi passa solo da un file temporaneo nella cartella delle chiavi)"
    Write-Host 'Costo: a ore PER ASCOLTATORE collegato (non per spazio); circa 8,9 euro/mese IVA esclusa con un ascoltatore sempre acceso; 5 GB/mese inclusi. Da riscontrare sulla prima fattura se a sportello fermo e'' zero.'
    Write-Host 'Si spegne: file di fermo; SPORTELLO_ATTIVO; chiave "ascolta" rigenerata; Disable-ScheduledTask; fase Spegni.'
    if ($registrazione -ne 'Registered') { Write-Host 'Prima serve la fase Provider (passo separato, con il suo ok).' }

    Write-Host ''
    Write-Host 'PUNTO DA DECIDERE 1 - chi puo'' leggere le chiavi: ruoli sul gruppo di risorse (anche ereditati)'
    $ruoli = $null
    try { $ruoli = Invoke-Az -Argomenti @('role', 'assignment', 'list', '--resource-group', $GruppoRisorse, '--include-inherited') } catch { $ruoli = $null }
    if ($null -eq $ruoli) { Write-Host '  (elenco non leggibile: serve un account che puo'' leggere le assegnazioni di ruolo)' }
    else {
      foreach ($r in @($ruoli)) { Write-Host "  - $($r.principalName) [$($r.principalType)] : $($r.roleDefinitionName)" }
    }
    Write-Host '  Chi ha un ruolo che permette di elencare le chiavi (Owner, Contributor, Azure Service Bus Data Owner...) puo'' leggere tutte le chiavi dello spazio.'

    Write-Host ''
    Write-Host 'PUNTO DA DECIDERE 2 - regola di gestione dello spazio dei nomi'
    Write-Host '  Azure crea da sola, a livello di spazio dei nomi, la regola RootManageSharedAccessKey (Manage, Send, Listen): chi ne ha la chiave puo'' tutto.'
    Write-Host '  Le due regole della connessione bastano; valuta di toglierla dopo la creazione (da provare: non e'' detto che Azure lo consenta).'
    if ($null -ne $spazio) {
      $regoleSpazio = Get-AzSeEsiste -Argomenti @('relay', 'namespace', 'authorization-rule', 'list', '--resource-group', $GruppoRisorse, '--namespace-name', $NomeSpazio)
      if ($null -ne $regoleSpazio) { foreach ($r in @($regoleSpazio)) { Write-Host "  - regola presente: $($r.name) ($(@($r.rights) -join ', '))" } }
    }

    Write-Host ''
    Write-Host 'PC E CARTELLA DELLE CHIAVI (Crea e Completa si fermano se non tornano):'
    $m = @(Get-ProblemiMacchina -PcAtteso $PcSportello -Cartella $CartellaChiavi)
    if ($m.Count -eq 0) { Write-Host '  a posto: e'' il PC dello sportello' } else { foreach ($x in $m) { Write-Host "  PROBLEMA: $x" } }

    Write-Host ''
    Write-Host 'PERMESSI DELLA CARTELLA DELLE CHIAVI (controllo che Crea fa prima di scrivere):'
    if (Test-Path -LiteralPath $CartellaChiavi -PathType Container) {
      $p = @(Get-ProblemiPermessi -Cartella $CartellaChiavi -Consentite (Get-IdentitaConsentite -Servizio $AccountServizio))
      if ([string]::IsNullOrWhiteSpace($AccountServizio)) { $p += 'manca -AccountServizio con l''account dello sportello' }
      $p += @(Get-ProblemiSopra -Cartella $CartellaChiavi)
      if ($p.Count -eq 0) { Write-Host '  a posto, anche nelle cartelle sopra' } else { foreach ($x in $p) { Write-Host "  PROBLEMA: $x" } }
    } else { Write-Host '  la cartella non esiste' }
  }

  'Provider' {
    if ($registrazione -eq 'Registered') { Write-Host 'Provider gia'' registrato: niente da fare.'; break }
    Invoke-Az -Argomenti @('provider', 'register', '--namespace', 'Microsoft.Relay') -SenzaJson | Out-Null
    Write-Host 'Registrazione avviata. Si completa in qualche minuto: rilancia il Piano per vedere "Registered".'
  }

  'Crea' {
    Assert-Pronto
    if ($null -ne $spazio) { throw "Lo spazio dei nomi '$NomeSpazio' esiste gia'. Se un lancio di prima si e' fermato a meta', usa -Fase Completa." }
    foreach ($n in @($NomeFileAscolta, $NomeFileSigillo)) {
      if (Test-Path -LiteralPath (Join-Path $CartellaChiavi $n)) { throw "Esiste gia' ${n} in ${CartellaChiavi}: non lo sovrascrivo." }
    }
    Write-Host 'Creo lo spazio dei nomi...'
    Invoke-Az -Argomenti @('relay', 'namespace', 'create', '--resource-group', $GruppoRisorse, '--name', $NomeSpazio, '--location', $Regione, '--sku', 'Standard') -SenzaJson | Out-Null
    Invoke-Completamento
  }

  'Completa' {
    Assert-Pronto
    if ($null -eq $spazio) { throw "Lo spazio dei nomi '$NomeSpazio' non esiste: serve la fase Crea." }
    Invoke-Completamento
  }

  'Spegni' {
    if ($null -eq $gruppo) { throw "Il gruppo di risorse '$GruppoRisorse' non esiste: controlla il nome. Non so se il relay e' acceso." }
    if ($null -eq $spazio) { Write-Host "Azure risponde che lo spazio dei nomi '$NomeSpazio' non esiste nel gruppo '$GruppoRisorse': niente da spegnere."; break }
    if ($ConfermaNome -ne $NomeSpazio) { throw "Per eliminare scrivi -ConfermaNome $NomeSpazio (serve l'ok di Francesco: l'eliminazione non si annulla)." }
    Invoke-Az -Argomenti @('relay', 'namespace', 'delete', '--resource-group', $GruppoRisorse, '--name', $NomeSpazio) -SenzaJson | Out-Null
    Write-Host 'Spazio dei nomi eliminato: il costo si ferma. Le impostazioni SPORTELLO_* della funzione e i file delle chiavi sul PC non servono piu'': vanno tolti e spostati in archivio.'
  }
}
