'use client';

import React from 'react';
import { TelemetrySnapshot, CanaryGuardrails, EngineState } from '../types/flagsentry';
import { Gauge, ShieldCheck, ShieldAlert, Cpu, Activity, Clock } from 'lucide-react';

interface ExecutiveMetricsBarProps {
  telemetry: TelemetrySnapshot;
  guardrails: CanaryGuardrails;
  currentWeightPercent: number;
  engineState: EngineState;
}

export const ExecutiveMetricsBar: React.FC<ExecutiveMetricsBarProps> = ({
  telemetry,
  guardrails,
  currentWeightPercent,
  engineState,
}) => {
  const windowSecs = telemetry.windowDurationSeconds || 15;
  const rps = (telemetry.totalRequests / windowSecs).toFixed(1);

  const controlPct = 100 - currentWeightPercent;
  const canaryPct = currentWeightPercent;

  const isBreached =
    telemetry.canary.total >= guardrails.minSamples &&
    (telemetry.canary.errorRate > guardrails.maxErrorRate ||
      telemetry.canary.p95LatencyMs > guardrails.maxP95LatencyMs);

  const latencyDeltaMs = telemetry.canary.p95LatencyMs - telemetry.control.p95LatencyMs;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {/* 1. Live Throughput */}
      <div className="glass-panel glass-panel-interactive rounded-2xl p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between text-xs font-sans text-zinc-400">
          <span className="uppercase tracking-wider text-[11px] font-medium">Throughput</span>
          <Activity className="h-4 w-4 text-zinc-400" />
        </div>
        <div className="my-2">
          <div className="flex items-baseline space-x-1.5">
            <span className="font-serif text-2xl sm:text-3xl font-normal text-white">
              {rps}
            </span>
            <span className="font-mono text-xs text-zinc-400">req/s</span>
          </div>
          <div className="font-sans text-[11px] text-zinc-500 mt-0.5">
            {telemetry.totalRequests} calls in {windowSecs}s window
          </div>
        </div>
        <div className="w-full bg-white/10 h-1 rounded-full overflow-hidden">
          <div
            className="bg-white h-full transition-all duration-300"
            style={{ width: `${Math.min(100, (parseFloat(rps) / 30) * 100)}%` }}
          />
        </div>
      </div>

      {/* 2. Flagsmith Dial Split */}
      <div className="glass-panel glass-panel-interactive rounded-2xl p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between text-xs font-sans text-zinc-400">
          <span className="uppercase tracking-wider text-[11px] font-medium">Dial Allocation</span>
          <Gauge className="h-4 w-4 text-zinc-400" />
        </div>
        <div className="my-2">
          <div className="flex items-baseline space-x-2">
            <span className="font-serif text-2xl sm:text-3xl font-normal text-white">
              {canaryPct}%
            </span>
            <span className="font-sans text-xs text-zinc-400">Canary Target</span>
          </div>
          <div className="font-sans text-[11px] text-zinc-500 mt-0.5">
            {controlPct}% Stable Control baseline
          </div>
        </div>
        <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden flex">
          <div
            className="bg-white/40 h-full transition-all duration-500"
            style={{ width: `${controlPct}%` }}
          />
          <div
            className="bg-white h-full transition-all duration-500"
            style={{ width: `${canaryPct}%` }}
          />
        </div>
      </div>

      {/* 3. Guardrail Health */}
      <div
        className={`glass-panel glass-panel-interactive rounded-2xl p-4 flex flex-col justify-between ${
          isBreached || engineState === 'ROLLED_BACK'
            ? 'border-rose-500/50 bg-rose-950/20'
            : 'border-white/10'
        }`}
      >
        <div className="flex items-center justify-between text-xs font-sans text-zinc-400">
          <span className="uppercase tracking-wider text-[11px] font-medium">Guardrail State</span>
          {isBreached || engineState === 'ROLLED_BACK' ? (
            <ShieldAlert className="h-4 w-4 text-rose-400" />
          ) : (
            <ShieldCheck className="h-4 w-4 text-white" />
          )}
        </div>
        <div className="my-2">
          <div className="flex items-baseline space-x-1.5">
            <span
              className={`font-serif text-xl sm:text-2xl font-normal ${
                isBreached || engineState === 'ROLLED_BACK'
                  ? 'text-rose-300'
                  : engineState === 'RUNNING'
                  ? 'text-white'
                  : 'text-zinc-200'
              }`}
            >
              {engineState === 'ROLLED_BACK'
                ? 'Tripped (0%)'
                : isBreached
                ? 'Breaching'
                : 'Armed & Safe'}
            </span>
          </div>
          <div className="font-sans text-[11px] text-zinc-500 mt-0.5">
            Max {(guardrails.maxErrorRate * 100).toFixed(0)}% err &middot; {guardrails.maxP95LatencyMs}ms p95
          </div>
        </div>
        <div className="flex items-center space-x-1.5 text-[10px] font-mono text-zinc-400">
          <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
          <span>Active tripwire monitoring</span>
        </div>
      </div>

      {/* 4. Canary P95 Latency */}
      <div className="glass-panel glass-panel-interactive rounded-2xl p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between text-xs font-sans text-zinc-400">
          <span className="uppercase tracking-wider text-[11px] font-medium">Canary P95</span>
          <Clock className="h-4 w-4 text-zinc-400" />
        </div>
        <div className="my-2">
          <div className="flex items-baseline space-x-1.5">
            <span className="font-serif text-2xl sm:text-3xl font-normal text-white">
              {telemetry.canary.p95LatencyMs}
            </span>
            <span className="font-mono text-xs text-zinc-400">ms</span>
            {latencyDeltaMs !== 0 && (
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                  latencyDeltaMs > 0 ? 'bg-white/10 text-zinc-300' : 'bg-white/15 text-white'
                }`}
              >
                {latencyDeltaMs > 0 ? `+${latencyDeltaMs}ms` : `${latencyDeltaMs}ms`}
              </span>
            )}
          </div>
          <div className="font-sans text-[11px] text-zinc-500 mt-0.5">
            Baseline: {telemetry.control.p95LatencyMs}ms &middot; P50: {telemetry.canary.p50LatencyMs}ms
          </div>
        </div>
        <div className="w-full bg-white/10 h-1 rounded-full overflow-hidden">
          <div
            className="bg-white h-full transition-all duration-300"
            style={{
              width: `${Math.min(100, (telemetry.canary.p95LatencyMs / guardrails.maxP95LatencyMs) * 100)}%`,
            }}
          />
        </div>
      </div>
    </div>
  );
};
