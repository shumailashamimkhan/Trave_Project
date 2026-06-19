# 🛂 VFS Global Appointment Checker & WhatsApp Auto-Notifier

A production-ready Node.js automation system that monitors VFS Global visa appointment availability every 5 minutes and instantly sends a **WhatsApp alert** when a slot opens — using Playwright for browser automation and Twilio for messaging.

---

## 📋 Table of Contents

1. [Features](#-features)
2. [Project Structure](#-project-structure)
3. [Prerequisites](#-prerequisites)
4. [Installation](#-installation)
5. [Twilio WhatsApp Setup](#-twilio-whatsapp-setup)
6. [Configuration](#-configuration-env)
7. [Running the Bot](#-running-the-bot)
8. [Production Deployment with PM2](#-production-deployment-with-pm2)
9. [API Endpoints](#-api-endpoints)
10. [How It Works](#-how-it-works)
11. [Troubleshooting](#-troubleshooting)

---

## ✨ Features

| Feature | Details |
|---|---|
| 🤖 Browser Automation | Playwright + Chromium, headed mode, human-like typing |
| 🔐 Login + CAPTCHA | Auto-fills credentials, 30s pause for manual CAPTCHA solve |
| 📅 Slot Detection | Keyword-based scan of appointment pages |
| 📸 Screenshots | Full-page PNG saved every time a slot is found |
| 📲 WhatsApp Alerts | Instant notification via Twilio WhatsApp API |
| 🗄️ SQLite Logging | Every check logged with timestamp, status, and error details |
| ⏰ Cron Scheduler | Configurable interval (default: every 5 minutes) |
| 🌐 Express API | `/status`, `/history`, and `/run` endpoints |
| 🔄 PM2 Ready | `ecosystem.config.js` included for production process management |
| 🛡️ Anti-Bot Evasion | Random delays, slow typing, realistic user-agent, `headless: false` |

---

## 📁 Project Structure

```
vfs-checker/
├── bot/
│   ├── login.js         # Login automation + CAPTCHA pause
│   ├── formFill.js      # Appointment page navigation + form filling
│   ├── checkSlots.js    # Main orchestration — runs the full check cycle
│   └── screenshot.js    # Full-page screenshot capture + pruning
├── notifications/
│   └── whatsapp.js      # Twilio WhatsApp alert sender
├── database/
│   └── db.js            # SQLite setup, logCheck(), getLastCheck()
├── screenshots/         # Auto-created — PNG screenshots saved here
├── logs/                # Auto-created by PM2 — stdout/stderr logs
├── .env.example         # Copy to .env and fill in your values
├── ecosystem.config.js  # PM2 multi-process config
├── package.json
├── scheduler.js         # node-cron scheduler (main process)
└── server.js            # Express API server
```

---

## 🔧 Prerequisites

- **Node.js v18+** — [Download](https://nodejs.org)
- **npm** (bundled with Node.js)
- **A Twilio account** — [Sign up free](https://www.twilio.com)
- **A VFS Global account** with credentials

---

## 📦 Installation

```bash
# 1. Clone or extract the project
cd vfs-checker

# 2. Install Node dependencies
npm install

# 3. Install the Playwright Chromium browser
npx playwright install chromium

# 4. Copy the environment template
cp .env.example .env

# 5. Edit .env with your credentials (see Configuration section)
nano .env   # or open in your editor
```

---

## 📲 Twilio WhatsApp Setup

Follow these steps to get WhatsApp alerts working for **free** using the Twilio Sandbox:

### Step 1 — Create a Twilio Account
Go to [twilio.com](https://www.twilio.com) and sign up for a free account. No credit card required for sandbox use.

### Step 2 — Access the WhatsApp Sandbox
1. Log in to the [Twilio Console](https://console.twilio.com)
2. In the left sidebar go to **Messaging → Try it Out → Send a WhatsApp message**
3. You'll see a sandbox number and a join code (e.g. `join bright-example`)

### Step 3 — Join the Sandbox from Your Phone
On your WhatsApp, send this message to **+1 415 523 8886**:
```
join <your-sandbox-code>
```
You'll receive a confirmation reply. You must do this **once** — it opts your number in to the sandbox.

### Step 4 — Get Your Credentials
1. In the Twilio Console, go to **Account → API keys & tokens** (or the main dashboard)
2. Copy your **Account SID** and **Auth Token**

### Step 5 — Update Your .env
```env
TWILIO_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_WHATSAPP_FROM=+14155238886       # Keep this for sandbox
TWILIO_WHATSAPP_TO=+6591234567          # Your number with country code
```

> **Going to production?**
> Apply for a WhatsApp-approved sender number in the Twilio Console and update `TWILIO_WHATSAPP_FROM` to your approved number.

---

## ⚙️ Configuration (.env)

```env
# ── VFS Global Credentials ─────────────────────────────
VFS_EMAIL=your_email@example.com
VFS_PASSWORD=your_password
VFS_URL=https://visa.vfsglobal.com/

# Optional: pre-fill appointment form filters
# VISA_CATEGORY=Tourist Visa
# VISA_CENTRE=Singapore
# MISSION_COUNTRY=United Kingdom

# ── Twilio WhatsApp ────────────────────────────────────
TWILIO_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_WHATSAPP_FROM=+14155238886
TWILIO_WHATSAPP_TO=+6591234567

# ── Scheduler ──────────────────────────────────────────
CHECK_INTERVAL_MINUTES=5

# ── Express Server ─────────────────────────────────────
PORT=3000
```

---

## 🚀 Running the Bot

### Test a single check (recommended first step)
```bash
node bot/checkSlots.js
```
This opens a browser, logs in, and checks for slots. A browser window will appear — solve the CAPTCHA when prompted.

### Run the scheduler (checks every N minutes)
```bash
node scheduler.js
```

### Run the API server (optional, in a separate terminal)
```bash
node server.js
```

### Run both together in development
```bash
# Terminal 1
node scheduler.js

# Terminal 2
node server.js
```

---

## 🏭 Production Deployment with PM2

PM2 keeps the bot running 24/7, restarts it if it crashes, and persists across server reboots.

```bash
# Install PM2 globally
npm install pm2 -g

# Start both processes using the ecosystem config
pm2 start ecosystem.config.js

# Save the process list (so PM2 restores them after reboot)
pm2 save

# Generate the OS-level startup script
pm2 startup
# ↳ Copy and run the command it outputs

# Monitor all processes
pm2 monit

# View logs
pm2 logs vfs-checker     # scheduler logs
pm2 logs vfs-server      # API server logs

# Restart after .env changes
pm2 restart vfs-checker

# Stop everything
pm2 stop all
```

---

## 🌐 API Endpoints

Once `server.js` is running, open your browser or use `curl`:

| Endpoint | Method | Description |
|---|---|---|
| `http://localhost:3000/` | GET | Health check |
| `http://localhost:3000/status` | GET | Last check result + runtime stats |
| `http://localhost:3000/history` | GET | Last 20 check records from SQLite |
| `http://localhost:3000/run` | GET | Manually trigger one check now |

**Example `/status` response:**
```json
{
  "service": "VFS Global Appointment Checker",
  "serverStartedAt": "2024-05-29T08:00:00.000Z",
  "currentTime": "2024-05-29T14:35:00.000Z",
  "isRunning": false,
  "lastCheckTime": "2024-05-29T14:30:01.123Z",
  "lastResult": {
    "status": "not_found",
    "message": "No slots detected.",
    "screenshot": null
  }
}
```

---

## 🧠 How It Works

```
Every 5 minutes:
  1. Launch Chromium (headed, human-like settings)
  2. Navigate to VFS_URL
  3. Fill email + password with 80–120ms/char typing speed
  4. Pause 30s → you solve CAPTCHA manually
  5. Submit form, wait for networkidle
  6. Navigate to appointment booking page
  7. Fill filter dropdowns (if configured)
  8. Read full page text
  9. Scan for known slot-available / slot-unavailable keywords
 10a. SLOT FOUND → screenshot + WhatsApp alert + DB log (status: "found")
 10b. NO SLOT   → DB log (status: "not_found")
 10c. ERROR     → DB log (status: "error") + optional WhatsApp error alert
 11. Close browser
```

### Anti-Bot Evasion
- `headless: false` — renders a real visible browser window
- `slowMo: 50` — adds a global 50ms delay to all Playwright actions
- Random delays of 2–5 seconds between every significant action
- Character-by-character typing at 80–120ms per character
- Realistic `User-Agent`, locale (`en-SG`), and timezone (`Asia/Singapore`)
- `waitForLoadState('networkidle')` after every navigation
- `--disable-blink-features=AutomationControlled` flag

---

## 🔍 Troubleshooting

### Bot can't find the email/password field
VFS portals differ by country. Open the browser, inspect the login form, find the correct CSS selector, and add it to the `emailSelectors` / `passwordSelectors` arrays in `bot/login.js`.

### CAPTCHA keeps expiring
Increase the CAPTCHA pause time in `bot/login.js`:
```js
const captchaPauseSeconds = 60; // increase from 30
```

### WhatsApp message not received
1. Confirm your phone number joined the sandbox (send `join <code>` to `+14155238886`)
2. Double-check `TWILIO_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_WHATSAPP_TO` in `.env`
3. Check the Twilio Console → Messaging → Logs for delivery status

### SQLite errors
The database file (`vfs_checks.db`) is auto-created in the project root. If you see "SQLITE_CANTOPEN", ensure the user running the process has write permission to the directory.

### "No slots detected" even when slots exist
The page keywords may differ for your visa type/country. Run `node bot/checkSlots.js`, watch the browser, and check what text appears when slots are shown. Add those keywords to `AVAILABLE_KEYWORDS` in `bot/checkSlots.js`.

---

## 📄 License

MIT — use freely, modify as needed.
