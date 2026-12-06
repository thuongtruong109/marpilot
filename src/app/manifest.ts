import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'MarPilot Ultimate – Business, Marketing & Financial Intelligence',
    short_name: 'MarPilot Ultimate',
    description:
      'Nền tảng phân tích thị trường & tài chính thương mại điện tử xuyên biên giới 2026 (US, EU, UK, CA, AU).',
    start_url: '/',
    display: 'standalone',
    background_color: '#090d16',
    theme_color: '#0f766e',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
      {
        src: '/icons/icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
