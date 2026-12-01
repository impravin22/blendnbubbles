# Staff check-in

Staff tap "I'm in" or "I'm leaving" and ask for half days and leave on the
shop's website, each on their own phone, signed in once. Partners decide on the same
website, with a longer PIN of their own. Everyone is present by default except
on weekly offs and shop holidays, so most days need nothing from a partner.

This folder is the server: a standalone Apps Script owned by one
personal Gmail, the script's owner, that can edit the attendance spreadsheet.
The screens live on the website and use the API below.

## What it does

**Staff** have a 4-digit PIN.

- A tap records the time and "at shop", "away" or "unknown", with the distance
  to the nearest 10 m. Coordinates are never sent, received or stored: the
  phone works out the distance and sends only that. One "in" and one "out" per
  person per day. A tap never writes to the attendance sheet.
- A tap in on the weekly off asks for WW, which waits for a partner.
- A half day (today or later) or leave (one day or a range of up to 31, within
  one year) is a request. It can be cancelled while it waits.
- `me` shows a person their own day, waiting requests and balance, and nobody
  else's.

**A partner** has a 6-digit PIN that opens a session of 10 minutes.

- Approves or declines requests. Approved leave writes L (or UL, if the partner
  picks it) and an approved half day writes HD, into blank cells or over P.
  Weekly offs and shop holidays inside the range stay as they are. Every day is
  looked at before any is written, so a range is not half written by a clash.
  An approved worked weekly off writes WW into a blank cell or over W.
- Approves a day early, for one person or for everyone who tapped in at the
  shop: P, in blank cells only.
- Marks any of P HD W WW H L UL A for a person and a day, over any code. The
  old code, the new one and the partner's id go in the Log.
- Approves a worked weekly off as WW, which gives a day back, or as P when the day
  off was moved inside the week (Policy 2); then marks W on the day taken.
- Gives staff new PINs, and signs out staff phones, which also ends the PIN.
- Cannot turn an absence into paid leave in one step (Policy 6); each change is in
  the Log.

**Every evening, about 22:30**, blank cells get the default: H on a shop
holiday, W on the weekly off, otherwise P. The Log calls these "default". One
email goes to the partners only if there is something to look at: marked present
without a check-in, marked present but checked in away from the shop, checked in
but not out, requests waiting, or something wrong in the sheet.

**Rules for every write.** Automated writes go into truly blank cells only. A
formula, or text that is not a code, is never replaced by anyone. Nothing is
written for a closed month (a month closes after the 3rd of the next), and
nothing for a future date except an approved leave or half day. The year and
month number on the tab must match the day.

## Leave adds up monthly and lasts two years

The balance is **read** from the Monthly Summary tab, the closing balance of the
last completed month. It is never worked out here, so there is one source of
truth. Earning and keeping leave is the sheet's job: set the **cap on the Setup
tab to 24**. At one day a month with the oldest used first, a cap of 24 days is
the same as each day lasting 24 months. `checkSetup` says so if the cap is not
24.

A partner is warned, never blocked, when someone else is off that day (the
sheet's "Max staff on leave/day"), when notice is shorter than the Policy tab's
rule (two days for one day, a week for two, Setup's figure for more), or when the
balance is too low; then UL is suggested.

## Set up (about 15 minutes)

Do all of this signed in as the script's owner, with `DRY_RUN` on. A Workspace
account will not do: it blocks the website's calls.

1. Ask the owner of the attendance spreadsheet to share it with the script's owner
   as **editor**.
2. Go to <https://script.google.com>, make a new project, and add each `.js`
   file of this folder under its own name (not the `test` folder). In Project
   Settings tick "Show appsscript.json" and paste the one from here.
3. Project Settings, Script Properties: add the settings below.
4. Run `createLog` and approve the consent screen. It makes the Log.
5. Run `checkSetup` and read the log. Future days it reports as filled are left
   as they are: a filled cell gets no default.
6. Run `issuePins` and `issuePartnerPins`. They arrive at the script's owner. Tell
   each person theirs, then delete the email and empty the bin.
7. Run `installTrigger`.
8. Deploy, New deployment, Web app, execute as **Me**, access **Anyone**. Give
   the `/exec` address to the website.
9. Check that an anonymous POST is let through (the events script cannot use
   one, because its Workspace account blocks it):

   ```
   curl -sL -H 'Content-Type: text/plain' -d '{"action":"hello"}' 'THE_EXEC_ADDRESS'
   ```

   It must answer `{"ok":false,"code":"bad_request"}`. If it asks to sign in,
   stop: the website cannot use it.
10. Everyone signs in on their own phone at `/staff` with the user and PIN from
    the email. A user is `BNB-` and a first name, or the Employee ID when two
    people share one; a partner's user is the id in `PARTNERS`, in capitals.
11. After a day of trial, set `DRY_RUN` to `false`.

| Script Property | Value |
| --- | --- |
| `ATTENDANCE_SHEET_ID` | the id in the attendance spreadsheet's address |
| `LOG_SHEET_ID` | written by `createLog` |
| `PARTNERS` | ids and display names: one shared `BNB-PARTNER=Partners`, or one each, which tells the Log who decided |
| `NOTIFY_EMAILS` | who gets the evening email, separated by commas |
| `DRY_RUN` | `true` while trying it; anything but a clear "off" counts as on |
| `FOR_PARTNER` | a partner id, for the functions about one partner; cleared after use |

The script also keeps `USER_…`, `PIN_…`, `PHONES_…`, `TRY_…` and `SIGN_…` (names, hashes and
counts only) and the trigger id. Leave those alone.

| Run in the editor | What it does |
| --- | --- |
| `checkSetup` | Read-only report on sheets, staff, rules, Log and settings |
| `issuePins`, `issuePartnerPins` | A user and a PIN for those who have none |
| `resetPartnerPin` | New PIN for one partner, and unlocks them |
| `revokePartnerPhones` | Signs out all phones of one partner and ends the PIN |

When someone leaves, sign out their phones from the website, then set their Status
on Setup. A partner who leaves: take them off `PARTNERS`, then run
`revokePartnerPhones`. The evening check also signs out anyone who is no longer
on either list. Never give an old Employee ID to a new person.

## Try it safely

- `checkSetup` writes nothing and sends nothing, however often it is run.
- With `DRY_RUN` on, everything answers and is logged as "Trial: would write",
  no month tab is written, and an approved request stays waiting so that it can
  be approved for real.
- `node --test scripts/apps-script-attendance/test/*.test.js` runs everything
  against in-memory fakes. It needs no Google account.

## Undo it

1. Deploy, Manage deployments, Archive. Taps and approvals stop at once.
2. Triggers, delete the evening check.
3. Remove the script's owner from the attendance spreadsheet's sharing, if nothing
   else needs it.
4. Marks already written stay. The Log has the old and new value of each, so
   any of them can be put back by hand.

## API for the website

`POST` to the `/exec` address with `Content-Type: text/plain` (so there is no
preflight) and a JSON body under 1,000 characters. The answer is JSON and the
HTTP status is always 200, so read `ok`. Unknown or missing fields are refused.
`GET` says only that the service is running. Dates are `yyyy-MM-dd`.

| Action | Who | Body besides `action` |
| --- | --- | --- |
| `signIn` | anyone with a user and PIN | `user`, `pin` |
| `me` | any signed-in phone | `token` |
| `tap` | staff | `token`, `pin`, `kind` ("in", "out"), `distance` (metres, or null) |
| `request` | staff | `token`, `pin`, `kind` "half" with `from`, or "leave" with `from` and `to` |
| `cancel` | staff | `token`, `pin`, `request` |
| `session` | partner | `token`, `pin` |
| `day` | partner | `token`, `session`, `date` |
| `approve` | partner | `token`, `session`, and `scope` "request" with `request` and optional `code` (L or UL for leave, WW or P for a worked weekly off), "person" with `date` and `employee`, or "at_shop" with `date` |
| `decline` | partner | `token`, `session`, `request` |
| `mark` | partner | `token`, `session`, `date`, `employee`, `code` |
| `signOut` | partner | `token`, `session` |
| `revokePhones`, `resetPin` | partner | `token`, `session`, `employee` |

| Code | Say |
| --- | --- |
| `bad_request`, `too_large` | Something went wrong; start again |
| `not_paired`, `not_allowed`, `not_active` | This phone cannot do that; ask a partner |
| `wrong_sign_in`, `too_many_phones`, `no_pin` | That user and PIN do not match; ask a partner for a free phone place or a PIN |
| `wrong_pin`, `locked` | Wrong PIN, `triesLeft` left; locked until `untilText` |
| `session_expired` | Sign in again |
| `date_past`, `date_future`, `month_closed`, `not_working_day` | That day cannot be used |
| `range_too_long`, `crosses_year`, `too_far`, `overlaps`, `too_many_requests`, `too_many_today` | That request cannot be made |
| `unknown_request`, `already_decided`, `conflict` | The request is gone, decided (`state`), or clashes with `dates` |
| `unknown_person`, `already_marked`, `absence_stays`, `has_formula`, `odd_cell` | That cell or person cannot be used |
| `busy` | Try again; a repeat is safe |
| `sheet_problem` | Show `message` and ask them to tell a partner |

Treat no answer at all as unknown and offer Retry. Taps, marks, cancels and
decisions on requests can be repeated safely. A repeated `request` answers
`overlaps` and a repeated early approval `already_marked`, so read `me` or `day`
again instead.

## Security

- Nothing is read from a sheet until a token or a right PIN has been recognised. One table in `Code.js` says which role may use each action and
  what it must prove; an action that is not in it does not exist. A staff token
  never reaches a partner action, even with a partner's session.
- A session belongs to one phone of one partner and ends after 10 minutes,
  however much it is used. Taking someone off `PARTNERS`, or cutting off the
  phone, ends it at once.
- PINs are salted and hashed 1,000 times. Tokens and sessions are random,
  and only their hashes are kept. All are compared in constant time.
- Five wrong PINs on their own phone lock a member of staff for 15 minutes and a
  partner for 30. Signing in on a new phone has its own count, shut for a day:
  a stranger who guesses cannot lock the phone a person already has. The script's
  owner gets an email about a partner's lock, about guessing (once a day at
  most) and about every new phone. An unknown user, a wrong PIN and a shut
  sign-in say the same, though how long they take may differ; a new PIN from a
  partner opens it again.
  Wrong tries on a person's own phone are forgotten after a quiet hour. The count is kept in the cache and in a
  property, and the stricter one wins.
- The salary columns are never read: not in Setup's staff table, not on the Monthly
  Summary. Month tabs and the settings above the staff table are read whole.
- A day cell that is the output of an array formula looks empty of any formula, so
  keep day cells typed, as they are now.
- Editor functions work only for the script's owner. The evening check accepts
  only the id of its own trigger.
- Every Log cell is stripped of control characters and can never be a formula.
  PINs, tokens and names never go to the script's own log.

| Scope | Why |
| --- | --- |
| `spreadsheets` | Opens the attendance spreadsheet by id and makes the Log. The narrower scopes only reach the file a script is bound to |
| `script.send_mail` | The evening email, PINs, new phones and the lock warning. It cannot read mail |
| `script.scriptapp` | Installs the evening trigger |
| `userinfo.email` | Checks that the script's owner is running an editor function |

## Deliberately not here

Salary, working out balances, deleting marks, staff lists on a staff phone,
stored locations, leave for a past day (a partner marks it).

## Trade-offs

- **A user and a PIN instead of a one-time code** for a new phone, as the owners
  asked. The price is that a 4-digit PIN can be guessed at from anywhere, slowly:
  five tries a day of 10,000, which is years, and guessing is reported.
- **One shared partner user** is simple. The price is that the Log cannot say which
  partner decided.
- **Location can be faked, and needs permission.** It is a hint for a partner,
  not proof. That is why a tap on its own writes nothing.
- **Present by default** saves a partner a decision per person per day. The
  price is that an absence nobody reports becomes P, so the evening email names
  everyone who was marked present without a check-in.
- **Partners sign in with a PIN, not a Google account.** That keeps everything
  on one website. The price is a secret that can be shared, hence the signed-in
  phone, the long lock and the short session. Ticking a box in a sheet was the
  other choice; it needs no login, but partners wanted one place.
- **A script inside the attendance sheet** was rejected: every editor could
  change it, and viewers could read its code.
- **A database with two-way sync** was rejected: two copies drift apart.

## Known limits

- The script stops if its owner's account closes or loses the sheet. Its permission
  reaches every spreadsheet of that account, though the code opens only the two in
  its settings.
- The owner of either spreadsheet can always edit it. Anyone signed in as the
  script's owner can do everything and can read the PIN emails. Do not keep that
  account signed in on a phone staff use.
- Someone can lend a phone and a PIN. Anyone holding a signed-in phone can lock its
  owner out for a while.
- Anyone who knows a user name can shut its sign-in on new phones for a day with
  five wrong PINs. Phones already signed in are not touched. A partner's New PIN
  opens it; sign in straight away.
- A sign-in whose answer is lost takes up a phone place: sign out the phones and
  give a new PIN.
- The first tap of a kind counts. An "in" sent from the bus stays "away", and
  "I'm leaving" by mistake stays. Leaving after midnight counts for the next day.
- The evening check runs within about 15 minutes of 22:30, so a later check-out
  is reported as missing.
- Approved leave for a later day cannot be taken back on the website: clear the
  cells by hand.
- In January the balance is unknown on a new spreadsheet, because December is
  on the old one. A request may not cross 31 December, and January leave can be
  approved only once `ATTENDANCE_SHEET_ID` points at the new year's spreadsheet.
- The notice rule and the cap are found by their labels ("notice"; "cap" or
  "maximum ... balance"), and the Monthly Summary by the headings Month,
  Employee and Closing Balance. If those differ, `checkSetup` says so; change
  the patterns at the top of `Layout.js`.
- `AT_SHOP_RADIUS_M` in `Input.js` is 150 m, wide enough for GPS indoors.
- Anyone can send requests to a public address. Junk is refused cheaply, but a
  flood could slow the service; mark by hand until it passes.
