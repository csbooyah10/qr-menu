(() => {
  "use strict";

  // Text for the app's own buttons and labels. Menu content lives in menus/<id>.json.
  const UI = {
    zh: { market: "時價", ask: "請洽服務人員", myList: "我的點菜單", showStaff: "請出示此畫面給服務人員", staffSay: "我要點這些：", est: "預估金額", plusMarket: "另加時價品項", requests: "特殊需求", clear: "清除", done: "繼續點菜", empty: "還沒有選菜。點「＋」加入。", soldOut: "售完", demo: "示範菜單．價格僅供參考", call: "電話", map: "地圖", tags: { signature: "招牌", spicy: "辣", veg: "蔬食", share: "適合分享", new: "新菜" }, sizes: { S: "小", M: "中", L: "大" } },
    en: { market: "Market price", ask: "Ask staff", myList: "My order list", showStaff: "Show this screen to staff", staffSay: "I'd like to order:", est: "Estimated total", plusMarket: "plus market-price items", requests: "Special requests", clear: "Clear", done: "Keep browsing", empty: "Nothing yet. Tap ＋ to add dishes.", soldOut: "Sold out", demo: "Demo menu · sample prices", call: "Call", map: "Map", tags: { signature: "Signature", spicy: "Spicy", veg: "Vegetarian", share: "For sharing", new: "New" }, sizes: { S: "Small", M: "Medium", L: "Large" } },
    ko: { market: "시가", ask: "직원에게 문의", myList: "내 주문 목록", showStaff: "이 화면을 직원에게 보여주세요", staffSay: "이것으로 주문할게요:", est: "예상 금액", plusMarket: "시가 메뉴 별도", requests: "요청 사항", clear: "비우기", done: "계속 보기", empty: "아직 없어요. ＋를 눌러 추가하세요.", soldOut: "품절", demo: "데모 메뉴 · 샘플 가격", call: "전화", map: "지도", tags: { signature: "대표 메뉴", spicy: "매운맛", veg: "채식", share: "나눠 먹기 좋음", new: "신메뉴" }, sizes: { S: "소", M: "중", L: "대" } },
    ja: { market: "時価", ask: "スタッフにお尋ねください", myList: "注文リスト", showStaff: "この画面をスタッフに見せてください", staffSay: "これを注文します：", est: "合計（目安）", plusMarket: "時価の品は別途", requests: "ご要望", clear: "クリア", done: "メニューに戻る", empty: "まだありません。＋で追加できます。", soldOut: "売り切れ", demo: "デモメニュー・参考価格", call: "電話", map: "地図", tags: { signature: "看板", spicy: "辛い", veg: "ベジ", share: "シェア向き", new: "新作" }, sizes: { S: "小", M: "中", L: "大" } }
  };
  const LANG_LABEL = { zh: "中文", en: "EN", ko: "한국어", ja: "日本語" };
  const HTML_LANG = { zh: "zh-Hant", en: "en", ko: "ko", ja: "ja" };
  const SIZE_ORDER = ["S", "M", "L"];
  const DEFAULT_REQUESTS = [
    { zh: "不要辣", en: "Not spicy", ko: "안 맵게 해주세요", ja: "辛くしないでください" },
    { zh: "不要香菜", en: "No cilantro", ko: "고수 빼주세요", ja: "パクチー抜きで" },
    { zh: "不要加味精", en: "No MSG", ko: "MSG 빼주세요", ja: "化学調味料なしで" },
    { zh: "我對花生過敏", en: "I'm allergic to peanuts", ko: "땅콩 알레르기가 있어요", ja: "ピーナッツアレルギーがあります" },
    { zh: "我對甲殼類過敏", en: "I'm allergic to shellfish", ko: "갑각류 알레르기가 있어요", ja: "甲殻類アレルギーがあります" },
    { zh: "請給我們分菜的小碗", en: "Small bowls for sharing, please", ko: "앞접시 주세요", ja: "取り分け用の小皿をください" },
    { zh: "請幫我結帳", en: "The bill, please", ko: "계산해 주세요", ja: "お会計をお願いします" }
  ];

  const params = new URLSearchParams(location.search);
  const slug = (params.get("r") || "hongmaogang").replace(/[^a-z0-9_-]/gi, "");
  const preview = params.has("preview");
  const app = document.getElementById("app");

  let menu = null, lang = "en", base = "zh";
  let order = {};          // "itemId|size" -> qty
  let reqs = [];           // indexes into the request list
  let sheetOpen = false;
  let observer = null;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tx = (v, l = lang) => {
    if (v == null) return "";
    if (typeof v !== "object") return String(v);
    return v[l] || v.en || v[base] || Object.values(v).find(Boolean) || "";
  };
  const ui = (key, l = lang) => (UI[l] || UI.en)[key];
  const safeUrl = (u) => (typeof u === "string" && /^(https?:\/\/|data:image\/(png|jpe?g|webp|gif);base64,|[\w\-./]+$)/i.test(u.trim()) ? u.trim() : "");
  const money = (n) => (menu.currency || "NT$") + Number(n).toLocaleString("en-US");
  const storeKey = () => "qrmenu:order:" + (menu.id || slug);

  function allItems() {
    return (menu.categories || []).flatMap((c) => c.items || []);
  }
  function findItem(id) {
    return allItems().find((i) => i.id === id);
  }
  function linePrice(item, size) {
    if (item.market) return null;
    if (size && item.sizes) return item.sizes[size] ?? null;
    return item.price ?? null;
  }
  function requestsList() {
    return Array.isArray(menu.requests) && menu.requests.length ? menu.requests : DEFAULT_REQUESTS;
  }

  // ---------- state ----------
  function loadOrder() {
    try {
      const s = JSON.parse(sessionStorage.getItem(storeKey()) || "{}");
      order = s.order || {};
      reqs = s.reqs || [];
    } catch { order = {}; reqs = []; }
    // Drop lines whose dish no longer exists.
    for (const k of Object.keys(order)) if (!findItem(k.split("|")[0])) delete order[k];
  }
  function saveOrder() {
    try { sessionStorage.setItem(storeKey(), JSON.stringify({ order, reqs })); } catch {}
  }
  function pickLang() {
    const langs = menu.languages && menu.languages.length ? menu.languages : ["zh", "en"];
    base = langs[0];
    const saved = localStorage.getItem("qrmenu:lang");
    if (saved && langs.includes(saved)) return saved;
    for (const nav of navigator.languages || [navigator.language || ""]) {
      const code = nav.toLowerCase().slice(0, 2);
      if (langs.includes(code)) return code;
    }
    return langs.includes("en") ? "en" : base;
  }

  // ---------- rendering ----------
  function applyTheme() {
    const t = menu.theme || {};
    const r = document.documentElement.style;
    if (t.primary) r.setProperty("--primary", t.primary);
    if (t.background) r.setProperty("--bg", t.background);
    if (t.text) r.setProperty("--text", t.text);
    if (t.accent) r.setProperty("--accent", t.accent);
    if (t.card) r.setProperty("--card", t.card);
    document.body.className = t.font ? "font-" + t.font : "";
    document.documentElement.lang = HTML_LANG[lang] || lang;
    document.title = tx(menu.name) + " · Menu";
  }

  function renderBuy(item) {
    if (item.soldOut) {
      return `<span class="soldout">${esc(ui("soldOut"))}</span>`;
    }
    if (item.sizes && !item.market) {
      const btns = SIZE_ORDER.filter((s) => item.sizes[s] != null).map((s) => {
        const k = item.id + "|" + s, q = order[k] || 0, label = ui("sizes")[s];
        return q
          ? `<span class="stepper"><button data-act="dec" data-k="${esc(k)}" aria-label="−">−</button><span>${esc(label)} ×${q}</span><button data-act="inc" data-k="${esc(k)}" aria-label="+">+</button></span>`
          : `<button class="add" data-act="inc" data-k="${esc(k)}">${esc(label)} ${esc(money(item.sizes[s]))} ＋</button>`;
      }).join("");
      return `<div class="sizes">${btns}</div>`;
    }
    const k = item.id + "|", q = order[k] || 0;
    const price = item.market
      ? `<span class="price market">${esc(ui("market"))}</span>`
      : item.price != null ? `<span class="price">${esc(money(item.price))}</span>` : "<span></span>";
    const ctrl = q
      ? `<span class="stepper"><button data-act="dec" data-k="${esc(k)}" aria-label="−">−</button><span>${q}</span><button data-act="inc" data-k="${esc(k)}" aria-label="+">+</button></span>`
      : `<button class="add" data-act="inc" data-k="${esc(k)}" aria-label="add">＋</button>`;
    return price + ctrl;
  }

  function renderItem(item) {
    const photo = safeUrl(item.photo);
    const thumb = photo
      ? `<img src="${esc(photo)}" alt="" loading="lazy">`
      : `<span class="glyph" aria-hidden="true">${esc(item.glyph || tx(item.name, base).slice(0, 1))}</span>`;
    const tags = (item.tags || []).map((t) => `<span class="tag ${esc(t)}">${esc(ui("tags")[t] || t)}</span>`).join("");
    const orig = lang !== base ? `<div class="zh" lang="${esc(HTML_LANG[base] || base)}">${esc(tx(item.name, base))}</div>` : "";
    const desc = tx(item.desc);
    return `<article class="item${item.soldOut ? " out" : ""}" id="item-${esc(item.id)}">
      <div class="thumb">${thumb}</div>
      <div class="body">
        <h3>${esc(tx(item.name))}</h3>${orig}
        ${desc ? `<p class="desc">${esc(desc)}</p>` : ""}
        ${tags ? `<div class="tags">${tags}</div>` : ""}
        <div class="buy" id="buy-${esc(item.id)}">${renderBuy(item)}</div>
      </div>
    </article>`;
  }

  function render() {
    applyTheme();
    const t = menu.theme || {};
    const langs = menu.languages || ["zh", "en"];
    const cover = safeUrl(t.cover), logo = safeUrl(t.logo);
    const cats = (menu.categories || []).filter((c) => (c.items || []).length);
    const tel = (menu.phone || "").replace(/[^\d+]/g, "");
    const mapUrl = safeUrl(menu.mapUrl);

    app.className = "";
    app.innerHTML = `
      ${menu.demo ? `<div class="demo">${esc(ui("demo"))}</div>` : ""}
      <div class="wrap">
        <header class="hero${cover ? " has-cover" : ""}" ${cover ? `style="background-image:url('${esc(cover)}')"` : ""}>
          <div class="topbar">
            ${logo ? `<img class="logo" src="${esc(logo)}" alt="">` : "<span></span>"}
            ${langs.length > 1 ? `<nav class="langs" aria-label="Language">${langs.map((l) => `<button data-act="lang" data-l="${esc(l)}" aria-pressed="${l === lang}">${esc(LANG_LABEL[l] || l)}</button>`).join("")}</nav>` : ""}
          </div>
          <h1>${esc(tx(menu.name))}</h1>
          ${lang !== base ? `<div class="orig">${esc(tx(menu.name, base))}</div>` : ""}
          ${tx(menu.tagline) ? `<p class="tagline">${esc(tx(menu.tagline))}</p>` : ""}
          <div class="info">
            ${tx(menu.hours) ? `<span class="chip">🕒 ${esc(tx(menu.hours))}</span>` : ""}
            ${tel ? `<a class="chip" href="tel:${esc(tel)}">📞 ${esc(menu.phone)}</a>` : ""}
            ${mapUrl ? `<a class="chip" href="${esc(mapUrl)}" target="_blank" rel="noopener">📍 ${esc(tx(menu.address) || ui("map"))}</a>` : (tx(menu.address) ? `<span class="chip">📍 ${esc(tx(menu.address))}</span>` : "")}
          </div>
        </header>
        ${tx(menu.notice) ? `<div class="notice">${esc(tx(menu.notice))}</div>` : ""}
        <nav class="cats" id="cats">${cats.map((c, i) => `<a href="#cat-${esc(c.id || i)}" data-cat="${esc(c.id || i)}">${esc(tx(c.name))}</a>`).join("")}</nav>
        ${cats.map((c, i) => `<section id="cat-${esc(c.id || i)}" data-cat="${esc(c.id || i)}">
          <h2>${esc(tx(c.name))}${lang !== base ? `<small>${esc(tx(c.name, base))}</small>` : ""}</h2>
          ${c.items.map(renderItem).join("")}
        </section>`).join("")}
        <div class="foot">${esc(tx(menu.footer) || "")}</div>
      </div>
      <div class="bar" id="bar" hidden></div>
      <div id="sheet"></div>`;
    renderBar();
    renderSheet();
    watchCategories();
  }

  function totals() {
    let count = 0, sum = 0, market = false;
    for (const [k, q] of Object.entries(order)) {
      const [id, size] = k.split("|");
      const item = findItem(id);
      if (!item || !q) continue;
      count += q;
      const p = linePrice(item, size);
      if (p == null) market = true; else sum += p * q;
    }
    return { count, sum, market };
  }

  function renderBar() {
    const bar = document.getElementById("bar");
    const { count, sum, market } = totals();
    bar.hidden = count === 0;
    bar.innerHTML = count ? `<button data-act="open"><span><span class="badge">${count}</span>${esc(ui("myList"))}</span><span>${esc(money(sum))}${market ? " +" : ""}</span></button>` : "";
  }

  function renderSheet() {
    const el = document.getElementById("sheet");
    if (!sheetOpen) { el.innerHTML = ""; document.body.style.overflow = ""; return; }
    document.body.style.overflow = "hidden";
    const lines = Object.entries(order).filter(([, q]) => q > 0).map(([k, q]) => {
      const [id, size] = k.split("|");
      const item = findItem(id);
      if (!item) return "";
      const sizeB = size ? ` (${ui("sizes", base)[size]})` : "";
      const sizeT = size ? ` (${ui("sizes")[size]})` : "";
      const p = linePrice(item, size);
      const priceTxt = p == null ? ui("market") : money(p * q);
      return `<div class="line">
        <div><div class="n" lang="${esc(HTML_LANG[base] || base)}">${esc(tx(item.name, base) + sizeB)} × ${q}</div>
        <div class="t">${lang !== base ? esc(tx(item.name) + sizeT) + " · " : ""}${esc(priceTxt)}</div></div>
        <span class="stepper"><button data-act="dec" data-k="${esc(k)}" aria-label="−">−</button><span>${q}</span><button data-act="inc" data-k="${esc(k)}" aria-label="+">+</button></span>
      </div>`;
    }).join("");
    const list = requestsList();
    const chosen = reqs.filter((i) => list[i]).map((i) => tx(list[i], base));
    const { count, sum, market } = totals();

    el.innerHTML = `<div class="sheet-bg" data-act="close-bg">
      <div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(ui("myList"))}">
        <header><h2>${esc(ui("myList"))}</h2><button class="x" data-act="close" aria-label="Close">✕</button></header>
        ${count === 0 ? `<div class="empty">${esc(ui("empty"))}</div>` : `
        <div class="staff">
          <div class="label">${esc(ui("showStaff"))}</div>
          <div class="say" lang="${esc(HTML_LANG[base] || base)}">${esc(ui("staffSay", base))}</div>
          ${lines}
          ${chosen.length ? `<div class="chosen-req" lang="${esc(HTML_LANG[base] || base)}">${chosen.map(esc).join("<br>")}</div>` : ""}
        </div>
        <div class="total"><span>${esc(ui("est"))}${market ? `<small>${esc(ui("plusMarket"))}</small>` : ""}</span><span>${esc(money(sum))}</span></div>`}
        <h4 class="sub">${esc(ui("requests"))}</h4>
        <div class="reqs">${list.map((r, i) => `<button class="req" data-act="req" data-i="${i}" aria-pressed="${reqs.includes(i)}"><b>${esc(tx(r, base))}</b>${lang !== base ? `<span>${esc(tx(r))}</span>` : ""}</button>`).join("")}</div>
        <div class="actions">
          ${count ? `<button data-act="clear">${esc(ui("clear"))}</button>` : ""}
          <button class="primary" data-act="close">${esc(ui("done"))}</button>
        </div>
      </div></div>`;
  }

  function refreshItem(id) {
    const item = findItem(id);
    const box = document.getElementById("buy-" + id);
    if (item && box) box.innerHTML = renderBuy(item);
  }

  function watchCategories() {
    if (observer) observer.disconnect();
    const nav = document.getElementById("cats");
    if (!nav || !("IntersectionObserver" in window)) return;
    observer = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const id = e.target.dataset.cat;
        nav.querySelectorAll("a").forEach((a) => {
          const on = a.dataset.cat === id;
          a.classList.toggle("active", on);
          if (on) nav.scrollTo({ left: a.offsetLeft - 16, behavior: "smooth" });
        });
      }
    }, { rootMargin: "-80px 0px -65% 0px" });
    document.querySelectorAll("section[data-cat]").forEach((s) => observer.observe(s));
  }

  // ---------- events ----------
  document.addEventListener("click", (ev) => {
    const el = ev.target.closest("[data-act]");
    if (!el || !menu) return;
    const act = el.dataset.act;
    if (act === "close-bg" && ev.target !== el) return; // clicks inside the sheet
    if (act === "lang") {
      lang = el.dataset.l;
      try { localStorage.setItem("qrmenu:lang", lang); } catch {}
      const y = window.scrollY;
      render();
      window.scrollTo(0, y);
      return;
    }
    if (act === "inc" || act === "dec") {
      const k = el.dataset.k;
      order[k] = Math.max(0, (order[k] || 0) + (act === "inc" ? 1 : -1));
      if (!order[k]) delete order[k];
      saveOrder();
      refreshItem(k.split("|")[0]);
      renderBar();
      if (sheetOpen) renderSheet();
      return;
    }
    if (act === "open") { sheetOpen = true; renderSheet(); return; }
    if (act === "close" || act === "close-bg") { sheetOpen = false; renderSheet(); return; }
    if (act === "clear") {
      order = {}; reqs = []; saveOrder();
      allItems().forEach((i) => refreshItem(i.id));
      renderBar(); renderSheet();
      return;
    }
    if (act === "req") {
      const i = Number(el.dataset.i);
      reqs = reqs.includes(i) ? reqs.filter((x) => x !== i) : [...reqs, i];
      saveOrder(); renderSheet();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && sheetOpen) { sheetOpen = false; renderSheet(); }
  });

  // ---------- start ----------
  function start(data) {
    menu = data;
    lang = pickLang();
    loadOrder();
    render();
  }

  if (preview) {
    // The editor sends menu data with postMessage so changes show instantly.
    window.addEventListener("message", (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== "qrmenu") return;
      const y = window.scrollY;
      menu = e.data.menu;
      base = (menu.languages && menu.languages[0]) || "zh";
      lang = e.data.lang && (menu.languages || []).includes(e.data.lang) ? e.data.lang : pickLang();
      loadOrder();
      render();
      window.scrollTo(0, y);
    });
    if (window.parent !== window) window.parent.postMessage({ type: "qrmenu-ready" }, location.origin);
  } else {
    fetch("menus/" + slug + ".json", { cache: "no-cache" })
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(start)
      .catch(() => {
        app.className = "error";
        app.textContent = "Menu not found / 找不到菜單";
      });
  }
})();
