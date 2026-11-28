/**
 * Non-blocking Telemetry Client
 * FlagSentry Target App
 *
 * Emits execution telemetry receipts to the Controller Aggregator.
 * Guaranteed non-blocking (fire-and-forget) so target app requests are never delayed.
 */

const controllerUrl =
  process.env.CONTROLLER_URL || `http://localhost:${process.env.CONTROLLER_PORT || 4000}`;

export interface TelemetryReceipt {
  variant: string;
  statusCode: number;
  latencyMs: number;
  timestamp?: number;
}

export function emitTelemetry(receipt: TelemetryReceipt): void {
  const endpoint = `${controllerUrl}/telemetry`;

  fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      variant: receipt.variant,
      statusCode: receipt.statusCode,
      latencyMs: Math.round(receipt.latencyMs),
      timestamp: receipt.timestamp || Date.now(),
    }),
  }).catch((_err) => {
    // Non-blocking fire-and-forget: do not interrupt user traffic if controller is temporarily unreachable
  });
}
