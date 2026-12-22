# Contributing to Bellframe

Start with the [local demo](README.md#run-the-apps) or [engine example](examples/day.mjs). Use Node.js 24 and pnpm 11.9.0. The library and apps install separately. Keep the full checkout because the suite tests also read the example fixture.

## Report a problem

For ordinary bugs, open an issue with the revision, browser or Node version, steps, expected result and actual result. For timing problems include a synthetic date, IANA time zone, exact UTC instant and the smallest possible list of blocks. Include the division and whether the schedule came from the demo or cache. For suspected vulnerabilities follow [private reporting guidance](SECURITY.md).

Use fictional records throughout. Rewrite reports from scratch instead of uploading a school export, screenshot of an actual account, network trace or browser storage dump.

## Propose a change

1. Reproduce the behavior locally. Add a regression test or a short manual reproduction for interactions that require Chrome.
2. Keep the patch focused. Use the [architecture map](docs/architecture.md) to identify the relevant engine, UI or repository adapter. Maintain the same license for project code and include attribution for any new third-party material.
3. Run the relevant checks below. Review the diff and every new file for private data. Describe what changed, how you verified it, limitations and any effect on permissions, storage or published schedule compatibility.
4. Open a pull request against main. For visual changes include only demo captures. Identify any checks you could not run.

## Checks

From the root, run `pnpm install --frozen-lockfile` and `pnpm check`. This compiles the library and runs the unit tests and example. From [suite](suite/README.md), follow the separate build instructions and run `pnpm check`.

To iterate in the suite, use `pnpm --filter @bellframe/admin test --maxWorkers=2` or replace admin with extension, core or ui. Before proposing a timing change run both full checks. Keep package-size and startup limits intact.
