# Bellframe apps

Run these commands from the suite directory with Node.js 24 and pnpm 11.9.0. The app workspace includes its own shared core and UI packages. It builds independently of the standalone library at the repository root.

## Local demo

~~~sh
pnpm install --frozen-lockfile
pnpm dev
~~~

Open the admin URL printed by Vite and use /schedule. With no configuration the development server uses browser-local data. Try changing a day, opening Preview, saving the draft and reloading. Demo publishing stays in that browser.

To try the popup without an identity provider, put the following in a local .env.development.local file before starting Vite.

~~~ini
VITE_ADMIN_DEMO_MODE=true
VITE_ENABLE_AUTH_MOCK=true
~~~

Open /popup.html on the extension development URL and select **Continue with Google** to use the development mock. Both clients use synthetic fixtures. A demo publication in the admin panel does not update the extension. Chrome-specific features such as toolbar actions and alarms require an unpacked build.

## Build and verify

Copy .env.example to .env in a fresh checkout for an offline build with placeholder configuration. The sample key has no access to any service. These builds are for checking the package layout. Production authentication requires a configured backend.

~~~sh
pnpm check
~~~

For a machine with limited memory, run the tests with fewer workers.

~~~sh
pnpm -r --workspace-concurrency=1 test --maxWorkers=2
~~~

Build outputs are dist/admin and dist/extension. In Chrome, enable Developer mode on chrome://extensions and select Load unpacked with dist/extension. Register the resulting extension ID with your own authentication service.

## Connected installations

This repository includes the two clients. Operators supply the database, protected admin membership and publishing RPCs, Google OAuth bridge, callback site and authenticated schedule endpoint. The website and hosted infrastructure are separate. The sample addresses cannot serve real users.

- Review [admin persistence](apps/admin/src/data/supabaseRepository.ts), [admin sign-in](apps/admin/src/auth/google-oauth.ts), [extension configuration](apps/extension/src/config.ts) and [shared schemas](packages/core/src/contracts.ts). The extension expects published weeks only.
- Replace the reserved example hosts and client ID consistently across the source, build checks, manifest, tests and environment. Keep permissions limited to the exact service origins. Keep OAuth secrets and privileged database credentials on the server.
- Configure the school name, verified domain, time zone and house definitions in the shared package and clients. Supply your own privacy notice. The lightning widget stays disabled until you provide a public Earth Networks widget ID in VITE_LIGHTNING_WIDGET_ID.
- Use only synthetic data in contributions. Never commit local environment files, production schedules, identity records, provider keys or private signing material.

## License

Bellframe application code is covered by the same [GNU AGPL version 3 only](../LICENSE) as the standalone library. Copyright 2026 DarxJason. The bundled Inter font retains its [SIL Open Font License](apps/extension/public/fonts/OFL-Inter.txt). The welcome page credits its Material Symbols icons under the [Apache License 2.0](apps/extension/public/Apache-2.0.txt).
