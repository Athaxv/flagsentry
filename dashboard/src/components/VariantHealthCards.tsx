'use client';

import React from 'react';
import { VariantMetrics, CanaryGuardrails } from '../types/flagsentry';
import { Activity, AlertTriangle, ShieldCheck, Cpu, Zap, Clock, Info } from 'lucide-react';

interface VariantHealthCardsProps {
  control: VariantMetrics;
  canary: VariantMetrics;
  guardrails: CanaryGuardrails;
}

export const VariantHealthCards: React.FC<VariantHealthCardsProps> = ({
  control,
  canary,
  guardrails,
}) => {
  const canaryErrorBreach =
    canary.total >= guardrails.minSamples && canary.errorRate > guardrails.maxErrorRate;
  const canaryLatencyBreach =
    canary.total >= guardrails.minSamples && canary.p95LatencyMs > guardrails.maxP95LatencyMs;

  const controlErrorPct = (control.errorRate * 100).toFixed(1);
  const canaryErrorPct = (canary.errorRate * 100).toFixed(1);
  const maxErrorPct = (guardrails.maxErrorRate * 100).toFixed(1);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
      {/* 1. Control Variant Card */}
      <div className="glass-panel rounded-3xl p-6 sm:p-7 space-y-5 shadow-glass">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3.5">
            <div className="h-10 w-10 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-white">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h4 className="font-serif text-base sm:text-lg font-normal text-white flex items-center space-x-2">
                <span>Control Variant</span>
                <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 border border-white/20 text-zinc-300">
                  Stable Baseline
                </span>
              </h4>
              <p className="font-sans text-xs text-zinc-400">Legacy checkout logic (V1)</p>
            </div>
          </div>
          <span className="font-mono text-xs px-3 py-1 rounded-xl bg-white/5 border border-white/10 text-zinc-300">
            {control.total} requests
          </span>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          {/* Error Rate */}
          <div className="p-4 rounded-2xl bg-black/60 border border-white/10">
            <div className="font-sans text-xs text-zinc-400 mb-1">5xx Error Rate</div>
            <div className="font-serif text-2xl font-normal text-white">
              {controlErrorPct}%
            </div>
            <div className="font-mono text-[11px] text-zinc-500 mt-1">
              {control.errors} / {control.total} errors
            </div>
          </div>

          {/* P95 Latency */}
          <div className="p-4 rounded-2xl bg-black/60 border border-white/10">
            <div className="font-sans text-xs text-zinc-400 mb-1">P95 Latency</div>
            <div className="font-serif text-2xl font-normal text-white">
              {control.p95LatencyMs}<span className="font-mono text-xs text-zinc-400 ml-1">ms</span>
            </div>
            <div className="font-mono text-[11px] text-zinc-500 mt-1">
              Avg: {control.avgLatencyMs}ms
            </div>
          </div>
        </div>

        {/* Latency Percentile Ladder */}
        <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs font-mono text-zinc-400 px-1">
          <span>P50: <strong className="text-white">{control.p50LatencyMs}ms</strong></span>
          <span>Avg: <strong className="text-white">{control.avgLatencyMs}ms</strong></span>
          <span>P95: <strong className="text-white">{control.p95LatencyMs}ms</strong></span>
          <span>P99: <strong className="text-white">{control.p99LatencyMs}ms</strong></span>
        </div>
      </div>

      {/* 2. Canary Variant Card */}
      <div
        className={`glass-panel rounded-3xl p-6 sm:p-7 space-y-5 shadow-glass transition-all duration-300 ${
          canaryErrorBreach || canaryLatencyBreach
            ? 'border-rose-500/60 bg-rose-950/25 shadow-rose-950/40'
            : 'border-white/15'
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3.5">
            <div
              className={`h-10 w-10 rounded-2xl border flex items-center justify-center transition-all ${
                canaryErrorBreach || canaryLatencyBreach
                  ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                  : 'bg-white/15 border-white/30 text-white'
              }`}
            >
              {canaryErrorBreach || canaryLatencyBreach ? (
                <AlertTriangle className="h-5 w-5 text-rose-300" />
              ) : (
                <Zap className="h-5 w-5 text-white" />
              )}
            </div>
            <div>
              <h4 className="font-serif text-base sm:text-lg font-normal text-white flex items-center space-x-2">
                <span>Canary Variant</span>
                <span
                  className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    canaryErrorBreach || canaryLatencyBreach
                      ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                      : 'bg-white text-black border-white'
                  }`}
                >
                  Target V2
                </span>
              </h4>
              <p className="font-sans text-xs text-zinc-400">Under autonomous tripwire scrutiny</p>
            </div>
          </div>
          <span className="font-mono text-xs px-3 py-1 rounded-xl bg-white/5 border border-white/10 text-zinc-300">
            {canary.total} requests
          </span>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          {/* Error Rate */}
          <div
            className={`p-4 rounded-2xl border transition-all ${
              canaryErrorBreach
                ? 'bg-rose-950/60 border-rose-500/50'
                : 'bg-black/60 border-white/10'
            }`}
          >
            <div className="flex items-center justify-between font-sans text-xs text-zinc-400 mb-1">
              <span>5xx Error Rate</span>
              <span className="font-mono text-[10px] text-zinc-500">Max: {maxErrorPct}%</span>
            </div>
            <div
              className={`font-serif text-2xl font-normal ${
                canaryErrorBreach ? 'text-rose-300 font-semibold' : 'text-white'
              }`}
            >
              {canaryErrorPct}%
            </div>
            <div className="font-mono text-[11px] text-zinc-500 mt-1">
              {canary.errors} / {canary.total} errors
            </div>
          </div>

          {/* P95 Latency */}
          <div
            className={`p-4 rounded-2xl border transition-all ${
              canaryLatencyBreach
                ? 'bg-rose-950/60 border-rose-500/50'
                : 'bg-black/60 border-white/10'
            }`}
          >
            <div className="flex items-center justify-between font-sans text-xs text-zinc-400 mb-1">
              <span>P95 Latency</span>
              <span className="font-mono text-[10px] text-zinc-500">
                Max: {guardrails.maxP95LatencyMs}ms
              </span>
            </div>
            <div
              className={`font-serif text-2xl font-normal ${
                canaryLatencyBreach ? 'text-rose-300 font-semibold' : 'text-white'
              }`}
            >
              {canary.p95LatencyMs}
              <span className="font-mono text-xs text-zinc-400 ml-1">ms</span>
            </div>
            <div className="font-mono text-[11px] text-zinc-500 mt-1">
              Avg: {canary.avgLatencyMs}ms
            </div>
          </div>
        </div>

        {/* Latency Percentile Ladder */}
        <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs font-mono text-zinc-400 px-1">
          <span>P50: <strong className="text-white">{canary.p50LatencyMs}ms</strong></span>
          <span>Avg: <strong className="text-white">{canary.avgLatencyMs}ms</strong></span>
          <span>P95: <strong className="text-white">{canary.p95LatencyMs}ms</strong></span>
          <span>P99: <strong className="text-white">{canary.p99LatencyMs}ms</strong></span>
        </div>
      </div>
    </div>
  );
};
