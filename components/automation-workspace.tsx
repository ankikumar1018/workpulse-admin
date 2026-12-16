"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  Archive,
  CalendarClock,
  Check,
  Clock3,
  FileText,
  Plus,
  Save,
  X,
} from "lucide-react";
import { ListPagination } from "@/components/list-pagination";
import { ProjectPicker } from "@/components/project-picker";
import {
  ApiClientError,
  activateSchedule,
  archiveTemplate,
  createSchedule,
  createTemplate,
  listDepartments,
  listProjects,
  listSchedulesPage,
  listTemplatesPage,
  listWorkers,
  pauseSchedule,
  updateSchedule,
  updateTemplate,
  listWorkItemsPage,
} from "@/lib/api/client";
import type {
  Department,
  MessageTemplate,
  PaginationMetadata,
  TemplateVariableConfig,
  TemplateVariableSource,
  Project,
  Schedule,
  User,
  Worker,
  WorkItem,
} from "@/types/api";

type Props = { user: User };
type VariableRow = {
  name: string;
  mode: "dynamic" | "custom";
  source: TemplateVariableSource | "";
  customValue: string;
  sample: string;
};
type ScheduleDraft = {
  departmentId: string;
  templateId: string;
  workerIds: string[];
  workItemIds: string[];
  timezone: string;
  windowStartLocal: string;
  windowEndLocal: string;
  intervalValue: string;
  intervalUnit: "seconds" | "minutes" | "hours";
};
const intervalUnits = ["seconds", "minutes", "hours"] as const;
const pageSize = 50;

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiClientError ? error.message : fallback;
}

function newScheduleDraft(departmentId = "", templateId = ""): ScheduleDraft {
  return {
    departmentId,
    templateId,
    workerIds: [],
    workItemIds: [],
    timezone: "UTC",
    windowStartLocal: "09:00",
    windowEndLocal: "17:00",
    intervalValue: "60",
    intervalUnit: "minutes",
  };
}

function intervalToDraft(
  seconds: number,
): Pick<ScheduleDraft, "intervalValue" | "intervalUnit"> {
  if (seconds % 3600 === 0)
    return { intervalValue: String(seconds / 3600), intervalUnit: "hours" };
  if (seconds % 60 === 0)
    return { intervalValue: String(seconds / 60), intervalUnit: "minutes" };
  return { intervalValue: String(seconds), intervalUnit: "seconds" };
}

function variableRows(
  schema: Record<string, TemplateVariableConfig>,
): VariableRow[] {
  return Object.entries(schema).map(([name, config]) => ({
    name,
    mode: config.mode,
    source: config.source ?? "",
    customValue: config.custom_value ?? "",
    sample:
      config.mode === "custom"
        ? (config.custom_value ?? "")
        : name.replaceAll("_", " "),
  }));
}

type MultiSelectOption = {
  id: string;
  label: string;
};

type MultiSelectDropdownProps = {
  label: string;
  options: MultiSelectOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
};


function MultiSelectDropdown({
  label,
  options,
  selectedIds,
  onChange,
  placeholder = "Select options",
  disabled = false,
}: MultiSelectDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);

  const selectedLabels = options
    .filter((option) => selectedIds.includes(option.id))
    .map((option) => option.label);

  function toggleOption(id: string) {
    onChange(
      selectedIds.includes(id)
        ? selectedIds.filter((selectedId) => selectedId !== id)
        : [...selectedIds, id],
    );
  }

  return (
    <label className="relative block">
      {label}

      <button
        type="button"
        disabled={disabled}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        style={{
          display: "flex",
          width: "100%",
          minHeight: "42px",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: "6px",
          padding: "8px 12px",
          border: "1px solid #d5e0dc",
          borderRadius: "8px",
          backgroundColor: "#ffffff",
          color: "#263238",
          fontSize: "14px",
          fontWeight: 400,
          fontFamily: "inherit",
          textAlign: "left",
          boxShadow: "none",
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <span className="min-w-0 truncate">
          {selectedLabels.length
            ? selectedLabels.join(", ")
            : placeholder}
        </span>

        <span className="ml-2 shrink-0">
          {isOpen ? "▲" : "▼"}
        </span>
      </button>

      {isOpen && !disabled && (
        <>
          <button
            type="button"
            aria-label="Close dropdown"
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setIsOpen(false)}
          />

          <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-md border border-border bg-background p-1 shadow-lg">
            {options.length === 0 ? (
              <p className="px-3 py-2 text-sm text-muted-foreground">
                No options available
              </p>
            ) : (
              
<div className="flex flex-col gap-1">
  {options.map((option) => {
    const checked = selectedIds.includes(option.id);

    return (
      <button
        key={option.id}
        type="button"
        onClick={() => toggleOption(option.id)}
        style={{
          display: "block",
          width: "100%",
          padding: "10px 12px",
          textAlign: "left",
          fontSize: "14px",
          fontWeight: checked ? 500 : 400,
          borderRadius: "6px",
          border: "none",
          backgroundColor: checked ? "#2563eb" : "#ffffff",
          color: checked ? "#ffffff" : "#263238",
          cursor: "pointer",
        }}
      >
        {option.label}
      </button>
    );
  })}
</div>

            )}
          </div>
        </>
      )}
    </label>
  );
}


export function AutomationWorkspace({ user }: Props) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [departments, setDepartments] = useState<Department[]>([]);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [workItems, setWorkItems] = useState<WorkItem[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [templatePagination, setTemplatePagination] =
    useState<PaginationMetadata>({
      total: 0,
      limit: pageSize,
      offset: 0,
      hasMore: false,
    });
  const [schedulePagination, setSchedulePagination] =
    useState<PaginationMetadata>({
      total: 0,
      limit: pageSize,
      offset: 0,
      hasMore: false,
    });
  const [tab, setTab] = useState<"templates" | "schedules">("templates");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [templateBody, setTemplateBody] = useState("");
  const [providerTemplateName, setProviderTemplateName] = useState("");
  const [providerTemplateLanguage, setProviderTemplateLanguage] =
    useState("en_US");
  const [variables, setVariables] = useState<VariableRow[]>([]);
  const [scheduleId, setScheduleId] = useState<string | null>(null);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleDraft, setScheduleDraft] =
    useState<ScheduleDraft>(newScheduleDraft());

  useEffect(() => {
    let active = true;

    async function loadWorkers() {
      if (!scheduleDraft.departmentId) {
        setWorkers([]);
        return;
      }

      try {
        const rows = await listWorkers(scheduleDraft.departmentId, "active");
        if (active) {
          setWorkers(rows);
        }
      } catch (caught) {
        if (active) {
          setWorkers([]);
          setError(errorText(caught, "Workers could not be loaded."));
        }
      }
    }

    void loadWorkers();

    return () => {
      active = false;
    };
  }, [scheduleDraft.departmentId]);

  useEffect(() => {
    let active = true;

    async function loadWorkItems() {
      if (!projectId || !scheduleDraft.departmentId) {
        setWorkItems([]);
        return;
      }

      try {
        const rows: WorkItem[] = [];
        let offset = 0;
        let hasMore = true;

        while (hasMore) {
          const page = await listWorkItemsPage(
            projectId,
            { departmentId: scheduleDraft.departmentId },
            offset,
            pageSize,
          );

          rows.push(...page.items);
          offset = page.pagination.offset + page.items.length;
          hasMore = page.pagination.hasMore;
        }

        if (active) {
          setWorkItems(rows);
        }
      } catch (caught) {
        if (active) {
          setWorkItems([]);
          setError(errorText(caught, "Work items could not be loaded."));
        }
      }
    }

    void loadWorkItems();

    return () => {
      active = false;
    };
  }, [projectId, scheduleDraft.departmentId]);

  async function loadTemplatePage(
    id: string,
    offset = templatePagination.offset,
  ) {
    const page = await listTemplatesPage(id, offset, pageSize);
    if (page.items.length === 0 && offset > 0)
      return loadTemplatePage(id, Math.max(0, offset - pageSize));
    setTemplates(page.items);
    setTemplatePagination(page.pagination);
    return page.items;
  }

  async function loadSchedulePage(
    id: string,
    offset = schedulePagination.offset,
  ) {
    const page = await listSchedulesPage(id, offset, pageSize);
    if (page.items.length === 0 && offset > 0)
      return loadSchedulePage(id, Math.max(0, offset - pageSize));
    setSchedules(page.items);
    setSchedulePagination(page.pagination);
    return page.items;
  }

  async function loadProjectData(
    id: string,
    templateOffset = templatePagination.offset,
    scheduleOffset = schedulePagination.offset,
  ) {
    const [nextDepartments] = await Promise.all([
      listDepartments(id),
      loadTemplatePage(id, templateOffset),
      loadSchedulePage(id, scheduleOffset),
    ]);
    setDepartments(nextDepartments);
    return { departments: nextDepartments };
  }

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const rows = await listProjects("active");
        if (!active) return;
        setProjects(rows);
        const firstProjectId = rows[0]?.id ?? "";
        setProjectId(firstProjectId);
        if (firstProjectId) {
          const [nextDepartments, templatePage, schedulePage] =
            await Promise.all([
              listDepartments(firstProjectId),
              listTemplatesPage(firstProjectId, 0, pageSize),
              listSchedulesPage(firstProjectId, 0, pageSize),
            ]);
          if (!active) return;
          setDepartments(nextDepartments);
          setTemplates(templatePage.items);
          setTemplatePagination(templatePage.pagination);
          setSchedules(schedulePage.items);
          setSchedulePagination(schedulePage.pagination);
        }
      } catch (caught) {
        if (active)
          setError(
            errorText(caught, "Templates and schedules could not be loaded."),
          );
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [user.organizationId]);

  async function changeProject(id: string) {
    setProjectId(id);
    setTemplatePagination((current) => ({ ...current, offset: 0 }));
    setSchedulePagination((current) => ({ ...current, offset: 0 }));
    setTemplateId(null);
    setTemplateName("");
    setTemplateBody("");
    setProviderTemplateName("");
    setProviderTemplateLanguage("en_US");
    setVariables([]);
    setScheduleModalOpen(false);
    setLoading(true);
    try {
      await loadProjectData(id, 0, 0);
    } catch (caught) {
      setError(errorText(caught, "Project configuration could not be loaded."));
    } finally {
      setLoading(false);
    }
  }

  function selectTemplate(template: MessageTemplate) {
    setTemplateId(template.id);
    setTemplateName(template.name);
    setTemplateBody(template.body);
    setProviderTemplateName(template.providerTemplateName ?? "");
    setProviderTemplateLanguage(template.providerTemplateLanguage ?? "en_US");
    setVariables(variableRows(template.variableSchema));
  }

  function startTemplate() {
    setTemplateId(null);
    setTemplateName("");
    setTemplateBody("");
    setProviderTemplateName("");
    setProviderTemplateLanguage("en_US");
    setVariables([]);
    setError("");
  }

  function changeVariable(
    index: number,
    field: keyof VariableRow,
    value: string,
  ) {
    setVariables((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [field]: value } : row,
      ),
    );
  }

  async function saveTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const hasProviderName = Boolean(providerTemplateName.trim());
    const hasProviderLanguage = Boolean(providerTemplateLanguage.trim());
    console.log({
      providerTemplateName,
      providerTemplateLanguage,
    });
    if (hasProviderName !== hasProviderLanguage) {
      setError(
        "Provider template name and language must be configured together",
      );
      return;
    }

    setSaving(true);
    const variableSchema: Record<string, TemplateVariableConfig> =
      Object.fromEntries(
        variables
          .filter((row) => row.name.trim())
          .map((row) => [
            row.name.trim(),
            row.mode === "dynamic"
              ? {
                  mode: "dynamic",
                  source: row.source || "worker.full_name",
                }
              : {
                  mode: "custom",
                  custom_value: row.customValue,
                },
          ]),
      );

    try {
      const saved = templateId
        ? await updateTemplate(templateId, {
            name: templateName,
            body: templateBody,
            variableSchema,
            providerTemplateName: providerTemplateName.trim() || null,
            providerTemplateLanguage: providerTemplateLanguage.trim() || null,
          })
        : await createTemplate(projectId, {
            name: templateName,
            body: templateBody,
            variableSchema,
            providerTemplateName: providerTemplateName.trim() || null,
            providerTemplateLanguage: providerTemplateLanguage.trim() || null,
          });
      await loadProjectData(projectId);
      selectTemplate(saved);
    } catch (caught) {
      setError(errorText(caught, "Template could not be saved."));
    } finally {
      setSaving(false);
    }
  }

  async function removeTemplate() {
    if (
      !templateId ||
      !window.confirm(
        "Archive this template? Existing message history will be kept.",
      )
    )
      return;
    setSaving(true);
    setError("");
    try {
      await archiveTemplate(templateId);
      await loadProjectData(projectId);
      startTemplate();
    } catch (caught) {
      setError(errorText(caught, "Template could not be archived."));
    } finally {
      setSaving(false);
    }
  }

  function startSchedule(schedule?: Schedule) {
    setScheduleId(schedule?.id ?? null);
    setScheduleModalOpen(true);
    setScheduleDraft(
      schedule
        ? {
            departmentId: schedule.departmentId,
            templateId: schedule.templateId,
            workerIds: schedule.workerIds ?? [],
            workItemIds: schedule.workItemIds ?? [],
            timezone: schedule.timezone,
            windowStartLocal: schedule.windowStartLocal.slice(0, 5),
            windowEndLocal: schedule.windowEndLocal.slice(0, 5),
            ...intervalToDraft(schedule.intervalSeconds),
          }
        : newScheduleDraft(
            departments[0]?.id ?? "",
            templates.find((template) => template.status === "active")?.id ??
              "",
          ),
    );
    setError("");
  }

  async function saveSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const multiplier =
      scheduleDraft.intervalUnit === "hours"
        ? 3600
        : scheduleDraft.intervalUnit === "minutes"
          ? 60
          : 1;
    const data = {
      departmentId: scheduleDraft.departmentId,
      templateId: scheduleDraft.templateId,
      timezone: scheduleDraft.timezone,
      windowStartLocal: scheduleDraft.windowStartLocal,
      windowEndLocal: scheduleDraft.windowEndLocal,
      intervalSeconds: Number(scheduleDraft.intervalValue) * multiplier,
      workerIds: scheduleDraft.workerIds,
      workItemIds: scheduleDraft.workItemIds,
    };
    setSaving(true);
    setError("");
    try {
      if (scheduleId) await updateSchedule(scheduleId, data);
      else await createSchedule(projectId, data);
      setScheduleId(null);
      setScheduleModalOpen(false);
      await loadProjectData(projectId);
    } catch (caught) {
      setError(errorText(caught, "Schedule could not be saved."));
    } finally {
      setSaving(false);
    }
  }

  async function changeScheduleStatus(schedule: Schedule) {
    setSaving(true);
    setError("");
    try {
      if (schedule.status === "active") await pauseSchedule(schedule.id);
      else await activateSchedule(schedule.id);
      await loadProjectData(projectId);
    } catch (caught) {
      setError(errorText(caught, "Schedule status could not be changed."));
    } finally {
      setSaving(false);
    }
  }

  const sampleValues = Object.fromEntries(
    variables.map((variable) => [
      variable.name,
      variable.sample || `{{${variable.name}}}`,
    ]),
  );
  const preview = templateBody.replace(
    /{{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*}}/g,
    (_match, name: string) => sampleValues[name] ?? `{{${name}}}`,
  );
  const activeTemplates = templates.filter(
    (template) => template.status === "active",
  );

  const selectableWorkItems = workItems.filter(
    (item) =>
      item.workerId !== null && scheduleDraft.workerIds.includes(item.workerId),
  );
  const archivedTemplate = templates.some(
    (template) => template.id === templateId && template.status === "archived",
  );

  return (
    <div className="workspace-page automation-page">
      <div className="workspace-page-heading">
        <div>
          <p className="eyebrow">COMMUNICATION OPERATIONS</p>
          <h1>Templates &amp; schedules</h1>
          <p className="heading-subtitle">
            Author reusable messages and configure when they run.
          </p>
        </div>
        <div className="automation-project">
          <span>PROJECT</span>
          <ProjectPicker
            projects={projects}
            value={projectId}
            onChange={changeProject}
            disabled={!projects.length}
          />
        </div>
      </div>
      {error && (
        <div className="workspace-error" role="alert">
          <span>{error}</span>
          <button
            className="icon-button"
            aria-label="Dismiss error"
            onClick={() => setError("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
      <div
        className="automation-tabs"
        role="tablist"
        aria-label="Automation configuration"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "templates"}
          className={
            tab === "templates" ? "automation-tab active" : "automation-tab"
          }
          onClick={() => {
            setTab("templates");
            setScheduleId(null);
            setScheduleModalOpen(false);
          }}
        >
          <FileText size={16} />
          Templates <span>{templatePagination.total}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "schedules"}
          className={
            tab === "schedules" ? "automation-tab active" : "automation-tab"
          }
          onClick={() => {
            setTab("schedules");
            setTemplateId(null);
            setScheduleModalOpen(false);
          }}
        >
          <CalendarClock size={16} />
          Schedules <span>{schedulePagination.total}</span>
        </button>
      </div>
      {loading ? (
        <div className="panel empty-state">
          <div className="loading-mark">W</div>
          <span>Loading project configuration</span>
        </div>
      ) : !projectId ? (
        <div className="panel empty-state">
          <FileText size={25} />
          <strong>No active projects</strong>
          <span>
            Create a project before configuring templates and schedules.
          </span>
        </div>
      ) : tab === "templates" ? (
        <section className="automation-template-layout">
          <aside className="panel template-list-panel">
            <div className="panel-heading">
              <div>
                <p className="panel-kicker">MESSAGE LIBRARY</p>
                <h2>Templates</h2>
              </div>
              <button
                className="icon-button"
                aria-label="Create template"
                onClick={startTemplate}
              >
                <Plus size={17} />
              </button>
            </div>
            {templates.length === 0 ? (
              <div className="automation-list-empty">No templates yet.</div>
            ) : (
              <div className="template-list">
                {templates.map((template) => (
                  <button
                    type="button"
                    key={template.id}
                    className={`template-list-row ${template.id === templateId ? "selected" : ""}`}
                    onClick={() => selectTemplate(template)}
                  >
                    <span className="template-row-icon">
                      <FileText size={15} />
                    </span>
                    <span className="template-row-copy">
                      <strong>{template.name}</strong>
                      <small>
                        {template.channel} ·{" "}
                        {Object.keys(template.variableSchema).length} variables
                      </small>
                    </span>
                    <span className={`automation-status ${template.status}`}>
                      {template.status}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {templatePagination.total > pageSize && (
              <ListPagination
                pagination={templatePagination}
                label="Templates"
                onOffsetChange={(offset) => {
                  void loadTemplatePage(projectId, offset);
                }}
              />
            )}
          </aside>
          <form className="panel template-editor" onSubmit={saveTemplate}>
            <div className="panel-heading">
              <div>
                <p className="panel-kicker">
                  {templateId ? "EDIT TEMPLATE" : "NEW TEMPLATE"}
                </p>
                <h2>{templateId ? "Message content" : "Create a template"}</h2>
              </div>
              {templateId && (
                <button
                  className="icon-button archive-template"
                  type="button"
                  aria-label="Archive template"
                  onClick={removeTemplate}
                  disabled={saving}
                >
                  <Archive size={16} />
                </button>
              )}
            </div>
            {archivedTemplate && (
              <div className="archive-notice">
                Archived templates are read-only.
              </div>
            )}
            <label className="automation-field">
              Template name
              <input
                value={templateName}
                onChange={(event) => setTemplateName(event.target.value)}
                required
                maxLength={255}
                placeholder="Project check-in"
                disabled={archivedTemplate}
              />
            </label>

            <label className="automation-field">
              Provider template name
              <input
                value={providerTemplateName}
                onChange={(event) =>
                  setProviderTemplateName(event.target.value)
                }
                maxLength={512}
                placeholder="work_item_reminder"
                disabled={archivedTemplate}
              />
            </label>

            <label className="automation-field">
              Meta template language
              <input
                value={providerTemplateLanguage}
                onChange={(event) =>
                  setProviderTemplateLanguage(event.target.value)
                }
                maxLength={32}
                placeholder="en_US"
                disabled={archivedTemplate}
              />
            </label>

            <label className="automation-field">
              Message body
              <textarea
                value={templateBody}
                onChange={(event) => setTemplateBody(event.target.value)}
                required
                maxLength={10000}
                rows={7}
                placeholder="Hi {{primary_contact_name}}, there is an update for {{project_name}}."
                disabled={archivedTemplate}
              />
            </label>
            <div className="variables-heading">
              <div>
                <strong>Variables</strong>
                <span>
                  Placeholders use double braces, for example{" "}
                  {"{{project_name}}"}.
                </span>
              </div>
              <button
                type="button"
                className="secondary-button variable-add"
                onClick={() =>
                  setVariables([
                    ...variables,
                    {
                      name: "",
                      mode: "dynamic",
                      source: "worker.full_name",
                      customValue: "",
                      sample: "",
                    },
                  ])
                }
                disabled={archivedTemplate}
              >
                <Plus size={14} />
                Add variable
              </button>
            </div>
            {variables.length > 0 && (
              <div className="variable-rows">
                <div className="variable-row-labels">
                  <span>KEY</span>
                  <span>MODE</span>
                  <span>CONFIGURATION</span>
                  <span />
                </div>

                {variables.map((variable, index) => (
                  <div
                    className="variable-row"
                    key={`${index}-${variable.name}`}
                  >
                    <input
                      aria-label={`Variable ${index + 1} name`}
                      value={variable.name}
                      onChange={(event) =>
                        changeVariable(index, "name", event.target.value)
                      }
                      placeholder="worker_name"
                      disabled={archivedTemplate}
                    />

                    <select
                      aria-label={`Variable ${index + 1} mode`}
                      value={variable.mode}
                      onChange={(event) =>
                        changeVariable(index, "mode", event.target.value)
                      }
                      disabled={archivedTemplate}
                    >
                      <option value="dynamic">Dynamic</option>
                      <option value="custom">Custom</option>
                    </select>

                    {variable.mode === "dynamic" ? (
                      <select
                        aria-label={`Variable ${index + 1} source`}
                        value={variable.source}
                        onChange={(event) =>
                          changeVariable(index, "source", event.target.value)
                        }
                        disabled={archivedTemplate}
                      >
                        <option value="worker.full_name">Worker name</option>
                        <option value="project.name">Project name</option>
                        <option value="department.name">Department name</option>
                        <option value="work_item.title">Work item title</option>
                        <option value="work_item.priority">Priority</option>
                        <option value="work_item.status">Status</option>
                        <option value="work_item.due_at">Due date</option>
                      </select>
                    ) : (
                      <input
                        aria-label={`Variable ${index + 1} custom value`}
                        value={variable.customValue}
                        onChange={(event) =>
                          changeVariable(
                            index,
                            "customValue",
                            event.target.value,
                          )
                        }
                        placeholder="Enter custom value"
                        disabled={archivedTemplate}
                      />
                    )}

                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Remove variable ${variable.name || index + 1}`}
                      onClick={() =>
                        setVariables(
                          variables.filter((_, rowIndex) => rowIndex !== index),
                        )
                      }
                      disabled={archivedTemplate}
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="template-editor-footer">
              <span>WhatsApp channel</span>
              <button
                className="primary-button"
                disabled={saving || !projectId || archivedTemplate}
              >
                <Save size={15} />
                {saving
                  ? "Saving…"
                  : templateId
                    ? "Save changes"
                    : "Create template"}
              </button>
            </div>
          </form>
          <aside className="panel template-preview">
            <div className="panel-heading">
              <div>
                <p className="panel-kicker">LIVE PREVIEW</p>
                <h2>{templateName || "Untitled message"}</h2>
              </div>
              <span className="preview-channel">WHATSAPP</span>
            </div>
            <div className="preview-message">
              {preview || (
                <span className="preview-placeholder">
                  Your message preview will appear here.
                </span>
              )}
            </div>
            <div className="preview-note">
              <Check size={14} />
              Sample values are only for preview; server validation remains
              authoritative.
            </div>
          </aside>
        </section>
      ) : (
        <section className="panel schedules-panel">
          <div className="panel-heading">
            <div>
              <p className="panel-kicker">DELIVERY WINDOWS</p>
              <h2>
                Schedule configuration{" "}
                <span className="worker-count">{schedulePagination.total}</span>
              </h2>
            </div>
            <button
              className="primary-button"
              onClick={() => startSchedule()}
              disabled={!departments.length || !activeTemplates.length}
            >
              <Plus size={16} />
              New schedule
            </button>
          </div>
          {!schedules.length ? (
            <div className="empty-state schedule-empty">
              <CalendarClock size={25} />
              <strong>No schedules configured</strong>
              <span>
                Create a schedule to define a local delivery window and
                interval.
              </span>
            </div>
          ) : (
            <div className="schedule-config-list">
              {schedules.map((schedule) => (
                <article className="schedule-config-row" key={schedule.id}>
                  <div className="schedule-config-icon">
                    <Clock3 size={17} />
                  </div>
                  <div className="schedule-config-main">
                    <strong>
                      {templates.find(
                        (template) => template.id === schedule.templateId,
                      )?.name ?? "Unavailable template"}
                    </strong>
                    <span>
                      {departments.find(
                        (department) => department.id === schedule.departmentId,
                      )?.name ?? "Unavailable department"}{" "}
                      · Every{" "}
                      {schedule.intervalSeconds % 3600 === 0
                        ? `${schedule.intervalSeconds / 3600} hour${schedule.intervalSeconds === 3600 ? "" : "s"}`
                        : schedule.intervalSeconds % 60 === 0
                          ? `${schedule.intervalSeconds / 60} min`
                          : `${schedule.intervalSeconds} sec`}
                    </span>
                    <small>
                      {schedule.windowStartLocal.slice(0, 5)}–
                      {schedule.windowEndLocal.slice(0, 5)} ·{" "}
                      {schedule.timezone}
                    </small>
                  </div>
                  <span className={`automation-status ${schedule.status}`}>
                    {schedule.status}
                  </span>
                  <div className="schedule-next-run">
                    <span>NEXT RUN</span>
                    <strong>
                      {schedule.nextRunAtUtc
                        ? formatNextRun(
                            schedule.nextRunAtUtc,
                            schedule.timezone,
                          )
                        : "Not scheduled"}
                    </strong>
                  </div>
                  <div className="schedule-row-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => startSchedule(schedule)}
                      disabled={schedule.status === "active" || saving}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className={
                        schedule.status === "active"
                          ? "secondary-button pause-action"
                          : "secondary-button activate-action"
                      }
                      onClick={() => changeScheduleStatus(schedule)}
                      disabled={saving}
                    >
                      {schedule.status === "active" ? "Pause" : "Activate"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
          {schedulePagination.total > pageSize && (
            <ListPagination
              pagination={schedulePagination}
              label="Schedules"
              onOffsetChange={(offset) => {
                void loadSchedulePage(projectId, offset);
              }}
            />
          )}
          <div className="schedule-validation-note">
            <Clock3 size={14} />
            Times use the selected timezone. Invalid zones, windows, intervals,
            and activation constraints are checked by the API.
          </div>
        </section>
      )}
      {tab === "schedules" && scheduleModalOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setScheduleId(null);
              setScheduleModalOpen(false);
            }
          }}
        >
          <form className="modal-card schedule-modal" onSubmit={saveSchedule}>
            <div className="modal-heading">
              <div>
                <p className="panel-kicker">
                  {scheduleId ? "EDIT SCHEDULE" : "NEW SCHEDULE"}
                </p>
                <h2>
                  {scheduleId
                    ? "Update configuration"
                    : "Set a delivery window"}
                </h2>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close dialog"
                onClick={() => {
                  setScheduleId(null);
                  setScheduleModalOpen(false);
                }}
              >
                <X size={18} />
              </button>
            </div>
            <label>
              Department
              <select
                value={scheduleDraft.departmentId}
                onChange={(event) =>
                  setScheduleDraft({
                    ...scheduleDraft,
                    departmentId: event.target.value,
                    workerIds: [],
                    workItemIds: [],
                  })
                }
                required
              >
                {departments.map((department) => (
                  <option value={department.id} key={department.id}>
                    {department.name}
                  </option>
                ))}
              </select>
            </label>

            <MultiSelectDropdown
              label="Owner"
              placeholder="Select workers"
              selectedIds={scheduleDraft.workerIds}
              options={workers.map((worker) => ({
                id: worker.id,
                label: `${worker.fullName} — ${worker.phoneNumber}`,
              }))}
              onChange={(workerIds) => {
                const eligibleWorkItemIds = new Set(
                  workItems
                    .filter(
                      (workItem) =>
                        workItem.workerId &&
                        workerIds.includes(workItem.workerId),
                    )
                    .map((workItem) => workItem.id),
                );

                setScheduleDraft((current) => ({
                  ...current,
                  workerIds,
                  workItemIds: current.workItemIds.filter((id) =>
                    eligibleWorkItemIds.has(id),
                  ),
                }));
              }}
            />

            <div>
              <MultiSelectDropdown
                label="Work items"
                placeholder={
                  scheduleDraft.workerIds.length === 0
                    ? "Select workers first"
                    : selectableWorkItems.length === 0
                      ? "No work items available"
                      : "Select work items"
                }
                selectedIds={scheduleDraft.workItemIds}
                options={selectableWorkItems.map((workItem) => ({
                  id: workItem.id,
                  label: `${workItem.title} — ${workItem.priority} · ${workItem.status}`,
                }))}
                disabled={scheduleDraft.workerIds.length === 0}
                onChange={(workItemIds) =>
                  setScheduleDraft((current) => ({
                    ...current,
                    workItemIds,
                  }))
                }
              />

              <small className="mt-1 block">
                Only work items assigned to the selected workers are available.
                Select at least one work item.
              </small>
            </div>

            <label>
              Template
              <select
                value={scheduleDraft.templateId}
                onChange={(event) =>
                  setScheduleDraft({
                    ...scheduleDraft,
                    templateId: event.target.value,
                  })
                }
                required
              >
                {activeTemplates.map((template) => (
                  <option value={template.id} key={template.id}>
                    {template.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              IANA timezone
              <input
                value={scheduleDraft.timezone}
                onChange={(event) =>
                  setScheduleDraft({
                    ...scheduleDraft,
                    timezone: event.target.value,
                  })
                }
                required
                maxLength={64}
                placeholder="America/New_York"
              />
            </label>
            <div className="date-fields">
              <label>
                Window starts
                <input
                  type="time"
                  value={scheduleDraft.windowStartLocal}
                  onChange={(event) =>
                    setScheduleDraft({
                      ...scheduleDraft,
                      windowStartLocal: event.target.value,
                    })
                  }
                  required
                />
              </label>
              <label>
                Window ends
                <input
                  type="time"
                  value={scheduleDraft.windowEndLocal}
                  onChange={(event) =>
                    setScheduleDraft({
                      ...scheduleDraft,
                      windowEndLocal: event.target.value,
                    })
                  }
                  required
                />
              </label>
            </div>
            <div className="interval-fields">
              <label>
                Repeat every
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={scheduleDraft.intervalValue}
                  onChange={(event) =>
                    setScheduleDraft({
                      ...scheduleDraft,
                      intervalValue: event.target.value,
                    })
                  }
                  required
                />
              </label>
              <label>
                Unit
                <select
                  value={scheduleDraft.intervalUnit}
                  onChange={(event) =>
                    setScheduleDraft({
                      ...scheduleDraft,
                      intervalUnit: event.target
                        .value as ScheduleDraft["intervalUnit"],
                    })
                  }
                >
                  {intervalUnits.map((unit) => (
                    <option value={unit} key={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="schedule-paused-note">
              New schedules are created paused. Activate only after reviewing
              the configuration.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  setScheduleId(null);
                  setScheduleModalOpen(false);
                }}
              >
                Cancel
              </button>
              <button className="primary-button" disabled={saving}>
                {saving
                  ? "Saving…"
                  : scheduleId
                    ? "Save schedule"
                    : "Create schedule"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function formatNextRun(value: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: timezone,
    }).format(new Date(value));
  } catch {
    return new Date(value).toLocaleString();
  }
}
