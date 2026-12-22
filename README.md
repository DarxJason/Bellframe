# Bellframe

A TypeScript library for timetable dashboards and countdown widgets. Given a local schedule and an instant, Bellframe tells you which block is active, what comes next and how many seconds remain. It uses native Intl time zones and Zod validation. No server or account is required.

## Try it locally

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
