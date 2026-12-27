import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/inter';
import './globals.css';
export const metadata: Metadata = {
  title: 'Agentic BI Framework',
  description: 'Compare metrics, ask questions and trace each finding to the data behind it.',
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
