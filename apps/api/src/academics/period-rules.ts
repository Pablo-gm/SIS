interface DateRange {
  startsOn: Date;
  endsOn: Date;
}

/**
 * Checks a school year's periods: inside the year, and no overlaps within a level (each level has
 * its own calendar). Returns what is wrong, or null.
 */
export function findPeriodProblem(
  year: DateRange,
  periods: (DateRange & { name: string; levelId: string })[],
): string | null {
  const outside = periods.find((p) => p.startsOn < year.startsOn || p.endsOn > year.endsOn);
  if (outside) return `${outside.name} is not within the school year's dates`;

  const sorted = [...periods].sort((a, b) => a.startsOn.getTime() - b.startsOn.getTime());
  for (const [i, period] of sorted.entries()) {
    const next = sorted.slice(i + 1).find((p) => p.levelId === period.levelId);
    // The end date is the period's last day, so the next one starts the day after at the earliest.
    if (next && next.startsOn <= period.endsOn) {
      return `${period.name} and ${next.name} overlap`;
    }
  }
  return null;
}
