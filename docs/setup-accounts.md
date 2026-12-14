# Turning on optional sign-in

Until these steps are done, babypandas runs in **guest-only mode**: every game works, guest stats are saved on the device, and the Sign In button is hidden. Everything below uses free tiers with no credit card.

You need three things:

| What | Where | Env vars it gives you |
|---|---|---|
| A database | MongoDB Atlas (free M0 cluster) | `MONGODB_URI` |
| A session secret | Any terminal | `BETTER_AUTH_SECRET` |
| Google sign-in (optional) | Google Cloud Console | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |

Email and password sign-in works as soon as the database and the secret are set. Google is optional: its button only appears when its keys are set.

---

## 1. MongoDB Atlas (about 10 minutes)

1. Sign up at https://www.mongodb.com/cloud/atlas/register. You can use "Sign up with Google". No card is needed for the free tier.
2. Create a project named `babypandas`.
3. **Create a cluster** and choose the **Free (M0)** tier. Pick the cloud region closest to most of your players, and name it `babypandas`.
4. **Database Access** (under Security): add a database user, for example `babypandas-app`, with the "Read and write to any database" role. Use the autogenerate button for the password and copy it somewhere safe.
5. **Network Access** (under Security): add `0.0.0.0/0` ("Allow access from anywhere"). Vercel's servers have no fixed IP addresses, so this is the standard setting for Vercel. The database stays protected by the user and password from step 4.
6. **Connect** → **Drivers** → copy the connection string. It looks like:
   ```
   mongodb+srv://babypandas-app:<db_password>@babypandas.xxxxx.mongodb.net/?retryWrites=true&w=majority&appName=babypandas
   ```
   Replace `<db_password>` with the password from step 4, and add the database name `babypandas` after `.net/`:
   ```
   mongodb+srv://babypandas-app:YOUR_PASSWORD@babypandas.xxxxx.mongodb.net/babypandas?retryWrites=true&w=majority&appName=babypandas
   ```
   If the password has special characters (`@ : / ? #`), URL-encode them, or generate a new password that uses only letters and numbers.

The app creates its collections (`user`, `session`, `account`, `games`) and indexes by itself on first use, so there's nothing to set up inside the database.

## 2. Session secret (1 minute)

Your local `.env.local` already has one. For production, generate a **different** one:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

## 3. Google sign-in (optional, about 10 minutes)

1. Open https://console.cloud.google.com/ and create a project named `babypandas`.
2. Go to **Google Auth Platform** (APIs & Services → OAuth consent screen):
   - App name `babypandas`, with your email as the support and contact email.
   - Audience: **External**.
   - Data access (scopes): the defaults are fine (`openid`, `email`, `profile`). They need no Google review.
   - When you're ready for everyone to use it, set **Publishing status → In production**. While the app is in *Testing*, only the test users you list can sign in.
3. **Clients → Create client** → *Web application*, named `babypandas web`:
   - **Authorized JavaScript origins:** `http://localhost:3000` and your live site, e.g. `https://babypandas.vercel.app`
   - **Authorized redirect URIs:** `http://localhost:3000/api/auth/callback/google` and `https://babypandas.vercel.app/api/auth/callback/google`
4. Copy the **Client ID** and **Client secret**.

## 4. Put the values in place

**Local development:** edit `.env.local` in the project folder. It's git-ignored, so it never reaches GitHub.

```
MONGODB_URI=mongodb+srv://...
BETTER_AUTH_SECRET=(already filled in)
BETTER_AUTH_URL=http://localhost:3000
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
```

Then restart `npm run dev`.

**Vercel:** Project → Settings → Environment Variables. Add the same five keys, with your production secret and `BETTER_AUTH_URL=https://<your-domain>`. Then **redeploy**: pages are built with sign-in on or off, so a deploy made before you added the keys still hides it.

## How it behaves

- Guests can play everything. Their results are saved on the device (Settings → Reset All clears them).
- Creating an account (email and password, or Google) leads to **Pick a username**, which is unique, 3–20 characters, letters, numbers, `_` and `.`.
- After signing in, games played as a guest on that device can be added to the account with one click.
- Signed-in players' finished games are saved to the `games` collection: game, mode, date, players, who won, and moves.
- Passwords are hashed by the auth library (scrypt) and never stored as plain text. There's no email verification and no password reset; adding them later needs a free email-sending service.
