# Ensure JDK 25 is used when JAVA_HOME is unset or points to an older JDK
$needsJdk25 = -not $env:JAVA_HOME -or -not (Test-Path (Join-Path $env:JAVA_HOME 'bin\java.exe')) -or ($env:JAVA_HOME -notmatch 'jdk-25')
if ($needsJdk25) {
    $temurinRoot = Join-Path $env:LOCALAPPDATA 'Programs\Temurin'
    if (Test-Path $temurinRoot) {
        $jdk25Exe = Get-ChildItem -Path $temurinRoot -Filter 'java.exe' -Recurse -Depth 3 -ErrorAction SilentlyContinue |
            Where-Object { $_.Directory.Name -eq 'bin' -and $_.FullName -match 'jdk-25' } |
            Select-Object -First 1
        if ($jdk25Exe) {
            $env:JAVA_HOME = Split-Path (Split-Path $jdk25Exe.FullName -Parent) -Parent
            $env:Path = "$($env:JAVA_HOME)\bin;$env:Path"
        }
    }
}

$env:SPRING_DATASOURCE_URL = 'jdbc:h2:file:./data/orioncart_db;AUTO_SERVER=TRUE;MODE=PostgreSQL'
$env:SPRING_DATASOURCE_USERNAME = 'sa'
$env:SPRING_DATASOURCE_PASSWORD = ''
$env:SPRING_JPA_HIBERNATE_DDL_AUTO = 'update'
$env:SPRING_FLYWAY_ENABLED = 'false'
$env:FLYWAY_ENABLED = 'false'
$env:SERVER_PORT = '7070'
$env:JWT_SECRET = '4f1e2a3b4c5d6e7f8a9b0c1d2e3f4a5b'
Set-Location -Path $PSScriptRoot
if (Get-Command 'mvn.cmd' -ErrorAction SilentlyContinue) {
    mvn.cmd spring-boot:run
} else {
    .\mvnw.cmd spring-boot:run
}

