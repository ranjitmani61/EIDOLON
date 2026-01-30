# EIDOLON Sovereign - Code Style Guide

## Overview

This document establishes coding standards for EIDOLON to ensure consistency, maintainability, and quality across the codebase.

---

## Table of Contents

1. [General Principles](#general-principles)
2. [Python Style Guide](#python-style-guide)
3. [JavaScript Style Guide](#javascript-style-guide)
4. [TypeScript Style Guide](#typescript-style-guide)
5. [SQL Style Guide](#sql-style-guide)
6. [Documentation Standards](#documentation-standards)
7. [Git Commit Guidelines](#git-commit-guidelines)
8. [Code Review Standards](#code-review-standards)

---

## General Principles

### Core Values

1. **Clarity over Cleverness**: Code should be readable first
2. **Consistency**: Follow established patterns
3. **Explicitness**: Make intent obvious
4. **Testability**: Write code that's easy to test
5. **Security First**: Consider security implications

### Universal Rules

- Maximum line length: 100 characters
- Use 4 spaces for indentation (no tabs)
- Files must end with a newline
- No trailing whitespace
- UTF-8 encoding for all files

---

## Python Style Guide

### Formatting

We follow [PEP 8](https://pep8.org/) with these tools:
- **Black** for code formatting
- **isort** for import sorting
- **Ruff** for linting

```bash
# Format all Python files
black .
isort .
ruff check --fix .
```

### pyproject.toml Configuration

```toml
[tool.black]
line-length = 100
target-version = ['py311']
exclude = '''
/(
    \.git
    | \.venv
    | __pycache__
    | migrations
)/
'''

[tool.isort]
profile = "black"
line_length = 100
known_first_party = ["eidolon"]
skip = [".venv", "migrations"]

[tool.ruff]
line-length = 100
select = ["E", "F", "W", "I", "B", "C4", "UP"]
ignore = ["E501"]  # Line too long (handled by black)
exclude = [".venv", "migrations"]
```

### Imports

```python
# Standard library imports
import os
import sys
from collections import defaultdict
from typing import Any, Dict, List, Optional

# Third-party imports
import asyncpg
import redis
from fastapi import APIRouter, Depends, HTTPException

# Local imports
from eidolon.config import settings
from eidolon.models.user import User
from eidolon.services.biometric import BiometricService
```

### Type Hints

Always use type hints for function signatures:

```python
# ✅ Good
def process_biometric(
    data: dict[str, Any],
    user_id: int,
    *,
    validate: bool = True,
) -> BiometricResult:
    """Process biometric data for a user."""
    ...

# ❌ Bad
def process_biometric(data, user_id, validate=True):
    ...
```

### Docstrings

Use Google-style docstrings:

```python
def analyze_hesitation(
    cursor_data: list[CursorPosition],
    threshold_ms: float = 1200.0,
) -> HesitationAnalysis:
    """Analyze cursor hesitation patterns to detect user uncertainty.
    
    This function processes a series of cursor positions to identify
    micro-pauses that indicate cognitive friction or decision-making.
    
    Args:
        cursor_data: List of cursor positions with timestamps.
        threshold_ms: Minimum pause duration to consider as hesitation.
            Defaults to 1200ms based on cognitive research.
    
    Returns:
        Analysis results including hesitation count, total duration,
        and intensity score.
    
    Raises:
        ValueError: If cursor_data is empty.
        InvalidDataError: If cursor positions are malformed.
    
    Example:
        >>> positions = [CursorPosition(x=100, y=200, ts=1000), ...]
        >>> result = analyze_hesitation(positions)
        >>> print(result.intensity_score)
        0.75
    """
    ...
```

### Async Code

```python
# ✅ Good - Concurrent operations
async def fetch_user_data(user_id: int) -> UserData:
    async with asyncio.TaskGroup() as tg:
        profile_task = tg.create_task(fetch_profile(user_id))
        settings_task = tg.create_task(fetch_settings(user_id))
        history_task = tg.create_task(fetch_history(user_id))
    
    return UserData(
        profile=profile_task.result(),
        settings=settings_task.result(),
        history=history_task.result(),
    )

# ❌ Bad - Sequential when could be concurrent
async def fetch_user_data(user_id: int) -> UserData:
    profile = await fetch_profile(user_id)
    settings = await fetch_settings(user_id)
    history = await fetch_history(user_id)
    return UserData(profile=profile, settings=settings, history=history)
```

### Exception Handling

```python
# ✅ Good - Specific exceptions with context
class BiometricProcessingError(Exception):
    """Raised when biometric processing fails."""
    
    def __init__(self, message: str, user_id: int, data_type: str):
        self.user_id = user_id
        self.data_type = data_type
        super().__init__(f"{message} (user={user_id}, type={data_type})")


async def process_data(data: dict) -> Result:
    try:
        result = await _process_internal(data)
    except ValidationError as e:
        logger.warning("Validation failed", exc_info=True, extra={"data": data})
        raise BiometricProcessingError(
            "Invalid biometric data",
            user_id=data.get("user_id"),
            data_type=data.get("type"),
        ) from e
    except DatabaseError as e:
        logger.error("Database error during processing", exc_info=True)
        raise
    return result
```

### Naming Conventions

```python
# Classes: PascalCase
class BiometricAnalyzer:
    pass

# Functions and variables: snake_case
def calculate_hesitation_score(data: list) -> float:
    hesitation_threshold = 1200
    ...

# Constants: UPPER_SNAKE_CASE
MAX_RETRY_ATTEMPTS = 3
DEFAULT_TIMEOUT_SECONDS = 30

# Private: leading underscore
def _internal_helper():
    pass

class MyClass:
    def __init__(self):
        self._private_attr = None
```

---

## JavaScript Style Guide

### Formatting

We use **ESLint** and **Prettier**:

```bash
# Format and lint
npm run lint
npm run format
```

### .eslintrc.js Configuration

```javascript
module.exports = {
  env: {
    browser: true,
    es2022: true,
    node: true,
  },
  extends: [
    'eslint:recommended',
  ],
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
  },
  rules: {
    'indent': ['error', 2],
    'linebreak-style': ['error', 'unix'],
    'quotes': ['error', 'single', { avoidEscape: true }],
    'semi': ['error', 'always'],
    'no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    'no-console': ['warn', { allow: ['warn', 'error'] }],
    'prefer-const': 'error',
    'no-var': 'error',
    'eqeqeq': ['error', 'always'],
  },
};
```

### Module Structure

```javascript
// ✅ Good - ES modules with named exports
// biometric-analyzer.js

/**
 * @fileoverview Biometric data analysis module
 * @module biometric-analyzer
 */

import { EventEmitter } from './event-emitter.js';
import { validateData } from './validators.js';

/**
 * Default configuration for the analyzer
 * @constant {Object}
 */
const DEFAULT_CONFIG = {
  stillnessThreshold: 1200,
  samplingRate: 60,
  bufferSize: 100,
};

/**
 * Analyzes biometric data streams
 */
export class BiometricAnalyzer extends EventEmitter {
  /**
   * Create a biometric analyzer
   * @param {Object} config - Configuration options
   */
  constructor(config = {}) {
    super();
    this.config = { ...DEFAULT_CONFIG, ...config };
    this._buffer = [];
  }

  /**
   * Process incoming biometric data
   * @param {Object} data - Biometric data point
   * @returns {Object|null} Analysis result or null if buffering
   */
  process(data) {
    validateData(data);
    this._buffer.push(data);
    
    if (this._buffer.length >= this.config.bufferSize) {
      return this._analyze();
    }
    
    return null;
  }

  /**
   * @private
   */
  _analyze() {
    // Implementation
  }
}

export { DEFAULT_CONFIG };
```

### Async/Await

```javascript
// ✅ Good - Proper error handling with async/await
async function fetchCognitiveState(userId) {
  try {
    const response = await fetch(`/api/cognitive/${userId}`);
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error('Failed to fetch cognitive state:', error);
    throw error;
  }
}

// ✅ Good - Concurrent fetches
async function loadUserDashboard(userId) {
  const [profile, settings, analytics] = await Promise.all([
    fetchProfile(userId),
    fetchSettings(userId),
    fetchAnalytics(userId),
  ]);
  
  return { profile, settings, analytics };
}
```

### Event Handling

```javascript
// ✅ Good - Clean event handling with cleanup
class GhostTracker {
  constructor(element) {
    this.element = element;
    this._boundHandlers = {
      mouseMove: this._onMouseMove.bind(this),
      mouseLeave: this._onMouseLeave.bind(this),
    };
  }

  start() {
    this.element.addEventListener('mousemove', this._boundHandlers.mouseMove);
    this.element.addEventListener('mouseleave', this._boundHandlers.mouseLeave);
  }

  stop() {
    this.element.removeEventListener('mousemove', this._boundHandlers.mouseMove);
    this.element.removeEventListener('mouseleave', this._boundHandlers.mouseLeave);
  }

  _onMouseMove(event) {
    // Handle event
  }

  _onMouseLeave(event) {
    // Handle event
  }
}
```

### Naming Conventions

```javascript
// Classes: PascalCase
class PatternCrystallizer {}

// Functions and variables: camelCase
function calculateIntensity(data) {}
const hesitationThreshold = 1200;

// Constants: UPPER_SNAKE_CASE
const MAX_BUFFER_SIZE = 1000;
const DEFAULT_TIMEOUT = 5000;

// Private (convention): leading underscore
_privateMethod() {}

// File names: kebab-case
// ghost-tracking-core.js
// pattern-crystallization-orchestrator.js
```

---

## SQL Style Guide

### Formatting

```sql
-- ✅ Good - Formatted and readable
SELECT
    u.id,
    u.email,
    COUNT(b.id) AS biometric_count,
    AVG(b.intensity) AS avg_intensity
FROM users u
LEFT JOIN biometric_sessions b ON b.user_id = u.id
WHERE u.created_at >= '2024-01-01'
    AND u.status = 'active'
GROUP BY u.id, u.email
HAVING COUNT(b.id) > 10
ORDER BY avg_intensity DESC
LIMIT 100;

-- ❌ Bad - Hard to read
SELECT u.id,u.email,COUNT(b.id) AS biometric_count,AVG(b.intensity) AS avg_intensity FROM users u LEFT JOIN biometric_sessions b ON b.user_id=u.id WHERE u.created_at>='2024-01-01' AND u.status='active' GROUP BY u.id,u.email HAVING COUNT(b.id)>10 ORDER BY avg_intensity DESC LIMIT 100;
```

### Naming Conventions

```sql
-- Tables: snake_case, plural
CREATE TABLE biometric_sessions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Columns: snake_case
-- Indexes: idx_tablename_columns
CREATE INDEX idx_biometric_sessions_user_id ON biometric_sessions(user_id);

-- Foreign keys: fk_tablename_column
ALTER TABLE biometric_sessions
    ADD CONSTRAINT fk_biometric_sessions_user_id
    FOREIGN KEY (user_id) REFERENCES users(id);
```

---

## Documentation Standards

### Code Comments

```python
# ✅ Good - Explains WHY, not WHAT
# Using 1200ms threshold based on cognitive psychology research
# showing micro-pauses >1.2s indicate decision uncertainty
STILLNESS_THRESHOLD_MS = 1200

# ❌ Bad - States the obvious
# Set threshold to 1200
STILLNESS_THRESHOLD_MS = 1200
```

### README Files

Each major directory should have a README:

```markdown
# Module Name

Brief description of what this module does.

## Overview

More detailed explanation.

## Installation

```bash
npm install
```

## Usage

```javascript
import { Module } from './module.js';
```

## API Reference

### `functionName(param1, param2)`

Description of function.

**Parameters:**
- `param1` (type): Description
- `param2` (type): Description

**Returns:** Description of return value

## Contributing

See [CONTRIBUTING.md](../../CONTRIBUTING.md)
```

---

## Git Commit Guidelines

### Commit Message Format

```
<type>(<scope>): <subject>

<body>

<footer>
```

### Types

- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes (formatting)
- `refactor`: Code refactoring
- `perf`: Performance improvements
- `test`: Adding or updating tests
- `chore`: Build process or tooling changes
- `ci`: CI/CD changes

### Examples

```bash
# Feature
feat(biometric): add hesitation detection algorithm

Implement micro-pause detection using rolling window analysis.
The algorithm identifies cognitive friction by tracking cursor
velocity changes over configurable time windows.

Closes #123

# Bug fix
fix(websocket): handle reconnection on network interruption

Previously, WebSocket connections would not reconnect after
network interruption. Now implements exponential backoff with
maximum 5 retry attempts.

Fixes #456

# Documentation
docs(api): add OpenAPI examples for cognitive endpoints

# Performance
perf(gpu): optimize WebGPU compute shader batch size

Increase batch size from 1024 to 4096 elements, reducing
kernel launch overhead by 75%.
```

---

## Code Review Standards

### Review Checklist

- [ ] Code follows style guide
- [ ] Type hints/JSDoc present
- [ ] Tests included and passing
- [ ] No security vulnerabilities
- [ ] No hardcoded secrets
- [ ] Error handling appropriate
- [ ] Logging adequate
- [ ] Performance considered
- [ ] Documentation updated
- [ ] No breaking changes (or documented)

### Review Comments

```python
# ✅ Good review comment
# Consider using `asyncio.gather` here for concurrent execution.
# This would reduce the total time from ~3s to ~1s.

# ❌ Bad review comment
# This is wrong.
```

### PR Template

```markdown
## Description
Brief description of changes.

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Testing
- [ ] Unit tests pass
- [ ] Integration tests pass
- [ ] Manual testing completed

## Checklist
- [ ] Code follows style guide
- [ ] Self-review completed
- [ ] Documentation updated
- [ ] No new warnings
```

---

## Enforcement

### Pre-commit Hooks

```yaml
# .pre-commit-config.yaml
repos:
  - repo: https://github.com/psf/black
    rev: 23.12.0
    hooks:
      - id: black

  - repo: https://github.com/pycqa/isort
    rev: 5.13.0
    hooks:
      - id: isort

  - repo: https://github.com/astral-sh/ruff-pre-commit
    rev: v0.1.8
    hooks:
      - id: ruff
        args: [--fix]

  - repo: https://github.com/pre-commit/mirrors-eslint
    rev: v8.56.0
    hooks:
      - id: eslint
        files: \.[jt]sx?$
        types: [file]

  - repo: https://github.com/pre-commit/pre-commit-hooks
    rev: v4.5.0
    hooks:
      - id: trailing-whitespace
      - id: end-of-file-fixer
      - id: check-yaml
      - id: check-json
      - id: check-added-large-files
```

### CI Checks

All PRs must pass:
1. Linting (Black, ESLint, Ruff)
2. Type checking (mypy, TypeScript)
3. Unit tests
4. Security scanning (Snyk, CodeQL)
