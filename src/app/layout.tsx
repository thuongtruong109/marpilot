import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

const appUrl = process.env.APP_URL?.startsWith('http')
  ? process.env.APP_URL
  : 'http://localhost:3000';

const SITE_TITLE = 'NexusCommerce 2026 – Enterprise Market & Dropshipping Intelligence';
const SITE_DESCRIPTION =
  'Nền tảng phân tích thị trường & tài chính thương mại điện tử xuyên biên giới 2026 (US, EU, UK, CA, AU): 45+ SKU phi thương hiệu, mô phỏng P&L 12 tháng, DA/BA Lab, 3PL & Thuế Live FX.';

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: SITE_TITLE,
    template: '%s | MMO Global Market Intelligence 2026',
  },
  description: SITE_DESCRIPTION,
  keywords: [
    'MMO Global Market Intelligence 2026',
    'Dropshipping Command Center',
    'Phân tích thị trường Dropshipping US EU UK CA AU',
    'Mô phỏng P&L Dropshipping',
    'TikTok Shop US',
    'Amazon FBA',
    'Walmart WFS',
    'Etsy POD',
    'De Minimis 2026',
    'LTV CAC Simulator',
  ],
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'vi_VN',
    url: '/',
    siteName: 'MMO Global Market Intelligence 2026',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
    },
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0f766e',
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'MMO Global Market Intelligence 2026',
  alternateName: 'Dropshipping Command Center 2026',
  url: appUrl,
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'All',
  inLanguage: 'vi',
  description: SITE_DESCRIPTION,
  featureList: [
    'Phân tích 5 khối lĩnh vực và 15 ngành hàng phi thương hiệu toàn cầu (US, EU, UK, CA, AU)',
    'Kho 45+ SKU chuẩn <1.5kg, không điện tử/pin kèm điểm nhu cầu mùa vụ',
    'Mô phỏng Unit Economics P&L theo nhiều phân khúc giá ($19.99 đến $149.99+)',
    'DA/BA Lab: Opportunity Matrix, LTV:CAC Cohort Simulator, Sensitivity Heatmap',
    'Bảng chuẩn Ads 2026, Ma trận Thuế hậu De Minimis/EU €3 & Tỷ giá Live FX',
    'Import CSV/JSON Kalodata, Helium 10, Ads Manager & Nghiên cứu AI phía máy chủ',
  ],
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-slate-50 text-slate-900 antialiased min-h-screen overflow-x-hidden">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}
