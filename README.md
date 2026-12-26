# KAIROS

**K**eeps **A**n **I**ntelligent **R**ecord **O**f **S**elf — an automatic time and expense tracker that fills a Google Sheet for you.

## Why "Kairos"
- Greek has two words for time: *chronos*, clock time that passes, and *kairos*, the opportune moment, time seized and used well. This project began as a manual CHRONOS tracker; KAIROS is the step from recording time to redeeming it.
- Ephesians 5:16, "redeeming the time, because the days are evil" (KJV). The Greek is *exagorazomenoi ton kairon*, literally "buying back the kairos", which is what the tracker is for: catching wasted hours and watching spending.
- In Greek art Kairos has a forelock and a bald back of the head: the moment can be seized as it approaches, never once it has passed. The focus checks catch the distraction in the moment.

## How it works
Inputs: the web app buttons (phone/laptop), MacroDroid on Android (unlock, app launched/closed), the laptop camera focus check, DBS alert emails imported from Gmail, and Google Pay notifications forwarded by MacroDroid. All go to an Apps Script web app, which logs activity changes to the `LOG` tab and fills the sheet. Each hour cell gets the activity with the majority of minutes in that hour (from `LOG`), on every change and hourly. No build, no deps.

**Nothing is guessed for long:** an activity with no update for 12 hours (`STALE_H` in `Code.gs`) stops filling hours, and they stay blank until the next tap. Tapping the same activity again renews it.

**Hand edits win:** a value you type into an hour cell gets a `manual` cell note and the tracker leaves it alone. Clear the cell to hand it back.

## Setup
1. Create a spreadsheet with these tabs (names must match the constants at the top of `Code.gs`):
   - `TIME TRACKER`: A = date, B..Y = hours 12am..11pm, Z = notes, legend in AA:AB.
   - `EXPENDATURE TRACKER`: A = date, B FOOD, C TRANSPORT, D EDUCATION, E HEALTH, F SHOPPING, G MISCALLENEOUS, H TOTAL (formula: `=IF(COUNT(B2:G2),SUM(B2:G2),"")`, filled down), I notes.
   - `LOG` and `EXPENSE LOG` (both created automatically).
2. Set the spreadsheet time zone (File > Settings) **and** the Apps Script project time zone (Project Settings) to your local zone (GMT+8 Singapore). Hours are bucketed in the spreadsheet's zone.
3. Extensions > Apps Script, paste `apps-script/Code.gs`.
4. Project Settings > Script properties: `TOKEN` = a long random string (never commit it).
5. Run `setupYear()` (defaults to the current year), then `installTriggers()`. Run `setupYear()` again each 1 Jan: it first imports pending DBS emails, then, if the two tracker tabs hold anything, copies both to `<tab> <year>` (never overwriting an earlier copy) before clearing them.
6. Deploy > New deployment > Web app, execute as **Me**, access **Anyone**. Copy the `/exec` URL. To update later: Deploy > Manage deployments > Edit > New version, so the URL stays the same.
7. Host the `web/` folder (`index.html` + `sw.js`) on HTTPS (the camera needs it). GitHub Pages works: Settings > Pages, branch `main`, folder root, then open `/web/`. On phone (Add to Home Screen) and laptop, enter the `/exec` URL + token under "settings".
8. Android: install **MacroDroid**. Each macro's action is **HTTP Request**: POST to the `/exec` URL, content type `text/plain`, body JSON including `"token":"..."`.
   - **Wake** — trigger *Device Unlocked*: `{"type":"wake","token":"..."}`. Safe to fire on every unlock; the server ignores it unless you're logged as asleep, and always during quiet hours (12am-5am, `QUIET` in `Code.gs`). The web app's "I'm awake" button works at any hour.
   - **Apps** — trigger *Application Launched/Closed*, select the apps (names must match `DISTRACT_APPS` / `MESSAGING_APPS` in `Code.gs`): `{"type":"app","app":"[app_name]","state":"open","token":"..."}`, and a second macro with `"close"`.
   - In Android settings, exempt MacroDroid from battery optimisation or the triggers get killed.

## Expenses
Imported automatically from DBS alert emails every 15 min (`importDbsEmails`; Gmail permission is asked on the first run of `installTriggers`). Amounts are categorised by merchant keywords; handled threads get the Gmail label `kairos-logged`. A failed import is retried every run for up to 7 days.
- Every expense is a row in `EXPENSE LOG` (status `ok`, `duplicate`, `undone` or `failed`); the daily totals are added to, so amounts you type by hand stay. The web app lists the last 5 with **Undo** / **Restore**.
- The same amount seen as both a phone notification and a DBS email within 10 minutes counts once; the second is marked `duplicate` (Restore it if it really was a second payment).
- Foreign currency (USD, EUR, ..., `US$`, `€`, `£`) is converted to SGD with `GOOGLEFINANCE` (scratch cell L1 of `EXPENSE LOG`), falling back to the last known rate. The original amount is kept.
- In the digibank app, set Card transaction alerts (and PayNow/PayLah alerts) to **EMAIL** with threshold **SGD 0.00**, so every card, PayNow and PayLah payment sends an email.
- **Google Pay (NFC taps)** — no email is sent, so MacroDroid forwards the notification: trigger *Notification Received*, app = whichever app shows the payment notification (Google Wallet or digibank), action HTTP Request POST body `{"type":"expense","text":"[notification_title] [notification]","token":"..."}`. The server reads the amount and categorises by merchant. Only select that one app, otherwise other notifications with `$` amounts get logged.
- Cash: use the web quick-add.
- Check that `DBS_SENDERS` in `Code.gs` matches the From: address of a real alert in your inbox.

## Legend
| Code | Label | Notes |
|---|---|---|
| 0 | Sleep | |
| 1 | School/Work | lectures, labs, internship (focus) |
| 2 | Study/Learning | self-study, assignments, learning new skills (focus) |
| 3 | Projects | passion projects/building (focus) |
| 4 | Exercise | |
| 5 | Faith | Bible study, QT, church |
| 6 | Social | relationships, texting, calls |
| 7 | Essentials | eating, chores, hygiene, commute, admin |
| 8 | Rest | intentional leisure, holiday/travel |
| 9 | Wasted | unplanned scrolling/procrastination |

Efficiency = hours in 1-4 / waking hours. While your base is 1-3, opening a distract app overrides to 9 and a messaging app to 6; closing it (or switching to another app you listed in MacroDroid) restores it.

## Web app
- **Today**: what you logged, what you planned (48 half-hours), efficiency, plan match (share of hours matching either planned half) and S$ spent.
- **Saving**: a tap shows at once with a spinner until the server confirms it. Correcting an unsent tap within a minute replaces it.
- **Offline**: activity taps and expenses are queued in the browser and sent, with their original time, when the connection returns. Activity taps over 48h old are dropped with a message; expenses are kept (up to 31 days on their own date). The camera check is never queued.
- **Drift alerts**: tick the box and allow notifications. You get a banner and a notification when a distraction overrides your activity. The page must be open (e.g. on the laptop, hidden is fine).

## Timetables
Any tab with `MONDAY` in B1 is a timetable: B1..H1 = Monday..Sunday, column A from row 2 = slot start times `HH:MM` every 30 min, cells = activity labels (merge cells for longer blocks). Times outside the listed rows count as sleep. Labels map to codes by keyword (`PLAN_WORDS` in `Code.gs`, e.g. `lec`, `study`, `gym`, `church`, `lunch`, `rest`). Pick the active one in the web app's Today section; edits to it show up within about 15 minutes. To bring one in from another Google Sheet: right-click its tab > Copy to > Existing spreadsheet.

## Troubleshooting
| Symptom | Cause |
|---|---|
| status `unauthorized` | token mismatch with the `TOKEN` script property |
| `Unexpected token '<'` | deployment access must be **Anyone** |
| `Failed to fetch` | use the `/exec` URL |
| error naming a missing tab | fix the tab names or the constants in `Code.gs` |

## Limits
A web page cannot read iOS/Android Screen Time, hence MacroDroid. The camera check only detects a phone in frame; person-absent is ignored. Undo and duplicate detection look at the last 500 expenses.

## Upgrading
Paste the new `Code.gs`, run `installTriggers()`, then Deploy > Manage deployments > Edit > New version, and push the `web/` files.

## Test
`node test/logic.test.js` and `node test/glue.test.js`
