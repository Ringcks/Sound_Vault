export type AudioAsset = {
    id: number;
    name: string;
    fileName: string;
    category: string;
    project: string;
    tags: string[];
    notes: string;
    createdAt?: number;
    updatedAt?: number;
    previewUrl?: string;
    fileData?: Blob;
    hasAudio: boolean;
};

const database = "soundvault-library";
const store = "audio-assets";
const projectKey = "soundvault-projects";
const revisionKey = "soundvault-revision";

export type Library = {
    assets: AudioAsset[];
    projects: string[];
    theme: string | null;
    revision: string | null;
    rawProjects: string | null;
    invalidProjects: boolean;
};

export function releasePreviews(assets: AudioAsset[]) {
    for (const asset of assets) {
        if (asset.previewUrl) URL.revokeObjectURL(asset.previewUrl);
    }
}

function openDatabase(demos?: AudioAsset[]) {
    return new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(database, 1);
        let blocked = false;
        request.onblocked = () => {
            blocked = true;
            reject(new Error("Close other SoundVault tabs."));
        };
        request.onupgradeneeded = () => {
            if (blocked || !demos) return request.transaction?.abort();
            // Only a brand-new database receives demos. An existing empty store stays empty.
            const table = request.result.createObjectStore(store, { keyPath: "id" });
            if (localStorage.getItem("soundvault-initialized") !== "true") {
                for (const demo of demos) table.add(demo);
            }
        };
        request.onsuccess = () => {
            if (blocked) request.result.close();
            else resolve(request.result);
        };
        request.onerror = () => reject(request.error);
    });
}

function projectNames(names: string[], assets: AudioAsset[]) {
    const linked = assets.map(asset => asset.project.trim()).filter(name => name && name !== "Unassigned");
    return Array.from(new Set([...names, ...linked]));
}

function readProjects(raw: string | null): string[] | null {
    if (raw === null) return [];
    try {
        const value: unknown = JSON.parse(raw);
        if (Array.isArray(value) && value.every(name => typeof name === "string" && name.trim())) {
            return value;
        }
    } catch {
        // Keep malformed data intact until a backup can be made.
    }
    return null;
}

function validAsset(asset: AudioAsset) {
    return Number.isSafeInteger(asset.id) &&
        [asset.name, asset.fileName, asset.category, asset.project, asset.notes].every(value => typeof value === "string") &&
        Array.isArray(asset.tags) && asset.tags.every(tag => typeof tag === "string") &&
        (asset.fileData == null || asset.fileData instanceof Blob) &&
        (!asset.hasAudio || !!asset.fileData) &&
        [asset.createdAt, asset.updatedAt].every(time => time == null || Number.isFinite(time));
}

export async function loadLibrary(demos: AudioAsset[]): Promise<Library> {
    return navigator.locks.request(database, async () => {
        const rawProjects = localStorage.getItem(projectKey);
        const names = readProjects(rawProjects);
        const theme = localStorage.getItem("soundvault-theme");
        const revision = localStorage.getItem(revisionKey);
        const db = await openDatabase(demos);
        try {
            const assets = await new Promise<AudioAsset[]>((resolve, reject) => {
                const tx = db.transaction(store);
                const request = tx.objectStore(store).getAll();
                tx.oncomplete = () => resolve(request.result);
                tx.onabort = () => reject(tx.error);
            });
            if (!assets.every(validAsset)) throw new Error("Invalid audio record");
            for (const asset of assets) {
                asset.previewUrl = asset.fileData ? URL.createObjectURL(asset.fileData) : undefined;
                asset.hasAudio = Boolean(asset.fileData);
            }
            return {
                assets, projects: projectNames(names ?? [], assets), theme, revision,
                rawProjects, invalidProjects: names === null,
            };
        } finally {
            db.close();
        }
    });
}

function writeChanges(db: IDBDatabase, before: AudioAsset[], after: AudioAsset[]) {
    const previous = new Map(before.map(asset => [asset.id, asset]));
    const remaining = new Set(after.map(asset => asset.id));
    if (remaining.size !== after.length) throw new Error("Duplicate asset ID. Reload and retry the import.");

    return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(store, "readwrite");
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new Error("Storage transaction cancelled."));
        const table = tx.objectStore(store);
        try {
            for (const asset of after) {
                const old = previous.get(asset.id);
                if (asset === old) continue;
                const record = { ...asset };
                delete record.previewUrl;
                if (old) table.put(record);
                else table.add(record);
            }
            for (const id of previous.keys()) {
                if (!remaining.has(id)) table.delete(id);
            }
        } catch (error) {
            // Synchronous errors must also cancel requests already issued in this batch.
            tx.abort();
            reject(error);
        }
    });
}

function restore(key: string, value: string | null) {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
}

export async function saveLibrary(before: Library, next: Library): Promise<Library> {
    // Serialize cooperating tabs and reject a stale snapshot before it can overwrite edits.
    return navigator.locks.request(database, async () => {
        if (localStorage.getItem(revisionKey) !== before.revision ||
            localStorage.getItem(projectKey) !== before.rawProjects) {
            throw new Error("Another tab changed the library. Reload to see its changes.");
        }
        const projects = projectNames(next.projects, next.assets);
        const rawProjects = JSON.stringify(projects);
        const revision = crypto.randomUUID();
        // Never recreate a missing database from a stale in-memory library.
        const db = await openDatabase();
        try {
            if (before.invalidProjects && before.rawProjects !== null) {
                localStorage.setItem(projectKey + "-backup-" + revision, before.rawProjects);
            }
            // Stage small local values first so a quota failure cannot follow an audio commit.
            localStorage.setItem("soundvault-initialized", "true");
            localStorage.setItem(revisionKey, revision);
            try {
                if (rawProjects !== before.rawProjects) localStorage.setItem(projectKey, rawProjects);
                await writeChanges(db, before.assets, next.assets);
            } catch (error) {
                restore(revisionKey, before.revision);
                restore(projectKey, before.rawProjects);
                throw error;
            }
            return { ...next, projects, rawProjects, revision, invalidProjects: false };
        } finally {
            db.close();
        }
    });
}
