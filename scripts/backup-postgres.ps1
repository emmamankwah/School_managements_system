param(
  [string]$BackupDir = ".\backups",
  [int]$RetentionDays = 14,
  [string]$ContainerName = "edupulse-postgres",
  [string]$PgUser = $(if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "edupulse" }),
  [string]$PgDb = $(if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "edupulse_db" })
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $BackupDir)) {
  New-Item -ItemType Directory -Path $BackupDir | Out-Null
}

$timestamp = (Get-Date).ToUniversalTime().ToString("yyyyMMddTHHmmssZ")
$outFile = Join-Path $BackupDir "edupulse_${PgDb}_${timestamp}.sql"

Write-Host "[backup] Dumping $PgDb from container $ContainerName -> $outFile"
docker exec $ContainerName pg_dump -U $PgUser -d $PgDb --clean --if-exists | Out-File -FilePath $outFile -Encoding utf8

$zipFile = "$outFile.zip"
Compress-Archive -Path $outFile -DestinationPath $zipFile -Force
Remove-Item $outFile -Force

$cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $BackupDir -Filter "edupulse_${PgDb}_*.sql.zip" |
  Where-Object { $_.LastWriteTime -lt $cutoff } |
  Remove-Item -Force

Write-Host "[backup] Completed: $zipFile (retention: $RetentionDays days)"
