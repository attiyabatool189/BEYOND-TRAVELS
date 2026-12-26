/**
 * API tests against a real MongoDB server.
 * They DROP the test database, so they use their own URI:
 *   MONGODB_URI_TEST (default mongodb://127.0.0.1:27017/beyondtravels_test)
 */
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const { connectDB } = require("../config/db");
const { createApp } = require("../app");
const { seedCatalog, seedAdmin } = require("../seed/seedData");
const { loadFrontendData } = require("../utils/frontendData");
const User = require("../models/User");
const Inquiry = require("../models/Inquiry");

const URI = process.env.MONGODB_URI_TEST || "mongodb://127.0.0.1:27017/beyondtravels_test";
const ENV = { sessionSecret: "test-secret-test-secret-test-secret", isProd: false, clientOrigin: "", trustProxy: 0 };
const data = loadFrontendData();

async function serve(env = ENV) {
  const server = createApp(env).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

/** A tiny browser: keeps the session cookie. */
function client(base) {
  let cookie = "";
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(base() + path, {
      method,
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body)
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (_) { /* not JSON */ }
    return { status: res.status, body: json, text, headers: res.headers, setCookie: set };
  };
  call.get = (p, h) => call("GET", p, undefined, h);
  call.post = (p, b = {}, h) => call("POST", p, b, h);
  call.put = (p, b) => call("PUT", p, b);
  call.patch = (p, b) => call("PATCH", p, b);
  call.del = (p) => call("DELETE", p);
  call.cookie = () => cookie;
  call.setCookie = (c) => { cookie = c; };
  return call;
}

const future = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const traveler = { name: "Ayesha Khan", email: "ayesha@example.com", phone: "+92 300 1234567" };
const tourBody = (extra = {}) => ({
  type: "tour", subjectId: "skardu-explorer", traveler,
  tour: { departureCity: "Lahore", travelDate: future(30), travelers: 2, travelerCategory: "individual", accommodation: "Package with hotel accommodation", roomSharing: "", services: ["Transport services"], requirements: "", questions: "" },
  ...extra
});
const hotelBody = (extra = {}) => ({
  type: "hotel", subjectId: "demo-hunza-view-demo-hotel", traveler,
  hotel: { checkIn: future(10), checkOut: future(12), guests: 2, roomPrefs: "Double room", requirements: "" },
  ...extra
});

let server, url;
const base = () => url;
const alice = client(base), bob = client(base), admin = client(base), guest = client(base);

before(async () => {
  await connectDB(URI);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
  await seedCatalog();
  process.env.ADMIN_EMAIL = "admin@test.example";
  process.env.ADMIN_PASSWORD = "Admin@12345";
  await seedAdmin();
  ({ server, url } = await serve());
});
after(async () => {
  server.close();
  await mongoose.disconnect();
});

describe("data migration", () => {
  test("every destination, package, hotel and promotion is returned exactly as in the frontend files", async () => {
    const d = (await guest.get("/api/destinations")).body.destinations;
    assert.deepEqual(d.map(({ images, ...x }) => x), data.destinations);
    assert.deepEqual((await guest.get("/api/packages")).body.packages, data.packages);
    const h = (await guest.get("/api/hotels")).body.hotels;
    assert.equal(h.length, data.hotels.length);
    data.hotels.forEach((original, i) => {
      // every original field must survive unchanged (the API may add fields with null values)
      for (const [key, value] of Object.entries(original)) assert.deepEqual(h[i][key], value, `${original.id}.${key}`);
    });
    assert.deepEqual((await guest.get("/api/promotions")).body.promotions, data.promotions);
  });

  test("demo and unverified labels are preserved", async () => {
    const { hotels } = (await guest.get("/api/hotels")).body;
    assert.ok(hotels.every((h) => h.verificationStatus === "unverified"));
    assert.deepEqual(hotels.filter((h) => h.isDemo).map((h) => h.id), ["demo-hunza-view-demo-hotel"]);
  });

  test("seeding again creates no duplicates and keeps edits", async () => {
    const Package = require("../models/Package");
    await Package.updateOne({ slug: "kumrat-valley-3d" }, { pricePerPerson: 15999 });
    await seedCatalog();
    assert.equal(await Package.countDocuments(), data.packages.length);
    assert.equal((await Package.findOne({ slug: "kumrat-valley-3d" })).pricePerPerson, 15999);
    await seedCatalog({ force: true });
    assert.equal((await Package.findOne({ slug: "kumrat-valley-3d" })).pricePerPerson, 15000);
  });

  test("single records load by original id or MongoDB id; unknown ids are 404", async () => {
    assert.equal((await guest.get("/api/packages/skardu-explorer")).body.package.pricePerPerson, 40000);
    assert.equal((await guest.get("/api/destinations/hunza")).status, 200);
    assert.equal((await guest.get("/api/hotels/hunza-luxus-hunza")).status, 200);
    const doc = await require("../models/Package").findOne({ slug: "skardu-explorer" });
    assert.equal((await guest.get(`/api/packages/${doc.id}`)).body.package.id, "skardu-explorer");
    for (const p of ["/api/packages/nope", "/api/hotels/000000000000000000000000", "/api/destinations/nope", "/api/nothing"]) {
      assert.equal((await guest.get(p)).status, 404, p);
    }
  });
});

describe("authentication", () => {
  const account = { name: "Alice Ahmed", email: "Alice@Example.com", password: "Passw0rd!" };

  test("registers, hashes the password and signs in", async () => {
    const res = await alice.post("/api/auth/register", { ...account, role: "admin" });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.email, "alice@example.com");
    assert.equal(res.body.user.role, "user", "nobody can register as admin");
    assert.ok(!res.text.includes("password") && !res.text.includes("$2"), "no hash in the response");
    assert.match(res.setCookie, /HttpOnly/);
    assert.match(res.setCookie, /SameSite=Lax/);
    const stored = await User.findOne({ email: "alice@example.com" }).select("+password");
    assert.match(stored.password, /^\$2[aby]\$12\$/);
    assert.equal((await mongoose.connection.db.collection("sessions").countDocuments()) > 0, true);
    assert.equal((await alice.get("/api/auth/me")).body.user.name, "Alice Ahmed");
  });

  test("refuses a duplicate email and invalid input", async () => {
    assert.equal((await guest.post("/api/auth/register", account)).status, 409);
    for (const [field, body] of [
      ["name", { ...account, email: "x@example.com", name: "A" }],
      ["email", { ...account, email: "not-an-email" }],
      ["password", { ...account, email: "x@example.com", password: "short1" }],
      ["password", { ...account, email: "x@example.com", password: "lettersonly" }]
    ]) {
      const res = await guest.post("/api/auth/register", body);
      assert.equal(res.status, 400);
      assert.equal(res.body.error.field, field);
    }
  });

  test("wrong password and unknown email give the same answer; injection is refused", async () => {
    const a = await guest.post("/api/auth/login", { email: "alice@example.com", password: "wrong-pass1" });
    const b = await guest.post("/api/auth/login", { email: "nobody@example.com", password: "wrong-pass1" });
    assert.equal(a.status, 401);
    assert.deepEqual(a.body, b.body);
    assert.equal((await guest.post("/api/auth/login", { email: { $ne: null }, password: "x" })).status, 400);
    assert.equal(guest.cookie(), "");
  });

  test("logout destroys the session on the server, so the old cookie stops working", async () => {
    const c = client(base);
    await c.post("/api/auth/login", { email: "alice@example.com", password: account.password });
    const old = c.cookie();
    const out = await c.post("/api/auth/logout");
    assert.equal(out.status, 200);
    assert.match(out.setCookie, /Expires=Thu, 01 Jan 1970/);
    c.setCookie(old);
    assert.equal((await c.get("/api/auth/me")).body.user, null);
    assert.equal((await c.get("/api/trips")).status, 401);
  });

  test("the session survives a server restart (it is stored in MongoDB)", async () => {
    server.close();
    ({ server, url } = await serve());
    assert.equal((await alice.get("/api/auth/me")).body.user.email, "alice@example.com");
  });

  test("private routes need a session", async () => {
    for (const [method, path] of [["GET", "/api/users/profile"], ["GET", "/api/saved-items"], ["POST", "/api/saved-items"],
      ["GET", "/api/trips"], ["POST", "/api/trips"], ["GET", "/api/inquiries"], ["POST", "/api/inquiries"], ["GET", "/api/admin/users"]]) {
      assert.equal((await guest(method, path, method === "POST" ? {} : undefined)).status, 401, `${method} ${path}`);
    }
  });

  test("five failed sign-ins are rate limited", async () => {
    const own = await serve();
    const c = client(() => own.url);
    const attempt = () => c.post("/api/auth/login", { email: "alice@example.com", password: "bad-pass1" });
    for (let i = 0; i < 5; i++) assert.equal((await attempt()).status, 401);
    assert.equal((await attempt()).status, 429);
    own.server.close();
  });

  test("profile can be updated, but not the role or email", async () => {
    const res = await alice.put("/api/users/profile", { name: "Alice A.", phone: "+92 301 7654321", role: "admin", email: "evil@example.com", preferences: { travelers: 3, departureCity: "Lahore" } });
    assert.equal(res.status, 200);
    const { user } = (await alice.get("/api/users/profile")).body;
    assert.deepEqual([user.name, user.phone, user.role, user.email, user.preferences.travelers], ["Alice A.", "+92 301 7654321", "user", "alice@example.com", 3]);
    assert.equal((await alice.put("/api/users/profile", { phone: "abc" })).status, 400);
  });
});

describe("saved items", () => {
  before(async () => { await bob.post("/api/auth/register", { name: "Bob Butt", email: "bob@example.com", password: "Passw0rd!" }); });

  test("save, list, refuse duplicates, remove", async () => {
    const first = await alice.post("/api/saved-items", { itemType: "destination", itemId: "hunza" });
    assert.equal(first.status, 201);
    assert.equal((await alice.post("/api/saved-items", { itemType: "destination", itemId: "hunza" })).status, 409);
    await alice.post("/api/saved-items", { itemType: "stay", itemId: "hunza-luxus-hunza" });
    assert.deepEqual((await alice.get("/api/saved-items")).body.savedItems.map((i) => i.itemId).sort(), ["hunza", "hunza-luxus-hunza"]);
    assert.equal((await alice.del(`/api/saved-items/${first.body.savedItem.id}`)).status, 200);
    assert.equal((await alice.del("/api/saved-items/hunza-luxus-hunza?type=stay")).status, 200);
    assert.equal((await alice.get("/api/saved-items")).body.savedItems.length, 0);
  });

  test("bad input and other people's items", async () => {
    assert.equal((await alice.post("/api/saved-items", { itemType: "car", itemId: "hunza" })).status, 400);
    assert.equal((await alice.post("/api/saved-items", { itemType: "destination", itemId: "nowhere" })).status, 404);
    const mine = (await alice.post("/api/saved-items", { itemType: "destination", itemId: "skardu" })).body.savedItem;
    assert.equal((await bob.get("/api/saved-items")).body.savedItems.length, 0);
    assert.equal((await bob.del(`/api/saved-items/${mine.id}`)).status, 404);
    assert.equal((await alice.get("/api/saved-items")).body.savedItems.length, 1);
  });
});

describe("trip plans", () => {
  let id;
  test("create: the server calculates the estimate and ignores a price from the browser", async () => {
    const res = await alice.post("/api/trips", { packageId: "skardu-explorer", travelers: 3, city: "Lahore", date: future(20), estimatedPrice: 1, estimate: { total: 1 }, user: "000000000000000000000000" });
    assert.equal(res.status, 201);
    assert.equal(res.body.trip.estimate.total, 120000);
    id = res.body.trip.id;
  });
  test("read and list", async () => {
    assert.equal((await alice.get(`/api/trips/${id}`)).body.trip.travelers, 3);
    assert.equal((await alice.get("/api/trips")).body.trips.length, 1);
  });
  test("update recalculates and keeps unsent fields", async () => {
    const res = await alice.put(`/api/trips/${id}`, { travelers: 2 });
    assert.equal(res.status, 200);
    assert.deepEqual([res.body.trip.travelers, res.body.trip.city, res.body.trip.estimate.total], [2, "Lahore", 80000]);
    const custom = await alice.put(`/api/trips/${id}`, { accommodation: "own" });
    assert.deepEqual(custom.body.trip.estimate, { status: "custom_quote", total: null });
  });
  test("validation", async () => {
    assert.equal((await alice.post("/api/trips", { packageId: "skardu-explorer", travelers: 0 })).status, 400);
    assert.equal((await alice.post("/api/trips", { packageId: "nope", travelers: 2 })).status, 404);
    assert.equal((await alice.post("/api/trips", { packageId: "skardu-explorer", travelers: 2, date: "2026-02-31" })).status, 400);
    assert.equal((await alice.get("/api/trips/not-an-id")).status, 400);
  });
  test("another user cannot read, change or delete it", async () => {
    assert.equal((await bob.get(`/api/trips/${id}`)).status, 404);
    assert.equal((await bob.put(`/api/trips/${id}`, { travelers: 5 })).status, 404);
    assert.equal((await bob.del(`/api/trips/${id}`)).status, 404);
    assert.equal((await bob.get("/api/trips")).body.trips.length, 0);
  });
  test("only the newest 30 plans are kept", async () => {
    await bob.post("/api/auth/login", { email: "bob@example.com", password: "Passw0rd!" });
    for (let i = 0; i < 32; i++) assert.equal((await bob.post("/api/trips", { packageId: "skardu-explorer", travelers: 2 })).status, 201);
    assert.equal((await bob.get("/api/trips")).body.trips.length, 30);
    for (const t of (await bob.get("/api/trips")).body.trips) await bob.del(`/api/trips/${t.id}`);
  });
  test("delete", async () => {
    assert.equal((await alice.del(`/api/trips/${id}`)).status, 200);
    assert.equal((await alice.get(`/api/trips/${id}`)).status, 404);
  });
});

describe("inquiries and contact", () => {
  let tour, hotel;
  test("tour inquiry: reference number, Pending, server-side price", async () => {
    const res = await alice.post("/api/inquiries", tourBody({ user: "000000000000000000000000", status: "Accepted", price: { total: 1 } }));
    assert.equal(res.status, 201);
    tour = res.body.inquiry;
    assert.match(tour.ref, /^TRP-\d{4}-[A-Z2-9]{6}$/);
    assert.equal(tour.status, "Pending");
    assert.equal(tour.price.total, 80000);
    assert.equal(tour.subject.destination, "Skardu");
    const stored = await Inquiry.findOne({ referenceNumber: tour.ref });
    assert.equal(String(stored.user), (await User.findOne({ email: "alice@example.com" })).id);
  });
  test("hotel inquiry and custom itinerary", async () => {
    const res = await alice.post("/api/inquiries", hotelBody());
    assert.equal(res.status, 201);
    hotel = res.body.inquiry;
    assert.match(hotel.ref, /^HTL-/);
    assert.equal(hotel.subject.isDemo, true);
    const custom = await alice.post("/api/inquiries", tourBody({ subjectId: "custom" }));
    assert.equal(custom.body.inquiry.price.status, "Custom Quote Required");
  });
  test("a retried request is stored once", async () => {
    const before = await Inquiry.countDocuments();
    const both = await Promise.all([1, 2].map(() => alice.post("/api/inquiries", hotelBody({ requestId: "retry-1" }))));
    assert.equal(both[0].body.inquiry.ref, both[1].body.inquiry.ref);
    assert.equal(await Inquiry.countDocuments(), before + 1);
  });
  test("validation", async () => {
    const h = hotelBody().hotel;
    for (const body of [
      hotelBody({ hotel: { ...h, checkOut: h.checkIn } }),
      hotelBody({ hotel: { ...h, checkIn: "2020-01-01" } }),
      hotelBody({ traveler: { ...traveler, phone: "12" } }),
      tourBody({ tour: { ...tourBody().tour, travelers: 41 } }),
      { type: "boat" }
    ]) assert.equal((await alice.post("/api/inquiries", body)).status, 400);
  });
  test("retrieval is limited to the owner", async () => {
    assert.equal((await alice.get("/api/inquiries")).body.inquiries.length, 4);
    assert.equal((await alice.get(`/api/inquiries/${tour.ref}`)).status, 200);
    assert.equal((await bob.get("/api/inquiries")).body.inquiries.length, 0);
    assert.equal((await bob.get(`/api/inquiries/${tour.ref}`)).status, 404);
    assert.equal((await bob.del(`/api/inquiries/${tour.ref}`)).status, 404);
  });
  test("owner can delete", async () => {
    assert.equal((await alice.del(`/api/inquiries/${hotel.ref}`)).status, 200);
    assert.equal((await alice.get(`/api/inquiries/${hotel.ref}`)).status, 404);
  });
  test("contact message", async () => {
    assert.equal((await guest.post("/api/contact", { name: "Sara", email: "sara@example.com", message: "Do you run tours in March?" })).status, 201);
    assert.equal((await guest.post("/api/contact", { name: "Sara", email: "sara@example.com", message: "short" })).status, 400);
  });
});

describe("admin", () => {
  test("normal users are refused on every admin route", async () => {
    for (const [method, path] of [["GET", "dashboard"], ["GET", "users"], ["GET", "inquiries"], ["GET", "messages"],
      ["PATCH", "inquiries/x/status"], ["POST", "packages"], ["PUT", "packages/x"], ["DELETE", "packages/x"],
      ["POST", "hotels"], ["PUT", "hotels/x"], ["DELETE", "hotels/x"], ["POST", "destinations"], ["PUT", "promotions/x"]]) {
      assert.equal((await alice(method, `/api/admin/${path}`, method === "GET" || method === "DELETE" ? undefined : {})).status, 403, `${method} ${path}`);
    }
  });

  test("dashboard, users, messages", async () => {
    assert.equal((await admin.post("/api/auth/login", { email: "admin@test.example", password: "Admin@12345" })).body.user.role, "admin");
    assert.equal((await admin.get("/api/admin/dashboard")).body.totals.packages, data.packages.length);
    const users = await admin.get("/api/admin/users");
    assert.equal(users.body.users.length, 3);
    assert.ok(!users.text.includes("$2"));
    const { messages } = (await admin.get("/api/admin/messages")).body;
    assert.equal(messages.length, 1);
    assert.equal((await admin.patch(`/api/admin/messages/${messages[0]._id}/status`, { status: "Read" })).body.message.status, "Read");
  });

  test("view inquiries and change a status; the user sees it", async () => {
    const { inquiries } = (await admin.get("/api/admin/inquiries?type=tour")).body;
    const target = inquiries[0];
    assert.equal((await admin.get(`/api/admin/inquiries/${target.id}`)).body.inquiry.account.email, "alice@example.com");
    assert.equal((await admin.patch(`/api/admin/inquiries/${target.id}/status`, { status: "Under Review" })).status, 200);
    assert.equal((await admin.patch(`/api/admin/inquiries/${target.id}/status`, { status: "Booked" })).status, 400);
    assert.equal((await alice.get(`/api/inquiries/${target.ref}`)).body.inquiry.status, "Under Review");
  });

  test("destination, package and hotel create / update / delete", async () => {
    const d = await admin.post("/api/admin/destinations", { name: "Test Valley", region: "Gilgit-Baltistan", description: "A destination used only by the tests.", attractions: ["One"], adventure: ["Lakes"] });
    assert.equal(d.status, 201);
    const pkg = { name: "Test Tour", group: "weekly-group", destinationIds: ["test-valley"], description: "A package used only by the tests.", durationDays: 3, pricePerPerson: 1000, departureSchedule: [{ city: "Lahore", days: ["Monday"], time: "night" }] };
    const p = await admin.post("/api/admin/packages", pkg);
    assert.equal(p.status, 201);
    assert.equal(p.body.package.couplePrice, "unavailable");
    assert.equal((await admin.post("/api/admin/packages", pkg)).status, 409);
    assert.equal((await admin.post("/api/admin/packages", { ...pkg, name: "Other", group: "luxury" })).status, 400);
    const pu = await admin.put("/api/admin/packages/test-tour", { pricePerPerson: 2000 });
    assert.deepEqual([pu.body.package.pricePerPerson, pu.body.package.departureSchedule[0].label], [2000, "Monday night"]);
    assert.equal((await admin.del("/api/admin/destinations/test-valley")).status, 409, "still used by a package");

    const h = await admin.post("/api/admin/hotels", { name: "Test Inn", region: "hunza", destinationId: "test-valley", accommodationType: "Hotel", description: "A hotel used only by the tests." });
    assert.equal(h.status, 201);
    assert.equal(h.body.hotel.verificationStatus, "unverified");
    assert.equal((await admin.put("/api/admin/hotels/test-inn", { verificationStatus: "verified" })).status, 400);
    assert.equal((await admin.put("/api/admin/hotels/test-inn", { officialUrl: "javascript:alert(1)" })).status, 400);
    assert.equal((await admin.put("/api/admin/hotels/test-inn", { pricePerNight: 5000 })).body.hotel.pricePerNight, 5000);

    assert.equal((await admin.del("/api/admin/packages/test-tour")).status, 200);
    assert.equal((await admin.del("/api/admin/hotels/test-inn")).status, 200);
    assert.equal((await admin.del("/api/admin/destinations/test-valley")).status, 200);
    assert.equal((await guest.get("/api/packages")).body.packages.length, data.packages.length);
  });

  test("editing a hotel keeps all images; moving it updates the label", async () => {
    const body = { name: "Move Inn", region: "hunza", destinationId: "hunza", destinationLabel: "Old label", accommodationType: "Hotel", description: "A hotel used only by the tests.", images: ["https://example.com/a.jpg", "https://example.com/b.jpg"] };
    assert.equal((await admin.post("/api/admin/hotels", body)).status, 201);
    await admin.put("/api/admin/hotels/move-inn", { pricePerNight: 100 });
    const Hotel = require("../models/Hotel");
    assert.equal((await Hotel.findOne({ slug: "move-inn" })).images.length, 2);
    const moved = await admin.put("/api/admin/hotels/move-inn", { destinationId: "skardu" });
    assert.deepEqual([moved.body.hotel.destination, moved.body.hotel.destinationId], ["Skardu", "skardu"]);
    await admin.del("/api/admin/hotels/move-inn");
  });

  test("deleting a package keeps users' saved plans", async () => {
    await admin.post("/api/admin/packages", { name: "Short Lived", group: "detailed", destinationIds: ["hunza"], description: "A package used only by the tests.", durationDays: 2 });
    const trip = (await alice.post("/api/trips", { packageId: "short-lived", travelers: 2 })).body.trip;
    await admin.del("/api/admin/packages/short-lived");
    assert.equal((await alice.get(`/api/trips/${trip.id}`)).status, 200);
    await alice.del(`/api/trips/${trip.id}`);
  });

  test("an active promotion is applied to the server estimate", async () => {
    const res = await admin.put("/api/admin/promotions/northern-adventure-10", { active: true, eligiblePackageIds: ["skardu-explorer"] });
    assert.equal(res.status, 200);
    const trip = await alice.post("/api/trips", { packageId: "skardu-explorer", travelers: 2 });
    assert.equal(trip.body.trip.estimate.total, 72000);
    await admin.put("/api/admin/promotions/northern-adventure-10", { active: false, eligiblePackageIds: [] });
  });

  test("an admin seed never promotes an existing normal account", async () => {
    process.env.ADMIN_EMAIL = "bob@example.com";
    await seedAdmin();
    assert.equal((await User.findOne({ email: "bob@example.com" })).role, "user");
  });
});

describe("security and failures", () => {
  test("the backend folder and secrets are not downloadable", async () => {
    for (const p of ["/backend/.env", "/backend/server.js", "/.env", "/js/../backend/.env", "/js/%2e%2e/backend/.env", "/README.md", "/.git/config"]) {
      assert.equal((await guest.get(p)).status, 404, p);
    }
    for (const p of ["/", "/index.html", "/js/app.js", "/css/styles.css"]) assert.equal((await guest.get(p)).status, 200, p);
  });
  test("security headers", async () => {
    const res = await guest.get("/");
    assert.ok(res.headers.get("content-security-policy"));
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-powered-by"), null);
  });
  test("cross-site and non-JSON writes are refused; broken JSON is a 400", async () => {
    assert.equal((await alice.post("/api/trips", {}, { Origin: "https://evil.example" })).status, 403);
    assert.equal((await alice("POST", "/api/contact", "name=x", { "Content-Type": "application/x-www-form-urlencoded" })).status, 415);
    assert.equal((await alice("POST", "/api/contact", "{oops")).status, 400);
  });
  test("production sets a Secure cookie", async () => {
    const own = await serve({ ...ENV, isProd: true, trustProxy: 1 });
    const c = client(() => own.url);
    const res = await c.post("/api/auth/login", { email: "bob@example.com", password: "Passw0rd!" }, { "X-Forwarded-Proto": "https" });
    assert.match(res.setCookie, /Secure/);
    own.server.close();
  });
  test("when the database goes away the API answers 503 instead of hanging", async () => {
    await mongoose.disconnect();
    const res = await guest.get("/api/packages");
    assert.equal(res.status, 503);
    assert.match(res.body.error.message, /database is unavailable/);
    await mongoose.connect(URI);
  });
});
