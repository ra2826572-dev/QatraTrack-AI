import type { Metadata, Viewport } from 'next';
import {
  DM_Sans,
  JetBrains_Mono,
  Noto_Sans_Arabic,
  Plus_Jakarta_Sans,
} from 'next/font/google';
import React from 'react';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

const notoSansArabic = Noto_Sans_Arabic({
  subsets: ['arabic'],
  weight: ['400', '600', '700'],
  variable: '--font-arabic',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'QatraTrack AI — Polio Campaign & Field Worker Management',
  description:
    'Smart Polio Vaccination Campaign & Field Worker Management System. Digital household visits, follow-up tracking, and supervisory analytics.',
  openGraph: {
    title: 'QatraTrack AI — Polio Campaign & Field Worker Management',
    description:
      'Smart Polio Vaccination Campaign & Field Worker Management System. Digital household visits, follow-up tracking, and supervisory analytics.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'QatraTrack AI — Polio Campaign & Field Worker Management',
    description:
      'Smart Polio Vaccination Campaign & Field Worker Management System for digital household visits, follow-ups, and campaign supervision.',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'QatraTrack',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0F2744',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${dmSans.variable} ${jetbrainsMono.variable} ${notoSansArabic.variable}`}
    >
      <body className="bg-slate-50 text-slate-900 antialiased selection:bg-blue-100 selection:text-blue-900">
        {children}
      </body>
    </html>
  );
}
