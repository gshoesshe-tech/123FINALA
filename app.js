import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = window.__SUPABASE_URL__;
const SUPABASE_ANON_KEY = window.__SUPABASE_ANON_KEY__;

const app = document.getElementById("app");

function escapeHtml(s){
  return String(s ?? "").replace(/[&<>"']/g, (c)=>({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
}
function toast(msg, good=false, title=null){
  const el = document.createElement("div");
  el.className = "toast" + (good ? " good" : "");
  el.innerHTML = `<div class="t">${escapeHtml(title ?? (good ? "Success" : "Error"))}</div><div class="m">${escapeHtml(msg)}</div>`;
  document.body.appendChild(el);
  setTimeout(()=>{ el.style.opacity="0"; el.style.transform="translateY(8px)"; }, 3400);
  setTimeout(()=>{ el.remove(); }, 4100);
}

function assertConfig(){
  if(!SUPABASE_URL || !SUPABASE_ANON_KEY || SUPABASE_URL.includes("YOURPROJECT") || SUPABASE_ANON_KEY.includes("YOUR_")){
    app.innerHTML = `
      <div class="center">
        <div class="authCard">
          <div class="authTop">
            <h2>Loading…</h2>
            <p>If this stays blank, check <span class="mono">config.js</span> and your Supabase settings.</p>
          </div>
          <div class="authBody">
            <div class="card">
              <div class="small">Fix:</div>
              <ol class="small">
                <li>Copy <span class="mono">config.example.js</span> → <span class="mono">config.js</span></li>
                <li>Paste your Supabase Project URL + Anon key</li>
                <li>Re-upload files to Netlify</li>
              </ol>
            </div>
          </div>
        </div>
      </div>
    `;
    return false;
  }
  return true;
}

const supabase = assertConfig() ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

function isUuid(v){
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v || "");
}

function parseHash(){
  const h = (location.hash || "#/").replace(/^#/, "");
  const [pathRaw, queryRaw] = h.split("?");
  const path = pathRaw.startsWith("/") ? pathRaw : "/"+pathRaw;
  const params = new URLSearchParams(queryRaw || "");
  return { path, params };
}
function go(path){
  location.hash = path.startsWith("#") ? path : ("#"+path);
}

const DRAFT_KEY = "draft:new_order_v1";

function saveDraft(obj){
  try{ localStorage.setItem(DRAFT_KEY, JSON.stringify(obj)); }catch{}
}
function loadDraft(){
  try{ return JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); }catch{ return null; }
}
function clearDraft(){
  try{ localStorage.removeItem(DRAFT_KEY); }catch{}
}

let session = null;
let profile = null; // {id, role, display_name, commission_rate}
let productsCache = null; // inventory_view rows

async function getSession(){
  const { data, error } = await supabase.auth.getSession();
  if(error) throw error;
  return data.session;
}

async function loadProfile(){
  const { data, error } = await supabase.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
  if(error) throw error;
  // If profile not created yet, show message
  return data;
}

function renderAuth(){
  app.innerHTML = `
    <div class="center">
      <div class="authCard">
        <div class="authTop">
          <h2>2FLY Internal</h2>
          <p>Log in to continue.</p>
        </div>
        <div class="authBody">
          <div class="row">
            <div class="field">
              <label>Email</label>
              <input id="email" type="email" placeholder="you@example.com" autocomplete="email"/>
            </div>
            <div class="field">
              <label>Password</label>
              <input id="password" type="password" placeholder="••••••••" autocomplete="current-password"/>
            </div>
          </div>
          <div class="authActions">
            <button class="btn" id="signup">Sign up</button>
            <button class="btn primary" id="login">Log in</button>
          </div>
          <div class="small" style="margin-top:10px">
            Tip: Use the same email/password you created in Supabase Auth.
          </div>
        </div>
      </div>
    </div>
  `;

  const emailEl = document.getElementById("email");
  const passEl = document.getElementById("password");

  async function doLogin(isSignup){
    try{
      const email = emailEl.value.trim();
      const password = passEl.value;
      if(!email || !password) return toast("Please enter email and password.");
      if(isSignup){
        const { error } = await supabase.auth.signUp({ email, password });
        if(error) throw error;
        toast("Signup created. You can log in now (or check email if confirmation is enabled).", true);
      }else{
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if(error) throw error;
        toast("Logged in.", true);
      }
    }catch(e){
      toast(e.message || String(e));
    }
  }

  document.getElementById("login").onclick = ()=>doLogin(false);
  document.getElementById("signup").onclick = ()=>doLogin(true);
}

function layout({ title, hint, actionsHtml, navActive }){
  const role = profile?.role?.toUpperCase() || "STAFF";
  const name = profile?.display_name || session?.user?.email?.split("@")[0] || "user";
  return `
    <div class="container">
      <div class="shell">
        <aside class="sidebar">
          <div class="brand">
            <div class="logo">2F</div>
            <div>
              <h1>Internal Wholesale System</h1>
              <div class="sub">2FLY</div>
            </div>
          </div>

          <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:14px;">
            <div class="pill"><strong>${escapeHtml(role)}</strong></div>
            <div class="small">${escapeHtml(name)}</div>
          </div>

          <div class="nav">
            ${navButton("Orders", "#/orders", navActive==="orders")}
            ${navButton("New Order", "#/new", navActive==="new")}
            ${navButton("My Commission", "#/commission", navActive==="commission")}
            ${navButton("Dashboard", "#/dashboard", navActive==="dashboard")}
            ${navButton("Products", "#/products", navActive==="products")}
            ${navButton("Inventory", "#/inventory", navActive==="inventory")}
            ${navButton("Expenses", "#/expenses", navActive==="expenses")}
            ${navButton("Receivables", "#/receivables", navActive==="receivables")}
            ${navButton("Payables", "#/payables", navActive==="payables")}
            <button class="logout" id="logout">Logout</button>
          </div>
        </aside>

        <main class="main">
          <div class="mainHeader">
            <div>
              <h2>${escapeHtml(title)}</h2>
              ${hint ? `<div class="hint">${escapeHtml(hint)}</div>` : ``}
            </div>
            <div>${actionsHtml || ""}</div>
          </div>
          <div class="content">
            <div id="page"></div>
          </div>
        </main>
      </div>
    </div>
  `;
}
function navButton(label, href, active){
  return `<button data-href="${href}" class="${active ? "active":""}">
    ${escapeHtml(label)}
    <div class="small">${escapeHtml(href.replace("#/",""))}</div>
  </button>`;
}

function wireNav(){
  document.querySelectorAll("[data-href]").forEach(btn=>{
    btn.addEventListener("click", ()=> go(btn.getAttribute("data-href")));
  });
  const logout = document.getElementById("logout");
  if(logout){
    logout.onclick = async ()=>{
      await supabase.auth.signOut();
      clearDraft();
      toast("Logged out.", true);
    };
  }
}

async function ensureProductsCache(){
  if(productsCache) return productsCache;
  const { data, error } = await supabase.from("inventory_view").select("*").order("category", { ascending: true }).order("name", { ascending: true });
  if(error) throw error;
  productsCache = data || [];
  return productsCache;
}

function fmtMoney(n){
  const x = Number(n || 0);
  return "₱" + (isFinite(x) ? x.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "0");
}
function fmtDate(ts){
  try{
    const d = new Date(ts);
    return d.toLocaleString();
  }catch{ return String(ts||""); }
}

async function pageOrders(orderType="online"){
  const page = document.getElementById("page");
  page.innerHTML = `
    <div class="card">
      <div class="tabs" id="orderTabs">
        ${tab("ONLINE", "online", orderType)}
        ${tab("LALAMOVE", "lalamove", orderType)}
        ${tab("WALKIN", "walkin", orderType)}
        ${tab("TIKTOK", "tiktok", orderType)}
      </div>
      <hr class="sep"/>
      <div class="small">Showing latest 200 orders.</div>
      <div style="overflow:auto; margin-top:10px;">
        <table class="table" id="ordersTable">
          <thead>
            <tr>
              <th>ORDER</th>
              <th>STATUS</th>
              <th>CUSTOMER</th>
              <th>SHIP / META</th>
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody id="ordersBody">
            <tr><td colspan="5" class="small">Loading…</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
  page.querySelectorAll(".tab").forEach(el=>{
    el.addEventListener("click", ()=> go(`#/orders?type=${el.dataset.type}`));
  });

  const { data, error } = await supabase
    .from("orders_board")
    .select("*")
    .eq("order_type", orderType)
    .order("created_at", { ascending:false })
    .limit(200);

  if(error){
    document.getElementById("ordersBody").innerHTML = `<tr><td colspan="5" class="small">Error: ${escapeHtml(error.message)}</td></tr>`;
    return;
  }

  const rows = (data || []).map(o=>{
    const meta = o.order_type === "online"
      ? `${o.region || ""} • paid ${fmtMoney(o.shipping_paid)}`
      : `—`;
    const who = o.created_by_name ? ` • ${o.created_by_name}` : "";
    return `
      <tr>
        <td>
          <div class="mono" style="font-weight:800">${escapeHtml(o.order_code)}</div>
          <div class="small">${escapeHtml(fmtDate(o.created_at))}</div>
        </td>
        <td>
          <select data-order-id="${o.id}" class="statusSelect">
            ${statusOption("pending", o.status)}
            ${statusOption("paid", o.status)}
            ${statusOption("packed", o.status)}
            ${statusOption("shipped", o.status)}
            ${statusOption("completed", o.status)}
            ${statusOption("cancelled", o.status)}
          </select>
        </td>
        <td>
          <div style="font-weight:800">${escapeHtml(o.customer_name)}</div>
          <div class="small">${escapeHtml((o.profile_link || "").slice(0,24))}${(o.profile_link||"").length>24?"…":""}${escapeHtml(who)}</div>
        </td>
        <td class="small">${escapeHtml(meta)}</td>
        <td style="display:flex; gap:10px; align-items:center;">
          <button class="btn" data-view-id="${o.id}">View</button>
          <button class="btn primary" data-save-id="${o.id}">Save</button>
        </td>
      </tr>
    `;
  }).join("");

  document.getElementById("ordersBody").innerHTML = rows || `<tr><td colspan="5" class="small">No data.</td></tr>`;

  // View button
  page.querySelectorAll("[data-view-id]").forEach(btn=>{
    btn.addEventListener("click", ()=> go(`#/order?id=${btn.dataset.viewId}`));
  });

  // Save button = apply the selected status (staff_update_status RPC)
  page.querySelectorAll("[data-save-id]").forEach(btn=>{
    btn.addEventListener("click", async ()=>{
      try{
        const id = btn.dataset.saveId;
        const sel = page.querySelector(`select[data-order-id="${id}"]`);
        const status = sel ? sel.value : "pending";
        const { error } = await supabase.rpc("staff_update_status", { p_order_id: id, p_status: status });
        if(error) throw error;
        toast("Status saved.", true);
      }catch(e){
        toast(e.message || String(e));
      }
    });
  });
}

function tab(label, type, activeType){
  return `<div class="tab ${type===activeType?"active":""}" data-type="${type}">${escapeHtml(label)}</div>`;
}
function statusOption(v, current){
  return `<option value="${v}" ${v===current?"selected":""}>${v}</option>`;
}

async function pageOrderDetails(idOrCode){
  const page = document.getElementById("page");
  page.innerHTML = `<div class="card"><div class="small">Loading order…</div></div>`;

  if(!idOrCode){
    page.innerHTML = `<div class="card"><div class="small">Missing order id.</div></div>`;
    return;
  }

  // Fetch order either by uuid or by order_code
  let order = null;
  if(isUuid(idOrCode)){
    const { data, error } = await supabase.from("orders").select("*").eq("id", idOrCode).maybeSingle();
    if(error) return page.innerHTML = `<div class="card"><div class="small">Error: ${escapeHtml(error.message)}</div></div>`;
    order = data;
  }else{
    const { data, error } = await supabase.from("orders").select("*").eq("order_code", idOrCode).maybeSingle();
    if(error) return page.innerHTML = `<div class="card"><div class="small">Error: ${escapeHtml(error.message)}</div></div>`;
    order = data;
  }

  if(!order){
    page.innerHTML = `<div class="card"><div class="small">Order not found.</div></div>`;
    return;
  }

  const { data: items, error: itemsErr } = await supabase
    .from("order_items")
    .select("sku,qty,category_at_time,sell_price_at_time,unit_cost_at_time")
    .eq("order_id", order.id)
    .order("category_at_time", { ascending:true });

  if(itemsErr){
    page.innerHTML = `<div class="card"><div class="small">Error: ${escapeHtml(itemsErr.message)}</div></div>`;
    return;
  }

  const lines = (items||[]).map(it=>{
    const rev = Number(it.sell_price_at_time||0)*Number(it.qty||0);
    return `<tr>
      <td class="mono">${escapeHtml(it.sku)}</td>
      <td>${escapeHtml(it.category_at_time || "")}</td>
      <td>${escapeHtml(it.qty)}</td>
      <td>${escapeHtml(fmtMoney(it.sell_price_at_time))}</td>
      <td>${escapeHtml(fmtMoney(rev))}</td>
    </tr>`;
  }).join("");

  page.innerHTML = `
    <div class="card">
      <div style="display:flex; justify-content:space-between; gap:12px; flex-wrap:wrap;">
        <div>
          <div class="mono" style="font-size:18px; font-weight:900">${escapeHtml(order.order_code)}</div>
          <div class="small">${escapeHtml(fmtDate(order.created_at))}</div>
        </div>
        <div class="badge">${escapeHtml(order.order_type)} • ${escapeHtml(order.status)}</div>
      </div>

      <hr class="sep"/>
      <div class="row">
        <div class="field"><label>Customer</label><input value="${escapeHtml(order.customer_name)}" disabled></div>
        <div class="field"><label>Phone</label><input value="${escapeHtml(order.phone_number || "")}" disabled></div>
        <div class="field"><label>Region</label><input value="${escapeHtml(order.region || "")}" disabled></div>
      </div>
      <div class="row" style="margin-top:10px;">
        <div class="field"><label>Shipping Paid</label><input value="${escapeHtml(fmtMoney(order.shipping_paid))}" disabled></div>
        <div class="field"><label>Discount</label><input value="${escapeHtml(fmtMoney(order.discount_total || 0))}" disabled></div>
        <div class="field"><label>Notes</label><input value="${escapeHtml(order.notes || "")}" disabled></div>
      </div>

      <hr class="sep"/>
      <div style="overflow:auto;">
        <table class="table">
          <thead>
            <tr>
              <th>SKU</th><th>CATEGORY</th><th>QTY</th><th>PRICE</th><th>LINE TOTAL</th>
            </tr>
          </thead>
          <tbody>
            ${lines || `<tr><td colspan="5" class="small">No items.</td></tr>`}
          </tbody>
        </table>
      </div>

      <div style="margin-top:14px; display:flex; gap:10px; justify-content:flex-end;">
        <button class="btn" id="back">Back</button>
      </div>
    </div>
  `;
  document.getElementById("back").onclick = ()=> history.length>1 ? history.back() : go("#/orders");
}

async function pageNewOrder(){
  const page = document.getElementById("page");
  const products = await ensureProductsCache();

  const draft = loadDraft() || {
    order_type: "online",
    region: "luzon",
    shipping_paid: 0,
    discount_total: 0,
    customer_name: "",
    profile_link: "",
    phone_number: "",
    notes: "",
    items: []
  };

  page.innerHTML = `
    <div class="card">
      <div class="row">
        <div class="field">
          <label>Order Type</label>
          <select id="order_type">
            <option value="online">online</option>
            <option value="lalamove">lalamove</option>
            <option value="walkin">walkin</option>
            <option value="tiktok">tiktok</option>
          </select>
        </div>

        <div class="field" id="regionWrap">
          <label>Region</label>
          <select id="region">
            <option value="luzon">luzon</option>
            <option value="visayas">visayas</option>
            <option value="mindanao">mindanao</option>
          </select>
        </div>

        <div class="field" id="shipWrap">
          <label>Shipping Paid</label>
          <input id="shipping_paid" type="number" step="0.01" />
        </div>

        <div class="field">
          <label>Discount (total)</label>
          <input id="discount_total" type="number" step="0.01" />
        </div>
      </div>

      <hr class="sep"/>

      <div class="row">
        <div class="field"><label>Customer Name</label><input id="customer_name" /></div>
        <div class="field"><label>Profile Link</label><input id="profile_link" /></div>
        <div class="field"><label>Phone Number</label><input id="phone_number" /></div>
      </div>

      <div class="field" style="margin-top:10px;">
        <label>Notes</label>
        <textarea id="notes"></textarea>
      </div>

      <hr class="sep"/>

      <div class="row">
        <div class="field" style="flex:2; min-width:280px;">
          <label>Add Product</label>
          <select id="sku_select">
            <option value="">Select product…</option>
            ${products.map(p=>`<option value="${escapeHtml(p.sku)}">${escapeHtml(p.category)} — ${escapeHtml(p.name)} (${escapeHtml(p.sku)})</option>`).join("")}
          </select>
        </div>
        <div class="field" style="max-width:160px;">
          <label>Qty</label>
          <input id="qty_input" type="number" min="1" step="1" value="1"/>
        </div>
        <div class="field" style="max-width:170px; align-self:flex-end;">
          <button class="btn primary" id="add_item">Add</button>
        </div>
      </div>

      <div class="field" style="margin-top:10px;">
        <label>Paste Items (optional)</label>
        <textarea id="paste_lines" placeholder="Paste one item per line. Examples:\nP21 2\nCK-RED 5\nSBG-BLK-10\n\nFormat: SKU then qty"></textarea>
        <div style="display:flex; gap:10px; margin-top:8px;">
          <button class="btn" id="parsePaste" type="button">Add pasted items</button>
          <div class="small" style="align-self:center; opacity:.8;">Supports: “SKU qty”, “SKU-qty”, “SKU xqty”.</div>
        </div>
      </div>

      <div style="overflow:auto; margin-top:12px;">
        <table class="table">
          <thead><tr><th>SKU</th><th>NAME</th><th>QTY</th><th></th></tr></thead>
          <tbody id="itemsBody"></tbody>
        </table>
      </div>

      <div style="margin-top:14px; display:flex; gap:10px; justify-content:flex-end;">
        <button class="btn" id="clearDraft">Clear</button>
        <button class="btn primary" id="submitOrder">Create Order</button>
      </div>
    </div>
  `;

  // Set initial values
  const setVal = (id,val)=>{ const el=document.getElementById(id); if(el) el.value = (val ?? ""); };
  setVal("order_type", draft.order_type);
  setVal("region", draft.region);
  setVal("shipping_paid", draft.shipping_paid);
  setVal("discount_total", draft.discount_total);
  setVal("customer_name", draft.customer_name);
  setVal("profile_link", draft.profile_link);
  setVal("phone_number", draft.phone_number);
  setVal("notes", draft.notes);

  const itemsBody = document.getElementById("itemsBody");

  function renderItems(){
    itemsBody.innerHTML = (draft.items || []).map((it, idx)=>{
      const p = products.find(x=>x.sku===it.sku);
      return `<tr>
        <td class="mono">${escapeHtml(it.sku)}</td>
        <td>${escapeHtml(p ? p.name : "")}</td>
        <td>${escapeHtml(it.qty)}</td>
        <td><button class="btn danger" data-rm="${idx}">Remove</button></td>
      </tr>`;
    }).join("") || `<tr><td colspan="4" class="small">No items yet.</td></tr>`;

    itemsBody.querySelectorAll("[data-rm]").forEach(btn=>{
      btn.addEventListener("click", ()=>{
        const idx = Number(btn.dataset.rm);
        draft.items.splice(idx,1);
        persist();
        renderItems();
      });
    });
  }

  function persist(){
    // pull latest values
    draft.order_type = document.getElementById("order_type").value;
    draft.region = document.getElementById("region").value;
    draft.shipping_paid = Number(document.getElementById("shipping_paid").value || 0);
    draft.discount_total = Number(document.getElementById("discount_total").value || 0);
    draft.customer_name = document.getElementById("customer_name").value;
    draft.profile_link = document.getElementById("profile_link").value;
    draft.phone_number = document.getElementById("phone_number").value;
    draft.notes = document.getElementById("notes").value;
    saveDraft(draft);
  }

  // auto persist on input
  ["order_type","region","shipping_paid","discount_total","customer_name","profile_link","phone_number","notes"].forEach(id=>{
    const el = document.getElementById(id);
    if(el){
      el.addEventListener("input", persist);
      el.addEventListener("change", persist);
    }
  });

  function updateVisibility(){
    const ot = document.getElementById("order_type").value;
    const show = (ot === "online");
    document.getElementById("regionWrap").style.display = show ? "block" : "none";
    document.getElementById("shipWrap").style.display = show ? "block" : "none";
  }
  document.getElementById("order_type").addEventListener("change", ()=>{ updateVisibility(); persist(); });
  updateVisibility();

  // Add item
  document.getElementById("add_item").addEventListener("click", ()=>{
    const sku = document.getElementById("sku_select").value;
    const qty = Number(document.getElementById("qty_input").value || 0);
    if(!sku) return toast("Pick a product first.");
    if(!qty || qty <= 0) return toast("Qty must be >= 1.");
    const existing = draft.items.find(x=>x.sku===sku);
    if(existing) existing.qty += qty;
    else draft.items.push({ sku, qty });
    persist();
    renderItems();
    document.getElementById("sku_select").value = "";
    document.getElementById("qty_input").value = 1;
  });

  // Paste items helper (SKU + qty per line)
  const pasteBtn = document.getElementById("parsePaste");
  if (pasteBtn) {
    pasteBtn.addEventListener("click", () => {
      const ta = document.getElementById("paste_lines");
      const text = (ta?.value || "").trim();
      if (!text) return;

      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      let added = 0;
      for (const line of lines) {
        // Accept: "SKU 2", "SKU-2", "SKU x2", "SKU:2"
        const m = line.match(/^([A-Za-z0-9\-]+)\s*(?:x|X|:|\-|\s)\s*(\d+)$/);
        if (!m) continue;
        const sku = m[1].toUpperCase();
        const qty = parseInt(m[2], 10);
        if (!sku || !qty || qty <= 0) continue;

        if (!productBySku[sku]) {
          // skip unknown SKU
          continue;
        }

        const existing = items.find(it => it.sku === sku);
        if (existing) {
          existing.qty += qty;
        } else {
          items.push({ sku, qty });
        }
        added++;
      }
      if (added > 0) {
        renderItems();
        saveDraft();
        toast(`Added ${added} line(s)`, "ok");
      } else {
        toast("No valid lines found (format: SKU qty)", "err");
      }
    });
  }

  document.getElementById("clearDraft").addEventListener("click", ()=>{
    clearDraft();
    toast("Cleared draft.", true);
    go("#/new"); // re-render
  });

  document.getElementById("submitOrder").addEventListener("click", async ()=>{
    try{
      persist();
      if(!draft.customer_name.trim()) return toast("Customer name required.");
      if(!draft.items.length) return toast("Add at least 1 item.");

      const payload = {
        p_order_type: draft.order_type,
        p_region: draft.region,
        p_shipping_paid: Number(draft.shipping_paid || 0),
        p_discount_total: Number(draft.discount_total || 0),
        p_customer_name: draft.customer_name,
        p_profile_link: draft.profile_link,
        p_phone_number: draft.phone_number,
        p_notes: draft.notes,
        p_items: draft.items
      };

      const { data, error } = await supabase.rpc("create_order_v3", payload);
      if(error) throw error;

      toast("Order created.", true);
      clearDraft();
      productsCache = null; // refresh inventory_view next time
      go(`#/order?id=${data}`);
    }catch(e){
      toast(e.message || String(e));
    }
  });

  renderItems();
}

async function pageProducts(){
  const page = document.getElementById("page");
  const { data, error } = await supabase.from("products").select("*").order("category", { ascending:true }).order("name", { ascending:true }).limit(500);
  if(error){
    page.innerHTML = `<div class="card"><div class="small">Error: ${escapeHtml(error.message)}</div></div>`;
    return;
  }
  page.innerHTML = `
    <div class="card">
      <div class="small">Latest 500 products.</div>
      <div style="overflow:auto; margin-top:10px;">
        <table class="table">
          <thead><tr><th>SKU</th><th>Name</th><th>Category</th><th>Cost</th><th>Sell</th><th>Active</th></tr></thead>
          <tbody>
            ${(data||[]).map(p=>`
              <tr>
                <td class="mono">${escapeHtml(p.sku)}</td>
                <td>${escapeHtml(p.name)}</td>
                <td>${escapeHtml(p.category)}</td>
                <td>${escapeHtml(fmtMoney(p.unit_cost))}</td>
                <td>${escapeHtml(fmtMoney(p.sell_price))}</td>
                <td>${p.active ? "yes":"no"}</td>
              </tr>
            `).join("") || `<tr><td colspan="6" class="small">No products yet.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function pageInventory(){
  const page = document.getElementById("page");
  const products = await ensureProductsCache();
  const owner = (profile?.role === "owner" || profile?.role === "admin");
  page.innerHTML = `
    <div class="card">
      <div class="small">Manual adjustments (owner only). Orders auto-deduct stock.</div>
      <hr class="sep"/>
      <div style="overflow:auto;">
        <table class="table">
          <thead><tr><th>SKU</th><th>Name</th><th>Category</th><th>On hand</th>${owner?`<th>Adjust qty</th><th>Reason</th><th></th>`:""}</tr></thead>
          <tbody id="invBody"></tbody>
        </table>
      </div>
    </div>
  `;
  const invBody = document.getElementById("invBody");
  invBody.innerHTML = products.map(p=>{
    return `<tr>
      <td class="mono">${escapeHtml(p.sku)}</td>
      <td>${escapeHtml(p.name)}</td>
      <td>${escapeHtml(p.category)}</td>
      <td style="font-weight:900">${escapeHtml(p.qty_on_hand ?? 0)}</td>
      ${owner ? `
        <td><input type="number" step="1" value="0" data-adj="${escapeHtml(p.sku)}"/></td>
        <td><input value="manual_adjust" data-reason="${escapeHtml(p.sku)}"/></td>
        <td><button class="btn primary" data-apply="${escapeHtml(p.sku)}">Apply</button></td>
      ` : ``}
    </tr>`;
  }).join("") || `<tr><td colspan="${owner?7:4}" class="small">No inventory rows.</td></tr>`;

  if(owner){
    invBody.querySelectorAll("[data-apply]").forEach(btn=>{
      btn.addEventListener("click", async ()=>{
        const sku = btn.dataset.apply;
        const qty = Number(invBody.querySelector(`[data-adj="${CSS.escape(sku)}"]`).value || 0);
        const reason = invBody.querySelector(`[data-reason="${CSS.escape(sku)}"]`).value || "manual_adjust";
        try{
          const { error } = await supabase.rpc("owner_adjust_stock", { p_qty_change: qty, p_reason: reason, p_sku: sku });
          if(error) throw error;
          toast("Inventory updated.", true);
          productsCache = null;
          await pageInventory(); // re-render
        }catch(e){
          toast(e.message || String(e));
        }
      });
    });
  }
}

async function pageSimple(tableName, title, fields){
  const page = document.getElementById("page");
  const owner = (profile?.role === "owner" || profile?.role === "admin");
  const canWrite = true; // staff + owner can add entries

  if(!owner && !canWrite){
    page.innerHTML = `<div class="card"><div class="small">No access.</div></div>`;
    return;
  }

  // Render form
  const formHtml = fields?.length ? `
    <div class="card" style="margin-bottom:12px;">
      <div class="small">Add</div>
      <div class="row" style="margin-top:10px; flex-wrap:wrap;">
        ${fields.map(f=>{
          const type = f.type || "text";
          const opts = (f.options||[]).map(o=>`<option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`).join("");
          const input = (type === "select")
            ? `<select id="f_${escapeHtml(f.key)}">${opts}</select>`
            : `<input type="${escapeHtml(type)}" id="f_${escapeHtml(f.key)}" placeholder="${escapeHtml(f.placeholder||"")}">`;
          return `<div class="field" style="min-width:220px;"><label>${escapeHtml(f.label||f.key)}</label>${input}</div>`;
        }).join("")}
        <div class="field" style="align-self:flex-end; min-width:160px;"><button class="btn primary" id="add_row">Add</button></div>
      </div>
      <div id="add_msg" class="small muted" style="margin-top:8px;"></div>
    </div>
  ` : "";

  page.innerHTML = `
    ${formHtml}
    <div class="card">
      <div class="small">Latest 200 rows.</div>
      <div id="rows" style="overflow:auto; margin-top:10px;"><div class="muted small">Loading…</div></div>
    </div>
  `;

  async function load(){
    const { data, error } = await supabase.from(tableName).select("*").order("created_at", { ascending:false }).limit(200);
    if(error){
      document.getElementById("rows").innerHTML = `<div class="small">Error: ${escapeHtml(error.message)}</div>`;
      return;
    }
    document.getElementById("rows").innerHTML = `<pre class="small">${escapeHtml(JSON.stringify(data || [], null, 2))}</pre>`;
  }

  await load();

  const addBtn = document.getElementById("add_row");
  if(addBtn){
    addBtn.addEventListener("click", async ()=>{
      try{
        const payload = {};
        for(const f of fields){
          const el = document.getElementById(`f_${f.key}`);
          let v = el?.value;
          if(f.type === "number") v = (v === "" ? null : Number(v));
          if(f.type === "date") v = v || null;
          if(f.required && (v === null || v === "")) throw new Error(`${f.label||f.key} is required`);
          payload[f.key] = v;
        }
        const { error } = await supabase.from(tableName).insert(payload);
        if(error) throw error;
        document.getElementById("add_msg").textContent = "Added.";
        await load();
      }catch(e){
        document.getElementById("add_msg").textContent = e.message || String(e);
      }
    });
  }
}

async function pageCommission(){
  const page = document.getElementById("page");
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate()-30);
  const fmt = d => d.toISOString().slice(0,10);

  page.innerHTML = `
    <div class="card">
      <div class="row">
        <div class="field"><label>Start</label><input type="date" id="c_start" value="${fmt(start)}"></div>
        <div class="field"><label>End</label><input type="date" id="c_end" value="${fmt(end)}"></div>
        <div class="field" style="align-self:flex-end; max-width:180px;"><button class="btn primary" id="c_refresh">Refresh</button></div>
      </div>
      <hr class="sep"/>
      <div id="c_out" class="small">Loading…</div>
    </div>
  `;

  async function load(){
    try{
      const p_start = document.getElementById("c_start").value;
      const p_end = document.getElementById("c_end").value;
      const { data, error } = await supabase.rpc("my_commission_report", { p_start, p_end });
      if(error) throw error;
      const total = (data||[]).reduce((s,r)=> s + Number(r.commission||0), 0);
      document.getElementById("c_out").innerHTML = `
        <div class="badge">Total: ${escapeHtml(fmtMoney(total))}</div>
        <div style="overflow:auto; margin-top:10px;">
          <table class="table">
            <thead><tr><th>Order</th><th>Date</th><th>Region</th><th>Shipping Paid</th><th>Commission</th></tr></thead>
            <tbody>
              ${(data||[]).map(r=>`
                <tr>
                  <td class="mono">${escapeHtml(r.order_code)}</td>
                  <td class="small">${escapeHtml(fmtDate(r.created_at))}</td>
                  <td>${escapeHtml(r.region || "")}</td>
                  <td>${escapeHtml(fmtMoney(r.shipping_paid))}</td>
                  <td>${escapeHtml(fmtMoney(r.commission))}</td>
                </tr>
              `).join("") || `<tr><td colspan="5" class="small">No data.</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
    }catch(e){
      document.getElementById("c_out").textContent = "Error: " + (e.message || String(e));
    }
  }

  document.getElementById("c_refresh").onclick = load;
  load();
}

async function pageDashboard(){
  const page = document.getElementById("page");
  const owner = (profile?.role === "owner" || profile?.role === "admin");
  if(!owner){
    page.innerHTML = `<div class="card"><div class="small">Owner-only page.</div></div>`;
    return;
  }
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate()-30);
  const fmt = d => d.toISOString().slice(0,10);

  page.innerHTML = `
    <div class="card">
      <div class="small">If values show 0, create orders to auto-generate financial rows.</div>
      <hr class="sep"/>
      <div class="row">
        <div class="field"><label>Start</label><input type="date" id="d_start" value="${fmt(start)}"></div>
        <div class="field"><label>End</label><input type="date" id="d_end" value="${fmt(end)}"></div>
        <div class="field" style="align-self:flex-end; max-width:180px;"><button class="btn primary" id="d_refresh">Refresh</button></div>
      </div>
      <hr class="sep"/>
      <div class="row" id="d_cards"></div>
    </div>
  `;

  async function load(){
    try{
      const p_start = document.getElementById("d_start").value;
      const p_end = document.getElementById("d_end").value;
      const { data, error } = await supabase.rpc("owner_dashboard_summary", { p_start, p_end });
      if(error) throw error;
      const s = (data && data[0]) ? data[0] : {};
      document.getElementById("d_cards").innerHTML = `
        ${statCard("Items revenue", fmtMoney(s.items_revenue))}
        ${statCard("COGS", fmtMoney(s.items_cogs))}
        ${statCard("Order profit", fmtMoney(s.order_profit))}
        ${statCard("Shipping profit", fmtMoney(s.shipping_profit))}
        ${statCard("Commission (to pay)", fmtMoney(s.commission_total))}
        ${statCard("Net after expenses", fmtMoney(s.net_after_expenses))}
      `;
    }catch(e){
      document.getElementById("d_cards").innerHTML = `<div class="small">Error: ${escapeHtml(e.message || String(e))}</div>`;
    }
  }

  document.getElementById("d_refresh").onclick = load;
  load();
}
function statCard(label, value){
  return `<div class="card" style="flex:1; min-width:220px;">
    <div class="small">${escapeHtml(label)}</div>
    <div style="font-size:22px; font-weight:900; margin-top:6px;">${escapeHtml(value)}</div>
  </div>`;
}

async function render(){
  if(!supabase) return;

  session = await getSession();
  if(!session){
    renderAuth();
    return;
  }

  try{
    profile = await loadProfile();
    if(!profile){
      toast("Profile missing. Create a user in Auth or re-login.", false);
    }
  }catch(e){
    toast(e.message || String(e));
  }

  const { path, params } = parseHash();
  const orderType = params.get("type") || "online";

  let title = "Orders";
  let hint = "";
  let nav = "orders";
  let actionsHtml = "";

  if(path === "/" || path === "/orders"){
    title = "Orders";
    nav = "orders";
    actionsHtml = `<button class="btn primary" id="newBtn">+ New Order</button>`;
  }else if(path === "/new"){
    title = "New Order";
    nav = "new";
  }else if(path === "/order"){
    title = "Order Details";
    nav = "orders";
  }else if(path === "/products"){
    title = "Products";
    nav = "products";
  }else if(path === "/inventory"){
    title = "Inventory";
    nav = "inventory";
  }else if(path === "/expenses"){
    title = "Expenses";
    nav = "expenses";
  }else if(path === "/receivables"){
    title = "Receivables";
    nav = "receivables";
  }else if(path === "/payables"){
    title = "Payables";
    nav = "payables";
  }else if(path === "/dashboard"){
    title = "Dashboard";
    nav = "dashboard";
  }else if(path === "/commission"){
    title = "My Commission";
    nav = "commission";
  }else{
    title = "Orders";
    nav = "orders";
  }

  app.innerHTML = layout({ title, hint, actionsHtml, navActive: nav });
  wireNav();

  if(path === "/" || path === "/orders"){
    const newBtn = document.getElementById("newBtn");
    if(newBtn) newBtn.onclick = ()=> go("#/new");
    await pageOrders(orderType);
  }else if(path === "/new"){
    await pageNewOrder();
  }else if(path === "/order"){
    await pageOrderDetails(params.get("id"));
  }else if(path === "/products"){
    await pageProducts();
  }else if(path === "/inventory"){
    await pageInventory();
  }else if(path === "/expenses"){
    await pageSimple("expenses", "Expenses");
  }else if(path === "/receivables"){
    await pageSimple("receivables", "Receivables");
  }else if(path === "/payables"){
    await pageSimple("payables", "Payables");
  }else if(path === "/dashboard"){
    await pageDashboard();
  }else if(path === "/commission"){
    await pageCommission();
  }else{
    await pageOrders("online");
  }
}

supabase?.auth.onAuthStateChange((_evt, _sess)=>{
  // hard re-render on any auth change
  productsCache = null;
  render();
});

window.addEventListener("hashchange", ()=>render());

render();
