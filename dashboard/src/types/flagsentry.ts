export type EngineState = 'IDLE' | 'RUNNING' | 'PROMOTED' | 'ROLLED_BACK';

export interface CanaryStep {
  weightPercent: number;
  soakDurationSeconds: number;
}

export interface CanaryGuardrails {
  maxErrorRate: number;
  maxP95LatencyMs: number;
  minSamples: number;
}

export interface VariantMetrics {
  total: number;
  errors: number;
  errorRate: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  avgLatencyMs: number;
  minLatencyMs: number;
  maxLatencyMs: number;
}

export interface TelemetrySnapshot {
  timestamp: number;
  windowDurationSeconds: number;
  totalRequests: number;
  control: VariantMetrics;
  canary: VariantMetrics;
}

export interface AuditLogEntry {
  id: string;
  timestamp: number;
  fromState: EngineState;
  toState: EngineState;
  action: string;
  details: string;
  weightPercent?: number;
  reason?: string;
  metrics?: {
    canary?: VariantMetrics;
    control?: VariantMetrics;
  };
  flagsmithMutation?: {
    featureStateId?: number;
    variationStateId?: number;
    optionId?: number;
    percentage?: number;
    versionUuid?: string;
  };
}

export interface CanaryStatus {
  state: EngineState;
  currentStepIndex: number;
  currentWeightPercent: number;
  stepStartedAt: number | null;
  stepSoakRemainingSeconds: number;
  steps: CanaryStep[];
  guardrails: CanaryGuardrails;
  rollbackReason: string | null;
  lastEvaluationReason: string | null;
  featureTarget: {
    featureId: number;
    featureName: string;
    featureStateId: number;
    variationStateId: number;
    optionId: number;
    canaryPercent: number;
  } | null;
  telemetry: TelemetrySnapshot;
  auditLog: AuditLogEntry[];
}

export interface ChaosConfig {
  failureRate: number;
  extraLatencyMs: number;
}
