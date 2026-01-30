# EIDOLON Sovereign - WebSocket Protocol Specification

This document defines the WebSocket protocol for real-time biometric streaming and cognitive state updates.

## Connection

### Endpoint
```
ws://localhost:8000/ws/cognitive
wss://api.eidolon.dev/ws/cognitive (Production)
```

### Connection Parameters
- **Subprotocol**: `eidolon.v1`
- **Compression**: permessage-deflate (optional)
- **Ping/Pong**: 30-second interval

---

## Authentication Flow

Authentication must occur within 5 seconds of connection establishment.

### 1. Connect
```javascript
const ws = new WebSocket('ws://localhost:8000/ws/cognitive', 'eidolon.v1');
```

### 2. Send Auth Message
```json
{
  "type": "auth",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "session_id": "550e8400-e29b-41d4-a716-446655440000"
}
```

### 3. Receive Auth Response
**Success:**
```json
{
  "type": "auth_success",
  "session_id": "550e8400-e29b-41d4-a716-446655440000",
  "user_id": "user_123",
  "expires_at": "2026-01-30T13:00:00Z"
}
```

**Failure:**
```json
{
  "type": "auth_error",
  "code": "AUTH_002",
  "message": "Invalid authentication token"
}
```

---

## Message Types

### Client → Server Messages

#### biometric_sample
Single biometric sample.

```json
{
  "type": "biometric_sample",
  "data": {
    "x": 960,
    "y": 540,
    "timestamp": 1706619600000,
    "velocity": 150.5,
    "acceleration": 25.3,
    "pressure": 0.8
  }
}
```

#### biometric_batch
Batch of biometric samples (preferred for efficiency).

```json
{
  "type": "biometric_batch",
  "data": {
    "samples": [
      {"x": 960, "y": 540, "timestamp": 1706619600000},
      {"x": 965, "y": 542, "timestamp": 1706619600016},
      {"x": 970, "y": 545, "timestamp": 1706619600032}
    ]
  }
}
```

#### stillness_start
User has begun stillness period.

```json
{
  "type": "stillness_start",
  "data": {
    "position": {"x": 960, "y": 540},
    "timestamp": 1706619600000
  }
}
```

#### stillness_end
User has ended stillness period.

```json
{
  "type": "stillness_end",
  "data": {
    "duration_ms": 1500,
    "position": {"x": 960, "y": 540},
    "timestamp": 1706619601500
  }
}
```

#### pattern_trigger
Request pattern crystallization.

```json
{
  "type": "pattern_trigger",
  "data": {
    "pattern_type": "quantum",
    "position": {"x": 960, "y": 540},
    "biometrics": {
      "stillness_duration_ms": 1500,
      "hesitation_index": 0.3
    }
  }
}
```

#### phase_change_request
Request phase transition.

```json
{
  "type": "phase_change_request",
  "data": {
    "target_phase": "crystallizing",
    "reason": "stillness_threshold_reached"
  }
}
```

#### ping
Keep-alive ping (automatic in most clients).

```json
{
  "type": "ping",
  "timestamp": 1706619600000
}
```

### Server → Client Messages

#### cognitive_state
Current cognitive state update.

```json
{
  "type": "cognitive_state",
  "data": {
    "phase": "tracking",
    "confidence": 0.85,
    "stillness_duration_ms": 800,
    "biometrics": {
      "velocity": 45.2,
      "hesitation_index": 0.25,
      "cognitive_load": 0.4
    }
  }
}
```

#### phase_changed
Phase transition notification.

```json
{
  "type": "phase_changed",
  "data": {
    "previous_phase": "tracking",
    "current_phase": "crystallizing",
    "timestamp": 1706619600000,
    "trigger": "stillness_threshold"
  }
}
```

#### pattern_nucleating
Pattern has started nucleating.

```json
{
  "type": "pattern_nucleating",
  "data": {
    "pattern_id": "pat_abc123",
    "pattern_type": "quantum",
    "position": {"x": 960, "y": 540},
    "progress": 0.05
  }
}
```

#### pattern_progress
Pattern crystallization progress update.

```json
{
  "type": "pattern_progress",
  "data": {
    "pattern_id": "pat_abc123",
    "stage": "growth",
    "progress": 0.45,
    "intensity": 0.5
  }
}
```

#### pattern_manifested
Pattern has fully manifested.

```json
{
  "type": "pattern_manifested",
  "data": {
    "pattern_id": "pat_abc123",
    "pattern_type": "quantum",
    "parameters": {
      "complexity": 0.7,
      "color_scheme": "ethereal"
    }
  }
}
```

#### pattern_dissolving
Pattern is dissolving.

```json
{
  "type": "pattern_dissolving",
  "data": {
    "pattern_id": "pat_abc123",
    "reason": "movement_detected",
    "progress": 0.3
  }
}
```

#### hesitation_detected
Hesitation pattern detected.

```json
{
  "type": "hesitation_detected",
  "data": {
    "hesitation_index": 0.65,
    "position": {"x": 960, "y": 540},
    "duration_ms": 200
  }
}
```

#### intent_inferred
User intent has been inferred.

```json
{
  "type": "intent_inferred",
  "data": {
    "intent": "focused",
    "confidence": 0.82,
    "probabilities": {
      "exploration": 0.12,
      "focused": 0.82,
      "confused": 0.06
    }
  }
}
```

#### heartbeat
Server heartbeat (every 30 seconds).

```json
{
  "type": "heartbeat",
  "timestamp": 1706619600000,
  "server_time": "2026-01-30T12:00:00Z"
}
```

#### pong
Response to client ping.

```json
{
  "type": "pong",
  "timestamp": 1706619600000
}
```

#### error
Error message.

```json
{
  "type": "error",
  "code": "WS_002",
  "message": "Invalid message format",
  "details": {
    "expected": "JSON object"
  }
}
```

---

## Message Flow Examples

### Typical Session Flow

```
Client                                   Server
  |                                        |
  |---- Connect WebSocket ---------------->|
  |<--- Connection Established ------------|
  |                                        |
  |---- auth {...} ----------------------->|
  |<--- auth_success {...} ----------------|
  |                                        |
  |---- biometric_batch {...} ------------>|
  |<--- cognitive_state {...} -------------|
  |                                        |
  |---- stillness_start {...} ------------>|
  |<--- phase_changed {tracking} ----------|
  |                                        |
  |---- stillness_end {1500ms} ----------->|
  |<--- phase_changed {crystallizing} -----|
  |<--- pattern_nucleating {...} ----------|
  |<--- pattern_progress {0.2} ------------|
  |<--- pattern_progress {0.5} ------------|
  |<--- pattern_progress {0.8} ------------|
  |<--- pattern_manifested {...} ----------|
  |<--- phase_changed {manifested} --------|
  |                                        |
  |---- biometric_batch {movement} ------->|
  |<--- pattern_dissolving {...} ----------|
  |<--- phase_changed {dissolving} --------|
  |                                        |
```

### Error Handling Flow

```
Client                                   Server
  |                                        |
  |---- Invalid JSON ---------------------->|
  |<--- error {WS_002} --------------------|
  |                                        |
  |---- auth {expired_token} ------------->|
  |<--- auth_error {AUTH_003} -------------|
  |<--- Connection Closed -----------------|
  |                                        |
```

---

## Rate Limits

| Message Type | Limit | Window |
|--------------|-------|--------|
| biometric_sample | 100/s | 1 second |
| biometric_batch | 10/s | 1 second |
| pattern_trigger | 10/m | 1 minute |
| Any message | 1000/m | 1 minute |

Exceeding limits results in:
```json
{
  "type": "error",
  "code": "RATE_001",
  "message": "Rate limit exceeded",
  "details": {
    "retry_after_ms": 1000
  }
}
```

---

## Binary Protocol (Optional)

For high-frequency biometric data, a binary protocol is available:

### Binary Biometric Sample (20 bytes)
```
Offset  Size  Type     Field
0       1     uint8    message_type (0x01 = biometric)
1       4     float32  x position
5       4     float32  y position
9       8     uint64   timestamp (ms)
17      2     uint16   velocity (* 100)
19      1     uint8    flags
```

### Binary Batch Header (4 bytes)
```
Offset  Size  Type     Field
0       1     uint8    message_type (0x02 = batch)
1       2     uint16   sample_count
3       1     uint8    reserved
```

Enable binary mode:
```json
{
  "type": "config",
  "binary_mode": true
}
```

---

## Reconnection Strategy

1. **Exponential Backoff**
   - Initial delay: 1 second
   - Max delay: 30 seconds
   - Multiplier: 2x
   - Jitter: ±20%

2. **Session Resumption**
   ```json
   {
     "type": "resume",
     "session_id": "550e8400-e29b-41d4-a716-446655440000",
     "last_sequence": 12345
   }
   ```

3. **Resume Response**
   ```json
   {
     "type": "resume_success",
     "missed_messages": 3,
     "current_sequence": 12348
   }
   ```

---

## Client Implementation Example

```javascript
class EidolonWebSocket {
  constructor(url, token) {
    this.url = url;
    this.token = token;
    this.ws = null;
    this.authenticated = false;
    this.messageHandlers = new Map();
  }

  connect() {
    this.ws = new WebSocket(this.url, 'eidolon.v1');
    
    this.ws.onopen = () => {
      this.send({ type: 'auth', token: this.token });
    };
    
    this.ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      this.handleMessage(message);
    };
    
    this.ws.onclose = (event) => {
      this.handleClose(event);
    };
  }

  handleMessage(message) {
    switch (message.type) {
      case 'auth_success':
        this.authenticated = true;
        break;
      case 'auth_error':
        throw new Error(message.message);
      default:
        const handler = this.messageHandlers.get(message.type);
        if (handler) handler(message.data);
    }
  }

  on(type, handler) {
    this.messageHandlers.set(type, handler);
  }

  send(message) {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  sendBiometricBatch(samples) {
    this.send({
      type: 'biometric_batch',
      data: { samples }
    });
  }
}
```

---

## Security Considerations

1. **Always use WSS** in production
2. **Validate all incoming messages** server-side
3. **Implement rate limiting** per connection
4. **Rotate tokens** regularly
5. **Log connection metadata** for audit trails
6. **Sanitize all data** before processing

---

## Versioning

Protocol version is negotiated via subprotocol:
- `eidolon.v1` - Current stable
- `eidolon.v2-beta` - Beta features

Check server capabilities:
```json
{
  "type": "capabilities",
  "request_id": "req_123"
}
```

Response:
```json
{
  "type": "capabilities_response",
  "request_id": "req_123",
  "version": "1.0",
  "features": ["binary_mode", "compression", "batch_samples"],
  "max_batch_size": 100,
  "heartbeat_interval_ms": 30000
}
```
