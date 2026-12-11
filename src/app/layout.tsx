import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import './globals.css';

function resolveAppUrl() {
  try {
    const url = new URL(process.env.APP_URL || 'http://localhost:3000');
    if (
      !['https:', 'http:'].includes(url.protocol) ||
      url.username ||
      url.password
    )
      return 'http://localhost:3000';
    return url.origin;
  } catch {
    return 'http://localhost:3000';
  }
}
const appUrl = resolveAppUrl();

const SITE_TITLE =
  'MarPilot Ultimate – Business, Marketing & Financial Intelligence';
const SITE_DESCRIPTION =
  'Nền tảng phân tích thị trường & tài chính thương mại điện tử xuyên biên giới 2026 (US, EU, UK, CA, AU): danh mục nghiên cứu sản phẩm, mô phỏng P&L 12 tháng, DA/BA Lab, 3PL & kịch bản thuế và tỷ giá.';

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: SITE_TITLE,
    template: '%s | MarPilot Ultimate',
  },
  description: SITE_DESCRIPTION,
  keywords: [
    'MarPilot Ultimate',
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
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '16x16 32x32 48x48' },
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icons/icon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/icons/icon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-48x48.png', sizes: '48x48', type: 'image/png' },
      { url: '/icons/icon-96x96.png', sizes: '96x96', type: 'image/png' },
      { url: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: [
      {
        url: '/icons/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  },
  openGraph: {
    type: 'website',
    locale: 'vi_VN',
    url: '/',
    siteName: 'MarPilot Ultimate',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: SITE_TITLE,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ['/og-image.png'],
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
  name: 'MarPilot Ultimate',
  alternateName: 'Dropshipping Command Center 2026',
  url: appUrl,
  logo: `${appUrl}/icons/icon-512x512.png`,
  image: `${appUrl}/og-image.png`,
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'All',
  inLanguage: 'vi',
  description: SITE_DESCRIPTION,
  featureList: [
    'Phân tích 5 khối lĩnh vực và 15 ngành hàng phi thương hiệu toàn cầu (US, EU, UK, CA, AU)',
    'Kho SKU mô phỏng <1.5kg, không điện tử/pin kèm điểm nhu cầu mùa vụ',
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

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.getItem('mmo_theme_2026')==='dark'){document.documentElement.classList.add('dark');}}catch(e){}",
          }}
        />
        <link
          rel="preload"
          href="/fonts/inter-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/inter-vietnamese.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/jetbrains-mono-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body className="bg-slate-50 text-slate-900 antialiased min-h-screen overflow-x-hidden">
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
          }}
        />
        {children}
      </body>
    </html>
  );
}
