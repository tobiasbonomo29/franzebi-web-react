import { describe, expect, it, vi } from "vitest";
import { AlegraSource } from "../src/index.js";

const fakeFetch = (routes: Record<string, unknown>): typeof fetch =>
  (async (url: string | URL) => {
    const path = String(url).replace("https://api.alegra.com/api/v1", "").split("?")[0]!;
    const body = routes[path];
    return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 404 });
  }) as typeof fetch;

describe("adaptador Alegra", () => {
  const routes = {
    "/price-lists": [
      { id: "1", name: "General", currency: { code: "ARS" } },
      { id: "u1", name: "MAYORISTA", currency: { code: "USD" } }, // ignorada
      { id: "m1", name: "Mayorista", currency: { code: "ARS" } },
    ],
    "/items": [
      { id: 10, name: "LATTAFA ASAD 100ML", reference: " PER_ARB_M_LAT_ASAD_100ML ", status: "active", inventory: { availableQuantity: 4 },
        price: [{ idPriceList: "1", price: 45000 }, { idPriceList: "u1", price: 30, currency: "USD" }, { idPriceList: "m1", price: "38000.5" }] },
      { id: 11, name: "SIN SKU", reference: "", price: [] },
      { id: 12, name: "SIN MAYORISTA", reference: "X1", price: [{ idPriceList: "1", price: 1000 }], inventory: { availableQuantity: -2 } },
    ],
  };
  it("normaliza SKU, toma MAYORISTA en ARS, ignora USD, rechaza sin SKU", async () => {
    const src = new AlegraSource({ email: "e", token: "t", retailPriceListName: "General", wholesalePriceListName: "MAYORISTA", fetchImpl: fakeFetch(routes) });
    const page = await src.fetchPage(null);
    expect(page.records[0]).toMatchObject({ sku: "PER_ARB_M_LAT_ASAD_100ML", retailPriceCents: 4500000, wholesalePriceCents: 3800050, stock: 4 });
    expect(page.records[1]).toMatchObject({ sku: "X1", wholesalePriceCents: null, stock: 0 });
    expect(page.rejects).toEqual([expect.objectContaining({ code: "missing_sku" })]);
    expect(page.next).toBeNull();
  });
  it("formato real de Alegra (2026-11-21): id de lista en price[].id y lista 'usd' con moneda ARS ignorada", async () => {
    const real = {
      "/price-lists": [
        { id: "0198cc87", name: "ARABES MINORISTA (pesos)", status: "active", currency: { code: "ARS" }, main: true },
        { id: "0198ebe4", name: "ARABES MAYORISTA usd", status: "active", currency: { code: "ARS" } },
        { id: "019d6e7c", name: "MAYORISTA", status: "active", currency: { code: "ARS" } },
      ],
      "/items": [
        { id: "1886", name: "LATTAFA KHAMRAH 100ML", reference: "PER_ARB_M_LAT_KHAMRAH_100ML", status: "active",
          price: [{ id: "0198cc87", name: "ARABES MINORISTA (pesos)", price: 52000 }, { id: "0198ebe4", name: "ARABES MAYORISTA usd", price: 30 }, { id: "019d6e7c", name: "MAYORISTA", price: 46000 }],
          inventory: { availableQuantity: 7 }, itemCategory: { name: "PERFUMERIA" } },
      ],
    };
    const src = new AlegraSource({ email: "e", token: "t", retailPriceListName: "ARABES MINORISTA (pesos)", wholesalePriceListName: "MAYORISTA", fetchImpl: fakeFetch(real), minIntervalMs: 0 });
    const page = await src.fetchPage(null);
    expect(page.records[0]).toMatchObject({ retailPriceCents: 5200000, wholesalePriceCents: 4600000, stock: 7, imageUrls: [] });
    const srcUsd = new AlegraSource({ email: "e", token: "t", retailPriceListName: "ARABES MAYORISTA usd", wholesalePriceListName: "MAYORISTA", fetchImpl: fakeFetch(real), minIntervalMs: 0 });
    await expect(srcUsd.fetchPage(null)).rejects.toThrow(/No existe lista ARS/);
  });

  it("reintenta cortes de red en vez de abortar el sync", async () => {
    let calls = 0;
    const flaky = (async (url: string | URL) => {
      const path = String(url).replace("https://api.alegra.com/api/v1", "").split("?")[0]!;
      if (path === "/items" && calls++ === 0) throw new TypeError("fetch failed");
      return new Response(JSON.stringify((routes as Record<string, unknown>)[path]), { status: 200 });
    }) as typeof fetch;
    vi.useFakeTimers();
    try {
      const src = new AlegraSource({ email: "e", token: "t", retailPriceListName: "General", wholesalePriceListName: "MAYORISTA", fetchImpl: flaky, minIntervalMs: 0 });
      const p = src.fetchPage(null);
      await vi.runAllTimersAsync();
      expect((await p).records).toHaveLength(2);
      expect(calls).toBe(2);
    } finally { vi.useRealTimers(); }
  });

  it("fetchAll baja las páginas en paralelo y conserva el orden", async () => {
    const total = 95;
    const items = Array.from({ length: total }, (_, i) => ({ id: i + 1, name: `P${i + 1}`, reference: `SKU${i + 1}`, status: "active", price: [{ id: "1", price: 100 }] }));
    let inFlight = 0, maxInFlight = 0;
    const paged = (async (url: string | URL) => {
      const u = new URL(String(url));
      if (u.pathname.endsWith("/price-lists")) return new Response(JSON.stringify(routes["/price-lists"]), { status: 200 });
      inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      const start = Number(u.searchParams.get("start")), limit = Number(u.searchParams.get("limit"));
      const data = items.slice(start, start + limit);
      return new Response(JSON.stringify(u.searchParams.get("metadata") ? { metadata: { total }, data } : data), { status: 200 });
    }) as typeof fetch;
    const src = new AlegraSource({ email: "e", token: "t", retailPriceListName: "General", wholesalePriceListName: "MAYORISTA", fetchImpl: paged, minIntervalMs: 0, pageConcurrency: 3 });
    const all = await src.fetchAll();
    expect(all.records.map((r) => r.sku)).toEqual(items.map((i) => i.reference));
    expect(maxInFlight).toBeGreaterThan(1);
  });

  it("exige credenciales por entorno", () => {
    expect(() => new AlegraSource({ email: "", token: "", retailPriceListName: "General", wholesalePriceListName: "MAYORISTA" })).toThrow(/ALEGRA_API/);
  });
});
