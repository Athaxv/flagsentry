'use client';

import React from 'react';
import { VariantMetrics, CanaryGuardrails } from '../types/flagsentry';
import { Activity, AlertTriangle, ShieldCheck, Cpu, Zap, Clock } from 'lucide-react';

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
  const canaryErrorBreach = canary.total >= guardrails.minSamples && canary.errorRate > guardrails.maxErrorRate;
  const canaryLatencyBreach = canary.total >= guardrails.minSamples && canary.p95LatencyMs > guardrails.maxP95LatencyMs;

  const controlErrorPct = (control.errorRate * 100).toFixed(1);
  const canaryErrorPct = (canary.errorRate * 100).toFixed(1);
  const maxErrorPct = (guardrails.maxErrorRate * 100).toFixed(1);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* 1. Control Variant Card */}
      <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 shadow-lg space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="h-9 w-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white flex items-center space-x-2">
                <span>Control Variant</span>
                <span className="px-2 py-0.5 rounded text-[10px] bg-sky-500/20 text-sky-300 font-mono font-semibold">
                  STABLE V1
                </span>
              </h4>
              <p className="text-xs text-slate-400">Baseline checkout implementation</p>
            </div>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-300 font-mono">
            {control.total} reqs
          </span>
        </div>

        {/* Control Metrics Grid */}
        <div className="grid grid-cols-2 gap-3 pt-2">
          {/* Error Rate */}
          <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
            <div className="text-xs text-slate-400 mb-1">5xx Error Rate</div>
            <div className="text-lg font-bold text-slate-100 font-mono">
              {controlErrorPct}%
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {control.errors} / {control.total} errors
            </div>
          </div>

          {/* P95 Latency */}
          <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
            <div className="text-xs text-slate-400 mb-1">P95 Latency</div>
            <div className="text-lg font-bold text-slate-100 font-mono">
              {control.p95LatencyMs}ms
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Avg: {control.avgLatencyMs}ms
            </div>
          </div>
        </div>

        {/* Latency Distribution Chips */}
        <div className="flex items-center justify-between text-xs text-slate-400 px-1 pt-1">
          <span>P50: <strong className="text-slate-200 font-mono">{control.p50LatencyMs}ms</strong></span>
          <span>P95: <strong className="text-slate-200 font-mono">{control.p95LatencyMs}ms</strong></span>
          <span>P99: <strong className="text-slate-200 font-mono">{control.p99LatencyMs}ms</strong></span>
        </div>
      </div>

      {/* 2. Canary Variant Card */}
      <div
        className={`p-5 rounded-2xl border transition-all shadow-lg space-y-4 ${
          canaryErrorBreach || canaryLatencyBreach
            ? 'bg-rose-950/40 border-rose-500/50 shadow-rose-950/30'
            : 'bg-slate-900/60 border-slate-800'
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div
              className={`h-9 w-9 rounded-xl flex items-center justify-center border ${
                canaryErrorBreach || canaryLatencyBreach
                  ? 'bg-rose-500/20 border-rose-500/40 text-rose-400'
                  : 'bg-amber-500/10 border-amber-500/20 text-amber-400'
              }`}
            >
              {canaryErrorBreach || canaryLatencyBreach ? (
                <AlertTriangle className="h-5 w-5 text-rose-400" />
              ) : (
                <Zap className="h-5 w-5 text-amber-400" />
              )}
            </div>
            <div>
              <h4 className="text-sm font-bold text-white flex items-center space-x-2">
                <span>Canary Variant</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold ${
                    canaryErrorBreach || canaryLatencyBreach
                      ? 'bg-rose-500/30 text-rose-200'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  TARGET V2
                </span>
              </h4>
              <p className="text-xs text-slate-400">Guarded by FlagSentry engine</p>
            </div>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-300 font-mono">
            {canary.total} reqs
          </span>
        </div>

        {/* Canary Metrics Grid */}
        <div className="grid grid-cols-2 gap-3 pt-2">
          {/* Error Rate */}
          <div
            className={`p-3 rounded-xl border ${
              canaryErrorBreach
                ? 'bg-rose-950/80 border-rose-500/60'
                : 'bg-slate-950/60 border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
              <span>5xx Error Rate</span>
              <span className="text-[10px] text-slate-500 font-mono">Max: {maxErrorPct}%</span>
            </div>
            <div
              className={`text-lg font-bold font-mono ${
                canaryErrorBreach ? 'text-rose-400' : 'text-slate-100'
              }`}
            >
              {canaryErrorPct}%
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {canary.errors} / {canary.total} errors
            </div>
          </div>

          {/* P95 Latency */}
          <div
            className={`p-3 rounded-xl border ${
              canaryLatencyBreach
                ? 'bg-rose-950/80 border-rose-500/60'
                : 'bg-slate-950/60 border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
              <span>P95 Latency</span>
              <span className="text-[10px] text-slate-500 font-mono">Max: {guardrails.maxP95LatencyMs}ms</span>
            </div>
            <div
              className={`text-lg font-bold font-mono ${
                canaryLatencyBreach ? 'text-rose-400' : 'text-slate-100'
              }`}
            >
              {canary.p95LatencyMs}ms
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Avg: {canary.avgLatencyMs}ms
            </div>
          </div>
        </div>

        {/* Latency Distribution Chips */}
        <div className="flex items-center justify-between text-xs text-slate-400 px-1 pt-1">
          <span>P50: <strong className="text-slate-200 font-mono">{canary.p50LatencyMs}ms</strong></span>
          <span>P95: <strong className="text-slate-200 font-mono">{canary.p95LatencyMs}ms</strong></span>
          <span>P99: <strong className="text-slate-200 font-mono">{canary.p99LatencyMs}ms</strong></span>
        </div>
      </div>
    </div>
  );
};
