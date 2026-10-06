"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Archive, ChevronDown, Edit3, Phone, Plus, RotateCcw, Search, Star, UserRound, X } from "lucide-react";
import { ListPagination } from "@/components/list-pagination";
import { ApiClientError, archiveWorker, createDepartment, createWorker, listDepartments, listProjects, listWorkersPage, updateDepartment, updateWorker } from "@/lib/api/client";
import { ProjectPicker } from "@/components/project-picker";
import type { Department, PaginationMetadata, Project, User, Worker } from "@/types/api";

type Props = { user: User };
type FormMode = "department" | "worker" | "edit-worker" | null;
const pageSize = 50;

export function PeopleWorkspace({ user }: Props) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [departments, setDepartments] = useState<Department[]>([]);
  const [departmentId, setDepartmentId] = useState("");
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [workerPagination, setWorkerPagination] = useState<PaginationMetadata>({ total: 0, limit: pageSize, offset: 0, hasMore: false });
  const [workerSearch, setWorkerSearch] = useState("");
  const [consentFilter, setConsentFilter] = useState("all");
  const searchTimeout = useRef<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formMode, setFormMode] = useState<FormMode>(null);
  const [departmentName, setDepartmentName] = useState("");
  const [workerForm, setWorkerForm] = useState({ fullName: "", phoneNumber: "", consentStatus: "opted_in" });
  const [selectedWorker, setSelectedWorker] = useState<Worker | null>(null);
  const [saving, setSaving] = useState(false);

  async function loadDepartments(nextProjectId: string) {
    const rows = await listDepartments(nextProjectId); setDepartments(rows); setDepartmentId(rows[0]?.id ?? "");
    if (rows[0]) await loadWorkers(rows[0].id, { status: "active", consentStatus: "", search: "" }, 0); else { setWorkers([]); setWorkerPagination({ total: 0, limit: pageSize, offset: 0, hasMore: false }); }
  }
  async function loadWorkers(nextDepartmentId: string, filters = { status: "active", consentStatus: consentFilter === "all" ? "" : consentFilter, search: workerSearch }, offset = workerPagination.offset) {
    if (!nextDepartmentId) { setWorkers([]); setWorkerPagination({ total: 0, limit: pageSize, offset: 0, hasMore: false }); return; }
    const page = await listWorkersPage(nextDepartmentId, filters, offset, pageSize);
    if (page.items.length === 0 && offset > 0) return loadWorkers(nextDepartmentId, filters, Math.max(0, offset - pageSize));
    setWorkers(page.items); setWorkerPagination(page.pagination);
  }

  useEffect(() => {
    let active = true;
    async function load() { try { const rows = await listProjects("active"); if (!active) return; const firstProjectId = rows[0]?.id ?? ""; setProjects(rows); setProjectId(firstProjectId); if (firstProjectId) { const nextDepartments = await listDepartments(firstProjectId); const firstDepartmentId = nextDepartments[0]?.id ?? ""; const workerPage = firstDepartmentId ? await listWorkersPage(firstDepartmentId, { status: "active" }, 0, pageSize) : null; if (active) { setDepartments(nextDepartments); setDepartmentId(firstDepartmentId); setWorkers(workerPage?.items ?? []); setWorkerPagination(workerPage?.pagination ?? { total: 0, limit: pageSize, offset: 0, hasMore: false }); } } } catch (caught) { if (active) setError(caught instanceof ApiClientError ? caught.message : "People data could not be loaded."); } finally { if (active) setLoading(false); } }
    load(); return () => { active = false; if (searchTimeout.current !== null) window.clearTimeout(searchTimeout.current); };
  }, [user.organizationId]);

  function cancelPendingSearch() { if (searchTimeout.current !== null) window.clearTimeout(searchTimeout.current); searchTimeout.current = null; }
  async function changeProject(value: string) { cancelPendingSearch(); setProjectId(value); setWorkerSearch(""); setConsentFilter("all"); setLoading(true); try { await loadDepartments(value); } catch (caught) { setError(caught instanceof ApiClientError ? caught.message : "Departments could not be loaded."); } finally { setLoading(false); } }
  async function changeDepartment(value: string) { cancelPendingSearch(); setDepartmentId(value); try { await loadWorkers(value, { status: "active", consentStatus: consentFilter === "all" ? "" : consentFilter, search: workerSearch }, 0); } catch (caught) { setError(caught instanceof ApiClientError ? caught.message : "Workers could not be loaded."); } }
  function changeWorkerSearch(value: string) { setWorkerSearch(value); cancelPendingSearch(); searchTimeout.current = window.setTimeout(() => { searchTimeout.current = null; void loadWorkers(departmentId, { status: "active", consentStatus: consentFilter === "all" ? "" : consentFilter, search: value }, 0); }, 250); }
  async function changeConsent(value: string) { cancelPendingSearch(); setConsentFilter(value); await loadWorkers(departmentId, { status: "active", consentStatus: value === "all" ? "" : value, search: workerSearch }, 0); }
  async function clearWorkerFilters() { cancelPendingSearch(); setWorkerSearch(""); setConsentFilter("all"); await loadWorkers(departmentId, { status: "active", consentStatus: "", search: "" }, 0); }
  function closeForm() { setFormMode(null); setDepartmentName(""); setWorkerForm({ fullName: "", phoneNumber: "", consentStatus: "opted_in" }); setSelectedWorker(null); }
  function editWorker(worker: Worker) { setSelectedWorker(worker); setWorkerForm({ fullName: worker.fullName, phoneNumber: worker.phoneNumber, consentStatus: worker.consentStatus }); setFormMode("edit-worker"); }
  async function save(event: FormEvent) { event.preventDefault(); setSaving(true); setError(""); try { if (formMode === "department" && projectId) { await createDepartment(projectId, departmentName); await loadDepartments(projectId); } else if (formMode === "worker" && departmentId) { await createWorker(departmentId, workerForm); await loadWorkers(departmentId); } else if (formMode === "edit-worker" && selectedWorker) { await updateWorker(selectedWorker.id, { fullName: workerForm.fullName, phoneNumber: workerForm.phoneNumber, consentStatus: workerForm.consentStatus }); await loadWorkers(departmentId); } closeForm(); } catch (caught) { setError(caught instanceof ApiClientError ? caught.message : "The change could not be saved."); } finally { setSaving(false); } }
  async function makePrimary(worker: Worker) { if (!departmentId) return; try { await updateDepartment(departmentId, { primaryContactWorkerId: worker.id }); setDepartments((current) => current.map((department) => department.id === departmentId ? { ...department, primaryContactWorkerId: worker.id } : department)); } catch (caught) { setError(caught instanceof ApiClientError ? caught.message : "Primary contact could not be updated."); } }
  async function deactivate(worker: Worker) { if (!window.confirm(`Deactivate ${worker.fullName}?`)) return; try { await archiveWorker(worker.id); await loadWorkers(departmentId); } catch (caught) { setError(caught instanceof ApiClientError ? caught.message : "Worker could not be deactivated."); } }

  const activeDepartment = departments.find((department) => department.id === departmentId);
  const normalizedWorkerSearch = workerSearch.trim();
  const visibleWorkers = workers;
  const hasWorkerFilters = Boolean(normalizedWorkerSearch || consentFilter !== "all");
  return <div className="workspace-page people-page">
    <div className="workspace-page-heading"><div><p className="eyebrow">PEOPLE OPERATIONS</p><h1>Departments & workers</h1><p className="heading-subtitle">Keep assignments, contact eligibility, and primary contacts in sync.</p></div><div className="people-heading-actions"><button className="secondary-button" onClick={() => setFormMode("department")}><Plus size={15} />Department</button><button className="primary-button" onClick={() => setFormMode("worker")} disabled={!departmentId}><Plus size={17} />Worker</button></div></div>
    {error && <div className="workspace-error"><span>{error}</span><button className="icon-button" aria-label="Dismiss error" onClick={() => setError("")}><X size={16} /></button></div>}
    <section className="people-context panel"><div className="project-filter-cell"><span className="project-filter-label">PROJECT</span><ProjectPicker projects={projects} value={projectId} onChange={changeProject} disabled={loading} /></div><label><span>DEPT</span><select aria-label="Department" value={departmentId} onChange={(event) => changeDepartment(event.target.value)} disabled={loading || departments.length === 0}>{departments.map((department) => <option value={department.id} key={department.id}>{department.name}</option>)}</select></label><div className="context-summary"><span className="health-dot" />{departments.length} departments · {workerPagination.total} matching active workers</div></section>
    <section className="people-grid"><div className="panel department-panel"><div className="panel-heading"><div><p className="panel-kicker">PROJECT STRUCTURE</p><h2>Departments</h2></div><button className="icon-button" aria-label="Add department" onClick={() => setFormMode("department")}><Plus size={17} /></button></div>{loading ? <div className="empty-state"><div className="loading-mark">W</div><span>Loading departments</span></div> : departments.length === 0 ? <div className="empty-state"><UserRound size={25} /><strong>No departments yet</strong><button className="text-button" onClick={() => setFormMode("department")}>Create department <Plus size={14} /></button></div> : <div className="department-list">{departments.map((department) => <button className={`department-row ${department.id === departmentId ? "department-selected" : ""}`} key={department.id} onClick={() => changeDepartment(department.id)}><span className="department-avatar">{department.name.slice(0, 1).toUpperCase()}</span><span className="department-row-copy"><strong>{department.name}</strong><small>{department.primaryContactWorkerId ? "Primary contact assigned" : "Needs primary contact"}</small></span><ChevronDown size={15} className="department-arrow" /></button>)}</div>}</div>
      <div className="panel worker-panel">
        <div className="panel-heading">
          <div><p className="panel-kicker">{activeDepartment?.name.toUpperCase() ?? "WORKER DIRECTORY"}</p><h2>Worker directory</h2></div>
          <span className="worker-count" aria-live="polite">{hasWorkerFilters ? `${workerPagination.total} matches` : `${workerPagination.total} active`}</span>
        </div>
        <div className="people-directory-toolbar" role="search">
          <label className="people-directory-search"><Search size={15} /><input type="search" value={workerSearch} onChange={(event) => changeWorkerSearch(event.target.value)} placeholder="Search name or phone" aria-label="Search workers by name or phone" /></label>
          <label className="people-consent-filter"><span className="sr-only">Consent status</span><select aria-label="Filter workers by consent status" value={consentFilter} onChange={(event) => { void changeConsent(event.target.value); }}><option value="all">All consent statuses</option><option value="opted_in">Opted in</option><option value="opted_out">Opted out</option></select></label>
          {hasWorkerFilters && <button className="work-clear-filters" type="button" onClick={clearWorkerFilters}><RotateCcw size={14} />Clear filters</button>}
        </div>
        {hasWorkerFilters && <div className="work-active-filters" role="group" aria-label="Active worker filters">
          {normalizedWorkerSearch && <button className="active-filter-chip" type="button" aria-label="Remove worker search filter" onClick={() => changeWorkerSearch("")}><span>Search: {workerSearch.trim()}</span><X size={13} /></button>}
          {consentFilter !== "all" && <button className="active-filter-chip" type="button" aria-label="Remove consent filter" onClick={() => { void changeConsent("all"); }}><span>Consent: {consentFilter === "opted_in" ? "Opted in" : "Opted out"}</span><X size={13} /></button>}
        </div>}
        {loading ? <div className="empty-state"><div className="loading-mark">W</div><span>Loading workers</span></div> : workerPagination.total === 0 ? hasWorkerFilters ? <div className="empty-state"><Search size={25} /><strong>No workers found</strong><span>Try a different search or adjust the consent filter.</span><button className="text-button" onClick={clearWorkerFilters}>Clear filters <X size={14} /></button></div> : <div className="empty-state"><UsersIcon /><strong>No active workers</strong><span>Add a worker to this department.</span></div> : <div className="worker-list">{visibleWorkers.map((worker) => <div className="worker-row" key={worker.id}><div className="worker-avatar">{worker.fullName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</div><div className="worker-copy"><strong>{worker.fullName}{activeDepartment?.primaryContactWorkerId === worker.id && <span className="primary-tag"><Star size={11} />Primary</span>}</strong><span><Phone size={12} />{worker.phoneNumber}</span></div><div className={`consent-badge ${worker.consentStatus}`}><span />{worker.consentStatus === "opted_in" ? "Opted in" : "Opted out"}</div><div className="worker-actions"><button className="icon-button" aria-label={`Edit ${worker.fullName}`} onClick={() => editWorker(worker)}><Edit3 size={15} /></button>{activeDepartment?.primaryContactWorkerId !== worker.id && worker.consentStatus === "opted_in" && <button className="icon-button" aria-label={`Make ${worker.fullName} primary`} onClick={() => makePrimary(worker)}><Star size={15} /></button>}<button className="icon-button archive-button" aria-label={`Deactivate ${worker.fullName}`} onClick={() => deactivate(worker)}><Archive size={15} /></button></div></div>)}</div>}
        {workerPagination.total > pageSize && <ListPagination pagination={workerPagination} label="Workers" onOffsetChange={(nextOffset) => { void loadWorkers(departmentId, { status: "active", consentStatus: consentFilter === "all" ? "" : consentFilter, search: workerSearch }, nextOffset); }} />}
      </div></section>
    {formMode && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeForm(); }}><form className="modal-card" onSubmit={save}><div className="modal-heading"><div><p className="panel-kicker">{formMode === "department" ? "NEW DEPARTMENT" : formMode === "worker" ? "NEW WORKER" : "EDIT WORKER"}</p><h2>{formMode === "department" ? "Create department" : formMode === "worker" ? "Add worker" : "Update worker"}</h2></div><button type="button" className="icon-button" aria-label="Close dialog" onClick={closeForm}><X size={18} /></button></div>{formMode === "department" ? <label>Department name<input value={departmentName} onChange={(event) => setDepartmentName(event.target.value)} required maxLength={255} /></label> : <><label>Full name<input value={workerForm.fullName} onChange={(event) => setWorkerForm({ ...workerForm, fullName: event.target.value })} required maxLength={255} /></label><label>Phone number<input value={workerForm.phoneNumber} onChange={(event) => setWorkerForm({ ...workerForm, phoneNumber: event.target.value })} required placeholder="+1 415 555 0100" /></label><label>Consent status<select value={workerForm.consentStatus} onChange={(event) => setWorkerForm({ ...workerForm, consentStatus: event.target.value })}><option value="opted_in">Opted in</option><option value="opted_out">Opted out</option></select></label></>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={closeForm}>Cancel</button><button className="primary-button" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button></div></form></div>}
  </div>;
}

function UsersIcon() { return <UserRound size={25} />; }
