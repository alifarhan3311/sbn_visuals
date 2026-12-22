# SBN VISUALS — MASTER BUILD PLAN
**Visual Production Agency Platform · MERN + AI**
Version 1.0 · Owner: Sadiq Bin Naeem · Prepared for Claude Code

---

## 0. HOW TO USE THIS FILE

Keep this file at the repo root as `PLAN.md`. It is the single source of truth.

Working rules for the implementing agent:

1. Build **one phase at a time**. Do not start a phase until the previous phase's
   acceptance criteria pass.
2. At the start of a phase, re-read sections 1–5 plus that phase's own section.
3. After each phase, run the dev server, self-review against §2 (art direction) and
   §12 (acceptance criteria), then report what was built, what was skipped and why.
4. Never invent client names, logos, testimonials, awards, prices or statistics.
   Placeholders must be labelled in data-file comments as `// PLACEHOLDER — owner to confirm`.
5. Never commit secrets. All keys come from `.env`; keep `.env.example` current.
6. Prefer boring, readable code over clever code. No premature abstraction.
7. If a requirement here conflicts with a library's reality, implement the closest
   sensible thing and flag it in the phase report — do not silently drop it.

---

## 1. CLIENT DATA (verbatim — do not alter)

| Field | Value |
|---|---|
| Business type | Visual Production Agency |
| Brand name | SBN Visuals |
| Owner | Sadiq Bin Naeem (S.B.N) — Director / Colorist |
| Phone | 0348 2830645 → `tel:+923482830645` |
| WhatsApp | `https://wa.me/923482830645` |
| Email | sadiqbinnaeem@gmail.com |
| Address | Office # 410, 4th Floor, Noor Trade Centre, Main University Rd, Block 13 A, Gulshan-e-Iqbal, Karachi |
| Google Maps | `https://maps.app.goo.gl/tdRuWkoCWnKxfMD77` |

**Services** (write the copy yourself — confident, short, no corporate filler):
commercial & brand films · product videography · event coverage · photography ·
post-production & color grading · motion graphics & VFX · social-first vertical content ·
podcast & studio setups.

All of the above lives in the database (`settings` + `services` collections) and is
seeded once. The frontend never hardcodes contact info — it reads from `/api/public/settings`.

---

## 2. CONCEPT & ART DIRECTION

### 2.1 The big idea — "THE EDIT TIMELINE"

The public site is staged inside a fictional non-linear editor called **SBN/CUT**.
The visitor is not reading a website — they are scrubbing a sequence.

Rules of the metaphor. Apply consistently; never half-way:

1. **The page IS a timeline.** A persistent bottom timeline bar shows clips (= sections).
   The playhead is bound to scroll progress. Clicking a clip scrolls to it.
2. **Top-right HUD** — live timecode (`00:00:14:07`) derived from scroll progress, FPS
   readout, a `4K · 24fps` badge, a blinking red REC dot, and the aspect-ratio switcher.
3. **Hero = Program Monitor** — viewport frame, corner brackets, dashed title-safe and
   action-safe guides, an "SBN" station bug in the corner.
4. **Section headers are clip labels** — mono, uppercase, numbered: `C01_HERO`,
   `C02_WORK`, `C03_SERVICES`, `C04_PROCESS`, `C05_STUDIO`, `C06_EXPORT`.
5. **Keyboard shortcuts actually work** (real editor keys):
   `J` scrub back · `L` scrub forward · `K` stop · `Space` auto-scroll playback ·
   `M` drop marker · `F` fullscreen hovered item · `?` shortcut overlay · `Esc` close.
   Show a dismissible hint pill on first visit; remember dismissal in `localStorage`.
6. **Contact form = Export dialog** (see §6 C06).
7. **Loader = ingest screen** — `INGESTING MEDIA… 23%` with scrolling file names.
8. **Cursor** — custom playhead cursor (thin vertical line + triangle cap) on desktop;
   becomes a `[ ]` bracket pair over work thumbnails. Disabled on touch devices.

Tone: precise, quiet, expensive. Restraint over confetti. No gimmick a real editor
wouldn't recognise.

The **admin panel and client portal do NOT use this metaphor.** They are clean, dense,
fast dashboards that share only the color tokens and the mono/grotesk type pairing.
Tools should feel like tools.

### 2.2 Palette (graded dark, never pure black)

```css
--ink:       #07080A;  /* base */
--panel:     #0E1013;  /* panels, timeline bar, cards */
--line:      #1C2026;  /* hairlines, 1px grid */
--paper:     #EDEAE3;  /* primary text, warm off-white */
--muted:     #7C838C;  /* secondary text */
--safelight: #FF3B00;  /* single hot accent — REC dot, playhead, primary CTA */
--scope:     #26E0B4;  /* secondary — ONLY in data/scope/status UI */
--warn:      #FFB300;  /* admin only — pending states */
--bad:       #FF4D5E;  /* admin only — errors, lost leads */
```

Accent budget on the public site: `--safelight` on at most **3** elements per viewport.

### 2.3 Type

- **Display** — tight grotesk (Archivo or Anton), `-0.03em` tracking, uppercase for clip titles.
- **UI / meta** — monospace (JetBrains Mono or IBM Plex Mono) for **all** timecodes, labels,
  numbers, badges, table data. Every piece of metadata is mono. This contrast is the
  entire typographic system.
- **Body** — the grotesk at normal weight, max `62ch` measure.
- Self-host fonts. `font-display: swap`. Subset to latin + latin-ext.

### 2.4 Texture & layout

- 1px hairline grid overlay at 4% opacity across the public site.
- Subtle SVG/CSS film grain, animated via `steps()`, max 3% opacity.
- No glassmorphism, no neon glow, no gradient blobs, no `rounded-2xl` on everything.
- 8px baseline grid. Expose it with a `?grid` query param for debugging.

### 2.5 Motion

- Smooth scroll via **Lenis**. All scroll animation via **GSAP + ScrollTrigger**.
- Entrance pattern: `clip-path: inset()` wipes and 1-frame cuts — **not fades**. A
  production site should *cut*. Dissolves only in the hero.
- Text reveals: per-line mask-up, `0.6s`, `power3.out`, stagger `0.04`.
- Playhead and timecode update in a **single rAF loop**, not per-element listeners.
- `prefers-reduced-motion`: disable Lenis, all pins, transforms, grain animation and
  the loader. Keep opacity transitions only. The site must stay fully usable and still
  look designed.

---

## 3. TECH STACK & REPO STRUCTURE

### 3.1 Stack

| Layer | Choice |
|---|---|
| Frontend | React 18 + Vite + TypeScript + Tailwind CSS |
| Motion | GSAP + ScrollTrigger, Lenis |
| State / data | TanStack Query + Zustand (UI state only) |
| Forms | react-hook-form + Zod |
| Backend | Node.js 20 + Express 4 + TypeScript |
| Database | MongoDB Atlas (Mongoose) + **Atlas Vector Search** |
| Media | Cloudinary — signed direct-to-cloud upload |
| Mail | Resend (or Nodemailer + SMTP fallback) + React Email templates |
| AI | Google Gemini Flash (default) · Groq (fast chat streaming, optional) |
| Auth | JWT in httpOnly cookies + refresh-token rotation |
| Jobs | `node-cron` inside the API process |
| Hosting | Frontend on Vercel/Netlify · API on Railway/Render/VPS · DB on Atlas |

No Next.js. No UI kit (no shadcn, no MUI). No headless CMS — the admin panel **is** the CMS.

### 3.2 Repo structure

```
sbn-visuals/
├── PLAN.md                     ← this file
├── package.json                ← npm workspaces root
├── client/                     ← public site + admin + portal (one Vite app, code-split)
│   ├── src/
│   │   ├── app/                routes, providers, router
│   │   ├── features/
│   │   │   ├── site/           public site sections
│   │   │   ├── admin/          admin panel
│   │   │   ├── portal/         client portal
│   │   │   └── ai/             brief builder, concierge, semantic search UI
│   │   ├── components/         timeline/ hud/ work/ ui/ forms/ tables/
│   │   ├── hooks/              useScrollProgress useKeyboardShortcuts useReducedMotion
│   │   │                       useCopy useHoverScrub useConnection useIntent
│   │   ├── lib/                api.ts gsap.ts lenis.ts format.ts analytics.ts
│   │   ├── types/              shared TS types (mirror server models)
│   │   └── styles/             globals.css (tokens as CSS vars)
│   └── public/                 reel.mp4 poster.avif sbn-visuals-profile.pdf
├── server/
│   ├── src/
│   │   ├── index.ts            express bootstrap
│   │   ├── config/             env.ts (Zod-validated), db.ts, cloudinary.ts
│   │   ├── models/             mongoose schemas (§4)
│   │   ├── routes/             public/ admin/ client/ ai/ webhooks/
│   │   ├── controllers/
│   │   ├── services/           ai/ mail/ media/ quote/ vector/ pdf/
│   │   ├── middleware/         auth.ts rbac.ts validate.ts rateLimit.ts error.ts audit.ts
│   │   ├── jobs/               cron tasks
│   │   └── utils/
│   └── seed/                   seed.ts — services, packages, settings, demo projects
└── .env.example
```

Shared types live in `client/src/types` and are mirrored manually from server models.
Keep them in sync; a mismatch is a bug.

---

## 4. DATA MODELS

All documents get `createdAt`, `updatedAt`, and soft delete via `deletedAt: Date | null`.
Never hard-delete anything except expired tokens and analytics events older than 18 months.

```ts
// ── users (admin side) ──────────────────────────────────────────────
User {
  name, email (unique, lowercase), passwordHash,
  role: 'owner' | 'editor',
  twoFactorEnabled: boolean, twoFactorSecret?,
  lastLoginAt, sessions: [{ id, ip, userAgent, createdAt, lastSeenAt }],
  isActive: boolean
}

// ── clients (portal side, passwordless) ─────────────────────────────
Client {
  name, company, email (unique), phone, whatsapp,
  notes,                               // internal, never shown to client
  tags: [String],
  portalEnabled: boolean,
  lastSeenAt,
  totalBilled: Number,                 // derived, recomputed on invoice change
  source: 'lead' | 'referral' | 'manual'
}

// ── magicTokens (portal login + expiring download links) ────────────
MagicToken {
  tokenHash, purpose: 'login' | 'download',
  clientId?, deliverableId?,
  expiresAt (TTL index), usedAt, ip
}

// ── media (Cloudinary assets) ───────────────────────────────────────
Media {
  publicId, url, secureUrl, resourceType: 'image' | 'video',
  format, width, height, duration, bytes,
  variants: [{ label: '4k'|'1080'|'720'|'vertical', url, bytes }],
  posterUrl, alt, caption,
  aiGenerated: { alt?: String, tags?: [String] },
  uploadedBy (User), usedIn: [{ model, docId }]
}

// ── projects (portfolio) ────────────────────────────────────────────
Project {
  title, slug (unique), clientName, clientId?,
  summary, brief, role: [String], credits: [{ name, role }],
  type: 'brand-film'|'product'|'event'|'photography'|'motion'|'vertical'|'podcast',
  categories: [String], tags: [String],
  year, durationSeconds,
  aspectRatios: ['16:9'|'9:16'|'1:1'],
  cover (Media), reel (Media), stills: [Media],
  grade: { before (Media), after (Media) },     // before/after slider pair
  featured: boolean, order: Number,
  status: 'draft'|'published'|'archived',
  seo: { title, description, ogImage },
  embedding: [Number],                          // Atlas Vector Search
  embeddingText,                                // what was embedded, for debugging
  stats: { views: Number, opens: Number }
}

// ── services / packages / gear / faqs ───────────────────────────────
Service {
  name, slug, blurb, deliverables: [String], turnaround,
  params: [{ label, value }],                   // the fake "plugin" knobs
  icon, order, isActive, embedding: [Number]
}

Package {
  name, tier: 1|2|3, startingPricePKR, currency: 'PKR',
  includes: [String], excludes: [String],
  revisionsIncluded: Number, deliveryDays: Number,
  addOns: [{ name, pricePKR, description }],
  order, isActive, isPlaceholderPricing: boolean  // true until owner confirms
}

Gear { category: 'camera'|'lens'|'light'|'audio'|'grade'|'other', name, note, order }

Faq { question, answer, order, isActive, embedding: [Number] }

// ── leads (sales pipeline) ──────────────────────────────────────────
Lead {
  name, email, phone, company,
  serviceSlug, packageTier?, budgetRange, shootDate, locationCount,
  message,
  brief: {                                      // from the AI Brief Builder
    objective, audience, deliverables: [String], formats: [String],
    shotTypes: [String], references: [String], timeline, rawInput,
    generatedAt, model
  },
  estimate: { minPKR, maxPKR, confidence: 'low'|'medium'|'high', rationale, approvedByAdmin: boolean },
  recommendedAddOns: [{ name, pricePKR, reason }],
  score: Number,                                // 0-100, AI-assisted
  scoreFactors: [String],
  status: 'new'|'contacted'|'quoted'|'won'|'lost',
  lostReason?,
  source: { utmSource, utmMedium, utmCampaign, referrer, landingPath, intent },
  notes: [{ body, author (User), createdAt }],
  convertedClientId?, convertedProjectId?,
  followUpAt
}

// ── bookings (shoot calendar) ───────────────────────────────────────
Booking {
  clientId?, leadId?, title,
  start, end, allDay,
  location, crew: [String], gear: [String],
  status: 'tentative'|'confirmed'|'completed'|'cancelled',
  callSheet: { generatedAt, body, pdfUrl },
  notes
}

// ── clientProjects (delivery workspace) ─────────────────────────────
ClientProject {
  clientId, projectId?,                         // link to portfolio entry when published
  title, description,
  stage: 'pre-pro'|'shoot'|'edit'|'grade'|'deliver'|'complete',
  stageHistory: [{ stage, enteredAt, by }],
  expectedDeliveryAt,
  packageTier, revisionsIncluded, revisionsUsed,
  contract: { terms, acceptedAt, acceptedByEmail, acceptedIp },
  assets: [Media],                              // client-uploaded brand kit, scripts
  statusSummary: { text, generatedAt },         // AI-written, human-editable
  isArchived: boolean
}

// ── deliverables (versioned cuts) ───────────────────────────────────
Deliverable {
  clientProjectId, version: Number, label,      // 'v1', 'v2 — color pass'
  media (Media), posterUrl, durationSeconds,
  notesFromTeam,
  changeSummary: { text, generatedAt, model },  // AI "what changed in v3"
  status: 'in-review'|'changes-requested'|'approved',
  approvedAt, approvedByEmail,
  downloadEnabled: boolean,
  subtitles: [{ lang: 'en'|'ur', srtUrl, burnedInUrl }]
}

// ── reviewComments (timestamped video review) ───────────────────────
ReviewComment {
  deliverableId, authorType: 'client'|'team', authorName, authorEmail,
  timecodeSeconds, timecodeDisplay,             // '00:01:24'
  body,
  annotation?: { type: 'rect'|'arrow'|'freehand', points: [[x,y]], color },
  status: 'open'|'resolved',
  resolvedBy, resolvedAt,
  replies: [{ authorType, authorName, body, createdAt }],
  taskGroup?: 'color'|'audio'|'cut'|'graphics'|'other',   // AI-assigned
  priority?: 'high'|'medium'|'low'                        // AI-assigned
}

// ── invoices ────────────────────────────────────────────────────────
Invoice {
  number (unique, e.g. 'SBN-2026-014'),
  clientId, clientProjectId?,
  items: [{ description, qty, unitPricePKR, totalPKR }],
  subtotalPKR, discountPKR, totalPKR,
  advancePercent, advancePaidPKR,
  status: 'draft'|'sent'|'partial'|'paid'|'void',
  issuedAt, dueAt, paidAt,
  paymentNote,                                  // bank / Easypaisa / JazzCash details
  pdfUrl
}

// ── testimonials & clients strip ────────────────────────────────────
Testimonial { clientName, company, body, rating, projectId?, isApproved, order }
ClientLogo   { name, logo (Media), url, order, isActive }

// ── settings (singleton) ────────────────────────────────────────────
Settings {
  brandName, ownerName, tagline,
  phone, whatsapp, email, address, mapsUrl, geo: { lat, lng },
  socials: [{ platform, url }],
  showreel (Media), deckPdfUrl,
  sectionOrder: [String], sectionVisibility: { [key]: boolean },
  announcement: { text, isActive, href },
  seo: { title, description, ogImage },
  maintenanceMode: boolean,
  ai: { enabled: boolean, dailyTokenBudget: Number, tokensUsedToday: Number, resetAt }
}

// ── analytics & audit ───────────────────────────────────────────────
Event {
  name: 'reel_play'|'work_open'|'whatsapp_click'|'deck_download'|'form_submit'
      |'brief_started'|'brief_completed'|'ai_search'|'addon_viewed'|'addon_accepted',
  path, projectId?, serviceSlug?, sessionId, meta, ip (hashed), userAgent
}

AuditLog { actor (User), action, model, docId, before, after, ip }

AiUsage { feature, model, promptTokens, completionTokens, costUsd, latencyMs, ok, errorCode, sessionId }
```

### 4.1 Indexes

- `Project`: `slug` unique · `{ status, featured, order }` · text index on title+summary+tags
- `Project.embedding`: Atlas Vector Search index `vector_projects`, 768 dims, cosine
- `Service.embedding`, `Faq.embedding`: same pattern (`vector_knowledge`)
- `Lead`: `{ status, createdAt }` · `{ score: -1 }` · `email`
- `ReviewComment`: `{ deliverableId, timecodeSeconds }`
- `MagicToken`: TTL on `expiresAt`
- `Event`: `{ name, createdAt }`, TTL 18 months

---

## 5. API SURFACE

Base: `/api`. All responses `{ ok: boolean, data?, error?: { code, message, details? } }`.
Every input validated with Zod. Every mutating admin route writes an `AuditLog`.

```
PUBLIC  (no auth, rate-limited)
GET    /public/settings
GET    /public/projects            ?type&tag&ratio&featured&page&limit
GET    /public/projects/:slug
GET    /public/services
GET    /public/packages
GET    /public/gear
GET    /public/faqs
GET    /public/testimonials
GET    /public/availability        → blocked dates from confirmed bookings
POST   /public/leads               → create lead (honeypot + rate limit + Zod)
POST   /public/newsletter
POST   /public/events              → analytics beacon (fire-and-forget)
POST   /public/moodboard           → save shortlist, return share slug
GET    /public/moodboard/:slug

AI      (public, hard rate-limited, budget-capped)
POST   /ai/brief                   → SSE stream: structured brief from free text
POST   /ai/brief/voice             → audio upload → transcript → brief
POST   /ai/search                  → semantic project search (Atlas Vector Search)
POST   /ai/concierge               → SSE RAG chat, grounded on services/packages/faqs
POST   /ai/references              → analyse reference images/links → style breakdown
POST   /ai/teaser                  → 3-shot concept teaser (max 1 per session)
POST   /ai/estimate                → budget range from brief (NEVER final, needs approval)
POST   /ai/addons                  → add-on recommendations for a brief

AUTH
POST   /auth/login                 → admin email+password (+2FA)
POST   /auth/refresh
POST   /auth/logout
POST   /auth/magic-link            → client portal: send login link
POST   /auth/magic-verify          → exchange token for portal session
GET    /auth/me

ADMIN   (JWT + role guard)
CRUD   /admin/projects             + POST /:id/reorder, /:id/publish, /:id/embed
CRUD   /admin/services /packages /gear /faqs /testimonials /client-logos
GET    /admin/media  POST /admin/media/sign  DELETE /admin/media/:id
POST   /admin/media/:id/ai-metadata        → alt, tags, title, description
CRUD   /admin/leads                + PATCH /:id/status, POST /:id/notes
POST   /admin/leads/:id/reply-draft        → AI reply in owner's tone
POST   /admin/leads/:id/convert            → create Client + ClientProject
POST   /admin/leads/:id/estimate/approve
CRUD   /admin/clients /client-projects /bookings /invoices
POST   /admin/bookings/:id/call-sheet      → AI call sheet + PDF
POST   /admin/client-projects/:id/stage
POST   /admin/deliverables                 + PATCH /:id, POST /:id/subtitles
POST   /admin/deliverables/:id/change-summary
GET    /admin/review/:deliverableId/tasks   → AI-grouped task list from comments
GET    /admin/dashboard                     → counts, pipeline, top projects
GET    /admin/analytics                     ?range
GET    /admin/ai-usage
GET    /admin/audit
GET/PUT /admin/settings
POST   /admin/revive                        → dormant-client outreach drafts

CLIENT PORTAL  (magic-link session)
GET    /client/me
GET    /client/projects
GET    /client/projects/:id
POST   /client/projects/:id/assets          → signed upload
POST   /client/projects/:id/contract/accept
GET    /client/deliverables/:id
POST   /client/deliverables/:id/approve
POST   /client/deliverables/:id/request-changes
GET    /client/deliverables/:id/download     → short-lived signed URL
CRUD   /client/comments                      → timestamped review comments
POST   /client/comments/:id/replies
GET    /client/invoices  GET /client/invoices/:id/pdf
GET    /client/messages  POST /client/messages
```

---

## 6. PUBLIC SITE SPEC

### C00 — Ingest loader
Fake media ingest with file names like `SBN_A001_C023.MOV`. Exits with a 1-frame white
flash. Skipped on repeat visits (`sessionStorage`) and under reduced-motion.

### C01 — Hero / Program Monitor
- Viewport frame with looping muted showreel (`settings.showreel`, poster preloaded).
- Headline reads like a slate: `SBN VISUALS` / `SCENE 01 — KARACHI` / `WE SHOOT, CUT, AND GRADE.`
- CTAs: `► PLAY SHOWREEL` (modal) and `START A PROJECT` (→ AI Brief Builder).
- Scroll cue is a playhead arrow, not a mouse icon.
- **Showreel modal**: custom controls — progress bar, timecode readout, mute toggle,
  `F` fullscreen, `Esc` close, focus-trapped.
- **Adaptive hero**: if an intent is known (UTM, prior session, brief keywords), swap the
  reel and headline variant — e.g. vertical-first visitors see the 9:16 reel.

### C02 — Work / Media Bin
- Toggle **BIN view** (list rows, mono columns: ID · CLIENT · TYPE · DURATION · YEAR) and
  **GRID view** (thumbnails).
- **Scrub-on-hover** — hovering a bin row shows a floating preview following the cursor;
  horizontal mouse position inside the row scrubs `video.currentTime`. This is the site's
  signature interaction: implement with a single rAF loop, no layout thrash, preload
  `metadata` only.
- Clicking opens a full-bleed case study overlay: brief, role, stills strip, credits, and
  a **before/after grade slider** (draggable divider, arrow-key accessible).
- **Aspect-ratio switcher** `16:9 / 9:16 / 1:1` in the HUD re-frames the grid and hero.
- Separate **VERTICAL / REELS** sub-grid in 9:16.
- **AI search bar**: "describe what you need" → semantic results with a match reason line.
- **Shortlist / moodboard**: star any project, then "share my moodboard" generates a link.

### C03 — Services / Effects Rack
- A stack of "plugin modules": each service is a rack unit with a label, a fake parameter
  row (knobs/sliders reacting to hover), and an expand toggle revealing deliverables and
  turnaround — not paragraphs of fluff.
- Each service CTA links to `/#export?service=<slug>` and pre-selects the form's CODEC field.
- **Rate card**: 3 tiers from `packages`, "starting from" PKR. If
  `isPlaceholderPricing` is true, render a small `INDICATIVE` badge.

### C04 — Process / Sequence
Horizontal scroll-pinned sequence: PRE-PRO → SHOOT → EDIT → GRADE → DELIVER. Each step is
a clip on a mini-timeline that fills with scroll; keyframe diamonds animate between steps.
Collapses to a vertical stack on mobile and under reduced-motion.

### C05 — Studio / Who
- Sadiq Bin Naeem, Director / Colorist. Portrait in a 4:5 frame with corner brackets and
  a mono caption block, contact-sheet style.
- Gear list as a mono two-column table from `gear`.
- Address block + styled static map card linking out to the Maps URL. **No render-blocking
  iframe.**
- `DOWNLOAD DECK` → `settings.deckPdfUrl` (ship a placeholder PDF, document replacement).

### C06 — Export / Contact
- Form styled as export settings: `PROJECT NAME` · `CODEC` (service) · `BITRATE` (budget) ·
  `SHOOT DATE` (availability-aware, blocked dates disabled) · `DESTINATION` (email) ·
  `PHONE` · `NOTES`.
- Prefilled from the AI brief when the visitor came through the Brief Builder.
- **Add-on recommender** appears above the submit button once a service is chosen.
- Submit reads `START RENDER` → fake render log (`Analyzing… Encoding… Writing file…`) with
  a progress bar → `RENDER COMPLETE — we'll reply within 24h`.
- Honeypot field + client-side throttle + server rate limit. Graceful error state with a
  `mailto:` fallback.
- Direct lines — phone, WhatsApp, email, address — each a mono row with a copy button
  showing `COPIED ✓` for 1.2s.
- **Sticky WhatsApp CTA** site-wide, prefilled:
  `Salam, SBN Visuals — I need a [service] shoot`.
- Footer = sequence-end slug frame: `END OF SEQUENCE — SBN VISUALS`, © year, tiny credits.

### 404
Slate screen: `SCENE NOT FOUND — TAKE 2`, with a `► RETAKE` button to home.

---

## 7. ADMIN PANEL SPEC

Route `/admin`. Clean dense dashboard — **no timeline metaphor**. Sidebar + topbar, data
tables with sticky headers, keyboard-first (`/` focuses search, `n` new record, `Esc` closes
drawers). All destructive actions require typed confirmation.

### 7.1 Dashboard
New leads (7d) · pipeline by stage · active client projects by stage · pending approvals ·
unresolved review comments · bookings this week · revenue this month (invoices `paid`) ·
top-clicked projects · AI usage vs daily budget.

### 7.2 Projects
Table with filters (status, type, year, ratio, featured). Drawer editor with: all fields from
§4, media pickers, drag-to-reorder stills, grade before/after pair, credits repeater,
SEO block, publish/draft/archive, duplicate, soft delete + restore.
On save → regenerate `embedding` from title + summary + brief + tags.
`AI METADATA` button fills title, description, tags, alt text and suggests a thumbnail
timestamp; the owner edits before saving.

### 7.3 Media library
Grid with filters, drag-and-drop upload to Cloudinary via signed direct upload (video bytes
never pass through the API). Auto-generate poster, WebM/MP4 variants, AVIF/WebP posters.
Shows `usedIn` references; blocks deletion of in-use assets with a clear message.

### 7.4 Content
Services, Packages (with add-ons), Gear, FAQs, Testimonials (approve before publish),
Client logos. All with drag-order and active toggles.

### 7.5 Leads
- **Kanban pipeline** `NEW → CONTACTED → QUOTED → WON → LOST`, drag between columns.
- Row detail: full brief, estimate, recommended add-ons, score + factors, UTM source,
  internal notes thread.
- Quick actions: one-click WhatsApp deep link, email reply with saved templates,
  **AI reply draft** in the owner's tone, CSV export, duplicate detection badge.
- `CONVERT` → creates `Client` + `ClientProject` + optional `Booking`, and sends the
  portal magic link.
- Estimate approval gate: the AI range is visible to admin only until `approvedByAdmin`.

### 7.6 Bookings / calendar
Month + week views. Create from a lead or client. Conflict detection ("already booked"),
crew and gear assignment, status flow, **AI call-sheet generator** → editable → PDF.

### 7.7 Clients & delivery
- Client list with portal access toggle, resend invite, last seen.
- `ClientProject` workspace: stage control with history, expected delivery, revisions used
  vs included (hard-warn on exceeding), client-uploaded assets, contract terms.
- Deliverables: upload new version, label, team notes, enable/disable download,
  **AI change summary** between versions, subtitle generation (EN + UR).
- **Review inbox**: all client comments across projects, filter by open/resolved,
  `AI TASK LIST` groups them by color/audio/cut/graphics with priority. Reply inline.

### 7.8 Invoices
Line-item builder, PKR totals, advance %, status flow, PDF export, email to client,
payment note (bank / Easypaisa / JazzCash). Revenue roll-up feeds the dashboard.

### 7.9 Settings & ops
Brand + contact + socials + geo · showreel and deck swap · section order and visibility ·
announcement bar · SEO defaults · maintenance mode · AI toggle and daily token budget ·
users and roles · session list with force-logout · audit log viewer · analytics with event
funnel · AI usage log with cost.

### 7.10 Insight digest
Weekly digest (cron + email): leads by service, conversion rate, most-opened projects,
stale leads needing follow-up, upcoming shoots, overdue invoices.

---

## 8. CLIENT PORTAL SPEC

Route `/portal`. Calm, simple, mobile-first — clients will open this on a phone.

### 8.1 Access
Passwordless. Enter email → magic link (15-min expiry, single use) → httpOnly session
cookie (30 days, sliding). No passwords anywhere. Rate-limit link requests per email and IP.

### 8.2 Project dashboard
Stage tracker `PRE-PRO → SHOOT → EDIT → GRADE → DELIVER` with progress and expected
delivery date. An AI-written, human-editable one-liner: *"Grade in progress — v2 lands
Thursday."* Revisions used vs included shown plainly.

### 8.3 Review room (the centrepiece)
- Player per version with custom controls and a **timecode comment composer**: pause, type,
  comment anchors to that exact second.
- Optional **frame annotation** — rectangle, arrow, freehand over the paused frame.
- Comment list sorted by timecode; clicking a comment seeks the player there.
- Threaded replies, resolve/unresolve, filter by open.
- **Version switcher** `v1 / v2 / v3` with an `APPROVED` badge on the accepted cut and an
  AI "what changed" summary.
- `APPROVE` and `REQUEST CHANGES` buttons; approving locks further comments on that version
  and notifies the team.
- **Vague-feedback helper**: when a comment is non-specific ("make it punchier"), offer
  concrete options (cut 0.4s earlier · lift the bass · 12% faster pacing) and let the client
  pick — the picked version is what gets saved.

### 8.4 Deliverables
Final files with resolution variants (4K / 1080 / vertical cut), download via short-lived
signed URLs, subtitles (EN + UR, SRT and burned-in), download disabled until the invoice
status allows it (configurable per project).

### 8.5 Everything else
- **Asset upload** — brand kit, logos, scripts, reference videos.
- **Shoot schedule** — call sheet, location, timings, crew.
- **Invoices** — view, PDF download, payment status, payment instructions.
- **Contract accept** — scope and terms with tick-accept, timestamp and IP recorded
  (lightweight, not full e-sign).
- **Messages** — one simple thread per project so feedback stops scattering across WhatsApp.
- **Notifications** — email on new version, comment reply, stage change, invoice issued.

---

## 9. AI LAYER SPEC

### 9.1 Non-negotiable rules

1. **All AI calls run server-side** under `/api/ai/*`. No provider key ever reaches the browser.
2. **Grounding** — prices, packages, availability, turnaround and contact details always come
   from the database and are injected into the prompt. The model may rephrase them; it may
   **never** generate a number.
3. **No fabrication** — the model must not invent clients, credentials, awards, or past work.
   System prompts state this explicitly, and outputs are schema-validated with Zod.
4. **Human gate on money** — AI estimates are admin-only until `approvedByAdmin` is true.
   No quote, invoice or commitment is ever sent to a client by AI alone.
5. **Graceful degradation** — if AI is disabled, over budget, or erroring, every flow falls
   back to the normal form/manual path. The site never blocks on AI.
6. **Cost control** — per-IP and per-session rate limits, response caching keyed on a hash of
   the normalized input, a daily token budget in `settings.ai`, and an `AiUsage` row for every
   call with tokens, cost and latency.
7. **Safety** — prompt-injection filter on user text and any fetched reference content,
   profanity filter, PII masked in logs, max input length enforced.
8. **Output contract** — every AI endpoint returns schema-validated JSON (or a typed SSE
   stream). Retry once on parse failure, then fall back to the manual path.

### 9.2 Acquisition — cater to a new visitor

| Feature | Behaviour |
|---|---|
| **Creative Brief Builder** | Free text or voice in Urdu/English/Roman Urdu → structured brief: objective, audience, deliverables, formats, shot types, references, timeline. Asks at most 3 clarifying questions, one at a time. Ends with recommended package + indicative range + `SEND TO SBN`, which creates the lead. Streams via SSE. |
| **Voice brief** | Mic capture → Gemini/Whisper transcription → same brief pipeline. 90s cap. |
| **Semantic work search** | Visitor describes a need → Atlas Vector Search over `Project.embedding` → ranked results with a one-line match reason. Falls back to text search if vector search fails. |
| **Adaptive homepage** | Intent derived from UTM, landing path, first click and brief keywords → stored in a cookie-backed `intentProfile` → hero reel variant, section order, CTA copy. Never more than one swap per visit; always reversible by the visitor. |
| **Reference analyzer** | Visitor uploads stills or pastes links → vision model returns lighting, grade, pacing and shot-type breakdown + "how we'd shoot this" + matching past work. Max 4 images. |
| **Concept teaser** | A 3-shot concept + hook line for the visitor's brand. **Max 1 per session**, clearly framed as a starting idea, ends with a CTA for the full treatment. |
| **Concierge chat** | RAG over services, packages, FAQs, gear and published projects. Qualifies, answers, books a slot, hands off to WhatsApp. Refuses to speculate outside the knowledge base; says "let me get Sadiq to confirm" and offers to capture the question as a lead. |

### 9.3 Revenue — upselling

| Feature | Behaviour |
|---|---|
| **Add-on recommender** | After a brief or service selection: "projects like yours also added…" with 2–4 add-ons, each with a DB price and a one-line reason. Logs `addon_viewed` / `addon_accepted`. |
| **Package nudge** | If brief scope exceeds the chosen tier, suggest an upgrade with the concrete reason ("3 locations; Starter includes 1"). Honest, never pushy, dismissible. |
| **Quote estimator** | Range from locations, crew days, deliverables, VFX load and timeline, with a `confidence` field and written rationale. Admin-only until approved. |
| **Post-delivery upsell** | On project completion, suggest follow-on work (vertical cuts pack, 30s cutdown, BTS reel) with a one-click quote request in the portal. |
| **Dormant-client revive** | Cron finds clients idle 60/90 days; AI drafts personalized outreach using past projects and the local calendar (Ramadan, Eid, Independence Day, new-year campaigns). **Drafts only** — Sadiq reviews, edits, then sends or opens WhatsApp. |
| **Lead scoring** | 0–100 from budget signal, timeline urgency, brief completeness, repeat visits, service margin. Returns the factor list so the score is explainable. High scores trigger an instant alert. |

### 9.4 Delivery — client experience & team time

| Feature | Behaviour |
|---|---|
| **Comment → task list** | Groups review comments into color / audio / cut / graphics, merges duplicates, assigns priority, outputs a clean ordered edit list with timecodes. Biggest time saver in the system. |
| **Vague-feedback translator** | Turns "make it punchier" into concrete options for the client to pick (see §8.3). |
| **Version diff summary** | One paragraph on what changed between versions, from team notes + resolved comments. |
| **Auto captions & subtitles** | Transcribe each deliverable → EN + UR SRT + burned-in variant. Sellable as an add-on. |
| **Smart cutdown suggestions** | Propose timecodes for 30s / 15s / 9:16 hook versions from the master. Editor approves before anything renders. |
| **Status summarizer** | Human-sounding project status line from stage + dates, editable by admin. |

### 9.5 Admin productivity

Shot list + gear + crew generator from a brief · treatment and proposal writer → PDF ·
reply drafts in the owner's tone (few-shot from past replies) · auto project metadata
(title, description, tags, alt text, thumbnail timestamp) · weekly insight digest ·
pricing sanity check that flags underpriced quotes against past won deals.

### 9.6 Implementation notes

```
Default model     Gemini Flash (cheap, vision + audio)
Fast chat         Groq (optional, streaming concierge)
Embeddings        768-dim text embeddings → Atlas Vector Search
                  indexes: vector_projects, vector_knowledge
Streaming         SSE for brief builder + concierge
Prompts           server/src/services/ai/prompts/*.ts — versioned, one file per feature,
                  each with its Zod output schema beside it
Caching           hash(normalizedInput + promptVersion) → cached response, 7-day TTL
Re-embedding      on project/service/faq save, and a nightly cron for drift
Fallbacks         vector search → text search; AI brief → plain form;
                  concierge → WhatsApp handoff
```

---

## 10. SECURITY, PERFORMANCE, SEO, A11Y

**Security**
JWT access (15m) in httpOnly cookie + refresh rotation with reuse detection · RBAC
middleware on every admin route · Zod on every input · `helmet` · CORS whitelist ·
rate limits on auth, public forms and all AI routes · Atlas IP allowlist and a separate
read-only user for analytics queries · Cloudinary signed uploads with type and size limits ·
no secrets in the client bundle · dependency audit in CI.

**Performance**
Ship WebM + MP4, posters in AVIF/WebP · lazy-load all work media · preload only the hero
poster · `content-visibility: auto` on offscreen sections · route-level code splitting
(`site` / `admin` / `portal` are separate chunks) · on slow connections
(`navigator.connection.saveData` or `effectiveType` 2g/3g) replace autoplay video with
poster + `TAP TO PLAY` · target Lighthouse ≥ 90 performance.

**SEO**
Per-route title/meta/OG · `LocalBusiness` JSON-LD using the real address, phone and geo ·
`VideoObject` schema on case studies · `sitemap.xml` generated from published projects ·
`robots.txt` · canonical URLs · per-case-study OG images.

**Accessibility**
Semantic landmarks · `focus-visible` rings in `--safelight` · focus-trapped overlays with
`Esc` · decorative layers `aria-hidden` · real `<label>`s, not placeholder-only · AA contrast
on all text · keyboard-operable grade slider, review player and timeline · full
`prefers-reduced-motion` path · target Lighthouse a11y ≥ 95.

---

## 11. ENVIRONMENT VARIABLES

```bash
# server
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173
MONGODB_URI=
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
COOKIE_DOMAIN=localhost

CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

RESEND_API_KEY=
MAIL_FROM="SBN Visuals <noreply@sbnvisuals.com>"
OWNER_NOTIFY_EMAIL=sadiqbinnaeem@gmail.com

AI_ENABLED=true
GEMINI_API_KEY=
GROQ_API_KEY=
AI_DAILY_TOKEN_BUDGET=2000000

TELEGRAM_BOT_TOKEN=        # optional lead alerts
TELEGRAM_CHAT_ID=

# client (VITE_ prefix only — never put secrets here)
VITE_API_URL=http://localhost:5000/api
VITE_ANALYTICS_DOMAIN=
```

---

## 12. PHASE-WISE BUILD PLAN

### PHASE 0 — Foundation
Monorepo with npm workspaces · Vite+React+TS+Tailwind client · Express+TS server ·
Zod-validated env config · Mongoose connection to Atlas · design tokens, fonts, grid and
grain layers · base layout shell (HUD, timeline bar, custom cursor, Lenis + GSAP context,
reduced-motion gate) · error middleware · `/api/health`.

**Done when:** both apps run, `/api/health` returns ok, tokens and fonts render, reduced-motion
disables motion, `npm run build` passes with zero TS errors.

### PHASE 1 — Public site (DB-driven)
Full models + seed script · public read endpoints · C00–C06 and 404 · work bin/grid with
scrub-on-hover, case study overlay, grade slider, aspect switcher, vertical sub-grid ·
services rack + rate card · pinned process sequence · studio + map card + deck download ·
export form → real lead creation + owner notification email · sticky WhatsApp CTA ·
keyboard shortcuts, markers, `?` overlay, ingest loader · analytics events · SEO + JSON-LD +
sitemap · responsive + a11y pass.

**Done when:** a visitor can browse real DB content, submit a lead that lands in Mongo and
triggers an email, the site is fully usable by keyboard and under reduced-motion, and
Lighthouse hits ≥ 90 perf / ≥ 95 a11y on the home route.

### PHASE 2 — Admin panel
Admin auth (JWT + refresh rotation + sessions + optional 2FA) and RBAC · dashboard ·
projects CRUD with reorder and publish · media library with signed Cloudinary upload and
variants · services / packages / gear / FAQs / testimonials / logos CRUD · leads kanban
with notes, WhatsApp and email actions, CSV export · settings including section order and
maintenance mode · audit log · analytics view.

**Done when:** Sadiq can run the entire public site — add a project with video, reorder the
portfolio, edit pricing, change contact info and work the lead pipeline — without a developer.

### PHASE 3 — Client portal & review room
Magic-link auth · client and `ClientProject` management in admin · portal dashboard with
stage tracker · deliverable versioning · **timestamped review room** with annotations,
threads, resolve, approve / request changes, revision counting · asset upload · contract
accept · invoices with PDF · booking calendar with conflict detection and call sheets ·
messages thread · notification emails.

**Done when:** a full project runs end-to-end in the system — lead converted, client invited,
v1 uploaded, client comments at timecodes, v2 uploaded, client approves, invoice issued and
paid, deliverables downloaded.

### PHASE 4 — AI layer
AI service layer with provider abstraction, prompt registry, Zod output schemas, caching,
rate limits, budget cap and `AiUsage` logging · embeddings + Atlas Vector Search indexes ·
Brief Builder (text + voice) · semantic search · concierge RAG chat · reference analyzer ·
concept teaser · add-on recommender · package nudge · quote estimator with admin approval ·
lead scoring · comment-to-task · vague-feedback translator · version diff summary ·
auto captions · auto project metadata · reply drafts · call sheet and treatment generation ·
dormant-client revive cron · weekly insight digest · adaptive homepage.

**Done when:** every AI feature degrades cleanly with `AI_ENABLED=false`, no AI path can emit
an unapproved price to a client, and the admin panel shows per-feature token spend.

### PHASE 5 — Polish & launch
Cross-browser and real-device pass · media compression pass · Lighthouse on every route ·
seed real content · replace placeholder pricing and PDF · backups and Atlas alerts ·
error monitoring · deployment (client to Vercel/Netlify, API to Railway/Render/VPS) ·
custom domain + SSL · owner handover README with "how to add a project", "how to change
pricing", "how to swap the showreel".

---

## 13. HARD CONSTRAINTS

- No stock gradients, no purple/blue SaaS palette, no "✨" copy, no lorem ipsum in the
  final build.
- No fake testimonials, client logos, awards or statistics — anywhere, in any phase.
- Every number on screen is real, placeholder-labelled, or derived from scroll/time.
- The public site must work with JavaScript-heavy motion disabled and with AI switched off.
- No AI-generated price, quote or commitment reaches a client without admin approval.
- No secrets in the client bundle. No provider key outside the server.
- Soft delete everywhere; nothing the owner creates is ever unrecoverably destroyed by a
  single click.

---

## 14. DEPLOYMENT NOTES

```
Client   Vercel / Netlify — SPA rewrite to index.html, env VITE_API_URL
API      Railway / Render / Hostinger VPS (Docker optional), health check /api/health
DB       MongoDB Atlas M0→M10, IP allowlist, daily backups, vector search indexes
Media    Cloudinary (auto-format, auto-quality, eager video variants)
Mail     Resend with verified domain; SMTP fallback
Cron     node-cron in the API process: dormant revive, weekly digest, token-budget reset,
         expired magic-token cleanup, nightly re-embedding
Monitor  uptime ping on /api/health, Sentry (or equivalent) on both apps
```

---

*End of plan. Build phase by phase. Report after each.*
