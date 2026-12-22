/** The salutation for the school-local hour: "Good morning", "Good afternoon" or "Good evening". */
export function salutationFor(hour: number): string {
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

/** "Good morning, Alex" for the school-local hour. */
export function greetingFor(name: string, hour: number): string {
  return `${salutationFor(hour)}, ${name}`;
}

export function schoolHour(now: Date, timeZone: string): number {
  return Number(
    new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(now),
  );
}
