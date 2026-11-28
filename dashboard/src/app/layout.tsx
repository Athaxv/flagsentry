import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'FlagSentry | Autonomous Canary Rollout Engine for Flagsmith',
  description:
    'Autonomous Canary Rollout & Guardrail Engine for Flagsmith with sliding-window telemetry and instant rollback.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased bg-slate-950 text-slate-100 min-h-screen">
        {children}
      </body>
    </html>
  );
}
