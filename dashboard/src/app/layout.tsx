import type { Metadata } from 'next';
import { Inter, Playfair_Display } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-serif',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'FlagSentry | Autonomous Canary Rollout Engine for Flagsmith',
  description:
    'Autonomous Canary Rollout & Guardrail Engine for Flagsmith in glassmorphism monochrome with sliding-window telemetry and instant rollback.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`dark ${inter.variable} ${playfair.variable}`}>
      <body className="antialiased bg-black text-zinc-100 min-h-screen font-sans selection:bg-white selection:text-black">
        {children}
      </body>
    </html>
  );
}
