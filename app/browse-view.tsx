import { budgetFromObjective, type Search } from "./agent-service";
import { categories, profile } from "./demo";
import { PromptInput } from "./today";

export function ExploreInput({ search, onChange, onFind, onWatch, busy }: {
  search: Search;
  onChange: (search: Search) => void;
  onFind: (search: Search) => void;
  onWatch: (search: Search) => void;
  busy: boolean;
}) {
  const budget = budgetFromObjective(search.objective);
  const request = { ...search, budget: search.budget ?? budget };
  return (
    <div className="mb-6 grid gap-4">
      <PromptInput objective={search.objective} busy={busy}
        onChange={objective => onChange({ ...search, objective })}
        onFind={() => onFind(request)} onWatch={() => onWatch(request)} />
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm text-secondary">Category
          <select className="field" value={search.category}
            onChange={event => onChange({ ...search, category: event.target.value as Search["category"] })}>
            <option value="Any">All categories</option>
            {categories.map(category => <option key={category}>{category}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm text-secondary">Max per person
          <input className="field w-32" type="number" min="1" max="1000000" step="1"
            placeholder={String(profile.budget)} value={search.budget ?? ""}
            onChange={event => onChange({ ...search, budget: event.target.value === "" ? null : Math.max(0, event.target.valueAsNumber) })} />
        </label>
      </div>
    </div>
  );
}
