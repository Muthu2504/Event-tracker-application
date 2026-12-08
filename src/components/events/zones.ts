/** All timezones, always including the current value (some runtimes list older names). */
export function zoneOptions(current: string): string[] {
  const zones = new Set(Intl.supportedValuesOf('timeZone'));
  for (const zone of ['Asia/Kolkata', 'UTC', current]) zones.add(zone);
  return [...zones].sort();
}
