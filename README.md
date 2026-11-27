# Outreach CRM + LinkedIn Connect Counter

A free, self-hosted CRM for teams doing LinkedIn outreach. It comes with a Chrome extension that counts every connection request you send and logs it for you automatically.

- **CRM:** a lead pipeline (Kanban), opening message templates, a daily outreach log per person, and a dashboard with conversion rates.
- **Connect Counter extension:** counts each LinkedIn connection request as you send it, shows today's total in the toolbar, and adds it to your daily log in the CRM. Nobody on the team has to count by hand.

## Two ways to use it

**Option 1: Use the hosted version. No setup.**
Don't want to deal with servers, databases and deployments? Use **[Sypike](https://sypike.com)**, the hosted version of this CRM. Pay a small one-time fee and your team's workspace is ready in minutes: room for up to 5 people, your own logo and colours, and the Chrome extension included. Hosting and updates are handled for you.

👉 **[Get started at sypike.com](https://sypike.com)**

**Option 2: Host it yourself. Free.**
Run this open-source code on your own computer or server. You'll need Node.js, a MongoDB database and some comfort with a terminal. Everything you need is in this README, starting at [What you need](#1-what-you-need).

---

Built with Next.js 15, MongoDB and a plain JavaScript Chrome extension (Manifest V3). No paid services needed.

Made and shared free by [Inder Pal Singh](https://github.com/Inder-pal-singh). Issues and pull requests are welcome.

---

## Contents

1. [What you need](#1-what-you-need)
2. [Set up the CRM](#2-set-up-the-crm)
3. [Set up the Chrome extension](#3-set-up-the-chrome-extension)
4. [Using the CRM](#4-using-the-crm)
5. [Using the extension](#5-using-the-extension)
6. [Make it yours (logo, name, colours)](#6-make-it-yours-logo-name-colours)
7. [Deploy for your team](#7-deploy-for-your-team)
8. [Troubleshooting](#8-troubleshooting)
9. [How it works](#9-how-it-works)
10. [Project structure](#10-project-structure)

---

## 1. What you need

| For | You need |
|---|---|
| Running the CRM | [Node.js 20+](https://nodejs.org) and a MongoDB database: either [MongoDB Community](https://www.mongodb.com/try/download/community) on your computer or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster |
| Using the extension | Google Chrome (or Edge, Brave, Arc: any Chromium browser). **Nothing else.** Team members don't need Node or any other installs. |

---

## 2. Set up the CRM

### 2.1 Get the code

```bash
git clone https://github.com/Inder-pal-singh/linkedin-outreach-crm.git
cd linkedin-outreach-crm
npm install
```

### 2.2 Add your settings

Copy the example settings file:

```bash
cp .env.example .env.local
```

Open `.env.local` and fill in:

| Setting | What to put |
|---|---|
| `MONGODB_URI` | Your MongoDB connection string. Local: `mongodb://127.0.0.1:27017/outreach-crm`. Atlas: copy it from **Connect → Drivers** in Atlas. |
| `JWT_SECRET` | A long random string that signs login sessions. Generate one with `openssl rand -base64 48`. |

> **Keep `.env.local` private.** It's already in `.gitignore`, so it won't be committed. Use a different `JWT_SECRET` for every deployment.

### 2.3 Start it

```bash
npm run dev
```

Open http://localhost:3000.

### 2.4 Create the admin account

The first visit takes you to **/setup**. Create the admin account there; it only works once, while there are no users yet. Then:

1. Go to **Team** and add each team member with their email and a starting password.
2. Go to **Settings** and set your timezone, workdays, daily connection target and industries.

### 2.5 Faster local use (optional)

Dev mode recompiles pages as you click around. For day-to-day use on one computer, run the optimised build instead:

```bash
npm run serve        # macOS / Linux: builds, then serves on http://localhost:3020
```

On Windows, use `npm run build` and then `npm start`.

---

## 3. Set up the Chrome extension

The extension is in the [`extension/`](extension/) folder. Each team member does this once, and it takes about a minute.

### 3.1 Install it

1. Get the `extension` folder: download this repo (**Code → Download ZIP**) and unzip it, or zip just the `extension` folder and send it to your team.
2. Put the folder somewhere it will stay (e.g. `Documents/connect-counter`). **Don't delete or move it later.** Chrome loads it from that spot.
3. In Chrome, open `chrome://extensions`.
4. Turn on **Developer mode** (top right).
5. Click **Load unpacked** and select the `extension` folder (the one with `manifest.json` in it).
6. Click the puzzle icon 🧩 in the toolbar and pin **Connect Counter**.

### 3.2 Connect it to your CRM

1. Sign in to your CRM in the **same Chrome profile**.
2. Click the Connect Counter icon → **CRM connection**.
3. Enter your CRM address, e.g. `https://crm.yourcompany.com` (or `http://localhost:3000` when testing locally).
4. Click **Connect**, then **Allow** when Chrome asks for access to that site.

The status line should say **"Logged in CRM · synced just now"**.

> The extension works without a CRM too. It then just counts locally, which is handy if you only want the counter.

### 3.3 Updating the extension

When there's a new version, replace the files in the same folder, then click the reload ↻ icon on the extension's card in `chrome://extensions`. Refresh any open LinkedIn tabs afterwards. You don't need to load it again.

> Chrome may show a "Disable developer mode extensions" notice at start-up. Close it; the extension keeps working. To skip this and give people one-click installs with automatic updates, publish it to the Chrome Web Store as **Unlisted** (one-time $5 developer fee).

---

## 4. Using the CRM

| Page | What it's for |
|---|---|
| **Dashboard** | Acceptance, reply, "admitted problem", meeting-booked, show-up and win rates; meetings per 100 requests; a funnel; daily charts; breakdowns by team member, industry and opening message. |
| **Leads** | Kanban board: New connection → First message sent → Replied → Admitted problem → Meeting booked → Meeting done → Won / Lost. Drag cards to move them; every move is kept in the lead's history. Leads that haven't moved for *N* days get a red "stale" flag. |
| **Messages** | Opening message templates with version codes (e.g. `RE-V1`) and blanks like `{{First name}}`. Fill in the blanks, copy, and optionally add the lead with that version attached. This shows which opener works best. |
| **Activity** | The daily outreach log: requests sent and accepted, per person, per day. Missed workdays are flagged. The extension fills in "requests sent" for you. |
| **Team** *(admin)* | Add, edit or deactivate team members. |
| **Settings** *(admin)* | Timezone, workdays, daily target, stale threshold, industries and benchmark rates. |

**Roles:** admins can see and edit everything. Members edit their own leads and their own daily log.

The app ships with a few example opening message templates (e-commerce, real estate, logistics). Edit or archive them under **Messages**.

---

## 5. Using the extension

Just use LinkedIn as usual. Every time a connection request really goes out:

- a small pop-up appears at the bottom left: **"+1 connection request · 12 today"**
- the toolbar icon shows today's total
- the request is added to **your** daily log in the CRM, for today in the team's timezone

It works on profile pages, search results and My Network. Sales Navigator support is best effort and hasn't been tested much yet. Cancelled dialogs and failed sends aren't counted.

**The popup** (click the icon) shows:

- today's count against your daily target
- the last 7 days
- the sync status
- **+1 / −1** buttons to fix a miscount (this updates the CRM too)
- **Detection log:** what the extension saw recently, for troubleshooting

**Offline or signed out?** Counts are saved in the extension and sent when you're back, up to 7 days later. It retries every 5 minutes.

**Typed a number in the CRM by hand?** The extension adds to it and never overwrites it.

"Accepted" connections are still entered by hand under **Activity**.

---

## 6. Make it yours (logo, name, colours)

### Name and tagline

Edit [`src/lib/brand.ts`](src/lib/brand.ts):

```ts
export const BRAND = {
  name: "Outreach CRM",     // browser tab title, login screen
  company: "Your Company",  // page description
  tagline: "Sales CRM",     // caption under the logo
  logo: "/logo.svg",        // file in /public
};
```

### Logo

1. Put your logo file in the [`public/`](public/) folder, e.g. `public/my-logo.png`. PNG, SVG and JPG all work. A wide logo (about 2.4 : 1, e.g. 480 × 200 px) looks best.
2. Set `logo: "/my-logo.png"` in `src/lib/brand.ts`.

Or simply replace `public/logo.svg` with your own file of the same name. The logo is also used as the browser tab icon.

### Colours

Edit the `@theme` block at the top of [`src/app/globals.css`](src/app/globals.css):

```css
--color-brand: #e86521;       /* buttons, links, highlights */
--color-brand-dark: #c9531a;  /* hover state */
--color-brand-50: #fdf2eb;    /* light tints */
--color-brand-100: #fbe1d1;
--color-ink: #2a2726;         /* main text */
```

### Extension name, icon and colours

| What | Where |
|---|---|
| Name shown in Chrome | `name` and `default_title` in [`extension/manifest.json`](extension/manifest.json) |
| Toolbar icon | Replace `extension/icons/16.png`, `48.png` and `128.png` (square PNGs at exactly those sizes) |
| Badge colour | `ORANGE` in [`extension/background.js`](extension/background.js) |
| Popup colours | `:root` variables in [`extension/popup.css`](extension/popup.css) |
| Pop-up on LinkedIn | `showToast` in [`extension/content.js`](extension/content.js) |

After changing the extension, click reload ↻ on `chrome://extensions`.

---

## 7. Deploy for your team

The extension needs the CRM at an address everyone can reach, so put it online:

1. **Database:** create a free cluster on [MongoDB Atlas](https://www.mongodb.com/atlas). Add a database user, allow network access from your host, and copy the connection string.
2. **Host:** any Node.js host works: [Vercel](https://vercel.com), [Render](https://render.com), [Railway](https://railway.app), or your own server. Import this repo and set two environment variables:
   - `MONGODB_URI`: your Atlas connection string
   - `JWT_SECRET`: a new long random string (`openssl rand -base64 48`)
3. Build command `npm run build`, start command `npm start` (most hosts detect this automatically).
4. Open the live URL, create your admin account at **/setup**, and add your team.
5. Give your team the live URL to enter in the extension.

Use HTTPS in production. Login cookies are marked secure when `NODE_ENV=production`.

---

## 8. Troubleshooting

| Problem | Fix |
|---|---|
| Popup says **"Sign in to the CRM in this browser"** | Open the CRM in the same Chrome profile and sign in, then click **Sync now**. |
| Popup says **"Allow access to the CRM"** | Open **CRM connection**, click **Connect** and approve Chrome's prompt. |
| **Nothing is counted** | Click reload ↻ on `chrome://extensions`, then refresh your LinkedIn tabs. Open the popup's **Detection log** and send one invite. |
| Detection log shows a red **"not matched"** line | LinkedIn renamed its invite request. Add that URL to `INVITE_URL_PATTERNS` in `extension/background.js` (and please open an issue or PR here). |
| Detection log shows **nothing** for a profile-page invite | LinkedIn changed the Connect button wording. Update `INVITE_RE` / `PENDING_RE` in `extension/content.js`. |
| `MONGODB_URI is not set` / `JWT_SECRET is not set` | Create `.env.local` from `.env.example` (step 2.2) and restart the server. |
| `/setup` says setup is already complete | An admin already exists. Sign in at `/login`. |

---

## 9. How it works

### Counting

The extension uses two checks, and the same invite is never counted by both:

1. **Network check** ([`extension/background.js`](extension/background.js)): LinkedIn's "create invitation" request comes back successful. This covers search results and My Network (and Sales Navigator, best effort).
2. **Button check** ([`extension/content.js`](extension/content.js)): a Connect button labelled "Invite NAME to connect" changes to "Pending, click to withdraw invitation sent to NAME". This covers LinkedIn's newer profile page, which sends invites to scrambled URLs that change.

If the network check already counted an invite, the matching button change doesn't count it again. People who were already pending when a page loaded aren't counted.

The extension only reads LinkedIn pages. It never clicks anything and sends nothing to LinkedIn. Your counts go only to the CRM address you enter.

### CRM API used by the extension

Both endpoints use the normal CRM login cookie.

| Method | Path | Does |
|---|---|---|
| `GET` | `/api/daily-logs/increment` | Returns your requests sent today, the team timezone and the daily target. |
| `POST` | `/api/daily-logs/increment` | Body `{ "delta": 1, "date": "YYYY-MM-DD" }` (date optional). Adds `delta` to your requests sent for that day. Negative values undo, never below 0. Accepts dates up to 7 days back. |

### Metrics

| Metric | Formula |
|---|---|
| Acceptance rate | accepted ÷ requests sent (from daily logs) |
| Reply rate | reached *Replied* ÷ reached *First message sent* |
| Admitted problem | reached *Admitted problem* ÷ reached *First message sent* |
| Meeting booked | reached *Meeting booked* ÷ reached *Admitted problem* |
| Show-up | reached *Meeting done* ÷ reached *Meeting booked* |
| Win | *Won* ÷ reached *Meeting done* |

Funnel numbers use leads **added** in the selected period and count the furthest stage each lead reached. A lead marked Lost keeps the stage it had reached.

---

## 10. Project structure

```
├── extension/            Chrome extension (load this folder in Chrome)
│   ├── manifest.json
│   ├── background.js     counting, sync with the CRM, badge
│   ├── content.js        runs on linkedin.com: button check + pop-up
│   ├── popup.html/.css/.js
│   └── icons/
├── public/logo.svg       placeholder logo, replace with yours
├── src/
│   ├── app/              pages and API routes (Next.js App Router)
│   │   └── api/daily-logs/increment/   endpoint the extension uses
│   ├── components/       UI components
│   └── lib/
│       ├── brand.ts      your name, tagline and logo
│       ├── models.ts     MongoDB models
│       └── starterTemplates.ts   example opening messages
└── .env.example          copy to .env.local
```

---

## License

[MIT](LICENSE): free to use, change and share, including for commercial use.

LinkedIn is a trademark of LinkedIn Corporation. This project isn't affiliated with or endorsed by LinkedIn. Use the extension in line with LinkedIn's terms and its weekly invitation limits.
