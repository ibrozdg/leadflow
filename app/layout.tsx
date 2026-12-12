import './globals.css';

export const metadata = {
  title: 'LeadFlow — Apify Workspace',
  description: 'Apify ile lead toplama ve görüntüleme paneli',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="tr"><body>{children}</body></html>;
}
