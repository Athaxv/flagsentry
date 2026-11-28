'use client';

import React, { useState } from 'react';
import {
  Shield,
  Radio,
  Server,
  Layers,
  ExternalLink,
  SlidersHorizontal,
  Maximize2,
  Minimize2,
  BookOpen,
  Volume2,
  VolumeX,
} from 'lucide-react';

export type NavSize = 'compact' | 'standard' | 'full';

interface HeaderProps {
  isConnected: boolean;
  featureName?: string;
  featureId?: number;
  environmentKey?: string;
  onOpenGuide?: () => void;
  audioEnabled?: boolean;
  onToggleAudio?: () => void;
  canaryPercent?: number;
  engineState?: string;
}

export const Header: React.FC<HeaderProps> = ({
  isConnected,
  featureName = 'checkout_engine_v2',
  featureId = 306087,
  environmentKey = 'N6giNbSYc4f3y3uMrwWfeq',
  onOpenGuide,
  audioEnabled = false,
  onToggleAudio,
  canaryPercent = 0,
  engineState = 'IDLE',
}) => {
  const [navSize, setNavSize] = useState<NavSize>('standard');
  const [isHovered, setIsHovered] = useState(false);

  const cycleNavSize = () => {
    if (navSize === 'standard') setNavSize('full');
    else if (navSize === 'full') setNavSize('compact');
    else setNavSize('standard');
  };

  // Width container based on resizable mode
  const containerWidthClass =
    navSize === 'compact'
      ? 'max-w-4xl'
      : navSize === 'standard'
      ? 'max-w-7xl'
      : 'max-w-[96%]';

  return (
    <header className="sticky top-0 z-50 pt-3 px-3 transition-all duration-300 pointer-events-none">
      <div
        className={`${containerWidthClass} mx-auto transition-all duration-500 ease-out pointer-events-auto`}
      >
        <div
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          className={`glass-panel rounded-2xl px-4 sm:px-6 py-3 transition-all duration-300 shadow-glass ${
            navSize === 'compact'
              ? 'border-white/20 bg-black/80 backdrop-blur-3xl'
              : 'border-white/10 bg-black/60 backdrop-blur-2xl hover:border-white/20'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            {/* Left: Brand Identity in Serif + Inter */}
            <div className="flex items-center space-x-3.5 shrink-0">
              <div className="h-9 w-9 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shadow-sm">
                <Shield className="h-4.5 w-4.5 text-white" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h1 className="font-serif text-lg sm:text-xl font-normal tracking-tight text-white">
                    FlagSentry
                  </h1>
                  <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 border border-white/15 text-zinc-300">
                    Autonomous
                  </span>
                </div>
                {navSize !== 'compact' && (
                  <p className="font-sans text-[11px] text-zinc-400 hidden md:block">
                    Canary Engine &middot; Open-Source Flagsmith
                  </p>
                )}
              </div>
            </div>

            {/* Middle: Feature Flag & Environment Pill */}
            <div className="hidden lg:flex items-center space-x-2.5">
              <div className="flex items-center space-x-2 px-3 py-1.5 rounded-xl glass-pill text-xs font-mono">
                <Layers className="h-3.5 w-3.5 text-zinc-400" />
                <span className="text-zinc-400">Flag:</span>
                <span className="text-white font-semibold">{featureName}</span>
                <span className="text-zinc-500 text-[11px]">#{featureId}</span>
              </div>

              <div className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl glass-pill text-xs font-mono">
                <Server className="h-3.5 w-3.5 text-zinc-400" />
                <span className="text-zinc-400">Env:</span>
                <span className="text-zinc-300 max-w-[100px] truncate">{environmentKey}</span>
              </div>

              {/* Direct Link to Flagsmith Cloud */}
              <a
                href="https://app.flagsmith.com/"
                target="_blank"
                rel="noreferrer"
                title="Open Flagsmith Cloud Management Console"
                className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-xs font-sans text-zinc-300 hover:text-white transition-all"
              >
                <span>Flagsmith Cloud</span>
                <ExternalLink className="h-3 w-3 text-zinc-400" />
              </a>
            </div>

            {/* Right: Controls & Resizer */}
            <div className="flex items-center space-x-2 shrink-0">
              {/* Live SSE Pulse */}
              <div
                className={`flex items-center space-x-2 px-2.5 py-1.5 rounded-xl text-xs font-sans font-medium border transition-all ${
                  isConnected
                    ? 'bg-white/10 border-white/20 text-white'
                    : 'bg-rose-950/40 border-rose-500/40 text-rose-300'
                }`}
              >
                <Radio
                  className={`h-3.5 w-3.5 ${
                    isConnected ? 'animate-pulse text-white' : 'text-rose-400'
                  }`}
                />
                <span className="hidden sm:inline">
                  {isConnected ? 'Live Telemetry' : 'Offline'}
                </span>
              </div>

              {/* Demo Guide Button */}
              {onOpenGuide && (
                <button
                  type="button"
                  onClick={onOpenGuide}
                  title="Open Quick Demo & Architecture Guide"
                  className="p-1.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-zinc-300 hover:text-white transition-all"
                >
                  <BookOpen className="h-4 w-4" />
                </button>
              )}

              {/* Audio Alerts Toggle */}
              {onToggleAudio && (
                <button
                  type="button"
                  onClick={onToggleAudio}
                  title={audioEnabled ? 'Mute audio alerts' : 'Enable audio alerts'}
                  className="p-1.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-zinc-300 hover:text-white transition-all"
                >
                  {audioEnabled ? (
                    <Volume2 className="h-4 w-4 text-white" />
                  ) : (
                    <VolumeX className="h-4 w-4 text-zinc-500" />
                  )}
                </button>
              )}

              {/* Resizable Navbar Toggle Button */}
              <button
                type="button"
                onClick={cycleNavSize}
                title={`Navbar Width: ${navSize.toUpperCase()} (Click to cycle Compact / Standard / Full)`}
                className="flex items-center space-x-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-sans text-white transition-all shadow-sm"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-300" />
                <span className="font-mono text-[11px] uppercase tracking-wider hidden md:inline">
                  {navSize}
                </span>
                {navSize === 'compact' ? (
                  <Maximize2 className="h-3 w-3 text-zinc-400" />
                ) : (
                  <Minimize2 className="h-3 w-3 text-zinc-400" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
