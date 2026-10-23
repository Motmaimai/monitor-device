# Installation guide

The landing page ("Download guide" button) opens `/docs/setup.pdf`, served
statically from this folder. Drop the installation guide here as `setup.pdf`.

It is intentionally NOT bundled via an `import` in `src/pages/Home.jsx`, so a
missing file never breaks the production build — the button just 404s until
the file is present.

Note: the repo's root `.gitignore` ignores `*.pdf` globally, with an exception
added for `frontend/public/docs/*.pdf`, so a `setup.pdf` placed here *can* be
committed if you want it shipped with the app.
