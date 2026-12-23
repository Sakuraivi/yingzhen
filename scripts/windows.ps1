$ErrorActionPreference = 'Stop'
Set-Location "$PSScriptRoot\.."
npm.cmd run build
if ($LASTEXITCODE) { exit $LASTEXITCODE }
$env:CGO_ENABLED = '0'
$env:GOARCH = 'amd64'
$env:GOOS = 'windows'
New-Item -ItemType Directory -Path dist\windows -Force | Out-Null
go build -buildvcs=false -trimpath -ldflags="-s -w -H=windowsgui" -o dist\windows\YingZhen.exe .
if ($LASTEXITCODE) { exit $LASTEXITCODE }
Copy-Item licenses -Destination dist\windows -Recurse -Force
Copy-Item README.md -Destination dist\windows -Force
Copy-Item DEVELOPMENT.md -Destination dist\windows -Force
Copy-Item docs -Destination dist\windows -Recurse -Force
Compress-Archive -Path dist\windows\* -DestinationPath dist\YingZhen-Windows-x64.zip -Force
