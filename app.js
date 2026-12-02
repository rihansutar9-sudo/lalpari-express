const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const state = { buses: [], category: "all", selectedBus: null, selectedSeats: [], user: null, token: localStorage.getItem("lalpari_demo_token") || "" };
const bookedDemoSeats = [3, 4, 11, 12, 19, 23];

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
}
function showToast(message) {
  const el = $("#toast"); el.textContent = message; el.classList.remove("hidden");
  clearTimeout(showToast.timer); showToast.timer = setTimeout(() => el.classList.add("hidden"), 3000);
}
async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const response = await fetch(path, { ...options, headers });
  let data = {};
  try { data = await response.json(); } catch {}
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}
function isoToday() {
  const d = new Date(); const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0,10);
}
function switchTab(tab) {
  $$(".tab-panel").forEach(el => el.classList.add("hidden"));
  const target = $(`#tab-${tab}`); if (target) target.classList.remove("hidden");
  $$(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  $("#main-nav").classList.remove("open");
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (tab === "account") renderAccount();
  if (tab === "mybookings") loadMyBookings();
}
function routeParams() {
  return {
    from: $("#from-station").value.trim(),
    to: $("#to-station").value.trim(),
    date: $("#journey-date").value
  };
}
function setRouteLabel() {
  const r = routeParams(); $("#route-label").textContent = `${r.from || "From"} → ${r.to || "To"}`;
}
async function loadBuses() {
  const r = routeParams();
  if (!r.from || !r.to) return;
  setRouteLabel();
  $("#bus-list").innerHTML = '<div class="loading">Finding sample buses…</div>';
  try {
    const data = await api(`/api/buses?from=${encodeURIComponent(r.from)}&to=${encodeURIComponent(r.to)}&category=${encodeURIComponent(state.category)}`);
    state.buses = data.buses;
    renderBuses();
  } catch (e) { $("#bus-list").innerHTML = `<div class="empty">${escapeHtml(e.message)}</div>`; }
}
function renderBuses() {
  const container = $("#bus-list");
  if (!state.buses.length) {
    container.innerHTML = '<div class="empty">No sample services match this filter. Try another category or route.</div>'; return;
  }
  container.innerHTML = state.buses.map(bus => `
    <article class="bus-card">
      <div>
        <span class="bus-tag">${escapeHtml(bus.category)}</span><span class="demo-tag">SAMPLE DATA</span>
        <h3>${escapeHtml(bus.name)}</h3>
        <div class="bus-meta">${escapeHtml(bus.type)} · Service ID ${escapeHtml(bus.id)}</div>
        <div class="bus-route"><span><small>DEPART</small><br><strong>${escapeHtml(bus.depTime)}</strong></span><span>→</span><span><small>ARRIVE</small><br><strong>${escapeHtml(bus.arrTime)}</strong></span><span class="bus-meta">${escapeHtml(bus.duration)}</span></div>
        <div class="bus-meta" style="margin-top:9px">${escapeHtml(bus.from)} → ${escapeHtml(bus.to)}</div>
      </div>
      <div class="bus-action"><small>Demo seats available</small><strong>₹${Number(bus.fare)}</strong><button class="btn btn-red" data-select-bus="${escapeHtml(bus.id)}">Select seats</button></div>
    </article>`).join("");
  $$("[data-select-bus]").forEach(btn => btn.addEventListener("click", () => openSeatModal(btn.dataset.selectBus)));
}
function openSeatModal(busId) {
  if (!state.token || !state.user) {
    showToast("Please sign in or create an account first.");
    switchTab("account"); return;
  }
  state.selectedBus = state.buses.find(b => b.id === busId);
  if (!state.selectedBus) return;
  state.selectedSeats = [];
  $("#seat-title").textContent = state.selectedBus.name;
  $("#seat-route").textContent = `${routeParams().from} → ${routeParams().to} · ${routeParams().date}`;
  $("#booking-error").textContent = "";
  $("#passenger-name").value = state.user.name || "";
  $("#passenger-phone").value = "";
  renderSeats();
  updateFare();
  $("#seat-modal").classList.remove("hidden");
}
function renderSeats() {
  const grid = $("#seats-grid"); grid.innerHTML = "";
  for (let i = 1; i <= (state.selectedBus?.seats || 28); i++) {
    if ((i - 1) % 4 === 2) {
      const aisle = document.createElement("span");
      aisle.textContent = "·"; aisle.style.cssText = "display:grid;place-items:center;color:#cbd5e1";
      grid.appendChild(aisle);
    }
    const seat = document.createElement("button");
    seat.type = "button"; seat.className = "seat"; seat.textContent = i;
    const isTaken = bookedDemoSeats.includes(i);
    if (isTaken) { seat.disabled = true; seat.title = "Unavailable in sample layout"; }
    if (state.selectedSeats.includes(i)) seat.classList.add("selected");
    seat.addEventListener("click", () => {
      if (state.selectedSeats.includes(i)) state.selectedSeats = state.selectedSeats.filter(n => n !== i);
      else state.selectedSeats.push(i);
      renderSeats(); updateFare();
    });
    grid.appendChild(seat);
  }
}
function updateFare() {
  $("#selected-seats").textContent = state.selectedSeats.length ? state.selectedSeats.slice().sort((a,b)=>a-b).join(", ") : "None";
  $("#total-fare").textContent = state.selectedSeats.length * (state.selectedBus?.fare || 0);
}
function closeModal(id) { $(`#${id}`).classList.add("hidden"); }
function ticketHtml(b) {
  const rows = [
    ["Passenger", b.passengerName], ["Mobile", b.phone], ["Service", b.busName],
    ["Route", `${b.from} → ${b.to}`], ["Journey date", `${b.date} · ${b.depTime}`],
    ["Seats", b.seats.join(", ")], ["Demo total", `₹${b.amount}`], ["Status", b.status]
  ];
  return rows.map(([label,value]) => `<div class="detail-row"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("");
}
function showTicket(b) {
  $("#t-pnr").textContent = b.pnr;
  $("#ticket-details").innerHTML = ticketHtml(b);
  closeModal("seat-modal");
  $("#ticket-modal").classList.remove("hidden");
  $("#booking-form").reset();
}
async function submitBooking(event) {
  event.preventDefault();
  $("#booking-error").textContent = "";
  if (!state.selectedSeats.length) { $("#booking-error").textContent = "Select at least one seat."; return; }
  const route = routeParams();
  const payload = {
    busId: state.selectedBus.id, from: route.from, to: route.to, date: route.date,
    seats: state.selectedSeats, passengerName: $("#passenger-name").value.trim(),
    phone: $("#passenger-phone").value.trim()
  };
  try {
    const data = await api("/api/bookings", { method: "POST", body: JSON.stringify(payload) });
    showTicket(data.booking);
  } catch (e) { $("#booking-error").textContent = e.message; }
}
async function checkPnr(event) {
  event?.preventDefault();
  const pnr = $("#pnr-input").value.trim().toUpperCase();
  const box = $("#pnr-result"); box.innerHTML = "";
  try {
    const { booking } = await api(`/api/pnr/${encodeURIComponent(pnr)}`);
    box.innerHTML = `<div class="result-card"><strong>DEMO STATUS: ${escapeHtml(booking.status)}</strong><br>PNR: ${escapeHtml(booking.pnr)}<br>${ticketHtml(booking)}</div>`;
  } catch (e) { box.innerHTML = `<div class="result-card error">${escapeHtml(e.message)}</div>`; }
}
let authMode = "login";
function setAuthMode(mode) {
  authMode = mode;
  $$("#auth-tabs button").forEach(b => b.classList.toggle("active", b.dataset.mode === mode));
  const register = mode === "register";
  $("#name-wrap").classList.toggle("hidden", !register);
  $("#auth-name").required = register;
  $("#auth-title").textContent = register ? "Create your account" : "Welcome back";
  $("#auth-subtitle").textContent = register ? "Register to save your demo bookings." : "Sign in to save your demo bookings.";
  $("#auth-submit").textContent = register ? "Create account" : "Sign in";
  $("#auth-password").autocomplete = register ? "new-password" : "current-password";
  $("#auth-message").textContent = "";
}
async function submitAuth(event) {
  event.preventDefault(); $("#auth-message").textContent = "";
  const payload = { email: $("#auth-email").value.trim(), password: $("#auth-password").value };
  if (authMode === "register") payload.name = $("#auth-name").value.trim();
  try {
    const data = await api(`/api/${authMode}`, { method: "POST", body: JSON.stringify(payload) });
    state.token = data.token; state.user = data.user;
    localStorage.setItem("lalpari_demo_token", state.token);
    $("#auth-form").reset(); renderAccount(); showToast(`Welcome, ${state.user.name}!`);
  } catch (e) { $("#auth-message").textContent = e.message; }
}
async function renderAccount() {
  if (state.token) {
    try { const data = await api("/api/me"); state.user = data.user; }
    catch { state.token = ""; state.user = null; localStorage.removeItem("lalpari_demo_token"); }
  }
  $("#auth-tabs").classList.toggle("hidden", !!state.user);
  $("#auth-form").classList.toggle("hidden", !!state.user);
  $("#account-nav").textContent = state.user ? `👤 ${state.user.name.split(" ")[0]}` : "👤 Sign in";
  $("#auth-title").textContent = state.user ? `Hello, ${state.user.name}` : "Welcome back";
  $("#auth-subtitle").textContent = state.user ? "You are signed in to the demo." : "Sign in to save your demo bookings.";
  if (state.user) {
    $("#account-details").classList.remove("hidden");
    $("#account-details").innerHTML = `<div class="account-summary"><strong>${escapeHtml(state.user.name)}</strong><br>${escapeHtml(state.user.email)}<br><button id="view-my-bookings" class="btn btn-light">My demo bookings</button> <button id="logout-btn" class="btn btn-red">Sign out</button></div>`;
    $("#view-my-bookings").addEventListener("click", () => switchTab("mybookings"));
    $("#logout-btn").addEventListener("click", logout);
  } else {
    $("#account-details").classList.add("hidden"); $("#account-details").innerHTML = "";
  }
}
async function logout() {
  try { await api("/api/logout", { method: "POST", body: "{}" }); } catch {}
  state.token = ""; state.user = null; localStorage.removeItem("lalpari_demo_token");
  renderAccount(); showToast("Signed out.");
}
async function loadMyBookings() {
  $("#my-bookings").innerHTML = '<div class="loading">Loading your demo bookings…</div>';
  try {
    const { bookings } = await api("/api/my-bookings");
    if (!bookings.length) { $("#my-bookings").innerHTML = '<div class="empty">You have no demo bookings yet.</div>'; return; }
    $("#my-bookings").innerHTML = bookings.map(b => `<article class="bus-card"><div><span class="bus-tag">${escapeHtml(b.pnr)}</span><span class="demo-tag">NOT A REAL TICKET</span><h3>${escapeHtml(b.from)} → ${escapeHtml(b.to)}</h3><div class="bus-meta">${escapeHtml(b.date)} · Seats ${escapeHtml(b.seats.join(", "))} · ${escapeHtml(b.busName)}</div></div><div class="bus-action"><strong>₹${Number(b.amount)}</strong><button class="btn btn-light" data-open-pnr="${escapeHtml(b.pnr)}">View PNR</button></div></article>`).join("");
    $$("[data-open-pnr]").forEach(btn => btn.addEventListener("click", () => { $("#pnr-input").value = btn.dataset.openPnr; switchTab("pnr"); checkPnr(); }));
  } catch (e) { $("#my-bookings").innerHTML = `<div class="empty">${escapeHtml(e.message)} <button class="btn btn-red" id="signin-from-bookings">Sign in</button></div>`; $("#signin-from-bookings")?.addEventListener("click", () => switchTab("account")); }
}

$("#journey-date").min = isoToday(); $("#journey-date").value = isoToday();
$("#search-form").addEventListener("submit", e => { e.preventDefault(); state.category = "all"; $$(".filter").forEach(b => b.classList.toggle("active", b.dataset.category === "all")); loadBuses(); });
$("#from-station").addEventListener("change", setRouteLabel); $("#to-station").addEventListener("change", setRouteLabel);
$("#swap-route").addEventListener("click", () => { const a = $("#from-station").value; $("#from-station").value = $("#to-station").value; $("#to-station").value = a; setRouteLabel(); });
$("#filters").addEventListener("click", e => {
  const btn = e.target.closest("[data-category]"); if (!btn) return;
  state.category = btn.dataset.category; $$(".filter").forEach(b => b.classList.toggle("active", b === btn)); loadBuses();
});
$$("[data-tab]").forEach(btn => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));
$("#menu-toggle").addEventListener("click", () => $("#main-nav").classList.toggle("open"));
$("#pnr-form").addEventListener("submit", checkPnr);
$("#auth-form").addEventListener("submit", submitAuth);
$("#auth-tabs").addEventListener("click", e => { const b = e.target.closest("[data-mode]"); if (b) setAuthMode(b.dataset.mode); });
$("#booking-form").addEventListener("submit", submitBooking);
$$("[data-close]").forEach(btn => btn.addEventListener("click", () => closeModal(btn.dataset.close)));
$("#print-ticket").addEventListener("click", () => window.print());
["seat-modal","ticket-modal"].forEach(id => $(`#${id}`).addEventListener("click", e => { if (e.target.id === id) closeModal(id); }));
document.addEventListener("keydown", e => { if (e.key === "Escape") { closeModal("seat-modal"); closeModal("ticket-modal"); } });

setAuthMode("login");
renderAccount();
loadBuses();
