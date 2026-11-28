param(
    [string]$OutputDirectory = (Join-Path $PSScriptRoot 'backups')
)

$ErrorActionPreference = 'Stop'

$configPath = Join-Path (Split-Path -Parent $PSScriptRoot) 'configbd.txt'
if (-not (Test-Path -LiteralPath $configPath)) {
    throw "No se encontro configbd.txt: $configPath"
}

$config = @{}
foreach ($line in Get-Content -LiteralPath $configPath) {
    if ($line -match '^\s*([^#;][^=]+?)\s*=\s*(.*?)\s*$') {
        $config[$matches[1].Trim()] = $matches[2].Trim()
    }
}

foreach ($key in @('host', 'port', 'database', 'user')) {
    if ([string]::IsNullOrWhiteSpace($config[$key])) {
        throw "Falta la clave '$key' en $configPath"
    }
}

$pgDump = Get-Command 'pg_dump.exe' -ErrorAction SilentlyContinue
if ($pgDump) {
    $pgDumpPath = $pgDump.Source
} else {
    $postgresRoot = Join-Path $env:ProgramFiles 'PostgreSQL'
    $pgDumpFile = Get-ChildItem -Path $postgresRoot -Filter 'pg_dump.exe' -Recurse -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending |
        Select-Object -First 1
    if (-not $pgDumpFile) {
        throw 'No se encontro pg_dump.exe. Instala PostgreSQL o agrega su carpeta bin al PATH.'
    }
    $pgDumpPath = $pgDumpFile.FullName
}

New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
$timestamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$backupPath = Join-Path $OutputDirectory ("{0}_{1}.dump" -f $config['database'], $timestamp)
$securePassword = Read-Host "Contrasena PostgreSQL para $($config['user'])" -AsSecureString
$passwordPointer = [IntPtr]::Zero

try {
    $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
    $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    & $pgDumpPath --no-password --host $config['host'] --port $config['port'] `
        --username $config['user'] --dbname $config['database'] --format custom --file $backupPath
    if ($LASTEXITCODE -ne 0) {
        Remove-Item -LiteralPath $backupPath -Force -ErrorAction SilentlyContinue
        throw "pg_dump termino con codigo $LASTEXITCODE. No se genero un respaldo valido."
    }
    Write-Host "Respaldo creado: $backupPath"
} finally {
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
    if ($passwordPointer -ne [IntPtr]::Zero) {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    }
}
