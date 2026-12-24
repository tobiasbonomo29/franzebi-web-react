/*
 * Franzebi — comportamiento de tienda sobre el markup heredado de WooCommerce/Elementor.
 * Reemplaza lo que hacían los scripts de Woo (add-to-cart AJAX, cart fragments, carrito, cuenta)
 * hablando con la API propia. Precios, stock y reglas se calculan SIEMPRE en el servidor.
 */
(function () {
  "use strict";
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function api(url, body) {
    return fetch(url, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
      cache: "no-store",
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { j.__ok = r.ok; return j; });
    });
  }

  /* ---------- Mini-carrito del header (equivalente a los "cart fragments" de Woo) ---------- */
  function applyFragments(f) {
    if (!f || f.count == null) return;
    $$(".elementor-button-icon-qty").forEach(function (el) { el.textContent = String(f.count); el.setAttribute("data-counter", String(f.count)); });
    $$(".elementor-menu-cart__toggle_button .elementor-button-text").forEach(function (el) { el.innerHTML = f.subtotal; });
    $$(".vamtam-elementor-menu-cart__header .item-count").forEach(function (el) { el.textContent = "(" + f.count + ")"; });
    $$(".widget_shopping_cart_content").forEach(function (el) { el.innerHTML = f.miniCart; });
    document.body.classList.toggle("vamtam-wc-cart-empty", f.count === 0);
    $$(".elementor-menu-cart__wrapper .elementor-menu-cart__toggle_wrapper").forEach(function (el) { el.classList.toggle("elementor-menu-cart--empty-indicator-hide", f.count === 0); });
  }
  // Cada modificación invalida lecturas en vuelo (evita que un GET viejo pise el contador tras un POST)
  var cartGen = 0;
  function refreshCart() {
    var g = cartGen;
    return api("/api/cart/fragments/").then(function (f) { if (g === cartGen) applyFragments(f); });
  }

  function notice(text, kind) {
    var wrap = document.querySelector(".woocommerce-notices-wrapper") || document.getElementById("main");
    if (!wrap) { if (text) window.alert(text); return; }
    var div = document.createElement("div");
    div.className = kind === "error" ? "woocommerce-error" : "woocommerce-message";
    div.setAttribute("role", "alert");
    div.textContent = text;
    wrap.prepend(div);
    setTimeout(function () { div.remove(); }, 8000);
  }

  function addToCart(sku, qty, button) {
    cartGen++;
    if (button) { button.classList.remove("added"); button.classList.add("loading"); }
    return api("/api/cart/fragments/", { action: "add", sku: sku, quantity: qty }).then(function (j) {
      if (button) button.classList.remove("loading");
      if (!j.__ok) { notice(j.error || "No pudimos agregar el producto.", "error"); return; }
      applyFragments(j);
      if (j.notice) notice(j.notice, "error");
      if (button) {
        button.classList.add("added");
        if (!button.parentNode.querySelector(".added_to_cart")) {
          var a = document.createElement("a");
          a.href = "/carrito/";
          a.className = "added_to_cart wc-forward";
          a.title = "Ver carrito";
          a.textContent = "Ver carrito";
          button.insertAdjacentElement("afterend", a);
        }
      }
    });
  }

  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!(t instanceof Element)) return;

    // Botón "Añadir al carrito" de las grillas
    var btn = t.closest("a.add_to_cart_button[data-product_sku]");
    if (btn) {
      e.preventDefault();
      var li = btn.closest("li.product");
      var input = li && li.querySelector(".custom-quantity-wrapper .qty-input");
      var qty = Math.max(1, parseInt((input && input.value) || btn.getAttribute("data-quantity") || "1", 10) || 1);
      addToCart(btn.getAttribute("data-product_sku"), qty, btn);
      return;
    }

    // Selector de cantidad (+ / –) del snippet del sitio
    var q = t.closest(".quantity-selector .qty-btn");
    if (q) {
      e.preventDefault();
      var inp = q.parentNode.querySelector(".qty-input");
      var max = parseInt(inp.getAttribute("max") || "999", 10);
      var v = parseInt(inp.value || "1", 10) || 1;
      v = q.classList.contains("plus") ? Math.min(max, v + 1) : Math.max(1, v - 1);
      inp.value = String(v);
      var b = q.closest("li.product") && q.closest("li.product").querySelector(".add_to_cart_button");
      if (b) b.setAttribute("data-quantity", String(v));
      return;
    }

    // Quitar del mini-carrito
    var rm = t.closest(".remove_from_cart_button[data-product_sku]");
    if (rm) {
      e.preventDefault();
      cartGen++;
      api("/api/cart/fragments/", { action: "set", sku: rm.getAttribute("data-product_sku"), quantity: 0 }).then(function (j) {
        applyFragments(j);
        if (document.body.classList.contains("woocommerce-cart")) location.reload();
      });
      return;
    }

    // Quitar en /carrito/
    var rc = t.closest("form[data-fz-cart-form] a.remove[data-product_sku]");
    if (rc) {
      e.preventDefault();
      api("/api/cart/fragments/", { action: "set", sku: rc.getAttribute("data-product_sku"), quantity: 0 }).then(function () { location.reload(); });
      return;
    }

    // Toggle "Rango de precios"
    var head = t.closest("[data-fz-price-filter] .bapf_head");
    if (head) {
      var box = head.parentNode;
      var body = box.querySelector(".bapf_body");
      var open = body.style.display === "none";
      body.style.display = open ? "" : "none";
      box.classList.toggle("bapf_ocolaps", !open);
      var ico = head.querySelector(".bapf_colaps_smb");
      if (ico) { ico.classList.toggle("fa-chevron-down", !open); ico.classList.toggle("fa-chevron-up", open); }
      return;
    }

    // Menú "Ordenar" del archivo
    var ord = t.closest(".woocommerce-ordering__button");
    if (ord) {
      ord.parentNode.classList.toggle("active");
      return;
    }
  });

  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t instanceof HTMLInputElement && t.classList.contains("qty-input")) {
      var b = t.closest("li.product") && t.closest("li.product").querySelector(".add_to_cart_button");
      if (b) b.setAttribute("data-quantity", t.value);
    }
  });

  document.addEventListener("submit", function (e) {
    var f = e.target;
    if (!(f instanceof HTMLFormElement)) return;

    // Ficha de producto
    if (f.hasAttribute("data-fz-add-form")) {
      e.preventDefault();
      var qty = parseInt((f.querySelector("input.qty") || {}).value || "1", 10) || 1;
      addToCart(f.getAttribute("data-sku"), qty, f.querySelector(".single_add_to_cart_button"));
      return;
    }

    // /carrito/ "Actualizar carrito"
    if (f.hasAttribute("data-fz-cart-form")) {
      e.preventDefault();
      var jobs = $$("input.qty[data-sku]", f).map(function (i) {
        return api("/api/cart/fragments/", { action: "set", sku: i.getAttribute("data-sku"), quantity: Math.max(0, parseInt(i.value || "0", 10) || 0) });
      });
      Promise.all(jobs).then(function () { location.reload(); });
      return;
    }

    // Contacto (form de Elementor)
    if (f.hasAttribute("data-fz-contact")) {
      e.preventDefault();
      var g = function (n) { var el = f.querySelector('[name="form_fields[' + n + ']"]'); return el ? el.value : ""; };
      var btn = f.querySelector('button[type="submit"]');
      if (btn) btn.classList.add("elementor-form-waiting");
      $$(".elementor-message", f).forEach(function (m) { m.remove(); });
      api("/api/contacto/", { name: g("name"), email: g("email"), message: g("message"), honeypot: g("field_193af41") || undefined }).then(function (j) {
        if (btn) btn.classList.remove("elementor-form-waiting");
        var m = document.createElement("div");
        m.className = "elementor-message " + (j.success ? "elementor-message-success" : "elementor-message-danger");
        m.setAttribute("role", "alert");
        m.textContent = j.message || (j.success ? "El formulario se envió correctamente." : "Ha ocurrido un error.");
        f.appendChild(m);
        if (j.success) f.reset();
      });
      return;
    }

    // Mi cuenta: login / registro / olvidé mi contraseña
    var mode = f.classList.contains("woocommerce-form-login") ? "login" : f.classList.contains("woocommerce-form-register") ? "register" : f.classList.contains("lost_reset_password") ? "lost-password" : null;
    if (mode) {
      e.preventDefault();
      var data = {};
      $$("input", f).forEach(function (i) { if (i.name && i.type !== "checkbox") data[i.name] = i.value; });
      var sb = f.querySelector('button[type="submit"]');
      if (sb) sb.disabled = true;
      api("/api/auth/" + mode + "/", data).then(function (j) {
        if (sb) sb.disabled = false;
        if (j.__ok && j.redirect) { location.href = j.redirect; return; }
        notice(j.message || (j.__ok ? "Listo." : "No pudimos completar la operación."), j.__ok ? "message" : "error");
        if (j.__ok) f.reset();
      });
    }
  });

  // El tema VamTam intercepta el click de "Añadir al carrito" de la ficha (AJAX a wc-ajax, que no existe).
  // Con esta clase el tema lo omite y el submit lo maneja este script (data-fz-add-form).
  $$(".elementor-widget-woocommerce-product-add-to-cart").forEach(function (w) { w.classList.add("vamtam-has-disable-theme-ajax-atc"); });

  // Ficha en móvil: cuando el formulario de compra queda por encima de la pantalla, se fija abajo
  // (body.fz-cta-fixed, estilos en fz-theme.css). El contenedor reserva su alto para que nada salte.
  (function () {
    var form = document.querySelector("body.single-product form.cart[data-fz-add-form]");
    if (!form || !("IntersectionObserver" in window) || !window.matchMedia) return;
    var mq = window.matchMedia("(max-width: 767px)");
    var holder = form.parentElement;
    var io = new IntersectionObserver(function (entries) {
      var en = entries[0];
      var fix = mq.matches && !en.isIntersecting && en.boundingClientRect.top < 0;
      if (fix === document.body.classList.contains("fz-cta-fixed")) return;
      if (fix) holder.style.minHeight = holder.offsetHeight + "px";
      else holder.style.removeProperty("min-height");
      document.body.classList.toggle("fz-cta-fixed", fix);
    });
    io.observe(holder);
  })();

  // Fondos de contenedores de Elementor: WP agregaba .e-lazyloaded con un observer inline que no se migró,
  // y sin esa clase el CSS heredado oculta los background-image (p.ej. "Categorías Destacadas").
  (function () {
    var cons = $$(".e-con.e-parent:not(.e-lazyloaded)");
    if (!("IntersectionObserver" in window)) { cons.forEach(function (c) { c.classList.add("e-lazyloaded"); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("e-lazyloaded"); io.unobserve(en.target); } });
    }, { rootMargin: "200px 0px" });
    cons.forEach(function (c) { io.observe(c); });
  })();

  // Foto que no carga (p.ej. origen de medios caído): placeholder propio en vez del ícono roto del navegador
  function imgFallback(img) {
    if (img.dataset.fzFallback) return;
    img.dataset.fzFallback = "1";
    img.removeAttribute("srcset");
    img.src = "/placeholder-producto.svg";
  }
  $$("li.product img, .woocommerce-product-gallery img, .woocommerce-cart-form img, .elementor-menu-cart__product-image img").forEach(function (img) {
    if (img.complete && img.naturalWidth === 0 && img.currentSrc) imgFallback(img);
    else img.addEventListener("error", function () { imgFallback(img); }, { once: true });
  });

  // Aparición suave al hacer scroll (tarjetas y bloques del contenido). Respeta prefers-reduced-motion
  // y sólo oculta lo que todavía no se ve: sin JS o sin IntersectionObserver todo queda visible.
  (function () {
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !("IntersectionObserver" in window)) return;
    var targets = [];
    $$("#main ul.products").forEach(function (ul) {
      // Las grillas con scroll horizontal (home) aparecen como bloque; las demás, tarjeta por tarjeta
      if (getComputedStyle(ul).overflowX !== "visible") targets.push(ul);
      else $$(":scope > li.product", ul).forEach(function (li, i) { li.style.setProperty("--fzt-delay", (i % 5) * 60 + "ms"); targets.push(li); });
    });
    $$("#main .elementor-widget-heading, #main .elementor-widget-icon-box, #main .elementor-toggle-item, #main .elementor-widget-n-carousel").forEach(function (el) { targets.push(el); });
    var vh = window.innerHeight;
    targets = targets.filter(function (el) { return el.getBoundingClientRect().top > vh; });
    if (!targets.length) return;
    document.documentElement.classList.add("fz-motion");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target;
        el.classList.add("is-in");
        io.unobserve(el);
        // Terminada la entrada se limpian las clases para que no interfieran con el hover
        setTimeout(function () { el.classList.remove("fz-reveal", "is-in"); el.style.removeProperty("--fzt-delay"); }, 900);
      });
    }, { rootMargin: "0px 0px -5% 0px", threshold: 0.01 });
    targets.forEach(function (el) { el.classList.add("fz-reveal"); io.observe(el); });
    // Respaldo: con un scroll muy rápido (tecla Fin, anclas) el observer puede no ver pasar un bloque;
    // todo lo que ya quedó por encima del borde inferior se muestra igual.
    var pending = targets.slice();
    var ticking = false;
    window.addEventListener("scroll", function () {
      if (ticking || !pending.length) return;
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        var h = window.innerHeight;
        pending = pending.filter(function (el) {
          if (el.classList.contains("is-in") || !el.classList.contains("fz-reveal")) return false;
          if (el.getBoundingClientRect().top < h) { el.classList.add("is-in"); io.unobserve(el); setTimeout(function () { el.classList.remove("fz-reveal", "is-in"); el.style.removeProperty("--fzt-delay"); }, 900); return false; }
          return true;
        });
      });
    }, { passive: true });
  })();

  // Buscador: siempre busca productos (misma URL que WP: /?s=term&post_type=product)
  $$("form.dgwt-wcas-search-form").forEach(function (f) { f.setAttribute("action", "/"); });

  // Botón "mostrar contraseña" (lo agregaba woocommerce.js)
  $$(".woocommerce form .woocommerce-Input[type=password], .woocommerce form input[type=password]").forEach(function (inp) {
    if (inp.parentNode.classList.contains("password-input")) return;
    var wrap = document.createElement("span");
    wrap.className = "password-input";
    inp.parentNode.insertBefore(wrap, inp);
    wrap.appendChild(inp);
    var b = document.createElement("button");
    b.type = "button";
    b.className = "show-password-input";
    b.setAttribute("aria-label", "Mostrar contraseña");
    b.addEventListener("click", function () {
      var show = inp.type === "password";
      inp.type = show ? "text" : "password";
      b.classList.toggle("display-password", show);
      b.setAttribute("aria-label", show ? "Ocultar contraseña" : "Mostrar contraseña");
    });
    wrap.appendChild(b);
  });

  // Ítem activo del menú (WP lo marcaba server-side con current-menu-item)
  var slash = function (s) { return s.charAt(s.length - 1) === "/" ? s : s + "/"; };
  var here = slash(location.pathname);
  $$(".elementor-nav-menu a").forEach(function (a) {
    if (slash(a.getAttribute("href") || "") === here) {
      a.classList.add("elementor-item-active");
      if (a.parentNode) a.parentNode.classList.add("current-menu-item");
    }
  });

  refreshCart();
})();
