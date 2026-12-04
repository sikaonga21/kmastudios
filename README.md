# KMA Studios website

Portfolio, booking and admin website for **KMA Studios** (Zambia · available for travel).
Built with React + TypeScript (Vite) and a small Node/Express server that stores data in a JSON file.

## What it does

**For clients**
- Pinterest-style photo feed with category tabs: Weddings, Chilanga Mulilo, Love & Romantic, Birthday Shoots, Events, Outdoor, Makeup & Beauty, Corporate & Fashion, Celebrities, Graduation, Family, Fairytale, Maternity, Babies.
- Search, a full-size photo viewer with "Book this shoot" and "DM us on WhatsApp", and an Explore page of category covers.
- Booking form: choose the shoot, pick a date on a calendar (fully booked dates are crossed out and can't be picked), fill in details.
- After booking: a reference number (e.g. `KMA-7F3K2`), the payment options (MTN MoMo, Airtel Money, Zanaco, IZB) with copy buttons, and a button to send proof of payment on WhatsApp.
- Payments page and Contact page.

**For the team (`/admin`)**
- **Bookings**: new requests, confirm / decline / cancel, payment status (not paid / deposit / paid in full), one-tap call, WhatsApp or email to the client.
- **Calendar**: see bookings per day, mark any date as **fully booked** (with a private note), and set **shoots per day**. When confirmed bookings reach that number the date becomes fully booked automatically.
- **Categories & photos**: add, rename, describe, hide, reorder and delete categories; drag-and-drop photo uploads (large photos are resized automatically), captions, cover photo, move photos between categories.
- **Settings**: logo upload, studio details, phone, WhatsApp, email, socials, deposit message, payment options, admin password.

The site starts with soft **sample tiles** so the layout can be seen before real photos are added.
Upload your photos in Admin > Categories & photos, then press **Remove all samples**.

## Run it on your computer

1. Install **Node.js 22 LTS or newer** from https://nodejs.org (the Windows installer).
2. Open a terminal in this folder and run:

   ```
   npm install
   npm run dev
   ```

3. Open http://localhost:5173 for the website and http://localhost:5173/admin for the admin panel.

**Admin password:** `kmastudios` until you change it (Admin > Settings > Admin password).
To start with a different password, copy `.env.example` to `.env` and set `ADMIN_PASSWORD` before the first run.

## Put it online

The site needs a host that runs Node.js and keeps files between restarts (bookings and photos live in the `data` folder).
Good options: a small VPS, Railway with a volume, or Render with a persistent disk.

```
npm install
npm run build
npm start
```

`npm start` serves the website and the API together on `PORT` (default 3001).
Set `TRUST_PROXY=1` when the host puts a proxy in front of the site, and point `DATA_DIR` at the persistent disk.
**Back up the `data` folder**: it holds every booking, setting and uploaded photo.

## Project layout

```
server/        API: bookings, availability, categories, photos, settings, admin login
shared/        Types used by both the website and the server
src/           React website
  pages/       Home feed, Explore, Book, Pay, Contact
  admin/       Admin panel tabs
  components/  Masonry grid, photo viewer, calendar, payment cards, logo
  styles/      CSS
data/          Created on first run: db.json + uploads/ (not in git)
```
