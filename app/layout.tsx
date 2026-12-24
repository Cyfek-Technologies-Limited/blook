import type { Metadata } from 'next';
import './globals.css';
import './app.css';

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#f4510b',
};

export const metadata: Metadata = {
  title: 'Blook — beauty discovery, booking and business tools',
  description: 'Discover beauty ideas, book local professionals and salons, or grow your beauty business on Blook.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
