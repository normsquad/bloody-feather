# Accounts, friends and online matches

The game on its own plays against bots. Accounts, friends, private lobbies and matches with real people need one small program on the internet that is always there: the server. Cloudflare runs it free of charge.

## The easiest way: Cloudflare reads this repository

1. On https://dash.cloudflare.com open **Workers & Pages** and choose **Create application**, then **GitHub**. Sign in to GitHub if asked, and pick this repository.
2. Leave every setting as it is. The name has to be `bloody-feather`. Press **Save and Deploy**.
3. The page shows the address, `https://bloody-feather.SOMETHING.workers.dev`. Write it in `js/data/server.json`, add a version in `js/data/updates.js`, run `node tools/release.mjs` and push. Every Windows copy then knows the server with its next update.

Every push to `main` also updates the server. Accounts stay.

## Another way: from your own computer

1. Unpack the server folder and double-click **`cloud/put-online.bat`**. It needs Node.js and offers to install it.
2. Your browser opens. Sign in to Cloudflare, or make an account there (free, no card), and press **Allow**. The first time you also choose a name for your free `workers.dev` address. Take a neutral one: every copy of the game connects to it.
3. It then finds your game's folder, or asks you to drag it into the window, and writes the server's address into it. Start the game, open **Friends**, make your account.
4. Give friends **that same game folder** as a zip. Their copy knows the server already.

Run it again whenever there is a new version of the server. All accounts stay.

**What free means:** Cloudflare counts 100,000 requests a day, and 20 messages from a player count as one request. A player in a match sends about 15 messages a second, so the free plan covers roughly 35 hours of online play a day, added up over everybody. After that, online play stops until midnight UTC, and bots still work. The paid plan starts at 5 US dollars a month.

**Settings** go on the Cloudflare page: **Workers & Pages, bloody-feather, Settings, Variables and Secrets**. All are optional:

| Name | What it does |
| --- | --- |
| `MAIL_URL` and `MAIL_KEY` | Sends confirmation codes and lost-password mails through your own Google Apps Script, see below |
| `GOOGLE_ID` and `GOOGLE_SECRET` | "Sign in with Google", see below. The redirect address is `https://YOUR-ADDRESS.workers.dev/auth/google/back` |
| `CONTACT` | The address shown on your privacy page, `https://YOUR-ADDRESS.workers.dev/privacy` |

**Mails.** On https://script.google.com, signed in with your game's Gmail account, make a new project with the script below. Put a long made-up secret in the first line. **Deploy, New deployment, Web app**, execute as **Me**, access **Anyone**. The web app's address (it ends in `/exec`) is `MAIL_URL`, your secret is `MAIL_KEY`. Google allows about 100 mails a day.

```js
const KEY = 'CHANGE-THIS';
function doPost(e) {
  const m = JSON.parse(e.postData.contents);
  if (KEY.startsWith('CHANGE') || m.key !== KEY) return ContentService.createTextOutput('no');
  MailApp.sendEmail({ to: m.to, subject: m.subject, body: m.text, name: 'Bloody Feather' });
  return ContentService.createTextOutput('sent');
}
```

Without mails everything works too, but addresses are not confirmed and nobody can get back in after losing their password.

## The other way: your own server

You need a host that runs **Node 20 or newer**, keeps files on a **disk that survives restarts**, and gives you **https**. Usual names for this: "web service with a persistent disk", or a small virtual server. Free plans often delete files when they restart, and then every account is gone.

- Start command: `node server.mjs`
- Run exactly **one** copy. Two copies do not know about each other's players.
- Settings (environment variables):

| Name | Value |
| --- | --- |
| `PORT` | Most hosts set this themselves |
| `DATA` | A folder on the disk that survives, for example `/data`. Accounts and progress live here |
| `SCORES` | A file on the same disk, for example `/data/scores.json` |
| `PUBLIC_URL` | The address of your server, for example `https://play.example.com` |
| `TRUST_PROXY` | `1` when the host puts its own server in front of yours, as nearly all do. Without it, all players share one limit for wrong passwords |
| `BF_NO_UPDATE` | `1` |

Back up the `DATA` folder regularly. It holds e-mail addresses, so keep it private.

### Tell the Windows game where it is

In `desktop/config.json` write `"online": "https://play.example.com/"`, then build again. E-mail sign-in works from here on.

## Sign in with Google (optional)

1. Open https://console.cloud.google.com, make a project, and open **Google Auth Platform**.
2. Fill in the app name, your support address and your privacy policy. Audience: **External**. Scopes: only `openid` and `email`.
3. **Clients, Create client**, type **Web application**. Authorised redirect URI: `https://play.example.com/auth/google/back` with your own address.
4. Give the server `GOOGLE_ID` and `GOOGLE_SECRET` from that page. The secret belongs only on the server, never in the game or in a message.
5. Press **Publish app**. Until then only test users can sign in.

The game opens the player's normal browser, because Google does not allow its sign-in inside games. The browser then shows a six-digit code to type into the game.

### Mails

Either the Google script above (`MAIL_URL`, `MAIL_KEY`), or an account at https://resend.com with your own domain: `MAIL_KEY` (the API key) and `MAIL_FROM` (for example `Bloody Feather <hello@example.com>`).

## Before strangers use it

- Link a **privacy policy** on the Steam page. On Cloudflare a short one is ready at `/privacy`; read it and check that it fits. The server keeps: e-mail address, name, a scrambled password that cannot be turned back, the Google account number, friends, progress, and the time somebody was last online. Players can delete all of it themselves under Friends, Account.
- The game asks people to confirm that they are 13 or older. Some countries set a higher age.
- Decide who answers when a player reports a name or asks for help. Players can block each other.

## What to know

- Each player's own computer decides what they hit and what they have earned. That is fine among friends, but a cheater can fake both. Do not give prizes for ranks.
- Aerial Assault has no lobby option.
