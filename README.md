# SBN Visuals

Website, admin panel and client portal for SBN Visuals, Karachi.

| Part | Address | For |
|---|---|---|
| Website | `/` | Visitors: work, services, enquiry form |
| Admin | `/admin` | Sadiq and the team: leads, projects, calendar, delivery, invoices, site content |
| Portal | `/portal` | Clients: review cuts, approve, download, message. Sign-in by emailed link |

`client` is React and Vite. `server` is Express and MongoDB. Both read one `.env` in this folder.

## Run it on your computer

You need Node 22 or 24 and a MongoDB database.

```bash
npm install
cp .env.example .env          # then fill in MONGODB_URI
npm run seed                  # demo content, clearly marked as placeholder
npm run create-owner -- you@example.com "Your Name"
npm run dev
```

Open http://localhost:5173. If port 5000 is taken, set `PORT=5050` in `.env`, and change `API_URL` and `VITE_API_URL` to the same port.

**Atlas connection fails with `querySrv ECONNREFUSED`?** Your network does not answer the lookup that `mongodb+srv://` needs. In Atlas choose Connect, Drivers, and an older driver version (2.2.12 or later) to get the longer `mongodb://` address, and use that. Also check that your IP address is allowed under Network Access.

Tests: `npm test`. To include the database tests, set `TEST_MONGODB_URI` to a database with `test` in its name. **That database is wiped.**

## Owner guide

Sign in at `/admin`. Nothing on the site changes until you press Save or Publish.

### Add a project
1. Open **Projects** and press **New project**.
2. Write the title, pick the type, and choose a cover image and the film. You can upload from the same window.
3. Press **Save**. It is still a draft that only you can see.
4. Press **Publish**. Drag rows in the list to change the order on the site.

The first three projects in the list fill the whole screen one after another, the next four get a row with their photos beside them, and the rest go in a grid. So put your strongest films at the top. Choose the type **Reel**, or only the 9:16 format, and the project moves to the Reels section.

Delete the demo projects once you have real ones. Name a client only if they agreed to it.

### Let a client into their project room
1. Open **Clients**, then the client (or press **New client** and save).
2. Press **Get sign-in link**, then **Send on WhatsApp**. Only an owner can do this. The link works once, for 7 days.
3. Or press **Email invite**. This needs a mail provider (`RESEND_API_KEY` or `SMTP_URL`) on the API.
4. Under **Delivery**, make a project for the client and upload a version. That is what they see in the room.

Clients can also open the room from **Client login** on the site.

### Change the hero pictures and the gallery
1. Open **Hero and gallery**.
2. Press **Add hero pictures**, **Add wedding files** or **Add corporate files**. Upload from the same window, or click files already in the library.
3. Drag to change the order, press ✕ to take one out, then press **Save changes**.

With no hero pictures, the showreel plays behind the headline. The gallery is hidden while it is empty.
On the live site, uploads need the Cloudinary keys to be set on the API.

### Change pricing
1. Open **Packages** and pick one.
2. Change the starting price and what is included.
3. Switch off **Price is only indicative** once the price is final.

Add-on prices are in the same window. The enquiry form, the chat and the estimates all read from here.

### Swap the showreel
1. Open **Settings**.
2. Pick a new film under **Showreel**, and a 9:16 one under **Showreel for phones, vertical**.
3. Press **Save changes**.

An H.264 MP4 at 1080p, under about 60 MB, works best.

### Deliver to a client
1. In **Leads**, open the enquiry and press **Convert to client**. They get an email with a sign-in link.
2. In **Delivery**, open the project, upload the cut and press **Publish to client**.
3. Their timed comments arrive in **Review inbox**. Upload the next version when it is ready.
4. The client can download once they approve the cut, you tick the download box on that version, and the invoice is paid.

### Undo a mistake
Deleted items can be restored from the same list. **Audit log** shows who changed what.

## Put it online

### Website on Vercel, API on Render
Visitors only see the Vercel address. Vercel passes `/api` on to Render, so sign-in works with or without your own domain.

**1. API on Render**
1. In Render choose New, Blueprint, and pick this repository. It reads `render.yaml`. Render may ask for a payment card, even for the free plan.
2. Fill in what it asks for. `MONGODB_URI` is the Atlas address with `/sbn_visuals` before the `?`. For `CLIENT_URL` use the address you want on Vercel, such as `https://sbn-visuals.vercel.app`, with no slash at the end. Leave keys you do not have yet empty.
3. In the service open Connect, Outbound, and add those addresses in Atlas under Network Access.
4. Open `https://YOUR-API.onrender.com/api/health`. It should say `"db":"connected"`.

**2. Website on Vercel**
1. Choose Add New, Project, and import this repository. Leave the build settings alone; `vercel.mjs` holds them.
2. Add three environment variables before the first deploy:

| Name | Value |
|---|---|
| `API_ORIGIN` | The Render address, such as `https://sbn-visuals-api.onrender.com` |
| `ORIGIN_SECRET` | Copy it from Render, Environment |
| `VITE_SITE_URL` | This site's address, the same as `CLIENT_URL` |

3. Deploy. If Vercel gave you a different address, correct `CLIENT_URL` on Render and `VITE_SITE_URL` on Vercel, then redeploy both. Until they match, forms and sign-in are refused.

**3. First owner.** On Render, add `SETUP_CODE` (your own secret, 12 characters or more) and redeploy. Open `/admin` on the site, enter the code and choose your email and password. It closes by itself once an owner exists; you can then delete the variable. Or run `npm run create-owner -- you@example.com "Your Name"` on your own computer, with the same `MONGODB_URI` in `.env`.

To try both panels, run `npm run accounts -- you@example.com "Your Name"` instead. It adds the owner, a demo client with one film to review, and prints the password and the client's sign-in link in your terminal only. An owner who already exists keeps their password; `create-owner` sets a new one.

**Your own domain later:** add it in Vercel under Settings, Domains, then change `CLIENT_URL` and `VITE_SITE_URL` to it.

Render's free plan sleeps after 15 quiet minutes, so the next visitor waits about a minute, and it blocks SMTP. Use Resend for mail, and a paid plan for the real launch.

### Or one server for everything
Any host that runs Docker. The image holds the API and the site together.

```bash
docker build -t sbn --build-arg VITE_SITE_URL=https://sbnvisuals.com .
docker run -d -p 5000:5000 --env-file production.env sbn
```

In `production.env` (no quotes around values) set `CLIENT_URL` and `API_URL` to `https://sbnvisuals.com`. Leave out `CLIENT_DIST` and `ORIGIN_SECRET`. Put HTTPS in front of it. Create the first owner with `docker exec CONTAINER node server/dist/seed/create-owner.js you@example.com "Your Name"`.

### Settings the live server needs
Every variable is explained in `.env.example`.

| Setting | Without it |
|---|---|
| `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | The server will not start |
| `CLOUDINARY_*` | Uploads do not work in production |
| `RESEND_API_KEY` or `SMTP_URL` | Emails are saved to the mail log, not sent, so clients cannot get their sign-in links |
| `GEMINI_API_KEY` | AI features stay hidden. Everything else works |
| `SENTRY_DSN`, `VITE_SENTRY_DSN` | No error reports |

### Before launch
- [ ] Change the database password if it was ever shared in a chat, and allow only the server's IP addresses in Atlas
- [ ] Turn on two-step sign-in for each owner, under Account
- [ ] Verify the sending domain in Resend
- [ ] Replace the demo projects, hero pictures, gallery, showreel, prices, turnaround times, gear list and the profile PDF (`client/public/sbn-visuals-profile.pdf`)
- [ ] Add social links, the portrait and the map position in Settings
- [ ] Turn on Atlas backups and alerts. Backups need a paid cluster; on the free tier run `mongodump` on a schedule
- [ ] Point an uptime monitor at `/api/health`. It answers 503 when the database is down
- [ ] Run one copy of the API, or set `CRON_ENABLED=false` on the others

## Where things are

```
client/src/features/site     website sections
client/src/features/ai       brief builder, search, chat, references
client/src/features/admin    admin panel
client/src/features/portal   client portal
server/src/models            database
server/src/routes            API
server/src/services/ai       prompts, price checks, daily token budget
server/src/jobs              weekly digest, follow-up drafts, clean-up
```

The AI never sends a client a price that is not on the rate card, and estimates stay private until an owner approves them.
