import type { Playback } from "@/features/settings/usePreferences";
import { AudioPreview } from "@/components/AudioPreview";
import type { AssetBrowser } from "./useAssets";
import { AssetForm } from "./AssetForm";
export function AssetTable({ browser, playback }: { browser: AssetBrowser; playback: Playback }) {
  const { assets, filteredAssets, selection, editor } = browser;
  const { selected, toggleAssetSelection, allFilteredSelected, toggleSelectAllFiltered } = selection;
  const { draft, startEditing, saveEdit, deleteAsset } = editor;
  return (
    <>
      {" "}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-5 py-4">
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  onChange={toggleSelectAllFiltered}
                  aria-label="Select all filtered audio assets"
                  disabled={filteredAssets.length === 0}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
              </th>
              <th className="px-5 py-4 font-semibold">Audio Asset</th>
              <th className="px-5 py-4 font-semibold">Category</th>
              <th className="px-5 py-4 font-semibold">Project</th>
              <th className="px-5 py-4 font-semibold">Tags</th>
              <th className="px-5 py-4 font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredAssets.map((asset) => (
              <tr key={asset.id} className="transition hover:bg-slate-50">
                {draft?.id === asset.id ? (
                  <td colSpan={6} className="p-4">
                    <AssetForm
                      value={draft}
                      onChange={editor.change}
                      onSubmit={saveEdit}
                      onCancel={editor.cancel}
                    />
                  </td>
                ) : (
                  <>
                    <td className="px-5 py-4">
                      <input
                        type="checkbox"
                        checked={selected.has(asset.id)}
                        onChange={() => toggleAssetSelection(asset.id)}
                        aria-label={`Select ${asset.name}`}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                      />
                    </td>
                    <td className="min-w-64 px-5 py-4">
                      <p className="font-semibold">{asset.name}</p>
                      <p className="mt-1 break-all text-xs text-slate-500">{asset.fileName}</p>
                      {asset.notes && (
                        <p className="mt-2 max-w-xs text-xs leading-5 text-slate-500">{asset.notes}</p>
                      )}
                      {asset.previewUrl ? (
                        <div className="mt-3 max-w-xs">
                          <AudioPreview src={asset.previewUrl} playback={playback} showStatus />{" "}
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-amber-700">
                          Demo item — import a file to enable playback.
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">{asset.category}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">{asset.project}</td>
                    <td className="min-w-40 px-5 py-4">
                      <div className="flex flex-wrap gap-1.5">
                        {asset.tags.length ? (
                          asset.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600"
                            >
                              {tag}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-slate-400">No tags</span>
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <div className="flex gap-2">
                        <button
                          onClick={() => startEditing(asset)}
                          className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => deleteAsset(asset.id)}
                          className="rounded border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </>
                )}
              </tr>
            ))}
            {filteredAssets.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                  No audio assets match your search or filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="border-t border-slate-200 px-5 py-4 text-sm text-slate-500">
        Showing {filteredAssets.length} of {assets.length} audio assets
      </div>
    </>
  );
}
