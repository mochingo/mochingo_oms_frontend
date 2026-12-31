# Mochingo order management

The website employees use for customers, products, stock, orders, payments, shipping and reports. It has no data of its own: everything comes from `mochingo_backend` at `/api/v1/oms`.

React 19, TypeScript, Vite, Tailwind v4, React Router, TanStack Query, Zustand, React Hook Form, Zod, Axios. Code is grouped by feature in `src/features/`; shared parts are in `src/components/` and `src/lib/`.

## Run it on your computer

1. Start MongoDB and the backend (`mochingo_backend`, port 5010).
2. Create the first admin (see below).
3. Copy `.env.example` to `.env.local`, then run `npm install` and `npm run dev`.
4. Open http://localhost:5174.

Checks: `npm run lint` and `npm run build` (also type-checks). Backend tests: `npm test` in `mochingo_backend`.

## First admin

OMS accounts are separate from the Mochingo portal. There is no default password. In `mochingo_backend`, with `MONGODB_URI` pointing at the right database:

```powershell
$env:OMS_ADMIN_EMAIL = 'you@example.com'
$env:OMS_ADMIN_PASSWORD = 'at least 10 characters, letters and numbers'
npm run seed:oms-admin
```

Mochingo's own products are added with `npm run seed:oms-products` (products already there are left alone).

Demo data for trying things out goes into a local database only: `npm run seed:oms-demo` with `OMS_DEMO_PASSWORD` set (the password of the two demo employees). `npm run seed:oms-demo -- --remove` takes it out again.

It uses `tsx`, a development dependency, so run it where dev dependencies are installed. Running it again never changes an existing account. The admin adds everybody else under Team; new employees choose their own password at first sign-in.

## Settings

Website (`.env.local`, or the hosting provider's build settings):

| Variable | Meaning |
|---|---|
| `VITE_API_URL` | Origin of the backend, without `/api`. Read when the site is **built**, and public. |

Backend (`mochingo_backend/.env`, all optional; `JWT_SECRET`, `MONGODB_URI` and the rest stay as they are):

| Variable | Default | Meaning |
|---|---|---|
| `CORS_ALLOWED_ORIGINS` | | Add the address of this website, e.g. `https://oms.example.com` |
| `OMS_JWT_SECRET` | derived from `JWT_SECRET` | Key for OMS sign-ins |
| `OMS_ACCESS_TOKEN_MINUTES` / `OMS_REFRESH_TOKEN_DAYS` | 15 / 7 | How long a sign-in lasts |
| `OMS_COOKIE_SAMESITE` | `lax` | Use `none` only if website and API are on different domains |
| `OMS_STORAGE_PROVIDER` | `cloudinary` if its keys are set, else `local` | Where uploaded files go |
| `OMS_UPLOAD_DIR` | `uploads/oms` | Folder for `local` |
| `OMS_MAX_UPLOAD_MB` | 15 | Largest file |

## Put it online

1. **Back up the database** (below).
2. **Backend**: `npm ci`, `npm run build`, set the variables above and `NODE_ENV=production` (sign-in cookies are then sent over HTTPS only), restart. The existing APIs are unchanged.
3. **First admin**: run the script once against the production database.
4. **Website**: `npm ci`, set `VITE_API_URL`, `npm run build`, and host `dist/` as a static site over HTTPS. Send every unknown path to `index.html`, otherwise reloading `/orders/...` gives a 404. In nginx: `try_files $uri /index.html;`.
   Do not let the host cache `index.html`, `sw.js` and `manifest.webmanifest` for long (`Cache-Control: no-cache`); files in `assets/` may be cached forever.
   Employees can install the website as an app (account menu, *Install app*). This needs HTTPS. The app keeps its own files on the phone, never orders or customers, so it needs a connection to show and save data. After a new deployment it offers an *Update* button. The service worker is `pwa/sw.js`; the development server does not use it.
5. **Domains**: put both under one domain, such as `oms.example.com` and `api.example.com`. On unrelated domains set `OMS_COOKIE_SAMESITE=none`; some browsers block such cookies, and people are then signed out on every reload.
6. **Check**: sign in, reload the page (you must stay signed in), upload a file to an order and download it again.

Good to know:

- **MongoDB**: a replica set (Atlas always is one) gives real transactions. On a single server the OMS uses locks and finishes interrupted stock changes itself, on the next start or the next change to that order.
- **Local files**: with `local` storage the folder must survive deployments and be reachable by every server. Otherwise use Cloudinary.
- **Behind a proxy**: Express does not trust proxy headers here, so the sign-in limit (100 attempts per 15 minutes) is shared by everyone behind the proxy, and activity logs show the proxy's address.

## Database

All collections start with `oms_`. Indexes, roles and settings are created before the first OMS request is answered; nothing has to be run by hand. The unique indexes matter most: they prevent duplicate customers (WhatsApp number), SKUs, order numbers, payments and stock deductions. If one cannot be created, the OMS answers with an error instead of working without it.

## Backup and recovery

- **Database**: use Atlas backups, or run `mongodump --uri "<MONGODB_URI>" --gzip --archive=oms.gz` every day and keep copies somewhere else.
- **Files**: with `local` storage, back up `OMS_UPLOAD_DIR` together with the database. Cloudinary files live in `mochingo/oms/`.
- **Restore everything from the same moment.** Orders, payments, stock and the order-number counter belong together. Restoring only some collections can give an order number that already exists or stock that does not match its history.
- **Practise**: restore into an empty test database (`mongorestore --gzip --archive=oms.gz --nsFrom "live.*" --nsTo "restore_test.*"`) and open it, before you need it.
- **Mistakes in daily work** need no restore: payments are corrected or reversed, stock is adjusted with a reason, orders are cancelled, and Team > Activity shows who changed what.
- **If somebody loses access**: an admin resets the password under Team. If no admin can sign in, run the first-admin script with another email.
