import type { FormEvent } from "react";
import { categories, type AssetFormValues } from "./model";
export function AssetForm({
  value,
  onChange,
  onSubmit,
  onCancel,
}: {
  value: AssetFormValues;
  onChange: <K extends keyof AssetFormValues>(key: K, nextValue: AssetFormValues[K]) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
}) {
  const inputClass =
    "mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";
  return (
    <form
      onSubmit={onSubmit}
      className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-3"
    >
      <h3 className="text-lg font-bold sm:col-span-2 lg:col-span-3">Edit audio details</h3>
      <label className="text-sm font-medium">
        Asset Name *
        <input
          required
          value={value.name}
          onChange={(event) => onChange("name", event.target.value)}
          className={inputClass}
          placeholder="e.g. Old Wooden Door Creak"
        />
      </label>
      <label className="text-sm font-medium">
        Category
        <select
          value={value.category}
          onChange={(event) => onChange("category", event.target.value)}
          className={inputClass}
        >
          {categories.map((category) => (
            <option key={category}>{category}</option>
          ))}
        </select>
      </label>
      <label className="text-sm font-medium">
        Game Project
        <input
          value={value.project}
          onChange={(event) => onChange("project", event.target.value)}
          className={inputClass}
          placeholder="e.g. Horror Prototype"
        />
      </label>
      <label className="text-sm font-medium">
        Tags
        <input
          value={value.tags}
          onChange={(event) => onChange("tags", event.target.value)}
          className={inputClass}
          placeholder="wood, creak, interior"
        />
        <span className="mt-1 block text-xs font-normal text-slate-500">Separate tags with commas.</span>
      </label>
      <label className="text-sm font-medium sm:col-span-2">
        Sound Design Notes
        <textarea
          value={value.notes}
          onChange={(event) => onChange("notes", event.target.value)}
          className={inputClass}
          rows={2}
          placeholder="Describe the sound or intended use..."
        />
      </label>
      <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
        <button
          type="submit"
          className="rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Save Changes
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold hover:bg-slate-100"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
