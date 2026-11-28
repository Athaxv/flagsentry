'use client';

import React from 'react';
import { CanaryStep, EngineState } from '../types/flagsentry';
import { Check, Clock, Radio } from 'lucide-react';

interface TrafficSplitVisualizerProps {
  currentWeightPercent: number;
  state: EngineState;
  currentStepIndex: number;
  steps: CanaryStep[];
  controlRequests: number;
  canaryRequests: number;
  stepSoakRemainingSeconds: number;
}

export const TrafficSplitVisualizer: React.FC<TrafficSplitVisualizerProps> = ({
  currentWeightPercent,
  state,
  currentStepIndex,
  steps,
  controlRequests,
  canaryRequests,
  stepSoakRemainingSeconds,
}) => {
  const controlPercent = 100 - currentWeightPercent;
  const canaryPercent = currentWeightPercent;

  const totalObserved = controlRequests + canaryRequests;
  const observedControlSplit = totalObserved > 0 ? Math.round((controlRequests / totalObserved) * 100) : 100;
  const observedCanarySplit = totalObserved > 0 ? Math.round((canaryRequests / totalObserved) * 100) : 0;

  return (
    <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 shadow-lg space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-white flex items-center space-x-2">
            <span>Flagsmith Traffic Split Dial</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 font-mono">
              Multivariate
            </span>
          </h3>
          <p className="text-xs text-slate-400">
            Real-time weight allocation between Stable Control and Canary variants
          </p>
        </div>

        {/* Legend */}
        <div className="flex items-center space-x-4 text-xs">
          <div className="flex items-center space-x-1.5">
            <span className="h-3 w-3 rounded-sm bg-sky-500"></span>
            <span className="text-slate-300 font-medium">Control ({controlPercent}%)</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="h-3 w-3 rounded-sm bg-amber-500"></span>
            <span className="text-slate-300 font-medium">Canary ({canaryPercent}%)</span>
          </div>
        </div>
      </div>

      {/* Main Split Bar */}
      <div className="space-y-1.5">
        <div className="h-7 w-full bg-slate-950 rounded-xl overflow-hidden p-1 flex border border-slate-800/80 shadow-inner">
          <div
            className="h-full bg-gradient-to-r from-sky-600 to-sky-500 rounded-l-lg transition-all duration-500 flex items-center justify-start pl-2.5 text-xs font-bold text-white overflow-hidden"
            style={{ width: `${controlPercent}%` }}
          >
            {controlPercent >= 12 && (
              <span className="truncate">{controlPercent}% Control</span>
            )}
          </div>
          <div
            className="h-full bg-gradient-to-r from-amber-500 to-amber-400 rounded-r-lg transition-all duration-500 flex items-center justify-end pr-2.5 text-xs font-bold text-slate-950 overflow-hidden"
            style={{ width: `${canaryPercent}%` }}
          >
            {canaryPercent >= 12 && (
              <span className="truncate">{canaryPercent}% Canary</span>
            )}
          </div>
        </div>

        {/* Observed Traffic Split footer */}
        <div className="flex items-center justify-between text-xs text-slate-400 px-1 pt-0.5">
          <span>Observed Window: {controlRequests} control ({observedControlSplit}%)</span>
          <span>Observed Window: {canaryRequests} canary ({observedCanarySplit}%)</span>
        </div>
      </div>

      {/* Canary Progression Stepper */}
      <div className="pt-2 border-t border-slate-800/60">
        <div className="text-xs font-semibold text-slate-400 mb-3 flex items-center justify-between">
          <span>Autonomous Rollout Schedule</span>
          {state === 'RUNNING' && (
            <span className="text-amber-400 flex items-center space-x-1 font-mono">
              <Clock className="h-3 w-3 animate-spin" />
              <span>Step {currentStepIndex + 1} soaking: {stepSoakRemainingSeconds}s</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {steps.map((step, idx) => {
            const isCompleted = state === 'PROMOTED' || (state === 'RUNNING' && idx < currentStepIndex);
            const isCurrent = state === 'RUNNING' && idx === currentStepIndex;
            const isPending = idx > currentStepIndex || state === 'IDLE';

            return (
              <div
                key={idx}
                className={`p-3 rounded-xl border transition-all ${
                  isCurrent
                    ? 'bg-indigo-950/60 border-indigo-500/60 shadow-lg shadow-indigo-950/30'
                    : isCompleted
                    ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                    : 'bg-slate-950/40 border-slate-800/80 text-slate-400'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Step {idx + 1}
                  </span>
                  {isCompleted && (
                    <span className="h-4 w-4 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                  {isCurrent && (
                    <span className="flex items-center space-x-1 text-xs text-amber-400 font-mono font-bold">
                      <Radio className="h-3 w-3 animate-pulse" />
                      <span>{stepSoakRemainingSeconds}s</span>
                    </span>
                  )}
                </div>

                <div className="flex items-baseline justify-between">
                  <span
                    className={`text-lg font-bold font-mono ${
                      isCurrent ? 'text-amber-400' : isCompleted ? 'text-emerald-400' : 'text-slate-300'
                    }`}
                  >
                    {step.weightPercent}%
                  </span>
                  <span className="text-xs text-slate-400">
                    {step.soakDurationSeconds}s soak
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
