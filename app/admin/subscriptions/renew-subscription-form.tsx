"use client"

import { useState, useTransition } from "react"
import { CalendarIcon, LoaderCircleIcon, RotateCcwIcon } from "lucide-react"
import { useRouter } from "next/navigation"

import { renewSubscription } from "@/app/actions"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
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

import { addRenewalMonths, parseRenewalDate } from "./renewal-dates"

export type RenewalFormValues = {
  id: string
  endsOn: string
  renewalStartOn: string
  durationMonths: number
  currentPriceAmount: number
  currentPriceCurrency: "BOB" | "USDT"
  currentExchangeRate: number | null
}

export function RenewSubscriptionForm({
  subscription,
  onSaved,
  onCancel,
  binanceRate,
}: {
  subscription: RenewalFormValues
  onSaved: () => void
  onCancel?: () => void
  binanceRate?: number | null
}) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const defaultStartOn = subscription.endsOn || subscription.renewalStartOn
  const [startDate, setStartDate] = useState(defaultStartOn)
  const [months, setMonths] = useState(String(subscription.durationMonths || 1))
  const [amount, setAmount] = useState(String(subscription.currentPriceAmount ?? 0))
  const [currency, setCurrency] = useState<"BOB" | "USDT">(
    subscription.currentPriceCurrency
  )
  const exchangeRate = binanceRate ?? subscription.currentExchangeRate
  const parsedMonths = Math.max(1, Number.parseInt(months || "1", 10) || 1)
  const parsedStartDate = parseRenewalDate(startDate)
  const projectedEndDate = parsedStartDate
    ? addRenewalMonths(parsedStartDate, parsedMonths)
    : null
  const totalAmount = (Number(amount) || 0) * parsedMonths

  function submit(formData: FormData) {
    setError(null)
    startTransition(async () => {
      try {
        await renewSubscription(formData)
        onSaved()
        router.refresh()
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : "No se pudo registrar la renovación"
        )
      }
    })
  }

  return (
    <form action={submit} className="flex min-h-0 flex-1 flex-col">
      <div className="minimal-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
        <input name="id" type="hidden" value={subscription.id} />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/60 bg-muted/35 px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">
              Nuevo período
            </p>
            <p className="mt-0.5 text-sm font-medium tabular-nums">
              {parsedStartDate ? formatDate(parsedStartDate) : "-"} →{" "}
              {projectedEndDate ? formatDate(projectedEndDate) : "-"}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-medium text-muted-foreground">Total</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums">
              {money(totalAmount, currency)}
            </p>
          </div>
        </div>

        <FieldGroup className="gap-3.5">
          <Field>
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor={`renew_start_${subscription.id}`}>
                Inicio de renovación
              </FieldLabel>
              <span className="inline-flex items-center gap-1 rounded-full bg-muted/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                <CalendarIcon className="size-3" />
                Corte: {formatDate(subscription.endsOn)}
              </span>
            </div>
            <Input
              className="h-10 rounded-xl border-border/70 bg-background/60"
              id={`renew_start_${subscription.id}`}
              name="renewal_start_on"
              onChange={(event) => setStartDate(event.target.value)}
              required
              type="date"
              value={startDate}
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-3">
            <Field>
              <FieldLabel htmlFor={`renew_months_${subscription.id}`}>
                Meses
              </FieldLabel>
              <Input
                className="h-10 rounded-xl border-border/70 bg-background/60 tabular-nums"
                id={`renew_months_${subscription.id}`}
                min="1"
                name="duration_months"
                onChange={(event) => setMonths(event.target.value)}
                required
                type="number"
                value={months}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`renew_amount_${subscription.id}`}>
                Precio mensual
              </FieldLabel>
              <Input
                className="h-10 rounded-xl border-border/70 bg-background/60 tabular-nums"
                id={`renew_amount_${subscription.id}`}
                min="0"
                name="amount"
                onChange={(event) => setAmount(event.target.value)}
                required
                step="0.01"
                type="number"
                value={amount}
              />
            </Field>
            <Field>
              <FieldLabel>Moneda</FieldLabel>
              <Select
                name="currency"
                onValueChange={(value) => {
                  if (value === "BOB" || value === "USDT") {
                    setCurrency(value)
                  }
                }}
                value={currency}
              >
                <SelectTrigger className="h-10 w-full rounded-xl border-border/70 bg-background/60">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-border/80">
                  <SelectGroup>
                    <SelectItem className="rounded-xl" value="BOB">
                      BOB
                    </SelectItem>
                    <SelectItem className="rounded-xl" value="USDT">
                      USDT
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor={`renew_rate_${subscription.id}`}>
              Tipo de cambio (Binance P2P)
            </FieldLabel>
            <Input
              className="h-10 rounded-xl border-border/70 bg-background/60 tabular-nums"
              defaultValue={exchangeRate ?? ""}
              id={`renew_rate_${subscription.id}`}
              name="exchange_rate"
              step="0.000001"
              type="number"
            />
          </Field>

          <Field>
            <FieldLabel htmlFor={`renew_notes_${subscription.id}`}>
              Notas
            </FieldLabel>
            <Textarea
              className="min-h-[72px] resize-none rounded-xl border-border/70 bg-background/60"
              id={`renew_notes_${subscription.id}`}
              name="notes"
              placeholder="Opcional"
              rows={2}
            />
          </Field>

          {error ? (
            <Alert className="rounded-2xl" variant="destructive">
              <AlertTitle>No se pudo renovar</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
        </FieldGroup>
      </div>

      <DialogFooter className="mx-0 mb-0 shrink-0 flex-row items-center justify-end gap-2 rounded-none border-t border-border/60 bg-muted/20 px-5 py-3.5 sm:px-6">
        {onCancel ? (
          <Button
            className="rounded-full"
            disabled={pending}
            onClick={onCancel}
            type="button"
            variant="ghost"
          >
            Cancelar
          </Button>
        ) : null}
        <Button className="rounded-full px-5" disabled={pending} type="submit">
          {pending ? (
            <LoaderCircleIcon className="animate-spin" data-icon="inline-start" />
          ) : (
            <RotateCcwIcon data-icon="inline-start" />
          )}
          {pending ? "Renovando..." : "Guardar renovación"}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function RenewSubscriptionDialog({
  subscription,
  open,
  onOpenChange,
  binanceRate,
}: {
  subscription: RenewalFormValues & {
    customerName?: string
    productName?: string
    extraDays?: number
  }
  open: boolean
  onOpenChange: (open: boolean) => void
  binanceRate?: number | null
}) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="flex max-h-[88vh] flex-col gap-0 overflow-hidden rounded-3xl border border-border/80 p-0 sm:max-w-lg">
        <DialogHeader className="min-w-0 shrink-0 border-b border-border/60 px-5 pt-5 pb-4 pr-12 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="rounded-full" variant="secondary">
              Renovación
            </Badge>
            <span className="text-xs text-muted-foreground">
              Corte actual · {formatDate(subscription.endsOn)}
            </span>
          </div>
          <DialogTitle className="mt-1 text-lg font-semibold tracking-tight">
            Registrar renovación
          </DialogTitle>
          <DialogDescription>
            {subscription.customerName
              ? `${subscription.customerName}${subscription.productName ? ` · ${subscription.productName}` : ""}`
              : `Inicio sugerido: ${formatDate(subscription.endsOn)}`}
            {subscription.extraDays && subscription.extraDays > 0
              ? ` · La reposición de ${subscription.extraDays} días no se descontará`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <RenewSubscriptionForm
          binanceRate={binanceRate}
          key={`${subscription.id}-${subscription.endsOn}-${open ? "open" : "closed"}`}
          onCancel={() => onOpenChange(false)}
          onSaved={() => onOpenChange(false)}
          subscription={subscription}
        />
      </DialogContent>
    </Dialog>
  )
}
