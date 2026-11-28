'use client';

import React from 'react';
import { EngineState } from '../types/flagsentry';
import {
  Activity,
  CheckCircle2,
  AlertOctagon,
  Clock,
  ArrowRight,
  ShieldAlert,
  Sliders,
  Terminal,
} from 'lucide-react';

interface RolloutStatusBannerProps {
  state: EngineState;
  currentStepIndex: number;
  totalSteps: number;
  currentWeightPercent: number;
  stepSoakRemainingSeconds: number;
  rollbackReason: string | null;
  lastEvaluationReason: string | null;
}

export const RolloutStatusBanner: React.FC<RolloutStatusBannerProps> = ({
  state,
  currentStepIndex,
  totalSteps,
  currentWeightPercent,
  stepSoakRemainingSeconds,
  rollbackReason,
  lastEvaluationReason,
}) => {
  return (
    <div className="space-y-3">
      {/* Primary Banner Card */}
      <div
        className={`glass-panel-elevated rounded-3xl p-6 sm:p-7 transition-all duration-500 shadow-glass ${
          state === 'RUNNING'
            ? 'border-white/25 bg-gradient-to-r from-white/[0.07] via-white/[0.03] to-transparent'
            : state === 'PROMOTED'
            ? 'border-white/30 bg-gradient-to-r from-white/[0.08] via-white/[0.04] to-transparent'
            : state === 'ROLLED_BACK'
            ? 'border-rose-500/40 bg-gradient-to-r from-rose-950/40 via-black/80 to-transparent shadow-rose-950/40'
            : 'border-white/10'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          {/* State Indicator & Serif Title */}
          <div className="flex items-start sm:items-center space-x-4">
            <div
              className={`p-3.5 rounded-2xl border transition-all ${
                state === 'RUNNING'
                  ? 'bg-white/15 border-white/30 text-white shadow-white-glow'
                  : state === 'PROMOTED'
                  ? 'bg-white/20 border-white/35 text-white'
                  : state === 'ROLLED_BACK'
                  ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                  : 'bg-white/5 border-white/10 text-zinc-400'
              }`}
            >
              {state === 'RUNNING' && <Activity className="h-6 w-6 animate-pulse text-white" />}
              {state === 'PROMOTED' && <CheckCircle2 className="h-6 w-6 text-white" />}
              {state === 'ROLLED_BACK' && <AlertOctagon className="h-6 w-6 text-rose-300" />}
              {state === 'IDLE' && <Sliders className="h-6 w-6 text-zinc-300" />}
            </div>

            <div className="space-y-1">
              <div className="flex items-center space-x-2.5">
                <span className="font-sans text-[11px] uppercase tracking-wider font-semibold text-zinc-400">
                  Engine State
                </span>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider border ${
                    state === 'RUNNING'
                      ? 'bg-white text-black border-white'
                      : state === 'PROMOTED'
                      ? 'bg-white/20 text-white border-white/30'
                      : state === 'ROLLED_BACK'
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                      : 'bg-white/5 text-zinc-400 border-white/10'
                  }`}
                >
                  {state}
                </span>
              </div>

              <h2 className="font-serif text-xl sm:text-2xl md:text-3xl font-normal tracking-tight text-white">
                {state === 'RUNNING' && `Autonomous Progression (${currentWeightPercent}% Canary)`}
                {state === 'PROMOTED' && 'Canary Successfully Promoted to 100% Traffic'}
                {state === 'ROLLED_BACK' && 'Autonomous Rollback Triggered (0% In Flagsmith)'}
                {state === 'IDLE' && 'Autonomous Guardrail Engine Standing By'}
              </h2>
            </div>
          </div>

          {/* Quick Metrics / Step Info */}
          <div className="flex items-center space-x-5 border-t md:border-t-0 md:border-l border-white/10 pt-3 md:pt-0 md:pl-6 shrink-0">
            {state === 'RUNNING' ? (
              <div className="flex items-center space-x-6">
                <div className="text-left">
                  <div className="font-sans text-[11px] text-zinc-400 flex items-center space-x-1">
                    <span>Active Stage</span>
                    <ArrowRight className="h-3 w-3 text-zinc-300" />
                  </div>
                  <div className="font-serif text-lg font-medium text-white">
                    Step {currentStepIndex + 1} <span className="font-sans text-xs text-zinc-400">of {totalSteps}</span>
                  </div>
                </div>

                <div className="text-left">
                  <div className="font-sans text-[11px] text-zinc-400 flex items-center space-x-1">
                    <Clock className="h-3 w-3 text-zinc-300" />
                    <span>Soak Countdown</span>
                  </div>
                  <div className="font-mono text-xl font-bold text-white tracking-tight">
                    {stepSoakRemainingSeconds}s
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-left">
                <div className="font-sans text-[11px] text-zinc-400">Canary Allocation</div>
                <div className="font-serif text-2xl font-medium text-white font-mono">
                  {currentWeightPercent}%
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Live Evaluation summary bar */}
        {lastEvaluationReason && state === 'RUNNING' && (
          <div className="mt-4 pt-3.5 border-t border-white/10 text-xs font-mono text-zinc-300 flex items-center space-x-2">
            <Terminal className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            <span className="text-zinc-400 font-sans">Latest Tick:</span>
            <span className="text-white truncate">{lastEvaluationReason}</span>
          </div>
        )}
      </div>

      {/* Prominent Rollback Alert Box */}
      {state === 'ROLLED_BACK' && rollbackReason && (
        <div className="p-5 rounded-2xl bg-rose-950/40 border border-rose-500/50 text-rose-100 shadow-xl shadow-rose-950/40 flex items-start space-x-4">
          <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-300 shrink-0 mt-0.5">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="space-y-1.5 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-serif text-base font-medium text-white tracking-tight">
                Guardrail Breach &amp; Rollback Triggered
              </span>
              <span className="font-mono text-[10px] px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-500/40">
                FLAGSMITH MUTATION: 0% OVERRIDE
              </span>
            </div>
            <p className="font-mono text-xs text-rose-200 leading-relaxed bg-black/40 p-2.5 rounded-xl border border-rose-500/30">
              {rollbackReason}
            </p>
            <p className="font-sans text-xs text-rose-300/80 pt-0.5">
              Target application traffic immediately isolated back to 100% control variant. Zero end-user exposure.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
