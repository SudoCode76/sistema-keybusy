"use client"

import { useActionState, useState, useSyncExternalStore } from "react"
import {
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
import { RenewSubscriptionForm } from "./subscriptions/renew-subscription-form"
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

function PendingRenewalActions({
  item,
  products,
  accounts,
  providers,
  countries,
  defaultCountryId,
  binanceRate,
}: {
  item: SubscriptionRow
  products: ProductOption[]
  accounts: AccountOption[]
  providers: ProviderOption[]
  countries: CountryOption[]
  defaultCountryId?: string
  binanceRate: number | null
}) {
  const router = useRouter()
  const [viewOpen, setViewOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [renewOpen, setRenewOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelState, cancelAction] = useActionState(
    async (_previousState: { error?: string }, formData: FormData) => {
      try {
        await cancelSubscription(formData)
        setCancelOpen(false)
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
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "rounded-full border-border/70 bg-background/60 px-3 hover:bg-accent"
          )}
        >
          <MoreHorizontalIcon data-icon="inline-start" />
          Acciones
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="min-w-44 rounded-2xl border border-border/80 p-1.5 shadow-lg ring-0"
        >
          <DropdownMenuGroup>
            <DropdownMenuItem
              className="rounded-xl px-2.5 py-2"
              onClick={() => setViewOpen(true)}
            >
              <EyeIcon className="text-muted-foreground" />
              Ver cuenta
            </DropdownMenuItem>
            <DropdownMenuItem
              className="rounded-xl px-2.5 py-2"
              onClick={() => setRenewOpen(true)}
            >
              <RotateCcwIcon className="text-muted-foreground" />
              Renovar
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator className="my-1.5 opacity-60" />
          <DropdownMenuItem
            className="rounded-xl px-2.5 py-2"
            onClick={() => setCancelOpen(true)}
            variant="destructive"
          >
            <XCircleIcon />
            Dar de baja
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <SubscriptionAccountViewDialog
        onEdit={() => setEditOpen(true)}
        onOpenChange={setViewOpen}
        open={viewOpen}
        subscription={item}
      />

      <SubscriptionAccountEditDialog
        accounts={accounts}
        countries={countries}
        defaultCountryId={defaultCountryId}
        onOpenChange={setEditOpen}
        open={editOpen}
        products={products}
        providers={providers}
        subscription={item}
      />

      <Dialog onOpenChange={setRenewOpen} open={renewOpen}>
        <DialogContent className="rounded-3xl border border-border/80 p-5 sm:max-w-xl sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold tracking-tight">
              Registrar renovación
            </DialogTitle>
            <DialogDescription>
              {item.customerName} · Inicio sugerido:{" "}
              {formatDate(item.renewalStartOn)}
            </DialogDescription>
          </DialogHeader>
          <RenewSubscriptionForm
            binanceRate={binanceRate}
            onSaved={() => setRenewOpen(false)}
            subscription={item}
          />
        </DialogContent>
      </Dialog>

      <Dialog onOpenChange={setCancelOpen} open={cancelOpen}>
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
                <Alert variant="destructive">
                  <AlertTitle>No se pudo dar de baja</AlertTitle>
                  <AlertDescription>{cancelState.error}</AlertDescription>
                </Alert>
              ) : null}
              <DialogFooter className="mx-0 mt-1 mb-0 rounded-none border-0 bg-transparent p-0 sm:justify-end">
                <Button
                  className="rounded-full"
                  onClick={() => setCancelOpen(false)}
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
    </>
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
            {rows.length ? (
              rows.map((item) => {
                const message =
                  item.serviceSlug === "spotify"
                    ? "Hola, ¿desea renovar su suscripción a Spotify?"
                    : `Hola, ¿desea renovar ${item.productName}?`
                const whatsapp = whatsappUrl(item.customerPhoneE164, message)
                const overdue = item.endsOn < today

                return (
                  <TableRow
                    data-state={lastOpenedId === item.id ? "selected" : undefined}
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
                            onClick={() => {
                              sessionStorage.setItem(
                                lastOpenedContactKey,
                                item.id
                              )
                              window.dispatchEvent(
                                new Event(lastOpenedContactKey)
                              )
                            }}
                            rel="noreferrer"
                            target="_blank"
                          >
                            <MessageCircleIcon data-icon="inline-start" />
                            Contactar
                          </a>
                          {lastOpenedId === item.id ? (
                            <Badge className="rounded-full" variant="outline">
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
                        <PendingRenewalActions
                          accounts={accounts}
                          binanceRate={binanceRate}
                          countries={countries}
                          defaultCountryId={defaultCountryId}
                          item={item}
                          products={products}
                          providers={providers}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            ) : (
              <TableRow>
                <TableCell
                  className="py-8 text-center text-muted-foreground"
                  colSpan={8}
                >
                  No hay renovaciones pendientes.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
