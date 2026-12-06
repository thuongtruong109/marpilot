import { CommandCenterClient } from '@/components/CommandCenterClient';
import { fetchServerFxRates } from '@/lib/fx-server';
import type { RegionCode, TabId } from '@/types/mmo';

const VALID_REGIONS: RegionCode[] = ['US', 'EU', 'UK', 'CA', 'AU'];
const VALID_TABS: TabId[] = [
  'workspace',
  'finance',
  'mmo',
  'automation',
  'forecast',
  'supply',
  'overview',
  'marketing',
  'skus',
  'analytics',
  'tax',
  'playbook',
  'sync',
];

interface HomePageProps {
  searchParams: Promise<{
    region?: string;
    tab?: string;
  }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const rawRegion = (params.region || 'US').toUpperCase() as RegionCode;
  const rawTab = (params.tab || 'workspace').toLowerCase() as TabId;

  const initialRegion: RegionCode = VALID_REGIONS.includes(rawRegion) ? rawRegion : 'US';
  const initialTab: TabId = VALID_TABS.includes(rawTab) ? rawTab : 'workspace';

  const initialFx = await fetchServerFxRates(3600);
  const aiConfigured = Boolean(process.env.GEMINI_API_KEY);

  return (
    <CommandCenterClient
      initialFx={initialFx}
      initialRegion={initialRegion}
      initialTab={initialTab}
      aiConfigured={aiConfigured}
    />
  );
}
