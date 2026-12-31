# Varnam World

The customer saree catalogue. Plain HTML served by a small Node server, with no packages to install.

## Run it

    npm start

Then open http://localhost:3000.

## Put it on GitHub

    gh repo create varnam-world --private --source=. --push

## Put it on Railway

1. In Railway, create a project from the GitHub repository.
2. Under the service's networking settings, generate a public domain.
3. Redeploy once, so link previews use the new address.

For your own domain, set the variable `SITE_URL`, for example `https://varnamworld.com`.

## Change things

| What | Where |
|---|---|
| Sarees, prices, sold out | `public/data.js` |
| Launch offer end date | `LAUNCH_ENDS` in `public/data.js` |
| WhatsApp number | `PHONE` in `public/index.html`, and the footer link |
| Combo discount | `COMBO_OFF` and `COMBO_MIN` in `public/index.html` |
| Photos | `public/p/` |

`price` is the launch price. `regular` is the price after the launch offer ends.
