# Route to Aikatan

A public guest map drawn with MapLibre GL JS on free OpenFreeMap vector tiles (OpenStreetMap data), with the fixed route, and a button that opens the same route in Google Maps.

- `index.html`: the page guests see after scanning the QR code. Map, directions, Start navigation button.
- `print.html`: the A4 printable sheet with the map, steps and a QR code.
- `print-arch.html`, `print-landscape.html`, `print-cards.html`: three alternative print designs (arched invitation, A4 landscape, two A5 cards per sheet).
- `print-a5.html`: map and directions side by side, as two A5 landscape cards on one A4 sheet.
- `print-a4-landscape.html`: the same map-and-directions layout as one full A4 landscape page. Open it in a browser, wait for "Map ready", then press Print and save as PDF or print.
- `map.js` and `style.css`: map styling and stop markers.
- `route.js`: all route data (stops, steps, road path, Google Maps link). Edit only this file if the route changes.

## Put it online with GitHub Pages

1. Create a new public repository, for example `aikatan-route`.
2. Upload these files to it.
3. Go to Settings > Pages, set Source to "Deploy from a branch", choose `main` and `/ (root)`, then save.
4. After a minute the site is live at `https://<username>.github.io/aikatan-route/`.
5. Open `https://<username>.github.io/aikatan-route/print.html` and print. The QR code points to the site's main page automatically.

## If the route changes

Edit `route.js` (and the Google Maps link in it) and commit. The address stays the same, so printed QR codes keep working.

To point the QR code at a different address, open `print.html?qr=https://your-link` before printing.

## After editing

Browsers keep files for up to 10 minutes. When you change `route.js`, `map.js` or `style.css`, also bump the `?v=` number on their links in `index.html` and `print.html` so phones load the new version right away.

## Guest page details

`route.js` also holds the wedding date (`event`), the venue address (`venue`), the contact numbers (`contacts`) and Bengali versions of every stop and step (`bn`). The guest page has an English / বাংলা switch.
