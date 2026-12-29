import { Fragment, useState } from "react";
import { Icon } from "@/components/Icon";
import type { Playback } from "@/features/settings/usePreferences";
import { AudioPreview, Deck, localTracks } from "@/components/AudioPreview";
import type { AssetBrowser } from "./useAssets";
import { AssetForm } from "./AssetForm";
export function AssetTable({ browser, playback }: { browser: AssetBrowser; playback: Playback }) {
  const { assets, filteredAssets, selection, editor } = browser;
  const { selected, toggleAssetSelection, allFilteredSelected, toggleSelectAllFiltered } = selection;
  const { draft, startEditing, saveEdit, deleteAsset } = editor;
  const [inspect, setInspect] = useState<number>();
  const [limit, setLimit] = useState(100);
  const detail = filteredAssets.find((a) => a.id === inspect);
  return (
    <Deck playback={playback} tracks={localTracks(filteredAssets)}>
      {limit < filteredAssets.length && (
        <div className="summary">
          Select all includes all {filteredAssets.length} matching assets, including those below the first{" "}
          {limit}.
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="clips w-full text-left text-sm">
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
            {filteredAssets.slice(0, limit).map((asset) => (
              <Fragment key={asset.id}>
                <tr
                  data-selected={selected.has(asset.id)}
                  data-inspecting={detail?.id === asset.id && !draft}
                >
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
                      <td>
                        <div className="clipName">
                          {asset.previewUrl ? (
                            <AudioPreview name={asset.name} src={asset.previewUrl} />
                          ) : (
                            <Icon name="file" />
                          )}
                          <div>
                            <button
                              title="Inspect details"
                              className="inspect"
                              aria-expanded={detail?.id === asset.id}
                              onClick={() => setInspect(detail?.id === asset.id ? undefined : asset.id)}
                            >
                              {asset.name}
                            </button>
                            {asset.previewUrl ? (
                              <p>{asset.fileName}</p>
                            ) : (
                              <span className="metadataBadge">Metadata only</span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">{asset.category}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">{asset.project}</td>
                      <td className="tags">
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
                {detail?.id === asset.id && !draft && (
                  <tr>
                    <td colSpan={6}>
                      <section className="inspector">
                        <button
                          className="float-right"
                          aria-label="Close inspector"
                          onClick={() => setInspect(undefined)}
                        >
                          <Icon name="close" />
                        </button>
                        <small>Asset inspector</small>
                        <h3>{detail.name}</h3>
                        <dl>
                          {[
                            ["Source", detail.fileData ? detail.fileName : "No attached audio"],
                            [
                              "File size",
                              detail.fileData ? (detail.fileData.size / 1024).toFixed(1) + " KiB" : null,
                            ],
                            ["Category", detail.category],
                            ["Project", detail.project],
                            ["Tags", detail.tags.join(", ") || "No tags"],
                            [
                              "Last edit",
                              detail.updatedAt ? new Date(detail.updatedAt).toLocaleString() : null,
                            ],
                          ].map(
                            ([key, value]) =>
                              value && (
                                <div key={key}>
                                  <dt>{key}</dt>
                                  <dd>{value}</dd>
                                </div>
                              ),
                          )}
                        </dl>
                        {detail.notes && <p>{detail.notes}</p>}
                      </section>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {filteredAssets.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                  {assets.length
                    ? "No audio assets match your search or filters."
                    : "No clips yet. Import WAV or MP3 files to begin."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="summary">
        Showing {Math.min(limit, filteredAssets.length)} of {assets.length} audio asset
        {assets.length === 1 ? "" : "s"}{" "}
        {limit < filteredAssets.length && (
          <button className="ml-3" onClick={() => setLimit((n) => n + 100)}>
            Show more ({filteredAssets.length - limit} remaining)
          </button>
        )}
      </div>
    </Deck>
  );
}
