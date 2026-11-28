'use client';

import React from 'react';
import { X, Terminal, Shield, Zap, CheckCircle2, AlertOctagon, ExternalLink } from 'lucide-react';

interface DemoGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DemoGuideModal: React.FC<DemoGuideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-in fade-in duration-200">
      <div className="glass-panel-elevated rounded-3xl max-w-2xl w-full p-6 sm:p-8 space-y-6 border-white/20 shadow-2xl relative max-h-[90vh] overflow-y-auto">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-2xl bg-white/5 hover:bg-white/15 text-zinc-400 hover:text-white border border-white/10 transition-all"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Title */}
        <div className="space-y-1.5">
          <div className="flex items-center space-x-2 text-xs font-mono uppercase tracking-wider text-zinc-400">
            <Shield className="h-4 w-4 text-white" />
            <span>Interactive Demo &amp; Architecture Guide</span>
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl font-normal text-white">
            How to Demo FlagSentry in 60 Seconds
          </h2>
          <p className="font-sans text-xs text-zinc-400 leading-relaxed">
            FlagSentry turns Flagsmith&apos;s static percentage dial into an automated, self-healing thermostat using sliding-window telemetry and tripwire guardrails.
          </p>
        </div>

        {/* Step-by-Step Interactive Guide */}
        <div className="space-y-4 font-sans text-xs">
          {/* Step 1 */}
          <div className="p-4 rounded-2xl bg-black/60 border border-white/10 space-y-2">
            <div className="flex items-center space-x-2 text-white font-medium">
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-white text-black font-bold">
                1
              </span>
              <span>Start Live User Traffic Simulation</span>
            </div>
            <p className="text-zinc-400 leading-relaxed">
              In a terminal, run the deterministic 200-user traffic generator:
            </p>
            <div className="bg-black/90 p-2.5 rounded-xl border border-white/10 font-mono text-zinc-200 flex items-center justify-between">
              <span>npm run simulate</span>
              <Terminal className="h-3.5 w-3.5 text-zinc-500" />
            </div>
          </div>

          {/* Step 2 */}
          <div className="p-4 rounded-2xl bg-black/60 border border-white/10 space-y-2">
            <div className="flex items-center space-x-2 text-white font-medium">
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-white text-black font-bold">
                2
              </span>
              <span>Demo Scenario A: Healthy Canary Promotion</span>
            </div>
            <p className="text-zinc-400 leading-relaxed">
              Click <strong className="text-white">Launch Canary Rollout</strong> with the ⚡ Blitz Demo preset (5s soak / step). Watch the engine advance from <code className="text-zinc-200">5% ➔ 20% ➔ 50% ➔ 100%</code> and complete with <span className="text-white font-semibold">PROMOTED</span> status!
            </p>
          </div>

          {/* Step 3 */}
          <div className="p-4 rounded-2xl bg-black/60 border border-white/10 space-y-2">
            <div className="flex items-center space-x-2 text-white font-medium">
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-white text-black font-bold">
                3
              </span>
              <span>Demo Scenario B: Chaos Injection &amp; Auto-Rollback</span>
            </div>
            <p className="text-zinc-400 leading-relaxed">
              Start a new rollout. Mid-way through, click <strong className="text-white">Inject Faults (40% 5xx)</strong>. As soon as the canary error rate exceeds the 5% guardrail, FlagSentry immediately trips, mutates Flagsmith to <strong className="text-white">0%</strong>, and preserves production uptime.
            </p>
          </div>

          {/* Step 4 */}
          <div className="p-4 rounded-2xl bg-black/60 border border-white/10 space-y-2">
            <div className="flex items-center space-x-2 text-white font-medium">
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-white text-black font-bold">
                4
              </span>
              <span>Verify Directly in Flagsmith Cloud</span>
            </div>
            <p className="text-zinc-400 leading-relaxed">
              Open the Flagsmith Cloud console to verify that the multivariate feature version was created and published remotely.
            </p>
            <a
              href="https://app.flagsmith.com/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center space-x-1.5 text-zinc-300 hover:text-white font-medium underline"
            >
              <span>Open Flagsmith Cloud Dashboard</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-2xl bg-white hover:bg-zinc-200 text-black font-sans font-semibold text-xs transition-all shadow-white-glow"
          >
            Got it, Let&apos;s Go
          </button>
        </div>
      </div>
    </div>
  );
};
