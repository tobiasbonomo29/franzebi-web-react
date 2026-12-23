import "server-only";
import { env } from "./env";
import { adminClient } from "./supabase";

/**
 * Datos de transferencia (CBU/alias/titular) que ve el cliente. Cambian seguido (a veces por día), así que se editan
 * desde /admin/transferencia/ y se guardan en settings.bank_details (no pública: se lee sólo del servidor).
 * BANK_TRANSFER_DETAILS queda como respaldo si nunca se cargaron en el panel.
 * Sin caché: siempre se muestra el dato vigente, también en pedidos viejos que siguen En espera.
 */
export async function getBankDetails(): Promise<string | undefined> {
  const { data } = await adminClient().from("settings").select("value").eq("key", "bank_details").maybeSingle();
  const text = (data?.value as { text?: string } | null)?.text?.trim();
  return text || env().BANK_TRANSFER_DETAILS || undefined;
}
