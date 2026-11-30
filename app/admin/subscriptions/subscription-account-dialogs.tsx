"use client"

import Link from "next/link"
import { useState } from "react"
import { CheckIcon, CopyIcon, PencilIcon } from "lucide-react"
import { useRouter } from "next/navigation"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { formatBoliviaDateTime, formatDate } from "@/lib/date"
import { money } from "@/lib/money"

import { AccountHistoryList } from "./account-history-list"
import {
  EditSaleForm,
  type AccountOption,
  type CountryOption,
  type ProductOption,
  type ProviderOption,
  type SaleFormInitialValues,
} from "./sale-form"
import type { SubscriptionRow } from "./subscriptions-table"

export function parseSecretPayload(payload: string | null | undefined) {
  const parsed: Record<string, string> = {}

  for (const line of payload?.split(/\r?\n/) ?? []) {
    const [key, ...valueParts] = line.split(":")
    const value = valueParts.join(":").trim()
    if (key?.trim() && value) {
      parsed[key.trim()] = value
    }
  }

  return parsed
}

export function buildEditSaleInitialValues(
  subscription: SubscriptionRow,
  products: ProductOption[],
  defaultCountryId?: string
): SaleFormInitialValues {
  const subscriptionProduct = products.find(
    (product) => product.id === subscription.productId
  )
  const accountSecrets = parseSecretPayload(
    subscription.account?.account_credentials?.secret_payload
  )
  const platformPassword =
    accountSecrets.platform_password ?? accountSecrets.password

  return {
    subscriptionId: subscription.id,
    customerId: subscription.customerId,
    countryId: subscription.customerCountryId || defaultCountryId || "",
    phone: subscription.customerPhone ?? "",
    telegramUsername: subscription.customerTelegram ?? "",
    productSlug: subscriptionProduct?.slug ?? "",
    serviceAccountId: subscription.serviceAccountId,
    providerId:
      subscription.purchaseCost?.providerId ??
      subscription.account?.provider_id ??
      null,
    accountLabel: subscription.accountLabel ?? "",
    managedEmailId: subscription.managedEmailId,
    loginEmail:
      subscription.detail?.login_email ??
      subscription.account?.login_email ??
      "",
    loginPassword:
      subscription.detail?.login_password ?? platformPassword ?? "",
    emailPassword:
      subscription.detail?.email_password ??
      accountSecrets.email_password ??
      "",
    invitationEmail: subscription.detail?.invitation_email ?? "",
    profileLabel:
      subscription.detail?.profile_label ?? subscription.slotLabel ?? "",
    twoFactorUrl: subscription.account?.two_factor_url ?? "",
    startsOn: subscription.startsOn,
    durationMonths: subscription.durationMonths,
    priceAmount: subscription.currentPriceAmount,
    priceCurrency: subscription.currentPriceCurrency,
    purchaseAmount:
      subscription.purchaseCost?.amount ??
      subscription.account?.base_cost_amount ??
      0,
    purchaseCurrency:
      subscription.purchaseCost?.currency ??
      subscription.account?.base_cost_currency ??
      "USDT",
    notes: subscription.notes ?? "",
    accessNotes: subscription.detail?.notes ?? "",
  }
}

export function CopyLine({
  label,
  value,
  changedAt,
}: {
  label: string
  value: string | null | undefined
  changedAt?: string | null
}) {
  const [copied, setCopied] = useState(false)

  if (!value) {
    return null
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(value ?? "")
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1200)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-border/60 bg-muted/35 px-3.5 py-2.5 transition-colors hover:bg-muted/55">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-0.5 break-all text-sm font-medium">{value}</p>
        {changedAt !== undefined ? (
          <p className="mt-1 text-xs text-muted-foreground">
            Último cambio:{" "}
            {changedAt ? formatBoliviaDateTime(changedAt) : "Sin registro"}
          </p>
        ) : null}
      </div>
      <Button
        className="shrink-0 rounded-full text-muted-foreground hover:bg-background/80 hover:text-foreground"
        onClick={copy}
        size="icon-sm"
        type="button"
        variant="ghost"
      >
        {copied ? <CheckIcon className="text-emerald-500" /> : <CopyIcon />}
        <span className="sr-only">Copiar</span>
      </Button>
    </div>
  )
}

export function SubscriptionAccountViewDialog({
  subscription,
  open,
  onOpenChange,
  onEdit,
}: {
  subscription: SubscriptionRow
  open: boolean
  onOpenChange: (open: boolean) => void
  onEdit: () => void
}) {
  const accountSecrets = parseSecretPayload(
    subscription.account?.account_credentials?.secret_payload
  )
  const platformPassword =
    accountSecrets.platform_password ?? accountSecrets.password
  const extraPasswords = Object.entries(accountSecrets).filter(
    ([key]) =>
      key.toLowerCase().includes("password") &&
      !["password", "platform_password", "email_password"].includes(key)
  )
  const customerEmail = subscription.detail?.login_email
  const customerPassword = subscription.detail?.login_password
  const customerEmailPassword = subscription.detail?.email_password
  const inventoryEmail =
    subscription.account?.login_email ?? subscription.account?.username
  const inventoryEmailPassword = accountSecrets.email_password
  const hasDifferentInventory = Boolean(
    (inventoryEmail && inventoryEmail !== customerEmail) ||
      (platformPassword && platformPassword !== customerPassword) ||
      (inventoryEmailPassword &&
        inventoryEmailPassword !== customerEmailPassword) ||
      extraPasswords.length ||
      subscription.account?.spotify_family_plans?.invite_url ||
      subscription.account?.spotify_family_plans?.address ||
      subscription.account?.two_factor_url
  )
  const hasCustomerFields = Boolean(
    customerEmail ||
      customerPassword ||
      customerEmailPassword ||
      (subscription.serviceSlug !== "spotify" &&
        subscription.detail?.invitation_email) ||
      subscription.detail?.profile_label ||
      subscription.detail?.notes
  )
  const platformPasswordLabel = `Contraseña de ${subscription.serviceName}`
  const statusMeta =
    subscription.status === "expired"
      ? { label: "Vencida", variant: "destructive" as const }
      : subscription.status === "canceled"
        ? { label: "Cancelada", variant: "secondary" as const }
        : subscription.status === "inactive"
          ? { label: "Inactiva", variant: "secondary" as const }
          : { label: "Activa", variant: "secondary" as const }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="flex max-h-[88vh] flex-col gap-0 overflow-hidden rounded-3xl border border-border/80 p-0 sm:max-w-xl">
        <DialogHeader className="min-w-0 shrink-0 border-b border-border/60 px-5 pt-5 pb-4 pr-12 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="rounded-full" variant={statusMeta.variant}>
              {statusMeta.label}
            </Badge>
            <span className="text-xs text-muted-foreground">
              Finaliza {formatDate(subscription.endsOn)}
            </span>
          </div>
          <DialogTitle className="mt-1 text-lg font-semibold tracking-tight">
            Cuenta del usuario
          </DialogTitle>
          <DialogDescription>
            {subscription.customerName} · {subscription.productName}
            {subscription.accountLabel ? ` · ${subscription.accountLabel}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="minimal-scrollbar min-h-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto px-5 py-4 sm:px-6">
          <section
            aria-labelledby={`customer-account-${subscription.id}`}
            className="grid min-w-0 gap-2"
          >
            <h3
              className="text-xs font-semibold tracking-wider text-muted-foreground uppercase"
              id={`customer-account-${subscription.id}`}
            >
              Cuenta del cliente
            </h3>
            {hasCustomerFields ? (
              <>
                <CopyLine
                  label="Correo o usuario de acceso"
                  value={customerEmail}
                />
                <CopyLine
                  changedAt={
                    subscription.serviceSlug === "spotify"
                      ? subscription.detail?.login_password_changed_at
                      : undefined
                  }
                  label={platformPasswordLabel}
                  value={customerPassword}
                />
                <CopyLine
                  label="Contraseña del correo"
                  value={customerEmailPassword}
                />
                {subscription.serviceSlug === "spotify" ? null : (
                  <CopyLine
                    label="Correo invitado"
                    value={subscription.detail?.invitation_email}
                  />
                )}
                <CopyLine
                  label="Perfil"
                  value={subscription.detail?.profile_label}
                />
                <CopyLine label="Notas" value={subscription.detail?.notes} />
              </>
            ) : subscription.accountEmail ? (
              <CopyLine
                label="Correo de la cuenta"
                value={subscription.accountEmail}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-border/70 bg-muted/20 px-3.5 py-3 text-sm text-muted-foreground">
                Sin credenciales registradas para este acceso.
              </div>
            )}
          </section>

          {hasDifferentInventory ? (
            <section
              aria-labelledby={`inventory-account-${subscription.id}`}
              className="grid min-w-0 gap-2 border-t border-border/60 pt-4"
            >
              <h3
                className="text-xs font-semibold tracking-wider text-muted-foreground uppercase"
                id={`inventory-account-${subscription.id}`}
              >
                {subscription.serviceSlug === "spotify"
                  ? "Cuenta madre Spotify"
                  : "Cuenta de inventario"}
              </h3>
              <CopyLine
                label="Correo o usuario de acceso"
                value={inventoryEmail}
              />
              <CopyLine
                changedAt={
                  subscription.serviceSlug === "spotify"
                    ? subscription.account?.account_credentials
                        ?.platform_password_changed_at
                    : undefined
                }
                label={platformPasswordLabel}
                value={platformPassword}
              />
              <CopyLine
                label="Contraseña del correo"
                value={inventoryEmailPassword}
              />
              {extraPasswords.map(([key, value]) => (
                <CopyLine key={key} label={key} value={value} />
              ))}
              <CopyLine
                label="Enlace del plan familiar"
                value={subscription.account?.spotify_family_plans?.invite_url}
              />
              <CopyLine
                label="Dirección del plan familiar"
                value={subscription.account?.spotify_family_plans?.address}
              />
              <CopyLine
                label="Enlace 2FA"
                value={subscription.account?.two_factor_url}
              />
            </section>
          ) : null}

          {subscription.serviceSlug === "chatgpt-private" ? (
            <div className="rounded-2xl border border-border/60 bg-muted/30 px-3.5 py-3 text-sm">
              <div className="text-xs font-medium text-muted-foreground">
                Gasto del cliente
              </div>
              <div className="mt-0.5 font-medium tabular-nums">
                {money(subscription.accountCostBob, "BOB")} ·{" "}
                {money(subscription.accountCostUsdt, "USDT")}
              </div>
            </div>
          ) : null}

          <div className="rounded-2xl border border-border/60 bg-muted/20 p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-medium">Historial de cuentas</span>
              <Link
                className="text-xs font-medium text-primary hover:underline"
                href={`/admin/customers/${subscription.customerId}/history`}
              >
                Ver todo el historial del cliente
              </Link>
            </div>
            <AccountHistoryList
              currentAccountId={subscription.serviceAccountId}
              entries={subscription.accountHistory}
              saleStatus={subscription.status}
            />
          </div>
        </div>

        <DialogFooter className="mx-0 mb-0 shrink-0 flex-row items-center justify-end gap-2 rounded-none border-t border-border/60 bg-muted/20 px-5 py-3.5 sm:px-6">
          <Button
            className="rounded-full"
            onClick={() => onOpenChange(false)}
            type="button"
            variant="ghost"
          >
            Cerrar
          </Button>
          <Button
            className="rounded-full px-5"
            onClick={() => {
              onOpenChange(false)
              onEdit()
            }}
            type="button"
          >
            <PencilIcon data-icon="inline-start" />
            Editar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function SubscriptionAccountEditDialog({
  subscription,
  products,
  accounts,
  providers,
  countries,
  defaultCountryId,
  open,
  onOpenChange,
}: {
  subscription: SubscriptionRow
  products: ProductOption[]
  accounts: AccountOption[]
  providers: ProviderOption[]
  countries: CountryOption[]
  defaultCountryId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const editableProducts = products.filter(
    (product) => product.serviceSlug === subscription.serviceSlug
  )
  const editInitialValues = buildEditSaleInitialValues(
    subscription,
    products,
    defaultCountryId
  )

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="minimal-scrollbar max-h-[90vh] overflow-y-auto rounded-3xl border border-border/80 p-5 sm:max-w-5xl sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold tracking-tight">
            Editar cuenta
          </DialogTitle>
          <DialogDescription>
            {subscription.customerName} · {subscription.productName}
          </DialogDescription>
        </DialogHeader>
        <EditSaleForm
          accounts={accounts}
          countries={countries}
          defaultCountryId={defaultCountryId}
          initialValues={editInitialValues}
          onSaved={() => {
            onOpenChange(false)
            router.refresh()
          }}
          products={editableProducts.length ? editableProducts : products}
          providers={providers}
        />
      </DialogContent>
    </Dialog>
  )
}
