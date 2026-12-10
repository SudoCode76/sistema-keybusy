"use client"

import { useState } from "react"
import {
  LayersIcon,
  LoaderCircleIcon,
  PlusIcon,
  SparklesIcon,
  UserCheckIcon,
} from "lucide-react"
import { toast } from "sonner"

import { createPlatformWithProduct } from "@/app/actions"
import { FormSubmitButton } from "@/app/admin/accounts/form-submit-button"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogForm,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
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
import { cn } from "@/lib/utils"

export const productTypeItems = {
  profile: "Perfil",
  seat: "Acceso",
  account: "Cuenta",
} as const

export const fieldOptions = [
  ["login_email", "Correo"],
  ["login_password", "Contraseña de plataforma"],
  ["email_password", "Contraseña del correo"],
  ["profile_label", "Perfil asignado"],
  ["invitation_email", "Correo de invitación"],
  ["two_factor_url", "Link 2FA"],
] as const

export const fieldLabelMap: Record<string, string> = Object.fromEntries(fieldOptions)

export function AccessFieldsChecklist({
  values = [],
  idPrefix = "new",
  includeTwoFactor = true,
}: {
  values?: string[]
  idPrefix?: string
  includeTwoFactor?: boolean
}) {
  return (
    <div className="grid gap-2 rounded-2xl border border-border/70 bg-muted/20 p-3 sm:grid-cols-2">
      {fieldOptions
        .filter(([value]) => includeTwoFactor || value !== "two_factor_url")
        .map(([value, label]) => (
          <label
            className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-transparent bg-background/70 px-3 py-2 text-sm transition-colors hover:border-border/80 has-checked:border-foreground/20 has-checked:bg-background"
            htmlFor={`access_field_${idPrefix}_${value}`}
            key={value}
          >
            <Checkbox
              defaultChecked={values.includes(value)}
              id={`access_field_${idPrefix}_${value}`}
              name="access_fields"
              value={value}
            />
            <span className="leading-snug">{label}</span>
          </label>
        ))}
    </div>
  )
}

export function AiDescriptionField({
  id,
  platformName,
  accountModel,
  productType = "profile",
  value,
  onChange,
  placeholder = "Ej. Acceso por perfil individual con renovación mensual y entrega directa.",
}: {
  id: string
  platformName: string
  accountModel: "private" | "mother"
  productType?: string
  value: string
  onChange: (nextValue: string) => void
  placeholder?: string
}) {
  const [generating, setGenerating] = useState(false)
  const [aiError, setAiError] = useState("")

  async function handleGenerate() {
    const trimmedName = platformName.trim()
    if (!trimmedName) {
      const msg = "Escribe primero el nombre de la plataforma"
      setAiError(msg)
      toast.error(msg)
      return
    }

    setAiError("")
    setGenerating(true)

    try {
      const response = await fetch("/admin/services/ai-description", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platformName: trimmedName,
          accountModel,
          productType,
        }),
      })
      const payload = (await response.json()) as {
        description?: string
        error?: string
      }

      if (!response.ok || !payload.description) {
        throw new Error(payload.error || "No se pudo generar la descripción")
      }

      onChange(payload.description)
      toast.success("Descripción generada con IA")
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "No se pudo conectar con la IA"
      setAiError(msg)
      toast.error(msg)
    } finally {
      setGenerating(false)
    }
  }

  return (
    <Field>
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor={id}>Descripción</FieldLabel>
        <Button
          className="h-7 rounded-full px-3 text-xs"
          disabled={generating}
          onClick={handleGenerate}
          size="xs"
          type="button"
          variant="outline"
        >
          {generating ? (
            <LoaderCircleIcon className="animate-spin" data-icon="inline-start" />
          ) : (
            <SparklesIcon data-icon="inline-start" />
          )}
          {generating ? "Generando..." : "Generar con IA"}
        </Button>
      </div>
      <Textarea
        className="min-h-20 rounded-xl border-border/80 bg-background/60 resize-y"
        id={id}
        name="description"
        onChange={(event) => {
          if (aiError) setAiError("")
          onChange(event.target.value)
        }}
        placeholder={placeholder}
        rows={3}
        value={value}
      />
      {aiError ? (
        <p className="text-xs text-destructive" role="alert">
          {aiError}
        </p>
      ) : (
        <FieldDescription>
          Investiga el producto en internet y genera una descripción lista para la tienda (puedes editarla antes de guardar).
        </FieldDescription>
      )}
    </Field>
  )
}

export function PlanFieldsSection({
  idPrefix,
  accountModel,
  showSeatCapacity = false,
  defaultSeatCapacity = 5,
  defaults,
  onProductTypeChange,
}: {
  idPrefix: string
  accountModel: "private" | "mother" | "linked"
  showSeatCapacity?: boolean
  defaultSeatCapacity?: number | null
  defaults?: {
    productType?: string | null
    durationMonths?: number | null
    priceAmount?: number | null
    priceCurrency?: string | null
    exchangeRate?: number | null
    purchaseAmount?: number | null
    purchaseCurrency?: string | null
    purchaseExchangeRate?: number | null
    allowReuseOnCancel?: boolean | null
    accessFields?: string[] | null
  }
  onProductTypeChange?: (value: string) => void
}) {
  return (
    <>
      <div
        className={cn(
          "grid gap-3",
          showSeatCapacity && accountModel === "mother"
            ? "sm:grid-cols-3"
            : "sm:grid-cols-2"
        )}
      >
        <Field>
          <FieldLabel>Tipo de entrega</FieldLabel>
          <Select
            defaultValue={defaults?.productType ?? "profile"}
            items={productTypeItems}
            name="product_type"
            onValueChange={(value) => {
              if (value) onProductTypeChange?.(value)
            }}
          >
            <SelectTrigger className="w-full rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="profile">Perfil</SelectItem>
                <SelectItem value="seat">Acceso</SelectItem>
                <SelectItem value="account">Cuenta</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${idPrefix}_months`}>Duración (meses)</FieldLabel>
          <Input
            className="rounded-xl"
            defaultValue={defaults?.durationMonths ?? 1}
            id={`${idPrefix}_months`}
            min="1"
            name="default_duration_months"
            type="number"
          />
        </Field>
        {showSeatCapacity && accountModel === "mother" ? (
          <Field>
            <FieldLabel htmlFor={`${idPrefix}_seat_capacity`}>
              Cupos por cuenta
            </FieldLabel>
            <Input
              className="rounded-xl"
              defaultValue={defaultSeatCapacity ?? 5}
              id={`${idPrefix}_seat_capacity`}
              min="1"
              name="default_seat_capacity"
              required
              type="number"
            />
          </Field>
        ) : null}
      </div>

      <div className="grid gap-3 rounded-2xl border border-border/70 bg-muted/15 p-3.5 sm:grid-cols-3">
        <Field>
          <FieldLabel htmlFor={`${idPrefix}_sale_price`}>Precio de venta</FieldLabel>
          <Input
            className="rounded-xl bg-background"
            defaultValue={defaults?.priceAmount ?? ""}
            id={`${idPrefix}_sale_price`}
            name="default_price_amount"
            placeholder="0.00"
            step="0.01"
            type="number"
          />
        </Field>
        <Field>
          <FieldLabel>Moneda venta</FieldLabel>
          <Select
            defaultValue={defaults?.priceCurrency ?? "BOB"}
            name="default_price_currency"
          >
            <SelectTrigger className="w-full rounded-xl bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="BOB">BOB</SelectItem>
                <SelectItem value="USDT">USDT</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${idPrefix}_sale_rate`}>Cambio</FieldLabel>
          <Input
            className="rounded-xl bg-background"
            defaultValue={defaults?.exchangeRate ?? ""}
            id={`${idPrefix}_sale_rate`}
            name="default_exchange_rate"
            placeholder="Opcional"
            step="0.000001"
            type="number"
          />
        </Field>
      </div>

      {accountModel === "private" ? (
        <>
          <div className="grid gap-3 rounded-2xl border border-border/70 bg-muted/15 p-3.5 sm:grid-cols-3">
            <Field>
              <FieldLabel htmlFor={`${idPrefix}_purchase_price`}>
                Compra al proveedor
              </FieldLabel>
              <Input
                className="rounded-xl bg-background"
                defaultValue={defaults?.purchaseAmount ?? ""}
                id={`${idPrefix}_purchase_price`}
                name="default_purchase_amount"
                placeholder="0.00"
                step="0.01"
                type="number"
              />
            </Field>
            <Field>
              <FieldLabel>Moneda compra</FieldLabel>
              <Select
                defaultValue={defaults?.purchaseCurrency ?? "USDT"}
                name="default_purchase_currency"
              >
                <SelectTrigger className="w-full rounded-xl bg-background">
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
              <FieldLabel htmlFor={`${idPrefix}_purchase_rate`}>
                Cambio compra
              </FieldLabel>
              <Input
                className="rounded-xl bg-background"
                defaultValue={defaults?.purchaseExchangeRate ?? ""}
                id={`${idPrefix}_purchase_rate`}
                name="default_purchase_exchange_rate"
                placeholder="Opcional"
                step="0.000001"
                type="number"
              />
            </Field>
          </div>
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border/70 bg-muted/15 p-3.5 text-sm transition-colors hover:bg-muted/30">
            <Checkbox
              defaultChecked={Boolean(defaults?.allowReuseOnCancel)}
              name="allow_account_reuse_on_cancel"
              value="1"
            />
            <span>
              <span className="font-medium">
                Permitir reutilizar el acceso al dar de baja
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Si un cliente cancela antes de tiempo, el acceso queda disponible para otra venta.
              </span>
            </span>
          </label>
        </>
      ) : accountModel === "linked" ? (
        <div className="rounded-2xl border border-dashed border-border/80 bg-muted/15 px-3.5 py-2.5 text-xs text-muted-foreground">
          Este plan utiliza una cuenta vinculada.
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border/80 bg-muted/15 px-3.5 py-2.5 text-xs text-muted-foreground">
          El costo total de la cuenta completa se registra después en{" "}
          <span className="font-medium text-foreground">Cuentas madre</span>.
        </div>
      )}

      <Field>
        <FieldLabel>Datos solicitados al vender</FieldLabel>
        <AccessFieldsChecklist
          idPrefix={idPrefix}
          includeTwoFactor={accountModel !== "mother"}
          values={defaults?.accessFields ?? []}
        />
      </Field>
    </>
  )
}

export function NewPlatformDialog() {
  const [open, setOpen] = useState(false)
  const [model, setModel] = useState<"mother" | "private">("private")
  const [platformName, setPlatformName] = useState("")
  const [description, setDescription] = useState("")
  const [productType, setProductType] = useState("profile")
  const [formKey, setFormKey] = useState(0)

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen)
    if (!nextOpen) {
      setModel("private")
      setPlatformName("")
      setDescription("")
      setProductType("profile")
      setFormKey((prev) => prev + 1)
    }
  }

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogTrigger
        render={
          <Button className="rounded-full px-4 font-medium" size="default" />
        }
      >
        <PlusIcon data-icon="inline-start" />
        Nueva plataforma
      </DialogTrigger>
      <DialogContent className="minimal-scrollbar max-h-[90vh] overflow-y-auto rounded-2xl border border-border/80 p-6 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg tracking-tight">
            Nueva plataforma
          </DialogTitle>
          <DialogDescription>
            Elige si compras cada acceso a un proveedor o si administras una cuenta madre con cupos.
          </DialogDescription>
        </DialogHeader>
        <DialogForm action={createPlatformWithProduct} key={formKey}>
          <FieldGroup>
            <input name="account_model" type="hidden" value={model} />
            <Field>
              <FieldLabel>¿Cómo gestionas las ventas?</FieldLabel>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  className={cn(
                    "group flex flex-col items-start rounded-2xl border p-4 text-left transition-all",
                    model === "private"
                      ? "border-foreground/30 bg-foreground/[0.04] ring-1 ring-foreground/15"
                      : "border-border/70 hover:border-border hover:bg-muted/40"
                  )}
                  onClick={() => setModel("private")}
                  type="button"
                >
                  <div className="flex items-center gap-2 font-medium">
                    <span
                      className={cn(
                        "flex size-7 items-center justify-center rounded-lg border transition-colors",
                        model === "private"
                          ? "border-foreground bg-foreground text-background"
                          : "border-border/70 bg-muted/50 text-muted-foreground"
                      )}
                    >
                      <UserCheckIcon className="size-3.5" />
                    </span>
                    Compra a proveedor
                  </div>
                  <span className="mt-2 block text-xs leading-relaxed text-muted-foreground">
                    Por cada venta compras un perfil, invitación o cuenta al proveedor. Ej: HBO Max perfil, Canva, FuboTV.
                  </span>
                </button>
                <button
                  className={cn(
                    "group flex flex-col items-start rounded-2xl border p-4 text-left transition-all",
                    model === "mother"
                      ? "border-foreground/30 bg-foreground/[0.04] ring-1 ring-foreground/15"
                      : "border-border/70 hover:border-border hover:bg-muted/40"
                  )}
                  onClick={() => setModel("mother")}
                  type="button"
                >
                  <div className="flex items-center gap-2 font-medium">
                    <span
                      className={cn(
                        "flex size-7 items-center justify-center rounded-lg border transition-colors",
                        model === "mother"
                          ? "border-foreground bg-foreground text-background"
                          : "border-border/70 bg-muted/50 text-muted-foreground"
                      )}
                    >
                      <LayersIcon className="size-3.5" />
                    </span>
                    Cuenta madre propia
                  </div>
                  <span className="mt-2 block text-xs leading-relaxed text-muted-foreground">
                    Compras la cuenta completa y vendes sus perfiles o cupos por separado. Ej: Netflix, Spotify Familiar.
                  </span>
                </button>
              </div>
            </Field>

            <div className="grid gap-3 sm:grid-cols-[1fr_0.7fr]">
              <Field>
                <FieldLabel htmlFor="platform_name">Nombre</FieldLabel>
                <Input
                  className="rounded-xl"
                  id="platform_name"
                  name="platform_name"
                  onChange={(event) => setPlatformName(event.target.value)}
                  placeholder={
                    model === "mother"
                      ? "Ej. Netflix o Spotify Familiar"
                      : "Ej. HBO Max Perfil o FuboTV"
                  }
                  required
                  value={platformName}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="platform_slug">Código opcional</FieldLabel>
                <Input
                  className="rounded-xl font-mono text-xs"
                  id="platform_slug"
                  name="platform_slug"
                  placeholder="Ej. hbo-max-perfil"
                />
              </Field>
            </div>

            <AiDescriptionField
              accountModel={model}
              id="platform_description"
              onChange={setDescription}
              platformName={platformName}
              productType={productType}
              value={description}
            />

            <PlanFieldsSection
              accountModel={model}
              idPrefix="platform"
              onProductTypeChange={setProductType}
              showSeatCapacity
            />

            <FormSubmitButton
              className="mt-1 h-10 w-full rounded-full font-medium"
              pendingLabel="Guardando plataforma..."
            >
              Guardar plataforma
            </FormSubmitButton>
          </FieldGroup>
        </DialogForm>
      </DialogContent>
    </Dialog>
  )
}
