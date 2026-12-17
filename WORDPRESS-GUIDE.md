# Guesty Booking Plugin: WordPress Implementation Guide

## 1. What this does

The plugin shows your Guesty properties on your existing WordPress pages using **shortcodes** (short text tags you place inside a page).

| Page | Shortcode | What appears |
|---|---|---|
| Listings page, e.g. `https://abc.com/holiday_homes/` | `[guesty_booking_list details_url="/property_detail/"]` | A grid of property cards (3 per row, 9 per page, with next and previous arrows) |
| Details page, e.g. `https://abc.com/property_detail/` | `[guesty_booking_details list_url="/holiday_homes/"]` | Full details of one property: photo gallery, description, amenities, address, map, date calendar, guests, price quote, and share buttons |

- Your existing page content stays as it is. The output appears **exactly where you place the shortcode**.
- All data comes live from the Guesty API. When a property is added in Guesty, a new card appears automatically. No code changes are needed.
- The plugin adds no files to your site root, so it cannot clash with your existing `index.php`.
- You do not need a code-snippet plugin. The shortcodes are created by the plugin itself.

## 2. Requirements

- WordPress 5.x or newer, PHP 7.4 or newer.
- Permalinks set to anything except "Plain" (Settings → Permalinks → "Post name" is recommended). The plugin uses the WordPress REST API.
- Guesty Booking Engine API credentials (a client ID and a client secret).

## 3. Step-by-step setup

### Step 1: Upload the plugin files

Using cPanel File Manager or FTP, create this folder on your server:

`wp-content/plugins/guesty-booking/`

Upload the three files so the structure is exactly:

```
wp-content/plugins/guesty-booking/
├── guesty-booking.php
└── assets/
    ├── guesty-booking.css
    └── guesty-booking.js
```

- `guesty-booking.php` goes directly in the `guesty-booking` folder.
- The CSS and JS files go inside a subfolder named `assets`.
- Do not upload `WORDPRESS-GUIDE.md`. It is documentation only.
- If you are updating an existing install, overwrite all three files.

### Step 2: Add your Guesty credentials

Open `wp-config.php` in your WordPress root. Add these lines **above** the line that says `/* That's all, stop editing! */`:

```php
define('GUESTY_CLIENT_ID',     'your-client-id');
define('GUESTY_CLIENT_SECRET', 'your-client-secret');
```

Keep the secret only in this file. Never put it in the plugin files, a page, or Git.

### Step 3: Activate the plugin

WordPress Admin → **Plugins** → find **Guesty Booking Listings** → **Activate**.

### Step 4: Check that the API works

Open this address in your browser (replace `abc.com` with your domain):

`https://abc.com/wp-json/guesty-booking/v1/listings?limit=3`

- You should see JSON data containing listings. Continue to Step 5.
- If you see a "Page not found" (404) message, go to Settings → Permalinks, choose "Post name", and click Save.
- If you see a message such as "Set GUESTY_CLIENT_ID…" or "Guesty token request failed", re-check Step 2.

### Step 5: Add the listings grid to your listings page

1. WordPress Admin → **Pages** → open your listings page (e.g. `holiday_homes`) → **Edit**.
2. Click the **+** button at the exact spot where the grid should appear, between your existing content.
3. Search for **Shortcode** and add that block.
4. Paste this into it:
   ```
   [guesty_booking_list details_url="/property_detail/"]
   ```
5. Click **Update**, then open the page to check it.

Change `/property_detail/` to the path of your own details page. A full URL (`https://abc.com/property_detail/`) also works.

### Step 6: Add the details to your details page

1. Pages → open your details page (e.g. `property_detail`) → **Edit**.
2. Click **+** where the details should appear, and add a **Shortcode** block.
3. Paste this into it:
   ```
   [guesty_booking_details list_url="/holiday_homes/"]
   ```
4. Click **Update**.

`list_url` is where the "← All properties" link goes. If someone opens this page without choosing a property, they see: "Please choose a property from the listings page."

### Step 7: Clear caches and test

Purge any caching plugin or CDN, then hard-refresh with Ctrl+F5. Then:

1. Open the listings page. You should see property cards, 3 per row on desktop and 1 per row on mobile.
2. Click **Book Now** (or a card image). You should land on `/property_detail/?id=…` with the property's details.
3. On the details page, click **Check-in**. A two-month calendar opens, with unavailable dates struck through. Pick a check-in date, then a checkout date.
4. Choose the number of guests, then click **Check availability**. A price quote appears.

## 4. Using other editors or themes

| Your page is built with | What to do |
|---|---|
| Block editor (Gutenberg) | Use the **Shortcode** block (Steps 5 and 6). |
| Classic editor | Paste the shortcode as plain text where you want it, then Update. |
| Elementor, WPBakery, Divi | Drag the **Shortcode** widget or module into the layout and paste the shortcode. |
| A custom theme PHP template | Add `<?php echo do_shortcode('[guesty_booking_list details_url="/property_detail/"]'); ?>` at the spot where the grid should appear. |

Optional: `[guesty_booking]` (with no `_list` or `_details`) shows the grid on its own page and switches to the details view when the URL contains `?id=`. Use it only if you want a single page for both.

## 5. How it works

- `guesty-booking.php` is the plugin file. It registers the shortcodes, loads the CSS, JS and Google Fonts (Jost, Libre Bodoni), and exposes these REST routes:
  - `GET /wp-json/guesty-booking/v1/listings` returns the property list (supports `limit`, up to 100, and `cursor`, plus filters).
  - `GET /wp-json/guesty-booking/v1/listing/{id}` returns one property.
  - `GET /wp-json/guesty-booking/v1/calendar/{id}?from=YYYY-MM-DD&to=YYYY-MM-DD` returns day-by-day availability, which feeds the calendar.
  - `POST /wp-json/guesty-booking/v1/quote` returns a price quote (JSON body: `listingId, checkIn, checkOut, guests, adults, children, infants, pets`).
- `assets/guesty-booking.js` builds the cards and the details page in the browser, using those routes.
- `assets/guesty-booking.css` styles everything. Every rule is scoped to `.guesty-booking`, so it does not affect the rest of your theme.
- The Guesty access token is cached by WordPress (a transient) until just before it expires. Guesty limits token renewals to 3–5 per 24 hours, so avoid repeatedly clearing transients.
- The browser only talks to your own WordPress site. The Guesty secret never reaches the visitor.

## 6. Troubleshooting

| Problem | What to do |
|---|---|
| The shortcode appears as plain text on the page | The plugin is not active (Plugins → activate it), or the quotes in the tag are curly. Retype them as straight `"`. |
| Blank area or an endless loading bar | Open the browser console (F12) for errors. Check Step 4. A security plugin or firewall may be blocking `/wp-json/`. |
| Cards or the calendar have no styling | Confirm `assets/guesty-booking.css` and `assets/guesty-booking.js` exist inside `wp-content/plugins/guesty-booking/assets/`. Then clear all caches and hard-refresh. |
| "Set GUESTY_CLIENT_ID and GUESTY_CLIENT_SECRET in wp-config.php." | The credentials are missing or empty (Step 2). |
| "Guesty token request failed." | The credentials are wrong, or the daily token limit was reached. Wait and retry, and avoid clearing transients. |
| Book Now opens the wrong page | Check the `details_url` value in the listings page shortcode. |
| Details page says to choose a property | The page was opened without `?id=`. Open it from a card on the listings page. |
| The map is empty | The property has no coordinates or address in Guesty. Open the browser console and look for the "no coordinates or address" message. |
| Old design after an update | Clear any caching or minify plugin, the CDN, and the browser cache. |

## 7. Customising

- Colours: the gold button colour is `#a67c00` (hover `#8a6600`) in `assets/guesty-booking.css`.
- Cards per page: `SIZE = 9` in `assets/guesty-booking.js`.
- Which filters the API accepts (city, price, bedrooms, etc.): the `$allowed` list in `listings()` in `guesty-booking.php`.
- Book Now currently checks availability and shows a price quote. It does not create a reservation. Creating a reservation through Guesty requires a Stripe payment token, which is a separate piece of work.

## 8. Security notes

- The REST routes are public and read-only. For high-traffic sites, add caching or rate limiting at the host level.
- Only whitelisted query parameters are forwarded to Guesty.
- Rotate the Guesty secret if it was ever shared or stored in a public place.
