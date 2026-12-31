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

## Admin page

Open `/admin` on the site to add sarees and change prices, names, descriptions, photos and sold out. Changes show in the shop straight away.

It needs two things in Railway:

1. A **volume** attached to the service. Saree data and new photos are kept there, with a daily backup for 30 days.
2. A variable called **`ADMIN_PASSWORD`**, at least 10 characters. Changing it signs everyone out.

`seed.json` is used only the first time the site starts with an empty volume. After that, editing it changes nothing.

## Change other things

| What | Where |
|---|---|
| Launch offer end date | `launchEnds` in `sarees.json` on the volume |
| WhatsApp number | `PHONE` in `public/index.html`, and the footer link |
| Combo discount | `COMBO_OFF` and `COMBO_MIN` in `public/index.html` |

`price` is the launch price. `regular` is the price after the launch offer ends.
