"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Clock3, History, MessageSquareText, RotateCw, X } from "lucide-react";
import { ListPagination } from "@/components/list-pagination";
import { ProjectPicker } from "@/components/project-picker";
import { ApiClientError, listCommunicationJobHistory, listCommunicationJobsPage, listDepartments, listDepartmentsPage, listMessageHistory, listOutboundMessagesPage, listProjects, listSchedules, listSchedulesPage, listTemplates, listTemplatesPage, listWorkers, listWorkersPage, listWorkItems, listWorkItemsPage } from "@/lib/api/client";
import type { CommunicationJob, CommunicationJobHistory, Department, MessageStatusHistory, MessageTemplate, OutboundMessage, PagedList, PaginationMetadata, Project, Schedule, User, Worker, WorkItem } from "@/types/api";

type Props = { user: User };
type Feed = "jobs" | "messages";
type SelectedRecord = { kind: "job"; record: CommunicationJob } | { kind: "message"; record: OutboundMessage };
type DashboardContext = { departments: Department[]; projects: Project[]; schedules: Schedule[]; templates: MessageTemplate[]; workers: Worker[]; workItems: WorkItem[] };
const jobStatuses = ["pending", "processing", "completed", "failed", "cancelled", "suppressed"];
const messageStatuses = ["queued", "processing", "sent", "delivered", "failed", "cancelled"];
const pageSize = 50;

async function fetchAllPages<T>(loadPage: (offset: number, limit: number) => Promise<PagedList<T>>): Promise<T[]> {
  const items: T[] = [];
  let offset = 0;
  let hasMore = true;
  while (hasMore) {
    const page = await loadPage(offset, 100);
    items.push(...page.items);
    offset = page.pagination.offset + page.items.length;
    hasMore = page.pagination.hasMore;
  }
  return items;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiClientError ? error.message : fallback;
}

function prettyStatus(status: string): string {
  return status.replaceAll("_", " ");
}

function dateTime(value: string | null): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function maskedPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.length > 4 ? `•••• ${digits.slice(-4)}` : value;
}

export function CommunicationsWorkspace({ user }: Props) {
  const [feed, setFeed] = useState<Feed>("jobs");
  const [jobs, setJobs] = useState<CommunicationJob[]>([]);
  const [messages, setMessages] = useState<OutboundMessage[]>([]);
  const [jobPagination, setJobPagination] = useState<PaginationMetadata>({ total: 0, limit: pageSize, offset: 0, hasMore: false });
  const [messagePagination, setMessagePagination] = useState<PaginationMetadata>({ total: 0, limit: pageSize, offset: 0, hasMore: false });
  const [context, setContext] = useState<DashboardContext>({ departments: [], projects: [], schedules: [], templates: [], workers: [], workItems: [] });
  const [projectFilter, setProjectFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selected, setSelected] = useState<SelectedRecord | null>(null);
  const [jobHistory, setJobHistory] = useState<CommunicationJobHistory[]>([]);
  const [messageHistory, setMessageHistory] = useState<MessageStatusHistory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  async function loadDashboard(isRefresh = false, options: { feed?: Feed; onlyFeed?: Feed; projectFilter?: string; statusFilter?: string; jobOffset?: number; messageOffset?: number } = {}) {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const selectedFeed = options.feed ?? feed;
      const selectedProject = options.projectFilter ?? projectFilter;
      const selectedStatus = options.statusFilter ?? statusFilter;
      const nextJobOffset = options.jobOffset ?? jobPagination.offset;
      const nextMessageOffset = options.messageOffset ?? messagePagination.offset;
      const [jobPage, messagePage] = await Promise.all([
        options.onlyFeed === "messages" ? Promise.resolve(null) : listCommunicationJobsPage(selectedFeed === "jobs" ? selectedStatus || undefined : undefined, selectedProject || undefined, nextJobOffset, pageSize),
        options.onlyFeed === "jobs" ? Promise.resolve(null) : listOutboundMessagesPage(selectedFeed === "messages" ? selectedStatus || undefined : undefined, selectedProject || undefined, nextMessageOffset, pageSize),
      ]);
      if (jobPage) { setJobs(jobPage.items); setJobPagination(jobPage.pagination); }
      if (messagePage) { setMessages(messagePage.items); setMessagePagination(messagePage.pagination); }
    } catch (caught) {
      setError(errorMessage(caught, "Communication activity could not be loaded."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  async function loadProjectContext(project: Project) {
    try {
      const [departments, schedules, templates, workItems] = await Promise.all([
        fetchAllPages((offset, limit) => listDepartmentsPage(project.id, null, offset, limit)),
        fetchAllPages((offset, limit) => listSchedulesPage(project.id, offset, limit)),
        fetchAllPages((offset, limit) => listTemplatesPage(project.id, offset, limit)),
        fetchAllPages((offset, limit) => listWorkItemsPage(project.id, {}, offset, limit)),
      ]);
      const workersByDepartment = await Promise.all(departments.map((department) =>
        fetchAllPages((offset, limit) => listWorkersPage(department.id, {}, offset, limit)),
      ));
      setContext((current) => ({
        projects: current.projects.some((item) => item.id === project.id) ? current.projects : [...current.projects, project],
        departments: [...current.departments.filter((item) => item.projectId !== project.id), ...departments],
        schedules: [...current.schedules.filter((item) => item.projectId !== project.id), ...schedules],
        templates: [...current.templates.filter((item) => item.projectId !== project.id), ...templates],
        workItems: [...current.workItems.filter((item) => item.projectId !== project.id), ...workItems],
        workers: [...current.workers.filter((item) => !departments.some((department) => department.id === item.departmentId)), ...workersByDepartment.flat()],
      }));
    } catch (caught) {
      setError(errorMessage(caught, `Project details for ${project.name} could not be loaded.`));
    }
  }

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [jobPage, messagePage, projects] = await Promise.all([
          listCommunicationJobsPage(undefined, undefined, 0, pageSize),
          listOutboundMessagesPage(undefined, undefined, 0, pageSize),
          listProjects(),
        ]);
        const scopedData = await Promise.all(projects.map(async (project) => {
          const [projectDepartments, projectSchedules, projectTemplates, projectWorkItems] = await Promise.all([
            listDepartments(project.id, null), listSchedules(project.id), listTemplates(project.id), listWorkItems(project.id),
          ]);
          const departmentWorkers = await Promise.all(projectDepartments.map((department) => listWorkers(department.id, null)));
          return { departments: projectDepartments, schedules: projectSchedules, templates: projectTemplates, workItems: projectWorkItems, workers: departmentWorkers.flat() };
        }));
        if (!active) return;
        setJobs(jobPage.items); setJobPagination(jobPage.pagination);
        setMessages(messagePage.items); setMessagePagination(messagePage.pagination);
        setContext({ projects, departments: scopedData.flatMap((entry) => entry.departments), schedules: scopedData.flatMap((entry) => entry.schedules), templates: scopedData.flatMap((entry) => entry.templates), workItems: scopedData.flatMap((entry) => entry.workItems), workers: scopedData.flatMap((entry) => entry.workers) });
      } catch (caught) {
        if (active) setError(errorMessage(caught, "Communication activity could not be loaded."));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [user.organizationId]);

  function contextLine(scheduleId: string | null, workItemId: string | null, workerId: string, templateId?: string): string {
    const schedule = context.schedules.find((item) => item.id === scheduleId);
    const workItem = context.workItems.find((item) => item.id === workItemId);
    const project = context.projects.find((item) => item.id === (schedule?.projectId ?? workItem?.projectId));
    const department = context.departments.find((item) => item.id === (schedule?.departmentId ?? workItem?.departmentId));
    const worker = context.workers.find((item) => item.id === workerId);
    const template = context.templates.find((item) => item.id === (templateId ?? schedule?.templateId));
    return [project?.name, department?.name, worker?.fullName, template?.name, workItem?.title].filter(Boolean).join(" · ") || "Context unavailable";
  }

  async function openHistory(record: SelectedRecord) {
    setSelected(record);
    setJobHistory([]);
    setMessageHistory([]);
    setHistoryLoading(true);
    setError("");
    try {
      if (record.kind === "job") setJobHistory(await listCommunicationJobHistory(record.record.id));
      else setMessageHistory(await listMessageHistory(record.record.id));
    } catch (caught) {
      setError(errorMessage(caught, "Lifecycle history could not be loaded."));
    } finally {
      setHistoryLoading(false);
    }
  }

  const recordsOnPage = feed === "jobs" ? jobs : messages;
  const failedOnPage = feed === "jobs"
    ? jobs.filter((job) => job.status === "failed").length
    : messages.filter((message) => message.deliveryStatus === "failed").length;
  const completeOnPage = feed === "jobs"
    ? jobs.filter((job) => job.status === "completed").length
    : messages.filter((message) => message.deliveryStatus === "delivered").length;
  const diagnosticsOnPage = feed === "jobs"
    ? jobs.filter((job) => Boolean(job.lastErrorCode || job.lastErrorMessage)).length
    : messages.filter((message) => Boolean(message.errorCode || message.errorMessage)).length;
  const statuses = feed === "jobs" ? jobStatuses : messageStatuses;
  const filteredJobs = jobs;
  const filteredMessages = messages;
  const activePagination = feed === "jobs" ? jobPagination : messagePagination;
  const rangeStart = activePagination.total === 0 ? 0 : activePagination.offset + 1;
  const rangeEnd = Math.min(activePagination.total, activePagination.offset + activePagination.limit);

  return <div className="workspace-page communications-page">
    <div className="workspace-page-heading"><div><p className="eyebrow">DELIVERY OPERATIONS</p><h1>Communication history</h1><p className="heading-subtitle">Trace scheduled jobs, recipients, delivery outcomes, and failure details.</p></div><button className="secondary-button communications-refresh" onClick={() => loadDashboard(true)} disabled={refreshing}><RotateCw size={15} />{refreshing ? "Refreshing…" : "Refresh"}</button></div>
    {error && <div className="workspace-error" role="alert"><span>{error}</span><button className="icon-button" aria-label="Dismiss error" onClick={() => setError("")}><X size={16} /></button></div>}
    <section className="communication-metrics" aria-label="Visible page summary"><Metric label={`${feed === "jobs" ? "Jobs" : "Messages"} on page`} value={String(recordsOnPage.length)} icon={Clock3} tone="blue" /><Metric label="Failed on page" value={String(failedOnPage)} icon={AlertCircle} tone="coral" /><Metric label={feed === "jobs" ? "Completed on page" : "Delivered on page"} value={String(completeOnPage)} icon={CheckCircle2} tone="green" /><Metric label="With diagnostics" value={String(diagnosticsOnPage)} icon={AlertCircle} tone="amber" /></section>
    <section className="panel communication-panel">
      <div className="communication-toolbar"><div className="communication-tabs" role="tablist" aria-label="Communication records"><button type="button" role="tab" aria-selected={feed === "jobs"} className={feed === "jobs" ? "communication-tab active" : "communication-tab"} onClick={() => { setFeed("jobs"); setStatusFilter(""); void loadDashboard(false, { feed: "jobs", projectFilter, statusFilter: "", jobOffset: 0 }); }}>Jobs <span>{jobPagination.total}</span></button><button type="button" role="tab" aria-selected={feed === "messages"} className={feed === "messages" ? "communication-tab active" : "communication-tab"} onClick={() => { setFeed("messages"); setStatusFilter(""); void loadDashboard(false, { feed: "messages", projectFilter, statusFilter: "", messageOffset: 0 }); }}>Messages <span>{messagePagination.total}</span></button></div><div className="communication-filters"><label><span>PROJECT</span><ProjectPicker projects={context.projects} value={projectFilter} onChange={(value) => { setProjectFilter(value); void loadDashboard(false, { projectFilter: value, jobOffset: 0, messageOffset: 0 }); }} onSelectedProject={(project) => { if (project && project.id !== projectFilter) void loadProjectContext(project); }} allowAll status="" /></label><label><span>STATUS</span><select value={statusFilter} onChange={(event) => { const value = event.target.value; setStatusFilter(value); void loadDashboard(false, { statusFilter: value, jobOffset: 0, messageOffset: 0 }); }}><option value="">All statuses</option>{statuses.map((status) => <option value={status} key={status}>{prettyStatus(status)}</option>)}</select></label></div></div>
      {loading ? <div className="empty-state communication-empty"><div className="loading-mark">W</div><span>Loading communication history</span></div> : feed === "jobs" ? filteredJobs.length === 0 ? <div className="empty-state communication-empty"><Clock3 size={25} /><strong>No communication jobs found</strong><span>Jobs appear here when schedules generate delivery work.</span></div> : <div className="communication-records"><div className="communication-record-header job-record-grid"><span>JOB / CONTEXT</span><span>STATE</span><span>EXECUTION</span><span>ATTEMPTS / DIAGNOSTICS</span><span /></div>{filteredJobs.map((job) => <article className="communication-record job-record-grid" key={job.id}><div className="communication-record-main"><strong>{contextLine(job.scheduleId, job.workItemId, job.workerId, job.templateId)}</strong><small>{job.channel} · {job.id.slice(0, 8)}</small></div><span className={`communication-status ${job.status}`}>{prettyStatus(job.status)}</span><time>{dateTime(job.executionAt)}</time><div className="communication-diagnostic"><strong>{job.attemptCount} attempt{job.attemptCount === 1 ? "" : "s"}</strong>{job.lastErrorCode && <span>{job.lastErrorCode}</span>}{job.lastErrorMessage && <small>{job.lastErrorMessage}</small>}</div><button type="button" className="icon-button history-action" aria-label={`History for job ${job.id.slice(0, 8)}`} onClick={() => openHistory({ kind: "job", record: job })}><History size={16} /></button></article>)}</div> : filteredMessages.length === 0 ? <div className="empty-state communication-empty"><MessageSquareText size={25} /><strong>No outbound messages found</strong><span>Provider submissions and delivery updates appear here.</span></div> : <div className="communication-records"><div className="communication-record-header message-record-grid"><span>RECIPIENT / CONTEXT</span><span>DELIVERY</span><span>CREATED</span><span>DIAGNOSTICS</span><span /></div>{filteredMessages.map((message) => <article className="communication-record message-record-grid" key={message.id}><div className="communication-record-main"><strong>{contextLine(message.scheduleId, message.workItemId, message.workerId)}</strong><small>{maskedPhone(message.recipientPhoneNumber)} · {message.channel} · {message.id.slice(0, 8)}</small><p>{message.renderedBody}</p></div><span className={`communication-status ${message.deliveryStatus}`}>{prettyStatus(message.deliveryStatus)}</span><time>{dateTime(message.deliveredAt ?? message.sentAt ?? message.createdAt)}</time><div className="communication-diagnostic">{message.providerName && <strong>{message.providerName}</strong>}{message.errorCode && <span>{message.errorCode}</span>}{message.errorMessage && <small>{message.errorMessage}</small>}{!message.errorCode && !message.errorMessage && <small>{message.providerMessageId ? `Provider reference ${message.providerMessageId}` : "No delivery error"}</small>}</div><button type="button" className="icon-button history-action" aria-label={`History for message ${message.id.slice(0, 8)}`} onClick={() => openHistory({ kind: "message", record: message })}><History size={16} /></button></article>)}</div>}
      {!loading && activePagination.total > pageSize && <ListPagination pagination={activePagination} label={feed === "jobs" ? "Communication jobs" : "Messages"} onOffsetChange={(offset) => { void loadDashboard(false, { feed, onlyFeed: feed, projectFilter, statusFilter, jobOffset: feed === "jobs" ? offset : jobPagination.offset, messageOffset: feed === "messages" ? offset : messagePagination.offset }); }} />}
      <div className="communication-footer">Showing {rangeStart}-{rangeEnd} of {activePagination.total} {feed === "jobs" ? "jobs" : "messages"}. Metrics reflect the visible page.</div>
    </section>
    {selected && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}><section className="modal-card communication-history-modal"><div className="modal-heading"><div><p className="panel-kicker">{selected.kind === "job" ? "JOB LIFECYCLE" : "DELIVERY LIFECYCLE"}</p><h2>{selected.kind === "job" ? `Job ${selected.record.id.slice(0, 8)}` : `Message ${selected.record.id.slice(0, 8)}`}</h2></div><button className="icon-button" aria-label="Close history" onClick={() => setSelected(null)}><X size={18} /></button></div>{historyLoading ? <div className="empty-state history-empty"><div className="loading-mark">W</div><span>Loading lifecycle events</span></div> : selected.kind === "job" ? jobHistory.length === 0 ? <div className="empty-state history-empty"><History size={23} /><span>No job transitions recorded.</span></div> : <div className="communication-history-list">{jobHistory.map((entry) => <HistoryEntry key={entry.id} previous={entry.previousStatus} current={entry.newStatus} detail={[entry.reasonCode, entry.reason, entry.queueReference && `Queue ${entry.queueReference}`].filter(Boolean).join(" · ")} createdAt={entry.createdAt} />)}</div> : messageHistory.length === 0 ? <div className="empty-state history-empty"><History size={23} /><span>No delivery transitions recorded.</span></div> : <div className="communication-history-list">{messageHistory.map((entry) => <HistoryEntry key={entry.id} previous={entry.previousStatus} current={entry.newStatus} detail={[entry.errorCode, entry.errorMessage, entry.providerName && `Provider ${entry.providerName}`, entry.providerMessageId && `Reference ${entry.providerMessageId}`].filter(Boolean).join(" · ")} createdAt={entry.createdAt} />)}</div>}{selected.kind === "message" && <div className="message-detail-body"><span>RENDERED MESSAGE</span><p>{selected.record.renderedBody}</p></div>}</section></div>}
  </div>;
}

function Metric({ label, value, icon: Icon, tone }: { label: string; value: string; icon: typeof Clock3; tone: string }) {
  return <div className="communication-metric"><div className={`communication-metric-icon ${tone}`}><Icon size={17} /></div><span>{label}</span><strong>{value}</strong></div>;
}

function HistoryEntry({ previous, current, detail, createdAt }: { previous: string | null; current: string; detail: string; createdAt: string }) {
  return <div className="communication-history-entry"><span className="communication-history-dot" /><div><strong>{previous ? `${prettyStatus(previous)} → ${prettyStatus(current)}` : prettyStatus(current)}</strong><small>{detail || "State recorded"}</small></div><time>{dateTime(createdAt)}</time></div>;
}
