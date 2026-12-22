# Bellframe

Bellframe gives staff a calendar for assigning school schedules and students a Chrome popup that counts down to the next class. A standalone TypeScript library provides the same kind of timing calculation for other applications.

[Run the apps](#run-the-apps) · [Try the library](#try-the-library) · [Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

## Visual tour

These screenshots show fictional schedules and scores in the local demo. The clock and dates depend on when you run it.

| Admin calendar | Student popup |
| --- | --- |
| [![Week calendar with assigned templates and the selected date](docs/images/calendar.png)](docs/images/calendar.png) | [![Popup showing time until the next class and fictional house standings](docs/images/popup.png)](docs/images/popup.png) |
| Select a date to inspect its blocks or change its schedule. | Open House Points on the Time tab to see standings beside the countdown. |

### Run the apps

Use Node.js 24 and pnpm 11.9.0. Start in a fresh checkout and browser profile. The demo needs no account, keys or database.

~~~sh
git clone https://github.com/DarxJason/Bellframe.git
cd Bellframe/suite
pnpm install --frozen-lockfile
pnpm demo
~~~

1. Open the [admin calendar](http://127.0.0.1:4173/schedule). Choose **Week** and select Monday in the sample week. The field trip warning is an example of a long block flagged for review.
2. Choose **Preview**. With A Schedule, Upper School and 09:12 selected, Period 1P has **28 minutes remaining**. Set the time to 09:40. The preview switches to **Passing time** with five minutes until Period 2P. Press Escape to return to the calendar.
3. Open the [extension popup](http://127.0.0.1:4174/popup.html) in a second tab at least 800 pixels wide. Choose **Open demo schedule**. Skip the optional tour and select **Schedule** to browse days. Return to **Time** to try the widgets.

[![Admin Preview showing the fictional draft at 09:12](docs/images/preview.png)](docs/images/preview.png)

The two demos use separate local stores. Admin Preview reflects draft changes. The standalone popup uses its own fictional week. Stop the servers with Ctrl+C. See [app setup and build instructions](suite/README.md) for the connected-service boundaries and unpacked extension build.

## Try the library

From the repository root, run the following commands. The library has its own lockfile and requires no browser.

~~~sh
pnpm install --frozen-lockfile
pnpm example
pnpm check
~~~

The [executable example](examples/day.mjs) evaluates a [fictional day in Paris](examples/day.json) at five fixed UTC instants. It checks each result, including the transition from class to passing time.

~~~text
09:30 UTC Studio is in progress 1800s remaining
10:00 UTC Passing time until Robotics 600s remaining
~~~

To try a different instant, use this in a module at the repository root after building.

~~~js
import { evaluateSchedule } from './dist/index.js';
import day from './examples/day.json' with { type: 'json' };

const result = evaluateSchedule({ ...day, now: new Date('2030-01-14T10:00:00Z') });
console.log(result.state, result.nextBlock?.name, result.secondsRemaining);
// between-blocks Robotics 600
~~~

The root check builds and tests the library and runs the example. The [app workspace](suite/) has a separate check. The [CI workflow](.github/workflows/ci.yml) defines separate jobs for both.

## Origin and usage

Bellframe is a generalized copy of scheduling software developed for [TPSTime](https://github.com/JosFa1/tpstime). The maintainer estimates that **more than 1,000 people use the original system each school day**. The link documents the project’s origin. The estimate has no independent verification and measures only the original deployment. Bellframe adoption has not been established.

The public edition includes the [admin client](suite/apps/admin/), [extension](suite/apps/extension/), [shared packages](suite/packages/) and [standalone engine](src/). It excludes the original website, hosted backend, production settings and school records. See the [maintenance guide](docs/maintenance.md) for how to document future use.

## Schedule rules

- Supply the local date in YYYY-MM-DD format and times in 24-hour HH:mm. A block includes its start and excludes its end. Use same-day blocks and avoid ambiguous or nonexistent local times during clock changes.
- Set isSchoolDay explicitly. An empty list on a scheduled day returns unavailable. A closed day returns weekend or no-school.
- During passing time the countdown targets the next non-passing block when available. Progress ranges from zero to one.
- Use validateScheduleBlocks before accepting edits. Check valid and issues for duplicate IDs, overlaps and invalid times. The evaluator can display a partial schedule with warnings even if validation fails.

## Participate

See [contributing](CONTRIBUTING.md) for synthetic bug reports and test commands, [maintenance](docs/maintenance.md) for review and release checks, and [security](SECURITY.md) for sensitive reports.

## License

Copyright 2026 DarxJason. Licensed under [GNU AGPL version 3 only](LICENSE). This software comes without warranty.

Keep the copyright and license notices when sharing copies. Mark modified versions with the changes and date. If users interact with your modified version over a network, prominently offer them the corresponding source as required by section 13. A link back to Bellframe is appreciated.
