"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, FolderKanban } from "lucide-react";
import { listProjectsPage } from "@/lib/api/client";
import type { Project } from "@/types/api";

type Props = {
  projects: Project[];
  value: string;
  onChange: (projectId: string) => void;
  disabled?: boolean;
  allowAll?: boolean;
  allLabel?: string;
  status?: string;
  onSelectedProject?: (project: Project | null) => void;
};

export function ProjectPicker({ projects, value, onChange, disabled = false, allowAll = false, allLabel = "All projects", status = "active", onSelectedProject }: Props) {
  const pickerId = useId();
  const [open, setOpen] = useState(false);
  const [additionalProjects, setAdditionalProjects] = useState<Project[]>([]);
  const [projectSearch, setProjectSearch] = useState("");
  const [hasMoreProjects, setHasMoreProjects] = useState<boolean | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const pickerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const projectOptions = [...projects, ...additionalProjects.filter((project) => !projects.some((loaded) => loaded.id === project.id))];
  const visibleProjects = projectOptions.filter((project) => project.name.toLowerCase().includes(projectSearch.trim().toLowerCase()));
  const canLoadMore = hasMoreProjects ?? projects.length >= 100;
  const selectedProject = projectOptions.find((project) => project.id === value);
  const selectedIndex = allowAll && !value ? 0 : (allowAll ? 1 : 0) + Math.max(0, visibleProjects.findIndex((project) => project.id === value));

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!pickerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  useEffect(() => {
    if (open) listRef.current?.querySelector<HTMLButtonElement>(`[data-project-index="${selectedIndex}"]`)?.focus();
  }, [open, selectedIndex]);

  function focusProject(index: number) {
    listRef.current?.querySelector<HTMLButtonElement>(`[data-project-index="${index}"]`)?.focus();
  }

  async function loadMoreProjects() {
    setLoadingMore(true);
    setLoadError("");
    try {
      const page = await listProjectsPage(status, projects.length + additionalProjects.length, 50);
      setAdditionalProjects((current) => [...current, ...page.items]);
      setHasMoreProjects(page.pagination.hasMore);
    } catch {
      setLoadError("More projects could not be loaded.");
    } finally {
      setLoadingMore(false);
    }
  }

  function handleOptionKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const optionCount = visibleProjects.length + (allowAll ? 1 : 0);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      focusProject((index + direction + optionCount) % optionCount);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusProject(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusProject(optionCount - 1);
    }
  }

  function selectProject(projectId: string) {
    onSelectedProject?.(projectOptions.find((project) => project.id === projectId) ?? null);
    onChange(projectId);
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div className="project-picker" ref={pickerRef}>
      <button
        type="button"
        className="project-picker-trigger"
        ref={triggerRef}
        aria-label={`Project: ${selectedProject?.name ?? (allowAll ? allLabel : "No projects available")}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${pickerId}-options`}
        disabled={disabled || (projects.length === 0 && !allowAll)}
        onClick={() => setOpen((current) => !current)}
      >
        <FolderKanban size={15} aria-hidden="true" />
        <span className="project-picker-name">{selectedProject?.name ?? (allowAll ? allLabel : "No projects available")}</span>
        <ChevronDown className={open ? "project-picker-chevron open" : "project-picker-chevron"} size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="project-picker-popover">
          <div className="project-picker-popover-heading">
            <span>PROJECT WORKSPACE</span>
            <strong>Switch project</strong>
          </div>
          {projectOptions.length >= 100 && <label className="project-picker-search"><span className="sr-only">Search loaded projects</span><input type="search" value={projectSearch} onChange={(event) => setProjectSearch(event.target.value)} placeholder="Search loaded projects" aria-label="Search loaded projects" /></label>}
          <div className="project-picker-options" id={`${pickerId}-options`} ref={listRef} role="listbox" aria-label="Projects">
            {allowAll && <button type="button" role="option" aria-selected={!value} className={`project-picker-option ${!value ? "selected" : ""}`} data-project-index="0" onClick={() => selectProject("")} onKeyDown={(event) => handleOptionKeyDown(event, 0)}><span className="project-picker-option-icon"><FolderKanban size={15} aria-hidden="true" /></span><span className="project-picker-option-copy"><strong>{allLabel}</strong><small>Show projects across the workspace</small></span>{!value && <Check className="project-picker-check" size={16} aria-hidden="true" />}</button>}
            {visibleProjects.map((project, index) => (
              <button
                type="button"
                role="option"
                aria-selected={project.id === value}
                className={`project-picker-option ${project.id === value ? "selected" : ""}`}
                data-project-index={index + (allowAll ? 1 : 0)}
                key={project.id}
                onClick={() => selectProject(project.id)}
                onKeyDown={(event) => handleOptionKeyDown(event, index + (allowAll ? 1 : 0))}
              >
                <span className="project-picker-option-icon"><FolderKanban size={15} aria-hidden="true" /></span>
                <span className="project-picker-option-copy">
                  <strong>{project.name}</strong>
                  <small>{project.description || `${project.status} project`}</small>
                </span>
                {project.id === value && <Check className="project-picker-check" size={16} aria-hidden="true" />}
              </button>
            ))}
          </div>
          {canLoadMore && <button type="button" className="project-picker-more" onClick={() => { void loadMoreProjects(); }} disabled={loadingMore}>{loadingMore ? "Loading projects…" : "Load more projects"}</button>}
          {loadError && <span className="project-picker-error" role="alert">{loadError}</span>}
        </div>
      )}
    </div>
  );
}