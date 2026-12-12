# Expense Tracker

An installable phone app (a PWA) for tracking **monthly salary and expenses for
two people who share a household budget**. It replaces a manual notes workflow:
start a month, enter both salaries, add expenses under your accounts and cards,
and the app works out what was spent and what is saved.

There is **no server of your own and no database to run**:

- the app is a static website, served free by **GitHub Pages**;
- all data lives as JSON files in a **private GitHub repository** (the "data repo"),
  so every save is a git commit and nothing is ever lost;
- optional change notifications are sent by a small **GitHub Action** that lives
  in the data repo.

This README explains how to set the whole thing up **from scratch**, how to run
it, and how the code is organised. If you only want the short version, read
[the checklist](#setup-checklist) first.

---

## Contents

1. [How it works](#how-it-works)
2. [What you need](#what-you-need)
3. [Setup from scratch](#setup-from-scratch)
   - [Setup checklist](#setup-checklist)
   - [Step 1: the private data repo](#step-1-the-private-data-repo)
   - [Step 2: the access token](#step-2-the-access-token)
   - [Step 3: the app repo (this code)](#step-3-the-app-repo-this-code)
   - [Step 4: GitHub Pages](#step-4-github-pages)
   - [Step 5: first launch, you become the admin](#step-5-first-launch-you-become-the-admin)
   - [Step 6: add the other person](#step-6-add-the-other-person)
   - [Step 7 (optional): notifications](#step-7-optional-notifications)
4. [What the app does](#what-the-app-does)
5. [Running it](#running-it)
6. [Security in plain words](#security-in-plain-words)
7. [Troubleshooting](#troubleshooting)
8. [Development](#development)
9. [Where things are in the code](#where-things-are-in-the-code)
10. [The data repo layout](#the-data-repo-layout)
11. [Known limits](#known-limits)

---

## How it works

```
 Phones / browsers                                   GitHub
 ┌──────────────────────┐   HTTPS (the app)   ┌────────────────────────┐
 │   Expense Tracker    │◄───────────────────►│ GitHub Pages           │
 │   (installed PWA)    │                     │ serves the built app   │
 │                      │                     └────────────────────────┘
 │  access token kept   │   GitHub REST API   ┌────────────────────────┐
 │  on the phone only   │◄───────────────────►│ PRIVATE data repo      │
 └──────────────────────┘   (the token)       │ JSON files = database  │
                                              │ + notifier Action      │
                                              └────────────────────────┘
```

- **The app** (this repo) is built with React, TypeScript, Vite and Tailwind into
  plain static files. GitHub Pages serves them. Nothing runs on a server.
- **The data** is a private GitHub repo of JSON files. The app reads and writes
  them through GitHub's *Contents API* using one **access token** (a GitHub
  fine-grained token) that you type into each phone once. Every change is a git
  commit, so there is a full history and anything can be restored.
- **People** sign in with their **email address** plus the repo details and the
  token. There are three roles, kept in the data repo: the **admin** (one person,
  who manages everything), people who **can edit**, and people who are **view
  only**. These rules are checked **by the app**, not by GitHub; see
  [Security in plain words](#security-in-plain-words).
- **Two people share one budget.** The app is built around exactly two salaries
  (the original owners are labelled *Sush* and *Khush*; see
  [Make it yours](#make-it-yours)).

## What you need

| You need | For |
|---|---|
| A **GitHub account** | The data repo and the app repo |
| A **phone** (Android or iPhone) | Installing the app. Android: Chrome. iPhone: Safari |
| **Node.js 18.18 or newer** on a computer | Only for development and for generating notification keys. The automatic build uses Node 22 |
| **Git** on a computer | To put the code in your own repo |

Everything is free at the size of a household (see [Costs and limits](#costs-and-limits)).

---

## Setup from scratch

Allow about **30 minutes** the first time. Screen labels on GitHub change from
time to time; the names below are the ones at the time of writing, so follow the
intent if a label looks slightly different.

### Setup checklist

1. Create a **private data repo** on GitHub.
2. Create a **fine-grained access token** for that repo (Contents: read and write).
3. Put this code in a **public app repo** with a fresh history, after making it yours.
4. Turn on **GitHub Pages** (source: *GitHub Actions*). The app appears at `https://<you>.github.io/<app-repo>/`.
5. Open the app on your phone, **install it**, connect it, and you become the **admin**.
6. Add the other person under **Settings → Security → Access control**, and send them the address and the token **privately**.
7. Optional: set up **notifications**.

### Step 1: the private data repo

1. On GitHub, create a **new private repository**, for example `expense-data`.
2. Tick **Add a README file**, so the repo is not completely empty. The app never
   reads the README; one starting commit simply keeps the repo out of GitHub's
   special "empty repository" state.

> This repo holds your salaries and every expense. **Keep it private.** It must
> never be made public.

### Step 2: the access token

The app talks to the data repo with one fine-grained personal access token.

1. Open <https://github.com/settings/personal-access-tokens/new>.
2. **Token name**: for example `expense-tracker`.
3. **Expiration**: choose a long one and **write the date down**. You will have to
   replace the token before then (see [Replacing the access token](#replacing-the-access-token)).
4. **Repository access** → *Only select repositories* → choose **only the data repo**.
5. **Permissions** → *Repository permissions* → **Contents: Read and write**.
   (Metadata: read-only is added automatically.) Nothing else is needed.
6. **Generate token** and copy it. GitHub shows it only once. It starts with
   `github_pat_`.

Treat this token like a password: anyone who has it can read and change the data
repo directly. Do **not** put it in the code, in a group chat, or in a screenshot.
It is typed into each phone once and is never built into the app.

### Step 3: the app repo (this code)

#### Make it yours

Do this **before** the first push, so everything you deploy is already yours.

- **Names.** The two people are labelled *Sush* and *Khush*. The labels live in
  `src/types.ts` (`PERSON_LABELS`) and a few screens
  (`src/screens/NewMonthWizard.tsx`, `src/components/MonthEditDialog.tsx`,
  `src/screens/ChartsScreen.tsx`, `src/screens/SetupScreen.tsx`). Use your
  editor's *Find in files* for `Sush` and `Khush` and replace what you see. The
  keys stored in the data files stay `sush` and `khush`; that is harmless.
- **Starting accounts and cards.** `src/lib/defaults.ts` lists the sections that a
  brand-new data repo starts with (bank accounts, credit cards and so on, named
  after the original owners' accounts) and the expense categories. They are only
  used when the data repo is empty, and **everything can be changed later in
  Settings → Sections and Categories**, so you can leave this file alone.
- **App name.** `index.html` (`<title>` and `apple-mobile-web-app-title`),
  `public/manifest.webmanifest` (`name`, `short_name`) and the heading in
  `src/screens/SetupScreen.tsx`.
- **Icon.** `public/icon.svg` is the only icon. See [Known limits](#known-limits).
- **Currency.** Amounts show as `₹` with Indian digit grouping. The format is the
  `fmt` function in `src/lib/compute.ts`.

#### Push it to your own repo, with a fresh history

1. Create a **new public repository** on GitHub, for example `expense-tracker`.
   GitHub Pages is free only for public repos, and this repo holds code only (no
   data, no secrets), so public is fine.
2. Copy the code into a new folder **without its `.git` folder**, so none of the
   previous history comes with it, then publish it:

   ```bash
   git init -b main
   git add .
   git commit -m "Initial commit"
   git remote add origin https://github.com/<you>/<app-repo>.git
   ```

   Do **not** push yet; turn on Pages first (next step).

3. Commits carry your email address, and this repo is public. In GitHub →
   *Settings → Emails*, tick **Keep my email addresses private**, and use the
   `…@users.noreply.github.com` address shown there in this repo:

   ```bash
   git config user.email "<id>+<username>@users.noreply.github.com"
   ```

### Step 4: GitHub Pages

1. App repo → *Settings → Pages* → **Build and deployment → Source: GitHub Actions**.
2. Push the code:

   ```bash
   git push -u origin main
   ```

3. Open the repo's *Actions* tab. The workflow **Deploy to GitHub Pages**
   (`.github/workflows/deploy.yml`) builds the app and deploys it. When it is
   green, the app is at `https://<you>.github.io/<app-repo>/`.

The workflow runs again on every push to `main`, and can be run by hand
(*Actions → Deploy to GitHub Pages → Run workflow*). If you pushed before turning
Pages on, the first run fails; turn Pages on and run it again.

> A private app repo works only on a paid GitHub plan. The app is plain static
> files with relative paths, so you can also host the build (`npm run build`,
> folder `dist/`) anywhere that serves static files.

### Step 5: first launch, you become the admin

Do this on **your** phone. The person who first connects to a brand-new data repo
becomes its **admin**, so use your own email and type it carefully.

1. **Install the app.**
   - *Android*: open the address in **Chrome** → menu → *Install app* (or *Add to Home screen*).
   - *iPhone*: open it in **Safari** → *Share* → *Add to Home Screen*.
   - The app also works in a normal browser tab. A link opened inside WhatsApp
     or Instagram cannot be installed: copy it into Chrome or Safari.
2. Open the app **from the Home Screen icon**.
   *iPhone:* the installed app keeps its own storage, separate from Safari, so do
   the next step inside the installed app even if you already did it in Safari.
3. Choose **Connect GitHub repo (sync across devices)** and fill in:

   | Field | What to enter |
   |---|---|
   | Your email | Yours. It becomes the admin address, in lower case |
   | GitHub username | The owner of the data repo |
   | Data repo name | For example `expense-data` |
   | Personal access token | The `github_pat_…` token from step 2 |

   Tap **Connect**. The app creates `settings.json` and `ledger.json` in the data
   repo. (**Local only** keeps everything in this one browser with no sync and no
   other users; to move to GitHub later, use *Settings → Data → Download full
   backup*, connect to GitHub, then *Restore from backup*. The *People* tab is not
   in the backup, see [Known limits](#known-limits).)
4. **Settings → Storage → Data repo** → enter the token's **expiry date**. The app
   reminds you 14 days before it.
5. Optional: **Settings → Security → Set a PIN** (4 to 8 digits). It is asked every
   time anyone opens the app.
6. Add your first month: the **Month** tab → **+ Month** → pick the month and
   enter both salaries. Your starting sections are created automatically, plus any
   unpaid items carried over from the month before.

The **month-lock password** (used to protect a finished month) has no default. The
first time you tap **Lock this month**, the app asks you to choose one. You can
also set or change it in *Settings → Security*.

### Step 6: add the other person

1. **Settings → Security → Access control → + Add person** → their email, and
   either **View only** or **Can edit**.
2. Send them, **privately** (never in a group chat): the web address, the GitHub
   username, the data repo name and the access token.
3. They open the app, choose *Connect GitHub repo*, and enter **their own email**
   with those details.

Someone whose email is not on the list sees *"Access denied — this email has not
been granted access. Ask the admin to add you first."*

| | Admin | Can edit | View only |
|---|---|---|---|
| See months, charts, search, People | yes | yes | yes |
| Add and change months, expenses, People entries, sections, categories, budgets | yes | yes | no |
| Lock and unlock months | yes | yes (a password must already be set) | no |
| Settings → Security, Access control, token expiry date, restore a backup | yes | no | no |

To remove someone, open *Access control* and remove them; they lose access the
next time the app opens. Their phone still holds the token, so if you need to cut
someone off for good, also [replace the token](#replacing-the-access-token).

### Step 7 (optional): notifications

When one person saves a change, the other person can get a push notification (for
example *"Khush updated Jul 2026 — + Zepto ₹500"*), and tapping it opens that
month. The app only *receives* notifications; they are *sent* by a GitHub Action in
the **data repo**.

The full steps are in **[notifier/README.md](notifier/README.md)**. In short:

1. On a computer with Node, run `npx web-push generate-vapid-keys`.
2. App repo → *Settings → Secrets and variables → Actions → Variables* → add
   `VAPID_PUBLIC_KEY` (the **public** key), then run the deploy again.
3. In the **data repo**, add the workflow file and the `notify/` folder from
   `notifier/`, and the secrets `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and
   `VAPID_SUBJECT` (`mailto:` plus your email). Set *Settings → Actions → General →
   Workflow permissions* to **Read and write**.
   The access token cannot add workflow files, so create the files on the GitHub
   website (*Add file → Create new file*), or push with your own git login.
4. On each phone: **Settings → Notifications → Turn on**. On iPhone the app must
   be opened from the Home Screen (iOS 16.4 or newer).

The **private** key lives only in the data repo's secrets. Never put it in this
repo.

---

## What the app does

- **Months.** Each month has two salaries and a list of sections (bank accounts,
  credit cards, fixed expenses). Starting a month fills in your template sections
  and any unpaid carry-over from last month.
- **Expenses.** Add items under a section; the category is picked from a list you
  manage in Settings (no free text), and names, amounts and categories are
  suggested from your history. Swipe to delete, with undo. *Mark all paid*,
  *Move to the other person* (a whole section at once).
- **Totals are never typed.** Spent, remaining salary and savings are always
  worked out from the items.
- **Pass-through (T).** Money that flows through a card but is paid back to you.
  It shows on the card and is left out of your spend.
- **Carry to next month.** Something paid from savings that you owe back; it
  appears in the next month you create.
- **Recurring expenses.** Rent, EMIs and similar are added to every new month.
- **Budgets and savings goal.** A monthly limit per category, and a yearly savings
  target.
- **People.** A running record of money you owe, or are owed by, people outside
  the household.
- **Search.** Every expense, filtered by category, section, person, paid status and
  months.
- **Charts.** Month, Year (April to March), All Time and a custom Range:
  categories, sections, the two people side by side, and trends.
- **Locking and settling.** A month can be locked; unlocking needs the month-lock
  password. Once **every item** (both people) is ticked paid, a **Mark month as
  settled** box appears at the top; it locks the month and turns its card green. The
  month list shows open (white), locked (amber) and settled (green) months.
- **Print / PDF.** A month as a clean report (on iPhone: Print → Share → Save as PDF).
- **Import from Apple Notes.** Paste a month's notes; the app previews the rows
  before importing.
- **History.** Every save is a git commit. *Settings → Data → Version history*
  lists a month's earlier versions and can restore one.
- **Dark mode**, **offline-friendly app shell**, **update prompt** and
  **notifications** (optional).

---

## Running it

### Updating the app

Push to `main`. The workflow builds and deploys. Installed apps check for a new
version when opened or resumed and show a **"New version available"** screen with
an **Update now** button, which saves any pending edit first. *Settings → General →
Refresh app* forces it, and the same screen shows the version you are on.

### Backups

- *Settings → Data*: **Export all expenses as CSV**, **Download full backup
  (JSON)**, and **Restore from backup** (admin only). A restore never changes who
  the admin is and keeps the current month-lock password.
- The backup holds your **settings and every month**. It does **not** hold the
  *People* tab (`ledger.json`) or notification subscriptions. It also contains
  your PIN and month-lock password in plain text, so keep the file private.
- The data repo is a git repository: every change is a commit. You can clone it
  for a full copy, and any file, including `ledger.json`, can be restored from its
  history on GitHub.

### Replacing the access token

Do this before the token expires, or at once if it may have leaked.

1. Create a new token exactly as in [step 2](#step-2-the-access-token).
2. On the admin phone: *Settings → Storage → Data repo* → **Replace token on this
   device**. It is checked against the repo before it is saved.
3. Send the new token to the other person. Their app shows **New access token
   needed** when the old one stops working; they enter it once and keep their
   login. Nothing they were editing is lost.
4. Delete the old token on GitHub.
5. Enter the new expiry date in *Settings → Storage → Data repo*.

If a save fails because the token stopped working, the change is kept and sent as
soon as a working token is entered.

### Costs and limits

| Part | Cost | Limit worth knowing |
|---|---|---|
| GitHub Pages (public app repo) | free | Generous for a static app |
| GitHub data repo (private) | free | 5,000 API requests an hour for the token |
| GitHub Actions | free | The deploy is free on a public repo. The notifier uses about 2 minutes a run on the private data repo, which has 2,000 free minutes a month |

Opening the app reads `settings.json`, `ledger.json` and the list of months, and
the Months list reads each month once, so the count grows slowly with the number
of months. A household stays far below the hourly limit.

---

## Security in plain words

- **One shared token does the writing.** Both phones use the same GitHub token.
  *View only*, *Can edit* and *Admin* are checked **by the app's code**, not by
  GitHub.
- **Anyone who has the token can bypass the app** and read or edit the data repo
  directly. The repo is private and every change is a git commit, so anything can
  be seen and restored, but a leaked token means a leaked database.
- **Emails are not verified.** The app trusts the email typed in. Whoever has the
  token and knows an allowed email can sign in as that person. The token is the
  real key, so only share it with people you trust, and only privately.
- **This repo is public on purpose, so it must hold code only.** It has no
  tokens, no data, no admin email and no passwords. The admin's email lives in the
  data repo (`settings.json`), and so does the month-lock password. Keep it that
  way.
- **The PIN and the month-lock password are soft locks.** They are stored as plain
  text in the private data repo (`settings.json`), so they stop a casual user, not
  someone who holds the token. They also appear in backup files.
- **The token** is kept only in each phone's browser storage. Signing out
  (*Settings → Storage → Disconnect storage*) removes it from that phone.
- **Never put** the token, the private notification key, a PIN or a password in
  this repo, an issue, a chat or a screenshot.
- **The built app is downloadable by anyone** who opens its web address. It
  contains no secrets, but do not rely on the code being hidden.

Good habits: two-step sign-in on GitHub; a token with a short expiry and a
reminder; occasional backups; replace the token if anyone who had it leaves.

---

## Troubleshooting

| What you see | Likely cause and fix |
|---|---|
| The first deploy fails while configuring Pages | Pages is not turned on. *Settings → Pages → Source: GitHub Actions*, then run the workflow again |
| The workflow does not run on push | The default branch must be `main`, and Actions must be enabled for the repo (*Actions* tab) |
| The address shows a 404 or a blank page | Use the full address with the repo name, `https://<you>.github.io/<app-repo>/`, and wait for the deploy to finish |
| "Token rejected — check that it is valid and not expired." | The token is wrong, expired or revoked. Create a new one ([step 2](#step-2-the-access-token)) |
| "Repo not found — check the owner/repo name and that the token has access to it." | A typo in the username or repo name, or the token was not given access to that repo |
| "Access denied — this email has not been granted access." | The email is not on the list. The admin adds it under *Access control* |
| "New access token needed" | The token expired or was replaced. Enter the new one ([above](#replacing-the-access-token)) |
| "Can't open your data" | The app could not reach GitHub when it opened (no internet, GitHub is down, or the hourly limit was reached). Your connection is kept: tap **Try again**, or just wait, because it tries again by itself when the phone is back online. If the message says the repo was not found, check the repo name and that the token can reach it, or choose *Disconnect storage instead* and connect again |
| "Save failed" | No connection, or the token lacks *Contents: Read and write*. The edit stays on screen; fix the cause and make the change again if it does not send |
| "…changed elsewhere" | Both phones edited the same month. Pick the version to keep; the other is discarded (it is still in the repo's history) |
| A "View only" badge and no add buttons | The admin set that email to view only |
| Forgot the month-lock password | On GitHub, open the data repo → `settings.json` → edit → delete the `monthLockPassword` line → commit. Locked months then unlock without a password, and the app asks for a new one the next time you lock a month |
| Forgot the app PIN | The same way: delete the `appPin` line in `settings.json` |
| Typed the wrong admin email at first setup | On GitHub, edit `adminEmail` in the data repo's `settings.json` |
| An old version keeps showing | Use the update prompt, or *Settings → General → Refresh app*. Check `<address>/version.json` shows the new version |
| The installed iPhone app asks for the token again | By design: the Home Screen app has its own storage, separate from Safari. Enter it once there |
| No notifications | The notifier is not set up, the phone has not turned them on, or (iPhone) the app is not opened from the Home Screen. See [notifier/README.md](notifier/README.md) |

---

## Development

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build
```

```bash
npm run lint
```

- `npm run dev` starts the Vite dev server (it prints the address). The service
  worker and notifications only run in a **production** build.
- `npm run build` type-checks (`tsc -b`) and builds into `dist/`.
  `npm run preview` serves the built files locally.
- `npm run lint` runs ESLint.
- The `VITE_*` build setting is read at build time. For a local build with your
  own value, put `VITE_VAPID_PUBLIC_KEY` in a `.env.local` file (it is git-ignored).
- There is no automated test suite.
- *Local only* mode works on the dev server with no GitHub at all, which is the
  easiest way to try a change.

### The build

`vite.config.ts` stamps every build with one version id (the short commit id in
CI) in two places: baked into the JavaScript and written to `dist/version.json`.
The app compares them when it opens and offers an update when they differ.
`base: './'` makes the build work at any address or sub-path.

The service worker (`public/sw.js`) loads pages **network first** (so a deploy
shows on the next launch, and the app still opens offline), caches the hashed
build files, never caches `sw.js` or `version.json`, never touches GitHub
requests, and handles push notifications.

---

## Where things are in the code

| Part | Where |
|---|---|
| Data types, the two people's labels | `src/types.ts` |
| Starting sections and categories | `src/lib/defaults.ts` |
| GitHub client | `src/lib/github.ts` |
| Storage (GitHub or this device), conflict detection | `src/lib/store.ts` |
| All app state, saving, roles | `src/store/AppContext.tsx` |
| Who is the admin, what an email may do | `src/lib/auth.ts` |
| Totals, formatting, financial year | `src/lib/compute.ts`, `src/lib/dates.ts` |
| Name and category suggestions | `src/lib/history.ts` |
| The People tab's money record | `src/lib/ledger.ts` |
| Apple Notes paste parser | `src/lib/parse.ts` |
| CSV and JSON backups | `src/lib/export.ts` |
| Notifications on the phone | `src/lib/push.ts`, `public/sw.js`, `src/components/NotificationsCard.tsx` |
| Update check and prompt | `src/lib/version.ts`, `src/components/UpdatePrompt.tsx` |
| Token expiry and replacing the token | `src/screens/DataRepoScreen.tsx`, `src/screens/TokenGateScreen.tsx` |
| Fingerprints of two values an older version published | `src/lib/legacy.ts` |
| Screens and components | `src/screens/`, `src/components/` |
| Service worker | `public/sw.js` |
| Deploy workflow | `.github/workflows/deploy.yml` |
| Notification sender for the data repo | `notifier/` |

---

## The data repo layout

The app creates and maintains these files. You never edit them by hand, except
for the rescue edits in [Troubleshooting](#troubleshooting).

```
settings.json                app settings: sections, categories, recurring items, budgets,
                             savings goal, access list, admin email, PIN, month-lock password,
                             token expiry date
ledger.json                  the People tab: who you owe and who owes you
data/YYYY-MM.json            one file per month, with both people's salaries and expenses
push/subscriptions.json      notification subscriptions (only if notifications are on)
push/state.json              the notifier's last processed commit (only if notifications are on)
.github/workflows/notify.yml the notifier workflow (only if notifications are on)
notify/                      the notifier script (only if notifications are on)
```

Everything else the app shows (totals, savings, charts) is **worked out from
these files**; nothing is stored twice. Each save of your data is a commit whose
message ends with an `Actor: <email>` line, which the notifier uses to know who
made a change.

---

## Known limits

- **Exactly two people.** The app is built around two salaries labelled *Sush* and
  *Khush*. Changing the labels is described in [Make it yours](#make-it-yours);
  adding a third person would need code changes.
- **Permissions are enforced in the app**, not by a server (see
  [Security](#security-in-plain-words)).
- **The app needs a connection to open.** The app shell opens offline, but the
  data is not kept on the phone, so without internet you see *"Can't open your
  data"* instead of your months. Your saved connection is kept, and the app opens
  your data by itself as soon as the phone is back online.
- **Settings and the People tab are saved last-write-wins.** If both phones change
  them at the same moment, the later save wins. Months are protected: you are asked
  which version to keep.
- **The JSON backup leaves out the People tab** (see [Backups](#backups)).
- **Only an SVG icon is included.** Some phones, iPhones in particular, need PNG
  icons for a proper Home Screen icon. Add an `apple-touch-icon` and 192 and 512
  pixel PNGs (and list them in `public/manifest.webmanifest`) if you want one.
- **Amounts are in rupees** (`₹`, Indian grouping) and the year runs April to March.
- **Notifications** need the app on the Home Screen on iPhone (iOS 16.4 or newer).
