# Security and privacy

## Report a concern privately

Never put a vulnerability, private school detail, access token or account identifier in a public issue, pull request or discussion.

If GitHub offers **Report a vulnerability** in the [Security tab](https://github.com/DarxJason/Bellframe/security), use it. Otherwise, open a public issue titled **Private contact requested** containing only a request for a confidential channel. Wait for the maintainer to establish that channel before sharing details. For an incident involving an actual deployment, contact its operator directly.

In private, provide the affected revision, impact, a minimal synthetic reproduction and suggested remediation if available. Exclude credentials and personal data even from private reproductions. If a credential was exposed, notify its owner promptly for revocation or rotation.

## Scope and deployment

The review target is the current source on main. This project makes no commitment to backport fixes to older revisions. A working demo does not establish that a connected deployment is secure.

- Use the demo in a fresh browser profile. It stores test data locally. Only use fictional names, classes, schedules and scores.
- Treat everything in a client build, including VITE-prefixed configuration, as public. Keep privileged keys and OAuth secrets on the server. Never use live credentials in CI.
- The operator must enforce live administrator membership and authorization on every protected write. Verify authentication server-side before returning a published schedule. A client-side domain check cannot grant access.
- Keep OAuth callbacks and extension permissions restricted to the intended services. Review changes to session storage, cache ownership and recovery behavior before deployment.
- Review new images, logs, issue examples and generated archives before sharing. Check embedded metadata, browser profiles, tenant-specific URLs and previous Git history. Removing a reference from the current tree does not remove it from earlier clones.
