/**
 * EIDOLON data “types” (runtime-safe JS module)
 * IMPORTANT: This file must contain ZERO TypeScript syntax.
 * We keep JSDoc typedefs for editor hints, and export placeholders to avoid import errors.
 */

// === BIOMETRIC DATA ===
/**
 * @typedef {Object} BiometricData
 * @property {number} timestamp
 * @property {number=} heart_rate
 * @property {number=} heart_rate_variability
 * @property {number=} skin_conductance
 * @property {number=} skin_temperature
 * @property {number=} respiratory_rate
 * @property {number=} blood_oxygen
 * @property {number=} pupil_dilation
 * @property {number=} blink_rate
 */

// === COGNITIVE STATE ===
/**
 * @typedef {Object} CognitiveState
 * @property {string} cognitive_state
 * @property {number} cognitive_load
 * @property {number} focus_score
 * @property {number} stress_level
 * @property {number} engagement_level
 * @property {string[]} recommendations
 * @property {Object.<string, any>} metadata
 */

// === PATTERN DATA ===
/**
 * @typedef {Object} PatternData
 * @property {string} pattern_type
 * @property {number} confidence
 * @property {string} detected_at
 * @property {Object.<string, any>} features
 * @property {{vertices?: number[][], colors?: string[], intensity?: number}=} visual_data
 */

/**
 * @typedef {Object} PatternCluster
 * @property {number} cluster_id
 * @property {PatternData[]} patterns
 * @property {Object.<string, any>} centroid
 */

// === CURSOR TRACKING ===
/**
 * @typedef {Object} CursorPoint
 * @property {number} x
 * @property {number} y
 * @property {number} timestamp
 * @property {number=} velocity
 * @property {number=} acceleration
 * @property {number=} pressure
 */

// === HESITATION ANALYSIS ===
/**
 * @typedef {Object} HesitationPoint
 * @property {number} timestamp
 * @property {{x:number, y:number}} position
 * @property {number} score
 * @property {number} avg_velocity
 * @property {number} variance
 * @property {number} direction_changes
 */

/**
 * @typedef {Object} HesitationAnalysis
 * @property {number} hesitation_score
 * @property {HesitationPoint[]} hesitation_points
 * @property {number} uncertainty_level
 * @property {number} confidence
 * @property {Object.<string, any>} metadata
 */

// === INTENT PREDICTION ===
/**
 * @typedef {Object} Intent
 * @property {string} intent
 * @property {number} probability
 * @property {number} time_horizon
 * @property {number} confidence
 */

/**
 * @typedef {Object} IntentPrediction
 * @property {Intent[]} predicted_intents
 * @property {Object.<string, number>} confidence_scores
 * @property {string[]} action_recommendations
 * @property {{time_offset:number, intent:string, probability:number}[]} temporal_progression
 */

// === WEBSOCKET MESSAGES ===
/**
 * @typedef {Object} WebSocketMessage
 * @property {string} type
 * @property {any} data
 * @property {number} timestamp
 * @property {string=} requestId
 */

/**
 * @typedef {Object} WebSocketConfig
 * @property {string} url
 * @property {number=} reconnectInterval
 * @property {number=} maxReconnectAttempts
 * @property {number=} heartbeatInterval
 * @property {string=} token
 */

// === PATTERN CRYSTALLIZATION ===
/**
 * @typedef {Object} CrystallizationEvent
 * @property {'nucleation'|'growth'|'stabilization'|'manifestation'|'dissolving'} phase
 * @property {number} progress
 * @property {PatternData[]} patterns
 * @property {number} duration
 * @property {number} time
 */

// === GPU COMPUTATION ===
/**
 * @typedef {Object} GPUComputeResult
 * @property {'webgpu'|'webgl'|'cpu'} backend
 * @property {Float32Array} output
 * @property {number} latency
 * @property {boolean} success
 */

// === SYSTEM STATUS ===
/**
 * @typedef {Object} SystemStatus
 * @property {string} version
 * @property {boolean} initialized
 * @property {boolean} ready
 * @property {'void'|'listening'|'crystallizing'|'manifested'} phase
 * @property {{
 *  cursorPosition:{x:number,y:number},
 *  cursorVelocity:number,
 *  cursorAcceleration:number,
 *  hesitationIndex:number,
 *  stillnessDuration:number,
 *  intentVector:{x:number,y:number,magnitude:number},
 *  attentionFocus:{x:number,y:number},
 *  cognitiveLoad:number
 * }} biometrics
 * @property {{ghostTracker:boolean, hesitation:boolean, gpu:any, crystallization:any}} engines
 */

// Runtime placeholders to prevent “export not found” if code imports these names.
// Do NOT rely on these values at runtime.
export const BiometricData = null;
export const CognitiveState = null;
export const PatternData = null;
export const PatternCluster = null;
export const CursorPoint = null;
export const HesitationPoint = null;
export const HesitationAnalysis = null;
export const Intent = null;
export const IntentPrediction = null;
export const WebSocketMessage = null;
export const WebSocketConfig = null;
export const CrystallizationEvent = null;
export const GPUComputeResult = null;
export const SystemStatus = null;

// Optional single namespace export
export const Types = {};
