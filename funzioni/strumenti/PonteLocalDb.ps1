#Requires -Version 7.0
<#
    Ponte fra i collaudi in Node e un'istanza LocalDB di questo PC (ponte-localdb.mjs lo avvia).
    Legge da stdin una richiesta JSON per riga, { testo, parametri }, la esegue e scrive una riga JSON
    { righe, righeToccate } oppure { errore: { numero, messaggio } }. Con -Utente impersona un utente
    del database (EXECUTE AS), per provare i permessi di un ruolo.
    Solo LocalDB, di proposito: il server dei collaudi si scrive qui e non si puo' cambiare da fuori.
#>
param(
    [Parameter(Mandatory)] [ValidatePattern('^[A-Za-z0-9]{1,40}$')] [string] $Istanza,
    [Parameter(Mandatory)] [ValidatePattern('^[A-Za-z0-9]{1,40}$')] [string] $Database,
    [ValidatePattern('^[A-Za-z0-9_]{0,40}$')] [string] $Utente = ''
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

$conn = New-Object System.Data.SqlClient.SqlConnection "Server=(localdb)\$Istanza;Database=$Database;Integrated Security=true;Pooling=false;Connect Timeout=30"
$conn.Open()
if ($Utente) { $c = $conn.CreateCommand(); $c.CommandText = "EXECUTE AS USER = '$Utente'"; [void]$c.ExecuteNonQuery() }
[Console]::Out.WriteLine('{"pronto":true}')

function ConvertTo-Uscita($v) {
    if ($v -is [DBNull]) { return $null }
    if ($v -is [datetime]) { return @{ data = [datetime]::SpecifyKind($v, 'Utc').ToString('yyyy-MM-ddTHH:mm:ss.fffZ', [cultureinfo]::InvariantCulture) } }
    if ($v -is [byte[]]) { return @{ byte = [Convert]::ToBase64String($v) } }
    return $v
}

while ($null -ne ($riga = [Console]::In.ReadLine())) {
    try {
        $r = $riga | ConvertFrom-Json -AsHashtable -DateKind String
        $cmd = $conn.CreateCommand(); $cmd.CommandText = $r.testo; $cmd.CommandTimeout = 60
        foreach ($nome in $r.parametri.Keys) {
            $p = $r.parametri[$nome]
            $q = $cmd.Parameters.Add("@$nome", [System.Data.SqlDbType]$p.tipo)
            if ($p.tipo -in 'NVarChar', 'VarBinary') { $q.Size = -1 }
            $q.Value = if ($null -eq $p.valore) { [DBNull]::Value }
                elseif ($p.tipo -eq 'VarBinary') { , [Convert]::FromBase64String($p.valore) }
                elseif ($p.tipo -in 'DateTime2', 'Date') { [datetime]::Parse($p.valore, [cultureinfo]::InvariantCulture, 'AdjustToUniversal, AssumeUniversal') }
                else { $p.valore }
        }
        $righe = [System.Collections.Generic.List[object]]::new()
        $lettore = $cmd.ExecuteReader()
        try {
            do {
                while ($lettore.Read()) {
                    $o = [ordered]@{}
                    for ($i = 0; $i -lt $lettore.FieldCount; $i++) { $o[$lettore.GetName($i)] = ConvertTo-Uscita $lettore.GetValue($i) }
                    $righe.Add($o)
                }
            } while ($lettore.NextResult())
        } finally { $lettore.Dispose() }
        $uscita = @{ righe = $righe.ToArray(); righeToccate = $lettore.RecordsAffected }
    }
    catch {
        $e = $_.Exception.GetBaseException()
        $uscita = @{ errore = @{ numero = $(if ($e -is [System.Data.SqlClient.SqlException]) { $e.Number } else { 0 }); messaggio = $e.Message } }
    }
    [Console]::Out.WriteLine(($uscita | ConvertTo-Json -Depth 6 -Compress))
}
$conn.Dispose()
