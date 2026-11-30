"use client"

import { useActionState, useState, useSyncExternalStore } from "react"
import {
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  EyeIcon,
  MessageCircleIcon,
  MoreHorizontalIcon,
  RotateCcwIcon,
  XCircleIcon,
} from "lucide-react"
import { useRouter } from "next/navigation"

import { cancelSubscription } from "@/app/actions"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { FieldGroup } from "@/components/ui/field"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatDate } from "@/lib/date"
import { whatsappUrl } from "@/lib/phone"
import { cn } from "@/lib/utils"

import { canOfferAccountReuse } from "./accounts/account-availability"
import { FormSubmitButton } from "./accounts/form-submit-button"
import { RenewSubscriptionDialog } from "./subscriptions/renew-subscription-form"
import type {
  AccountOption,
  CountryOption,
  ProductOption,
  ProviderOption,
} from "./subscriptions/sale-form"
import {
  SubscriptionAccountEditDialog,
  SubscriptionAccountViewDialog,
} from "./subscriptions/subscription-account-dialogs"
import type { SubscriptionRow } from "./subscriptions/subscriptions-table"

type RenewalActionMode = "view" | "edit" | "renew" | "cancel"

const lastOpenedContactKey = "dashboard-last-opened-contact"

function subscribeToLastOpenedContact(onChange: () => void) {
  window.addEventListener(lastOpenedContactKey, onChange)
  return () => window.removeEventListener(lastOpenedContactKey, onChange)
}

function getLastOpenedContact() {
  return sessionStorage.getItem(lastOpenedContactKey)
}

function getServerLastOpenedContact() {
  return null
}

function recordLastOpenedContact(id: string) {
  sessionStorage.setItem(lastOpenedContactKey, id)
  window.dispatchEvent(new Event(lastOpenedContactKey))
}

function renewalWhatsappLink(item: SubscriptionRow) {
  const message =
    item.serviceSlug === "spotify"
      ? "Hola, ¿desea renovar su suscripción a Spotify?"
      : `Hola, ¿desea renovar ${item.productName}?`

  return whatsappUrl(item.customerPhoneE164, message)
}

function PendingRenewalActionsMenu({
  compact = false,
  onSelect,
}: {
  compact?: boolean
  onSelect: (mode: Exclude<RenewalActionMode, "edit">) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Acciones"
        className={cn(
          buttonVariants({
            variant: "outline",
            size: compact ? "icon-sm" : "sm",
          }),
          "rounded-full border-border/70 bg-background/60 hover:bg-accent",
          !compact && "px-3"
        )}
      >
        <MoreHorizontalIcon data-icon={compact ? undefined : "inline-start"} />
        {compact ? (
          <span className="sr-only">Acciones</span>
        ) : (
          <span>Acciones</span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="min-w-44 rounded-2xl border border-border/80 p-1.5 shadow-lg ring-0"
      >
        <DropdownMenuGroup>
          <DropdownMenuItem
            className="rounded-xl px-2.5 py-2"
            onClick={() => onSelect("view")}
          >
            <EyeIcon className="text-muted-foreground" />
            Ver cuenta
          </DropdownMenuItem>
          <DropdownMenuItem
            className="rounded-xl px-2.5 py-2"
            onClick={() => onSelect("renew")}
          >
            <RotateCcwIcon className="text-muted-foreground" />
            Renovar
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="my-1.5 opacity-60" />
        <DropdownMenuItem
          className="rounded-xl px-2.5 py-2"
          onClick={() => onSelect("cancel")}
          variant="destructive"
        >
          <XCircleIcon />
          Dar de baja
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function CancelRenewalDialog({
  item,
  open,
  onOpenChange,
}: {
  item: SubscriptionRow
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const [cancelState, cancelAction] = useActionState(
    async (_previousState: { error?: string }, formData: FormData) => {
      try {
        await cancelSubscription(formData)
        onOpenChange(false)
        router.refresh()
        return {}
      } catch (error) {
        return {
          error:
            error instanceof Error ? error.message : "No se pudo dar de baja",
        }
      }
    },
    {}
  )
  const canKeepAccountAvailable = canOfferAccountReuse(
    item.purchaseMode,
    item.allowAccountReuseOnCancel
  )

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="rounded-3xl border border-border/80 p-5 sm:max-w-md sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold tracking-tight">
            Dar de baja
          </DialogTitle>
          <DialogDescription>
            La suscripción de {item.customerName} se cancelará y dejará de
            aparecer entre las renovaciones pendientes.
          </DialogDescription>
        </DialogHeader>
        <form action={cancelAction}>
          <FieldGroup>
            <input name="id" type="hidden" value={item.id} />
            {canKeepAccountAvailable ? (
              <label className="flex items-start gap-3 rounded-2xl border border-border/60 bg-muted/30 p-3.5 text-sm">
                <Checkbox name="keep_account_available" value="1" />
                <span>
                  <span className="font-medium">
                    Mantener cuenta disponible para otra venta
                  </span>
                  <span className="block text-muted-foreground">
                    Desmarcada, la cuenta quedará inactiva.
                  </span>
                </span>
              </label>
            ) : null}
            {cancelState.error ? (
              <Alert className="rounded-2xl" variant="destructive">
                <AlertTitle>No se pudo dar de baja</AlertTitle>
                <AlertDescription>{cancelState.error}</AlertDescription>
              </Alert>
            ) : null}
            <DialogFooter className="mx-0 mt-1 mb-0 rounded-none border-0 bg-transparent p-0 sm:justify-end">
              <Button
                className="rounded-full"
                onClick={() => onOpenChange(false)}
                type="button"
                variant="ghost"
              >
                Cancelar
              </Button>
              <FormSubmitButton
                className="rounded-full px-5"
                pendingLabel="Dando de baja..."
                variant="destructive"
              >
                Confirmar baja
              </FormSubmitButton>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function CopyEmailInline({ email }: { email: string | null }) {
  const [copied, setCopied] = useState(false)

  if (!email) {
    return <span className="text-muted-foreground">-</span>
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(email ?? "")
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1200)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="flex min-w-0 items-center justify-between gap-2">
      <span className="min-w-0 break-all font-medium">{email}</span>
      <Button
        aria-label="Copiar correo"
        className="size-6 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
        onClick={copy}
        size="icon-xs"
        type="button"
        variant="ghost"
      >
        {copied ? (
          <CheckIcon className="text-emerald-500" />
        ) : (
          <CopyIcon />
        )}
      </Button>
    </div>
  )
}

export function DashboardPendingRenewals({
  rows,
  today,
  products,
  accounts,
  providers,
  countries,
  defaultCountryId,
  binanceRate,
}: {
  rows: SubscriptionRow[]
  today: string
  products: ProductOption[]
  accounts: AccountOption[]
  providers: ProviderOption[]
  countries: CountryOption[]
  defaultCountryId?: string
  binanceRate: number | null
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [activeDialog, setActiveDialog] = useState<{
    item: SubscriptionRow
    mode: RenewalActionMode
  } | null>(null)
  const lastOpenedId = useSyncExternalStore(
    subscribeToLastOpenedContact,
    getLastOpenedContact,
    getServerLastOpenedContact
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Renovaciones pendientes</CardTitle>
        <CardDescription>Accesos vencidos o que renuevan hoy.</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length ? (
          <>
            <div className="divide-y divide-border/50 lg:hidden">
              {rows.map((item) => {
                const whatsapp = renewalWhatsappLink(item)
                const overdue = item.endsOn < today
                const isExpanded = expandedId === item.id
                const isLastOpened = lastOpenedId === item.id

                return (
                  <div
                    className={cn(
                      "py-3 transition-colors first:pt-1 last:pb-1",
                      isLastOpened && "-mx-2 rounded-2xl bg-muted/25 px-2"
                    )}
                    key={item.id}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <button
                        aria-expanded={isExpanded}
                        className="min-w-0 flex-1 text-left"
                        onClick={() =>
                          setExpandedId((current) =>
                            current === item.id ? null : item.id
                          )
                        }
                        type="button"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-medium tabular-nums">
                            {item.customerName}
                          </span>
                          <Badge
                            className="rounded-full px-2 py-0 text-[11px]"
                            variant={overdue ? "destructive" : "secondary"}
                          >
                            {overdue ? "Vencida" : "Hoy"}
                          </Badge>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {formatDate(item.endsOn)}
                          </span>
                          {isLastOpened ? (
                            <Badge
                              className="rounded-full px-2 py-0 text-[10px]"
                              variant="outline"
                            >
                              Último
                            </Badge>
                          ) : null}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="min-w-0 truncate">
                            {item.productName}
                            {item.accountEmail
                              ? ` · ${item.accountEmail}`
                              : item.accountLabel
                                ? ` · ${item.accountLabel}`
                                : ""}
                          </span>
                          <ChevronDownIcon
                            className={cn(
                              "size-3.5 shrink-0 transition-transform duration-150",
                              isExpanded && "rotate-180"
                            )}
                          />
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {whatsapp ? (
                          <a
                            aria-label={`Contactar a ${item.customerName} por WhatsApp`}
                            className={cn(
                              buttonVariants({ size: "icon-sm" }),
                              "rounded-full"
                            )}
                            href={whatsapp}
                            onClick={() => recordLastOpenedContact(item.id)}
                            rel="noreferrer"
                            target="_blank"
                            title="Contactar por WhatsApp"
                          >
                            <MessageCircleIcon />
                          </a>
                        ) : null}
                        <PendingRenewalActionsMenu
                          compact
                          onSelect={(mode) =>
                            setActiveDialog({ item, mode })
                          }
                        />
                      </div>
                    </div>

                    {isExpanded ? (
                      <div className="mt-2.5 grid gap-2 rounded-2xl bg-muted/30 px-3.5 py-2.5 text-xs">
                        <div className="flex items-start justify-between gap-3">
                          <span className="text-muted-foreground">
                            Inventario
                          </span>
                          <span className="text-right font-medium">
                            {item.accountLabel ?? "-"}
                          </span>
                        </div>
                        <div className="grid gap-1">
                          <span className="text-muted-foreground">
                            Correo de la cuenta
                          </span>
                          <CopyEmailInline email={item.accountEmail} />
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-muted-foreground">
                            Finaliza
                          </span>
                          <span className="font-medium tabular-nums">
                            {formatDate(item.endsOn)}
                          </span>
                        </div>
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>

            <div className="hidden lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Ítem vendido</TableHead>
                    <TableHead>Inventario</TableHead>
                    <TableHead>Correo de la cuenta</TableHead>
                    <TableHead>Finaliza</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>WhatsApp</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((item) => {
                    const whatsapp = renewalWhatsappLink(item)
                    const overdue = item.endsOn < today

                    return (
                      <TableRow
                        data-state={
                          lastOpenedId === item.id ? "selected" : undefined
                        }
                        key={item.id}
                      >
                        <TableCell>{item.customerName}</TableCell>
                        <TableCell>{item.productName}</TableCell>
                        <TableCell>{item.accountLabel ?? "-"}</TableCell>
                        <TableCell className="max-w-xs break-all">
                          {item.accountEmail ?? "-"}
                        </TableCell>
                        <TableCell>{formatDate(item.endsOn)}</TableCell>
                        <TableCell>
                          <Badge
                            className="rounded-full"
                            variant={overdue ? "destructive" : "secondary"}
                          >
                            {overdue ? "Vencida" : "Renueva hoy"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {whatsapp ? (
                            <div className="flex flex-col items-start gap-1">
                              <a
                                className={cn(
                                  buttonVariants({ size: "sm" }),
                                  "rounded-full"
                                )}
                                href={whatsapp}
                                onClick={() => recordLastOpenedContact(item.id)}
                                rel="noreferrer"
                                target="_blank"
                              >
                                <MessageCircleIcon data-icon="inline-start" />
                                Contactar
                              </a>
                              {lastOpenedId === item.id ? (
                                <Badge
                                  className="rounded-full"
                                  variant="outline"
                                >
                                  Último abierto
                                </Badge>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              Sin teléfono
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end">
                            <PendingRenewalActionsMenu
                              onSelect={(mode) =>
                                setActiveDialog({ item, mode })
                              }
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        ) : (
          <div className="py-8 text-center text-sm text-muted-foreground">
            No hay renovaciones pendientes.
          </div>
        )}
      </CardContent>

      {activeDialog ? (
        <>
          <SubscriptionAccountViewDialog
            onEdit={() =>
              setActiveDialog((current) =>
                current ? { item: current.item, mode: "edit" } : null
              )
            }
            onOpenChange={(open) => {
              if (!open) setActiveDialog(null)
            }}
            open={activeDialog.mode === "view"}
            subscription={activeDialog.item}
          />

          <SubscriptionAccountEditDialog
            accounts={accounts}
            countries={countries}
            defaultCountryId={defaultCountryId}
            onOpenChange={(open) => {
              if (!open) setActiveDialog(null)
            }}
            open={activeDialog.mode === "edit"}
            products={products}
            providers={providers}
            subscription={activeDialog.item}
          />

          <RenewSubscriptionDialog
            binanceRate={binanceRate}
            onOpenChange={(open) => {
              if (!open) setActiveDialog(null)
            }}
            open={activeDialog.mode === "renew"}
            subscription={activeDialog.item}
          />

          <CancelRenewalDialog
            item={activeDialog.item}
            key={activeDialog.item.id}
            onOpenChange={(open) => {
              if (!open) setActiveDialog(null)
            }}
            open={activeDialog.mode === "cancel"}
          />
        </>
      ) : null}
    </Card>
  )
}
