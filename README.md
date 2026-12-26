# BEYOND TRAVELS

Travel and tour website for Northern Pakistan: the original HTML / CSS / Bootstrap 5 / Vanilla JavaScript
frontend, with a Node.js + Express + MongoDB backend in `backend/`.

## Quick start

You need **Node.js 20.19 or newer** and a **MongoDB Atlas** account (the free tier is enough).

### 1. Create the Atlas database
1. At cloud.mongodb.com create a free cluster.
2. **Database Access**: add a database user with a password.
3. **Network Access**: add your current IP address.
4. **Connect > Drivers**: copy the connection string and add a database name before the `?`, for example
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/beyondtravels?retryWrites=true&w=majority`

If the password contains characters such as `@ : / #`, URL-encode them.

### 2. Configure
```bash
cd backend
npm install
cp .env.example .env          # Windows: copy .env.example .env
```
Edit `.env`:

| Variable | Meaning |
|---|---|
| `MONGODB_URI` | your Atlas connection string |
| `SESSION_SECRET` | a long random text: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | the first administrator (8+ characters, a letter and a number) |
| `PORT` | default 5000 |
| `NODE_ENV` | `development` locally; `production` only behind HTTPS (the cookie becomes Secure) |

`.env` is listed in `.gitignore`. Never commit it.

### 3. Load the data and run
```bash
npm run seed      # copies js/data.js and js/config.js into MongoDB
npm start         # http://localhost:5000
```
Open **http://localhost:5000**. Do not double-click `index.html`: without the server the pages show the
bundled catalogue, but accounts, saving and inquiries do not work.

## Project structure
```text
index.html  css/  js/        the website (js/api.js is the one new file)
backend/
  server.js  app.js          start-up and Express setup
  config/                    environment and database connection
  models/                    Mongoose schemas
  controllers/  routes/      REST API
  middleware/                authentication, security, errors
  utils/                     validation and helpers
  seed/seedData.js           data migration and first admin
  tests/api.test.js          automated tests
  postman/                   Postman collection
```

## Data migration
`npm run seed` inserts 12 destinations, 24 packages, 47 stays and 1 promotion, keeping the original ids.
- Safe to run again: existing records are not duplicated or overwritten.
- `npm run seed -- --force` resets the seeded records to the values in the frontend files.
- A seeded record that an admin deleted is added again by the next seed.
- "unavailable" values are stored as `null` and returned as `"unavailable"`, never as 0.
- Unverified and demo hotel labels are kept.

After seeding, MongoDB is the source for the catalogue. `js/data.js` remains the seed source, still holds
the FAQs, articles and photo lists, and is shown as a fallback if the API cannot be reached.

## API
All responses are JSON. Errors look like `{ "error": { "message": "...", "field": "..." } }`.

| Method and path | Access | Notes |
|---|---|---|
| `POST /api/auth/register` | public | `name, email, password` |
| `POST /api/auth/login` | public | `email, password`; rate limited |
| `POST /api/auth/logout` | public | destroys the session |
| `GET /api/auth/me` | public | `{ user }`, or `{ user: null }` |
| `GET, PUT /api/users/profile` | user | `name, phone, preferences` |
| `GET /api/destinations`, `/:id` | public | `?region=` |
| `GET /api/packages`, `/:id` | public | `?category=&destination=` |
| `GET /api/hotels`, `/:id` | public | `?region=&destination=` |
| `GET /api/promotions` | public | |
| `GET, POST /api/saved-items` | user | `itemType` (`destination`/`stay`), `itemId` |
| `DELETE /api/saved-items/:id` | user | saved-item id, or item id with `?type=` |
| `GET, POST /api/trips` | user | `packageId, travelers, category, city, date, accommodation, room, services, budget, additionalPreferences` |
| `GET, PUT, DELETE /api/trips/:id` | owner | newest 30 plans are kept |
| `POST, GET /api/inquiries` | user | `type` (`tour`/`hotel`), `subjectId, traveler, tour` or `hotel` |
| `GET, DELETE /api/inquiries/:id` | owner | id or reference number |
| `POST /api/contact` | public | `name, email, message` |
| `GET /api/admin/dashboard`, `users` | admin | |
| `GET /api/admin/inquiries`, `/:id` | admin | `?status=&type=` |
| `PATCH /api/admin/inquiries/:id/status` | admin | Pending, Under Review, Responded, Accepted, Rejected, Cancelled |
| `GET /api/admin/messages`, `PATCH /:id/status` | admin | New, Read, Responded |
| `POST /api/admin/destinations`, `packages`, `hotels` | admin | |
| `PUT, DELETE /api/admin/destinations/:id`, `packages/:id`, `hotels/:id` | admin | |
| `PUT /api/admin/promotions/:id` | admin | switch a promotion on, choose packages |

Prices are always calculated on the server (with the same `js/pricing.js` as the browser).
An inquiry is never a confirmed booking.

## Administrator
There is no admin web page; use Postman (or Thunder Client). Sign in with `POST /api/auth/login` using the
admin account and the tool keeps the session cookie. Nobody can register as an admin. If `ADMIN_EMAIL`
already belongs to a normal account, the seed refuses to promote it.

## Testing
**Automated** (41 tests). They **drop** their test database, so never point them at real data:
```bash
# needs a local MongoDB, or set MONGODB_URI_TEST to a separate throw-away database
npm test
```
**Postman:** import `backend/postman/BeyondTravels.postman_collection.json`, set the collection variables
`adminEmail` and `adminPassword` to match your `.env`, then use *Run collection* against a seeded server.
Restart the server between repeated runs if you hit a rate limit.

## Security
bcrypt password hashes, never returned by the API; HTTP-only, SameSite cookies with sessions in MongoDB;
a new session id at sign-in; Helmet with a Content-Security-Policy; same-origin and JSON-only checks
against cross-site requests; rate limits; input and schema validation; records are always looked up by the
session's user, never by an id sent from the browser.

If you add a new external script, font or API to the frontend, allow it in `backend/middleware/security.js`.

## What changed in the frontend
No CSS or design changes. `images.js`, `pricing.js` and `data.js` are untouched.

| File | Change |
|---|---|
| `js/api.js` | new: API helper and catalogue loading |
| `js/auth.js` | real register / login / logout; demo account removed |
| `js/store.js` | signed-in data is read from and saved to the API |
| `js/inquiries.js` | inquiries are submitted to the API |
| `js/app.js` | contact form sends; save/inquiry errors shown; services restore with a saved plan |
| `js/dashboard.js` | account wording; recent inquiries listed on the overview |
| `js/nav.js`, `js/config.js`, `index.html` | wait for data, `apiBase`, load `api.js` |

Wording that said data stays "in this browser" or is a "demo" was updated because it is no longer true.
The privacy text is still a placeholder to be reviewed before a public launch.

## Limitations
- No admin web interface, password reset, password change or email notifications. New inquiries and contact
  messages are seen through the admin API.
- Inquiries are stored for BEYOND TRAVELS; nothing is sent to hotels or operators.
- Signed-out visitors' saved items stay in their browser and are not merged into an account.
- On phone widths the page scrolls sideways (the group-tours table and About section). This was already so
  in the original frontend and was left unchanged.

## Deploying
Deploy the whole folder (the server reads `js/pricing.js` and serves the site). Set the environment
variables on the host, `NODE_ENV=production`, and `TRUST_PROXY=1` if it sits behind a proxy.
Start command: `node backend/server.js` after `npm install` inside `backend/`.

If you serve the frontend from another local address (for example Live Server on `localhost:5500`), set
`CLIENT_ORIGIN` in `.env` and `apiBase: "http://localhost:5000/api"` in `js/config.js`.

## Troubleshooting
| Message | Fix |
|---|---|
| `Set MONGODB_URI and SESSION_SECRET` | create `backend/.env` |
| `Could not start the server: ... ServerSelection` | add your IP under Atlas Network Access |
| `bad auth` | wrong database user or password in the connection string |
| Sign-in says too many attempts | wait 15 minutes or restart the server |
