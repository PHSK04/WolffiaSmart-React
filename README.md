# WolffiaSmart

Independent React + TypeScript + Vite frontend extracted from the Figma implementation. All required source modules are local copies; no imports or symlinks to the original project.

Run `npm ci`, then `npm run dev`. Open http://localhost:3012/?preview=1#overview for the complete UI preview. Build with `npm run build`.

The backend and databases are not copied. Production configuration currently reuses the existing GreenCropNAT API and Google/LINE sign-in settings through `.env.production`. Preview mode uses sample data. See src/features/wolffia/README.md for screen coverage and limitations.

## GitHub Pages

Publish this project in a separate repository named `WolffiaSmart`. In repository Settings → Pages, select **GitHub Actions** as the source. Push to `main` to run `.github/workflows/deploy-pages.yml`; `npm run build:gh` builds assets for `/WolffiaSmart/`.

The build reads public production configuration from `.env.production`; `VITE_API_URL` includes `/api`. GitHub Pages hosts the frontend only. The backend must allow the Pages origin and any social login redirects must be registered for this website. Do not put private credentials in `VITE_` variables, which are public browser configuration.

Account/device/time isolation changes and the pending backend rollout are documented in [docs/telemetry-isolation.md](docs/telemetry-isolation.md).
