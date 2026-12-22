# Bellframe app workspace

Use a full checkout and run the commands in this guide inside `suite/`. The standalone library has a separate lockfile. Use Node.js 24 and pnpm 11.9.0.

## Local demo

~~~sh
pnpm install --frozen-lockfile
pnpm demo
~~~

Open the [admin calendar](http://127.0.0.1:4173/schedule) and [popup](http://127.0.0.1:4174/popup.html). The demo binds to loopback and requires both ports. If either is busy, close the conflicting local server before retrying. Stop the demo with Ctrl+C.

Demo mode ignores operator environment files and VITE settings. It selects browser-local persistence and a mock account. Use a fresh browser profile and fictional data only. Neither app needs a live tenant. The admin and popup run on separate origins. A simulated publication does not change the popup. The admin Preview renders draft changes.

For the full [visual tour](../README.md#visual-tour), open the popup at 800 by 600 pixels or larger. The [side panel](http://127.0.0.1:4174/sidepanel.html) provides a narrow layout. Toolbar actions and alarms need Chrome extension APIs. The browser preview does not exercise them.

## Build and verify

In a clean checkout copy `.env.example` to `.env.production.local` in this directory. Use `cp .env.example .env.production.local` in a POSIX shell or `Copy-Item .env.example .env.production.local` in PowerShell. Keep any existing operator files separate. Never use live values for verification.

~~~sh
pnpm check
~~~

The check runs lint, type checking, tests, both builds, manifest verification and extension performance checks. Tests run one workspace at a time with at most two workers per package. Use `pnpm test` for just the unit tests. The example values make the package buildable. They cannot authenticate a real user.

Build outputs are dist/admin and dist/extension. In Chrome, enable Developer mode on chrome://extensions and select Load unpacked with dist/extension. Register the resulting extension ID with your own authentication service.

## Connected installations

This repository includes the two clients. Operators supply the database, protected admin membership and publishing RPCs, Google OAuth bridge, callback site and authenticated schedule endpoint. The website and hosted infrastructure are separate. The sample addresses cannot serve real users.

- Review [admin persistence](apps/admin/src/data/supabaseRepository.ts), [admin sign-in](apps/admin/src/auth/google-oauth.ts), [extension configuration](apps/extension/src/config.ts) and [shared schemas](packages/core/src/contracts.ts). The extension expects published weeks only.
- Replace the reserved example hosts and client ID consistently across the source, build checks, manifest, tests and environment. Keep permissions limited to the exact service origins. Keep OAuth secrets and privileged database credentials on the server.
- Configure the school name, verified domain, time zone and house definitions in the shared package and clients. Supply your own privacy notice. The lightning widget stays disabled until you provide a public Earth Networks widget ID in VITE_LIGHTNING_WIDGET_ID.
- Use only synthetic data in contributions. Never commit local environment files, production schedules, identity records, provider keys or private signing material.

## License

Bellframe application code is covered by the same [GNU AGPL version 3 only](../LICENSE) as the standalone library. Copyright 2026 DarxJason. The bundled Inter font retains its [SIL Open Font License](apps/extension/public/fonts/OFL-Inter.txt). The welcome page credits its Material Symbols icons under the [Apache License 2.0](apps/extension/public/Apache-2.0.txt).
