import { CommandCenterClient } from '@/components/CommandCenterClient';
import { DEFAULT_FX_RATES } from '@/lib/market-data';
import { navigationFromParams } from '@/lib/navigation';
import { aiConfiguration } from '@/lib/server/ai-session';

interface HomePageProps {
  searchParams: Promise<{
    region?: string | string[];
    tab?: string | string[];
  }>;
}
export default async function HomePage({ searchParams }: HomePageProps) {
  const { region, tab } = navigationFromParams(await searchParams);
  return (
    <CommandCenterClient
      initialFx={{
        rates: DEFAULT_FX_RATES,
        isLive: false,
        updatedAt: 'Bộ tham chiếu; đang tải tỷ giá độc lập.',
      }}
      initialRegion={region}
      initialTab={tab}
      aiConfigured={aiConfiguration().enabled}
    />
  );
}
