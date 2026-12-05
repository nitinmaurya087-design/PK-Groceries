import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: 'PK Groceries | Fresh essentials, close to home',
  description:
    'A local grocery store for Musafirkhana, Amethi. Product catalogue shown during development is demo data.',
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
