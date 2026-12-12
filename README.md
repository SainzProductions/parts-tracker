# Parts Tracker

A simple parts and supplies tracker for a construction company. Log each part ordered (product #, equipment, quantity, job site, date, status, notes), search past orders, and send a list to your parts supplier for a quote.

- Each person signs in with their own email and password, and their data is private to their account.
- Works on iPhone: open the site in Safari, tap Share → **Add to Home Screen**.

## How it's built
- Plain HTML/JS, no build step. Hosted on GitHub Pages.
- Data and sign-in run on [Supabase](https://supabase.com) (free tier).
- `config.js` holds the Supabase project URL and public key.
- `setup.sql` creates the database table and its privacy rules. Run it once in the Supabase SQL editor.

## Making updates
Edit the files and commit to `main`. GitHub Pages redeploys in about a minute. User data lives in Supabase, so updates never touch it.
