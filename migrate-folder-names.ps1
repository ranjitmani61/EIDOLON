# EIDOLON Folder Name Migration Script
# Renames emoji folders to ASCII for cross-platform compatibility

param(
    [switch]$DryRun = $false
)

$ErrorActionPreference = "Stop"

Write-Host "═══════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "EIDOLON FOLDER MIGRATION SCRIPT" -ForegroundColor Cyan
Write-Host "═══════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""

$rootPath = "C:\Users\Ranji\EIDOLON\eidolon-sovereign"

if (-not (Test-Path $rootPath)) {
    Write-Host "❌ Error: Root path not found: $rootPath" -ForegroundColor Red
    exit 1
}

# Define folder mappings
$folderMappings = @(
    @{ Old = "⚡  BACKEND"; New = "backend" },
    @{ Old = "🚀  FRONTEND"; New = "frontend" },
    @{ Old = "🐳  INFRASTRUCTURE"; New = "infrastructure" },
    @{ Old = "📊  ANALYTICS"; New = "analytics" },
    @{ Old = "📚  DOCUMENTATION"; New = "docs" },
    @{ Old = "🚦  OPERATIONS"; New = "operations" },
    @{ Old = "🛡️  SECURITY"; New = "security" }
)

Write-Host "📋 Migration Plan:" -ForegroundColor Yellow
Write-Host ""
foreach ($mapping in $folderMappings) {
    Write-Host "  $($mapping.Old) → $($mapping.New)"
}
Write-Host ""

if ($DryRun) {
    Write-Host "🔍 DRY RUN MODE - No changes will be made" -ForegroundColor Yellow
    Write-Host ""
}

# Confirm with user
if (-not $DryRun) {
    $confirmation = Read-Host "Proceed with migration? (y/n)"
    if ($confirmation -ne 'y') {
        Write-Host "❌ Migration cancelled" -ForegroundColor Red
        exit 0
    }
}

Write-Host ""
Write-Host "Starting migration..." -ForegroundColor Green
Write-Host ""

# Step 1: Rename folders
Write-Host "📁 Step 1: Renaming folders..." -ForegroundColor Cyan
foreach ($mapping in $folderMappings) {
    $oldPath = Join-Path $rootPath $mapping.Old
    $newPath = Join-Path $rootPath $mapping.New
    
    if (Test-Path $oldPath) {
        Write-Host "  Renaming: $($mapping.Old) → $($mapping.New)"
        
        if (-not $DryRun) {
            try {
                Rename-Item -Path $oldPath -NewName $mapping.New -ErrorAction Stop
                Write-Host "    ✓ Success" -ForegroundColor Green
            }
            catch {
                Write-Host "    ✗ Error: $_" -ForegroundColor Red
                exit 1
            }
        }
        else {
            Write-Host "    ✓ Would rename (dry run)" -ForegroundColor Gray
        }
    }
    else {
        Write-Host "  ⚠ Not found: $($mapping.Old)" -ForegroundColor Yellow
    }
}

Write-Host ""

# Step 2: Update docker-compose.yml
Write-Host "🐳 Step 2: Updating docker-compose.yml..." -ForegroundColor Cyan
$dockerComposePath = Join-Path $rootPath "infrastructure\docker\docker-compose.yml"

if (-not $DryRun -and (Test-Path $dockerComposePath)) {
    try {
        $content = Get-Content $dockerComposePath -Raw
        
        $content = $content -replace "../../🚀  FRONTEND", "../../frontend"
        $content = $content -replace "\.\.\/🚀  FRONTEND", "../frontend"
        $content = $content -replace "../../⚡  BACKEND", "../../backend"
        $content = $content -replace "\.\.\/⚡  BACKEND", "../backend"
        $content = $content -replace "\.\.\/🐳  INFRASTRUCTURE", "../infrastructure"
        $content = $content -replace "../🐳  INFRASTRUCTURE", "../infrastructure"
        
        Set-Content $dockerComposePath $content -NoNewline
        Write-Host "  ✓ Updated docker-compose.yml" -ForegroundColor Green
    }
    catch {
        Write-Host "  ✗ Error updating docker-compose.yml: $_" -ForegroundColor Red
    }
}
elseif ($DryRun) {
    Write-Host "  ✓ Would update docker-compose.yml (dry run)" -ForegroundColor Gray
}
else {
    Write-Host "  ⚠ docker-compose.yml not found" -ForegroundColor Yellow
}

Write-Host ""

# Step 3: Update start-frontend-wsl.bat
Write-Host "🦇 Step 3: Updating start-frontend-wsl.bat..." -ForegroundColor Cyan
$batPath = "C:\Users\Ranji\EIDOLON\start-frontend-wsl.bat"

if (-not $DryRun -and (Test-Path $batPath)) {
    try {
        $content = Get-Content $batPath -Raw
        $content = $content -replace "\*FRONTEND", "frontend"
        $content = $content -replace "🚀  FRONTEND", "frontend"
        
        Set-Content $batPath $content -NoNewline
        Write-Host "  ✓ Updated start-frontend-wsl.bat" -ForegroundColor Green
    }
    catch {
        Write-Host "  ✗ Error updating start-frontend-wsl.bat: $_" -ForegroundColor Red
    }
}
elseif ($DryRun) {
    Write-Host "  ✓ Would update start-frontend-wsl.bat (dry run)" -ForegroundColor Gray
}
else {
    Write-Host "  ⚠ start-frontend-wsl.bat not found" -ForegroundColor Yellow
}

Write-Host ""

# Step 4: Update README.md references
Write-Host "📄 Step 4: Updating README.md..." -ForegroundColor Cyan
$readmePath = "C:\Users\Ranji\EIDOLON\README.md"

if (-not $DryRun -and (Test-Path $readmePath)) {
    try {
        $content = Get-Content $readmePath -Raw
        
        $content = $content -replace "eidolon-sovereign/⚡  BACKEND", "eidolon-sovereign/backend"
        $content = $content -replace "eidolon-sovereign/🚀  FRONTEND", "eidolon-sovereign/frontend"
        $content = $content -replace "eidolon-sovereign/🐳  INFRASTRUCTURE", "eidolon-sovereign/infrastructure"
        $content = $content -replace "eidolon-sovereign/📊  ANALYTICS", "eidolon-sovereign/analytics"
        $content = $content -replace "eidolon-sovereign/📚  DOCUMENTATION", "eidolon-sovereign/docs"
        $content = $content -replace "eidolon-sovereign/🚦  OPERATIONS", "eidolon-sovereign/operations"
        $content = $content -replace "eidolon-sovereign/🛡️  SECURITY", "eidolon-sovereign/security"
        
        Set-Content $readmePath $content -NoNewline
        Write-Host "  ✓ Updated README.md" -ForegroundColor Green
    }
    catch {
        Write-Host "  ✗ Error updating README.md: $_" -ForegroundColor Red
    }
}
elseif ($DryRun) {
    Write-Host "  ✓ Would update README.md (dry run)" -ForegroundColor Gray
}
else {
    Write-Host "  ⚠ README.md not found" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "═══════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "✅ MIGRATION COMPLETE" -ForegroundColor Green
Write-Host "═══════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""

if ($DryRun) {
    Write-Host "This was a dry run. Run without -DryRun to apply changes." -ForegroundColor Yellow
}
else {
    Write-Host "Next steps:" -ForegroundColor Yellow
    Write-Host "  1. Verify builds work: cd frontend && npm run build"
    Write-Host "  2. Verify backend works: cd backend && python start_server.py"
    Write-Host "  3. Test Docker: cd infrastructure/docker && docker-compose build"
    Write-Host "  4. Commit changes: git add -A && git commit -m 'refactor: migrate to ASCII folder names'"
    Write-Host ""
    Write-Host "If issues occur, see FOLDER_MIGRATION_GUIDE.md for rollback instructions" -ForegroundColor Cyan
}

Write-Host ""
