import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: 'ClientOS — Your client journey, connected',
  description: 'Your workspace for discovering leads, managing opportunities, and building client relationships.',
  icons: { icon: '/assets/brand/clientos-symbol.png' }
};
export default function RootLayout({children}: Readonly<{children: React.ReactNode}>) {
  return <html lang="en"><body>{children}</body></html>;
}
