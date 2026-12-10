import { requireAdmin } from "@/lib/auth"

import {
  ServicesManager,
  type ServiceWithProducts,
} from "./services-manager"

export default async function ServicesPage() {
  const { supabase } = await requireAdmin()
  const { data: services, error } = await supabase
    .from("services")
    .select(
      "id, name, slug, description, account_model, default_seat_capacity, status, products(id, service_id, slug, name, product_type, default_duration_months, default_price_amount, default_price_currency, default_exchange_rate, purchase_mode, access_fields, default_purchase_amount, default_purchase_currency, default_purchase_exchange_rate, allow_account_reuse_on_cancel, is_default, status)"
    )
    .order("name")

  if (error) {
    throw error
  }

  return (
    <ServicesManager
      services={(services ?? []) as unknown as ServiceWithProducts[]}
    />
  )
}
