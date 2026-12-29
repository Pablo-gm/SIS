/** Date-only columns are Dates at midnight UTC in Prisma and YYYY-MM-DD in the API. */
export const toIsoDate = (date: Date) => date.toISOString().slice(0, 10);

export const parseRange = (range: { startsOn: string; endsOn: string }) => ({
  startsOn: new Date(range.startsOn),
  endsOn: new Date(range.endsOn),
});
