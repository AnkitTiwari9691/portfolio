# Ankit Tiwari portfolio

Responsive portfolio website built with HTML, CSS and JavaScript. The public site works without an account or backend. The shared admin editor at `/admin.html` becomes available after the one-time Supabase setup below.

## Shared admin setup

1. Create a Supabase project and open its SQL Editor.
2. Run the contents of [`supabase-setup.sql`](supabase-setup.sql). The policy only allows `ankitboss9691@gmail.com` to update portfolio content. To use a different admin email, change it in the SQL policy and in `assets/cms-config.js` before running the setup.
3. In Supabase Authentication, create the admin user for that email with a password. Keep public sign-ups disabled; create the account from the Supabase dashboard.
4. In Project Settings → API, copy the project URL and the **publishable/anon** key into `assets/cms-config.js` as `url` and `anonKey`. These are public client values. Never put a service-role key or admin password in this file.
5. Upload the full contents of this folder to the same static host. Visit `/admin.html`, sign in, edit text in the preview, click links to change their destinations or images to change their source and alt description, then choose **Save changes**. Saved content is shared with every visitor.

The portfolio can still be previewed without Supabase; it will show the included default content. Until the connection is configured, the admin page displays the setup notice and does not claim that edits were saved.

## Preview locally

From this folder, run a static file server, for example:

```powershell
python -m http.server 8000
```

Open <http://localhost:8000>. A local file preview (`file://`) is not supported because browser modules and shared API requests require HTTP.

## Deploy

Upload this folder as the site root on a static host such as Netlify, GitHub Pages or Cloudflare Pages. No build command is required. Configure Supabase as above before enabling shared editing. Keep `supabase-setup.sql` for account setup; it is not linked from the public portfolio.

## Portfolio details

- The downloadable portfolio-themed resume is `assets/Ankit_Tiwari_Resume_Portfolio_Theme.docx`.
- The hero avatar photo is loaded from `assets/ankit-photo.png` with automatic fallback to the AT monogram card.
- Certificate scans and verification URLs were not supplied, so the certificate viewer shows the provided names and details only.
- The featured first project is **EngiLearn** (<https://www.engilearn-edu.online/>, source at <https://github.com/AnkitTiwari9691/EngiLearn-edu>), showcasing engineering lectures, RGPV previous year questions (PYQ), and AI tools. Both project cards feature dedicated "Live preview ↗" and "Explore on GitHub ↗" buttons.
