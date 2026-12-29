import { NamedItemsCard } from './NamedItemsCard';

export function SubjectsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">Subjects</h1>
      <NamedItemsCard
        path="subjects"
        title="All subjects"
        addLabel="New subject"
        empty="No subjects yet. Add the ones your school teaches, such as Math."
      />
    </div>
  );
}
