param([switch]$Install)
$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true
if ($Install) {
  $zip = Join-Path $env:RUNNER_TEMP blood.zip
  $root = Join-Path $env:RUNNER_TEMP blood
  Invoke-WebRequest https://github.com/anomalyco/blood/releases/download/v0.0.30/blood-0.0.30-windows-x86_64.zip -OutFile $zip
  if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne 'cd2afe5aeeb4a63d72cf7800b27bb349a99b069ddbae7592852778dbf9fddbec') { throw "Blood checksum mismatch" }
  Expand-Archive $zip $root
  "$root\bin" >> $env:GITHUB_PATH
  & "$root\bin\blood.exe" pkg fetch
  exit 0
}
$version = (Get-Content VERSION -Raw).Trim()
$name = "cadaver-$version-windows-x86_64"
$dir = Join-Path $env:RUNNER_TEMP $name
$dist = New-Item -ItemType Directory -Force (Join-Path $env:RUNNER_TEMP dist)
$archive = Join-Path $dist "$name.zip"
New-Item -ItemType Directory $dir
blood build app --release -o "$dir/cadaver.exe"
Copy-Item VERSION,LICENSE,THIRD_PARTY_NOTICES.md $dir
Compress-Archive $dir $archive
$sum = (Get-FileHash $archive -Algorithm SHA256).Hash.ToLowerInvariant()
"$sum  $name.zip" | Set-Content "$archive.sha256" -Encoding ascii
$unpack = Join-Path $env:RUNNER_TEMP unpack
Expand-Archive $archive $unpack
Set-Location (Join-Path $unpack $name)
if ((./cadaver.exe --version) -ne "cadaver $version") { throw "Wrong version" }
0,'SECTION',2,'ENTITIES',0,'LINE',5,100,8,0,10,1,20,2,11,4,21,6,0,'ENDSEC',0,'EOF' | Set-Content "line one.dxf" -Encoding ascii
./cadaver.exe convert "line one.dxf" plan.dwg dwg-ac32
if ((./cadaver.exe parity plan.dwg | ConvertFrom-Json).entity_count -ne 1) { throw "Lost line" }
./cadaver.exe edit plan.dwg moved.dwg move 10 0 --kind LINE
if ((./cadaver.exe parity moved.dwg | ConvertFrom-Json).bbox[0] -ne 11) { throw "Move failed" }
./cadaver.exe render-png moved.dwg preview.png 257 193 --renderer cpu
if ((Get-Item preview.png).Length -lt 8) { throw "Missing plot" }
