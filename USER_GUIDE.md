# Motor Pool App — User Guide

This app is how staff book shared vehicles, pick up/return keys, and report on trips. Admins manage the fleet, bookings, and staff accounts; IT Admins manage all accounts.

## Getting an account

1. Go to the site and click **Sign up**.
2. Use your `@communityfoodbank.org` email — other email addresses aren't accepted.
3. Check your email for a verification link and click it. You can't log in until you do.
4. Didn't get the email? Go to **Log In**, try logging in anyway, and you'll be sent to a page where you can resend it.
5. Wait for approval. Once your email is verified, an Admin reviews your account. You'll get an email when it's approved, and you can log in from then on.

**Forgot your password?** Click **Forgot password?** on the log-in page, check your email for a reset link, and choose a new password.

After five incorrect passwords within 15 minutes, sign-in is temporarily locked for 15 minutes. You can wait, reset your password using the emailed link, or ask an administrator to unlock your account. The login page uses the same error for an incorrect password and a locked account.

## Booking a vehicle (Staff)

1. From the home page, pick a date and time window and click **Book a Vehicle**.
2. Choose an available vehicle and confirm.
3. If it books instantly, you'll get a **KeyCafe pickup code** — use it at the KeyCafe box to get the key.
4. If someone else already has a request in for that same time, yours goes to Transportation for review instead, and you'll be notified either way.

Use the same pickup code to return the key when you're done.

## Managing your bookings (Staff)

Open **Dashboard** in the top menu to see:
- **Current** — what you have checked out right now
- **Upcoming** — booked but not started yet (you can edit or cancel these)
- **Past** — everything before now

For **My Account → Booking History**, see everything you've booked in the last year.

After a trip, use the buttons on your dashboard to:
- **Report Mileage** — end mileage, fuel level, whether you picked up/dropped off food. You never enter a start reading: it's filled in automatically from the vehicle's odometer (the previous trip's end reading)
- **Report Issue** — flag a problem with the vehicle for Transportation
- **Return Vehicle** — a quick optional inspection checklist when you're done (you can skip it)

## Your account

**My Account → your name** lets you update your name/email or change your password. Note your email must stay a `@communityfoodbank.org` address.

If you're an Admin or IT Admin, the same menu lets you **View as Staff** to see the app the way a driver does, then **Return to your view** when you're done.

## For Admins

- **Dashboard** — a quick overview of what needs attention
- **Account Requests** — reached from the **Account Requests** tile on the Dashboard. New sign-ups wait here (after verifying their email) until you **Approve** them, which lets them log in and emails them, or **Decline** them, which removes the request
- **Reservations** — approve, deny, edit, or cancel bookings; see full booking history
- **Vehicles** — add a vehicle (you'll be asked for its current odometer reading, which the first trip starts from; a KeyCafe key is created for it automatically — nothing to set up in KeyCafe yourself), upload a JPEG, PNG, or WebP photo up to 5 MB, edit details, or view a vehicle's reservation and mileage history
- **Issues** — see everything reported by drivers, mark reviewed or dismiss
- **Log a trip** — the **+ Log a trip** button on the Admin Dashboard records a trip that happened without a booking: pick the vehicle, driver, date and times, and enter the end odometer. The start reading is filled in from the vehicle's previous trip. It's saved as a normal completed trip (marked "Logged manually"), so it appears in the Trip log, the mileage log and emailed reports, and updates the vehicle's odometer
- **Reports** — usage and mileage summaries. To email the **Trip log** (every trip in a date range), pick the From/To dates at the bottom of the Trip log section, enter the recipient's address and click **Send** — reports are not sent automatically
- **Drivers** (in the My Account menu) — a list of staff and their booking activity
- **Users** — find a staff account and unlock a temporarily locked login, send a password reset link, or delete the account. Resolve its pending, reserved, and active bookings before deleting it. Deletion disables access and removes the account's name and email, while retaining trip and activity records. It cannot be undone.

## For IT Admins

- **Users** — manage accounts of any role, unlock temporarily locked logins, send password reset links, delete accounts, change roles, deactivate accounts, or manually mark an email verified. You cannot delete, unlock, or reset your own account here; use My Account to change your password.
- **Activity Log** — a record of logins, logouts, role changes, login lockouts, and admin unlocks
- **API Status** — check whether the KeyCafe connection is working, and test it on demand
- **Notifications** — choose who is emailed when something needs attention (currently: whenever an issue is reported on a vehicle — by a driver, from a Return Vehicle inspection, or by an admin). Enter one or more addresses; leave it empty to turn the email off

## Common questions

**"Please verify your email before logging in"** — check your inbox for the verification link, or go to the log-in page and try again to get a resend option.

**"Account Pending Approval"** — your account hasn't been approved by an Admin yet. You'll get an email once it is.

**"You need to use an email address given to you by the Food Bank"** — only `@communityfoodbank.org` addresses can register or be used on an account.

**A vehicle isn't showing as available** — it may already be booked for that time, or marked Maintenance/Out of Service by an Admin.
