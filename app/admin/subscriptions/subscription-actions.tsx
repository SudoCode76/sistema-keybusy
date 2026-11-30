"use client"

import { useActionState, useState } from "react"
import {
  BellIcon,
  MoreHorizontalIcon,
  RotateCcwIcon,
  XIcon,
} from "lucide-react"

import {
  cancelSubscription,
  deleteSubscription,
  markChatgptAccountBlocked,
  reactivateSubscription,
  registerMissingPurchaseCost,
  replaceSubscriptionAccount,
  resolveMotherAccessIssue,
  setRenewalMessageSent,
} from "@/app/actions"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { buttonVariants } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ManagedEmailPicker } from "@/components/managed-email-picker"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { formatDate } from "@/lib/date"
import { money } from "@/lib/money"
import { telegramUrl, whatsappUrl } from "@/lib/phone"
import { cn } from "@/lib/utils"

import { FormSubmitButton } from "../accounts/form-submit-button"
import { CopyAccountDataItem } from "../accounts/copy-account-data-item"
import { canOfferAccountReuse } from "../accounts/account-availability"
import {
  type AccountOption,
  type CountryOption,
  type ProductOption,
  type ProviderOption,
} from "./sale-form"
import { RenewSubscriptionForm } from "./renew-subscription-form"
import { ReplenishDaysDialog } from "./replenish-days-dialog"
import {
  parseSecretPayload,
  SubscriptionAccountEditDialog,
  SubscriptionAccountViewDialog,
} from "./subscription-account-dialogs"
import type { SubscriptionRow } from "./subscriptions-table"

export function SubscriptionActions({
  subscription,
  products,
  accounts,
  providers,
  countries,
  defaultCountryId,
  binanceRate,
}: {
  subscription: SubscriptionRow
  products: ProductOption[]
  accounts: AccountOption[]
  providers: ProviderOption[]
  countries: CountryOption[]
  defaultCountryId?: string
  binanceRate: number | null
}) {
  const [viewOpen, setViewOpen] = useState(false)
  const [open, setOpen] = useState(false)
  const [renewOpen, setRenewOpen] = useState(false)
  const [replenishOpen, setReplenishOpen] = useState(false)
  const [replaceOpen, setReplaceOpen] = useState(false)
  const [costOpen, setCostOpen] = useState(false)
  const [blockOpen, setBlockOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [blockState, blockAction] = useActionState(
    async (previousState: object, formData: FormData) => {
      try {
        await markChatgptAccountBlocked(formData)
        setBlockOpen(false)
        return {}
      } catch (error) {
        return { error: error instanceof Error ? error.message : "No se pudo marcar el bloqueo" }
      }
    },
    {}
  )
  const [, replaceAction] = useActionState(
    async (previousState: object, formData: FormData) => {
      const result = await replaceSubscriptionAccount(previousState, formData)
      if (result.message) {
        setReplaceOpen(false)
      }
      return result
    },
    {}
  )
  const [costState, costAction] = useActionState(
    async (previousState: object, formData: FormData) => {
      const result = await registerMissingPurchaseCost(previousState, formData)
      if (result.message) setCostOpen(false)
      return result
    },
    {}
  )
  const [cancelState, cancelAction] = useActionState(
    async (previousState: object, formData: FormData) => {
      try {
        await cancelSubscription(formData)
        setCancelOpen(false)
        return {}
      } catch (error) {
        return { error: error instanceof Error ? error.message : "No se pudo dar de baja" }
      }
    },
    {}
  )
  const subscriptionProduct = products.find(
    (product) => product.id === subscription.productId
  )
  const canRegisterPurchaseCost =
    !subscription.hasPurchaseCost &&
    Boolean(subscription.serviceAccountId) &&
    subscriptionProduct?.purchaseMode === "individual" &&
    subscriptionProduct.defaultPurchaseAmount > 0
  const canKeepAccountAvailable = canOfferAccountReuse(
    subscriptionProduct?.purchaseMode,
    subscriptionProduct?.allowAccountReuseOnCancel ?? false
  )
  const [replaceCurrency, setReplaceCurrency] = useState<"BOB" | "USDT">("USDT")
  const [replaceProviderId, setReplaceProviderId] = useState("none")
  const [replaceEmail, setReplaceEmail] = useState("")
  const [replaceEmailPassword, setReplaceEmailPassword] = useState("")
  const accountSecrets = parseSecretPayload(
    subscription.account?.account_credentials?.secret_payload
  )
  const platformPassword =
    accountSecrets.platform_password ?? accountSecrets.password
  const customerEmail = subscription.detail?.login_email
  const customerPassword = subscription.detail?.login_password
  const inventoryEmail =
    subscription.account?.login_email ?? subscription.account?.username
  const renewalMessage =
    subscription.serviceSlug === "spotify"
      ? "Hola, ¿desea renovar su suscripcion a spotify?"
      : `Hola, ¿desea renovar ${subscription.productName}?`
  const whatsapp = whatsappUrl(subscription.customerPhoneE164, renewalMessage)
  const telegram = telegramUrl(subscription.customerTelegram, renewalMessage)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "rounded-full border-border/70 bg-background/60 px-3 hover:bg-accent"
          )}
        >
          <MoreHorizontalIcon data-icon="inline-start" />
          Opciones
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="min-w-48 rounded-2xl border border-border/80 p-1.5 shadow-lg ring-0"
        >
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={() => setViewOpen(true)}>
              Ver cuenta
            </DropdownMenuItem>
            <CopyAccountDataItem
              cutoffDate={subscription.endsOn}
              email={customerEmail ?? inventoryEmail ?? subscription.detail?.invitation_email}
              password={customerPassword ?? platformPassword}
              platform={subscription.serviceDeliveryName}
            />
            <DropdownMenuItem onClick={() => setOpen(true)}>
              Editar
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setRenewOpen(true)}>
              Renovar
            </DropdownMenuItem>
            {subscription.extraDays > 0 ? (
              <DropdownMenuItem disabled>
                Repuestos este período: {subscription.extraDays} días
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onClick={() => setReplenishOpen(true)}>
              Reponer días
            </DropdownMenuItem>
            {subscription.motherAccessIssueOn ? (
              <form action={resolveMotherAccessIssue}>
                <input name="id" type="hidden" value={subscription.id} />
                <FormSubmitButton
                  pendingLabel="Marcando..."
                  size="sm"
                  variant="ghost"
                >
                  Marcar solucionado
                </FormSubmitButton>
              </form>
            ) : null}
            {whatsapp ? (
              <DropdownMenuItem
                render={
                  <a href={whatsapp} rel="noreferrer" target="_blank" />
                }
              >
                WhatsApp
              </DropdownMenuItem>
            ) : null}
            {telegram ? (
              <DropdownMenuItem
                render={
                  <a href={telegram} rel="noreferrer" target="_blank" />
                }
              >
                Telegram
              </DropdownMenuItem>
            ) : null}
            {!["canceled", "inactive"].includes(subscription.status) ? (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <BellIcon data-icon="inline-start" />
                  Aviso de renovación
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="min-w-56">
                  {subscription.renewalMessageSentAt ? (
                    <>
                      <p className="px-1.5 py-1 text-xs text-muted-foreground">
                        {subscription.renewalMessageDays === 0
                          ? "Último aviso: hoy"
                          : subscription.renewalMessageDays === 1
                            ? "Último aviso: hace 1 día"
                            : `Último aviso: hace ${subscription.renewalMessageDays} días`}
                      </p>
                      <form action={setRenewalMessageSent}>
                        <input name="id" type="hidden" value={subscription.id} />
                        <input name="sent" type="hidden" value="1" />
                        <FormSubmitButton
                          className="w-full justify-start"
                          pendingLabel="Registrando..."
                          size="sm"
                          variant="ghost"
                        >
                          <RotateCcwIcon data-icon="inline-start" />
                          Registrar otro aviso
                        </FormSubmitButton>
                      </form>
                      <DropdownMenuSeparator />
                      <form action={setRenewalMessageSent}>
                        <input name="id" type="hidden" value={subscription.id} />
                        <input name="sent" type="hidden" value="0" />
                        <FormSubmitButton
                          className="w-full justify-start text-muted-foreground"
                          pendingLabel="Quitando..."
                          size="sm"
                          variant="ghost"
                        >
                          <XIcon data-icon="inline-start" />
                          Quitar aviso
                        </FormSubmitButton>
                      </form>
                    </>
                  ) : (
                    <form action={setRenewalMessageSent}>
                      <input name="id" type="hidden" value={subscription.id} />
                      <input name="sent" type="hidden" value="1" />
                      <FormSubmitButton
                        className="w-full justify-start"
                        pendingLabel="Marcando..."
                        size="sm"
                        variant="ghost"
                      >
                        <BellIcon data-icon="inline-start" />
                        Marcar aviso enviado
                      </FormSubmitButton>
                    </form>
                  )}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            ) : null}
            {subscription.serviceAccountId &&
            subscriptionProduct?.purchaseMode === "individual" ? (
              <DropdownMenuItem onClick={() => setReplaceOpen(true)}>
                Cambiar cuenta
              </DropdownMenuItem>
            ) : null}
            {subscription.serviceSlug === "chatgpt-private" && subscription.serviceAccountId ? (
              <DropdownMenuItem onClick={() => setBlockOpen(true)}>
                Marcar cuenta bloqueada
              </DropdownMenuItem>
            ) : null}
            {canRegisterPurchaseCost ? (
              <DropdownMenuItem onClick={() => setCostOpen(true)}>
                Registrar costo de compra
              </DropdownMenuItem>
            ) : null}
            {subscription.status === "canceled" ? (
              <form action={reactivateSubscription}>
                <input name="id" type="hidden" value={subscription.id} />
                <FormSubmitButton
                  pendingLabel="Reactivando..."
                  size="sm"
                  variant="ghost"
                >
                  Reactivar
                </FormSubmitButton>
              </form>
            ) : canKeepAccountAvailable ? (
              <DropdownMenuItem onClick={() => setCancelOpen(true)}>
                Dar de baja
              </DropdownMenuItem>
            ) : (
              <form action={cancelSubscription}>
                <input name="id" type="hidden" value={subscription.id} />
                <FormSubmitButton
                  pendingLabel="Dando de baja..."
                  size="sm"
                  variant="ghost"
                >
                  Dar de baja
                </FormSubmitButton>
              </form>
            )}
          </DropdownMenuGroup>
          {!(["canceled", "inactive"].includes(subscription.status)) ? (
            <>
              <DropdownMenuSeparator />
              <form action={deleteSubscription}>
                <input name="id" type="hidden" value={subscription.id} />
                <FormSubmitButton
                  pendingLabel="Eliminando..."
                  size="sm"
                  variant="ghost"
                >
                  Eliminar
                </FormSubmitButton>
              </form>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Dar de baja</DialogTitle>
            <DialogDescription>
              La venta se cancelará y podrás reutilizar la cuenta en otra venta.
            </DialogDescription>
          </DialogHeader>
          <form action={cancelAction}>
            <FieldGroup>
              <input name="id" type="hidden" value={subscription.id} />
              <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
                <Checkbox name="keep_account_available" value="1" />
                <span>
                  <span className="font-medium">Mantener cuenta disponible para otra venta</span>
                  <span className="block text-muted-foreground">Desmarcada, la cuenta quedará inactiva.</span>
                </span>
              </label>
              {"error" in cancelState && cancelState.error ? (
                <Alert variant="destructive">
                  <AlertTitle>No se pudo dar de baja</AlertTitle>
                  <AlertDescription>{String(cancelState.error)}</AlertDescription>
                </Alert>
              ) : null}
              <FormSubmitButton pendingLabel="Dando de baja...">
                Confirmar baja
              </FormSubmitButton>
            </FieldGroup>
          </form>
        </DialogContent>
      </Dialog>

      <ReplenishDaysDialog
        customerName={subscription.customerName}
        endsOn={subscription.endsOn}
        onOpenChange={setReplenishOpen}
        open={replenishOpen}
        subscriptionId={subscription.id}
      />

      <Dialog open={blockOpen} onOpenChange={setBlockOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Marcar cuenta bloqueada</DialogTitle>
            <DialogDescription>
              La venta seguirá activa y estos días se repondrán al cambiar la cuenta.
            </DialogDescription>
          </DialogHeader>
          <form action={blockAction}>
            <FieldGroup>
              <input name="subscription_id" type="hidden" value={subscription.id} />
              <Field>
                <FieldLabel>Fecha de bloqueo</FieldLabel>
                <Input defaultValue={new Date().toISOString().slice(0, 10)} name="blocked_at" required type="date" />
              </Field>
              <Field>
                <FieldLabel>Motivo</FieldLabel>
                <Input name="block_reason" placeholder="Aviso del cliente" />
              </Field>
              {"error" in blockState && blockState.error ? (
                <Alert variant="destructive"><AlertDescription>{String(blockState.error)}</AlertDescription></Alert>
              ) : null}
              <FormSubmitButton pendingLabel="Marcando...">Marcar bloqueada</FormSubmitButton>
            </FieldGroup>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={costOpen} onOpenChange={setCostOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar costo de compra</DialogTitle>
            <DialogDescription>
              Se registrará{" "}
              {money(
                subscriptionProduct?.defaultPurchaseAmount,
                subscriptionProduct?.defaultPurchaseCurrency ?? "USDT"
              )}{" "}
              con la cotización Binance BUY actual y la fecha original de la
              venta.
            </DialogDescription>
          </DialogHeader>
          <form action={costAction}>
            <FieldGroup>
              <input
                name="subscription_id"
                type="hidden"
                value={subscription.id}
              />
              {costState.error ? (
                <Alert variant="destructive">
                  <AlertTitle>No se pudo registrar</AlertTitle>
                  <AlertDescription>{costState.error}</AlertDescription>
                </Alert>
              ) : null}
              <FormSubmitButton pendingLabel="Registrando...">
                Confirmar costo
              </FormSubmitButton>
            </FieldGroup>
          </form>
        </DialogContent>
      </Dialog>

      <SubscriptionAccountViewDialog
        onEdit={() => setOpen(true)}
        onOpenChange={setViewOpen}
        open={viewOpen}
        subscription={subscription}
      />

      <SubscriptionAccountEditDialog
        accounts={accounts}
        countries={countries}
        defaultCountryId={defaultCountryId}
        onOpenChange={setOpen}
        open={open}
        products={products}
        providers={providers}
        subscription={subscription}
      />

      <Dialog open={replaceOpen} onOpenChange={setReplaceOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Cambiar cuenta</DialogTitle>
            <DialogDescription>
              Marca la cuenta actual como muerta y enlaza una cuenta nueva.
            </DialogDescription>
          </DialogHeader>
          <form action={replaceAction}>
            <FieldGroup>
              <input
                name="subscription_id"
                type="hidden"
                value={subscription.id}
              />
              <input
                name="old_account_id"
                type="hidden"
                value={subscription.serviceAccountId ?? ""}
              />
              <input
                name="provider_id"
                type="hidden"
                value={replaceProviderId}
              />
              <input name="currency" type="hidden" value={replaceCurrency} />

              <ManagedEmailPicker
                email={replaceEmail}
                emailPassword={replaceEmailPassword}
                onEmailChange={setReplaceEmail}
                onEmailPasswordChange={setReplaceEmailPassword}
                platformPassword={{
                  label: "Contraseña",
                  name: "login_password",
                  required: true,
                }}
                providerId={replaceProviderId}
              />

              <Field>
                <FieldLabel>Proveedor</FieldLabel>
                <Select
                  value={replaceProviderId}
                  onValueChange={(value) =>
                    setReplaceProviderId(value ?? "none")
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Sin proveedor" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="none">Sin proveedor</SelectItem>
                      {providers.map((provider) => (
                        <SelectItem key={provider.id} value={provider.id}>
                          {provider.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel htmlFor={`replace_label_${subscription.id}`}>
                  Etiqueta
                </FieldLabel>
                <Input
                  id={`replace_label_${subscription.id}`}
                  name="label"
                  placeholder="Opcional"
                />
              </Field>

              <div className="grid gap-3 md:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor={`replace_amount_${subscription.id}`}>
                    Precio de compra
                  </FieldLabel>
                  <Input
                    id={`replace_amount_${subscription.id}`}
                    name="amount"
                    step="0.01"
                    type="number"
                  />
                </Field>
                <Field>
                  <FieldLabel>Moneda</FieldLabel>
                  <Select
                    value={replaceCurrency}
                    onValueChange={(value) =>
                      setReplaceCurrency(value as "BOB" | "USDT")
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="USDT">USDT</SelectItem>
                        <SelectItem value="BOB">BOB</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor={`replace_rate_${subscription.id}`}>
                    Cambio
                  </FieldLabel>
                  <Input
                    id={`replace_rate_${subscription.id}`}
                    name="exchange_rate"
                    step="0.000001"
                    type="number"
                  />
                </Field>
              </div>

              <Field>
                <FieldLabel htmlFor={`replace_2fa_${subscription.id}`}>
                  Link 2FA
                </FieldLabel>
                <Input
                  id={`replace_2fa_${subscription.id}`}
                  name="two_factor_url"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={`replace_notes_${subscription.id}`}>
                  Notas
                </FieldLabel>
                <Textarea
                  id={`replace_notes_${subscription.id}`}
                  name="notes"
                />
              </Field>

              <FormSubmitButton pendingLabel="Cambiando...">
                Guardar cambio
              </FormSubmitButton>
            </FieldGroup>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={renewOpen} onOpenChange={setRenewOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Registrar renovación</DialogTitle>
            <DialogDescription>
              Inicio sugerido: {formatDate(subscription.renewalStartOn)}
              {subscription.extraDays > 0
                ? ` · La reposición de ${subscription.extraDays} días no se descontará de esta renovación`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <RenewSubscriptionForm
            binanceRate={binanceRate}
            onSaved={() => setRenewOpen(false)}
            subscription={subscription}
          />
        </DialogContent>
      </Dialog>
    </>
  )
}
