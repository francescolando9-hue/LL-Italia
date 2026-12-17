#Requires -Version 7.0
<#
    Lo stato dei giri delle aree (app LL Italia dalla 0.64.0, consegna 0.64.0 parte B §1).

    UNICA fonte delle colonne della lista GiriEsiti (e della gemella GiriEsitiProva): le usano
    CreaListeGiriEsiti.ps1 per crearla e Add-GiroEsito per scriverci. La funzione `giri`
    dell'app (funzioni/src/liste-giri.js) copia i nomi che legge, e il suo collaudo li
    confronta con questo file.

    Dalla 0.67.0 gli esiti stanno nel DATABASE del gruppo (tabella giri.Esiti): ogni area, A FINE
    GIRO, scrive UNA riga con Add-GiroEsito, con la propria app di Entra (certificato, nessuna
    password) che nel database e' membro del ruolo giri_scrittura. La lista di SharePoint resta
    dietro -Archivio Lista, per tornare indietro per un rilascio. Il giro si scrive in PAROLE,
    come lo legge Francesco, mai con un codice: «Controllo delle fatture della sera», non «CF-SERA».

    Esempio, in fondo al giro (server e database dalla configurazione del giro, non dal codice):

        Import-Module '<cartella>\GiriEsiti.psm1'
        Add-GiroEsito -Server $server -Database $database -IdTenant $tenant -IdApplicazione $app `
            -Certificato $certificato -Area 'Fatture' `
            -Giro 'Controllo delle fatture della sera' -Inizio $inizio -Fine (Get-Date) `
            -Esito 'Con avvisi' -Riepilogo '12 fatture lette, 1 da guardare' `
            -DaFare 'Una fattura senza ordine: la guarda chi supervisiona' -CadenzaOre 24

    Un guasto della scrittura NON deve fermare il giro: Add-GiroEsito non lancia eccezioni,
    restituisce $false e scrive il motivo con Write-Warning.
#>
Set-StrictMode -Version Latest

$script:EsitiGiro = @('Ok', 'Con avvisi', 'Fermo')

function Get-NomiListeGiriEsiti {
    param([ValidateSet('Prova', 'Esercizio')][string] $Modalita)
    if ($Modalita -eq 'Prova') { return 'GiriEsitiProva' }
    return 'GiriEsiti'
}

function Get-DefinizioneGiriEsiti {
    <# Le colonne, nell'ordine. Title e' la corsa: «Area|Giro|AAAAMMGGHHMM», unica e indicizzata. #>
    return @(
        [pscustomobject]@{ Nome = 'Title'; Tipo = 'testo'; Intestazione = 'Corsa'; Indice = $true; Unica = $true }
        [pscustomobject]@{ Nome = 'Area'; Tipo = 'testo'; Indice = $true }
        [pscustomobject]@{ Nome = 'Giro'; Tipo = 'testo'; Indice = $false }
        [pscustomobject]@{ Nome = 'Inizio'; Tipo = 'dataora'; Indice = $true }
        [pscustomobject]@{ Nome = 'Fine'; Tipo = 'dataora'; Indice = $false }
        [pscustomobject]@{ Nome = 'Esito'; Tipo = 'scelta'; Scelte = @('Ok', 'Con avvisi', 'Fermo'); Indice = $false }
        [pscustomobject]@{ Nome = 'Riepilogo'; Tipo = 'nota'; Indice = $false }
        [pscustomobject]@{ Nome = 'DaFare'; Tipo = 'nota'; Indice = $false }
        [pscustomobject]@{ Nome = 'UltimoAggiornamento'; Tipo = 'dataora'; Indice = $false }
        [pscustomobject]@{ Nome = 'CadenzaOre'; Tipo = 'numero'; Indice = $false }
    )
}

function ConvertTo-ColonnaGiriGraph {
    <# La definizione di una colonna per Graph (POST sites/{id}/lists/{id}/columns). #>
    param($Campo)
    $c = [ordered]@{ name = $Campo.Nome; displayName = $Campo.Nome; indexed = [bool]$Campo.Indice }
    switch ($Campo.Tipo) {
        'testo'   { $c.text = @{ maxLength = 255 } }
        'nota'    { $c.text = @{ allowMultipleLines = $true; linesForEditing = 4; textType = 'plain' } }
        'dataora' { $c.dateTime = @{ format = 'dateTime'; displayAs = 'standard' } }
        'numero'  { $c.number = @{ decimalPlaces = 'automatic' } }
        'scelta'  { $c.choice = @{ choices = @($Campo.Scelte); displayAs = 'dropDownMenu'; allowTextEntry = $false } }
        default   { throw "tipo di colonna sconosciuto: $($Campo.Tipo)" }
    }
    return $c
}

function Add-GiroEsitoLista {
    <#
        Il ramo di prima della 0.67.0, che resta per un rilascio per tornare indietro
        (Add-GiroEsito -Archivio Lista). Scrive la riga di fine giro nella lista di SharePoint.
        La connessione a Graph c'e' gia' (Connect-MgGraph app-only del giro). Restituisce $true
        se la riga c'e' (scritta ora o gia' presente per la stessa corsa), $false se no; non
        lancia eccezioni.
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)] [string] $IdSito,
        [Parameter(Mandatory)] [string] $IdLista,
        [Parameter(Mandatory)] [string] $Area,
        [Parameter(Mandatory)] [string] $Giro,
        [Parameter(Mandatory)] [datetime] $Inizio,
        [datetime] $Fine = (Get-Date),
        [Parameter(Mandatory)] [ValidateSet('Ok', 'Con avvisi', 'Fermo')] [string] $Esito,
        [string] $Riepilogo = '',
        [string] $DaFare = '',
        [double] $CadenzaOre = 24
    )
    try {
        if ($Giro -cmatch '^[A-Z0-9_-]{2,12}$') { Write-Warning "Il giro va scritto in parole, non col codice: '$Giro'." }
        $corsa = '{0}|{1}|{2}' -f $Area, $Giro, $Inizio.ToString('yyyyMMddHHmm')
        if ($corsa.Length -gt 255) { $corsa = $corsa.Substring(0, 255) }
        $campi = [ordered]@{
            Title               = $corsa
            Area                = $Area
            Giro                = $Giro
            Inizio              = $Inizio.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
            Fine                = $Fine.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
            Esito               = $Esito
            Riepilogo           = $(if ($Riepilogo.Length -gt 1000) { $Riepilogo.Substring(0, 1000) } else { $Riepilogo })
            DaFare              = $(if ($DaFare.Length -gt 1000) { $DaFare.Substring(0, 1000) } else { $DaFare })
            UltimoAggiornamento = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
            CadenzaOre          = $CadenzaOre
        }
        $corpo = @{ fields = $campi } | ConvertTo-Json -Depth 5
        Invoke-MgGraphRequest -Method POST -Uri "https://graph.microsoft.com/v1.0/sites/$IdSito/lists/$IdLista/items" `
            -Body $corpo -ContentType 'application/json' -OutputType PSObject | Out-Null
        return $true
    }
    catch {
        # La stessa corsa scritta due volte: Title e' unica, la riga c'e' gia'.
        if ("$($_.Exception.Message) $($_.ErrorDetails)" -match 'unique|duplicat|univoc') { return $true }
        Write-Warning "Riga di fine giro non scritta in GiriEsiti: $($_.Exception.Message)"
        return $false
    }
}

# --- Il database (0.67.0) ----------------------------------------------------------------------
# Gli esiti stanno in `giri.Esiti` del database del gruppo (consegna del database d'esercizio).
# Nessuna password: l'app di Entra dell'area si presenta col CERTIFICATO (stessa asserzione di
# Connect-MgGraph app-only, ambito `https://database.windows.net/.default`) e il database la
# riconosce come utente del ruolo `giri_scrittura`. Client: System.Data.SqlClient di PowerShell 7,
# niente da installare. Il token vive in memoria, mai in file o registri.
$script:AmbitoDatabase = 'https://database.windows.net/.default'

function ConvertTo-Base64Url {
    param([byte[]] $Byte)
    return [Convert]::ToBase64String($Byte).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

function Get-TokenDatabase {
    <#
        Token app-only per il database: client_credentials con asserzione firmata dal certificato
        dell'area (RS256, x5t = impronta del certificato). Lancia se non riesce (la chiama
        Add-GiroEsito dentro il suo try).
    #>
    param(
        [Parameter(Mandatory)] [string] $IdTenant,
        [Parameter(Mandatory)] [string] $IdApplicazione,
        [Parameter(Mandatory)] [System.Security.Cryptography.X509Certificates.X509Certificate2] $Certificato
    )
    $punto = "https://login.microsoftonline.com/$IdTenant/oauth2/v2.0/token"
    $adesso = [DateTimeOffset]::UtcNow
    $testa = @{ alg = 'RS256'; typ = 'JWT'; x5t = (ConvertTo-Base64Url $Certificato.GetCertHash()) } | ConvertTo-Json -Compress
    $corpoJwt = @{
        aud = $punto; iss = $IdApplicazione; sub = $IdApplicazione; jti = [guid]::NewGuid().ToString()
        nbf = $adesso.ToUnixTimeSeconds(); exp = $adesso.AddMinutes(10).ToUnixTimeSeconds()
    } | ConvertTo-Json -Compress
    $daFirmare = (ConvertTo-Base64Url ([Text.Encoding]::UTF8.GetBytes($testa))) + '.' + (ConvertTo-Base64Url ([Text.Encoding]::UTF8.GetBytes($corpoJwt)))
    $chiave = [System.Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($Certificato)
    if ($null -eq $chiave) { throw 'il certificato non ha la chiave privata' }
    $firma = $chiave.SignData([Text.Encoding]::UTF8.GetBytes($daFirmare), [System.Security.Cryptography.HashAlgorithmName]::SHA256, [System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
    # -TimeoutSec: in PowerShell 7 il predefinito 0 e' un'attesa senza limite.
    $r = Invoke-RestMethod -Method POST -Uri $punto -TimeoutSec 30 -ContentType 'application/x-www-form-urlencoded' -Body @{
        grant_type = 'client_credentials'; client_id = $IdApplicazione; scope = $script:AmbitoDatabase
        client_assertion_type = 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer'
        client_assertion = $daFirmare + '.' + (ConvertTo-Base64Url $firma)
    }
    return [string]$r.access_token
}

function Invoke-ScritturaEsitoDatabase {
    <#
        UNICO punto del modulo che arriva alla rete del database (dopo ACET puo' cambiare):
        apre la connessione col token, fa il MERGE su Title e la chiude. Se il database e' in
        pausa (solo ProvaDati, gratuito) riprova fino a $AttesaMassimaSecondi secondi; predefinito 0 =
        nessuna attesa di risveglio, un tentativo solo (una pausa di 5 s piu' il timeout di 15 s
        farebbero aspettare il giro circa 35 s con 20). Qui 0 NON vuol dire «senza limite»: i limiti
        verso il database sono sempre finiti e scritti, 15 s per la connessione e 30 s per il comando
        (per SqlClient CommandTimeout 0 sarebbe infinito; il collaudo giri-database lo controlla).
    #>
    param(
        [Parameter(Mandatory)] [string] $Server, [Parameter(Mandatory)] [string] $Database,
        [Parameter(Mandatory)] [string] $Tabella, [Parameter(Mandatory)] [string] $Token,
        [Parameter(Mandatory)] [hashtable] $Campi, [int] $AttesaMassimaSecondi = 0
    )
    if ($Tabella -notmatch '^[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*$') { throw "nome di tabella non ammesso: '$Tabella'" }
    $cs = "Server=tcp:$Server,1433;Database=$Database;Encrypt=True;TrustServerCertificate=False;Connection Timeout=15"
    $orologio = [System.Diagnostics.Stopwatch]::StartNew()
    while ($true) {
        $conn = New-Object System.Data.SqlClient.SqlConnection $cs
        $conn.AccessToken = $Token
        try { $conn.Open(); break }
        catch {
            $conn.Dispose()
            if ($orologio.Elapsed.TotalSeconds -ge $AttesaMassimaSecondi) { throw }
            Start-Sleep -Seconds 5
        }
    }
    try {
        $testo = @"
MERGE $Tabella WITH (HOLDLOCK) AS t
USING (SELECT @Title AS Title) AS s ON t.Title = s.Title
WHEN MATCHED THEN UPDATE SET Area = @Area, Giro = @Giro, Inizio = @Inizio, Fine = @Fine, Esito = @Esito,
    Riepilogo = @Riepilogo, DaFare = @DaFare, UltimoAggiornamento = @UltimoAggiornamento, CadenzaOre = @CadenzaOre
WHEN NOT MATCHED THEN INSERT (Title, Area, Giro, Inizio, Fine, Esito, Riepilogo, DaFare, UltimoAggiornamento, CadenzaOre)
    VALUES (@Title, @Area, @Giro, @Inizio, @Fine, @Esito, @Riepilogo, @DaFare, @UltimoAggiornamento, @CadenzaOre);
"@
        $cmd = $conn.CreateCommand(); $cmd.CommandText = $testo; $cmd.CommandTimeout = 30
        foreach ($k in $Campi.Keys) { [void]$cmd.Parameters.AddWithValue("@$k", $(if ($null -eq $Campi[$k]) { [DBNull]::Value } else { $Campi[$k] })) }
        [void]$cmd.ExecuteNonQuery()
    }
    finally { $conn.Dispose() }
}

function Add-GiroEsito {
    <#
        Scrive la riga di fine giro. Restituisce $true se la riga c'e' (scritta ora o aggiornata
        per la stessa corsa: MERGE su Title), $false se no; non lancia eccezioni.

        -Archivio Database (predefinito, dalla 0.67.0): scrive in `giri.Esiti`. Serve il server e
        il database (-Server, -Database; mai scritti nel codice) e un token: o -Token, oppure
        -IdTenant, -IdApplicazione e -Certificato (l'app di Entra dell'area, col certificato).
        -Archivio Lista (resta per un rilascio, per tornare indietro): la lista di SharePoint via
        Graph, con -IdSito e -IdLista e la connessione app-only gia' fatta dal giro.
    #>
    [CmdletBinding()]
    param(
        [ValidateSet('Database', 'Lista')] [string] $Archivio = 'Database',
        [string] $Server, [string] $Database, [string] $Tabella = 'giri.Esiti',
        [string] $Token, [string] $IdTenant, [string] $IdApplicazione,
        [System.Security.Cryptography.X509Certificates.X509Certificate2] $Certificato,
        [int] $AttesaMassimaSecondi = 0,
        [string] $IdSito, [string] $IdLista,
        [Parameter(Mandatory)] [string] $Area,
        [Parameter(Mandatory)] [string] $Giro,
        [Parameter(Mandatory)] [datetime] $Inizio,
        [datetime] $Fine = (Get-Date),
        [Parameter(Mandatory)] [ValidateSet('Ok', 'Con avvisi', 'Fermo')] [string] $Esito,
        [string] $Riepilogo = '',
        [string] $DaFare = '',
        [double] $CadenzaOre = 24
    )
    if ($Archivio -eq 'Lista') {
        if (-not $IdSito -or -not $IdLista) { Write-Warning 'Riga di fine giro non scritta: per la lista servono -IdSito e -IdLista.'; return $false }
        return (Add-GiroEsitoLista -IdSito $IdSito -IdLista $IdLista -Area $Area -Giro $Giro -Inizio $Inizio -Fine $Fine `
                -Esito $Esito -Riepilogo $Riepilogo -DaFare $DaFare -CadenzaOre $CadenzaOre)
    }
    try {
        if ($Giro -cmatch '^[A-Z0-9_-]{2,12}$') { Write-Warning "Il giro va scritto in parole, non col codice: '$Giro'." }
        if (-not $Server -or -not $Database) { throw 'servono -Server e -Database' }
        $corsa = '{0}|{1}|{2}' -f $Area, $Giro, $Inizio.ToString('yyyyMMddHHmm')
        if ($corsa.Length -gt 255) { $corsa = $corsa.Substring(0, 255) }
        $campi = @{
            Title = $corsa; Area = $Area; Giro = $Giro
            Inizio = $Inizio.ToUniversalTime(); Fine = $Fine.ToUniversalTime()
            Esito = $Esito
            Riepilogo = $(if ($Riepilogo.Length -gt 1000) { $Riepilogo.Substring(0, 1000) } else { $Riepilogo })
            DaFare = $(if ($DaFare.Length -gt 1000) { $DaFare.Substring(0, 1000) } else { $DaFare })
            UltimoAggiornamento = (Get-Date).ToUniversalTime()
            CadenzaOre = [decimal]$CadenzaOre
        }
        if (-not $Token) {
            if (-not $IdTenant -or -not $IdApplicazione -or $null -eq $Certificato) { throw 'serve -Token, oppure -IdTenant, -IdApplicazione e -Certificato' }
            $Token = Get-TokenDatabase -IdTenant $IdTenant -IdApplicazione $IdApplicazione -Certificato $Certificato
        }
        Invoke-ScritturaEsitoDatabase -Server $Server -Database $Database -Tabella $Tabella -Token $Token -Campi $campi -AttesaMassimaSecondi $AttesaMassimaSecondi
        return $true
    }
    catch {
        Write-Warning "Riga di fine giro non scritta nel database: $($_.Exception.Message)"
        return $false
    }
}

# --- Permessi sulle liste (0.64.0) ------------------------------------------------------------
# Stesso corpo e stesso giro di strumenti/decisioni/CreaListeDecisioni.ps1 (Set-PermessoFunzioni),
# che con Francesco ha funzionato: POST con grantedToV2.application {id, displayName}, col nome
# vero dell'identita' e non il suo Id; i ruoli si leggono permesso per permesso (l'elenco non li
# porta sempre); se l'app ha gia' un permesso si cambia il ruolo con PATCH, non se ne crea un
# secondo. Cosi' la seconda corsa, con liste e permessi gia' presenti, non fa doppioni.
# La prima versione mandava grantedToIdentities con l'Id al posto del nome: Graph rispondeva
# 400 Bad Request (10/12/2026, corsa di Francesco).
$script:Graph = 'https://graph.microsoft.com/v1.0'
function Get-ValoreGiri { param($O, [string] $N) if ($null -eq $O) { return $null }; if ($O -is [System.Collections.IDictionary]) { if ($O.Contains($N)) { return $O[$N] }; return $null }; if ($null -eq $O.PSObject.Properties[$N]) { return $null }; return $O.$N }
function Invoke-GraphGiri { param([string] $Metodo, [string] $Percorso, $Corpo = $null)
    $p = @{ Method = $Metodo; Uri = "$script:Graph/$Percorso"; OutputType = 'PSObject' }
    if ($null -ne $Corpo) { $p.Body = ($Corpo | ConvertTo-Json -Depth 20); $p.ContentType = 'application/json' }
    return Invoke-MgGraphRequest @p
}
function Get-TuttiGiri { param([string] $Percorso)
    $tutti = @(); $dopo = "$script:Graph/$Percorso"
    while ($dopo) {
        $r = Invoke-MgGraphRequest -Method GET -Uri $dopo -OutputType PSObject
        $tutti += @(Get-ValoreGiri $r 'value')
        $dopo = [string](Get-ValoreGiri $r '@odata.nextLink')
    }
    return $tutti
}
function Get-IdApplicazioniPermesso {
    param($Permesso)
    $ids = @()
    foreach ($n in 'grantedToIdentitiesV2', 'grantedToIdentities') { foreach ($g in @(Get-ValoreGiri $Permesso $n)) { $a = Get-ValoreGiri $g 'application'; if ($a) { $ids += [string](Get-ValoreGiri $a 'id') } } }
    $g2 = Get-ValoreGiri $Permesso 'grantedToV2'; if ($g2) { $a = Get-ValoreGiri $g2 'application'; if ($a) { $ids += [string](Get-ValoreGiri $a 'id') } }
    return @($ids | Where-Object { $_ -ne '' })
}
function Resolve-IdentitaGiri {
    <# appId -> { appId, displayName } dalle identita' del tenant (Application.Read.All). #>
    param([string] $AppId)
    $filtro = [uri]::EscapeDataString("appId eq '$AppId'")
    $t = @(Get-ValoreGiri (Invoke-GraphGiri GET "servicePrincipals?`$filter=$filtro&`$select=appId,displayName") 'value')
    if ($t.Count -ne 1) { throw "identita' con appId $AppId`: trovate $($t.Count), attesa 1" }
    return [pscustomobject]@{ appId = [string](Get-ValoreGiri $t[0] 'appId'); displayName = [string](Get-ValoreGiri $t[0] 'displayName') }
}
function Get-RuoliListaGiri {
    <# appId -> ruoli, letti permesso per permesso. #>
    param([string] $IdSito, [string] $IdLista)
    $base = "sites/$IdSito/lists/$IdLista/permissions"
    $mappa = @{}
    foreach ($p in @(Get-TuttiGiri $base)) {
        $ruoli = @(Get-ValoreGiri (Invoke-GraphGiri GET "$base/$((Get-ValoreGiri $p 'id'))") 'roles')
        foreach ($id in @(Get-IdApplicazioniPermesso $p)) { $mappa[$id] = @(@($mappa[$id]) + $ruoli | Where-Object { $_ }) }
    }
    return $mappa
}
function Set-PermessoListaGiri {
    <#
        Da' a un'identita' il ruolo su una lista, senza doppioni. Ruolo 'read' o 'write'; chi ha gia'
        un ruolo uguale o piu' alto (write, owner, fullcontrol) resta com'e'. Restituisce la frase per
        lo schermo.
    #>
    param([string] $IdSito, [string] $IdLista, [string] $NomeLista, $Identita, [ValidateSet('read', 'write')][string] $Ruolo)
    $appId = [string](Get-ValoreGiri $Identita 'appId')
    $nome = [string](Get-ValoreGiri $Identita 'displayName')
    $base = "sites/$IdSito/lists/$IdLista/permissions"
    $suoi = @(Get-TuttiGiri $base | Where-Object { @(Get-IdApplicazioniPermesso $_) -contains $appId })
    if ($suoi.Count -eq 0) {
        Invoke-GraphGiri POST $base @{ roles = @($Ruolo); grantedToV2 = @{ application = @{ id = $appId; displayName = $nome } } } | Out-Null
        return "${NomeLista}: ruolo $Ruolo concesso a «$nome»"
    }
    $bastano = if ($Ruolo -eq 'read') { @('read', 'write', 'owner', 'fullcontrol') } else { @('write', 'owner', 'fullcontrol') }
    $frasi = @()
    foreach ($p in $suoi) {
        $idP = [string](Get-ValoreGiri $p 'id')
        $ruoli = @(Get-ValoreGiri (Invoke-GraphGiri GET "$base/$idP") 'roles')
        if (@($ruoli | Where-Object { $bastano -contains $_ }).Count -gt 0) { $frasi += "${NomeLista}: «$nome» ha gia' $($ruoli -join ',')" }
        else {
            Invoke-GraphGiri PATCH "$base/$idP" @{ roles = @($Ruolo) } | Out-Null
            $frasi += "${NomeLista}: ruolo di «$nome» portato da $($ruoli -join ',') a $Ruolo"
        }
    }
    return ($frasi -join '; ')
}

Export-ModuleMember -Function Get-NomiListeGiriEsiti, Get-DefinizioneGiriEsiti, ConvertTo-ColonnaGiriGraph, Add-GiroEsito, Add-GiroEsitoLista, Get-TokenDatabase, `
    Get-IdApplicazioniPermesso, Resolve-IdentitaGiri, Get-RuoliListaGiri, Set-PermessoListaGiri
