import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import { app, engine, telemetry } from '../server.js';

describe('Controller Server HTTP & SSE API', () => {
  let server: http.Server;
  let port: number;
  let baseUrl: string;

  beforeAll(async () => {
    // Start test server on ephemeral port
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address() as any;
        port = addr.port;
        baseUrl = `http://localhost:${port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  it('GET /health returns status ok', async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.status).toBe('ok');
    expect(body.state).toBe('IDLE');
  });

  it('GET /status returns engine snapshot with isolated telemetry', async () => {
    const res = await fetch(`${baseUrl}/status`);
    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.state).toBe('IDLE');
    expect(body.currentWeightPercent).toBe(0);
    expect(body.telemetry).toBeDefined();
    expect(body.telemetry.control).toBeDefined();
    expect(body.telemetry.canary).toBeDefined();
    expect(Array.isArray(body.auditLog)).toBe(true);
  });

  it('POST /telemetry ingests single and batch receipts', async () => {
    // Single receipt
    const res1 = await fetch(`${baseUrl}/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variant: 'control', statusCode: 200, latencyMs: 35 }),
    });
    expect(res1.status).toBe(200);
    const body1: any = await res1.json();
    expect(body1.success).toBe(true);

    // Batch receipts
    const res2 = await fetch(`${baseUrl}/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([
        { variant: 'canary', statusCode: 200, latencyMs: 50 },
        { variant: 'canary', statusCode: 500, latencyMs: 75 },
      ]),
    });
    expect(res2.status).toBe(200);

    // Verify snapshot reflects ingested items
    const statusRes = await fetch(`${baseUrl}/status`);
    const statusBody: any = await statusRes.json();
    expect(statusBody.telemetry.control.total).toBeGreaterThanOrEqual(1);
    expect(statusBody.telemetry.canary.total).toBeGreaterThanOrEqual(2);
    expect(statusBody.telemetry.canary.errors).toBeGreaterThanOrEqual(1);
  });

  it('GET /events streams SSE events', async () => {
    const controller = new AbortController();
    const res = await fetch(`${baseUrl}/events`, {
      signal: controller.signal,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const reader = res.body?.getReader();
    expect(reader).toBeDefined();
    const { value } = await reader!.read();
    const text = new TextDecoder().decode(value);
    expect(text).toContain('data: {');
    expect(text).toContain('"state":"IDLE"');

    controller.abort();
  });
});
