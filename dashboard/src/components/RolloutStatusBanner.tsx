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
        className={`p-5 rounded-2xl border transition-all duration-300 shadow-xl ${
          state === 'RUNNING'
            ? 'bg-gradient-to-r from-indigo-950/70 via-slate-900 to-indigo-950/40 border-indigo-500/40 shadow-indigo-950/40'
            : state === 'PROMOTED'
            ? 'bg-gradient-to-r from-emerald-950/70 via-slate-900 to-emerald-950/40 border-emerald-500/40 shadow-emerald-950/40'
            : state === 'ROLLED_BACK'
            ? 'bg-gradient-to-r from-rose-950/80 via-slate-900 to-rose-950/40 border-rose-500/50 shadow-rose-950/40'
            : 'bg-slate-900/60 border-slate-800'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* State Indicator */}
          <div className="flex items-start sm:items-center space-x-3.5">
            <div
              className={`p-3 rounded-xl border ${
                state === 'RUNNING'
                  ? 'bg-indigo-500/20 border-indigo-500/30 text-indigo-400'
                  : state === 'PROMOTED'
                  ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-400'
                  : state === 'ROLLED_BACK'
                  ? 'bg-rose-500/20 border-rose-500/40 text-rose-400'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              {state === 'RUNNING' && <Activity className="h-6 w-6 animate-pulse text-indigo-400" />}
              {state === 'PROMOTED' && <CheckCircle2 className="h-6 w-6 text-emerald-400" />}
              {state === 'ROLLED_BACK' && <AlertOctagon className="h-6 w-6 text-rose-400" />}
              {state === 'IDLE' && <Sliders className="h-6 w-6 text-slate-400" />}
            </div>

            <div>
              <div className="flex items-center space-x-2.5">
                <span className="text-xs uppercase tracking-wider font-semibold text-slate-400">
                  Engine Status
                </span>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wide border ${
                    state === 'RUNNING'
                      ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300'
                      : state === 'PROMOTED'
                      ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                      : state === 'ROLLED_BACK'
                      ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  {state}
                </span>
              </div>

              <h2 className="text-lg sm:text-xl font-bold text-white mt-0.5">
                {state === 'RUNNING' && `Canary Progression in Progress (${currentWeightPercent}% Canary)`}
                {state === 'PROMOTED' && 'Canary Successfully Promoted to 100% Traffic'}
                {state === 'ROLLED_BACK' && 'Autonomous Rollback Triggered (0% Canary In Flagsmith)'}
                {state === 'IDLE' && 'Engine Standing By — Ready to Launch Canary'}
              </h2>
            </div>
          </div>

          {/* Quick Metrics / Step Info */}
          <div className="flex items-center space-x-4 border-t md:border-t-0 md:border-l border-slate-800/80 pt-3 md:pt-0 md:pl-5">
            {state === 'RUNNING' ? (
              <div className="flex items-center space-x-4">
                <div className="text-left">
                  <div className="text-xs text-slate-400 flex items-center space-x-1">
                    <span>Active Step</span>
                    <ArrowRight className="h-3 w-3 text-indigo-400" />
                  </div>
                  <div className="text-base font-bold text-slate-100">
                    Step {currentStepIndex + 1} of {totalSteps}
                  </div>
                </div>

                <div className="text-left">
                  <div className="text-xs text-slate-400 flex items-center space-x-1">
                    <Clock className="h-3 w-3 text-amber-400" />
                    <span>Soak Remaining</span>
                  </div>
                  <div className="text-base font-bold text-amber-400 font-mono">
                    {stepSoakRemainingSeconds}s
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-left">
                <div className="text-xs text-slate-400">Canary Allocation</div>
                <div className="text-base font-bold text-slate-200 font-mono">
                  {currentWeightPercent}%
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Live Evaluation summary bar */}
        {lastEvaluationReason && state === 'RUNNING' && (
          <div className="mt-3.5 pt-3 border-t border-slate-800/60 text-xs text-slate-400 flex items-center space-x-2">
            <span className="font-semibold text-slate-300">Latest Evaluation:</span>
            <span className="font-mono text-slate-300 truncate">{lastEvaluationReason}</span>
          </div>
        )}
      </div>

      {/* Prominent Rollback Alert Box */}
      {state === 'ROLLED_BACK' && rollbackReason && (
        <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-500/60 text-rose-200 shadow-lg shadow-rose-950/30 flex items-start space-x-3.5">
          <div className="p-2 rounded-lg bg-rose-500/20 border border-rose-500/30 text-rose-300 shrink-0 mt-0.5">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <span className="text-sm font-bold text-rose-100 uppercase tracking-wide">
                Guardrail Breach & Rollback Cause
              </span>
              <span className="text-xs px-2 py-0.5 rounded bg-rose-500/30 text-rose-200 border border-rose-500/40 font-mono">
                FLAGSMITH MUTATION: 0%
              </span>
            </div>
            <p className="text-sm text-rose-200 font-medium leading-relaxed">{rollbackReason}</p>
            <p className="text-xs text-rose-400/90 pt-1">
              Traffic has been immediately isolated to 100% control variant. Production users are protected.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
