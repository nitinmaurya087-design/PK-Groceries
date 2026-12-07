import './globals.css';

export const metadata = {
  title: 'PK Groceries — Store Operations Console',
  description: 'Premium grocery commerce & store operations dashboard',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
