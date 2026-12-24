import "server-only";
import account from "@/legacy/templates/account.json";
import cart from "@/legacy/templates/cart.json";
import category from "@/legacy/templates/category.json";
import checkout from "@/legacy/templates/checkout.json";
import contacto from "@/legacy/templates/contacto.json";
import faq from "@/legacy/templates/faq.json";
import home from "@/legacy/templates/home.json";
import notFound from "@/legacy/templates/not_found.json";
import product from "@/legacy/templates/product.json";
import search from "@/legacy/templates/search.json";
import shellJson from "@/legacy/templates/shell.json";
import shop from "@/legacy/templates/shop.json";

/** Plantillas generadas por scripts/build-legacy-templates.mjs a partir del sitio WordPress. */
export interface LegacyTemplate {
  name: string;
  title: string;
  bodyClass: string;
  styles: Array<{ href: string; media: string }>;
  scripts: string[];
  inlineScripts: Array<{ code: string; after: string | null }>;
  before: string;
  main: string;
  after: string;
  loginForm?: string;
  empty?: string;
}

const T = { account, cart, category, checkout, contacto, faq, home, not_found: notFound, product, search, shop } as Record<string, LegacyTemplate>;
export type TemplateName = "account" | "cart" | "category" | "checkout" | "contacto" | "faq" | "home" | "not_found" | "product" | "search" | "shop";

export const shell = shellJson as { header: string; footer: string; searchPopup: string };

export function template(name: TemplateName): LegacyTemplate {
  return T[name]!;
}

/** Completa los marcadores <!--fz:x--> (los no provistos quedan vacíos). */
export function fill(html: string, values: Record<string, string>) {
  return html.replace(/<!--fz:([a-z0-9:-]+)-->/g, (_, k: string) => values[k] ?? "");
}

/**
 * Textos de la plantilla del tema que quedaron en inglés en WordPress (login, 404, mini-carrito).
 * Se traducen al armar la página para que sobrevivan a una regeneración de las plantillas.
 */
const BENEFITS = `<ul class="fz-benefits" aria-label="Beneficios">${[
  "5% OFF en efectivo retirando por el local",
  "Envío en el día en CABA y alrededores pagando antes de las 11:30 (lunes a viernes)",
  "Envíos a todo el país por Correo Argentino",
  "Precio mayorista desde 10 perfumes árabes",
].map((t) => `<li>${t}</li>`).join("")}</ul>`;

const COPY: Array<[string, string]> = [
  ['<label for="login-tab">Sign In</label>', '<label for="login-tab">Ingresar</label>'],
  ['value="Sign In">Sign In<i', 'value="Sign In">Ingresar<i'],
  [">Create Account<i", ">Crear cuenta<i"],
  ["<h4>Create Account</h4>", "<h4>Crear cuenta</h4>"],
  ["<h4>Welcome Back</h4>", "<h4>¡Hola de nuevo!</h4>"],
  ["<h5>Please sign in to access your full account</h5>", "<h5>Ingresá para ver tus pedidos y datos de tu cuenta</h5>"],
  ["Oops, It Looks like you’ve wandered into the wrong field.", "No encontramos esta página"],
  ["Sorry! We can’t find the content you’re looking for.\nTry to search again or go back to", "Puede que el enlace haya cambiado o que el producto ya no esté disponible.\nProbá buscarlo o volvé a la"],
  ['<a href="/">Home Page</a>', '<a href="/">página de inicio</a>'],
  ['<span class="font-h4 label">Cart</span>', '<span class="font-h4 label">Carrito</span>'],
  // Texto del botón "volver arriba" del tema (oculto por su CSS; sin ese CSS se veía un "top" suelto bajo el footer)
  ['<div id="scroll-to-top-text">top</div>', '<div id="scroll-to-top-text" class="screen-reader-text">Volver arriba</div>'],
  // Barra superior: un solo aviso -> beneficios rotativos (patrón de Juleriaque/Rouge). Textos según las FAQ.
  ["5% DESCUENTO PAGANDO EN EFECTIVO RETIRANDO POR EL LOCAL\t", BENEFITS + "\t"],
];

export function localize(html: string) {
  let out = html;
  for (const [a, b] of COPY) out = out.split(a).join(b);
  return out;
}
