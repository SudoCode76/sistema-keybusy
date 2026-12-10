"use client"

import { useMemo, useState } from "react"
import {
  CheckCircle2Icon,
  LayersIcon,
  PackageIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  UserCheckIcon,
} from "lucide-react"

import {
  createProduct,
  setDefaultProduct,
  setProductStatus,
  setServiceStatus,
  updateProductPrice,
  updateService,
} from "@/app/actions"
import { FormSubmitButton } from "@/app/admin/accounts/form-submit-button"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogForm,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { money } from "@/lib/money"
import { cn } from "@/lib/utils"

import {
  AiDescriptionField,
  fieldLabelMap,
  NewPlatformDialog,
  PlanFieldsSection,
  productTypeItems,
} from "./platform-dialog"

export type ServiceProductRow = {
  id: string
  service_id: string
  slug: string
  name: string
  product_type: string
  default_duration_months: number | null
  default_price_amount: number | null
  default_price_currency: "BOB" | "USDT" | null
  default_exchange_rate: number | null
  purchase_mode: "inventory" | "individual" | "linked" | string
  access_fields: string[] | null
  default_purchase_amount: number | null
  default_purchase_currency: "BOB" | "USDT" | null
  default_purchase_exchange_rate: number | null
  allow_account_reuse_on_cancel: boolean | null
  is_default: boolean
  status: "active" | "inactive" | string
}

export type ServiceWithProducts = {
  id: string
  name: string
  slug: string
  description: string | null
  account_model: "private" | "mother" | string
  default_seat_capacity: number | null
  status: "active" | "inactive" | string
  products: ServiceProductRow[] | null
}

type ModelFilter = "all" | "private" | "mother"
type StatusFilter = "active" | "all" | "inactive"

function getInitials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return "KB"
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0]}${words[1][0]}`.toUpperCase()
}

function EditPlatformDialog({
  service,
  triggerVariant = "button",
}: {
  service: ServiceWithProducts
  triggerVariant?: "button" | "ai-hint"
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(service.name)
  const [description, setDescription] = useState(service.description ?? "")
  const isMother = service.account_model === "mother"

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen)
    if (nextOpen) {
      setName(service.name)
      setDescription(service.description ?? "")
    }
  }

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      {triggerVariant === "ai-hint" ? (
        <DialogTrigger
          render={
            <button
              className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-border/80 px-2.5 py-0.5 text-xs text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
              type="button"
            />
          }
        >
          <SparklesIcon className="size-3" />
          Generar descripción con IA
        </DialogTrigger>
      ) : (
        <DialogTrigger
          render={
            <Button
              className="rounded-full"
              size="sm"
              variant="outline"
            />
          }
        >
          <PencilIcon data-icon="inline-start" />
          Editar
        </DialogTrigger>
      )}
      <DialogContent className="minimal-scrollbar max-h-[90vh] overflow-y-auto rounded-2xl border border-border/80 p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg tracking-tight">
            Editar plataforma
          </DialogTitle>
          <DialogDescription>
            Actualiza el nombre, la descripción o la capacidad de {service.name}.
          </DialogDescription>
        </DialogHeader>
        <DialogForm action={updateService}>
          <FieldGroup>
            <input name="id" type="hidden" value={service.id} />
            <Field>
              <FieldLabel htmlFor={`edit_service_name_${service.id}`}>
                Nombre de plataforma
              </FieldLabel>
              <Input
                className="rounded-xl"
                id={`edit_service_name_${service.id}`}
                name="name"
                onChange={(event) => setName(event.target.value)}
                required
                value={name}
              />
            </Field>

            {isMother ? (
              <Field>
                <FieldLabel htmlFor={`edit_service_capacity_${service.id}`}>
                  Cupos por cuenta madre
                </FieldLabel>
                <Input
                  className="rounded-xl"
                  defaultValue={service.default_seat_capacity ?? 5}
                  id={`edit_service_capacity_${service.id}`}
                  min="1"
                  name="default_seat_capacity"
                  required
                  type="number"
                />
              </Field>
            ) : null}

            <AiDescriptionField
              accountModel={isMother ? "mother" : "private"}
              id={`edit_service_desc_${service.id}`}
              onChange={setDescription}
              platformName={name}
              productType={service.products?.[0]?.product_type ?? "profile"}
              value={description}
            />

            <FormSubmitButton
              className="mt-1 h-10 w-full rounded-full font-medium"
              pendingLabel="Guardando..."
            >
              Guardar plataforma
            </FormSubmitButton>
          </FieldGroup>
        </DialogForm>
      </DialogContent>
    </Dialog>
  )
}

function AddPlanDialog({
  service,
  label = "Agregar plan",
}: {
  service: ServiceWithProducts
  label?: string
}) {
  const fieldId = `add_plan_${service.id}`
  const accountModel = service.account_model === "mother" ? "mother" : "private"

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button className="rounded-full" size="sm" variant="secondary" />
        }
      >
        <PlusIcon data-icon="inline-start" />
        {label}
      </DialogTrigger>
      <DialogContent className="minimal-scrollbar max-h-[90vh] overflow-y-auto rounded-2xl border border-border/80 p-6 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg tracking-tight">
            Nuevo plan en {service.name}
          </DialogTitle>
          <DialogDescription>
            {accountModel === "mother"
              ? "Se venderá usando cupos de tus cuentas madre."
              : "Cada venta registrará una compra individual al proveedor."}
          </DialogDescription>
        </DialogHeader>
        <DialogForm action={createProduct}>
          <FieldGroup>
            <input name="service_id" type="hidden" value={service.id} />
            <div className="grid gap-3 sm:grid-cols-[1fr_0.7fr]">
              <Field>
                <FieldLabel htmlFor={`${fieldId}_name`}>
                  Nombre del plan
                </FieldLabel>
                <Input
                  className="rounded-xl"
                  id={`${fieldId}_name`}
                  name="name"
                  placeholder={`Ej. ${service.name} 3 meses`}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={`${fieldId}_slug`}>
                  Código opcional
                </FieldLabel>
                <Input
                  className="rounded-xl font-mono text-xs"
                  id={`${fieldId}_slug`}
                  name="slug"
                  placeholder="Ej. plan_3_meses"
                />
              </Field>
            </div>

            <PlanFieldsSection
              accountModel={accountModel}
              idPrefix={fieldId}
            />

            <FormSubmitButton
              className="mt-1 h-10 w-full rounded-full font-medium"
              pendingLabel="Guardando plan..."
            >
              Guardar plan
            </FormSubmitButton>
          </FieldGroup>
        </DialogForm>
      </DialogContent>
    </Dialog>
  )
}

function EditProductDialog({
  product,
  serviceName,
}: {
  product: ServiceProductRow
  serviceName: string
}) {
  const accountModel =
    product.purchase_mode === "linked" ? "linked" : product.purchase_mode === "individual" ? "private" : "mother"

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button className="rounded-full" size="sm" variant="outline" />
        }
      >
        Editar
      </DialogTrigger>
      <DialogContent className="minimal-scrollbar max-h-[90vh] overflow-y-auto rounded-2xl border border-border/80 p-6 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg tracking-tight">
            Editar plan
          </DialogTitle>
          <DialogDescription>
            {serviceName} · {product.name}
          </DialogDescription>
        </DialogHeader>
        <DialogForm action={updateProductPrice}>
          <FieldGroup>
            <input name="id" type="hidden" value={product.id} />
            <div className="grid gap-3 sm:grid-cols-[1fr_0.7fr]">
              <Field>
                <FieldLabel htmlFor={`name_${product.id}`}>Nombre</FieldLabel>
                <Input
                  className="rounded-xl"
                  defaultValue={product.name}
                  id={`name_${product.id}`}
                  name="name"
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={`slug_${product.id}`}>Código</FieldLabel>
                <Input
                  className="rounded-xl font-mono text-xs"
                  defaultValue={product.slug}
                  id={`slug_${product.id}`}
                  name="slug"
                />
              </Field>
            </div>

            <PlanFieldsSection
              accountModel={accountModel}
              defaults={{
                productType: product.product_type,
                durationMonths: product.default_duration_months,
                priceAmount: product.default_price_amount,
                priceCurrency: product.default_price_currency,
                exchangeRate: product.default_exchange_rate,
                purchaseAmount: product.default_purchase_amount,
                purchaseCurrency: product.default_purchase_currency,
                purchaseExchangeRate: product.default_purchase_exchange_rate,
                allowReuseOnCancel: product.allow_account_reuse_on_cancel,
                accessFields: product.access_fields,
              }}
              idPrefix={`edit_product_${product.id}`}
            />

            <FormSubmitButton
              className="mt-1 h-10 w-full rounded-full font-medium"
              pendingLabel="Guardando..."
            >
              Guardar cambios
            </FormSubmitButton>
          </FieldGroup>
        </DialogForm>
      </DialogContent>
    </Dialog>
  )
}

export function ServicesManager({
  services,
}: {
  services: ServiceWithProducts[]
}) {
  const [query, setQuery] = useState("")
  const [modelFilter, setModelFilter] = useState<ModelFilter>("all")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active")

  const stats = useMemo(() => {
    const activeServices = services.filter((s) => s.status === "active")
    const privateCount = activeServices.filter(
      (s) => s.account_model !== "mother"
    ).length
    const motherCount = activeServices.filter(
      (s) => s.account_model === "mother"
    ).length
    const allProducts = services.flatMap((s) => s.products ?? [])
    const activeProducts = allProducts.filter((p) => p.status === "active")
    const inactiveProducts = allProducts.length - activeProducts.length

    return {
      activeServicesCount: activeServices.length,
      totalServicesCount: services.length,
      privateCount,
      motherCount,
      activeProductsCount: activeProducts.length,
      inactiveProductsCount: inactiveProducts,
    }
  }, [services])

  const filteredServices = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()

    return services.filter((service) => {
      if (statusFilter !== "all" && service.status !== statusFilter) {
        return false
      }
      if (modelFilter !== "all" && service.account_model !== modelFilter) {
        return false
      }
      if (!normalizedQuery) return true

      const inService =
        service.name.toLowerCase().includes(normalizedQuery) ||
        service.slug.toLowerCase().includes(normalizedQuery) ||
        (service.description ?? "").toLowerCase().includes(normalizedQuery)

      const inProducts = (service.products ?? []).some(
        (product) =>
          product.name.toLowerCase().includes(normalizedQuery) ||
          product.slug.toLowerCase().includes(normalizedQuery)
      )

      return inService || inProducts
    })
  }, [modelFilter, query, services, statusFilter])

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Productos y plataformas
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Configura tus servicios según cómo los consigues: compra por cliente a un proveedor o cuenta madre propia con cupos.
          </p>
        </div>
        <NewPlatformDialog />
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-border/80 bg-card p-5">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Plataformas activas</span>
            <span className="flex size-7 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
              <PackageIcon className="size-3.5" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">
            {stats.activeServicesCount}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {stats.totalServicesCount} registradas en total
          </p>
        </div>

        <div className="rounded-2xl border border-border/80 bg-card p-5">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Planes vendibles</span>
            <span className="flex size-7 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
              <CheckCircle2Icon className="size-3.5" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">
            {stats.activeProductsCount}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {stats.inactiveProductsCount > 0
              ? `${stats.inactiveProductsCount} inactivos`
              : "Disponibles para vender en Accesos"}
          </p>
        </div>

        <div className="rounded-2xl border border-border/80 bg-card p-5">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Distribución por modelo</span>
            <span className="flex size-7 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
              <LayersIcon className="size-3.5" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-4">
            <div>
              <span className="text-2xl font-semibold tracking-tight tabular-nums">
                {stats.privateCount}
              </span>
              <span className="ml-1.5 text-xs text-muted-foreground">
                proveedor
              </span>
            </div>
            <span className="text-border">/</span>
            <div>
              <span className="text-2xl font-semibold tracking-tight tabular-nums">
                {stats.motherCount}
              </span>
              <span className="ml-1.5 text-xs text-muted-foreground">
                cuenta madre
              </span>
            </div>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Por cliente vs inventario compartido
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative min-w-48 flex-1 lg:max-w-xs">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="h-9 rounded-full border-border/70 bg-background pl-9 text-sm"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar plataforma o plan..."
            value={query}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-full border border-border/70 bg-muted/40 p-0.5 text-xs">
            {(
              [
                ["all", "Todas"],
                ["private", "Compra a proveedor"],
                ["mother", "Cuenta madre"],
              ] as const
            ).map(([value, label]) => (
              <button
                className={cn(
                  "rounded-full px-3 py-1 font-medium transition-colors",
                  modelFilter === value
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground"
                )}
                key={value}
                onClick={() => setModelFilter(value)}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center rounded-full border border-border/70 bg-muted/40 p-0.5 text-xs">
            {(
              [
                ["active", "Activas"],
                ["all", "Todas"],
                ["inactive", "Inactivas"],
              ] as const
            ).map(([value, label]) => (
              <button
                className={cn(
                  "rounded-full px-3 py-1 font-medium transition-colors",
                  statusFilter === value
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground"
                )}
                key={value}
                onClick={() => setStatusFilter(value)}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filteredServices.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/80 bg-card/50 px-6 py-14 text-center">
          <p className="text-sm font-medium">No hay plataformas para mostrar</p>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">
            Ajusta los filtros de búsqueda o crea una nueva plataforma para comenzar a vender.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {filteredServices.map((service) => {
            const isMother = service.account_model === "mother"
            const isActive = service.status === "active"
            const nextServiceStatus = isActive ? "inactive" : "active"
            const sortedProducts = [...(service.products ?? [])].sort((a, b) => {
              if (a.is_default !== b.is_default) return a.is_default ? -1 : 1
              if (a.status !== b.status) return a.status === "active" ? -1 : 1
              return a.name.localeCompare(b.name)
            })

            return (
              <section
                className={cn(
                  "overflow-hidden rounded-2xl border border-border/80 bg-card transition-colors",
                  !isActive && "opacity-75"
                )}
                key={service.id}
              >
                <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-xl border text-xs font-semibold tracking-wide",
                        isActive
                          ? "border-border/80 bg-muted/50 text-foreground"
                          : "border-border/50 bg-muted/30 text-muted-foreground"
                      )}
                    >
                      {getInitials(service.name)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold tracking-tight">
                          {service.name}
                        </h2>
                        <span className="font-mono text-xs text-muted-foreground">
                          /{service.slug}
                        </span>
                        <Badge
                          className="rounded-full font-normal"
                          variant="secondary"
                        >
                          {isMother ? (
                            <>
                              <LayersIcon className="size-3" />
                              Cuenta madre · {service.default_seat_capacity ?? 5} cupos
                            </>
                          ) : (
                            <>
                              <UserCheckIcon className="size-3" />
                              Compra a proveedor
                            </>
                          )}
                        </Badge>
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium",
                            isActive
                              ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {isActive ? "Activa" : "Inactiva"}
                        </span>
                      </div>

                      <div className="mt-1.5">
                        {service.description ? (
                          <p className="text-sm leading-relaxed text-muted-foreground">
                            {service.description}
                          </p>
                        ) : (
                          <EditPlatformDialog
                            service={service}
                            triggerVariant="ai-hint"
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <EditPlatformDialog service={service} />
                    {isActive ? (
                      <AddPlanDialog label="Plan" service={service} />
                    ) : null}
                    <form action={setServiceStatus}>
                      <input name="id" type="hidden" value={service.id} />
                      <input
                        name="status"
                        type="hidden"
                        value={nextServiceStatus}
                      />
                      <FormSubmitButton
                        className="rounded-full"
                        pendingLabel={
                          nextServiceStatus === "inactive"
                            ? "Desactivando..."
                            : "Reactivando..."
                        }
                        size="sm"
                        variant={
                          nextServiceStatus === "inactive"
                            ? "ghost"
                            : "outline"
                        }
                      >
                        {nextServiceStatus === "inactive"
                          ? "Desactivar"
                          : "Reactivar"}
                      </FormSubmitButton>
                    </form>
                  </div>
                </div>

                {sortedProducts.length === 0 ? (
                  <div className="flex items-center justify-between border-t border-border/60 bg-muted/15 px-5 py-3.5 text-xs text-muted-foreground">
                    <span>Esta plataforma aún no tiene planes vendibles.</span>
                    {isActive ? (
                      <AddPlanDialog
                        label="Crear plan"
                        service={service}
                      />
                    ) : null}
                  </div>
                ) : (
                  <div className="divide-y divide-border/60 border-t border-border/60">
                    {sortedProducts.map((product) => {
                      const productActive = product.status === "active"
                      const nextProductStatus = productActive
                        ? "inactive"
                        : "active"
                      const typeLabel =
                        productTypeItems[
                          product.product_type as keyof typeof productTypeItems
                        ] ?? product.product_type
                      const months = product.default_duration_months ?? 1
                      const fields = product.access_fields ?? []

                      return (
                        <div
                          className={cn(
                            "flex flex-col gap-3 px-5 py-3.5 transition-colors hover:bg-muted/20 lg:flex-row lg:items-center lg:justify-between",
                            !productActive && "opacity-60"
                          )}
                          key={product.id}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium">
                                {product.name}
                              </span>
                              {product.is_default ? (
                                <Badge
                                  className="rounded-full text-[11px]"
                                  variant="outline"
                                >
                                  Predeterminado
                                </Badge>
                              ) : null}
                              {!productActive ? (
                                <Badge
                                  className="rounded-full text-[11px]"
                                  variant="secondary"
                                >
                                  Inactivo
                                </Badge>
                              ) : null}
                              {product.allow_account_reuse_on_cancel ? (
                                <Badge
                                  className="rounded-full text-[11px]"
                                  variant="secondary"
                                >
                                  Reutilizable
                                </Badge>
                              ) : null}
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                              <span>{typeLabel}</span>
                              <span>·</span>
                              <span>
                                {months} {months === 1 ? "mes" : "meses"}
                              </span>
                              {fields.length > 0 ? (
                                <>
                                  <span>·</span>
                                  <span className="flex flex-wrap items-center gap-1">
                                    {fields.map((field) => (
                                      <span
                                        className="rounded-md border border-border/60 bg-muted/40 px-1.5 py-0.2 text-[11px]"
                                        key={field}
                                      >
                                        {fieldLabelMap[field] ?? field}
                                      </span>
                                    ))}
                                  </span>
                                </>
                              ) : null}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-4 lg:justify-end">
                            <div className="flex items-center gap-5 text-sm">
                              <div>
                                <span className="block text-[11px] text-muted-foreground">
                                  Venta
                                </span>
                                <span className="font-medium tabular-nums">
                                  {money(
                                    product.default_price_amount,
                                    product.default_price_currency ?? "BOB"
                                  )}
                                </span>
                              </div>
                              <div>
                                <span className="block text-[11px] text-muted-foreground">
                                  Compra
                                </span>
                                {product.purchase_mode === "individual" ? (
                                  <span className="font-medium tabular-nums">
                                    {money(
                                      product.default_purchase_amount,
                                      product.default_purchase_currency ?? "USDT"
                                    )}
                                  </span>
                                ) : product.purchase_mode === "linked" ? (
                                  <span className="text-xs text-muted-foreground">
                                    Cuenta vinculada
                                  </span>
                                ) : (
                                  <span className="text-xs text-muted-foreground">
                                    En Cuentas madre
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {productActive &&
                              !product.is_default &&
                              sortedProducts.length > 1 ? (
                                <form action={setDefaultProduct}>
                                  <input
                                    name="id"
                                    type="hidden"
                                    value={product.id}
                                  />
                                  <FormSubmitButton
                                    className="rounded-full"
                                    pendingLabel="..."
                                    size="sm"
                                    variant="ghost"
                                  >
                                    Predeterminar
                                  </FormSubmitButton>
                                </form>
                              ) : null}

                              <EditProductDialog
                                product={product}
                                serviceName={service.name}
                              />

                              <form action={setProductStatus}>
                                <input
                                  name="id"
                                  type="hidden"
                                  value={product.id}
                                />
                                <input
                                  name="status"
                                  type="hidden"
                                  value={nextProductStatus}
                                />
                                <FormSubmitButton
                                  className="rounded-full"
                                  pendingLabel={
                                    nextProductStatus === "inactive"
                                      ? "Desactivando..."
                                      : "Reactivando..."
                                  }
                                  size="sm"
                                  variant={
                                    nextProductStatus === "inactive"
                                      ? "destructive"
                                      : "outline"
                                  }
                                >
                                  {nextProductStatus === "inactive"
                                    ? "Desactivar"
                                    : "Reactivar"}
                                </FormSubmitButton>
                              </form>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
