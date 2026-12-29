export type ApiProject = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

export const origin = process.env.NEXT_PUBLIC_PROJECT_API_URL?.replace(/\/+$/, "");
export const apiEnabled = Boolean(origin);

type Problem = { title?: string; errors?: Record<string, string[]> };

function isProject(value: unknown): value is ApiProject {
  if (!value || typeof value !== "object") return false;
  const project = value as Partial<ApiProject>;
  return [project.id, project.name, project.createdAt, project.updatedAt].every(
    (field) => typeof field === "string" && field.length > 0,
  );
}

async function request(path: string, method = "GET", name?: string, signal?: AbortSignal) {
  if (!origin) throw new Error("Project API is not configured.");
  const response = await fetch(`${origin}/api/projects${path}`, {
    method,
    signal: signal ?? AbortSignal.timeout(10000),
    cache: "no-store",
    ...(name !== undefined && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }),
  });
  if (!response.ok) {
    const problem: Problem = await response.json().catch(() => ({}));
    const validation = Object.values(problem.errors ?? {}).flat()[0];
    throw new Error(validation ?? problem.title ?? `Project request failed (HTTP ${response.status}).`);
  }
  return response;
}

export const projectApi = {
  async list(signal: AbortSignal): Promise<ApiProject[]> {
    const response = await request("", "GET", undefined, signal);
    const projects: unknown = await response.json();
    if (!Array.isArray(projects) || !projects.every(isProject)) {
      throw new Error("Unexpected project data. Check the API URL and refresh.");
    }
    return projects;
  },
  async create(name: string) {
    await request("", "POST", name);
  },
  async rename(id: string, name: string) {
    await request("/" + encodeURIComponent(id), "PATCH", name);
  },
  async remove(id: string) {
    await request("/" + encodeURIComponent(id), "DELETE");
  },
};
