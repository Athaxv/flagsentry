'use client';

import React from 'react';
import { Shield, Radio, Server, Layers } from 'lucide-react';

interface HeaderProps {
  isConnected: boolean;
  featureName?: string;
  featureId?: number;
  environmentKey?: string;
}

export const Header: React.FC<HeaderProps> = ({
  isConnected,
  featureName = 'checkout_engine_v2',
  featureId = 306087,
  environmentKey = 'N6giNbSYc4f3y3uMrwWfeq',
}) => {
  return (
    <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur-md sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
        {/* Brand */}
        <div className="flex items-center space-x-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-amber-400 p-0.5 shadow-lg shadow-indigo-500/20">
            <div className="h-full w-full bg-slate-950 rounded-[10px] flex items-center justify-center">
              <Shield className="h-5 w-5 text-indigo-400" />
            </div>
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-xl font-bold tracking-tight text-white">FlagSentry</h1>
              <span className="px-2 py-0.5 text-xs font-semibold rounded-md bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                v1.0.0
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Autonomous Canary Rollout & Guardrail Engine for Flagsmith
            </p>
          </div>
        </div>

        {/* Status Chips */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Target Feature */}
          <div className="flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-slate-800/80 border border-slate-700/60 text-xs">
            <Layers className="h-3.5 w-3.5 text-amber-400" />
            <span className="text-slate-400 font-medium">Flag:</span>
            <span className="font-mono text-slate-200 font-semibold">{featureName}</span>
            <span className="text-slate-500 font-mono">({featureId})</span>
          </div>

          {/* Environment */}
          <div className="hidden sm:flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-slate-800/80 border border-slate-700/60 text-xs">
            <Server className="h-3.5 w-3.5 text-indigo-400" />
            <span className="text-slate-400 font-medium">Env:</span>
            <span className="font-mono text-slate-200 font-semibold truncate max-w-[120px]">
              {environmentKey}
            </span>
          </div>

          {/* SSE Live Connection Status */}
          <div
            className={`flex items-center space-x-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
              isConnected
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
            }`}
          >
            <Radio
              className={`h-3.5 w-3.5 ${isConnected ? 'animate-pulse text-emerald-400' : 'text-rose-400'}`}
            />
            <span>{isConnected ? 'Live SSE Stream' : 'Disconnected'}</span>
          </div>
        </div>
      </div>
    </header>
  );
};
