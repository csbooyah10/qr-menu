# Multilingual QR Menu

One website that shows each restaurant's menu in 中文 / English / 한국어 / 日本語.
Tourists scan a QR code at the table, pick dishes, and show a Chinese order list to staff.

## How it works

- `docs/index.html?r=<id>` shows the menu stored in `docs/menus/<id>.json`.
- Each restaurant has its own file: theme colors, logo, cover photo, dishes, prices, translations.
- No server, no database, no monthly API cost. Any static host works.

## Files

- `docs/index.html`, `app.js`, `style.css`: the menu customers see.
- `docs/editor.html`, `editor.js`: form editor with live phone preview.
- `docs/qr.html?r=<id>`: printable A4 sheet with 4 QR table cards.
- `docs/menus/*.json`: one file per restaurant.
- `docs/vendor/qrcode.js`: QR generator (MIT license, Kazuhiko Arase).

## Customer features

- Language switch; auto-picks the phone's language.
- Original Chinese name under every dish, so tourists can point.
- Labels: signature, spicy, vegetarian, for sharing, new.
- Prices: one price, sizes S/M/L, or 時價 market price.
- Sold-out switch.
- "My order list": shows dishes in Chinese, big text, for staff, plus estimated total.
- Common requests in Chinese: not spicy, no cilantro, no MSG, allergies, bill please.

## Add a new restaurant

1. Open `editor.html`, click **New menu**.
2. Set the menu id (e.g. `ah-bo-seafood`), name, hours, address, phone.
3. Pick a theme preset or set colors; upload logo and cover photo.
4. Add categories and dishes. Yellow boxes = missing translation.
5. Click **Download JSON**, put the file in `docs/menus/`, publish.
6. Open `qr.html?r=<id>` and print the table cards.

## Change prices or dishes later

1. Open `editor.html?r=<id>` (loads the published menu).
2. Edit, check the phone preview, **Download JSON**.
3. Replace `docs/menus/<id>.json`, publish again. The QR code stays the same.

## Publish (GitHub Pages)

The site is served from the `docs/` folder on the `main` branch.

- Easiest: on github.com open `docs/menus/`, click **Add file → Upload files**, drop the new `<id>.json`, commit. The live site updates in about 1 minute.
- Or with git: copy the file into `docs/menus/`, then `git add`, `git commit`, `git push`.

## Local test

```bash
cd docs && python3 -m http.server 8000
# open http://localhost:8000/index.html?r=hongmaogang
```

## Notes

- `hongmaogang.json` is a pitch demo. Dishes come from public reviews; prices are samples. Get the owner's real menu and permission before publishing.
- Uploaded photos are stored inside the JSON (resized). Keep a menu under ~1.5 MB; use image links for big menus.
