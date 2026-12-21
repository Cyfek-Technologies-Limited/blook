import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Pinterest',
  description: 'Find and save ideas you love.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
