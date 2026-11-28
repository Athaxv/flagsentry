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
  Sliders,
  ShieldCheck,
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
  const [killSwitchArmed, setKillSwitchArmed] = useState(false);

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
    } catch {
      // Rejections caught gracefully by onStartRollout
    } finally {
      setIsStarting(false);
    }
  };

  const handleChaosToggle = async (rate: number, extraLatency: number = 0) => {
    setIsApplyingChaos(true);
    try {
      await onTriggerChaos(rate, extraLatency);
    } catch {
      // Rejections caught gracefully by onTriggerChaos
    } finally {
      setIsApplyingChaos(false);
    }
  };

  const handleKillSwitch = async () => {
    setIsKilling(true);
    try {
      await onEmergencyKillSwitch();
      setKillSwitchArmed(false);
    } catch {
      // Rejections caught gracefully by onEmergencyKillSwitch
    } finally {
      setIsKilling(false);
    }
  };

  const isChaosActive = chaosConfig && chaosConfig.failureRate > 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
      {/* 1. Canary Rollout Controller */}
      <div className="glass-panel rounded-3xl p-6 sm:p-7 space-y-5 shadow-glass flex flex-col justify-between">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="h-9 w-9 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-white">
                <Play className="h-4 w-4 fill-current" />
              </div>
              <h4 className="font-serif text-base sm:text-lg font-normal text-white">
                Canary Orchestration
              </h4>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-zinc-400">
              {engineState}
            </span>
          </div>

          {/* Preset Selector */}
          <div className="space-y-2">
            <label className="font-sans text-xs font-medium text-zinc-400">Rollout Preset</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPreset('fast')}
                className={`py-2.5 px-3 rounded-2xl border text-xs font-sans transition-all text-left ${
                  preset === 'fast'
                    ? 'bg-white text-black border-white shadow-glass-hover font-semibold'
                    : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:border-white/20'
                }`}
              >
                <div className="font-serif text-sm">⚡ Blitz Demo</div>
                <div className="text-[10px] opacity-80 mt-0.5 font-mono">5s soak / step</div>
              </button>

              <button
                type="button"
                onClick={() => setPreset('production')}
                className={`py-2.5 px-3 rounded-2xl border text-xs font-sans transition-all text-left ${
                  preset === 'production'
                    ? 'bg-white text-black border-white shadow-glass-hover font-semibold'
                    : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:border-white/20'
                }`}
              >
                <div className="font-serif text-sm">🏢 Standard Soak</div>
                <div className="text-[10px] opacity-80 mt-0.5 font-mono">15-25s soak</div>
              </button>
            </div>
          </div>

          {/* Guardrail Thresholds */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div>
              <label className="font-sans text-[11px] text-zinc-400 block mb-1">
                Max Error Rate (%)
              </label>
              <input
                type="number"
                step="0.5"
                value={maxErrorRatePct}
                onChange={(e) => setMaxErrorRatePct(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-white transition-all"
              />
            </div>
            <div>
              <label className="font-sans text-[11px] text-zinc-400 block mb-1">
                Max P95 Latency (ms)
              </label>
              <input
                type="number"
                step="50"
                value={maxP95Ms}
                onChange={(e) => setMaxP95Ms(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-white transition-all"
              />
            </div>
          </div>
        </div>

        {/* Start Button */}
        <button
          type="button"
          onClick={handleLaunch}
          disabled={isStarting || engineState === 'RUNNING'}
          className={`w-full py-3 px-4 rounded-2xl font-sans font-semibold text-xs tracking-wide flex items-center justify-center space-x-2 transition-all mt-3 ${
            engineState === 'RUNNING'
              ? 'bg-white/5 text-zinc-500 cursor-not-allowed border border-white/10'
              : 'bg-white hover:bg-zinc-200 text-black shadow-white-glow active:scale-[0.99]'
          }`}
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>{engineState === 'RUNNING' ? 'Rollout In Progress' : 'Launch Canary Rollout'}</span>
        </button>
      </div>

      {/* 2. Chaos Injection Simulator */}
      <div className="glass-panel rounded-3xl p-6 sm:p-7 space-y-5 shadow-glass flex flex-col justify-between">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="h-9 w-9 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-white">
                <Flame className="h-4 w-4" />
              </div>
              <h4 className="font-serif text-base sm:text-lg font-normal text-white">
                Chaos Fault Injector
              </h4>
            </div>
            {isChaosActive ? (
              <span className="font-mono text-[10px] px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 font-semibold animate-pulse">
                Active ({(chaosConfig.failureRate * 100).toFixed(0)}%)
              </span>
            ) : (
              <span className="font-mono text-[10px] px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-zinc-400">
                Healthy
              </span>
            )}
          </div>

          <p className="font-sans text-xs text-zinc-400 leading-relaxed">
            Inject artificial 500 errors into <strong className="text-white">Canary variant only</strong> to test autonomous tripwire guardrails and instant 0% rollback in Flagsmith.
          </p>

          {/* Chaos Action Buttons */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => handleChaosToggle(0.4)}
              disabled={isApplyingChaos}
              className="w-full py-2.5 px-3 rounded-2xl border border-white/20 bg-white/5 hover:bg-white/15 text-white text-xs font-sans font-medium flex items-center justify-center space-x-2 transition-all"
            >
              <Flame className="h-4 w-4 text-zinc-300" />
              <span>Inject Faults (40% 5xx Errors)</span>
            </button>

            <button
              type="button"
              onClick={() => handleChaosToggle(0.8, 300)}
              disabled={isApplyingChaos}
              className="w-full py-2.5 px-3 rounded-2xl border border-rose-500/30 bg-rose-950/20 hover:bg-rose-950/40 text-rose-200 text-xs font-sans font-medium flex items-center justify-center space-x-2 transition-all"
            >
              <Zap className="h-4 w-4 text-rose-400" />
              <span>Severe Outage (80% 5xx + 300ms)</span>
            </button>
          </div>
        </div>

        {/* Reset Button */}
        <button
          type="button"
          onClick={onResetChaos}
          disabled={isApplyingChaos || !isChaosActive}
          className={`w-full py-2.5 px-3 rounded-2xl border text-xs font-sans font-medium flex items-center justify-center space-x-2 transition-all mt-3 ${
            isChaosActive
              ? 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
              : 'bg-white/[0.02] border-white/5 text-zinc-600 cursor-not-allowed'
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset Chaos to Clean</span>
        </button>
      </div>

      {/* 3. Emergency Kill-Switch */}
      <div className="glass-panel rounded-3xl p-6 sm:p-7 space-y-5 shadow-glass flex flex-col justify-between border-white/20">
        <div className="space-y-3">
          <div className="flex items-center space-x-3">
            <div className="h-9 w-9 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-white">
              <AlertOctagon className="h-4 w-4" />
            </div>
            <h4 className="font-serif text-base sm:text-lg font-normal text-white">
              Emergency Kill-Switch
            </h4>
          </div>

          <p className="font-sans text-xs text-zinc-400 leading-relaxed">
            Immediately halts canary progression, isolates traffic to 100% control, and publishes a <strong className="text-white">0% canary override</strong> directly to Flagsmith Cloud.
          </p>
        </div>

        <div className="space-y-3 pt-2">
          {/* Safety Arming Toggle to prevent accidental click */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-black/60 border border-white/10 text-xs font-sans">
            <span className="text-zinc-400">Arm Kill-Switch</span>
            <button
              type="button"
              onClick={() => setKillSwitchArmed(!killSwitchArmed)}
              className={`px-2.5 py-1 rounded-xl font-mono text-[11px] font-semibold transition-all border ${
                killSwitchArmed
                  ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                  : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              {killSwitchArmed ? 'ARMED' : 'DISARMED'}
            </button>
          </div>

          <button
            type="button"
            onClick={handleKillSwitch}
            disabled={isKilling || !killSwitchArmed || engineState === 'ROLLED_BACK'}
            className={`w-full py-3.5 px-4 rounded-2xl font-sans font-bold text-xs uppercase tracking-wider flex items-center justify-center space-x-2 transition-all shadow-glass ${
              !killSwitchArmed || engineState === 'ROLLED_BACK'
                ? 'bg-white/5 text-zinc-600 border border-white/10 cursor-not-allowed'
                : 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-900/50 active:scale-[0.99]'
            }`}
          >
            <AlertOctagon className="h-4 w-4" />
            <span>{isKilling ? 'Publishing 0% Revert...' : 'Emergency Revert (0%)'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
