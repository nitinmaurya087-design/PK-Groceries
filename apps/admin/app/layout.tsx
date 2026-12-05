import './globals.css';
export const metadata = { title: 'PK Groceries Admin', description: 'Store operations console' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
