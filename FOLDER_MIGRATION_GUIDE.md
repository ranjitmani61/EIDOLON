# FOLDER NAMING MIGRATION GUIDE

## Problem

Current folder names use Unicode emoji characters which cause issues on:
- Windows Command Prompt and some terminals
- Docker build contexts
- CI/CD pipelines (GitHub Actions, GitLab CI)
- Some git operations
- Path-based imports in tooling

## Current Structure → Proposed Structure

```
eidolon-sovereign/
├── ⚡  BACKEND/          → backend/
├── 🚀  FRONTEND/         → frontend/
├── 🐳  INFRASTRUCTURE/   → infrastructure/
├── 📊  ANALYTICS/        → analytics/
├── 📚  DOCUMENTATION/    → docs/
├── 🚦  OPERATIONS/       → operations/
└── 🛡️  SECURITY/         → security/
```

## Migration Steps

### Option 1: Automated Script (Recommended)

Run the provided PowerShell migration script:

```powershell
cd C:\Users\Ranji\EIDOLON\eidolon-sovereign
.\migrate-folder-names.ps1
```

This script will:
1. Rename all emoji folders to ASCII names
2. Update all import statements in code
3. Update Docker and config files
4. Update documentation references
5. Create a git commit with changes

### Option 2: Manual Migration

If you prefer manual control:

#### Step 1: Rename Folders

```powershell
# PowerShell commands
cd "C:\Users\Ranji\EIDOLON\eidolon-sovereign"

Rename-Item "⚡  BACKEND" "backend"
Rename-Item "🚀  FRONTEND" "frontend"
Rename-Item "🐳  INFRASTRUCTURE" "infrastructure"
Rename-Item "📊  ANALYTICS" "analytics"
Rename-Item "📚  DOCUMENTATION" "docs"
Rename-Item "🚦  OPERATIONS" "operations"
Rename-Item "🛡️  SECURITY" "security"
```

#### Step 2: Update Import Statements

**Frontend (JavaScript/JSX files):**
- No changes needed (uses relative imports)

**Backend (Python files):**
- No changes needed (uses relative imports)

#### Step 3: Update Docker Files

**File: `infrastructure/docker/docker-compose.yml`**

```yaml
# OLD
context: ../../🚀  FRONTEND
dockerfile: ../🐳  INFRASTRUCTURE/docker/frontend.Dockerfile

# NEW
context: ../../frontend
dockerfile: ../infrastructure/docker/frontend.Dockerfile
```

```yaml
# OLD
context: ../../⚡  BACKEND
dockerfile: ../🐳  INFRASTRUCTURE/docker/neural-backend.Dockerfile

# NEW
context: ../../backend
dockerfile: ../infrastructure/docker/neural-backend.Dockerfile
```

```yaml
# OLD
volumes:
  - ../../⚡  BACKEND:/app

# NEW
volumes:
  - ../../backend:/app
```

#### Step 4: Update README.md

Update all path references in the root README.md to use new folder names.

#### Step 5: Update start-frontend-wsl.bat

**File: `start-frontend-wsl.bat`**

```bat
# OLD
cd *FRONTEND

# NEW
cd frontend
```

#### Step 6: Git Operations

```bash
# Stage renamed folders
git add -A

# Commit changes
git commit -m "refactor: rename emoji folders to ASCII for compatibility

- Rename ⚡  BACKEND → backend
- Rename 🚀  FRONTEND → frontend  
- Rename 🐳  INFRASTRUCTURE → infrastructure
- Rename 📊  ANALYTICS → analytics
- Rename 📚  DOCUMENTATION → docs
- Rename 🚦  OPERATIONS → operations
- Rename 🛡️  SECURITY → security

This fixes issues with:
- Windows path handling
- Docker build contexts
- CI/CD pipelines
- Cross-platform development"
```

## Files That Need Updates

### Critical (Build/Run Failures)

1. **`infrastructure/docker/docker-compose.yml`** ✅ HIGH PRIORITY
   - All `context:` paths
   - All `dockerfile:` paths
   - All `volumes:` paths

2. **`infrastructure/docker/*.Dockerfile`** ✅ HIGH PRIORITY
   - `COPY` commands
   - `WORKDIR` commands

3. **`start-frontend-wsl.bat`** ✅ MEDIUM PRIORITY
   - Change folder navigation

### Documentation (Non-breaking)

4. **`README.md`** (root)
   - Update all path references

5. **`docs/**/*.md`** (all documentation)
   - Update path references in examples

### Verification

After migration, verify:

```bash
# Frontend builds
cd frontend
npm install
npm run build

# Backend starts
cd ../backend/neural-processor/api-gateway/fastapi-server
python start_server.py

# Docker builds
cd ../../../infrastructure/docker
docker-compose build

# All tests pass
cd ../../backend
pytest
cd ../frontend
npm test
```

## Rollback

If issues occur, rollback with:

```powershell
cd "C:\Users\Ranji\EIDOLON\eidolon-sovereign"

Rename-Item "backend" "⚡  BACKEND"
Rename-Item "frontend" "🚀  FRONTEND"
# ... etc for other folders

git restore .
```

## Benefits After Migration

✅ Cross-platform compatibility (Windows/Linux/Mac)
✅ CI/CD pipeline compatibility
✅ Docker build success
✅ Terminal/command-line usability
✅ Tool integration (VS Code, IDEs)
✅ No path escaping needed
✅ Cleaner URLs and references
✅ Industry-standard naming

## Identity Preservation

The EIDOLON brand identity remains intact:
- "Blank Void" concept unchanged
- "Intent Inference" logic preserved
- "Psychic Palette" patterns still crystallize
- User experience identical
- Only internal folder structure simplified
