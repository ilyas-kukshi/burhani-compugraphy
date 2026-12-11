# Going live (spec 0003)

One Vercel project serves the website (static files) and the API (one serverless function for `/api/*`),
at `https://burhani-compugraphy.vercel.app` (or whatever name Vercel gives the project). Data is in MongoDB
Atlas (free). People sign in with Google.

> **Plan:** Vercel Hobby, while this is a proof of concept with no revenue. Vercel's Hobby plan is for
> non-commercial use only, so before it's used for paid customer work, move the project to Vercel Pro
> (or a paid Render service: the backend also runs as a normal server, `apps/backend/dist/server.js`).

## 1. MongoDB Atlas (you)

1. Sign in at <https://cloud.mongodb.com> and create a **free (M0)** cluster in **Mumbai** (AWS ap-south-1),
   next to the Vercel function region (`bom1`, Mumbai).
2. **Database Access** → add a database user with a generated password (read and write to any database).
3. **Network Access** → add `0.0.0.0/0`. Vercel functions don't have fixed addresses, so Atlas can't be
   limited to them; the user's password protects the database.
4. **Connect → Drivers** → copy the connection string, put the password in, and add the database name
   before the `?`: `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/burhani-compugraphy?retryWrites=true&w=majority`.
   This is `MONGODB_URI`. Keep it private.

## 2. Vercel project (you, about 2 minutes)

1. <https://vercel.com/new> → import `ilyas-kukshi/burhani-compugraphy`. Leave the root directory as the repo
   root; `vercel.json` sets the install, build, output folder, function and region.
2. Before the first deploy, add **Environment Variables** (Production):
   - `MONGODB_URI`: from step 1.
   - `JWT_SECRET`: a long random string, e.g. from
     `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.
   - `OWNER_EMAIL`: your Google email.
   - `PUBLIC_URL`: the project's address, e.g. `https://burhani-compugraphy.vercel.app`.
   - `GOOGLE_CLIENT_ID`: from step 3 (add it after, then redeploy).
3. Deploy. Note the address Vercel gives the project.

## 3. Google sign-in client (you)

1. Open <https://console.cloud.google.com>, create a project "Burhani Compugraphy".
2. **Google Auth Platform → Branding**: app name "Burhani Compugraphy", your email as support and developer
   contact. **Audience**: External; while the app is in "Testing", add each person's Google email as a test
   user, or **Publish app** (basic profile and email need no Google review).
3. **Clients → Create client** → *Web application*. Authorised JavaScript origins: the Vercel address from
   step 2 and `http://localhost:5173`. No redirect URIs (the button uses a popup).
4. Copy the **Client ID** (ends in `.apps.googleusercontent.com`) into Vercel as `GOOGLE_CLIENT_ID`, and
   redeploy. It isn't secret.

## 4. First sign-in (you)

Open the address, **Sign in with Google** with the `OWNER_EMAIL` account. You're the Owner. Add everyone
else on the **People** page; they can sign in straight away.

## Later

- Every push to `main` that touches the website, backend or shared packages deploys (see `ignoreCommand`
  in `vercel.json`); pull requests get preview deployments.
- No keep-alive is needed: the API function starts on demand in about a second (plus a moment to connect
  to MongoDB on a cold start).
- Changing `JWT_SECRET` signs everyone out.
