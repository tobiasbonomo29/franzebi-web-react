import { revalidatePath } from "next/cache";
import { audit, requireStaff } from "@/lib/auth";
import { getBankDetails } from "@/lib/bank-details";
import { adminClient } from "@/lib/supabase";

/** Datos de transferencia que ve el cliente (checkout, mail, pedido y Mi cuenta). Los puede cambiar admin u operador. */
async function save(formData: FormData) {
  "use server";
  const me = await requireStaff();
  const text = String(formData.get("text") ?? "").replace(/\r\n/g, "\n").trim().slice(0, 2000);
  await adminClient().from("settings").upsert({ key: "bank_details", value: { text }, is_public: false, updated_by: me.id });
  await audit(me, "bank_details_update", "settings", "bank_details", { text });
  revalidatePath("/admin/transferencia/");
}

export default async function BankDetails() {
  await requireStaff();
  const [current, { data: row }] = await Promise.all([
    getBankDetails(),
    adminClient().from("settings").select("updated_at").eq("key", "bank_details").maybeSingle(),
  ]);
  return (
    <>
      <h1>Datos de transferencia</h1>
      <p>Lo que escribas acá lo ve el cliente al elegir transferencia: en la confirmación del pedido, en el mail y en Mi cuenta mientras el pedido esté En espera. El cambio se aplica al instante, también para pedidos ya hechos que todavía no se pagaron.</p>
      {row?.updated_at && <p><small>Última modificación: {new Date(row.updated_at).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })}</small></p>}
      {!current && <p className="notice warn">Todavía no hay datos cargados: el cliente no ve a dónde transferir.</p>}
      <form action={save}>
        <textarea name="text" rows={7} defaultValue={current ?? ""} placeholder={"Banco: …\nTitular: …\nCUIT: …\nCBU: …\nAlias: …"} style={{ width: "100%", maxWidth: 560 }} />
        <p><button className="btn">Guardar</button></p>
      </form>
    </>
  );
}
