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
export type Library = {
  assets: AudioAsset[];
  projects: string[];
  theme: string | null;
  revision: string | null;
  rawProjects: string | null;
  invalidProjects: boolean;
};
export const categories = [
  "Ambience",
  "Foley",
  "Footsteps",
  "Impact",
  "UI",
  "Music",
  "Voice",
  "Creature",
  "Other",
] as const;
export type AssetFormValues = {
  name: string;
  category: string;
  project: string;
  tags: string;
  notes: string;
};
