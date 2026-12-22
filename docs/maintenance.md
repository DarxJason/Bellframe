# Maintainer guide

This is a procedure for future work. Review the [commit history](https://github.com/DarxJason/Bellframe/commits/main/) and [workflow runs](https://github.com/DarxJason/Bellframe/actions) for what actually happened.

## Triage and review

1. Check for personal or deployment data before quoting a report. If found, limit exposure, contact the reporter privately and follow [security guidance](../SECURITY.md). Do not repeat the data in a regression test.
2. Reproduce an ordinary report against a specific revision using a fictional fixture. Record the local date, zone, instant and expected result. For a stale popup compare first paint, the refreshed view and the corresponding admin preview.
3. Identify the affected component using the [architecture map](architecture.md). Prioritize unauthorized access or data loss, incorrect schedule decisions, then presentation defects. Ask for the smallest missing reproduction step.
4. Review the regression test and behavior change together. Check for new network destinations, permission changes, incompatible cache records, cross-account draft restoration and accidental logging. Review lockfile changes separately.
5. Record actual commands and outcomes in the pull request. Link the issue and any remaining limitation. Close an issue only when the fix can be identified by revision.

## Before releasing a revision

- Use a clean checkout and run both [check sequences](../CONTRIBUTING.md#checks). Verify the workflow completed for that revision. Record runner versions if investigating a failure.
- Run the [demo](../README.md#run-the-apps). Edit a fictional day, inspect Preview, save the draft and reload. Check Schedule and Personalize in the popup. The demo clients have separate data stores.
- For extension changes, inspect suite/dist/extension/manifest.json and reload an unpacked copy in a clean Chrome profile. Test first launch, reopen, cached startup, loss of connectivity and logout against a dedicated test service when necessary. Document untested connected flows explicitly.
- Check the complete file list and diff, including untracked and binary assets. Review all captures at full size for identifiers. Regenerate captures from a new demo profile if needed. Never include environment files, build logs, browser state or live exports.
- For a versioned release, update only affected package versions. Keep the extension package and manifest aligned. Record the revision, user-visible changes, migrations, known limitations and last compatible revision. Require a separate decision before tagging, uploading a package or deploying. CI only checks the source.

## Evidence of use

Keep the [provenance note](../README.md#origin-and-usage) accurate. A reference to an earlier system establishes context. It cannot measure Bellframe adoption. If an operator volunteers evidence, obtain consent for an anonymous aggregate, include the observation window and definition of an active user, and state which software and revision was counted. Do not request raw logs or identify a school. Link public downstream integrations only with permission. Count real issues, reviews, fixes and releases through their public records.
