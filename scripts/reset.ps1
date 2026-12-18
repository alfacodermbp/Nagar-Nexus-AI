$file=Join-Path $PSScriptRoot '../services/api/demo.db'
if(Test-Path -LiteralPath $file){
 Rename-Item -LiteralPath $file -NewName ("demo.db.backup-"+[guid]::NewGuid())
}
Write-Output 'Restart the stopped API to seed a new demo.'
