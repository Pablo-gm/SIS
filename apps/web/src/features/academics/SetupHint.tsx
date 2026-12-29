import { Link } from 'react-router';
import { Alert } from '../../components/ui';

/** Shown where groups and classes can't be created yet. */
export function SetupHint() {
  return (
    <Alert tone="info">
      First add a school year and at least one school level on the{' '}
      <Link to="/school-years" className="font-medium underline">
        School years
      </Link>{' '}
      page.
    </Alert>
  );
}
