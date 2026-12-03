# KAIROS

**K**eeps **A**n **I**ntelligent **R**ecord **O**f **S**elf — an automatic time and expense tracker that fills a Google Sheet for you.

## Why "Kairos"
- Greek has two words for time: *chronos*, clock time that passes, and *kairos*, the opportune moment, time seized and used well. This project began as a manual CHRONOS tracker; KAIROS is the step from recording time to redeeming it.
- Ephesians 5:16, "redeeming the time, because the days are evil" (KJV). The Greek is *exagorazomenoi ton kairon*, literally "buying back the kairos", which is what the tracker is for: catching wasted hours and watching spending.
- In Greek art Kairos has a forelock and a bald back of the head: the moment can be seized as it approaches, never once it has passed. The focus checks catch the distraction in the moment.

## How it works
Inputs: the web app buttons (phone/laptop), MacroDroid on Android (unlock, app launched/closed), the laptop camera focus check, DBS alert emails imported from Gmail, and Google Pay notifications forwarded by MacroDroid. All go to an Apps Script web app, which logs events to the `LOG` tab and fills the sheet. Each hour cell gets the activity with the majority of minutes in that hour (from `LOG`), on every event and hourly. No build, no deps.

## Setup
1. Create a spreadsheet with these tabs (names must match the constants at the top of `Code.gs`):
   - `TIME TRACKER`: A = date, B..Y = hours 12am..11pm, Z = notes, legend in AA:AB.
   - `EXPENDATURE TRACKER`: A = date, B FOOD, C TRANSPORT, D EDUCATION, E HEALTH, F SHOPPING, G MISCALLENEOUS, H TOTAL (formula), I notes.
   - `LOG` (created automatically if missing).
2. Set the spreadsheet time zone (File > Settings) **and** the Apps Script project time zone (Project Settings) to your local zone (GMT+8 Singapore). Hours are bucketed in the spreadsheet's zone.
3. Extensions > Apps Script, paste `apps-script/Code.gs`.
4. Project Settings > Script properties: `TOKEN` = a long random string (never commit it).
5. Run `setupYear()` (defaults to 2027), then `installTriggers()`. To trial before 1 Jan, run `setupTrial2026()` instead, then `setupYear()` on 1 Jan to reset.
6. Deploy > New deployment > Web app, execute as **Me**, access **Anyone**. Copy the `/exec` URL. To update later: Deploy > Manage deployments > Edit > New version, so the URL stays the same.
7. Host `web/index.html` on HTTPS (the camera needs it). GitHub Pages works: Settings > Pages, branch `main`, folder root, then open `/web/`. On phone (Add to Home Screen) and laptop, enter the `/exec` URL + token under "settings".
8. Android: install **MacroDroid**. Each macro's action is **HTTP Request**: POST to the `/exec` URL, content type `text/plain`, body JSON including `"token":"..."`.
   - **Wake** — trigger *Device Unlocked*: `{"type":"wake","token":"..."}`. Safe to fire on every unlock; the server ignores it unless you're logged as asleep.
   - **Apps** — trigger *Application Launched/Closed*, select the apps (names must match `DISTRACT_APPS` / `MESSAGING_APPS` in `Code.gs`): `{"type":"app","app":"[app_name]","state":"open","token":"..."}`, and a second macro with `"close"`.
   - In Android settings, exempt MacroDroid from battery optimisation or the triggers get killed.

## Expenses
Imported automatically from DBS alert emails every 15 min (`importDbsEmails`; Gmail permission is asked on the first run of `installTriggers`). Amounts are categorised by merchant keywords; handled threads get the Gmail label `kairos-logged`.
- In the digibank app, set Card transaction alerts (and PayNow/PayLah alerts) to **EMAIL** with threshold **SGD 0.00**, so every card, PayNow and PayLah payment sends an email.
- **Google Pay (NFC taps)** — no email is sent, so MacroDroid forwards the notification: trigger *Notification Received*, app = whichever app shows the payment notification (Google Wallet or digibank), action HTTP Request POST body `{"type":"expense","text":"[notification_title] [notification]","token":"..."}`. The server reads the `S$`/`SGD`/`$` amount and categorises by merchant. Only select that one app, otherwise other notifications with `$` amounts get logged. If that app also notifies for payments that send a DBS email, those get counted twice; in that case narrow the trigger with a text filter (e.g. "Google Pay").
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

Efficiency = hours in 1-4 / waking hours. While your base is 1-3, opening a distract app overrides to 9 and a messaging app to 6; closing restores it.

## Troubleshooting
| Symptom | Cause |
|---|---|
| status `unauthorized` | token mismatch with the `TOKEN` script property |
| `Unexpected token '<'` | deployment access must be **Anyone** |
| `Failed to fetch` | use the `/exec` URL |
| error naming a missing tab | fix the tab names or the constants in `Code.gs` |

## Limits
A web page cannot read iOS/Android Screen Time, hence MacroDroid. The camera check only detects a phone in frame; person-absent is ignored. Hours are filled from the event log (majority minutes per hour), on each event and hourly.

## Test
`node test/logic.test.js`
