# WolffiaSmart

Independent React + TypeScript + Vite frontend extracted from the Figma implementation. All required source modules are local copies; no imports or symlinks to the original project.

Run `npm ci`, then `npm run dev`. Open http://localhost:3012/?preview=1#overview for the complete UI preview. Build with `npm run build`.

The backend and databases are not copied. Production configuration currently reuses the existing GreenCropNAT API and Google/LINE sign-in settings through `.env.production`. Preview mode uses sample data. See src/features/wolffia/README.md for screen coverage and limitations.

## GitHub Pages

Live site: <https://wolffiasmart.github.io/>

This repository holds the source. The built site lives on `main` of the separate repository `wolffiasmart/wolffiasmart.github.io`, which GitHub Pages serves from the branch root. Run `npm run deploy` to build and push `dist` there; it only commits when the build output changed. The backend's `CORS_ORIGINS` on Render must include `https://wolffiasmart.github.io`.

The build reads public production configuration from a local `.env.production` (ignored by git); `VITE_API_URL` includes `/api` and currently points to the GreenCropNAT API on Render, which stores data in Neon PostgreSQL. GitHub Pages hosts the frontend only. The backend must allow the Pages origin and any social login redirects must be registered for this website. Do not put private credentials in `VITE_` variables, which are public browser configuration.

Account/device/time isolation changes and the pending backend rollout are documented in [docs/telemetry-isolation.md](docs/telemetry-isolation.md).
