#Requires -Version 7.0
<#
.SYNOPSIS
    Collaudo di fasi e attivita sul database: CodificaDatabase.sql, Codifica.psm1, CodificaCarica.ps1,
    CodificaConfronta.ps1. Dati inventati, nessun accesso a niente (niente database, niente liste).

.DESCRIPTION
    A  il file SQL: solo ASCII; nessun nome di server o identificativo; 9 permessi e nessun DELETE,
       INSERT o UPDATE diretto; numeri di errore unici; differenze cercate in binario.
    B  i tre script e il modulo: solo ASCII, nessun nome di server o identificativo.
    C  master inventato: -Prova stampa la previsione giusta, senza connessione.
    D  copia ferma: impronta = SHA-256 dei byte del file; BOM accettato; byte non UTF-8 rifiutati.
    E  -Prova rossa su master guasti messi apposta (uno per caso), anche su un cambio di sole maiuscole.
    F  carico con un database finto: ordine delle procedure, testo e impronta mandati, previsione
       rispettata (0), numeri diversi (5), procedura che si ferma (4).
    G  confronto: uguale (0); attivita rinominata (1); cambio di sole maiuscole (1); riga uscita dal
       master (1); liste con differenze note (stampate, codice 0).
    H  facoltativo, con -CartellaMasterVera: -Prova sul master vero (solo lettura del file).

    Si lancia:  pwsh -NoProfile -File .\CollaudoCodifica.ps1 [-CartellaMasterVera <cartella>]
#>
param([string] $CartellaMasterVera)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$qui = $PSScriptRoot
$sqlFile = Join-Path $qui 'CodificaDatabase.sql'
$carica = Join-Path $qui 'CodificaCarica.ps1'
$confronta = Join-Path $qui 'CodificaConfronta.ps1'
$modulo = Join-Path $qui 'Codifica.psm1'
Import-Module $modulo -Force
$lavoro = Join-Path ([IO.Path]::GetTempPath()) ('CollaudoCodifica-' + [guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $lavoro

$script:ok = 0; $script:ko = 0
function Verifica([string] $nome, [bool] $condizione, [string] $dettaglio = '') {
    if ($condizione) { $script:ok++; Write-Host "  OK  $nome" }
    else { $script:ko++; Write-Host "  KO  $nome  $dettaglio" }
}
function Lancia([string] $file, [string[]] $argomenti) {
    $out = & pwsh -NoProfile -File $file @argomenti 2>&1 | Out-String
    return [pscustomobject]@{ Codice = $LASTEXITCODE; Testo = $out }
}
function Scrivi([string] $percorso, $oggetto) {
    [IO.File]::WriteAllText($percorso, ($oggetto | ConvertTo-Json -Depth 20), (New-Object System.Text.UTF8Encoding($false)))
}

# Testi con lettere accentate e apici, costruiti dai codici (il file resta ASCII).
$a_ = [string][char]0x00E0; $e_ = [string][char]0x00E8; $m2 = 'm' + [char]0x00B2
$attDiProva = "Attivit${a_} di prova"
$schemaPattern = '[A-Za-z0-9-]+\.database\.windows\.net|\\\\[A-Za-z0-9-]+\\|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|llitalia\.com|Dcmlp'

# ---------------------------------------------------------------- A. file SQL
Write-Host 'A. File SQL'
$sqlByte = [IO.File]::ReadAllBytes($sqlFile)
Verifica 'solo ASCII' (@($sqlByte | Where-Object { $_ -gt 127 }).Count -eq 0)
$sql = [IO.File]::ReadAllText($sqlFile)
Verifica 'nessun nome di server o identificativo' ($sql -notmatch $schemaPattern)
$grant = @([regex]::Matches($sql, '(?im)^\s*GRANT\s+.+$') | ForEach-Object { $_.Value.Trim() })
Verifica '9 GRANT' ($grant.Count -eq 9) "trovati $($grant.Count)"
Verifica 'nessun GRANT di DELETE, INSERT, UPDATE, CONTROL o sullo schema' (@($grant | Where-Object { $_ -match 'DELETE|INSERT|UPDATE|CONTROL|SCHEMA::|ALTER' }).Count -eq 0)
Verifica 'lettura: 6 SELECT a codifica_lettura' (@($grant | Where-Object { $_ -match '^GRANT SELECT ON codifica\.\w+\s+TO codifica_lettura;$' }).Count -eq 6)
Verifica 'carico: 2 EXECUTE e 1 SELECT a codifica_carico' ((@($grant | Where-Object { $_ -match '^GRANT EXECUTE ON codifica\.Carica\w+\s+TO codifica_carico;$' }).Count -eq 2) -and (@($grant | Where-Object { $_ -match '^GRANT SELECT ON codifica\.Caricamenti\s+TO codifica_carico;$' }).Count -eq 1))
$codici = @([regex]::Matches($sql, 'THROW (5\d{4})') | ForEach-Object { $_.Groups[1].Value })
Verifica 'numeri di errore unici' ($codici.Count -gt 0 -and $codici.Count -eq @($codici | Sort-Object -Unique).Count) "$($codici.Count) numeri"
Verifica 'nessuna istruzione DELETE fuori dai commenti' (@(($sql -split "`n") | Where-Object { $_ -notmatch '^\s*--' -and $_ -match '(?i)^\s*DELETE\b|\bDELETE\s+(FROM|TOP)\b|\bDELETE\s+codifica\.' }).Count -eq 0)
Verifica 'differenze in binario (almeno 20 COLLATE ..._BIN2)' (([regex]::Matches($sql, 'COLLATE Latin1_General_100_BIN2')).Count -ge 20)
Verifica 'tabelle temporanee con la collazione del database' (@([regex]::Matches($sql, '(?s)CREATE TABLE #\w+ \(.*?\);') | Where-Object { $_.Value -match 'nvarchar' -and $_.Value -notmatch 'COLLATE DATABASE_DEFAULT' }).Count -eq 0)
foreach ($t in 'Caricamenti', 'Fasi', 'Attivita', 'Lavorazioni', 'LavorazioniFasi') {
    Verifica "tabella codifica.$t rieseguibile" ($sql -match "IF OBJECT_ID\('codifica\.$t'\) IS NULL\s+CREATE TABLE codifica\.$t \(")
}
Verifica 'riscontro finale con tabelle, permessi, DELETE e righe' ($sql -match "N'tabelle'" -and $sql -match "N'permesso'" -and $sql -match "N'permessi DELETE'" -and $sql -match "N'righe Caricamenti'")

# ---------------------------------------------------------------- B. script e modulo
Write-Host 'B. Script e modulo'
foreach ($f in $carica, $confronta, $modulo, $PSCommandPath) {
    $b = [IO.File]::ReadAllBytes($f); $t = [IO.File]::ReadAllText($f)
    Verifica "$([IO.Path]::GetFileName($f)): solo ASCII" (@($b | Where-Object { $_ -gt 127 }).Count -eq 0)
    if ($f -ne $PSCommandPath) { Verifica "$([IO.Path]::GetFileName($f)): nessun nome di server o identificativo" ($t -notmatch $schemaPattern) }
}

# ---------------------------------------------------------------- master inventato
$improntaFasi = ('ab' * 32)
function Nuovo-Master {
    $fasi = [ordered]@{
        versione = '2099-01-01.1'; impronta = $improntaFasi; descrizione = 'inventato'
        fasi = @(
            [ordered]@{ nome = 'Fase uno'; ambito = 'cantiere'; inUso = $true; attivita = @(
                [ordered]@{ nome = $attDiProva; inUso = $true; origine = 'Prova' },
                [ordered]@{ nome = 'Comune'; inUso = $true; origine = 'Prova' }) },
            [ordered]@{ nome = 'Fase due'; ambito = 'urbanizzazione'; inUso = $true; attivita = @(
                [ordered]@{ nome = 'Comune'; inUso = $true; origine = 'Prova' }) },
            [ordered]@{ nome = 'vuota'; ambito = 'generale'; inUso = $true; attivita = @() }
        )
    }
    $lav = [ordered]@{
        versione = '2099-01-01.2'; impronta = ('cd' * 32); basatoSu = [ordered]@{ file = 'FasiAttivita.json'; versione = '2099-01-01.1'; impronta = $improntaFasi }
        lavorazioni = @(
            [ordered]@{ codice = 'LAV90001'; fasi = @('Fase uno'); attivita = $attDiProva; nome = "Posa di prova"; um = $m2; tipo = 'Lavorazione'; origine = 'Prova'; inUso = $true },
            [ordered]@{ codice = 'LAV90002'; fasi = @('Fase uno', 'Fase due'); attivita = 'Comune'; nome = 'Voce comune'; um = 'cad.'; tipo = 'Fornitura'; origine = 'Prova'; inUso = $true },
            [ordered]@{ codice = 'LAV90003'; fasi = @('Fase uno'); attivita = 'Comune'; nome = 'Voce vecchia'; um = ''; tipo = 'Posa'; origine = 'Prova'; inUso = $false; sostituitaDa = 'LAV90002' },
            [ordered]@{ codice = 'LAV90004'; fasi = @('Fase due'); attivita = 'Comune'; nome = "Consumo ${e_} prova"; um = 'ore'; tipo = 'Consumo'; origine = 'Prova'; inUso = $true }
        )
    }
    return @{ F = $fasi; L = $lav }
}
function Cartella-Master([string] $nome, $m) {
    $c = Join-Path $lavoro $nome; $null = New-Item -ItemType Directory -Path $c
    Scrivi (Join-Path $c 'FasiAttivita.json') $m.F; Scrivi (Join-Path $c 'Lavorazioni.json') $m.L
    return $c
}
$buona = Cartella-Master 'buona' (Nuovo-Master)

# ---------------------------------------------------------------- C. -Prova
Write-Host 'C. -Prova sul master inventato'
$r = Lancia $carica @('-CartellaMaster', $buona, '-Prova')
Verifica 'codice 0' ($r.Codice -eq 0) "codice $($r.Codice)"
Verifica 'fasi 3 per ambito' ($r.Testo -match 'fasi\s+3\s+\(cantiere 1, urbanizzazione 1, generale 1\)')
Verifica 'attivita 3' ($r.Testo -match 'attivita\s+3\b')
Verifica 'lavorazioni 4 (in uso 3, sostituitaDa 1, piu fasi 1)' ($r.Testo -match "lavorazioni\s+4\s+\(in uso 3, con sostituitaDa 1, in piu' fasi 1\)")
Verifica 'legami 5' ($r.Testo -match 'legami lavorazione-fase 5\b')
Verifica 'nessuna connessione' ($r.Testo -match 'nessuna connessione aperta')

# ---------------------------------------------------------------- D. copia ferma
Write-Host 'D. Copia ferma'
$mf = Read-MasterCodifica -Percorso (Join-Path $buona 'FasiAttivita.json')
Verifica 'impronta = SHA-256 del file' ($mf.ImprontaFile -ceq (Get-FileHash -Algorithm SHA256 (Join-Path $buona 'FasiAttivita.json')).Hash.ToLowerInvariant())
Verifica 'testo = byte del file' ($mf.Testo -ceq [IO.File]::ReadAllText((Join-Path $buona 'FasiAttivita.json')))
Verifica 'accenti letti giusti' (@($mf.Dati.fasi[0].attivita | Where-Object { $_.nome -ceq $attDiProva }).Count -eq 1)
$conBom = Join-Path $lavoro 'bom.json'
[IO.File]::WriteAllBytes($conBom, [byte[]](0xEF, 0xBB, 0xBF) + [IO.File]::ReadAllBytes((Join-Path $buona 'FasiAttivita.json')))
$mb = Read-MasterCodifica -Percorso $conBom
Verifica 'BOM accettato, testo senza BOM' ($mb.Dati.versione -eq '2099-01-01.1' -and $mb.Testo[0] -eq '{')
$rotto = Join-Path $lavoro 'rotto.json'
[IO.File]::WriteAllBytes($rotto, [byte[]](0x7B, 0x22, 0x61, 0x22, 0x3A, 0x22, 0xC3, 0x28, 0x22, 0x7D))
$rifiutato = $false; try { $null = Read-MasterCodifica -Percorso $rotto } catch { $rifiutato = $true }
Verifica 'byte non UTF-8 rifiutati' $rifiutato

# ---------------------------------------------------------------- E. master guasti
Write-Host 'E. -Prova rossa sui master guasti'
$guasti = [ordered]@{
    'basatoSu di un altro master delle fasi' = { param($m) $m.L.basatoSu.impronta = ('ef' * 32) }
    'codice doppio'                         = { param($m) $m.L.lavorazioni[3].codice = 'LAV90001' }
    'coppia fase-attivita assente'          = { param($m) $m.L.lavorazioni[3].attivita = 'Inesistente' }
    'sostituitaDa verso un codice assente'  = { param($m) $m.L.lavorazioni[2].sostituitaDa = 'LAV99999' }
    'fase doppia'                           = { param($m) $m.F.fasi[1].nome = 'Fase uno' }
    'attivita doppia nella fase'            = { param($m) $m.F.fasi[0].attivita[1].nome = $attDiProva }
    'cambio di sole maiuscole sull attivita' = { param($m) $m.L.lavorazioni[0].attivita = "attivit${a_} di prova" }
    'codice fuori forma'                    = { param($m) $m.L.lavorazioni[1].codice = 'LAV9002' }
    'tipo fuori elenco'                     = { param($m) $m.L.lavorazioni[1].tipo = 'Nolo' }
    'ambito fuori elenco'                   = { param($m) $m.F.fasi[2].ambito = 'altro' }
    'lavorazione senza fase'                = { param($m) $m.L.lavorazioni[3].fasi = @() }
}
$n = 0
foreach ($k in $guasti.Keys) {
    $n++; $m = Nuovo-Master; & $guasti[$k] $m
    $c = Cartella-Master "guasto$n" $m
    $r = Lancia $carica @('-CartellaMaster', $c, '-Prova')
    Verifica "rosso: $k" ($r.Codice -eq 1 -and $r.Testo -match 'MASTER NON VALIDO') "codice $($r.Codice)"
}

# ---------------------------------------------------------------- F. carico con database finto
Write-Host 'F. Carico con un database finto'
$registro = Join-Path $lavoro 'chiamate.jsonl'
$finto = @"
param(`$Procedura, `$Json, `$ImprontaFile)
Add-Content -LiteralPath `$env:FINTO_REGISTRO -Value ([pscustomobject]@{ p = `$Procedura; n = `$Json.Length; h = `$ImprontaFile; j = `$Json } | ConvertTo-Json -Compress -Depth 3)
if (`$Procedura -eq 'codifica.CaricaFasiAttivita') { return [ordered]@{ Esito = 'caricato'; Versione = 'v'; Fasi = [int]`$env:FINTO_FASI; Attivita = 3; Nuove = 6; Cambiate = 0; Uscite = 0 } }
if (`$env:FINTO_ERRORE) { throw 'errore finto della procedura' }
return [ordered]@{ Esito = 'caricato'; Versione = 'v'; Lavorazioni = 4; LavorazioniFasi = 5; Nuove = 4; Cambiate = 0; Uscite = 0 }
"@
$fintoFile = Join-Path $lavoro 'Finto.ps1'; Set-Content -LiteralPath $fintoFile -Value $finto -Encoding utf8
$lanciaFinto = Join-Path $lavoro 'LanciaFinto.ps1'
Set-Content -LiteralPath $lanciaFinto -Encoding utf8 -Value @"
param([string] `$Cartella)
& '$carica' -CartellaMaster `$Cartella -EsecutoreFinto ([scriptblock]::Create((Get-Content -Raw -LiteralPath '$fintoFile')))
exit `$LASTEXITCODE
"@
$env:FINTO_FASI = '3'; $env:FINTO_ERRORE = ''; $env:FINTO_REGISTRO = $registro
$r = Lancia $lanciaFinto @('-Cartella', $buona)
Verifica 'riuscito: codice 0' ($r.Codice -eq 0) "codice $($r.Codice)`n$($r.Testo)"
$ch = @(Get-Content -LiteralPath $registro | ForEach-Object { $_ | ConvertFrom-Json })
Verifica 'due chiamate, prima le fasi poi le lavorazioni' ($ch.Count -eq 2 -and $ch[0].p -eq 'codifica.CaricaFasiAttivita' -and $ch[1].p -eq 'codifica.CaricaLavorazioni')
$mlv = Read-MasterCodifica -Percorso (Join-Path $buona 'Lavorazioni.json')
Verifica 'testo e impronta mandati = quelli del file' ($ch.Count -eq 2 -and $ch[0].j -ceq $mf.Testo -and $ch[0].h -ceq $mf.ImprontaFile -and $ch[1].j -ceq $mlv.Testo -and $ch[1].h -ceq $mlv.ImprontaFile)
Verifica 'impronta: 64 cifre esadecimali minuscole' ($ch.Count -eq 2 -and $ch[0].h -cmatch '^[0-9a-f]{64}$')
$env:FINTO_FASI = '2'; $env:FINTO_REGISTRO = (Join-Path $lavoro 'chiamate2.jsonl')
$r = Lancia $lanciaFinto @('-Cartella', $buona)
Verifica 'numeri diversi dalla previsione: codice 5' ($r.Codice -eq 5 -and $r.Testo -match 'diverse dalla previsione') "codice $($r.Codice)"
$env:FINTO_FASI = '3'; $env:FINTO_ERRORE = '1'; $env:FINTO_REGISTRO = (Join-Path $lavoro 'chiamate3.jsonl')
$r = Lancia $lanciaFinto @('-Cartella', $buona)
Verifica 'procedura che si ferma: codice 4' ($r.Codice -eq 4 -and $r.Testo -match 'ERRORE dalla procedura') "codice $($r.Codice)"
[Environment]::SetEnvironmentVariable('FINTO_FASI', $null); [Environment]::SetEnvironmentVariable('FINTO_ERRORE', $null)
$registro4 = Join-Path $lavoro 'chiamate4.jsonl'; $env:FINTO_REGISTRO = $registro4
$c = Cartella-Master 'guastoF' (& { $m = Nuovo-Master; $m.L.basatoSu.impronta = ('ef' * 32); $m })
$r = Lancia $lanciaFinto @('-Cartella', $c)
Verifica 'master guasto: nessuna chiamata al database' ($r.Codice -eq 1 -and -not (Test-Path $registro4))
[Environment]::SetEnvironmentVariable('FINTO_REGISTRO', $null)

# ---------------------------------------------------------------- G. confronto
Write-Host 'G. Confronto chiave per chiave'
function Tabella-Da($m) {
    [pscustomobject]@{
        fasi = @($m.F.fasi | ForEach-Object { [pscustomobject]@{ nome = $_.nome; ambito = $_.ambito; inUso = $_.inUso; nelMaster = $true } })
        attivita = @($m.F.fasi | ForEach-Object { $fn = $_.nome; $_.attivita | ForEach-Object { [pscustomobject]@{ fase = $fn; nome = $_.nome; inUso = $_.inUso; nelMaster = $true; origine = $_.origine } } })
        lavorazioni = @($m.L.lavorazioni | ForEach-Object { [pscustomobject]@{ codice = $_.codice; attivita = $_.attivita; nome = $_.nome; um = $_.um; tipo = $_.tipo; origine = $_.origine; inUso = $_.inUso; nelMaster = $true; sostituitaDa = $(if ($_.Contains('sostituitaDa')) { $_.sostituitaDa } else { $null }); fasi = @($_.fasi) } })
    }
}
$tUguale = Join-Path $lavoro 'tabella-uguale.json'; Scrivi $tUguale (Tabella-Da (Nuovo-Master))
$r = Lancia $confronta @('-CartellaMaster', $buona, '-TabellaJson', $tUguale)
Verifica 'uguale: codice 0, 0 differenze' ($r.Codice -eq 0 -and $r.Testo -match 'MASTER <-> TABELLA: 0 differenze') "codice $($r.Codice)"
Verifica 'conta le righe: fasi 3, attivita 3, lavorazioni 4, legami 5' ($r.Testo -match 'fasi 3, attivita 3, lavorazioni 4, legami 5')

$t = Tabella-Da (Nuovo-Master); $t.attivita[1].nome = 'Comune rinominata'
$tR = Join-Path $lavoro 'tabella-rinominata.json'; Scrivi $tR $t
$r = Lancia $confronta @('-CartellaMaster', $buona, '-TabellaJson', $tR)
Verifica 'attivita rinominata: codice 1, nominata' ($r.Codice -eq 1 -and $r.Testo -match "attivita solo nel master: 'Fase uno \| Comune'" -and $r.Testo -match "attivita solo nella tabella: 'Fase uno \| Comune rinominata'") "codice $($r.Codice)"

$t = Tabella-Da (Nuovo-Master); $t.lavorazioni[1].nome = 'Voce Comune'
$tM = Join-Path $lavoro 'tabella-maiuscole.json'; Scrivi $tM $t
$r = Lancia $confronta @('-CartellaMaster', $buona, '-TabellaJson', $tM)
Verifica 'sole maiuscole: codice 1, nominata' ($r.Codice -eq 1 -and $r.Testo -match "lavorazione LAV90002, nome: master 'Voce comune', tabella 'Voce Comune'") "codice $($r.Codice)"

$t = Tabella-Da (Nuovo-Master); $t.lavorazioni[3].nelMaster = $false; $t.lavorazioni[0].fasi = @('Fase uno', 'Fase due')
$tU = Join-Path $lavoro 'tabella-uscita.json'; Scrivi $tU $t
$r = Lancia $confronta @('-CartellaMaster', $buona, '-TabellaJson', $tU)
Verifica 'riga uscita e fase in piu: codice 1, due differenze' ($r.Codice -eq 1 -and $r.Testo -match 'MASTER <-> TABELLA: 2 differenze' -and $r.Testo -match 'lavorazione solo nel master: LAV90004' -and $r.Testo -match "LAV90001, fase solo nella tabella: 'Fase due'") "codice $($r.Codice)"

$liste = [pscustomobject]@{
    fasi = @([pscustomobject]@{ Title = 'Fase uno'; InUso = $true }, [pscustomobject]@{ Title = 'Fase due'; InUso = $true }, [pscustomobject]@{ Title = 'Vecchia'; InUso = $false })
    attivita = @([pscustomobject]@{ Fase = 'Fase uno'; Title = $attDiProva; InUso = $true }, [pscustomobject]@{ Fase = 'Fase uno'; Title = 'Comune'; InUso = $true }, [pscustomobject]@{ Fase = 'Fase due'; Title = 'Comune'; InUso = $true })
}
$lJ = Join-Path $lavoro 'liste.json'; Scrivi $lJ $liste
$r = Lancia $confronta @('-CartellaMaster', $buona, '-TabellaJson', $tUguale, '-ListeJson', $lJ)
Verifica 'liste: 2 differenze note, stampate, codice 0' ($r.Codice -eq 0 -and $r.Testo -match 'MASTER <-> LISTE \(Fasi 3, Attivita 3\): 2 differenze' -and $r.Testo -match "fase solo nel master: 'vuota'" -and $r.Testo -match "fase solo nella lista: 'Vecchia'") "codice $($r.Codice)"

# ---------------------------------------------------------------- H. master vero (facoltativo)
if ($CartellaMasterVera) {
    Write-Host 'H. -Prova sul master vero (sola lettura)'
    $r = Lancia $carica @('-CartellaMaster', $CartellaMasterVera, '-Prova')
    Verifica 'master vero: codice 0' ($r.Codice -eq 0) "codice $($r.Codice)"
    ($r.Testo -split "`r?`n") | Where-Object { $_ -match 'versione|fasi |attivita |lavorazioni |legami' } | ForEach-Object { Write-Host "      $_" }
}

Write-Host ''
Write-Host ("Collaudo: {0} OK, {1} KO" -f $script:ok, $script:ko)
if ($script:ko -gt 0) { exit 1 }
exit 0
