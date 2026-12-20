import Link from "next/link";
import { BackLink } from "@/components/admin/BackLink";
import { MarketTabs, parseAdminMarket } from "@/components/admin/MarketTabs";
import { SiteLooks } from "@/components/admin/SiteLooks";
import { getSiteLooks } from "@/lib/site-looks";
import { todayInColombo } from "@/lib/trade-shared";

export default async function SiteLooksPage({ searchParams }: PageProps<"/admin/site-looks">) {
  const market = parseAdminMarket((await searchParams).market);
  const looks = await getSiteLooks(market);
  return (
    <div>
      <BackLink href="/admin" label="Back to Dashboard" />
      <h1 className="font-serif text-3xl text-charcoal">Seasonal Looks &amp; Effects</h1>
      <p className="mt-1 max-w-prose text-sm text-charcoal/65">
        Dress the whole store for a season: falling snow, leaves or flowers, a decoration, a colour and a greeting. Dates are Sri Lanka time. Only one look can be on at a time: turning one on turns the others off. For special prices, use{" "}
        <Link href={market === "lk" ? "/admin/promotions?market=lk" : "/admin/promotions"} className="text-gold-deep underline">Seasonal Promotions</Link>.
      </p>
      <MarketTabs basePath="/admin/site-looks" current={market} />
      <SiteLooks key={market} looks={looks} market={market} today={todayInColombo()} />
    </div>
  );
}
