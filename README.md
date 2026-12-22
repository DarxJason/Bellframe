# Bellframe

Bellframe is a school scheduling system with a browser extension, an admin panel and a standalone TypeScript library. Staff assign schedules to specific dates. Students see the current class, the next bell and a countdown in Chrome.

## School deployment

The [TPSTime project](https://github.com/JosFa1/tpstime) uses the scheduling system that Bellframe grew out of. The maintainer reports that **more than 1,000 people use the system each school day**. This count covers the existing school deployment. Bellframe is the generalized public edition.

A schedule change can affect hundreds of countdowns at once. Administrators can preview a special day before publishing it. Students can see the next class and time remaining, even when the extension has to fall back to its last synced schedule.

## Choose a starting point

| Project | What it includes |
| --- | --- |
| [Admin panel](suite/apps/admin) | Calendar, templates, day overrides, draft recovery, previews, house scores and role management |
| [Chrome extension](suite/apps/extension) | Popup, side panel, offline cache, personal class names, timers and study tools |
| [Shared app packages](suite/packages) | Schedule contracts, validation, synchronization helpers and interface components |
| [Standalone engine](src) | Small TypeScript library for timetable and countdown integrations |

Follow the [app setup guide](suite/README.md) to run both clients locally with fictional schedules. The root commands below are for the standalone library.

## Try the engine locally

Use Node.js 24 and pnpm 11.9.0.

~~~sh
git clone https://github.com/DarxJason/Bellframe.git
cd Bellframe
pnpm install --frozen-lockfile
pnpm test
~~~

The tests build the library. Save this example as example.mjs in the project root and run it with Node.

~~~js
import { evaluateSchedule } from './dist/index.js';

const result = evaluateSchedule({
  now: new Date('2030-01-14T09:30:00Z'),
  calendarDate: '2030-01-14',
  timezone: 'Europe/Paris',
  isSchoolDay: true,
  blocks: [{
    id: 'a', name: 'Studio', type: 'class', sortOrder: 0,
    startTime: '10:00', endTime: '11:00',
  }],
});

console.log(result.state, result.currentBlock?.name, result.secondsRemaining);
// active-block Studio 1800
~~~

## Schedule rules

- Supply the local date in YYYY-MM-DD format and times in 24-hour HH:mm. A block includes its start and excludes its end. Use same-day blocks and avoid ambiguous or nonexistent local times during clock changes.
- Set isSchoolDay explicitly. An empty list on a scheduled day returns unavailable. A closed day returns weekend or no-school.
- During passing time the countdown targets the next non-passing block when available. Progress ranges from zero to one.
- Use validateScheduleBlocks before accepting edits. Check valid and issues for duplicate IDs, overlaps and invalid times. The evaluator can display a partial schedule with warnings even if validation fails.

## Contributing

Include a synthetic timetable, expected result and regression test with behavior changes. Keep real schedules, user information and credentials out of issues and pull requests.

## License

Copyright 2026 DarxJason. Licensed under [GNU AGPL version 3 only](LICENSE). This software comes without warranty.

Keep the copyright and license notices when sharing copies. Mark modified versions with the changes and date. If users interact with your modified version over a network, prominently offer them the corresponding source as required by section 13. A link back to Bellframe is appreciated.
