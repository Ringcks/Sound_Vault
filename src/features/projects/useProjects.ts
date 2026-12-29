import { confirmAction } from "@/components/confirmAction";
import type { UpdateLibrary } from "@/features/library/useLibrary";
import { useState } from "react";
export function useProjects(projects: string[], updateLibrary: UpdateLibrary) {
  const [newProjectName, setNewProjectName] = useState("");
  function createProject() {
    const projectName = newProjectName.trim();
    if (projectName === "") {
      alert("Please enter a project name.");
      return;
    }
    if (projectName === "Unassigned" || projects.includes(projectName)) {
      alert("This project already exists.");
      return;
    }
    updateLibrary((current) => current, [...projects, projectName]);
    setNewProjectName("");
  }
  function renameProject(oldName: string, newName: string) {
    const updatedName = newName.trim();
    if (updatedName === "") {
      alert("Please enter a new project name.");
      return;
    }
    if (updatedName === "Unassigned" || projects.includes(updatedName)) {
      alert("This project name already exists.");
      return;
    }
    updateLibrary(
      (current) =>
        current.map((asset) => (asset.project === oldName ? { ...asset, project: updatedName } : asset)),
      projects.map((name) => (name === oldName ? updatedName : name)),
    );
  }
  async function deleteProject(projectName: string) {
    const confirmed = await confirmAction(
      `Delete project "${projectName}"? Its audio assets will remain in your library but become Unassigned.`,
    );
    if (!confirmed) {
      return;
    }
    updateLibrary(
      (current) =>
        current.map((asset) =>
          asset.project === projectName ? { ...asset, project: "Unassigned" } : asset,
        ),
      projects.filter((name) => name !== projectName),
    );
  }

  async function removeAsset(id: number, project: string, name: string) {
    if (await confirmAction(`Remove "${name}" from "${project}"?`)) {
      updateLibrary((current) =>
        current.map((asset) => (asset.id === id ? { ...asset, project: "Unassigned" } : asset)),
      );
    }
  }
  return {
    projects,
    newProjectName,
    setNewProjectName,
    createProject,
    renameProject,
    deleteProject,
    removeAsset,
  };
}
export type ProjectActions = ReturnType<typeof useProjects>;
