# EIDOLON Sovereign - Contribution Guidelines

## Welcome Contributors! 🌌

Thank you for your interest in contributing to EIDOLON Sovereign. This document provides guidelines and best practices for contributing to the project.

---

## Table of Contents

1. [Code of Conduct](#code-of-conduct)
2. [Getting Started](#getting-started)
3. [Development Workflow](#development-workflow)
4. [Pull Request Process](#pull-request-process)
5. [Issue Guidelines](#issue-guidelines)
6. [Testing Requirements](#testing-requirements)
7. [Documentation](#documentation)
8. [Security](#security)

---

## Code of Conduct

### Our Pledge

We are committed to providing a welcoming and inclusive environment. All contributors must:

- Be respectful and professional
- Accept constructive criticism gracefully
- Focus on what's best for the community
- Show empathy towards others

### Unacceptable Behavior

- Harassment, discrimination, or personal attacks
- Publishing others' private information
- Trolling or deliberately inflammatory comments
- Any conduct that would be inappropriate in a professional setting

**Report violations to**: security@eidolon.dev

---

## Getting Started

### Prerequisites

- **Python 3.11+**
- **Node.js 18+**
- **Docker & Docker Compose**
- **Git**

### Fork and Clone

```bash
# Fork the repository on GitHub first, then:
git clone https://github.com/YOUR-USERNAME/eidolon.git
cd eidolon

# Add upstream remote
git remote add upstream https://github.com/eidolon/eidolon.git

# Verify remotes
git remote -v
```

### Set Up Development Environment

```bash
# Backend setup
cd eidolon-sovereign/backend
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
pip install -r requirements-dev.txt

# Frontend setup
cd ../FRONTEND
npm install

# Install pre-commit hooks
pip install pre-commit
pre-commit install
```

### Verify Setup

```bash
# Run backend tests
cd backend
pytest

# Run frontend tests
cd ../FRONTEND
npm test

# Run linters
pre-commit run --all-files
```

---

## Development Workflow

### Branch Naming

```
<type>/<issue-number>-<short-description>
```

| Type | Description |
|------|-------------|
| `feature` | New feature |
| `fix` | Bug fix |
| `docs` | Documentation |
| `refactor` | Code refactoring |
| `test` | Test additions |
| `perf` | Performance improvement |

**Examples:**
```bash
feature/123-add-voice-biometrics
fix/456-websocket-reconnect
docs/789-api-authentication
```

### Development Steps

```bash
# 1. Sync with upstream
git fetch upstream
git checkout main
git merge upstream/main

# 2. Create feature branch
git checkout -b feature/123-add-voice-biometrics

# 3. Make changes and commit
git add .
git commit -m "feat(biometric): add voice pattern analysis

Implement voice frequency analysis for biometric authentication.
Uses Web Audio API for real-time processing.

Closes #123"

# 4. Push to your fork
git push origin feature/123-add-voice-biometrics

# 5. Open Pull Request on GitHub
```

### Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <subject>

<body>

<footer>
```

**Types:**
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation
- `style`: Code formatting
- `refactor`: Code restructuring
- `perf`: Performance improvement
- `test`: Test additions
- `chore`: Build/tooling changes
- `ci`: CI/CD changes

**Examples:**
```bash
feat(gpu): implement WebGPU compute shader pipeline

Add WebGPU support for pattern crystallization with automatic
fallback to WebGL when unavailable.

- Implement compute shader for parallel pattern generation
- Add shader caching for improved performance
- Include automatic backend detection

Closes #456
```

---

## Pull Request Process

### Before Submitting

- [ ] Code follows [style guide](./code-style-guide.md)
- [ ] All tests pass locally
- [ ] New code has tests
- [ ] Documentation updated
- [ ] No merge conflicts with main
- [ ] Pre-commit hooks pass
- [ ] Self-review completed

### PR Template

```markdown
## Description
<!-- Brief description of changes -->

## Related Issue
Closes #<issue-number>

## Type of Change
- [ ] 🐛 Bug fix (non-breaking change fixing an issue)
- [ ] ✨ New feature (non-breaking change adding functionality)
- [ ] 💥 Breaking change (fix or feature causing existing functionality to change)
- [ ] 📚 Documentation update
- [ ] 🔧 Refactoring (no functional changes)
- [ ] ⚡ Performance improvement

## Changes Made
<!-- List the main changes -->
- 
- 
- 

## Testing
<!-- Describe testing performed -->
- [ ] Unit tests added/updated
- [ ] Integration tests added/updated
- [ ] Manual testing completed

### Test Instructions
<!-- Steps to test the changes -->
1. 
2. 
3. 

## Screenshots (if applicable)
<!-- Add screenshots for UI changes -->

## Checklist
- [ ] Code follows project style guidelines
- [ ] Self-review of code completed
- [ ] Comments added for complex logic
- [ ] Documentation updated
- [ ] No new warnings introduced
- [ ] Dependent changes merged
```

### Review Process

1. **Automated Checks**: CI must pass (tests, linting, security scan)
2. **Code Review**: At least 1 maintainer approval required
3. **Testing**: Reviewer may request additional testing
4. **Merge**: Maintainer merges after approval

### Review Turnaround

- Simple fixes: 1-2 days
- Features: 3-5 days
- Large changes: 1-2 weeks

---

## Issue Guidelines

### Bug Reports

Use the bug report template:

```markdown
## Bug Description
<!-- Clear description of the bug -->

## Steps to Reproduce
1. 
2. 
3. 

## Expected Behavior
<!-- What should happen -->

## Actual Behavior
<!-- What actually happens -->

## Environment
- OS: 
- Browser: 
- Node version: 
- Python version: 

## Screenshots/Logs
<!-- If applicable -->

## Additional Context
<!-- Any other relevant information -->
```

### Feature Requests

Use the feature request template:

```markdown
## Feature Description
<!-- Clear description of the feature -->

## Problem Statement
<!-- What problem does this solve? -->

## Proposed Solution
<!-- How should it work? -->

## Alternatives Considered
<!-- Other approaches considered -->

## Additional Context
<!-- Mockups, examples, etc. -->
```

### Issue Labels

| Label | Description |
|-------|-------------|
| `bug` | Something isn't working |
| `feature` | New feature request |
| `enhancement` | Improvement to existing feature |
| `documentation` | Documentation improvements |
| `good first issue` | Good for newcomers |
| `help wanted` | Extra attention needed |
| `priority: high` | High priority |
| `priority: low` | Low priority |
| `wontfix` | Won't be addressed |

---

## Testing Requirements

### Unit Tests

All new code must have unit tests:

```python
# Python (pytest)
# tests/unit/test_hesitation_algorithm.py

import pytest
from eidolon.cognitive.hesitation import analyze_hesitation

class TestHesitationAlgorithm:
    def test_detects_micro_pause(self):
        """Should detect hesitation when cursor pauses > threshold."""
        data = [
            {"x": 100, "y": 100, "ts": 0},
            {"x": 100, "y": 100, "ts": 1500},  # 1.5s pause
        ]
        result = analyze_hesitation(data, threshold_ms=1200)
        assert result.hesitation_count == 1
    
    def test_ignores_short_pause(self):
        """Should not detect hesitation for pauses < threshold."""
        data = [
            {"x": 100, "y": 100, "ts": 0},
            {"x": 100, "y": 100, "ts": 500},  # 0.5s pause
        ]
        result = analyze_hesitation(data, threshold_ms=1200)
        assert result.hesitation_count == 0
```

```javascript
// JavaScript (Vitest)
// tests/unit/hesitation-algorithm.test.js

import { describe, it, expect } from 'vitest';
import { analyzeHesitation } from '../../src/cognitive/hesitation.js';

describe('HesitationAlgorithm', () => {
  it('should detect micro-pause above threshold', () => {
    const data = [
      { x: 100, y: 100, ts: 0 },
      { x: 100, y: 100, ts: 1500 }, // 1.5s pause
    ];
    
    const result = analyzeHesitation(data, { thresholdMs: 1200 });
    
    expect(result.hesitationCount).toBe(1);
  });
});
```

### Integration Tests

Test component interactions:

```python
# tests/integration/test_biometric_flow.py

import pytest
from httpx import AsyncClient
from eidolon.main import app

@pytest.mark.asyncio
async def test_biometric_submission_flow():
    """Test complete biometric data submission flow."""
    async with AsyncClient(app=app, base_url="http://test") as client:
        # 1. Authenticate
        auth_response = await client.post("/auth/login", json={
            "username": "test_user",
            "password": "test_password",
        })
        assert auth_response.status_code == 200
        token = auth_response.json()["access_token"]
        
        # 2. Submit biometric data
        headers = {"Authorization": f"Bearer {token}"}
        bio_response = await client.post(
            "/api/v1/biometric/submit",
            json={"type": "cursor", "data": [...]},
            headers=headers,
        )
        assert bio_response.status_code == 201
        
        # 3. Verify processing
        session_id = bio_response.json()["session_id"]
        status_response = await client.get(
            f"/api/v1/biometric/{session_id}/status",
            headers=headers,
        )
        assert status_response.json()["status"] == "processed"
```

### Test Coverage

Minimum coverage requirements:
- Backend: 80%
- Frontend: 70%
- Critical paths: 90%

```bash
# Check coverage
pytest --cov=eidolon --cov-report=html

# Frontend coverage
npm run test:coverage
```

---

## Documentation

### Code Documentation

- All public functions must have docstrings/JSDoc
- Complex algorithms need inline comments explaining logic
- Update README files when adding new modules

### API Documentation

- Update OpenAPI spec for new endpoints
- Include request/response examples
- Document error codes

### Changelog

Add entry to CHANGELOG.md for notable changes:

```markdown
## [Unreleased]

### Added
- Voice biometric analysis (#123)
- WebGPU compute shader pipeline (#456)

### Changed
- Improved hesitation detection accuracy (#789)

### Fixed
- WebSocket reconnection on network interruption (#456)

### Deprecated
- Legacy cursor tracking API (use v2)

### Removed
- Unused analytics endpoints

### Security
- Updated dependencies to patch CVE-XXXX-XXXX
```

---

## Security

### Reporting Vulnerabilities

**DO NOT** open public issues for security vulnerabilities.

Email: security@eidolon.dev

Include:
- Description of vulnerability
- Steps to reproduce
- Potential impact
- Suggested fix (if any)

### Security Checklist

When contributing code:

- [ ] No hardcoded secrets or credentials
- [ ] Input validation on all user input
- [ ] SQL queries use parameterized statements
- [ ] Authentication/authorization checks in place
- [ ] Sensitive data encrypted
- [ ] Dependencies scanned for vulnerabilities
- [ ] No sensitive data in logs

### Dependency Updates

- Run `npm audit` / `pip-audit` regularly
- Update dependencies with security patches promptly
- Pin dependency versions in production

---

## Recognition

Contributors are recognized in:
- `CONTRIBUTORS.md` file
- Release notes
- Project README (top contributors)

---

## Getting Help

- **Discord**: [EIDOLON Community](https://discord.gg/eidolon)
- **Discussions**: [GitHub Discussions](https://github.com/eidolon/eidolon/discussions)
- **Office Hours**: Thursdays 2-3 PM UTC

---

## License

By contributing, you agree that your contributions will be licensed under the project's AGPL-3.0 license.

---

Thank you for contributing to EIDOLON! Together we're building the future of cognitive interfaces. 🌌
