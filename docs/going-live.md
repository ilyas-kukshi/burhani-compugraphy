# Going live (spec 0003)

One free Render web service serves the website and the API at `https://burhani-compugraphy.onrender.com`.
Data is in MongoDB Atlas (free). People sign in with Google.

## 1. MongoDB Atlas (you)

1. Sign in at <https://cloud.mongodb.com> and create a **free (M0)** cluster. Pick the region closest to
   Render's Singapore region (e.g. AWS Mumbai or Singapore).
2. **Database Access** → add a database user with a generated password (role: read and write to any database).
3. **Network Access** → add `0.0.0.0/0`. Render's free services don't have fixed addresses, so Atlas can't
   be limited to them; the user's password protects the database.
4. **Connect → Drivers** → copy the connection string, put the password in, and add the database name
   before the `?`: `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/burhani-compugraphy?retryWrites=true&w=majority`.
   This is `MONGODB_URI`. Keep it private.

## 2. Google sign-in client (you)

1. Open <https://console.cloud.google.com>, create a project "Burhani Compugraphy".
2. **Google Auth Platform → Branding**: app name "Burhani Compugraphy", your email as support and developer
   contact. **Audience**: External; while the app is in "Testing", add each person's Google email as a test
   user, or click **Publish app** (sign-in with basic profile and email needs no Google review).
3. **Clients → Create client** → *Web application*:
   - Authorised JavaScript origins: `https://burhani-compugraphy.onrender.com` and `http://localhost:5173`.
   - No redirect URIs are needed (the button uses a popup).
4. Copy the **Client ID** (ends in `.apps.googleusercontent.com`). This is `GOOGLE_CLIENT_ID`. It isn't secret.

## 3. Render (Claude, through the Render connector, with you)

1. Create the service from `render.yaml` (Blueprint). Render generates `JWT_SECRET` itself.
2. You paste into the service's **Environment**: `MONGODB_URI`, `GOOGLE_CLIENT_ID` and `OWNER_EMAIL`
   (your Google email). `PUBLIC_URL` is already set to the Render address.
3. The first deploy builds the website and backend; the health check is `/api/health`.

## 4. First sign-in (you)

Open the address, **Sign in with Google** with the `OWNER_EMAIL` account. You're the Owner. Add everyone
else on the **People** page; they can sign in straight away.

## Later

- Every merge to `main` that touches the website, backend or shared packages redeploys.
- The service calls its own `/api/health` every 12 minutes so it doesn't sleep. After a deploy or restart,
  the first visit can take about a minute ("Starting up…").
- Changing `JWT_SECRET` in Render signs everyone out.
