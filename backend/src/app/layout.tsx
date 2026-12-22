import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'ROT Ghana / EduPulse API',
  description: 'Next.js App Router + Prisma + PostgreSQL backend API',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', margin: 0, padding: '2rem', color: '#0f172a' }}>
        {children}
      </body>
    </html>
  );
}
