import { Card } from "@/components/ui/card"
import { requireAdmin } from "@/lib/auth"
import { fetchBinanceAverage } from "@/lib/binance"

import { getSubscriptionsPage } from "./data"
import { boliviaToday } from "./mother-access"
import { getSaleFormContext } from "./sale-form-context"
import { SubscriptionsManager } from "./subscriptions-manager"

export default async function SubscriptionsPage({
  searchParams,
}: {
  searchParams: Promise<{
    account?: string
    member?: string
    new?: string
    product?: string
  }>
}) {
  const params = await searchParams
  const { supabase } = await requireAdmin()
  const today = boliviaToday()
  const binanceRatePromise = fetchBinanceAverage("BUY")
    .then((result) => result.average)
    .catch(async () => {
      const { data } = await supabase
        .from("exchange_rate_snapshots")
        .select("average_price")
        .eq("trade_type", "BUY")
        .order("captured_at", { ascending: false })
        .limit(1)
        .maybeSingle()
      const value = Number(data?.average_price)
      return Number.isFinite(value) && value > 0 ? value : null
    })
  const [
    initialPage,
    {
      products: productOptions,
      accounts: accountOptions,
      providers: providerOptions,
      countries,
      defaultCountryId,
      releasedSpotifyAccesses,
    },
    binanceRate,
  ] = await Promise.all([
    getSubscriptionsPage(supabase),
    getSaleFormContext(supabase, today),
    binanceRatePromise,
  ])

  const platforms = Array.from(
    new Map(
      productOptions
        .filter((product) => product.serviceSlug)
        .map((product) => [
          product.serviceSlug,
          { slug: product.serviceSlug, name: product.serviceName },
        ])
    ).values()
  ).sort((a, b) => a.name.localeCompare(b.name))
  const assignmentAccount = accountOptions.find(
    (account) => account.id === params.account
  )
  const assignmentProduct = productOptions.find(
    (product) => product.slug === params.product
  )
  const assignment =
    params.new === "1" &&
    assignmentAccount &&
    assignmentProduct &&
    assignmentProduct.serviceSlug === assignmentAccount.serviceSlug
      ? {
          accountId: assignmentAccount.id,
          productSlug: assignmentProduct.slug,
          reusableAccessId: releasedSpotifyAccesses.find(
            (access) => access.subscriptionId === params.member && access.serviceAccountId === assignmentAccount.id
          )?.subscriptionId,
        }
      : undefined
  return (
    <Card className="min-w-0">
      <SubscriptionsManager
        accounts={accountOptions}
        assignment={assignment}
        countries={countries}
        defaultCountryId={defaultCountryId}
        initialActiveTotal={initialPage.activeTotal}
        initialSalesBob={initialPage.salesBob}
        initialSalesUsdt={initialPage.salesUsdt}
        initialRows={initialPage.rows}
        initialTotal={initialPage.total}
        platforms={platforms}
        products={productOptions}
        providers={providerOptions}
        releasedSpotifyAccesses={releasedSpotifyAccesses}
        binanceRate={binanceRate}
      />
    </Card>
  )
}
