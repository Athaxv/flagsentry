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
} from 'lucide-react';

interface AuditLogTimelineProps {
  logs: AuditLogEntry[];
}

export const AuditLogTimeline: React.FC<AuditLogTimelineProps> = ({ logs }) => {
  const [filter, setFilter] = useState<'ALL' | 'MUTATION' | 'BREACH'>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filteredLogs = logs.filter((log) => {
    if (filter === 'MUTATION') return Boolean(log.flagsmithMutation);
    if (filter === 'BREACH') return log.toState === 'ROLLED_BACK' || log.action.includes('BREACH') || log.action.includes('ROLLBACK');
    return true;
  });

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const getActionBadge = (action: string, toState: string) => {
    if (toState === 'ROLLED_BACK' || action.includes('ROLLBACK') || action.includes('BREACH')) {
      return (
        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/30">
          <AlertTriangle className="h-3 w-3" />
          <span>{action}</span>
        </span>
      );
    }
    if (toState === 'PROMOTED' || action.includes('COMPLETED')) {
      return (
        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
          <CheckCircle className="h-3 w-3" />
          <span>{action}</span>
        </span>
      );
    }
    if (action.includes('START')) {
      return (
        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
          <Play className="h-3 w-3" />
          <span>{action}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
        <span>{action}</span>
      </span>
    );
  };

  return (
    <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 shadow-lg space-y-4">
      {/* Header and Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center space-x-2">
          <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400">
            <FileText className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Live Audit Log & State Machine Transitions</h3>
            <p className="text-xs text-slate-400">
              Immutable chronological record of guardrail ticks and Flagsmith Admin mutations
            </p>
          </div>
        </div>

        {/* Filter buttons */}
        <div className="flex items-center space-x-1 bg-slate-950 p-1 rounded-xl border border-slate-800 self-start sm:self-auto text-xs">
          <button
            type="button"
            onClick={() => setFilter('ALL')}
            className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
              filter === 'ALL' ? 'bg-indigo-600 text-white font-semibold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            All ({logs.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('MUTATION')}
            className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
              filter === 'MUTATION' ? 'bg-indigo-600 text-white font-semibold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Flagsmith Mutations
          </button>
          <button
            type="button"
            onClick={() => setFilter('BREACH')}
            className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
              filter === 'BREACH' ? 'bg-rose-600 text-white font-semibold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Rollbacks
          </button>
        </div>
      </div>

      {/* Logs Table / Timeline */}
      <div className="overflow-x-auto max-h-[380px] overflow-y-auto border border-slate-800/80 rounded-xl bg-slate-950/40 divide-y divide-slate-800/60">
        {filteredLogs.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-xs">
            No audit records match the selected filter.
          </div>
        ) : (
          filteredLogs.map((entry) => {
            const isExpanded = expandedId === entry.id;

            return (
              <div
                key={entry.id}
                className="p-3.5 hover:bg-slate-900/40 transition-all text-xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center space-x-2.5">
                    <span className="font-mono text-slate-400 text-[11px]">
                      {formatTime(entry.timestamp)}
                    </span>
                    {getActionBadge(entry.action, entry.toState)}
                    <span className="text-slate-300 font-medium">
                      {entry.details}
                    </span>
                  </div>

                  <div className="flex items-center space-x-2">
                    {entry.weightPercent !== undefined && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-mono font-semibold text-[11px]">
                        {entry.weightPercent}% Canary
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                      className="p-1 text-slate-400 hover:text-slate-200"
                    >
                      {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Collapsible Details */}
                {isExpanded && (
                  <div className="pt-2 pl-2 border-l-2 border-indigo-500/40 space-y-1.5 text-[11px] text-slate-400 bg-slate-950/60 p-2.5 rounded-lg mt-1 font-mono">
                    <div className="flex items-center space-x-2">
                      <span className="text-slate-500">State Transition:</span>
                      <span className="text-slate-300 font-semibold">{entry.fromState}</span>
                      <ArrowRight className="h-3 w-3 text-indigo-400" />
                      <span className="text-slate-300 font-semibold">{entry.toState}</span>
                    </div>

                    {entry.flagsmithMutation && (
                      <div className="pt-1 text-indigo-300">
                        <div>Flagsmith API Mutation:</div>
                        <div className="pl-2 text-slate-400">
                          - FeatureState ID: {entry.flagsmithMutation.featureStateId}
                          <br />
                          - Canary Allocation: {entry.flagsmithMutation.percentage}%
                          {entry.flagsmithMutation.versionUuid && (
                            <>
                              <br />
                              - Version UUID: {entry.flagsmithMutation.versionUuid}
                            </>
                          )}
                        </div>
                      </div>
                    )}

                    {entry.metrics?.canary && (
                      <div className="pt-1 text-slate-400">
                        Canary Telemetry at transition: {entry.metrics.canary.total} reqs, {(entry.metrics.canary.errorRate * 100).toFixed(1)}% errors, P95: {entry.metrics.canary.p95LatencyMs}ms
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
