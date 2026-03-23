import type { Metadata } from 'next';
import { Providers } from '@/components/layout/providers';
import { AppLayout } from '@/components/layout/app-layout';
import './globals.css';

export const metadata: Metadata = {
  title: 'OS Loop AI',
  description: 'A persistent agent operating system running in your browser.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="h-screen overflow-hidden bg-background font-sans antialiased">
        <Providers>
          <AppLayout>{children}</AppLayout>
        </Providers>
      </body>
    </html>
  );
}
