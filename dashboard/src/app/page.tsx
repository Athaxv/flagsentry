'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { CanaryStatus, ChaosConfig } from '../types/flagsentry';
import { Header } from '../components/Header';
import { RolloutStatusBanner } from '../components/RolloutStatusBanner';
import { TrafficSplitVisualizer } from '../components/TrafficSplitVisualizer';
import { VariantHealthCards } from '../components/VariantHealthCards';
import { ControlPanel } from '../components/ControlPanel';
import { AuditLogTimeline } from '../components/AuditLogTimeline';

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
  }, [fetchSnapshot, fetchChaos]);

  // Actions
  const handleStartRollout = async (config: any) => {
    await fetch(`${CONTROLLER_URL}/rollout/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    fetchSnapshot();
  };

  const handleTriggerChaos = async (failureRate: number, extraLatencyMs: number = 0) => {
    await fetch(`${TARGET_APP_URL}/chaos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ failureRate, extraLatencyMs }),
    });
    fetchChaos();
  };

  const handleResetChaos = async () => {
    await fetch(`${TARGET_APP_URL}/chaos/reset`, { method: 'POST' });
    fetchChaos();
  };

  const handleEmergencyKillSwitch = async () => {
    await fetch(`${CONTROLLER_URL}/rollout/rollback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reason: 'Operator manual emergency kill-switch invoked from FlagSentry Control Plane',
      }),
    });
    fetchSnapshot();
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-indigo-500 selection:text-white">
      {/* Header */}
      <Header
        isConnected={isConnected}
        featureName={status.featureTarget?.featureName}
        featureId={status.featureTarget?.featureId}
      />

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* 1. Rollout Status Banner */}
        <RolloutStatusBanner
          state={status.state}
          currentStepIndex={status.currentStepIndex}
          totalSteps={status.steps?.length || 4}
          currentWeightPercent={status.currentWeightPercent}
          stepSoakRemainingSeconds={status.stepSoakRemainingSeconds}
          rollbackReason={status.rollbackReason}
          lastEvaluationReason={status.lastEvaluationReason}
        />

        {/* 2. Traffic Split Visualizer Dial */}
        <TrafficSplitVisualizer
          currentWeightPercent={status.currentWeightPercent}
          state={status.state}
          currentStepIndex={status.currentStepIndex}
          steps={status.steps || []}
          controlRequests={status.telemetry.control.total}
          canaryRequests={status.telemetry.canary.total}
          stepSoakRemainingSeconds={status.stepSoakRemainingSeconds}
        />

        {/* 3. Side-by-Side Variant Health Cards */}
        <VariantHealthCards
          control={status.telemetry.control}
          canary={status.telemetry.canary}
          guardrails={status.guardrails}
        />

        {/* 4. Control Panel (Start, Chaos Injection, Emergency Kill-Switch) */}
        <ControlPanel
          engineState={status.state}
          chaosConfig={chaosConfig}
          onStartRollout={handleStartRollout}
          onTriggerChaos={handleTriggerChaos}
          onResetChaos={handleResetChaos}
          onEmergencyKillSwitch={handleEmergencyKillSwitch}
        />

        {/* 5. Live Audit Log & State Machine Transitions */}
        <AuditLogTimeline logs={status.auditLog || []} />
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-900/40 py-4 text-center text-xs text-slate-500">
        FlagSentry Autonomous Canary Rollout Engine &middot; Powered by Flagsmith Open-Source &amp; Cloud Feature Management
      </footer>
    </div>
  );
}
