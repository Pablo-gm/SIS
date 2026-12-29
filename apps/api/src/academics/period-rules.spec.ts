import { findPeriodProblem } from './period-rules';

const range = (startsOn: string, endsOn: string) => ({
  startsOn: new Date(startsOn),
  endsOn: new Date(endsOn),
});
const year = range('2026-08-01', '2027-06-30');
const period = (name: string, startsOn: string, endsOn: string, levelId = 'high') => ({
  name,
  levelId,
  ...range(startsOn, endsOn),
});

describe('findPeriodProblem', () => {
  it('accepts back-to-back periods that fill the year', () => {
    expect(
      findPeriodProblem(year, [
        period('S2', '2027-01-01', '2027-06-30'),
        period('S1', '2026-08-01', '2026-12-31'),
      ]),
    ).toBeNull();
  });

  it('rejects periods outside the year', () => {
    expect(findPeriodProblem(year, [period('S1', '2026-07-31', '2026-12-31')])).toMatch('S1');
    expect(findPeriodProblem(year, [period('S2', '2027-01-01', '2027-07-01')])).toMatch('S2');
  });

  it('rejects overlaps, even of one shared day', () => {
    expect(
      findPeriodProblem(year, [
        period('S1', '2026-08-01', '2027-01-01'),
        period('S2', '2027-01-01', '2027-06-30'),
      ]),
    ).toBe('S1 and S2 overlap');
  });

  it('lets different levels overlap, but still compares within each level', () => {
    const semester = period('S1', '2026-08-01', '2026-12-31');
    const trimester = period('T1', '2026-09-01', '2026-11-30', 'middle');
    expect(findPeriodProblem(year, [semester, trimester])).toBeNull();
    expect(
      findPeriodProblem(year, [semester, trimester, period('S2', '2026-12-01', '2027-06-30')]),
    ).toBe('S1 and S2 overlap');
  });
});
