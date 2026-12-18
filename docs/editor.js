(() => {
  "use strict";

  const LANGS = { zh: "中文", en: "English", ko: "한국어", ja: "日本語" };
  const TAGS = { signature: "招牌 Signature", spicy: "辣 Spicy", veg: "蔬食 Vegetarian", share: "分享 For sharing", new: "新 New" };
  const PRESETS = {
    "海港紅 Harbor red": { primary: "#a3221b", background: "#fbf6ee", text: "#2b1d16", accent: "#d99a2b", font: "serif" },
    "海洋藍 Ocean blue": { primary: "#0f4c81", background: "#f3f7fb", text: "#14212e", accent: "#f2a541", font: "sans" },
    "夜市 Night market": { primary: "#1d1d1f", background: "#fff8e1", text: "#1d1d1f", accent: "#ffb300", font: "rounded" },
    "茶屋綠 Tea house": { primary: "#3d6b45", background: "#f5f3ea", text: "#22301f", accent: "#b5894a", font: "serif" },
    "咖啡 Café": { primary: "#6b4226", background: "#faf6f1", text: "#2e2118", accent: "#c98b5a", font: "sans" }
  };
  const DRAFT_KEY = "qrmenu:editor:draft";
  const $ = (s) => document.querySelector(s);
  const form = $("#form"), frame = $("#preview");
  const openItems = new Set();
  let data = null, previewLang = "en", previewReady = false, timer = null;

  // ---------- helpers ----------
  const uid = () => Math.random().toString(36).slice(2, 8);
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "class") el.className = v;
      else if (k === "value" || k === "checked") el[k] = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
    return el;
  }
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2200);
  }
  const tx = (o, l) => (o && (o[l] || o.zh || o.en || Object.values(o)[0])) || "";

  function blank() {
    return {
      id: "new-restaurant", demo: false, languages: ["zh", "en", "ko", "ja"], currency: "NT$",
      name: { zh: "新餐廳", en: "New Restaurant" }, theme: { ...PRESETS["海港紅 Harbor red"], logo: "", cover: "" },
      categories: [{ id: uid(), name: { zh: "招牌", en: "Signatures" }, items: [{ id: uid(), price: 100, name: { zh: "新菜色", en: "New dish" } }] }]
    };
  }
  // Remove empty strings and empty objects so the saved file stays clean.
  function prune(v) {
    if (Array.isArray(v)) return v.map(prune);
    if (v && typeof v === "object") {
      const out = {};
      for (const [k, x] of Object.entries(v)) {
        const p = prune(x);
        if (p === "" || p == null) continue;
        if (p && typeof p === "object" && !Array.isArray(p) && !Object.keys(p).length) continue;
        out[k] = p;
      }
      return out;
    }
    return v;
  }
  function readImage(file, max) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        resolve(c.toDataURL("image/jpeg", 0.78));
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  // ---------- saving + preview ----------
  function changed() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const json = JSON.stringify(prune(data));
      $("#info").textContent = `Menu file: ${Math.round(json.length / 1024)} KB · ${data.categories.reduce((n, c) => n + c.items.length, 0)} dishes`;
      try { localStorage.setItem(DRAFT_KEY, json); } catch { toast("Draft too big to auto-save. Download JSON to keep it."); }
      sendPreview();
    }, 150);
  }
  function sendPreview() {
    if (!previewReady) return;
    frame.contentWindow.postMessage({ type: "qrmenu", menu: prune(data), lang: previewLang }, location.origin);
  }
  window.addEventListener("message", (e) => {
    if (e.origin === location.origin && e.data && e.data.type === "qrmenu-ready") { previewReady = true; sendPreview(); }
  });
  function restructure() { render(); changed(); }

  function setData(d) {
    if (!d || !Array.isArray(d.categories)) { toast("Not a menu file"); return; }
    data = d;
    data.languages = data.languages && data.languages.length ? data.languages : ["zh", "en"];
    data.theme = data.theme || {};
    data.categories.forEach((c) => { c.id = c.id || uid(); c.items = c.items || []; c.items.forEach((i) => { i.id = i.id || uid(); }); });
    $("#slug").value = data.id || "";
    if (!data.languages.includes(previewLang)) previewLang = data.languages[1] || data.languages[0];
    openItems.clear();
    restructure();
  }

  // ---------- field builders ----------
  function text(obj, key, label, opts = {}) {
    const input = h("input", {
      type: opts.type || "text", value: obj[key] ?? "", placeholder: opts.placeholder || "", maxlength: opts.maxlength,
      oninput: (e) => {
        let v = e.target.value;
        if (opts.clean) { v = opts.clean(v); e.target.value = v; }
        if (v === "") delete obj[key]; else obj[key] = opts.type === "number" ? Number(v) : v;
        opts.after && opts.after(); changed();
      }
    });
    return h("label", { class: "f" }, h("span", null, label), input, opts.hint ? h("div", { class: "hint" }, opts.hint) : null);
  }
  function ml(obj, key, label, opts = {}) {
    const box = h("div", { class: "f ml" }, h("span", null, label));
    for (const l of data.languages) {
      const val = (obj[key] && obj[key][l]) || "";
      const onin = (e) => {
        obj[key] = obj[key] && typeof obj[key] === "object" ? obj[key] : {};
        if (e.target.value) obj[key][l] = e.target.value; else delete obj[key][l];
        opts.after && opts.after(); changed();
      };
      const field = opts.multiline
        ? h("textarea", { rows: 2, placeholder: LANGS[l] + "…", value: val, oninput: onin })
        : h("input", { type: "text", placeholder: LANGS[l] + "…", value: val, oninput: onin });
      box.append(h("div", { class: "row" }, h("b", null, l.toUpperCase()), field));
    }
    return box;
  }
  function image(obj, key, label, max) {
    const v = obj[key] || "";
    const isData = v.startsWith("data:");
    const file = h("input", { type: "file", accept: "image/*", hidden: true, onchange: async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { obj[key] = await readImage(f, max); restructure(); } catch { toast("Could not read that image"); }
    } });
    return h("div", { class: "f" }, h("span", null, label),
      h("div", { class: "img" },
        v ? h("img", { src: v, alt: "" }) : null,
        isData ? h("span", { class: "hint" }, "Uploaded photo") :
          h("input", { type: "text", placeholder: "Image link (https://…) or upload", value: v, oninput: (e) => { if (e.target.value) obj[key] = e.target.value.trim(); else delete obj[key]; changed(); } }),
        file,
        h("button", { class: "btn sm", type: "button", onclick: () => file.click() }, "Upload"),
        v ? h("button", { class: "btn sm danger", type: "button", onclick: () => { delete obj[key]; restructure(); } }, "Remove") : null));
  }
  function move(arr, i, d) {
    const j = i + d; if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]]; restructure();
  }

  // ---------- sections ----------
  function restaurantSection() {
    const base = data.languages[0];
    const langBox = h("div", { class: "f" }, h("span", null, "Languages (first = language staff read)"),
      h("div", { class: "checks" },
        h("label", null, "Staff language:", h("select", { onchange: (e) => { data.languages = [e.target.value, ...data.languages.filter((l) => l !== e.target.value)]; restructure(); } },
          Object.keys(LANGS).map((l) => h("option", { value: l, selected: l === base }, LANGS[l])))),
        Object.keys(LANGS).filter((l) => l !== base).map((l) => h("label", null,
          h("input", { type: "checkbox", checked: data.languages.includes(l), onchange: (e) => {
            data.languages = e.target.checked ? [...data.languages, l] : data.languages.filter((x) => x !== l);
            fillPreviewLangs(); restructure();
          } }), LANGS[l]))));
    const link = new URL("index.html?r=" + (data.id || ""), location.href).href;
    return h("fieldset", null, h("legend", null, "1 · Restaurant"),
      h("div", { class: "grid" },
        text(data, "id", "Menu id (used in the link)", { clean: (v) => v.toLowerCase().replace(/[^a-z0-9-]/g, "-"), hint: h("span", null, "Link: ", h("code", null, link)), after: () => { $("#slug").value = data.id || ""; } }),
        h("label", { class: "f" }, h("span", null, "Demo banner"), h("label", null, h("input", { type: "checkbox", checked: !!data.demo, onchange: (e) => { data.demo = e.target.checked; changed(); } }), " Show “demo · sample prices”")),
        langBox,
        ml(data, "name", "Restaurant name"),
        ml(data, "tagline", "Short tagline"),
        ml(data, "hours", "Opening hours"),
        ml(data, "address", "Address"),
        text(data, "phone", "Phone"),
        text(data, "mapUrl", "Google Maps link"),
        text(data, "currency", "Currency", { placeholder: "NT$" }),
        ml(data, "notice", "Notice at top (e.g. market price)", { multiline: true }),
        ml(data, "footer", "Footer text", { multiline: true })));
  }

  function themeSection() {
    const t = data.theme;
    const color = (key, label) => h("label", { class: "f" }, h("span", null, label),
      h("input", { type: "color", value: t[key] || "#000000", oninput: (e) => { t[key] = e.target.value; changed(); } }));
    return h("fieldset", null, h("legend", null, "2 · Look & feel"),
      h("div", { class: "presets" }, Object.entries(PRESETS).map(([name, p]) =>
        h("button", { class: "btn", type: "button", onclick: () => { Object.assign(t, p); restructure(); } },
          h("i", { style: `background:${p.primary}` }), h("i", { style: `background:${p.accent}` }), name))),
      h("div", { class: "grid" },
        h("div", { class: "colors" }, color("primary", "Main color"), color("accent", "Accent"), color("background", "Background"), color("text", "Text")),
        h("label", { class: "f" }, h("span", null, "Font style"),
          h("select", { onchange: (e) => { t.font = e.target.value; changed(); } },
            [["sans", "Clean (sans)"], ["serif", "Classic (serif)"], ["rounded", "Friendly (rounded)"]].map(([v, l]) => h("option", { value: v, selected: (t.font || "sans") === v }, l)))),
        image(t, "logo", "Logo (square)", 256),
        image(t, "cover", "Cover photo (top banner)", 1200)));
  }

  function itemView(cat, item, idx) {
    const base = data.languages[0];
    const summary = h("summary");
    const refresh = () => {
      const price = item.market ? "時價 Market" : item.sizes ? Object.entries(item.sizes).map(([s, p]) => `${s} ${p}`).join(" / ") : item.price != null ? `${data.currency || "NT$"}${item.price}` : "no price";
      summary.replaceChildren(...[
        h("span", { class: "g" }, item.photo ? h("img", { src: item.photo, alt: "" }) : (item.glyph || tx(item.name, base).slice(0, 1) || "?")),
        h("span", { class: "nm" }, tx(item.name, base) || "(no name)", " ", h("span", { class: "hint" }, tx(item.name, "en"))),
        item.soldOut ? h("span", { class: "so" }, "SOLD OUT") : null,
        h("span", { class: "pr" }, price)].filter(Boolean));
    };
    refresh();
    const mode = item.market ? "market" : item.sizes ? "sizes" : "fixed";
    const setMode = (m) => {
      delete item.market; delete item.price; delete item.sizes;
      if (m === "market") item.market = true;
      if (m === "sizes") item.sizes = { S: 100, L: 180 };
      if (m === "fixed") item.price = 100;
      restructure();
    };
    const priceBox = h("div", { class: "f" }, h("span", null, "Price"),
      h("div", { class: "checks" }, [["fixed", "One price"], ["sizes", "Sizes S/M/L"], ["market", "時價 Market price"]].map(([m, l]) =>
        h("label", null, h("input", { type: "radio", name: "pm-" + item.id, checked: mode === m, onchange: () => setMode(m) }), l))),
      mode === "fixed" ? text(item, "price", "", { type: "number", after: refresh }) : null,
      mode === "sizes" ? h("div", { class: "checks" }, ["S", "M", "L"].map((s) =>
        h("label", null, s, h("input", { type: "number", style: "width:90px", value: item.sizes[s] ?? "", placeholder: "—", oninput: (e) => {
          if (e.target.value === "") delete item.sizes[s]; else item.sizes[s] = Number(e.target.value);
          refresh(); changed();
        } })))) : null);

    const det = h("details", { class: "item", open: openItems.has(item.id), ontoggle: () => (det.open ? openItems.add(item.id) : openItems.delete(item.id)) },
      summary,
      h("div", { class: "itembody" },
        h("div", { class: "grid" },
          ml(item, "name", "Dish name", { after: refresh }),
          ml(item, "desc", "Description", { multiline: true })),
        h("div", { class: "grid" },
          priceBox,
          h("div", { class: "f" }, h("span", null, "Labels"), h("div", { class: "checks" }, Object.entries(TAGS).map(([k, l]) =>
            h("label", null, h("input", { type: "checkbox", checked: (item.tags || []).includes(k), onchange: (e) => {
              item.tags = e.target.checked ? [...(item.tags || []), k] : (item.tags || []).filter((x) => x !== k);
              if (!item.tags.length) delete item.tags;
              changed();
            } }), l)))),
          h("label", { class: "f" }, h("span", null, "Availability"), h("label", null,
            h("input", { type: "checkbox", checked: !!item.soldOut, onchange: (e) => { if (e.target.checked) item.soldOut = true; else delete item.soldOut; refresh(); changed(); } }), " Sold out today")),
          text(item, "glyph", "Icon letter (when no photo)", { maxlength: 2, after: refresh, placeholder: tx(item.name, base).slice(0, 1) })),
        image(item, "photo", "Dish photo", 520),
        h("div", { class: "tools" },
          h("button", { class: "btn sm", type: "button", onclick: () => move(cat.items, idx, -1) }, "▲ Up"),
          h("button", { class: "btn sm", type: "button", onclick: () => move(cat.items, idx, 1) }, "▼ Down"),
          h("button", { class: "btn sm", type: "button", onclick: () => { const copy = JSON.parse(JSON.stringify(item)); copy.id = uid(); cat.items.splice(idx + 1, 0, copy); openItems.add(copy.id); restructure(); } }, "Duplicate"),
          h("button", { class: "btn sm danger", type: "button", onclick: () => { if (confirm("Delete this dish?")) { cat.items.splice(idx, 1); restructure(); } } }, "Delete"))));
    return det;
  }

  function menuSection() {
    const base = data.languages[0];
    return h("fieldset", null, h("legend", null, h("span", { class: "grow" }, "3 · Menu"),
      h("button", { class: "btn sm", type: "button", onclick: () => { data.categories.forEach((c) => c.items.forEach((i) => openItems.delete(i.id))); render(); } }, "Collapse all")),
      data.categories.map((cat, ci) => h("div", { class: "cat" },
        h("div", { class: "head" },
          h("strong", null, tx(cat.name, base) || "(category)"),
          h("button", { class: "btn sm", type: "button", onclick: () => move(data.categories, ci, -1) }, "▲"),
          h("button", { class: "btn sm", type: "button", onclick: () => move(data.categories, ci, 1) }, "▼"),
          h("button", { class: "btn sm danger", type: "button", onclick: () => { if (confirm("Delete this category and all its dishes?")) { data.categories.splice(ci, 1); restructure(); } } }, "Delete")),
        ml(cat, "name", "Category name"),
        cat.items.map((item, ii) => itemView(cat, item, ii)),
        h("button", { class: "btn add", type: "button", onclick: () => { const it = { id: uid(), price: 100, name: {} }; cat.items.push(it); openItems.add(it.id); restructure(); } }, "+ Add dish"))),
      h("p", null, h("button", { class: "btn add", type: "button", onclick: () => { data.categories.push({ id: uid(), name: {}, items: [] }); restructure(); } }, "+ Add category")));
  }

  function render() {
    const y = window.scrollY;
    form.replaceChildren(restaurantSection(), themeSection(), menuSection());
    window.scrollTo(0, y);
  }

  function fillPreviewLangs() {
    const sel = $("#plang");
    sel.replaceChildren(...data.languages.map((l) => h("option", { value: l, selected: l === previewLang }, "Preview: " + LANGS[l])));
  }

  // ---------- toolbar ----------
  async function loadFromSite(id) {
    id = (id || "").trim().toLowerCase();
    if (!id) return;
    try {
      const r = await fetch("menus/" + encodeURIComponent(id) + ".json", { cache: "no-cache" });
      if (!r.ok) throw new Error();
      setData(await r.json()); fillPreviewLangs(); toast("Loaded " + id);
    } catch { toast("No published menu called “" + id + "”"); }
  }
  $("#load").onclick = () => loadFromSite($("#slug").value);
  $("#slug").onkeydown = (e) => { if (e.key === "Enter") loadFromSite(e.target.value); };
  $("#openfile").onclick = () => $("#file").click();
  $("#file").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { setData(JSON.parse(await f.text())); fillPreviewLangs(); toast("Opened " + f.name); } catch { toast("That file is not valid JSON"); }
    e.target.value = "";
  };
  $("#new").onclick = () => { if (confirm("Start a new empty menu? (Download the current one first if you need it.)")) { setData(blank()); fillPreviewLangs(); } };
  $("#download").onclick = () => {
    const blob = new Blob([JSON.stringify(prune(data), null, 2) + "\n"], { type: "application/json" });
    const a = h("a", { href: URL.createObjectURL(blob), download: (data.id || "menu") + ".json" });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("Saved " + (data.id || "menu") + ".json. Put it in the menus folder and publish.");
  };
  $("#qr").onclick = () => window.open("qr.html?r=" + encodeURIComponent(data.id || ""), "_blank");
  $("#plang").onchange = (e) => { previewLang = e.target.value; sendPreview(); };

  // ---------- start ----------
  const params = new URLSearchParams(location.search);
  let draft = null;
  try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch {}
  if (params.get("r")) loadFromSite(params.get("r"));
  else if (draft) { setData(draft); fillPreviewLangs(); }
  else loadFromSite("hongmaogang");
})();
