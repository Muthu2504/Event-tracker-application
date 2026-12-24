import { DateTime } from 'luxon';

/** All timezones, always including the current value (some runtimes list older names). */
export function zoneOptions(current: string): string[] {
  const zones = new Set(Intl.supportedValuesOf('timeZone'));
  for (const zone of ['Asia/Kolkata', 'UTC', current]) zones.add(zone);
  return [...zones].sort();
}

/** "Kolkata (GMT+5:30)" reads better than "Asia/Kolkata"; listed by city. */
export function zoneChoices(zones: string[], now = new Date()): [value: string, label: string][] {
  return zones
    .map((zone): [string, string] => {
      const city = zone.split('/').pop()!.replaceAll('_', ' ');
      return [zone, `${city} (GMT${DateTime.fromJSDate(now, { zone }).toFormat('Z')})`];
    })
    .sort((a, b) => a[1].localeCompare(b[1]));
}
