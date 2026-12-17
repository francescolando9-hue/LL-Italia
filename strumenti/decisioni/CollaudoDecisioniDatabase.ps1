#Requires -Version 7.0
<#
    Collaudo della parte PowerShell delle Decisioni sul database (0.68.0). Non tocca la rete né Azure né il negozio dei
    certificati: il certificato è finto, creato in memoria, e la richiesta del token non parte (Invoke-RestMethod è
    sostituito da una funzione che registra la richiesta). Lo lancia funzioni/collaudi/decisioni-database.test.js.

    PREVISIONE, scritta prima di girarlo: 8 controlli, tutti OK; esce con 0. Una riga per controllo, «OK» o «NO».
    Dal 17/12 (file d'accesso, -Configurazione): 15 controlli, tutti OK. Dopo i rilievi del revisore (testo troppo lungo,
    ora ISO, frasi degli errori del database, valore non testo nel file d'accesso): 19 controlli, tutti OK. I file d'accesso guasti si scrivono in
    collaudi/materiale/accesso-decisioni (ignorata da git) e si riscrivono a ogni giro.
#>
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$qui = $PSScriptRoot
$fallite = 0
function Test-Punto { param([string] $Cosa, [bool] $Esito, [string] $Dettaglio = '')
    if ($Esito) { Write-Host "OK $Cosa" } else { Write-Host "NO $Cosa $Dettaglio"; $script:fallite++ }
}

# 1. I due file si leggono senza errori.
foreach ($f in 'ScriviDecisione.ps1', 'Decisioni.psm1') {
    $errori = $null; [void][System.Management.Automation.Language.Parser]::ParseFile((Join-Path $qui $f), [ref]$null, [ref]$errori)
    Test-Punto "parser $f" (@($errori).Count -eq 0) (@($errori) -join '; ')
}

# 2. -Archivio obbligatorio, senza valore predefinito, solo database o lista.
$ast = [System.Management.Automation.Language.Parser]::ParseFile((Join-Path $qui 'ScriviDecisione.ps1'), [ref]$null, [ref]$null)
$p = $ast.ParamBlock.Parameters | Where-Object { $_.Name.VariablePath.UserPath -eq 'Archivio' }
$obbligatorio = @($p.Attributes | Where-Object { $_.TypeName.Name -eq 'Parameter' -and $_.NamedArguments.ArgumentName -contains 'Mandatory' }).Count -eq 1
$scelte = @($p.Attributes | Where-Object { $_.TypeName.Name -eq 'ValidateSet' } | ForEach-Object { $_.PositionalArguments.Value })
Test-Punto '-Archivio obbligatorio, senza predefinito, database|lista' ($null -ne $p -and $obbligatorio -and $null -eq $p.DefaultValue -and (($scelte | Sort-Object) -join ',') -eq 'database,lista')

# 3. I parametri della procedura: nomi, ordine, tipi e valori.
Import-Module (Join-Path $qui 'Decisioni.psm1') -Force
$campi = New-CampiDecisione -Domanda 'Si prova la decisione finta?' -Contesto 'Riga inventata per il collaudo.' -Opzioni 'Sì | parte', 'No' `
    -Consigliata 1 -Perche 'È una prova.' -Area 'Prova' -ChiDecide 'Persona Uno' -Scadenza ([datetime]'2026-12-11') -Riservata -ScrittaDa 'Collaudo'
$chiave = [guid]'00000000-0000-4000-8000-000000000068'
$par = @(ConvertTo-ParametriDecisioneDatabase -Campi $campi -Chiave $chiave)
$nomi = ($par | ForEach-Object Nome) -join ','
Test-Punto 'parametri nell''ordine della procedura' ($nomi -eq 'Chiave,Title,Argomento,Contesto,Opzioni,Consigliata,Perche,Area,ChiDecide,Scadenza,Sblocca,Riservata,ScrittaDa') $nomi
$v = @{}; foreach ($x in $par) { $v[$x.Nome] = $x }
$tipiOk = $v.Chiave.Tipo -eq 'UniqueIdentifier' -and $v.Consigliata.Tipo -eq 'TinyInt' -and $v.Scadenza.Tipo -eq 'Date' -and $v.Riservata.Tipo -eq 'Bit' -and $v.Title.Tipo -eq 'NVarChar'
$valoriOk = $v.Chiave.Valore -eq $chiave -and $v.Scadenza.Valore -is [datetime] -and $v.Scadenza.Valore.ToString('yyyy-MM-dd') -eq '2026-12-11' -and $v.Riservata.Valore -eq $true -and $null -eq $v.Argomento.Valore -and $null -eq $v.Sblocca.Valore
Test-Punto 'tipi e valori dei parametri' ($tipiOk -and $valoriOk)
foreach ($t in ($par | ForEach-Object Tipo | Sort-Object -Unique)) { [void][System.Data.SqlDbType]$t }

# 4. Il token col certificato finto: asserzione firmata dal certificato, ambito del database, nessuna rete.
Import-Module (Join-Path $qui '..\..\funzioni\strumenti\GiriEsiti.psm1') -Force
$rsa = [System.Security.Cryptography.RSA]::Create(2048)
$richiestaCert = [System.Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=CollaudoDecisioniFinto', $rsa, [System.Security.Cryptography.HashAlgorithmName]::SHA256, [System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
$cert = $richiestaCert.CreateSelfSigned([DateTimeOffset]::UtcNow.AddMinutes(-5), [DateTimeOffset]::UtcNow.AddHours(1))
$global:RichiestaTokenFinta = $null
function global:Invoke-RestMethod { param($Method, $Uri, $TimeoutSec, $ContentType, $Body) $global:RichiestaTokenFinta = @{ Uri = $Uri; Body = $Body; TimeoutSec = $TimeoutSec }; return [pscustomobject]@{ access_token = 'TOKEN-FINTO' } }
try { $tok = Get-TokenDatabase -IdTenant 'tenant-finto' -IdApplicazione 'app-finta' -Certificato $cert }
finally { Remove-Item Function:\Invoke-RestMethod }
$r = $global:RichiestaTokenFinta
$pezzi = ([string]$r.Body.client_assertion).Split('.')
$daB64 = { param($s) $t = $s.Replace('-', '+').Replace('_', '/'); switch ($t.Length % 4) { 2 { $t += '==' } 3 { $t += '=' } }; [Convert]::FromBase64String($t) }
$testa = [Text.Encoding]::UTF8.GetString((& $daB64 $pezzi[0])) | ConvertFrom-Json
$firmaOk = $rsa.VerifyData([Text.Encoding]::UTF8.GetBytes($pezzi[0] + '.' + $pezzi[1]), (& $daB64 $pezzi[2]), [System.Security.Cryptography.HashAlgorithmName]::SHA256, [System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
$x5tOk = $testa.x5t -eq ([Convert]::ToBase64String($cert.GetCertHash()).TrimEnd('=').Replace('+', '-').Replace('/', '_'))
Test-Punto 'token col certificato finto: asserzione firmata, x5t, ambito del database, limite di tempo' (
    $tok -eq 'TOKEN-FINTO' -and $firmaOk -and $x5tOk -and $r.Body.scope -eq 'https://database.windows.net/.default' -and $r.Body.client_id -eq 'app-finta' -and
    $r.Uri -eq 'https://login.microsoftonline.com/tenant-finto/oauth2/v2.0/token' -and [int]$r.TimeoutSec -gt 0)

# 5. Senza file d'accesso e impronta, -Archivio database si ferma prima di ogni rete, e dice cosa manca.
# Con -File la virgola non fa un elenco: il figlio si lancia con -Command.
$base = "& '$(Join-Path $qui 'ScriviDecisione.ps1')' -Archivio database -Domanda 'Prova?' -Contesto 'c' -Opzioni 'A','B' -Consigliata 1 -Perche 'p' -Area 'Prova' -ChiDecide 'Persona Uno' -ScrittaDa 'Collaudo'"
$schermo = & pwsh -NoProfile -Command $base 2>&1 | Out-String
Test-Punto '-Archivio database senza -Configurazione: si ferma e dice cosa manca' ($LASTEXITCODE -ne 0 -and $schermo -match 'mancano: -Configurazione, -ImprontaCertificato') $schermo.Trim()

# 5 bis. Il file d'accesso d'esempio si legge: quattro valori, nient'altro.
$esempio = Join-Path $qui 'DecisioniAccessoEsempio.json'
$a = Read-AccessoDecisioniDatabase -Percorso $esempio
Test-Punto 'file d''accesso d''esempio: IdTenant, IdApplicazione, Server, Database' (
    (($a.PSObject.Properties.Name) -join ',') -eq 'IdTenant,IdApplicazione,Server,Database' -and $a.Server -eq 'server-finto.database.invalid' -and $a.Database -eq 'DatabaseFinto')

# 5 ter. Un caso, una frase: file assente, JSON guasto, chiave in più, chiave mancante, identificativo non valido.
$cartella = Join-Path $qui '..\..\collaudi\materiale\accesso-decisioni'
[void](New-Item -ItemType Directory -Force -Path $cartella)
$giusto = Get-Content -LiteralPath $esempio -Raw | ConvertFrom-Json -AsHashtable
$casi = [ordered]@{
    'file assente'           = @{ Testo = $null; Frase = "file d'accesso del database non trovato" }
    'JSON guasto'            = @{ Testo = '{ "IdTenant": '; Frase = "non è un JSON valido" }
    'chiave in più'          = @{ Testo = (($giusto + @{ Segreto = 'x' }) | ConvertTo-Json); Frase = 'chiavi non previste: Segreto' }
    'chiave mancante'        = @{ Testo = (@{ IdTenant = $giusto.IdTenant; IdApplicazione = $giusto.IdApplicazione; Server = $giusto.Server } | ConvertTo-Json); Frase = 'mancano: Database' }
    'identificativo guasto'  = @{ Testo = (@{ IdTenant = 'non-un-id'; IdApplicazione = $giusto.IdApplicazione; Server = $giusto.Server; Database = $giusto.Database } | ConvertTo-Json); Frase = 'IdTenant non è un identificativo' }
    'valore non testo'       = @{ Testo = (@{ IdTenant = $giusto.IdTenant; IdApplicazione = $giusto.IdApplicazione; Server = $giusto.Server; Database = 42 } | ConvertTo-Json); Frase = 'non sono testo fra virgolette: Database' }
}
$n = 0
foreach ($caso in $casi.GetEnumerator()) {
    $n++
    $f = Join-Path $cartella "caso$n.json"
    if ($null -ne $caso.Value.Testo) { Set-Content -LiteralPath $f -Value $caso.Value.Testo -Encoding utf8 } else { $f = Join-Path $cartella 'non-esiste.json' }
    $messaggio = ''
    try { [void](Read-AccessoDecisioniDatabase -Percorso $f) } catch { $messaggio = $_.Exception.Message }
    Test-Punto "file d'accesso, $($caso.Key): la sua frase" ($messaggio.Contains($caso.Value.Frase)) $messaggio
}

# 5 quater. Con il file d'esempio e un'impronta che non c'è: legge il file, poi si ferma sul certificato, senza rete.
$schermo = & pwsh -NoProfile -Command "$base -Configurazione '$esempio' -ImprontaCertificato '0000000000000000000000000000000000000000'" 2>&1 | Out-String
Test-Punto '-Configurazione letta, certificato assente: si ferma prima della rete' ($LASTEXITCODE -ne 0 -and $schermo -match 'certificato non trovato nel negozio') $schermo.Trim()

# 5 quinquies (dal 17/12, rilievi del revisore). Un testo più lungo della sua colonna si ferma con la frase, mai troncato.
$lungo = New-CampiDecisione -Domanda 'Si prova la decisione finta?' -Contesto ('c' * 4001) -Opzioni 'Sì', 'No' -Consigliata 1 -Perche 'p' -Area 'Prova' -ChiDecide 'Persona Uno' -ScrittaDa 'Collaudo'
$messaggio = ''
try { [void](ConvertTo-ParametriDecisioneDatabase -Campi $lungo -Chiave $chiave) } catch { $messaggio = $_.Exception.Message }
Test-Punto 'testo troppo lungo: si ferma prima della rete e dice quale' ($messaggio -match 'testo troppo lungo per il database' -and $messaggio -match 'Contesto \(4001 caratteri, al più 4000\)') $messaggio

# 5 sexies. Le ore lette dal database: ISO in UTC con Z, anche su un PC in italiano.
$prima = [Globalization.CultureInfo]::CurrentCulture
try {
    [Globalization.CultureInfo]::CurrentCulture = [Globalization.CultureInfo]::new('it-IT')
    $letta = ConvertTo-ValoreLetto ([datetime]::new(2026, 12, 10, 9, 0, 0, [DateTimeKind]::Unspecified))
}
finally { [Globalization.CultureInfo]::CurrentCulture = $prima }
Test-Punto 'ora letta dal database: 2026-12-10T09:00:00Z, senza la lingua del PC' ($letta -eq '2026-12-10T09:00:00Z' -and $null -eq (ConvertTo-ValoreLetto ([DBNull]::Value))) $letta

# 5 septies. Un caso, una frase, per gli errori del database: frasi diverse per casi diversi, col numero fra parentesi.
# Dizionario semplice, non [ordered]: con chiavi intere [ordered] leggerebbe $numeri[2] come posizione, non come chiave.
$numeri = @{ 18456 = 'accesso'; 916 = 'entrare'; 229 = 'permesso'; 2812 = 'procedura'; 208 = 'tabella'; 2628 = 'più lungo'; 547 = 'rifiutato i dati'; -2 = 'limite di tempo'; 53 = 'non si raggiunge'; 99999 = 'non previsto' }
$frasi = @{}
foreach ($n in $numeri.Keys) { $frasi[$n] = Get-FraseErroreDatabaseDecisioni -Numero $n -Messaggio 'messaggio tecnico' -Cosa 'decisioni.ScriviDecisione' }
$ognuna = @($numeri.Keys | Where-Object { -not ($frasi[$_] -match [regex]::Escape($numeri[$_]) -and $frasi[$_] -match "\(numero $_\: messaggio tecnico\)$") })
$casiFrasi = @($frasi.Values | ForEach-Object { ($_ -split ' \(numero ')[0] } | Sort-Object -Unique)
Test-Punto 'errori del database: una frase per caso, numero e messaggio fra parentesi' ($ognuna.Count -eq 0 -and $casiFrasi.Count -eq $numeri.Count) (($ognuna | ForEach-Object { $frasi[$_] }) -join ' | ')

# 6. Limiti finiti verso il database nel modulo.
$testo = Get-Content -LiteralPath (Join-Path $qui 'Decisioni.psm1') -Raw
Test-Punto 'limiti finiti: connessione 15 s, comando 30 s' ($testo -match 'Connection Timeout=15' -and $testo -match '\$cmd\.CommandTimeout = 30' -and $testo -notmatch 'CommandTimeout = 0')

Write-Host "Finito: $fallite controlli NO."
exit $(if ($fallite -eq 0) { 0 } else { 1 })
