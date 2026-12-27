import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/inter';
import './globals.css';
import './operations.css';
export const metadata: Metadata = {
  title: 'Agentic BI Framework',
  description:
    'Inspect the evidence, plan replenishment, review O2O spend and record team decisions in Project Mgt.',
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
