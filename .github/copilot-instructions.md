# AutoMarket Maroc — Copilot Instructions

## Project context

- AutoMarket Maroc is a used-car marketplace for Morocco.
- The public frontend uses vanilla HTML, CSS, and JavaScript in `🌐 Frontend/`.
- The admin dashboard is in `dashboard/`.
- Supabase is the backend; the project reference is `kdnwyemjbryypyfugkia`.
- The site is hosted on Vercel. Preserve the existing `vercel.json` rewrites and Content Security Policy when changing deployment configuration.

## Security requirements

- Never put a Supabase `service_role` key or other secret in application code or browser-facing configuration. Only the anon key may be used in the browser.
- Row Level Security (RLS) is enabled for all tables. Do not weaken or bypass RLS.
- The dashboard admin check is `private.is_site_admin()`: `profiles.is_site_admin = true`, `role = 'admin'`, and `active = true`. Client-side checks are only for UX; database authorization remains authoritative.
- Public visitors must submit messages only through the `submit-message` Edge Function.
- Never render untrusted data with `innerHTML`. Prefer DOM creation with `textContent`, or use an established sanitizer.

## Code and UI conventions

- Prefer small modules and follow existing project patterns.
- Avoid adding globals except for shared configuration.
- Public UI text supports French and Arabic; Arabic layouts use RTL.
- Preserve existing element IDs, JavaScript contracts, and working user flows unless a task explicitly requires changing them.

## Validation

- Always run the Playwright tests before finishing a task. Report any test failures or environment blockers clearly.
