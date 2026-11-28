/**
 * TelemetryAggregator
 * FlagSentry Autonomous Canary Rollout Engine
 *
 * Maintains a rolling 15-second sliding window of metrics isolated per variant
 * ('control' vs 'canary'), calculating total requests, errors (5xx), error rate,
 * and p95/p50/p99 latency independently for each variant.
 */

export interface TelemetrySample {
  variant: 'control' | 'canary' | string;
  statusCode: number;
  latencyMs: number;
  timestamp: number;
}

export interface VariantMetrics {
  total: number;
  errors: number;
  errorRate: number; // 0.0 to 1.0 (5xx / total)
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

export class TelemetryAggregator {
  private windowDurationMs: number;
  private samples: TelemetrySample[] = [];

  constructor(windowDurationSeconds: number = 15) {
    this.windowDurationMs = windowDurationSeconds * 1000;
  }

  /**
   * Ingests a new telemetry receipt from target-app.
   */
  public recordSample(sample: Omit<TelemetrySample, 'timestamp'> & { timestamp?: number }): void {
    const timestamp = sample.timestamp || Date.now();
    this.samples.push({
      variant: sample.variant.toLowerCase().trim(),
      statusCode: sample.statusCode,
      latencyMs: Math.max(0, sample.latencyMs),
      timestamp,
    });

    this.pruneOldSamples(timestamp);
  }

  /**
   * Ingests a batch of telemetry receipts.
   */
  public recordBatch(samples: Array<Omit<TelemetrySample, 'timestamp'> & { timestamp?: number }>): void {
    for (const sample of samples) {
      this.recordSample(sample);
    }
  }

  /**
   * Evicts samples that have aged out of the sliding window.
   */
  public pruneOldSamples(now: number = Date.now()): void {
    const cutoff = now - this.windowDurationMs;
    // Fast path: find first index >= cutoff
    let firstValidIndex = 0;
    while (firstValidIndex < this.samples.length && this.samples[firstValidIndex].timestamp < cutoff) {
      firstValidIndex++;
    }
    if (firstValidIndex > 0) {
      this.samples.splice(0, firstValidIndex);
    }
  }

  /**
   * Computes isolated metrics for a given variant within the current window.
   */
  public getMetricsForVariant(variant: string, now: number = Date.now()): VariantMetrics {
    this.pruneOldSamples(now);
    const normalizedVariant = variant.toLowerCase().trim();
    const matchingSamples = this.samples.filter((s) => s.variant === normalizedVariant);

    if (matchingSamples.length === 0) {
      return {
        total: 0,
        errors: 0,
        errorRate: 0,
        p50LatencyMs: 0,
        p95LatencyMs: 0,
        p99LatencyMs: 0,
        avgLatencyMs: 0,
        minLatencyMs: 0,
        maxLatencyMs: 0,
      };
    }

    const total = matchingSamples.length;
    let errors = 0;
    let sumLatency = 0;
    const latencies: number[] = new Array(total);

    for (let i = 0; i < total; i++) {
      const s = matchingSamples[i];
      if (s.statusCode >= 500) {
        errors++;
      }
      sumLatency += s.latencyMs;
      latencies[i] = s.latencyMs;
    }

    latencies.sort((a, b) => a - b);

    const errorRate = total > 0 ? Number((errors / total).toFixed(4)) : 0;
    const avgLatencyMs = Number((sumLatency / total).toFixed(1));
    const minLatencyMs = latencies[0];
    const maxLatencyMs = latencies[total - 1];

    const p50Index = Math.min(total - 1, Math.floor(total * 0.5));
    const p95Index = Math.min(total - 1, Math.floor(total * 0.95));
    const p99Index = Math.min(total - 1, Math.floor(total * 0.99));

    return {
      total,
      errors,
      errorRate,
      p50LatencyMs: latencies[p50Index],
      p95LatencyMs: latencies[p95Index],
      p99LatencyMs: latencies[p99Index],
      avgLatencyMs,
      minLatencyMs,
      maxLatencyMs,
    };
  }

  /**
   * Generates a complete snapshot of both variants in the current window.
   */
  public getSnapshot(now: number = Date.now()): TelemetrySnapshot {
    this.pruneOldSamples(now);
    const control = this.getMetricsForVariant('control', now);
    const canary = this.getMetricsForVariant('canary', now);

    return {
      timestamp: now,
      windowDurationSeconds: this.windowDurationMs / 1000,
      totalRequests: this.samples.length,
      control,
      canary,
    };
  }

  /**
   * Clears all samples.
   */
  public reset(): void {
    this.samples = [];
  }

  /**
   * Returns current active sample count.
   */
  public getSampleCount(): number {
    return this.samples.length;
  }
}
