'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { CanaryStatus, ChaosConfig } from '../types/flagsentry';
import { Header } from '../components/Header';
import { ExecutiveMetricsBar } from '../components/ExecutiveMetricsBar';
import { RolloutStatusBanner } from '../components/RolloutStatusBanner';
import { TrafficSplitVisualizer } from '../components/TrafficSplitVisualizer';
import { VariantHealthCards } from '../components/VariantHealthCards';
import { ControlPanel } from '../components/ControlPanel';
import { AuditLogTimeline } from '../components/AuditLogTimeline';
import { DemoGuideModal } from '../components/DemoGuideModal';

const CONTROLLER_URL = process.env.NEXT_PUBLIC_CONTROLLER_URL || 'http://localhost:4000';
const TARGET_APP_URL = process.env.NEXT_PUBLIC_TARGET_APP_URL || 'http://localhost:3001';

const defaultStatus: CanaryStatus = {
  state: 'IDLE',
  currentStepIndex: 0,
  currentWeightPercent: 0,
  stepStartedAt: null,
  stepSoakRemainingSeconds: 0,
  steps: [
    { weightPercent: 5, soakDurationSeconds: 15 },
    { weightPercent: 20, soakDurationSeconds: 20 },
    { weightPercent: 50, soakDurationSeconds: 25 },
    { weightPercent: 100, soakDurationSeconds: 15 },
  ],
  guardrails: {
    maxErrorRate: 0.05,
    maxP95LatencyMs: 600,
    minSamples: 8,
  },
  rollbackReason: null,
  lastEvaluationReason: 'Standing by for rollout configuration',
  featureTarget: {
    featureId: 306087,
    featureName: 'checkout_engine_v2',
    featureStateId: 1882154,
    variationStateId: 386959,
    optionId: 37397,
    canaryPercent: 0,
  },
  telemetry: {
    timestamp: Date.now(),
    windowDurationSeconds: 15,
    totalRequests: 0,
    control: {
      total: 0,
      errors: 0,
      errorRate: 0,
      p50LatencyMs: 0,
      p95LatencyMs: 0,
      p99LatencyMs: 0,
      avgLatencyMs: 0,
      minLatencyMs: 0,
      maxLatencyMs: 0,
    },
    canary: {
      total: 0,
      errors: 0,
      errorRate: 0,
      p50LatencyMs: 0,
      p95LatencyMs: 0,
      p99LatencyMs: 0,
      avgLatencyMs: 0,
      minLatencyMs: 0,
      maxLatencyMs: 0,
    },
  },
  auditLog: [],
};

export default function DashboardPage() {
  const [status, setStatus] = useState<CanaryStatus>(defaultStatus);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [chaosConfig, setChaosConfig] = useState<ChaosConfig | null>(null);
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [errorNotification, setErrorNotification] = useState<string | null>(null);

  // Auto-dismiss error notification after 8s
  useEffect(() => {
    if (errorNotification) {
      const timer = setTimeout(() => setErrorNotification(null), 8000);
      return () => clearTimeout(timer);
    }
  }, [errorNotification]);

  // Track previous state for sound alerts
  const prevStateRef = useRef<string>('IDLE');

  // Simple Web Audio API synthesizer for alert feedback
  const playAlertSound = useCallback(
    (type: 'breach' | 'promoted' | 'step') => {
      if (!audioEnabled || typeof window === 'undefined') return;
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        if (type === 'breach') {
          // Downward minor alert chime
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(440, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.35);
          gain.gain.setValueAtTime(0.2, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
          osc.start();
          osc.stop(ctx.currentTime + 0.35);
        } else if (type === 'promoted') {
          // Upward major celebratory chime
          osc.type = 'sine';
          osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
          osc.frequency.exponentialRampToValueAtTime(1046.5, ctx.currentTime + 0.4); // C6
          gain.gain.setValueAtTime(0.15, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
          osc.start();
          osc.stop(ctx.currentTime + 0.4);
        }
      } catch {
        // AudioContext suspended or unavailable
      }
    },
    [audioEnabled]
  );

  // 1. Initial snapshot fetch
  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await fetch(`${CONTROLLER_URL}/status`);
      if (res.ok) {
        const data: CanaryStatus = await res.json();
        setStatus(data);
      }
    } catch {
      // Handled by SSE
    }
  }, []);

  // 2. Chaos status fetch
  const fetchChaos = useCallback(async () => {
    try {
      const res = await fetch(`${TARGET_APP_URL}/chaos`);
      if (res.ok) {
        const data: ChaosConfig = await res.json();
        setChaosConfig(data);
      }
    } catch {
      // Target app offline
    }
  }, []);

  // 3. Connect to live SSE Stream with automatic reconnection
  useEffect(() => {
    fetchSnapshot();
    fetchChaos();

    let es: EventSource | null = null;
    let reconnectTimer: NodeJS.Timeout | null = null;

    const connect = () => {
      try {
        es = new EventSource(`${CONTROLLER_URL}/events`);

        es.onopen = () => {
          setIsConnected(true);
        };

        es.onmessage = (event) => {
          try {
            const data: CanaryStatus = JSON.parse(event.data);
            setStatus(data);
            setIsConnected(true);

            // Check for state changes to trigger audio
            if (prevStateRef.current !== data.state) {
              if (data.state === 'ROLLED_BACK') {
                playAlertSound('breach');
              } else if (data.state === 'PROMOTED') {
                playAlertSound('promoted');
              }
              prevStateRef.current = data.state;
            }
          } catch (e) {
            console.error('[SSE] Failed to parse event payload:', e);
          }
        };

        es.onerror = () => {
          setIsConnected(false);
          if (es) {
            es.close();
            es = null;
          }
          if (!reconnectTimer) {
            reconnectTimer = setTimeout(() => {
              reconnectTimer = null;
              connect();
            }, 2500);
          }
        };
      } catch (err) {
        setIsConnected(false);
        if (!reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, 2500);
        }
      }
    };

    connect();

    // Poll chaos status every 3 seconds
    const chaosInterval = setInterval(fetchChaos, 3000);

    return () => {
      if (es) es.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(chaosInterval);
    };
  }, [fetchSnapshot, fetchChaos, playAlertSound]);

  // Actions with resilient error boundaries
  const handleStartRollout = async (config: any) => {
    try {
      const res = await fetch(`${CONTROLLER_URL}/rollout/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setErrorNotification(`Failed to start rollout: ${errData.error || res.statusText || 'Server error'}`);
        return;
      }
      setErrorNotification(null);
      await fetchSnapshot();
    } catch (err: any) {
      setErrorNotification(
        `Cannot reach FlagSentry Controller at ${CONTROLLER_URL}. Please ensure the Controller server is running (execute 'npm run dev:controller' or 'npm run dev:all').`
      );
    }
  };

  const handleTriggerChaos = async (failureRate: number, extraLatencyMs: number = 0) => {
    try {
      const res = await fetch(`${TARGET_APP_URL}/chaos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ failureRate, extraLatencyMs }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setErrorNotification(`Failed to inject chaos: ${errData.error || res.statusText || 'Server error'}`);
        return;
      }
      setErrorNotification(null);
      await fetchChaos();
    } catch (err: any) {
      setErrorNotification(
        `Cannot reach Target App at ${TARGET_APP_URL}. Please ensure the Target App service is running (execute 'npm run dev:target').`
      );
    }
  };

  const handleResetChaos = async () => {
    try {
      const res = await fetch(`${TARGET_APP_URL}/chaos/reset`, { method: 'POST' });
      if (!res.ok) {
        setErrorNotification(`Failed to reset chaos: ${res.statusText}`);
        return;
      }
      setErrorNotification(null);
      await fetchChaos();
    } catch (err: any) {
      setErrorNotification(`Cannot reach Target App at ${TARGET_APP_URL}.`);
    }
  };

  const handleEmergencyKillSwitch = async () => {
    try {
      const res = await fetch(`${CONTROLLER_URL}/rollout/rollback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: 'Operator manual emergency kill-switch invoked from FlagSentry Control Plane',
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setErrorNotification(`Emergency kill-switch failed: ${errData.error || res.statusText}`);
        return;
      }
      setErrorNotification(null);
      await fetchSnapshot();
    } catch (err: any) {
      setErrorNotification(`Cannot reach FlagSentry Controller at ${CONTROLLER_URL}.`);
    }
  };

  return (
    <div className="min-h-screen glass-canvas text-zinc-100 flex flex-col font-sans selection:bg-white selection:text-black">
      {/* Resizable / Responsive Frosted Navbar */}
      <Header
        isConnected={isConnected}
        featureName={status.featureTarget?.featureName}
        featureId={status.featureTarget?.featureId}
        onOpenGuide={() => setIsGuideOpen(true)}
        audioEnabled={audioEnabled}
        onToggleAudio={() => setAudioEnabled(!audioEnabled)}
        canaryPercent={status.currentWeightPercent}
        engineState={status.state}
      />

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Connection or Operation Error Notification */}
        {errorNotification && (
          <div className="glass-panel border-amber-500/40 bg-amber-950/20 text-amber-200 px-5 py-3.5 rounded-2xl flex items-center justify-between shadow-glass text-sm">
            <div className="flex items-center gap-3">
              <span className="flex h-2.5 w-2.5 rounded-full bg-amber-400 animate-ping" />
              <span>{errorNotification}</span>
            </div>
            <button
              onClick={() => setErrorNotification(null)}
              className="text-xs text-amber-300 hover:text-white px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 transition-colors"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* 1. Executive Top Metrics Strip */}
        <ExecutiveMetricsBar
          telemetry={status.telemetry}
          guardrails={status.guardrails}
          currentWeightPercent={status.currentWeightPercent}
          engineState={status.state}
        />

        {/* 2. Rollout Status Banner in Editorial Serif */}
        <RolloutStatusBanner
          state={status.state}
          currentStepIndex={status.currentStepIndex}
          totalSteps={status.steps?.length || 4}
          currentWeightPercent={status.currentWeightPercent}
          stepSoakRemainingSeconds={status.stepSoakRemainingSeconds}
          rollbackReason={status.rollbackReason}
          lastEvaluationReason={status.lastEvaluationReason}
        />

        {/* 3. Traffic Split Dial Visualizer */}
        <TrafficSplitVisualizer
          currentWeightPercent={status.currentWeightPercent}
          state={status.state}
          currentStepIndex={status.currentStepIndex}
          steps={status.steps || []}
          controlRequests={status.telemetry.control.total}
          canaryRequests={status.telemetry.canary.total}
          stepSoakRemainingSeconds={status.stepSoakRemainingSeconds}
        />

        {/* 4. Side-by-Side Variant Health Observability */}
        <VariantHealthCards
          control={status.telemetry.control}
          canary={status.telemetry.canary}
          guardrails={status.guardrails}
        />

        {/* 5. Control Deck: Canary Controller, Chaos Fault Injector, Emergency Kill-Switch */}
        <ControlPanel
          engineState={status.state}
          chaosConfig={chaosConfig}
          onStartRollout={handleStartRollout}
          onTriggerChaos={handleTriggerChaos}
          onResetChaos={handleResetChaos}
          onEmergencyKillSwitch={handleEmergencyKillSwitch}
        />

        {/* 6. System Audit & Transition Ledger */}
        <AuditLogTimeline logs={status.auditLog || []} />
      </main>

      {/* Interactive Demo Guide Modal */}
      <DemoGuideModal isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />

      {/* Footer */}
      <footer className="border-t border-white/10 bg-black/60 backdrop-blur-xl py-6 mt-12 text-center text-xs text-zinc-500 font-sans">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>FlagSentry &middot; Autonomous Canary Rollout &amp; Guardrail Engine for Flagsmith</span>
          <span className="font-mono text-[11px] text-zinc-400">Toggle Wars Hackathon &middot; Track 03</span>
        </div>
      </footer>
    </div>
  );
}
