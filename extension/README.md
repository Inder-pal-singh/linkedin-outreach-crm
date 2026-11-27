# Connect Counter (Chrome extension)

Counts every LinkedIn connection request you send and adds it to your daily outreach log in the CRM.

Full guide: see the main [README](../README.md#3-set-up-the-chrome-extension).

## Quick install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select this `extension` folder.
3. Pin **Connect Counter** from the puzzle icon 🧩.
4. Click the icon → **CRM connection** → enter your CRM address → **Connect** → **Allow**.
5. Sign in to the CRM in the same Chrome profile.

No Node.js or other installs are needed.

## Files

| File | Does |
|---|---|
| `manifest.json` | Name, permissions, icons |
| `background.js` | Watches LinkedIn's invite request, keeps daily counts, syncs with the CRM, sets the badge |
| `content.js` | Runs on linkedin.com: detects Connect → Pending and shows the "+1" pop-up |
| `popup.*` | The window that opens from the toolbar icon |

## If LinkedIn changes something

Open the popup → **Detection log** and send one invite:

- A red **"not matched"** line means the invite request was renamed. Add its URL to `INVITE_URL_PATTERNS` in `background.js`.
- No line at all on a profile page means the button wording changed. Update `INVITE_RE` / `PENDING_RE` in `content.js`.

Then click reload ↻ on `chrome://extensions` and refresh LinkedIn.
