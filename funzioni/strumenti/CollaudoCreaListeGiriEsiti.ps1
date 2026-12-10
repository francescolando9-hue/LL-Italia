#Requires -Version 7.0
<#
.SYNOPSIS
    Collaudo di CreaListeGiriEsiti.ps1 contro un Microsoft Graph FINTO (0.64.0). Dati inventati.

.DESCRIPTION
    Il 10/12/2026 la prima corsa di Francesco si e' fermata ai permessi con «400 Bad Request»: il
    POST mandava grantedToIdentities con l'Id dell'app al posto del nome. CreaListeDecisioni.ps1,
    che manda grantedToV2.application {id, displayName}, funzionava. Questo collaudo:

      1  fa girare lo script INTERO (tutte e quattro le fasi) in un pwsh figlio, con Connect-MgGraph,
         Disconnect-MgGraph e Invoke-MgGraphRequest sostituiti da funzioni finte; il Graph finto
         rifiuta con 400 un permesso senza grantedToV2.application.displayName, come ha fatto il vero;
      2  confronta il corpo del POST dei permessi con quello di CreaListeDecisioni.ps1, ricavato dal
         suo sorgente: stesse chiavi, stessa forma;
      3  rifa' girare lo script una SECONDA volta sullo stesso Graph finto (liste, colonne e permessi
         gia' presenti): nessun POST nuovo, nessun errore, verifica tutta OK;
      4  una terza corsa con un'app in piu' in -AppGiri: un solo POST, per lei.

    Si lancia senza accesso a niente:
        pwsh -NoProfile -File .\CollaudoCreaListeGiriEsiti.ps1
#>
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$qui = $PSScriptRoot
$script = Join-Path $qui 'CreaListeGiriEsiti.ps1'
$decisioni = Join-Path $qui '..\..\strumenti\decisioni\CreaListeDecisioni.ps1'
$lavoro = Join-Path ([IO.Path]::GetTempPath()) ("CollaudoGiriEsiti-" + [guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $lavoro
$statoFile = Join-Path $lavoro 'stato.json'
$registroFile = Join-Path $lavoro 'richieste.jsonl'

# Identita' inventate.
$idFunzioni = '11111111-1111-4111-8111-111111111111'
$idGiro1 = '22222222-2222-4222-8222-222222222222'
$idGiro2 = '33333333-3333-4333-8333-333333333333'

@{
    sito = 'sito-finto'; prossimo = 1; liste = @(); permessi = @{}
    identita = @(
        @{ appId = $idFunzioni; displayName = 'funzioni-finte'; servicePrincipalType = 'ManagedIdentity' }
        @{ appId = $idGiro1; displayName = 'giro-finto-uno'; servicePrincipalType = 'Application' }
        @{ appId = $idGiro2; displayName = 'giro-finto-due'; servicePrincipalType = 'Application' }
    )
} | ConvertTo-Json -Depth 20 | Set-Content -LiteralPath $statoFile -Encoding utf8

# Il Graph finto: gira nel pwsh figlio, prima dello script. Le funzioni vincono sui cmdlet omonimi
# del modulo vero. Lo stato vive in un file, cosi' la seconda corsa trova cio' che ha lasciato la prima.
$finto = @'
param([string] $StatoFile, [string] $RegistroFile)
function global:Connect-MgGraph { param([string[]] $Scopes, $ContextScope, [switch] $NoWelcome, [switch] $UseDeviceCode) Add-Content -LiteralPath $RegistroFile -Value (@{ metodo = 'CONNECT'; ambiti = $Scopes } | ConvertTo-Json -Compress) }
function global:Disconnect-MgGraph { }
function global:Invoke-MgGraphRequest {
    param([string] $Method, [string] $Uri, $OutputType, $Body, $ContentType)
    $s = Get-Content -LiteralPath $StatoFile -Raw | ConvertFrom-Json -AsHashtable
    $corpo = if ($Body) { $Body | ConvertFrom-Json -AsHashtable } else { $null }
    Add-Content -LiteralPath $RegistroFile -Value (@{ metodo = $Method; uri = $Uri; corpo = $corpo } | ConvertTo-Json -Depth 20 -Compress)
    $u = [uri]$Uri; $p = [uri]::UnescapeDataString($u.AbsolutePath) -replace '^/v1\.0/', ''; $q = [uri]::UnescapeDataString($u.Query)
    $nuovoId = { $n = $s.prossimo; $s.prossimo = $n + 1; "id-$n" }
    $salva = { $s | ConvertTo-Json -Depth 20 | Set-Content -LiteralPath $StatoFile -Encoding utf8 }
    $esci = { param($o) return ($o | ConvertTo-Json -Depth 20 | ConvertFrom-Json) }
    $rifiuta = { param($m) throw "Response status code does not indicate success: BadRequest (Bad Request). [finto: $m]" }

    if ($Method -eq 'GET' -and $p -match '^sites/[^/]+:/') { return (& $esci @{ id = $s.sito }) }
    if ($Method -eq 'GET' -and $p -eq 'servicePrincipals') {
        $t = @($s.identita | Where-Object {
            ($q -match "appId eq '([^']+)'" -and $_.appId -eq $Matches[1]) -or
            ($q -match "displayName eq '([^']+)'" -and $_.displayName -eq $Matches[1] -and ($q -notmatch 'ManagedIdentity' -or $_.servicePrincipalType -eq 'ManagedIdentity')) })
        return (& $esci @{ value = @($t | ForEach-Object { @{ appId = $_.appId; displayName = $_.displayName } }) })
    }
    if ($p -match "^sites/$($s.sito)/lists$") {
        if ($Method -eq 'GET') { return (& $esci @{ value = @($s.liste | ForEach-Object { @{ id = $_.id; name = $_.nome; displayName = $_.nome } }) }) }
        $id = & $nuovoId
        $s.liste += @{ id = $id; nome = $corpo.displayName; colonne = @(@{ id = (& $nuovoId); name = 'Title'; displayName = 'Title'; text = @{}; indexed = $false; enforceUniqueValues = $false }) }
        $s.permessi[$id] = @(); & $salva
        return (& $esci @{ id = $id; displayName = $corpo.displayName })
    }
    if ($p -match "^sites/$($s.sito)/lists/([^/]+)/columns(?:/([^/]+))?$") {
        $l = @($s.liste | Where-Object { $_.id -eq $Matches[1] })[0]; $idC = $Matches[2]
        if ($Method -eq 'GET') { return (& $esci @{ value = @($l.colonne) }) }
        if ($Method -eq 'POST') { $c = $corpo; $c.id = & $nuovoId; $l.colonne += $c; & $salva; return (& $esci $c) }
        if ($Method -eq 'PATCH') { $c = @($l.colonne | Where-Object { $_.id -eq $idC })[0]; foreach ($k in $corpo.Keys) { $c[$k] = $corpo[$k] }; & $salva; return (& $esci $c) }
    }
    if ($p -match "^sites/$($s.sito)/lists/([^/]+)/permissions(?:/([^/]+))?$") {
        $idL = $Matches[1]; $idP = $Matches[2]
        if ($Method -eq 'GET' -and -not $idP) {
            # L'elenco, come quello vero, non porta i ruoli.
            return (& $esci @{ value = @($s.permessi[$idL] | ForEach-Object { @{ id = $_.id; grantedToIdentitiesV2 = @(@{ application = $_.application }) } }) })
        }
        if ($Method -eq 'GET') { $x = @($s.permessi[$idL] | Where-Object { $_.id -eq $idP })[0]; return (& $esci @{ id = $x.id; roles = $x.roles; grantedToIdentitiesV2 = @(@{ application = $x.application }) }) }
        if ($Method -eq 'POST') {
            if ($corpo.ContainsKey('grantedToIdentities')) { & $rifiuta 'grantedToIdentities' }
            $a = if ($corpo.ContainsKey('grantedToV2') -and $corpo.grantedToV2.ContainsKey('application')) { $corpo.grantedToV2.application } else { $null }
            if ($null -eq $a -or -not $a.id -or -not $a.displayName -or $a.displayName -eq $a.id) { & $rifiuta 'grantedToV2.application {id, displayName} mancante' }
            if (@($corpo.roles | Where-Object { @('read', 'write', 'owner', 'fullcontrol') -notcontains $_ }).Count -gt 0) { & $rifiuta 'ruolo' }
            $x = @{ id = (& $nuovoId); roles = @($corpo.roles); application = @{ id = $a.id; displayName = $a.displayName } }
            $s.permessi[$idL] = @($s.permessi[$idL]) + $x; & $salva
            return (& $esci $x)
        }
        if ($Method -eq 'PATCH') { $x = @($s.permessi[$idL] | Where-Object { $_.id -eq $idP })[0]; $x.roles = @($corpo.roles); & $salva; return (& $esci $x) }
    }
    throw "Graph finto: richiesta non prevista $Method $Uri"
}
'@
$fintoFile = Join-Path $lavoro 'GraphFinto.ps1'
Set-Content -LiteralPath $fintoFile -Value $finto -Encoding utf8

$script:Falliti = 0
function Test-Caso { param([string] $Cosa, [bool] $Ok, [string] $Dettaglio = '')
    if (-not $Ok) { $script:Falliti++ }
    Write-Host ('  {0} {1}{2}' -f $(if ($Ok) { 'verde ' } else { 'ROSSO ' }), $Cosa, $(if ($Dettaglio) { " — $Dettaglio" } else { '' })) -ForegroundColor $(if ($Ok) { 'Green' } else { 'Red' })
}
function Invoke-Corsa { param([string[]] $AppGiri)
    if (Test-Path -LiteralPath $registroFile) { Remove-Item -LiteralPath $registroFile }
    $giri = if ($AppGiri) { "-AppGiri $((@($AppGiri) | ForEach-Object { "'$_'" }) -join ',')" } else { '' }
    $comando = ". '$fintoFile' -StatoFile '$statoFile' -RegistroFile '$registroFile'; & '$script' -Sito 'https://esempio.sharepoint.invalid/sites/prova' -Fase Gemella,Lista,Permessi,Verifica $giri -NomeFunctionApp 'funzioni-finte'"
    $uscita = & pwsh -NoProfile -NonInteractive -Command $comando 2>&1 | Out-String
    $codice = $LASTEXITCODE
    $richieste = @(Get-Content -LiteralPath $registroFile | ForEach-Object { $_ | ConvertFrom-Json -AsHashtable })
    return [pscustomobject]@{ Uscita = $uscita; Codice = $codice; Richieste = $richieste }
}

try {
    Write-Host '== 1 · Prima corsa: liste nuove, permessi alle funzioni e a un''app dei giri' -ForegroundColor Cyan
    $c1 = Invoke-Corsa -AppGiri $idGiro1
    Test-Caso 'esce con codice 0' ($c1.Codice -eq 0) "codice $($c1.Codice)"
    Test-Caso 'nessun ERRORE e nessuna verifica NO' ($c1.Uscita -notmatch 'ERRORE|\bNO\b') (($c1.Uscita -split "`n" | Where-Object { $_ -match 'ERRORE|\bNO\b' }) -join ' | ')
    $post1 = @($c1.Richieste | Where-Object { $_.metodo -eq 'POST' -and $_.uri -match '/permissions$' })
    Test-Caso '4 permessi concessi (2 liste × funzioni e app dei giri)' ($post1.Count -eq 4) "$($post1.Count)"
    Test-Caso 'le funzioni hanno read, l''app dei giri write' (
        @($post1 | Where-Object { $_.corpo.grantedToV2.application.id -eq $idFunzioni -and $_.corpo.roles -contains 'read' }).Count -eq 2 -and
        @($post1 | Where-Object { $_.corpo.grantedToV2.application.id -eq $idGiro1 -and $_.corpo.roles -contains 'write' }).Count -eq 2)
    Test-Caso 'il nome nel permesso e'' quello vero, non l''Id' (@($post1 | Where-Object { $_.corpo.grantedToV2.application.displayName -notin @('funzioni-finte', 'giro-finto-uno') }).Count -eq 0)
    $connessione = @($c1.Richieste | Where-Object { $_.metodo -eq 'CONNECT' })[0]
    Test-Caso 'chiede Application.Read.All (per i nomi) insieme a Sites.FullControl.All' ($connessione.ambiti -contains 'Application.Read.All' -and $connessione.ambiti -contains 'Sites.FullControl.All') ($connessione.ambiti -join ', ')

    Write-Host '== 2 · Lo stesso corpo di CreaListeDecisioni.ps1' -ForegroundColor Cyan
    $sorgente = Get-Content -LiteralPath $decisioni -Raw
    $m = [regex]::Match($sorgente, 'Invoke-Mg POST \$base (@\{ roles = @\(''write''\); grantedToV2 = @\{ application = @\{ id = \$appId; displayName = \$nomeId \} \} \})')
    Test-Caso 'trovato il POST dei permessi in CreaListeDecisioni.ps1' $m.Success
    if ($m.Success) {
        $appId = $idGiro1; $nomeId = 'giro-finto-uno'
        $atteso = (Invoke-Expression $m.Groups[1].Value) | ConvertTo-Json -Depth 20 -Compress
        $nostro = @($post1 | Where-Object { $_.corpo.grantedToV2.application.id -eq $idGiro1 })[0].corpo | ConvertTo-Json -Depth 20 -Compress
        # Forma canonica: chiavi in ordine alfabetico a ogni livello (l'ordine delle chiavi non conta per Graph).
        function ConvertTo-Canonico { param($O)
            if ($O -is [System.Collections.IDictionary]) { $r = [ordered]@{}; foreach ($k in @($O.Keys | Sort-Object)) { $r[$k] = ConvertTo-Canonico $O[$k] }; return $r }
            if ($O -is [System.Collections.IList]) { return , @($O | ForEach-Object { ConvertTo-Canonico $_ }) }
            return $O
        }
        $ordina = { param($j) ConvertTo-Canonico ($j | ConvertFrom-Json -AsHashtable) | ConvertTo-Json -Depth 20 -Compress }
        Test-Caso 'corpo identico, a parita'' di app e ruolo' ((& $ordina $atteso) -eq (& $ordina $nostro)) "Decisioni $atteso · GiriEsiti $nostro"
    }

    Write-Host '== 3 · Seconda corsa, tutto gia'' presente' -ForegroundColor Cyan
    $c2 = Invoke-Corsa -AppGiri $idGiro1
    Test-Caso 'esce con codice 0' ($c2.Codice -eq 0) "codice $($c2.Codice)"
    Test-Caso 'nessun ERRORE e nessuna verifica NO' ($c2.Uscita -notmatch 'ERRORE|\bNO\b')
    $scritture = @($c2.Richieste | Where-Object { $_.metodo -in 'POST', 'PATCH' })
    Test-Caso 'nessuna scrittura: niente liste, colonne o permessi nuovi' ($scritture.Count -eq 0) (($scritture | ForEach-Object { "$($_.metodo) $($_.uri)" }) -join ' | ')
    Test-Caso 'dice che le liste esistono gia''' ($c2.Uscita -match "esiste gia'")
    $stato = Get-Content -LiteralPath $statoFile -Raw | ConvertFrom-Json -AsHashtable
    Test-Caso 'sempre 2 liste' (@($stato.liste).Count -eq 2)

    Write-Host '== 4 · Terza corsa con un''app dei giri in piu''' -ForegroundColor Cyan
    $c3 = Invoke-Corsa -AppGiri $idGiro1, $idGiro2
    $post3 = @($c3.Richieste | Where-Object { $_.metodo -eq 'POST' })
    Test-Caso 'esce con codice 0' ($c3.Codice -eq 0) "codice $($c3.Codice)"
    Test-Caso 'solo 2 POST, entrambi per l''app nuova' ($post3.Count -eq 2 -and @($post3 | Where-Object { $_.corpo.grantedToV2.application.id -eq $idGiro2 }).Count -eq 2) "$($post3.Count)"

    Write-Host '== 5 · Il Graph finto rifiuta il corpo vecchio (prova del collaudo)' -ForegroundColor Cyan
    $vecchio = ". '$fintoFile' -StatoFile '$statoFile' -RegistroFile '$registroFile'; try { Invoke-MgGraphRequest -Method POST -Uri 'https://graph.microsoft.com/v1.0/sites/sito-finto/lists/id-1/permissions' -Body (@{ roles = @('read'); grantedToIdentities = @(@{ application = @{ id = '$idFunzioni'; displayName = '$idFunzioni' } }) } | ConvertTo-Json -Depth 9) | Out-Null; 'passato' } catch { 'rifiutato' }"
    $esito = (& pwsh -NoProfile -NonInteractive -Command $vecchio | Out-String).Trim()
    Test-Caso 'il corpo della prima versione dà 400, come con Francesco' ($esito -eq 'rifiutato') $esito
}
finally {
    Remove-Item -LiteralPath $lavoro -Recurse -Force -ErrorAction SilentlyContinue
}

Write-Host ''
if ($script:Falliti -eq 0) { Write-Host 'ESITO: VERDE' -ForegroundColor Green; exit 0 }
Write-Host "ESITO: ROSSO - $script:Falliti controlli falliti" -ForegroundColor Red
exit 1
