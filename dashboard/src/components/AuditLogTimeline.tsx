'use client';

import React, { useState } from 'react';
import { AuditLogEntry } from '../types/flagsentry';
import {
  FileText,
  CheckCircle,
  AlertTriangle,
  RotateCcw,
  Play,
  ArrowRight,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Search,
  Download,
} from 'lucide-react';

interface AuditLogTimelineProps {
  logs: AuditLogEntry[];
}

export const AuditLogTimeline: React.FC<AuditLogTimelineProps> = ({ logs }) => {
  const [filter, setFilter] = useState<'ALL' | 'MUTATION' | 'BREACH'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filteredLogs = logs.filter((log) => {
    // 1. Category filter
    if (filter === 'MUTATION' && !log.flagsmithMutation) return false;
    if (
      filter === 'BREACH' &&
      log.toState !== 'ROLLED_BACK' &&
      !log.action.includes('BREACH') &&
      !log.action.includes('ROLLBACK')
    ) {
      return false;
    }

    // 2. Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchText = `${log.action} ${log.details} ${log.fromState} ${log.toState} ${
        log.reason || ''
      }`.toLowerCase();
      if (!matchText.includes(q)) return false;
    }

    return true;
  });

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleTimeString([], {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const handleDownloadJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(logs, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `flagsentry-audit-log-${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const getActionBadge = (action: string, toState: string) => {
    if (toState === 'ROLLED_BACK' || action.includes('ROLLBACK') || action.includes('BREACH')) {
      return (
        <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/40">
          <AlertTriangle className="h-3 w-3" />
          <span>{action}</span>
        </span>
      );
    }
    if (toState === 'PROMOTED' || action.includes('COMPLETED')) {
      return (
        <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-white text-black border border-white">
          <CheckCircle className="h-3 w-3" />
          <span>{action}</span>
        </span>
      );
    }
    if (action.includes('START')) {
      return (
        <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-white/10 text-white border border-white/20">
          <Play className="h-3 w-3 fill-current" />
          <span>{action}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-white/5 text-zinc-300 border border-white/10">
        <span>{action}</span>
      </span>
    );
  };

  return (
    <div className="glass-panel rounded-3xl p-6 sm:p-7 space-y-5 shadow-glass">
      {/* Header and Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="h-9 w-9 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-white">
            <FileText className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-serif text-lg sm:text-xl font-normal text-white">
              System Audit &amp; Transition Ledger
            </h3>
            <p className="font-sans text-xs text-zinc-400">
              Immutable cryptographic record of tick evaluations and Flagsmith remote mutations
            </p>
          </div>
        </div>

        {/* Search, Filter & Export */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Search bar */}
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search audit trail..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 rounded-xl bg-black/60 border border-white/10 text-xs font-sans text-white focus:outline-none focus:border-white w-44 sm:w-56 transition-all"
            />
          </div>

          {/* Filter Pills */}
          <div className="flex items-center space-x-1 bg-black/60 p-1 rounded-xl border border-white/10 text-xs">
            <button
              type="button"
              onClick={() => setFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg font-sans transition-all ${
                filter === 'ALL'
                  ? 'bg-white text-black font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              All ({logs.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('MUTATION')}
              className={`px-2.5 py-1 rounded-lg font-sans transition-all ${
                filter === 'MUTATION'
                  ? 'bg-white text-black font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Mutations
            </button>
            <button
              type="button"
              onClick={() => setFilter('BREACH')}
              className={`px-2.5 py-1 rounded-lg font-sans transition-all ${
                filter === 'BREACH'
                  ? 'bg-rose-500/20 text-rose-300 font-semibold border border-rose-500/30'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Rollbacks
            </button>
          </div>

          {/* Download JSON */}
          <button
            type="button"
            onClick={handleDownloadJSON}
            title="Download full audit log as JSON"
            className="p-1.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-zinc-300 hover:text-white transition-all"
          >
            <Download className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Logs Table / Timeline */}
      <div className="overflow-x-auto max-h-[380px] overflow-y-auto border border-white/10 rounded-2xl bg-black/60 divide-y divide-white/5">
        {filteredLogs.length === 0 ? (
          <div className="py-12 text-center text-zinc-500 text-xs font-sans">
            No audit records match the selected filter.
          </div>
        ) : (
          filteredLogs.map((entry) => {
            const isExpanded = expandedId === entry.id;

            return (
              <div
                key={entry.id}
                className="p-4 hover:bg-white/[0.02] transition-all text-xs space-y-2 font-sans"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center space-x-3">
                    <span className="font-mono text-zinc-400 text-[11px]">
                      {formatTime(entry.timestamp)}
                    </span>
                    {getActionBadge(entry.action, entry.toState)}
                    <span className="text-zinc-200 font-medium">{entry.details}</span>
                  </div>

                  <div className="flex items-center space-x-2">
                    {entry.weightPercent !== undefined && (
                      <span className="px-2 py-0.5 rounded-md bg-white/10 text-white border border-white/15 font-mono text-[11px]">
                        {entry.weightPercent}% Canary
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                      className="p-1 text-zinc-400 hover:text-white"
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Collapsible Details */}
                {isExpanded && (
                  <div className="pt-2 pl-3 border-l-2 border-white/40 space-y-2 text-[11px] font-mono text-zinc-400 bg-white/[0.02] p-3 rounded-xl mt-2">
                    <div className="flex items-center space-x-2">
                      <span className="text-zinc-500">Transition:</span>
                      <span className="text-white font-semibold">{entry.fromState}</span>
                      <ArrowRight className="h-3 w-3 text-zinc-400" />
                      <span className="text-white font-semibold">{entry.toState}</span>
                    </div>

                    {entry.flagsmithMutation && (
                      <div className="pt-1 text-zinc-300">
                        <div className="text-white font-semibold">Flagsmith Cloud Remote Payload:</div>
                        <div className="pl-2 space-y-0.5 text-zinc-400">
                          <div>- FeatureState ID: {entry.flagsmithMutation.featureStateId}</div>
                          <div>- Target Canary Weight: {entry.flagsmithMutation.percentage}%</div>
                          {entry.flagsmithMutation.versionUuid && (
                            <div>- Version UUID: {entry.flagsmithMutation.versionUuid}</div>
                          )}
                        </div>
                      </div>
                    )}

                    {entry.metrics?.canary && (
                      <div className="pt-1 text-zinc-400">
                        Canary Snapshot: {entry.metrics.canary.total} calls,{' '}
                        {(entry.metrics.canary.errorRate * 100).toFixed(1)}% error rate, P95:{' '}
                        {entry.metrics.canary.p95LatencyMs}ms
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
