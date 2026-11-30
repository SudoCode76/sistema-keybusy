import type { createClient } from "@/lib/supabase/server"

import type { SubscriptionRow } from "./subscriptions-table"
import { accountCostTotals, calendarDaysBetween } from "@/lib/chatgpt-account-history"
import { boliviaDate } from "@/lib/date"
import { accessStatus } from "./duplicate-check"
import {
  boliviaToday,
  motherAccessIssueOn as getMotherAccessIssueOn,
  renewalStartDate,
} from "./mother-access"

type ServerClient = Awaited<ReturnType<typeof createClient>>

export const SUBSCRIPTIONS_PAGE_SIZE = 20
const SALES_TOTALS_BATCH_SIZE = 1000

function one<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? value[0] ?? null : value
}

async function getSalesTotals(
  supabase: ServerClient,
  productIds: string[] | null
) {
  let bob = 0
  let usdt = 0

  for (let from = 0; ; from += SALES_TOTALS_BATCH_SIZE) {
    let query = supabase
      .from("subscriptions")
      .select("current_price_amount, current_price_currency, duration_months")
      .not("status", "in", "(canceled,inactive)")
      .range(from, from + SALES_TOTALS_BATCH_SIZE - 1)
    if (productIds) query = query.in("product_id", productIds)

    const { data, error } = await query
    if (error) throw error

    for (const sale of data ?? []) {
      const amount = Number(sale.current_price_amount ?? 0) * (sale.duration_months ?? 1)
      if (sale.current_price_currency === "USDT") usdt += amount
      else bob += amount
    }

    if (!data || data.length < SALES_TOTALS_BATCH_SIZE) break
  }

  return { salesBob: bob, salesUsdt: usdt }
}

export const SUBSCRIPTION_ROW_SELECT =
  "id, product_id, service_account_id, slot_label, status, starts_on, ends_on, duration_months, current_price_amount, current_price_currency, current_exchange_rate, renewal_message_sent_at, access_restored_on, created_at, notes, customers(id, country_id, display_name, phone, phone_e164, phone_normalized, telegram_username), products(id, slug, name, purchase_mode, allow_account_reuse_on_cancel, services(slug, name, delivery_name, account_model)), service_accounts(label, login_email, username, provider_id, email_address_id, base_cost_amount, base_cost_currency, renewal_due_on, access_issue_on, two_factor_url, email_addresses(email), spotify_family_plans(invite_url, address)), subscription_access_details(login_email, login_password, login_password_changed_at, email_password, invitation_email, profile_label, notes, visible_to_customer, visible_fields), billing_cycles(period_end, extra_days)"

type RawSubscriptionRow = {
  id: string
  product_id: string
  service_account_id: string | null
  slot_label: string | null
  status: string
  starts_on: string
  ends_on: string
  duration_months: number
  current_price_amount: number
  current_price_currency: "BOB" | "USDT" | null
  current_exchange_rate: number | null
  renewal_message_sent_at: string | null
  access_restored_on: string | null
  created_at: string
  notes: string | null
  customers:
    | {
        id: string
        country_id: string
        display_name: string
        phone: string | null
        phone_e164: string | null
        phone_normalized: string | null
        telegram_username: string | null
      }
    | Array<{
        id: string
        country_id: string
        display_name: string
        phone: string | null
        phone_e164: string | null
        phone_normalized: string | null
        telegram_username: string | null
      }>
    | null
  products:
    | {
        id: string
        slug: string
        name: string
        purchase_mode: string | null
        allow_account_reuse_on_cancel: boolean | null
        services:
          | {
              slug: string
              name: string
              delivery_name: string | null
              account_model: string | null
            }
          | Array<{
              slug: string
              name: string
              delivery_name: string | null
              account_model: string | null
            }>
          | null
      }
    | Array<{
        id: string
        slug: string
        name: string
        purchase_mode: string | null
        allow_account_reuse_on_cancel: boolean | null
        services:
          | {
              slug: string
              name: string
              delivery_name: string | null
              account_model: string | null
            }
          | Array<{
              slug: string
              name: string
              delivery_name: string | null
              account_model: string | null
            }>
          | null
      }>
    | null
  service_accounts:
    | {
        label: string | null
        login_email: string | null
        username: string | null
        provider_id: string | null
        email_address_id: string | null
        base_cost_amount: number
        base_cost_currency: "BOB" | "USDT"
        renewal_due_on: string | null
        access_issue_on: string | null
        two_factor_url: string | null
        email_addresses: { email: string } | Array<{ email: string }> | null
        spotify_family_plans:
          | { invite_url: string | null; address: string | null }
          | Array<{ invite_url: string | null; address: string | null }>
          | null
      }
    | Array<{
        label: string | null
        login_email: string | null
        username: string | null
        provider_id: string | null
        email_address_id: string | null
        base_cost_amount: number
        base_cost_currency: "BOB" | "USDT"
        renewal_due_on: string | null
        access_issue_on: string | null
        two_factor_url: string | null
        email_addresses: { email: string } | Array<{ email: string }> | null
        spotify_family_plans:
          | { invite_url: string | null; address: string | null }
          | Array<{ invite_url: string | null; address: string | null }>
          | null
      }>
    | null
  subscription_access_details:
    | SubscriptionRow["detail"]
    | Array<NonNullable<SubscriptionRow["detail"]>>
    | null
  billing_cycles: Array<{ period_end: string; extra_days: number }> | null
}

export async function hydrateSubscriptionRows(
  supabase: ServerClient,
  subscriptions: RawSubscriptionRow[],
  today: string
): Promise<SubscriptionRow[]> {
  if (subscriptions.length === 0) return []

  const accountIds = [
    ...new Set(
      subscriptions.map((item) => item.service_account_id).filter(Boolean)
    ),
  ] as string[]
  const subscriptionIds = subscriptions.map((item) => item.id)
  const [
    { data: credentials },
    { data: purchaseCosts },
    { data: emailUsages },
    { data: accountHistory, error: historyError },
  ] = await Promise.all([
    accountIds.length
      ? supabase
          .from("account_credentials")
          .select("service_account_id, secret_payload, platform_password_changed_at")
          .in("service_account_id", accountIds)
      : Promise.resolve({ data: [] }),
    subscriptionIds.length
      ? supabase
          .from("costs")
          .select("subscription_id, provider_id, amount, currency")
          .eq("cost_type", "purchase")
          .in("subscription_id", subscriptionIds)
      : Promise.resolve({ data: [] }),
    subscriptionIds.length
      ? supabase
          .from("email_usages")
          .select("subscription_id, email_address_id, email_addresses(email)")
          .in("subscription_id", subscriptionIds)
          .is("ended_at", null)
      : Promise.resolve({ data: [] }),
    subscriptionIds.length
      ? supabase
          .from("subscription_account_history")
          .select(
            "id, subscription_id, service_account_id, assigned_at, ended_at, is_estimated, blocked_at, block_reason, purchase_cost_bob, purchase_cost_usdt, service_accounts(label, login_email, username)"
          )
          .in("subscription_id", subscriptionIds)
          .order("assigned_at")
      : Promise.resolve({ data: [], error: null }),
  ])
  if (historyError) throw historyError
  const credentialsByAccountId = new Map(
    (credentials ?? []).map((item) => [item.service_account_id, item])
  )
  const purchaseCostsBySubscription = new Map(
    (purchaseCosts ?? []).map((cost) => [cost.subscription_id, cost])
  )
  const managedEmailBySubscription = new Map(
    (emailUsages ?? []).map((usage) => [
      usage.subscription_id,
      {
        id: usage.email_address_id,
        email: one(usage.email_addresses)?.email ?? null,
      },
    ])
  )
  const normalizedHistory = (accountHistory ?? []).map((history) => ({
    ...history,
    service_accounts: one(history.service_accounts),
  })) as Array<SubscriptionRow["accountHistory"][number] & { subscription_id: string }>
  const historyBySubscription = new Map<string, SubscriptionRow["accountHistory"]>()
  for (const history of normalizedHistory) {
    const current = historyBySubscription.get(history.subscription_id) ?? []
    current.push(history)
    historyBySubscription.set(history.subscription_id, current)
  }

  return subscriptions.map((subscription) => {
    const customer = one(subscription.customers)
    const product = one(subscription.products)
    const service = one(product?.services ?? null)
    const account = one(subscription.service_accounts)
    const detail = one(subscription.subscription_access_details)
    const accountHistoryList = historyBySubscription.get(subscription.id) ?? []
    const accountCosts = accountCostTotals(accountHistoryList)
    const purchaseCost = purchaseCostsBySubscription.get(subscription.id)
    const managedEmail = managedEmailBySubscription.get(subscription.id)
    const accountInventoryEmail = one(account?.email_addresses ?? null)
    const accountEmail =
      managedEmail?.email ??
      detail?.login_email ??
      account?.login_email ??
      accountInventoryEmail?.email ??
      account?.username ??
      null
    const currentCycle = subscription.billing_cycles?.find(
      (cycle) => cycle.period_end === subscription.ends_on
    )
    const motherIssueOn = getMotherAccessIssueOn({
      accessIssueOn: account?.access_issue_on ?? null,
      accessRestoredOn: subscription.access_restored_on,
      createdAt: subscription.created_at,
      endsOn: subscription.ends_on,
      renewalDueOn: account?.renewal_due_on ?? null,
      serviceSlug: service?.slug ?? "",
      accountModel: service?.account_model ?? null,
      status: subscription.status,
      today,
    })

    return {
      id: subscription.id,
      customerId: customer?.id ?? "",
      customerCountryId: customer?.country_id ?? "",
      customerName: customer?.display_name ?? "Cliente",
      customerPhone: customer?.phone ?? null,
      customerPhoneE164: customer?.phone_e164 ?? null,
      customerPhoneNormalized: customer?.phone_normalized ?? null,
      customerTelegram: customer?.telegram_username ?? null,
      productId: subscription.product_id,
      productName: product?.name ?? "Item",
      purchaseMode: product?.purchase_mode ?? null,
      allowAccountReuseOnCancel: Boolean(product?.allow_account_reuse_on_cancel),
      serviceName: service?.name ?? "Servicio",
      serviceDeliveryName: service?.delivery_name ?? service?.name ?? "Servicio",
      serviceSlug: service?.slug ?? "",
      serviceAccountId: subscription.service_account_id,
      motherAccessIssueOn: motherIssueOn,
      accountLabel: account?.label ?? null,
      accountEmail,
      account: account
        ? {
            login_email: account.login_email,
            username: account.username,
            provider_id: account.provider_id,
            email_address_id: account.email_address_id,
            base_cost_amount: account.base_cost_amount,
            base_cost_currency: account.base_cost_currency,
            two_factor_url: account.two_factor_url,
            account_credentials:
              credentialsByAccountId.get(subscription.service_account_id ?? "") ?? null,
            spotify_family_plans: one(account.spotify_family_plans),
          }
        : null,
      slotLabel: subscription.slot_label,
      status: ["canceled", "inactive"].includes(subscription.status)
        ? subscription.status
        : accessStatus(subscription.ends_on, today),
      startsOn: subscription.starts_on,
      endsOn: subscription.ends_on,
      renewalStartOn: renewalStartDate(subscription.ends_on, today),
      durationMonths: subscription.duration_months,
      extraDays: currentCycle?.extra_days ?? 0,
      currentPriceAmount: subscription.current_price_amount,
      currentPriceCurrency: subscription.current_price_currency ?? "BOB",
      currentExchangeRate: subscription.current_exchange_rate,
      renewalMessageSentAt: subscription.renewal_message_sent_at,
      renewalMessageDays: subscription.renewal_message_sent_at
        ? calendarDaysBetween(boliviaDate(subscription.renewal_message_sent_at), today)
        : null,
      hasPurchaseCost: Boolean(purchaseCost),
      purchaseCost: purchaseCost
        ? {
            providerId: purchaseCost.provider_id,
            amount: purchaseCost.amount,
            currency: purchaseCost.currency,
          }
        : null,
      managedEmailId: managedEmail?.id ?? account?.email_address_id ?? null,
      notes: subscription.notes,
      detail: detail ?? null,
      accountHistory: accountHistoryList,
      accountCostBob: accountCosts.bob,
      accountCostUsdt: accountCosts.usdt,
    }
  })
}

export async function getSubscriptionsPage(
  supabase: ServerClient,
  {
    page = 1,
    query = "",
    platform = "all",
    showCanceled = false,
    onlyReminded = false,
  }: {
    page?: number
    query?: string
    platform?: string
    showCanceled?: boolean
    onlyReminded?: boolean
  } = {}
) {
  const today = boliviaToday()
  let productIds: string[] | null = null
  let subscriptionQuery = supabase
    .from("subscriptions")
    .select(SUBSCRIPTION_ROW_SELECT, { count: "exact" })

  subscriptionQuery = showCanceled
    ? subscriptionQuery.in("status", ["canceled", "inactive"])
    : subscriptionQuery.not("status", "in", "(canceled,inactive)")

  if (onlyReminded) {
    subscriptionQuery = subscriptionQuery
      .not("status", "in", "(canceled,inactive)")
      .not("renewal_message_sent_at", "is", null)
  }

  if (platform !== "all") {
    const { data: service } = await supabase
      .from("services")
      .select("id")
      .eq("slug", platform)
      .maybeSingle()
    const { data: platformProducts } = service
      ? await supabase.from("products").select("id").eq("service_id", service.id)
      : { data: [] }
    productIds = (platformProducts ?? []).map((product) => product.id)

    if (productIds.length === 0) {
      return {
        rows: [] as SubscriptionRow[],
        total: 0,
        activeTotal: 0,
        salesBob: 0,
        salesUsdt: 0,
      }
    }
    subscriptionQuery = subscriptionQuery.in("product_id", productIds)
  }

  let activeCountQuery = supabase
    .from("subscriptions")
    .select("id", { count: "exact", head: true })
    .not("status", "in", "(canceled,inactive)")
    .gt("ends_on", today)
  if (productIds) activeCountQuery = activeCountQuery.in("product_id", productIds)
  const activeTotalPromise = activeCountQuery.then(({ count, error }) => {
    if (error) throw error
    return count ?? 0
  })
  const salesTotalsPromise = getSalesTotals(supabase, productIds)

  const search = query.replace(/[(),%]/g, "").trim()
  if (search) {
    const pattern = `%${search}%`
    const telegramPattern = `%${search.replace(/^@/, "").toLowerCase()}%`
    const phoneSearch = /^\+?[\d\s-]+$/.test(search)
      ? search.replace(/\D/g, "")
      : ""
    const customerFilters = [
      `phone.ilike.${pattern}`,
      `phone_e164.ilike.${pattern}`,
      `phone_normalized.ilike.${pattern}`,
      `telegram_username.ilike.${telegramPattern}`,
    ]
    if (phoneSearch) {
      const phonePattern = `%${phoneSearch}%`
      customerFilters.push(
        `phone_e164.ilike.${phonePattern}`,
        `phone_normalized.ilike.${phonePattern}`
      )
    }
    const [{ data: customers }, { data: accounts }, { data: details }] = await Promise.all([
      supabase
        .from("customers")
        .select("id")
        .or(customerFilters.join(",")),
      supabase
        .from("service_accounts")
        .select("id")
        .or(`login_email.ilike.${pattern},username.ilike.${pattern}`),
      supabase
        .from("subscription_access_details")
        .select("subscription_id")
        .or(`login_email.ilike.${pattern},invitation_email.ilike.${pattern}`),
    ])
    const filters = [
      customers?.length ? `customer_id.in.(${customers.map((item) => item.id).join(",")})` : null,
      accounts?.length ? `service_account_id.in.(${accounts.map((item) => item.id).join(",")})` : null,
      details?.length ? `id.in.(${details.map((item) => item.subscription_id).join(",")})` : null,
    ].filter(Boolean)

    if (filters.length === 0) {
      return {
        rows: [] as SubscriptionRow[],
        total: 0,
        activeTotal: await activeTotalPromise,
        ...await salesTotalsPromise,
      }
    }
    subscriptionQuery = subscriptionQuery.or(filters.join(","))
  }

  const from = (Math.max(1, page) - 1) * SUBSCRIPTIONS_PAGE_SIZE
  const [{ data: subscriptions, count, error }, activeTotal, salesTotals] = await Promise.all([
    subscriptionQuery
      .order("ends_on")
      .range(from, from + SUBSCRIPTIONS_PAGE_SIZE - 1),
    activeTotalPromise,
    salesTotalsPromise,
  ])

  if (error) throw error

  const rows = await hydrateSubscriptionRows(
    supabase,
    (subscriptions ?? []) as unknown as RawSubscriptionRow[],
    today
  )

  return { rows, total: count ?? 0, activeTotal, ...salesTotals }
}
