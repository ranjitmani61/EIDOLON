# EIDOLON Sovereign - Error Codes Reference

This document provides a comprehensive reference of all error codes used in the EIDOLON Sovereign API.

## Error Response Format

All errors follow this standard format:

```json
{
  "code": "ERROR_CODE",
  "message": "Human-readable error message",
  "details": {
    "field": "Additional context"
  },
  "request_id": "uuid-for-tracing",
  "timestamp": "2026-01-30T12:00:00Z"
}
```

---

## HTTP Status Codes

| Status | Category | Description |
|--------|----------|-------------|
| 400 | Client Error | Bad Request - Invalid input |
| 401 | Client Error | Unauthorized - Authentication required |
| 403 | Client Error | Forbidden - Insufficient permissions |
| 404 | Client Error | Not Found - Resource doesn't exist |
| 409 | Client Error | Conflict - Resource state conflict |
| 422 | Client Error | Unprocessable Entity - Validation failed |
| 429 | Client Error | Too Many Requests - Rate limited |
| 500 | Server Error | Internal Server Error |
| 502 | Server Error | Bad Gateway - Upstream error |
| 503 | Server Error | Service Unavailable |
| 504 | Server Error | Gateway Timeout |

---

## Authentication Errors (AUTH_*)

### AUTH_001: Missing Token
- **HTTP Status**: 401
- **Description**: No authentication token provided
- **Solution**: Include `Authorization: Bearer <token>` header

```json
{
  "code": "AUTH_001",
  "message": "Authentication token required"
}
```

### AUTH_002: Invalid Token
- **HTTP Status**: 401
- **Description**: Token is malformed or invalid
- **Solution**: Ensure token is correctly formatted JWT

```json
{
  "code": "AUTH_002",
  "message": "Invalid authentication token",
  "details": {
    "reason": "Token signature verification failed"
  }
}
```

### AUTH_003: Expired Token
- **HTTP Status**: 401
- **Description**: Token has expired
- **Solution**: Refresh the token or re-authenticate

```json
{
  "code": "AUTH_003",
  "message": "Authentication token has expired",
  "details": {
    "expired_at": "2026-01-30T11:00:00Z"
  }
}
```

### AUTH_004: Insufficient Permissions
- **HTTP Status**: 403
- **Description**: User lacks required permissions
- **Solution**: Request appropriate access level

```json
{
  "code": "AUTH_004",
  "message": "Insufficient permissions for this operation",
  "details": {
    "required": "admin",
    "current": "user"
  }
}
```

---

## Validation Errors (VAL_*)

### VAL_001: Missing Required Field
- **HTTP Status**: 400
- **Description**: Required field is missing from request
- **Solution**: Include all required fields

```json
{
  "code": "VAL_001",
  "message": "Missing required field",
  "details": {
    "field": "session_id",
    "type": "string"
  }
}
```

### VAL_002: Invalid Field Type
- **HTTP Status**: 400
- **Description**: Field has incorrect type
- **Solution**: Provide correct data type

```json
{
  "code": "VAL_002",
  "message": "Invalid field type",
  "details": {
    "field": "velocity",
    "expected": "number",
    "received": "string"
  }
}
```

### VAL_003: Value Out of Range
- **HTTP Status**: 400
- **Description**: Value exceeds allowed range
- **Solution**: Provide value within valid range

```json
{
  "code": "VAL_003",
  "message": "Value out of allowed range",
  "details": {
    "field": "complexity",
    "value": 1.5,
    "min": 0,
    "max": 1
  }
}
```

### VAL_004: Invalid Format
- **HTTP Status**: 400
- **Description**: Value doesn't match expected format
- **Solution**: Use correct format (e.g., UUID, ISO date)

```json
{
  "code": "VAL_004",
  "message": "Invalid format",
  "details": {
    "field": "session_id",
    "expected_format": "UUID",
    "received": "invalid-uuid"
  }
}
```

### VAL_005: Array Size Exceeded
- **HTTP Status**: 400
- **Description**: Array contains too many items
- **Solution**: Reduce array size or paginate

```json
{
  "code": "VAL_005",
  "message": "Array size exceeded",
  "details": {
    "field": "samples",
    "max_items": 1000,
    "received": 1500
  }
}
```

---

## Session Errors (SES_*)

### SES_001: Session Not Found
- **HTTP Status**: 404
- **Description**: Requested session doesn't exist
- **Solution**: Verify session ID or create new session

```json
{
  "code": "SES_001",
  "message": "Session not found",
  "details": {
    "session_id": "550e8400-e29b-41d4-a716-446655440000"
  }
}
```

### SES_002: Session Expired
- **HTTP Status**: 410
- **Description**: Session has expired
- **Solution**: Create a new session

```json
{
  "code": "SES_002",
  "message": "Session has expired",
  "details": {
    "expired_at": "2026-01-30T10:00:00Z"
  }
}
```

### SES_003: Session Conflict
- **HTTP Status**: 409
- **Description**: Conflicting session state
- **Solution**: Resolve conflict or force override

```json
{
  "code": "SES_003",
  "message": "Session state conflict",
  "details": {
    "current_phase": "crystallizing",
    "requested_phase": "dormant"
  }
}
```

---

## Biometric Errors (BIO_*)

### BIO_001: Insufficient Samples
- **HTTP Status**: 400
- **Description**: Not enough biometric samples for analysis
- **Solution**: Collect more samples before requesting analysis

```json
{
  "code": "BIO_001",
  "message": "Insufficient biometric samples",
  "details": {
    "required": 10,
    "received": 3
  }
}
```

### BIO_002: Invalid Sample Data
- **HTTP Status**: 400
- **Description**: Biometric sample data is invalid
- **Solution**: Verify sample format and values

```json
{
  "code": "BIO_002",
  "message": "Invalid biometric sample",
  "details": {
    "sample_index": 5,
    "reason": "Coordinates out of viewport bounds"
  }
}
```

### BIO_003: Sample Timestamp Gap
- **HTTP Status**: 400
- **Description**: Large time gap between samples
- **Solution**: Ensure continuous sample collection

```json
{
  "code": "BIO_003",
  "message": "Sample timestamp gap detected",
  "details": {
    "gap_ms": 5000,
    "max_allowed_ms": 1000
  }
}
```

---

## Pattern Errors (PAT_*)

### PAT_001: Unknown Pattern Type
- **HTTP Status**: 400
- **Description**: Requested pattern type doesn't exist
- **Solution**: Use valid pattern type from `/patterns/types`

```json
{
  "code": "PAT_001",
  "message": "Unknown pattern type",
  "details": {
    "requested": "invalid_type",
    "available": ["quantum", "voronoi", "neural", "fractal", "crystalline", "organic"]
  }
}
```

### PAT_002: Pattern Generation Failed
- **HTTP Status**: 500
- **Description**: Failed to generate pattern
- **Solution**: Retry or adjust parameters

```json
{
  "code": "PAT_002",
  "message": "Pattern generation failed",
  "details": {
    "reason": "GPU memory exhausted"
  }
}
```

### PAT_003: Pattern Limit Exceeded
- **HTTP Status**: 429
- **Description**: Too many active patterns
- **Solution**: Wait for patterns to dissolve or manually clear

```json
{
  "code": "PAT_003",
  "message": "Pattern limit exceeded",
  "details": {
    "active": 10,
    "limit": 10
  }
}
```

---

## Rate Limiting Errors (RATE_*)

### RATE_001: Request Rate Exceeded
- **HTTP Status**: 429
- **Description**: Too many requests in time window
- **Solution**: Wait for `Retry-After` seconds

```json
{
  "code": "RATE_001",
  "message": "Rate limit exceeded",
  "details": {
    "limit": 100,
    "window_seconds": 60,
    "retry_after": 30
  }
}
```

### RATE_002: Burst Limit Exceeded
- **HTTP Status**: 429
- **Description**: Too many requests in short burst
- **Solution**: Implement request queuing

```json
{
  "code": "RATE_002",
  "message": "Burst limit exceeded",
  "details": {
    "burst_limit": 10,
    "retry_after": 5
  }
}
```

---

## WebSocket Errors (WS_*)

### WS_001: Connection Failed
- **HTTP Status**: N/A (WebSocket)
- **Description**: Failed to establish WebSocket connection
- **Solution**: Check network and retry

```json
{
  "code": "WS_001",
  "message": "WebSocket connection failed",
  "details": {
    "reason": "Maximum connections exceeded"
  }
}
```

### WS_002: Invalid Message Format
- **HTTP Status**: N/A (WebSocket)
- **Description**: WebSocket message format invalid
- **Solution**: Follow WebSocket protocol specification

```json
{
  "code": "WS_002",
  "message": "Invalid WebSocket message format",
  "details": {
    "expected": "JSON object",
    "received": "string"
  }
}
```

### WS_003: Authentication Timeout
- **HTTP Status**: N/A (WebSocket)
- **Description**: Auth message not received in time
- **Solution**: Send auth message within 5 seconds of connect

```json
{
  "code": "WS_003",
  "message": "Authentication timeout",
  "details": {
    "timeout_seconds": 5
  }
}
```

---

## Server Errors (SRV_*)

### SRV_001: Internal Error
- **HTTP Status**: 500
- **Description**: Unexpected server error
- **Solution**: Contact support with request_id

```json
{
  "code": "SRV_001",
  "message": "Internal server error",
  "details": {
    "request_id": "abc123"
  }
}
```

### SRV_002: Service Unavailable
- **HTTP Status**: 503
- **Description**: Service temporarily unavailable
- **Solution**: Retry after `Retry-After` seconds

```json
{
  "code": "SRV_002",
  "message": "Service temporarily unavailable",
  "details": {
    "reason": "Maintenance in progress",
    "retry_after": 300
  }
}
```

### SRV_003: Dependency Error
- **HTTP Status**: 502
- **Description**: Upstream service error
- **Solution**: Check system status page

```json
{
  "code": "SRV_003",
  "message": "Upstream service error",
  "details": {
    "service": "redis",
    "status": "unhealthy"
  }
}
```

---

## Error Handling Best Practices

1. **Always check the `code` field** for programmatic error handling
2. **Log the `request_id`** for debugging with support
3. **Implement exponential backoff** for 429 and 5xx errors
4. **Parse `details` field** for specific error context
5. **Handle WebSocket errors** separately from HTTP errors

## Contact Support

If you encounter persistent errors:
- Include the `request_id` from the error response
- Provide timestamp and endpoint
- Describe expected vs actual behavior

Support: support@eidolon.dev
