'use client';

import React from 'react';
import { CanaryStep, EngineState } from '../types/flagsentry';
import { Check, Clock, Radio, GitCommit } from 'lucide-react';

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
  const observedControlSplit =
    totalObserved > 0 ? Math.round((controlRequests / totalObserved) * 100) : 100;
  const observedCanarySplit =
    totalObserved > 0 ? Math.round((canaryRequests / totalObserved) * 100) : 0;

  return (
    <div className="glass-panel rounded-3xl p-6 sm:p-7 space-y-6 shadow-glass">
      {/* Header with Serif typography */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-serif text-lg sm:text-xl font-normal text-white flex items-center space-x-2.5">
            <span>Multivariate Traffic Allocation Dial</span>
            <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 border border-white/15 text-zinc-300">
              Flagsmith Remote
            </span>
          </h3>
          <p className="font-sans text-xs text-zinc-400 mt-0.5">
            Real-time percentage split between Stable Control and Target Canary variants
          </p>
        </div>

        {/* Legend */}
        <div className="flex items-center space-x-4 text-xs font-sans">
          <div className="flex items-center space-x-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-white" />
            <span className="text-zinc-200 font-medium">Control ({controlPercent}%)</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-zinc-600 border border-white/40" />
            <span className="text-zinc-200 font-medium">Canary ({canaryPercent}%)</span>
          </div>
        </div>
      </div>

      {/* Main Split Bar (White / Black Contrast) */}
      <div className="space-y-2">
        <div className="h-9 w-full bg-black/80 rounded-2xl overflow-hidden p-1 flex border border-white/15 shadow-inner">
          <div
            className="h-full bg-white text-black font-mono font-bold rounded-xl transition-all duration-700 ease-out flex items-center justify-start pl-3 text-xs overflow-hidden"
            style={{ width: `${controlPercent}%` }}
          >
            {controlPercent >= 12 && (
              <span className="truncate">{controlPercent}% Control</span>
            )}
          </div>
          <div
            className="h-full bg-white/10 border border-white/20 text-white font-mono font-bold rounded-xl transition-all duration-700 ease-out flex items-center justify-end pr-3 text-xs overflow-hidden"
            style={{ width: `${canaryPercent}%` }}
          >
            {canaryPercent >= 12 && (
              <span className="truncate">{canaryPercent}% Canary</span>
            )}
          </div>
        </div>

        {/* Observed Split Subtitle */}
        <div className="flex items-center justify-between text-xs font-mono text-zinc-400 px-1 pt-1">
          <span>Observed: {controlRequests} calls ({observedControlSplit}%)</span>
          <span>Observed: {canaryRequests} calls ({observedCanarySplit}%)</span>
        </div>
      </div>

      {/* Canary Progression Stepper */}
      <div className="pt-3 border-t border-white/10">
        <div className="text-xs font-sans font-medium text-zinc-400 mb-3 flex items-center justify-between">
          <span className="flex items-center space-x-1.5">
            <GitCommit className="h-3.5 w-3.5 text-zinc-300" />
            <span>Autonomous Soak Stages</span>
          </span>
          {state === 'RUNNING' && (
            <span className="text-white flex items-center space-x-1.5 font-mono text-xs">
              <Clock className="h-3.5 w-3.5 animate-spin" />
              <span>Step {currentStepIndex + 1} soaking: {stepSoakRemainingSeconds}s</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {steps.map((step, idx) => {
            const isCompleted =
              state === 'PROMOTED' || (state === 'RUNNING' && idx < currentStepIndex);
            const isCurrent = state === 'RUNNING' && idx === currentStepIndex;

            return (
              <div
                key={idx}
                className={`p-3.5 rounded-2xl border transition-all duration-300 ${
                  isCurrent
                    ? 'bg-white/15 border-white shadow-glass-hover'
                    : isCompleted
                    ? 'bg-white/10 border-white/30 text-white'
                    : 'bg-white/[0.02] border-white/10 text-zinc-400'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Step 0{idx + 1}
                  </span>
                  {isCompleted && (
                    <span className="h-4 w-4 rounded-full bg-white text-black flex items-center justify-center">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                  )}
                  {isCurrent && (
                    <span className="flex items-center space-x-1 text-xs text-white font-mono font-bold">
                      <Radio className="h-3 w-3 animate-pulse text-white" />
                      <span>{stepSoakRemainingSeconds}s</span>
                    </span>
                  )}
                </div>

                <div className="flex items-baseline justify-between">
                  <span
                    className={`font-serif text-2xl font-normal ${
                      isCurrent ? 'text-white' : isCompleted ? 'text-zinc-100' : 'text-zinc-400'
                    }`}
                  >
                    {step.weightPercent}%
                  </span>
                  <span className="font-sans text-[11px] text-zinc-400">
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
