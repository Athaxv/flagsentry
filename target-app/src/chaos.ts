/**
 * Chaos Injection Module
 * FlagSentry Target App
 *
 * Allows dynamic injection of HTTP 500 errors or synthetic latency into CANARY requests only.
 * Control requests always remain isolated and unaffected.
 */

export interface ChaosConfig {
  failureRate: number; // 0.0 to 1.0 (probability of 500 error on canary)
  extraLatencyMs: number; // additional milliseconds to add to canary latency
}

let chaosState: ChaosConfig = {
  failureRate: 0.0,
  extraLatencyMs: 0,
};

export function getChaosConfig(): ChaosConfig {
  return { ...chaosState };
}

export function setChaosConfig(config: Partial<ChaosConfig>): ChaosConfig {
  if (typeof config.failureRate === 'number') {
    chaosState.failureRate = Math.min(1.0, Math.max(0.0, config.failureRate));
  }
  if (typeof config.extraLatencyMs === 'number') {
    chaosState.extraLatencyMs = Math.max(0, config.extraLatencyMs);
  }
  return { ...chaosState };
}

export function resetChaos(): ChaosConfig {
  chaosState = { failureRate: 0.0, extraLatencyMs: 0 };
  return { ...chaosState };
}

export interface ChaosResult {
  statusCode: number;
  latencyMs: number;
  isChaosInjected: boolean;
}

/**
 * Applies chaos rules strictly to canary requests.
 * Control variant is never impacted by chaos.
 */
export function applyChaos(variant: string, baseLatencyMs: number): ChaosResult {
  const isCanary = variant.toLowerCase().trim() === 'canary';

  // Control traffic is always protected
  if (!isCanary) {
    return {
      statusCode: 200,
      latencyMs: baseLatencyMs,
      isChaosInjected: false,
    };
  }

  // Calculate canary latency with extra simulated latency
  const latencyMs = baseLatencyMs + chaosState.extraLatencyMs;

  // Evaluate failure rate probability
  if (chaosState.failureRate > 0 && Math.random() < chaosState.failureRate) {
    return {
      statusCode: 500,
      latencyMs,
      isChaosInjected: true,
    };
  }

  return {
    statusCode: 200,
    latencyMs,
    isChaosInjected: false,
  };
}
