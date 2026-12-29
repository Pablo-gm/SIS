import { useSearchParams } from 'react-router';
import type { SchoolYear } from '@sis/shared';
import { Select } from '../../components/ui';
import { useSchoolYears } from './api';

/** The year in the address (?year=), or else the current one. */
export function useSelectedYear() {
  const { data: years, isPending, error } = useSchoolYears();
  const [params, setParams] = useSearchParams();
  const year =
    years?.find((y) => y.id === params.get('year')) ??
    years?.find((y) => y.isCurrent) ??
    years?.[0];
  return {
    years: years ?? [],
    year,
    isPending,
    error,
    /** Other filters belong to the old year, so they are dropped. */
    selectYear: (id: string) => setParams({ year: id }, { replace: true }),
  };
}

export function YearSelect({
  years,
  value,
  onChange,
}: {
  years: SchoolYear[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <Select aria-label="School year" value={value} onChange={(e) => onChange(e.target.value)}>
      {years.map((y) => (
        <option key={y.id} value={y.id}>
          {y.name}
          {y.isCurrent ? ' (current)' : ''}
        </option>
      ))}
    </Select>
  );
}
