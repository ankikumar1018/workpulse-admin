"use client";

import { FormEvent, useEffect, useState } from "react";
import { Archive, ArrowUpRight, Building2, CalendarDays, Edit3, FolderKanban, Plus, Save, X } from "lucide-react";
import { ListPagination } from "@/components/list-pagination";
import { ApiClientError, archiveProject, createProject, getOrganization, listProjectsPage, updateOrganization, updateProject } from "@/lib/api/client";
import type { Organization, PaginationMetadata, Project, User } from "@/types/api";

type Props = { user: User };
type ProjectForm = { name: string; description: string; startDate: string; endDate: string };
const emptyForm: ProjectForm = { name: "", description: "", startDate: "", endDate: "" };
const pageSize = 50;

export function ProjectWorkspace({ user }: Props) {
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [filter, setFilter] = useState("active");
  const [offset, setOffset] = useState(0);
  const [pagination, setPagination] = useState<PaginationMetadata>({ total: 0, limit: pageSize, offset: 0, hasMore: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<"create" | "edit" | null>(null);
  const [selected, setSelected] = useState<Project | null>(null);
  const [form, setForm] = useState<ProjectForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [orgEditing, setOrgEditing] = useState(false);
  const [orgName, setOrgName] = useState("");

  async function loadProjects(nextFilter = filter, nextOffset = offset) {
    setLoading(true); setError("");
    try {
      const page = await listProjectsPage(nextFilter, nextOffset, pageSize);
      if (page.items.length === 0 && nextOffset > 0) {
        const previousOffset = Math.max(0, nextOffset - pageSize);
        const previousPage = await listProjectsPage(nextFilter, previousOffset, pageSize);
        setOffset(previousOffset); setProjects(previousPage.items); setPagination(previousPage.pagination); return;
      }
      setProjects(page.items); setPagination(page.pagination);
    } catch (caught) { setError(caught instanceof ApiClientError ? caught.message : "Projects could not be loaded."); } finally { setLoading(false); }
  }

  async function changeFilter(nextFilter: string) { setFilter(nextFilter); setOffset(0); await loadProjects(nextFilter, 0); }
  async function changeOffset(nextOffset: number) { setOffset(nextOffset); await loadProjects(filter, nextOffset); }

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [org, projectPage] = await Promise.all([
          getOrganization(user.organizationId),
          listProjectsPage("active", 0, pageSize),
        ]);
        if (active) {
          setOrganization(org); setOrgName(org.name);
          setProjects(projectPage.items); setPagination(projectPage.pagination);
        }
      } catch (caught) { if (active) setError(caught instanceof ApiClientError ? caught.message : "Workspace data could not be loaded."); }
      finally { if (active) setLoading(false); }
    }
    load(); return () => { active = false; };
  }, [user.organizationId]);

  function openCreate() { setSelected(null); setForm(emptyForm); setModal("create"); }
  function openEdit(project: Project) { setSelected(project); setForm({ name: project.name, description: project.description ?? "", startDate: project.startDate ?? "", endDate: project.endDate ?? "" }); setModal("edit"); }
  function updateField(field: keyof ProjectForm, value: string) { setForm((current) => ({ ...current, [field]: value })); }
  async function saveProject(event: FormEvent) { event.preventDefault(); setSaving(true); setError(""); try { if (selected) await updateProject(selected.id, form); else await createProject(form); setModal(null); await loadProjects(); } catch (caught) { setError(caught instanceof ApiClientError ? caught.message : "Project could not be saved."); } finally { setSaving(false); } }
  async function archive(project: Project) { if (!window.confirm(`Archive ${project.name}?`)) return; setError(""); try { await archiveProject(project.id); await loadProjects(); } catch (caught) { setError(caught instanceof ApiClientError ? caught.message : "Project could not be archived."); } }
  async function saveOrganization(event: FormEvent) { event.preventDefault(); if (!organization) return; setSaving(true); try { const updated = await updateOrganization(organization.id, { name: orgName }); setOrganization(updated); setOrgEditing(false); } catch (caught) { setError(caught instanceof ApiClientError ? caught.message : "Organization could not be updated."); } finally { setSaving(false); } }

  return <div className="workspace-page">
    <div className="workspace-page-heading"><div><p className="eyebrow">WORKSPACE MANAGEMENT</p><h1>Organization & projects</h1><p className="heading-subtitle">Keep your operating context clear and your project state current.</p></div><button className="primary-button" onClick={openCreate}><Plus size={17} />New project</button></div>
    {error && <div className="workspace-error"><span>{error}</span><button className="icon-button" aria-label="Dismiss error" onClick={() => setError("")}><X size={16} /></button></div>}
    <section className="organization-card panel"><div className="organization-icon"><Building2 size={20} /></div><div className="organization-copy"><p className="panel-kicker">CURRENT ORGANIZATION</p>{orgEditing ? <form className="organization-edit" onSubmit={saveOrganization}><input value={orgName} onChange={(event) => setOrgName(event.target.value)} aria-label="Organization name" required /><button className="icon-button save-icon" aria-label="Save organization name" disabled={saving}><Save size={16} /></button></form> : <><h2>{organization?.name ?? "Loading organization"}</h2><span>{organization?.slug ?? user.organizationId} · {organization?.status ?? "loading"}</span></>} </div>{!orgEditing && <button className="text-button" onClick={() => setOrgEditing(true)}><Edit3 size={14} />Edit name</button>}</section>
    <section className="panel projects-panel"><div className="panel-heading"><div><p className="panel-kicker">PORTFOLIO</p><h2>Projects <span className="worker-count">{pagination.total}</span></h2></div><div className="filter-tabs" role="tablist"><button className={filter === "active" ? "filter-active" : ""} onClick={() => { void changeFilter("active"); }}>Active</button><button className={filter === "archived" ? "filter-active" : ""} onClick={() => { void changeFilter("archived"); }}>Archived</button></div></div>{loading ? <div className="empty-state"><div className="loading-mark">W</div><span>Loading projects</span></div> : projects.length === 0 ? <div className="empty-state"><FolderKanban size={25} /><strong>No {filter} projects yet</strong><span>{filter === "active" ? "Create the first project for this organization." : "Archived projects will appear here."}</span>{filter === "active" && <button className="text-button" onClick={openCreate}>Create a project <ArrowUpRight size={14} /></button>}</div> : <div className="project-table"><div className="project-table-head"><span>PROJECT</span><span>STATUS</span><span>DATES</span><span>ACTIONS</span></div>{projects.map((project) => <div className="project-row" key={project.id}><div className="project-name"><div className="project-badge"><FolderKanban size={16} /></div><div><strong>{project.name}</strong><span>{project.description || "No description"}</span></div></div><span className={`project-status ${project.status}`}>{project.status}</span><div className="project-dates"><CalendarDays size={14} /><span>{project.startDate || "No start date"}{project.endDate ? ` → ${project.endDate}` : ""}</span></div><div className="project-actions"><button className="icon-button" aria-label={`Edit ${project.name}`} onClick={() => openEdit(project)}><Edit3 size={15} /></button>{project.status !== "archived" && <button className="icon-button archive-button" aria-label={`Archive ${project.name}`} onClick={() => archive(project)}><Archive size={15} /></button>}</div></div>)}</div>}{pagination.total > pageSize && <ListPagination pagination={pagination} label="Projects" onOffsetChange={(nextOffset) => { void changeOffset(nextOffset); }} />}</section>
    {modal && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null); }}><form className="modal-card" onSubmit={saveProject}><div className="modal-heading"><div><p className="panel-kicker">{selected ? "EDIT PROJECT" : "NEW PROJECT"}</p><h2>{selected ? "Update project" : "Create a project"}</h2></div><button type="button" className="icon-button" aria-label="Close dialog" onClick={() => setModal(null)}><X size={18} /></button></div><label>Project name<input value={form.name} onChange={(event) => updateField("name", event.target.value)} required maxLength={255} /></label><label>Description<textarea value={form.description} onChange={(event) => updateField("description", event.target.value)} rows={3} maxLength={2000} /></label><div className="date-fields"><label>Start date<input type="date" value={form.startDate} onChange={(event) => updateField("startDate", event.target.value)} /></label><label>End date<input type="date" value={form.endDate} onChange={(event) => updateField("endDate", event.target.value)} /></label></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setModal(null)}>Cancel</button><button className="primary-button" disabled={saving}>{saving ? "Saving…" : selected ? "Save changes" : "Create project"}</button></div></form></div>}
  </div>;
}
