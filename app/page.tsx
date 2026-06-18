import { QueryProvider } from "@/components/query-provider";
import { PublicRandomizer } from "@/components/public-randomizer-fullscreen";
import { PremiumBackground } from "@/components/premium-background";

export default function Home() {
  return (
    <>
      <PremiumBackground />
      <QueryProvider>
        <PublicRandomizer />
      </QueryProvider>
    </>
  );
}
