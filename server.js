const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const DB_PATH = path.join(DATA_DIR, "db.json");
fs.mkdirSync(DATA_DIR, { recursive: true });

const sampleBuses = [
  { id: "LP-101", name: "Lalpari Express", category: "Lalpari", type: "Express Non-AC • Seater", depTime: "06:30 AM", arrTime: "11:15 AM", duration: "4h 45m", fare: 185, rating: "Sample", seats: 28, from: "Ahmedabad", to: "Rajkot" },
  { id: "GN-204", name: "Gurjarnagri", category: "Gurjarnagri", type: "Fast Passenger • Seater", depTime: "08:45 AM", arrTime: "01:15 PM", duration: "4h 30m", fare: 215, rating: "Sample", seats: 28, from: "Ahmedabad", to: "Rajkot" },
  { id: "LP-108", name: "Lalpari Regular Express", category: "Lalpari", type: "Express Non-AC • Seater", depTime: "01:30 PM", arrTime: "06:00 PM", duration: "4h 30m", fare: 185, rating: "Sample", seats: 28, from: "Ahmedabad", to: "Rajkot" },
  { id: "SL-308", name: "Night Sleeper (Demo)", category: "Sleeper", type: "Sleeper Coach • Demo", depTime: "10:30 PM", arrTime: "04:30 AM", duration: "6h", fare: 320, rating: "Sample", seats: 28, from: "Ahmedabad", to: "Rajkot" },
  { id: "LP-205", name: "Lalpari Express", category: "Lalpari", type: "Express Non-AC • Seater", depTime: "07:00 AM", arrTime: "11:30 AM", duration: "4h 30m", fare: 160, rating: "Sample", seats: 28, from: "Surat", to: "Bhavnagar" },
  { id: "GN-221", name: "Gurjarnagri", category: "Gurjarnagri", type: "Fast Passenger • Seater", depTime: "09:15 AM", arrTime: "02:00 PM", duration: "4h 45m", fare: 205, rating: "Sample", seats: 28, from: "Vadodara", to: "Somnath" },
  { id: "LP-330", name: "Lalpari Express", category: "Lalpari", type: "Express Non-AC • Seater", depTime: "06:15 AM", arrTime: "12:00 PM", duration: "5h 45m", fare: 240, rating: "Sample", seats: 28, from: "Ahmedabad", to: "Bhuj" },
  { id: "LP-410", name: "Lalpari Express", category: "Lalpari", type: "Express Non-AC • Seater", depTime: "05:30 AM", arrTime: "09:30 AM", duration: "4h", fare: 145, rating: "Sample", seats: 28, from: "Rajkot", to: "Somnath" }
];

const initialDb = { users: [], bookings: [] };
if (!fs.existsSync(DB_PATH)) fs.writeFileSync(DB_PATH, JSON.stringify(initialDb, null, 2));
function readDb() {
  try { return JSON.parse(fs.readFileSync(DB_PATH, "utf8")); }
  catch { return structuredClone(initialDb); }
}
function writeDb(db) {
  const temp = DB_PATH + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(db, null, 2));
  fs.renameSync(temp, DB_PATH);
}
function json(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) { reject(new Error("Request too large")); req.destroy(); }
    });
    req.on("end", () => {
      try { resolve(body ? JSON.parse(body) : {}); } catch { reject(new Error("Invalid JSON")); }
    });
    req.on("error", reject);
  });
}
function tokenFor(req) {
  const h = req.headers.authorization || "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
}
function userForToken(db, token) {
  if (!token) return null;
  return db.users.find(u => u.tokens && u.tokens.includes(token)) || null;
}
function publicUser(user) { return { id: user.id, name: user.name, email: user.email }; }
function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  const [salt, expected] = String(stored || "").split(":");
  if (!salt || !expected) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expected, "hex");
  return actual.length === expectedBuf.length && crypto.timingSafeEqual(actual, expectedBuf);
}
function makePnr(db) {
  let pnr;
  do { pnr = "LP-" + crypto.randomInt(100000, 1000000); }
  while (db.bookings.some(b => b.pnr === pnr));
  return pnr;
}
function cleanText(s, max = 100) { return String(s || "").trim().slice(0, max); }

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  if (pathname.startsWith("/api/")) {
    const db = readDb();
    try {
      if (req.method === "GET" && pathname === "/api/buses") {
        const from = cleanText(url.searchParams.get("from"), 80).toLowerCase();
        const to = cleanText(url.searchParams.get("to"), 80).toLowerCase();
        const category = cleanText(url.searchParams.get("category"), 30).toLowerCase();
        let buses = sampleBuses.filter(b =>
          (!from || b.from.toLowerCase().includes(from)) &&
          (!to || b.to.toLowerCase().includes(to)) &&
          (!category || category === "all" || b.category.toLowerCase() === category)
        );
        // Keep demo data discoverable for arbitrary typed routes, but mark it as sample.
        if (!buses.length && from && to) {
          buses = sampleBuses.slice(0, 3).map((b, i) => ({
            ...b, id: `${b.id}-DEMO`, from: cleanText(url.searchParams.get("from"), 80),
            to: cleanText(url.searchParams.get("to"), 80), depTime: ["06:30 AM", "10:15 AM", "04:00 PM"][i]
          })).filter(b => !category || category === "all" || b.category.toLowerCase() === category);
        }
        return json(res, 200, { demo: true, buses });
      }

      if (req.method === "POST" && pathname === "/api/register") {
        const body = await readBody(req);
        const name = cleanText(body.name, 80);
        const email = cleanText(body.email, 160).toLowerCase();
        const password = String(body.password || "");
        if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8)
          return json(res, 400, { error: "Enter a name, valid email, and password of at least 8 characters." });
        if (db.users.some(u => u.email === email)) return json(res, 409, { error: "An account with this email already exists." });
        const token = crypto.randomBytes(32).toString("hex");
        const user = { id: crypto.randomUUID(), name, email, passwordHash: hashPassword(password), tokens: [token], createdAt: new Date().toISOString() };
        db.users.push(user); writeDb(db);
        return json(res, 201, { token, user: publicUser(user) });
      }

      if (req.method === "POST" && pathname === "/api/login") {
        const body = await readBody(req);
        const email = cleanText(body.email, 160).toLowerCase();
        const user = db.users.find(u => u.email === email);
        if (!user || !verifyPassword(String(body.password || ""), user.passwordHash))
          return json(res, 401, { error: "Email or password is incorrect." });
        const token = crypto.randomBytes(32).toString("hex");
        user.tokens = (user.tokens || []).slice(-4); user.tokens.push(token); writeDb(db);
        return json(res, 200, { token, user: publicUser(user) });
      }

      if (req.method === "POST" && pathname === "/api/logout") {
        const token = tokenFor(req);
        const user = userForToken(db, token);
        if (user) { user.tokens = user.tokens.filter(t => t !== token); writeDb(db); }
        return json(res, 200, { ok: true });
      }

      if (req.method === "GET" && pathname === "/api/me") {
        const user = userForToken(db, tokenFor(req));
        if (!user) return json(res, 401, { error: "Please sign in." });
        return json(res, 200, { user: publicUser(user) });
      }

      if (req.method === "POST" && pathname === "/api/bookings") {
        const user = userForToken(db, tokenFor(req));
        if (!user) return json(res, 401, { error: "Please sign in before booking." });
        const body = await readBody(req);
        const bus = sampleBuses.find(b => b.id === body.busId) ||
          (String(body.busId || "").endsWith("-DEMO") ? {
            ...sampleBuses[0], id: body.busId, from: cleanText(body.from, 80), to: cleanText(body.to, 80)
          } : null);
        const date = cleanText(body.date, 10);
        const seats = Array.isArray(body.seats) ? [...new Set(body.seats.map(Number))] : [];
        const passengerName = cleanText(body.passengerName, 80);
        const phone = cleanText(body.phone, 10);
        if (!bus || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < new Date().toISOString().slice(0, 10))
          return json(res, 400, { error: "Choose a valid bus and journey date (today or later)." });
        if (!passengerName || !/^\d{10}$/.test(phone)) return json(res, 400, { error: "Enter passenger name and a valid 10-digit mobile number." });
        if (!seats.length || seats.some(n => !Number.isInteger(n) || n < 1 || n > bus.seats))
          return json(res, 400, { error: "Select one or more valid seats." });
        const conflicts = db.bookings.filter(b => b.busId === bus.id && b.date === date && b.status === "CONFIRMED")
          .flatMap(b => b.seats).filter(n => seats.includes(n));
        if (conflicts.length) return json(res, 409, { error: `Seat(s) ${[...new Set(conflicts)].join(", ")} were just booked. Please choose other seats.` });
        const booking = {
          pnr: makePnr(db), userId: user.id, passengerName, phone,
          busId: bus.id, busName: bus.name, category: bus.category,
          from: cleanText(body.from || bus.from, 80), to: cleanText(body.to || bus.to, 80),
          date, depTime: bus.depTime, seats: seats.sort((a,b)=>a-b),
          amount: seats.length * bus.fare, status: "DEMO CONFIRMED",
          createdAt: new Date().toISOString(), demo: true
        };
        db.bookings.push(booking); writeDb(db);
        return json(res, 201, { booking });
      }

      if (req.method === "GET" && pathname.startsWith("/api/pnr/")) {
        const pnr = decodeURIComponent(pathname.slice("/api/pnr/".length)).toUpperCase();
        const booking = db.bookings.find(b => b.pnr === pnr);
        if (!booking) return json(res, 404, { error: "No booking found for that PNR." });
        return json(res, 200, { booking });
      }

      if (req.method === "GET" && pathname === "/api/my-bookings") {
        const user = userForToken(db, tokenFor(req));
        if (!user) return json(res, 401, { error: "Please sign in." });
        return json(res, 200, { bookings: db.bookings.filter(b => b.userId === user.id).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)) });
      }

      return json(res, 404, { error: "API endpoint not found." });
    } catch (err) {
      return json(res, 400, { error: err.message || "Request failed." });
    }
  }

  let filePath = pathname === "/" ? path.join(PUBLIC, "index.html") : path.join(PUBLIC, pathname.replace(/^\/+/, ""));
  if (!filePath.startsWith(PUBLIC)) return json(res, 403, { error: "Forbidden" });
  fs.readFile(filePath, (err, data) => {
    if (err) return json(res, 404, { error: "File not found" });
    const ext = path.extname(filePath).toLowerCase();
    const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml" };
    res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream", "X-Content-Type-Options": "nosniff" });
    res.end(data);
  });
});

server.listen(PORT, () => console.log(`Lalpari Express demo running at http://localhost:${PORT}`));
