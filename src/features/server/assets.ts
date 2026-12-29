import { origin, workspaceFetch } from "../projects/projectApi";

export type Clip = {
  id: string;
  name: string;
  fileName: string;
  category: string;
  tags: string[];
  notes: string;
  projectId: string | null;
};
type Page = { items: Clip[]; total: number; page: number; pageSize: number };
const url = origin + "/api/assets";

export function download(id: string) {
  return url + "/" + encodeURIComponent(id) + "/download";
}

export function stream(id: string) {
  return url + "/" + encodeURIComponent(id) + "/audio";
}

async function send(path: string, options: RequestInit) {
  const response = await workspaceFetch(url + path, {
    cache: "no-store",
    signal: AbortSignal.timeout(60000),
    ...options,
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    const detail = Object.values(problem?.errors ?? {}).flat()[0];
    throw new Error(
      String(
        detail ||
          problem?.title ||
          "Asset request failed (" + response.status + ")",
      ),
    );
  }
  return response;
}

export async function list(query: string, signal: AbortSignal): Promise<Page> {
  const response = await send("?" + query, { signal });
  const data: Page = await response.json();
  if (
    !Array.isArray(data?.items) ||
    !Number.isInteger(data.total) ||
    !data.items.every(
      (a) =>
        a &&
        typeof a.id === "string" &&
        Array.isArray(a.tags) &&
        a.tags.every((t) => typeof t === "string") &&
        [a.name, a.category, a.notes, a.fileName].every(
          (v) => typeof v === "string",
        ),
    )
  ) {
    throw new Error("Unexpected asset data. Check the API address.");
  }
  return data;
}

export async function upload(files: File[]) {
  for (const file of files) {
    const body = new FormData();
    body.append("file", file);
    try {
      await send("", { method: "POST", body });
    } catch (error) {
      throw new Error(
        "Stopped at " +
          file.name +
          ". " +
          (error instanceof Error ? error.message : "Upload failed."),
      );
    }
  }
}

export function edit(
  ids: string[],
  changes: Partial<
    Pick<Clip, "name" | "category" | "tags" | "notes" | "projectId">
  > & { unassign?: boolean },
) {
  const bulk = ids.length > 1;
  return send(bulk ? "/bulk" : "/" + encodeURIComponent(ids[0]), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(bulk ? { ids, changes } : changes),
  });
}

export async function remove(ids: string[]) {
  for (const id of ids)
    await send("/" + encodeURIComponent(id), { method: "DELETE" });
}
