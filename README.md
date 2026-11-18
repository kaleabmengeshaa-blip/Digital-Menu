# Classic Cafe and Restaurant

A QR-based digital menu with an admin dashboard for managing menu items, photos, availability, guest feedback, and menu QR codes. Menu and admin data are stored in PostgreSQL through Prisma.

## Requirements

- Node.js 20.9 or newer
- npm
- A PostgreSQL database

## Local Setup

1. Install dependencies:

	```powershell
	npm install
	```

2. Copy `.env.example` to `.env`, then set `DATABASE_URL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `ADMIN_SESSION_SECRET`. Keep `.env` private and do not commit it.

3. Create or update the database schema:

	```powershell
	npx prisma migrate dev
	```

4. Start the development server:

	```powershell
	npm run dev
	```

Open `http://localhost:3000` for the guest menu and `http://localhost:3000/admin` for the admin dashboard.

In the admin dashboard, use **Add category** beside **Add dish** to open the category form. Food and starter items require a description; drink and beverage items do not. Delete categories from the category selector. Menu categories and dishes have independent drag-and-drop ordering controls.

Guest selections expire after 10 minutes without activity. Deleting a category or dish also removes it from saved guest selections.

Generate an admin session secret with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Use a unique password and secret in production. The admin session expires after eight hours.

## Database Seed

`prisma/seed.ts` adds missing sample categories and menu items without duplicating existing entries. Existing menu items are left unchanged:

```powershell
npx prisma db seed
```

## Checks and Production

```powershell
npm run lint
npm run build
npm start
```

For deployment, configure the same environment variables in the hosting provider and apply committed migrations with `npx prisma migrate deploy` before serving traffic.

## Optional Waiter Module

The separate waiter sign-in and orders placeholder are an optional add-on. Set `ENABLE_WAITER=true`, `WAITER_USERNAME`, and `WAITER_PASSWORD` in the deployment environment to enable `/waiter`; when the flag is missing or not `true`, `/waiter` and `/waiter/login` return 404. The waiter portal uses `ADMIN_SESSION_SECRET` (at least 32 characters) to sign its separate 12-hour session cookie. These settings are independent of admin credentials, and the admin routes and sign-in are unchanged.

## Vercel Photo Storage

Menu photos need persistent storage in production. In the Vercel project, create a **public Blob** store from the Storage tab and connect it to the project for Production and Preview. Vercel provides the token automatically. Uploads are optimized as WebP images before they are stored.
