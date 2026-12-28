# Store listing

| Field | Text | Limit |
| --- | --- | --- |
| Name (both) | Dast-e-kher: Free Items Nearby | 30 |
| Apple subtitle | Give and get things for free | 30 |
| Google short description | Give what you don't use to someone nearby. Always free, no selling. | 80 |
| Apple keywords | giveaway,donate,charity,reuse,neighbour,secondhand,clothes,books,furniture,khair,pakistan | 100 |
| Category | Apple: Social Networking. Google: Social | |

## Description

Most homes have something useful that nobody uses: an old fan, last year's school books, clothes that no longer fit. Someone close by may need exactly that. Dast-e-kher connects the two of you.

HOW IT WORKS
• Take a photo and post what you want to give
• People nearby ask for it and tell you why they need it
• You choose who receives it
• Agree in private chat on a public place to meet

FIND THINGS NEAR YOU
See items within 5, 10, 25 or 50 km, by newest or nearest. Use your location or just choose a city.

NEED SOMETHING?
Post what you need. A neighbour who has one at home can offer it to you.

PRIVATE BY DESIGN
• Your phone number and email are never shown to anyone
• Others see only your area and a rough distance
• Report or block anyone at any time

Everything is free. No selling and no ads. In English and Urdu.

## Data questions

Apple "App Privacy" and Google "Data safety" ask the same things. Nothing is used for tracking or ads. Data is encrypted in transit, and people can delete it in the app.

| Data | Collected | Linked to the person | Why |
| --- | --- | --- | --- |
| Name, email, phone | Yes | Yes | Account |
| Approximate location | Yes | Yes | App features |
| Precise location | No: rounded to about 1 km on the device before it is sent | | |
| Photos, posts, messages | Yes | Yes | App features |
| User ID | Yes | Yes | App features |

## Before you submit

Apple
- [ ] Add your support email, `/privacy` address and a support page
- [ ] Review account: create a user with email **and password** in Supabase (Authentication → Users → Add user). In the review notes write: "Sign in → Email → Use a password"
- [ ] Post a few real items near the reviewer's city, or tell them which city to choose
- [ ] Age rating: say yes to user-generated content and messaging
- [ ] Apple asks apps that use Sign in with Apple to also cancel the Apple sign-in when an account is deleted. **This is not built yet**, because it needs your Apple key on a server. Add it as a Supabase Edge Function before submitting
- [ ] Screenshots from an iPhone and an iPad (the app supports both)

Google
- [ ] Personal developer accounts must first run a closed test with at least 12 people for 14 days in a row
- [ ] Add the `/privacy` and `/delete-account` addresses
- [ ] Set the target age to 18 and over
- [ ] Upload `play-icon-512.png`, a 1024×500 feature graphic and phone screenshots

Everyone
- [ ] Check that nobody owns the name Dast-e-kher as a trademark where you will publish. A web search found no app with this name, which is not a legal check
- [ ] Have someone qualified read the privacy policy and terms. They describe what the app does, but they are not legal advice
- [ ] Have a native speaker read the Urdu text
