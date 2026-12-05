# Chrome ウェブストアにアップロードする zip を dist\ に作る（Windows PowerShell）
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$version = (Get-Content manifest.json -Raw | ConvertFrom-Json).version
New-Item -ItemType Directory -Force dist | Out-Null
$out = "dist\tabnest-$version.zip"
if (Test-Path $out) { Remove-Item $out }
$items = 'manifest.json','background.js','sidepanel.html','sidepanel.css','sidepanel.js',
         'options.html','options.js','lib','_locales','icons','LICENSE'
Compress-Archive -Path $items -DestinationPath $out
Write-Host "Created $out"
