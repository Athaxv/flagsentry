'use client';

import React, { useState } from 'react';
import { EngineState, ChaosConfig } from '../types/flagsentry';
import {
  Play,
  Flame,
  RotateCcw,
  AlertOctagon,
  Settings2,
  CheckCircle2,
  Zap,
} from 'lucide-react';

interface ControlPanelProps {
  engineState: EngineState;
  chaosConfig: ChaosConfig | null;
  onStartRollout: (config: any) => Promise<void>;
  onTriggerChaos: (failureRate: number, extraLatencyMs?: number) => Promise<void>;
  onResetChaos: () => Promise<void>;
  onEmergencyKillSwitch: () => Promise<void>;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  engineState,
  chaosConfig,
  onStartRollout,
  onTriggerChaos,
  onResetChaos,
  onEmergencyKillSwitch,
}) => {
  const [isStarting, setIsStarting] = useState(false);
  const [isApplyingChaos, setIsApplyingChaos] = useState(false);
  const [isKilling, setIsKilling] = useState(false);

  // Rollout configuration preset
  const [preset, setPreset] = useState<'fast' | 'production'>('fast');
  const [maxErrorRatePct, setMaxErrorRatePct] = useState('5.0');
  const [maxP95Ms, setMaxP95Ms] = useState('600');

  const fastSteps = [
    { weightPercent: 5, soakDurationSeconds: 5 },
    { weightPercent: 20, soakDurationSeconds: 5 },
    { weightPercent: 50, soakDurationSeconds: 5 },
    { weightPercent: 100, soakDurationSeconds: 5 },
  ];

  const prodSteps = [
    { weightPercent: 5, soakDurationSeconds: 15 },
    { weightPercent: 20, soakDurationSeconds: 20 },
    { weightPercent: 50, soakDurationSeconds: 25 },
    { weightPercent: 100, soakDurationSeconds: 15 },
  ];

  const handleLaunch = async () => {
    setIsStarting(true);
    try {
      await onStartRollout({
        steps: preset === 'fast' ? fastSteps : prodSteps,
        guardrails: {
          maxErrorRate: parseFloat(maxErrorRatePct) / 100,
          maxP95LatencyMs: parseInt(maxP95Ms, 10),
          minSamples: 8,
        },
      });
    } finally {
      setIsStarting(false);
    }
  };

  const handleChaosToggle = async (rate: number) => {
    setIsApplyingChaos(true);
    try {
      await onTriggerChaos(rate);
    } finally {
      setIsApplyingChaos(false);
    }
  };

  const handleKillSwitch = async () => {
    setIsKilling(true);
    try {
      await onEmergencyKillSwitch();
    } finally {
      setIsKilling(false);
    }
  };

  const isChaosActive = chaosConfig && chaosConfig.failureRate > 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* 1. Canary Rollout Controller */}
      <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 shadow-lg space-y-4 lg:col-span-1">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400">
              <Play className="h-4 w-4" />
            </div>
            <h4 className="text-sm font-bold text-white">Canary Controller</h4>
          </div>
          <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
            {engineState}
          </span>
        </div>

        {/* Preset Selector */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-400">Rollout Preset</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPreset('fast')}
              className={`py-2 px-3 rounded-xl border text-xs font-medium transition-all text-center ${
                preset === 'fast'
                  ? 'bg-indigo-600/30 border-indigo-500 text-white font-semibold'
                  : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
              }`}
            >
              <div>⚡ Fast Demo</div>
              <div className="text-[10px] text-slate-400 mt-0.5">5s soak / step</div>
            </button>

            <button
              type="button"
              onClick={() => setPreset('production')}
              className={`py-2 px-3 rounded-xl border text-xs font-medium transition-all text-center ${
                preset === 'production'
                  ? 'bg-indigo-600/30 border-indigo-500 text-white font-semibold'
                  : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
              }`}
            >
              <div>🏢 Production</div>
              <div className="text-[10px] text-slate-400 mt-0.5">15-25s soak</div>
            </button>
          </div>
        </div>

        {/* Guardrail Thresholds */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <div>
            <label className="text-[11px] text-slate-400 block mb-1">Max Error Rate (%)</label>
            <input
              type="number"
              step="0.5"
              value={maxErrorRatePct}
              onChange={(e) => setMaxErrorRatePct(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-400 block mb-1">Max P95 Latency (ms)</label>
            <input
              type="number"
              step="50"
              value={maxP95Ms}
              onChange={(e) => setMaxP95Ms(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Start Button */}
        <button
          type="button"
          onClick={handleLaunch}
          disabled={isStarting || engineState === 'RUNNING'}
          className={`w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center space-x-2 transition-all ${
            engineState === 'RUNNING'
              ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700/50'
              : 'bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white shadow-lg shadow-indigo-600/30'
          }`}
        >
          <Play className="h-4 w-4 fill-current" />
          <span>{engineState === 'RUNNING' ? 'Progression Active' : 'Start Canary Rollout'}</span>
        </button>
      </div>

      {/* 2. Chaos Injection Simulator */}
      <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 shadow-lg space-y-4 lg:col-span-1">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
              <Flame className="h-4 w-4" />
            </div>
            <h4 className="text-sm font-bold text-white">Chaos Fault Injection</h4>
          </div>
          {isChaosActive ? (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 font-semibold animate-pulse">
              Active ({(chaosConfig.failureRate * 100).toFixed(0)}%)
            </span>
          ) : (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">
              Clean
            </span>
          )}
        </div>

        <p className="text-xs text-slate-400">
          Inject 500 errors into <strong className="text-amber-400">Canary requests only</strong> to test autonomous guardrail tripwire and auto-rollback.
        </p>

        {/* Chaos Action Buttons */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={() => handleChaosToggle(0.4)}
            disabled={isApplyingChaos}
            className="w-full py-2.5 px-3 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-semibold flex items-center justify-center space-x-2 transition-all shadow-md shadow-amber-950/20"
          >
            <Flame className="h-4 w-4 text-amber-400" />
            <span>Trigger Chaos (40% 5xx Errors)</span>
          </button>

          <button
            type="button"
            onClick={() => handleChaosToggle(0.8)}
            disabled={isApplyingChaos}
            className="w-full py-2 px-3 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-semibold flex items-center justify-center space-x-2 transition-all"
          >
            <Zap className="h-4 w-4 text-rose-400" />
            <span>Severe Chaos (80% 5xx Errors)</span>
          </button>

          <button
            type="button"
            onClick={onResetChaos}
            disabled={isApplyingChaos || !isChaosActive}
            className={`w-full py-2 px-3 rounded-xl border text-xs font-medium flex items-center justify-center space-x-2 transition-all ${
              isChaosActive
                ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                : 'bg-slate-950/40 border-slate-900 text-slate-600 cursor-not-allowed'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Chaos to Healthy</span>
          </button>
        </div>
      </div>

      {/* 3. Emergency Kill-Switch */}
      <div className="p-5 rounded-2xl bg-gradient-to-b from-slate-900/80 to-rose-950/30 border border-slate-800 shadow-lg space-y-4 lg:col-span-1 flex flex-col justify-between">
        <div>
          <div className="flex items-center space-x-2 mb-2">
            <div className="p-2 rounded-lg bg-rose-500/10 text-rose-400">
              <AlertOctagon className="h-4 w-4" />
            </div>
            <h4 className="text-sm font-bold text-white">Manual Kill-Switch</h4>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            Immediately halts canary rollout, revokes all canary traffic, and mutates Flagsmith to <strong className="text-rose-300">0% canary allocation</strong> instantly.
          </p>
        </div>

        <div className="space-y-2">
          <div className="p-2.5 rounded-lg bg-rose-950/40 border border-rose-500/20 text-[11px] text-rose-300/80">
            Flagsmith Admin API will issue a version draft and publish a 0% multivariate override.
          </div>

          <button
            type="button"
            onClick={handleKillSwitch}
            disabled={isKilling || engineState === 'ROLLED_BACK'}
            className={`w-full py-3 px-4 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center justify-center space-x-2 transition-all shadow-xl ${
              engineState === 'ROLLED_BACK'
                ? 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                : 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/30'
            }`}
          >
            <AlertOctagon className="h-4 w-4" />
            <span>{isKilling ? 'Reverting...' : 'Emergency Kill-Switch (0%)'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
