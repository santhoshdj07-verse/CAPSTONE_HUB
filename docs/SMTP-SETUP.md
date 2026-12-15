# Email (SMTP) setup

Without these settings the app still works: every email (approval, guide allocation, marks, password reset link) is saved in **Admin, Email outbox**, and nothing is sent. With them, the same emails are really sent.

## Where to put the settings
In the file **`.env`** in the project folder (copy `.env.example` to `.env` first). Do not paste the password into chat, a document or Git (`.env` is already in `.gitignore`).

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your.account@gmail.com
SMTP_PASS=the-app-password
SMTP_FROM=Capstone Hub <your.account@gmail.com>
APP_URL=http://localhost:3000
```
- `APP_URL` is the address people open. It goes into the reset-password link, so on the live site it must be the real https address.
- Port 587 uses STARTTLS; port 465 uses SSL. The app picks the right mode from the port.
- Docker: the same `.env` is used (`env_file`). Restart with `docker compose up -d`.

## Which account to use
| Option | Host and port | Notes |
|---|---|---|
| Gmail (simplest for a demo) | smtp.gmail.com, 587 | Turn on 2-step verification, create an **App password**, and use that as SMTP_PASS (not your normal password). Gmail may rewrite the From address to your account. Check Google's current steps. |
| Outlook / Microsoft 365 | smtp.office365.com, 587 | The mailbox admin may have switched off SMTP sign-in; if so, ask them or use another option. |
| College mail server | ask the college IT office | Ask for host, port, user, password and an allowed From address. Best for sending to @kristujayanti.com addresses. |
| A mail service with a free plan | shown in the service's SMTP page | Needs a verified sender address. |

## Check it
1. Stop the server, edit `.env`, start again.
2. Run `npm run mail:test -- your.address@example.com`.
3. It prints `OK: email sent ...` or `FAILED: <reason>`. Look in the inbox and the spam folder.
4. In the app: Login page, Forgot password, enter a real student email. The link arrives by email and is also visible in Admin, Email outbox.

## What was verified
The sending code was tested here against a local mail receiver (the message arrived with the right text). It was **not** tested against Gmail, Outlook or your college server, because those need your credentials and this environment has no access to them. If `FAILED` appears, the reason text normally says what is wrong (wrong password, blocked sign-in, wrong port).

## Safety
- Use an account just for this project if you can.
- If the password was ever shared or committed, change it.
- Student emails sent from a personal Gmail look odd; for the final demo the outbox page is an acceptable proof.
