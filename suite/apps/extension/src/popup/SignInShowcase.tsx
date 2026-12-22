import { BellframeMark } from '@bellframe/ui';
import { Bell, CalendarDays, SlidersHorizontal, User, Utensils } from 'lucide-react';

const SCHEDULE = [
  ['1', 'English', '9:00 – 9:40 AM'],
  ['2', 'Precalculus', '9:45 – 10:25 AM'],
  ['3', 'History', '10:30 – 11:10 AM'],
  ['4', 'Chemistry', '11:15 – 11:45 AM'],
  ['5', 'Lunch', '11:50 AM – 12:30 PM'],
] as const;

const DEMO_NOTE = 'Demonstration only. The times shown are not live or accurate.';

const GLANCE = [
  ['8:20 AM', 'Precalculus', '#7ab8f7'],
  ['10:00 AM', 'Chemistry', '#b48cf0'],
  ['11:40 AM', 'Lunch', '#fdb414'],
  ['12:20 PM', 'English', '#5bcf7e'],
] as const;

/* Decorative, static sample shown beside the sign-in when the popup or side panel is wide. */
export function SignInGlance() {
  return (
    <aside className="signin__glance" aria-hidden="true">
      <div className="signin__glance-card">
        <p className="glance__head">
          <span>Next bell</span>
          <span className="glance__clock">
            <Bell />
            12:17 PM
          </span>
        </p>
        <div className="glance__next">
          <span className="glance__icon">
            <Utensils />
          </span>
          <p>
            <b>Lunch</b>
            <span>in 28 minutes</span>
          </p>
        </div>
      </div>
      <div className="signin__glance-card">
        <p className="glance__label">Today at a glance</p>
        <ul>
          {GLANCE.map(([time, name, color]) => (
            <li key={name} className={name === 'Lunch' ? 'is-current' : undefined}>
              <time>{time}</time>
              <i style={{ background: color }} />
              <span>{name}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="signin__demo-note">{DEMO_NOTE}</p>
    </aside>
  );
}

/* Decorative, static picture of the app shown beside the full-tab sign-in. */
export function SignInShowcase() {
  return (
    <aside className="showcase" aria-hidden="true">
      <div className="showcase__app">
        <header className="showcase__bar">
          <BellframeMark className="showcase__mark" />
          <span className="showcase__date">Mon, Aug 26</span>
          <span className="showcase__day">A Day</span>
          <span className="showcase__avatar">
            <User />
          </span>
        </header>
        <div className="showcase__body">
          <section className="showcase__schedule">
            <h2>Today’s Schedule</h2>
            <ol>
              {SCHEDULE.map(([num, name, time], index) => (
                <li key={num} className={index === 0 ? 'is-current' : undefined}>
                  <i />
                  <b>{num}</b>
                  <span>
                    <strong>{name}</strong>
                    <small>{time}</small>
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <div className="showcase__side">
            <section className="showcase__bell">
              <p className="showcase__label">
                <span className="showcase__tile">
                  <Bell />
                </span>
                Next bell
              </p>
              <p className="showcase__time">12:08</p>
              <p className="showcase__period">
                <b>Period 1</b> · English
              </p>
              <p className="showcase__range">9:00 – 9:40 AM</p>
            </section>
            <section className="showcase__today">
              <span className="showcase__tile showcase__tile--lg">
                <CalendarDays />
              </span>
              <p>
                <small>Today is an</small>
                <b>A Day</b>
                <small className="showcase__muted">You have 8 classes today.</small>
              </p>
            </section>
          </div>
        </div>
      </div>
      <ul className="showcase__features">
        <li>
          <span className="showcase__icon showcase__icon--blue">
            <CalendarDays />
          </span>
          <h3>See your schedule</h3>
          <p>View today’s classes with times, all in one place.</p>
        </li>
        <li>
          <span className="showcase__icon showcase__icon--green">
            <Bell />
          </span>
          <h3>Know what’s next</h3>
          <p>Get a live countdown to your next bell.</p>
        </li>
        <li>
          <span className="showcase__icon showcase__icon--purple">
            <SlidersHorizontal />
          </span>
          <h3>A/B days &amp; more</h3>
          <p>Automatically see A/B day, block schedule, and more.</p>
        </li>
      </ul>
      <p className="showcase__note">{DEMO_NOTE}</p>
    </aside>
  );
}
