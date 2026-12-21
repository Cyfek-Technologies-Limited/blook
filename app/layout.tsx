import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Blook — beauty discovery',
  description: 'Discover beauty ideas, local professionals, and your next appointment on Blook.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
