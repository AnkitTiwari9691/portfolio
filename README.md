# Ankit Tiwari portfolio

Responsive portfolio website built with HTML, CSS and JavaScript. The site has no backend or database. The admin editor at `/admin.html` signs in with a predefined ID and password.

## Admin editing

1. Open `/admin.html` and sign in with the predefined admin ID and password (set in `admin.js`; only a SHA-256 hash of the password is stored).
2. Edit the content. Changes are kept as a draft in the browser you are using.
3. Click **Save changes**. This downloads `content.json`.
4. Replace `content.json` in the repo root with the downloaded file and commit it. Visitors see the new content after the host redeploys.

To change the admin ID or password, edit `assets/cms-config.js` (ID) and the hash constants in `admin.js` (`PREDEFINED_PASSWORD_SHA256`, `PREDEFINED_PASSWORD_FALLBACK`). Generate a hash with `echo -n 'your-password' | sha256sum`.

Security note: this is a static site, so the check runs in the visitor's browser. Anyone who reads the page source can see the hash and try to crack it. Use a strong password you don't use elsewhere.

## Preview locally

From this folder, run a static file server, for example:

```powershell
python -m http.server 8000
```

Open <http://localhost:8000>. A local file preview (`file://`) is not supported because browser modules and shared API requests require HTTP.

## Deploy

Upload this folder as the site root on a static host such as Netlify, GitHub Pages or Cloudflare Pages. No build command is required. Commit `content.json` alongside the site when you publish edits.

## Portfolio details

- The downloadable portfolio-themed resume is `assets/Ankit_Tiwari_Resume_Portfolio_Theme.docx`.
- The hero avatar photo is loaded from `assets/ankit-photo.png` with automatic fallback to the AT monogram card.
- Certificate scans and verification URLs were not supplied, so the certificate viewer shows the provided names and details only.
- The featured first project is **EngiLearn** (<https://www.engilearn-edu.online/>, source at <https://github.com/AnkitTiwari9691/EngiLearn-edu>), showcasing engineering lectures, RGPV previous year questions (PYQ), and AI tools. Both project cards feature dedicated "Live preview ↗" and "Explore on GitHub ↗" buttons.
