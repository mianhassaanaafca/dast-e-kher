# Dast-e-kher (دستِ خیر)

Give what you don't use to someone nearby who needs it. One codebase makes the iPhone, Android, Windows, Mac and web apps.

- `src/app` – screens. `src/components` – shared pieces. `src/lib` – data, language, location.
- `supabase/migrations` – the whole backend: tables, access rules, distance search. Nobody can use the app or read posts without signing in.
- `desktop` – the Windows and Mac window. `store` – text and checklist for the app stores.

Without backend keys the app runs on **sample data**. Store builds refuse to run that way.

## Try it

```
npm install
npm run web        # in the browser
npm start          # scan the code with Expo Go on your phone
npm run desktop    # as a desktop app
npm test           # access rules and form checks
npm run typecheck
```

## 1. Backend (Supabase)

1. Create a project at supabase.com. Open **SQL Editor**, and run each file in `supabase/migrations` once, in order. Every night the database keeps a copy of its tables for 7 days, to undo mistakes; `0009` explains how to bring rows back. It is not a copy outside Supabase. From 200 MB it keeps 2 nights and from 400 MB none, because the free plan stops at 500 MB: move to a paid plan before then.
   Then deploy `supabase/functions/delete-old-chat-files` as an Edge Function with JWT checking off, and start its hourly timer (use your own project address):
   ```sql
   create extension if not exists pg_cron;
   create extension if not exists pg_net;
   select cron.schedule('delete-old-chat-files', '17 * * * *',
     $$select net.http_post('https://YOUR-PROJECT.supabase.co/functions/v1/delete-old-chat-files')$$);
   ```
2. Copy `.env.example` to `.env` and fill in the project URL, the **publishable** key (never the secret key) and your support email.
3. **Authentication → URL Configuration**: add the redirect addresses `dastekher://auth` and your website address.
4. **Authentication → Emails**: connect an email-sending service under *SMTP Settings* first; Supabase does not let you edit the templates without one, and the app's email codes need edited templates. Then in *Confirm signup*, *Magic link* and *Change email address*, show the code with `{{ .Token }}`. Under Email settings turn off *Secure email change*, because the app asks for one code, sent to the new address.

## 2. Sign-in methods

All four are in the app. Each needs switching on in **Authentication → Providers**. List the ones you switched on in `EXPO_PUBLIC_SIGN_IN`; the app hides the rest. **Google and email are enough to start and cost nothing**.

| Method | What you need |
| --- | --- |
| Email code | The email-sending service from the step above |
| Phone code | An SMS company account (Twilio, MessageBird, Vonage or similar). Every SMS costs money. Set a daily limit and turn on CAPTCHA or rate limits against abuse |
| Google | An OAuth client of type *Web application* in Google Cloud Console, with the callback address Supabase shows you |
| Apple | A paid Apple Developer account. Create a Services ID and a key. In Supabase's *Client IDs* put the Services ID first, then `com.dastekher.app`. The generated secret expires after 6 months, so set a reminder |

The email and phone live only in Supabase's private login table. The access rules never expose them, and `npm test` checks this.

## 3. Share it on WhatsApp

You send one link: `https://your-address/get`. It shows each person what to do on their phone.

| Phone | What people do |
| --- | --- |
| iPhone | Open the link in Safari, Share, Add to Home Screen. Apple does not allow installing an app file from WhatsApp |
| Android | Add to Home screen in the same way, or download the APK |
| Windows, Mac | Use the website, or download the app from section 4 |

**Website** (free on Vercel, at https://dastekher.vercel.app). The first address, on Cloudflare's pages.dev, did not open for everyone in Pakistan.

1. Put the address in `EXPO_PUBLIC_SITE_URL` and run `npm run web:build`. It makes `dist` and stops if `.env` is not filled in.
2. Deploy the `dist` folder to the Vercel project **dastekher**. `public/vercel.json` makes every address open the app. It also holds the security headers; `npm run web:build` fills in the Supabase address.
3. After a change of address, add it to Supabase's Site URL and redirect addresses, and change `WEBSITE` in `.github/workflows/apps.yml`.

You can connect your own domain later under **Settings → Domains**.
## 4. Android, Windows and Mac apps

GitHub builds all three for free and gives download links that never change. A Mac app can only be made on a Mac, which GitHub provides.

1. Put this project in a **public** GitHub repository. Files in a private one cannot be downloaded by other people.
2. Set `EXPO_PUBLIC_DOWNLOADS_URL=https://github.com/NAME/REPO/releases/latest/download` in `.env`.
3. Run `npm run github:secret`. In **Settings → Secrets and variables → Actions**, add a *secret* named `APP_SETTINGS` with the text of `github-secret.key`. Keep `android-key.p12` safe: without it, people must uninstall the app before they can get an update.
4. Installed apps compare their build number with the newest release and offer an **Update** button. Every new build reaches people this way.
5. Run **Actions → Build apps**. The files appear under **Releases**.
6. Build and upload the website again. The download buttons appear on `/get`.

People install each new version themselves. For a new version, change the code on GitHub and repeat step 4.

- **iPhone**: Apple does not allow installing an app file from a website. People add the website to the Home Screen. A real iPhone app needs a paid Apple Developer account and the App Store or TestFlight.
- **Android**: phones ask for permission to install from the browser. Google is starting to require that developers verify their identity even for apps shared outside the Play Store, worldwide from 2027. See developer.android.com/developer-verification.
- **Windows and Mac**: without paid certificates Windows shows a SmartScreen warning, and Macs block the first start until the person allows it.

To make only the Windows installer on this computer, run `npm run desktop:build` with `RELEASE=1`, in a short folder path such as `C:\dev\dast-e-kher`. "Use my location" uses the Windows location service. In testing it sometimes did not answer the first time; the app then asks people to choose their place on the map.

The map pictures come from OpenStreetMap, which is free for light use. If the app becomes very busy, switch `src/lib/map.ts` to a paid map service.

The stores remain possible later: use `eas.json` with `--profile production`, and `store/listing.md`.

## Running it

- Posts go from open to reserved to given and closed. The hourly timer from section 1 removes closed posts and their photos after 3 days, and chat files after 7.
- Male or female and the date of birth are in the table `private_details`. People save them once; to correct a mistake, change the row there.
- `src/lib/places.json` holds every province, district and tehsil. Tehsils without a known position use their district's.
- Reports: Supabase → Table editor → `reports`. Three different people reporting a post hides it automatically. To restore it, set its `status` back and mark the reports `resolved`.
- Master account: `supabase/migrations/0010_admins.sql` says how to add or remove one. In the app it has Account → All posts, and a Delete button on every post.
- Three different people reporting a person or that person's posts suspends the account. To lift it, mark those reports `resolved` and delete the person's row in `suspensions`. The terms promise a review within 24 hours.
- Add local-language words to `banned_words`. The starting list is short.
- To remove a person, delete them in Authentication → Users.
