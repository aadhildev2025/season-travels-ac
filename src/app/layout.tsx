import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import './globals.css';
import { AppProvider } from '@/context/AppContext';
import { TopProgressBar } from '@/components/ui/TopProgressBar';
import { StartupSplashScreen } from '@/components/ui/StartupSplashScreen';

const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/$/, '');

export const metadata: Metadata = {
  title: 'Season Travels | Air Ticketing & Accounting Management System',
  description: 'Enterprise Air Ticketing, Sales, Quotation, Invoicing, Vendor, Customer and Multi-Company Accounting Management System for Season Travels',
  icons: {
    icon: [
      { url: `${basePath}/favicon.ico` },
      { url: `${basePath}/favicon.png`, type: 'image/png' },
    ],
    apple: [
      { url: `${basePath}/apple-icon.png` },
    ],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 antialiased selection:bg-sky-500 selection:text-white transition-colors duration-200">
        <AppProvider>
          <Suspense fallback={null}>
            <TopProgressBar />
          </Suspense>
          <StartupSplashScreen />
          {children}
        </AppProvider>
      </body>
    </html>
  );
}
