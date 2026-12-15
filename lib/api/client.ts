import type {
  ApiEnvelope,
  ApiError,
  CommunicationJob,
  CommunicationJobHistory,
  Department,
  MessageStatusHistory,
  MessageTemplate,
  Organization,
  OutboundMessage,
  PagedList,
  PaginationMetadata,
  Project,
  Schedule,
  TokenPair,
  User,
  Worker,
  WorkItem,
  WorkItemHistory,
  TemplateVariableConfig,
} from "@/types/api";
const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000/api/v1";
const ACCESS_TOKEN_KEY = "workpulse.accessToken";
const REFRESH_TOKEN_KEY = "workpulse.refreshToken";

export class ApiClientError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
  }
}

function readError(body: ApiError | null): string {
  const message = body?.detail ?? body?.message ?? body?.error?.message;
  const issues = body?.error?.details
    ?.map((detail) => detail.issue)
    .filter(Boolean);
  return (
    [message, ...(issues ?? [])].filter(Boolean).join(" ") ||
    "The request could not be completed."
  );
}

async function requestBody<T>(
  path: string,
  init: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (
    init.body &&
    !(init.body instanceof FormData) &&
    !(init.body instanceof URLSearchParams)
  ) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });
  if (response.status === 204) return undefined as T;
  const body = (await response.json().catch(() => null)) as
    | ApiEnvelope<T>
    | ApiError
    | null;
  if (!response.ok)
    throw new ApiClientError(
      readError(body as ApiError | null),
      response.status,
    );
  return body as T;
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  token?: string,
): Promise<T> {
  const envelope = await requestBody<ApiEnvelope<T>>(path, init, token);
  return envelope.data;
}

type ApiListEnvelope<T> = ApiEnvelope<T[]> & { pagination: PaginationMetadata };

async function requestPage<T>(
  path: string,
  params: URLSearchParams,
): Promise<PagedList<T>> {
  const response = await requestBody<ApiListEnvelope<T>>(
    `${path}?${params}`,
    {},
    getAccessToken() ?? undefined,
  );
  return { items: response.data, pagination: response.pagination };
}

function pageParams(
  offset: number,
  limit: number,
  filters: Record<string, string | undefined> = {},
) {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  for (const [key, value] of Object.entries(filters))
    if (value) params.set(key, value);
  return params;
}

export function listProjectsPage(
  status: string | undefined,
  offset: number,
  limit: number,
) {
  return requestPage<Project>(
    "/projects",
    pageParams(offset, limit, { status }),
  );
}

export function listDepartmentsPage(
  projectId: string,
  status: string | null,
  offset: number,
  limit: number,
) {
  return requestPage<Department>(
    `/projects/${projectId}/departments`,
    pageParams(offset, limit, { status: status ?? undefined }),
  );
}

export function listWorkersPage(
  departmentId: string,
  filters: { status?: string | null; consentStatus?: string; search?: string },
  offset: number,
  limit: number,
) {
  return requestPage<Worker>(
    `/departments/${departmentId}/workers`,
    pageParams(offset, limit, {
      status: filters.status ?? undefined,
      consent_status: filters.consentStatus,
      search: filters.search,
    }),
  );
}

export async function listAllWorkers(
  departmentId: string,
  status: string | null = null,
): Promise<Worker[]> {
  const workers: Worker[] = [];
  let offset = 0;
  let hasMore = true;
  while (hasMore) {
    const page = await listWorkersPage(departmentId, { status }, offset, 100);
    workers.push(...page.items);
    offset = page.pagination.offset + page.items.length;
    hasMore = page.pagination.hasMore;
  }
  return workers;
}

export function listWorkItemsPage(
  projectId: string,
  filters: {
    departmentId?: string;
    status?: string;
    priority?: string;
    search?: string;
  },
  offset: number,
  limit: number,
) {
  return requestPage<WorkItem>(
    `/projects/${projectId}/work_items`,
    pageParams(offset, limit, {
      department_id: filters.departmentId,
      status: filters.status,
      priority: filters.priority,
      search: filters.search,
    }),
  );
}

export function listCommunicationJobsPage(
  status: string | undefined,
  projectId: string | undefined,
  offset: number,
  limit: number,
) {
  return requestPage<CommunicationJob>(
    "/communication-jobs",
    pageParams(offset, limit, { status, project_id: projectId }),
  );
}

export function listOutboundMessagesPage(
  status: string | undefined,
  projectId: string | undefined,
  offset: number,
  limit: number,
) {
  return requestPage<OutboundMessage>(
    "/messages",
    pageParams(offset, limit, { status, project_id: projectId }),
  );
}

export function listTemplatesPage(
  projectId: string,
  offset: number,
  limit: number,
) {
  return requestPage<MessageTemplate>(
    `/projects/${projectId}/templates`,
    pageParams(offset, limit),
  );
}

export function listSchedulesPage(
  projectId: string,
  offset: number,
  limit: number,
) {
  return requestPage<Schedule>(
    `/projects/${projectId}/schedules`,
    pageParams(offset, limit),
  );
}

export async function login(
  email: string,
  password: string,
): Promise<TokenPair> {
  const form = new URLSearchParams({ username: email, password });
  const data = await request<TokenPair>("/auth/token", {
    method: "POST",
    body: form,
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
  storeTokens(data);
  return data;
}

export async function refreshAccessToken(): Promise<TokenPair | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;
  try {
    const data = await request<TokenPair>("/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    storeTokens(data);
    return data;
  } catch {
    clearTokens();
    return null;
  }
}

export async function getCurrentUser(): Promise<User> {
  const users = await request<User[]>(
    "/users?limit=100",
    {},
    getAccessToken() ?? undefined,
  );
  const email = window.localStorage.getItem("workpulse.loginEmail");
  const currentUser = users.find((user) => user.email === email) ?? users[0];
  if (!currentUser)
    throw new ApiClientError("No administrator profile was returned.", 404);
  return currentUser;
}

export async function getOrganization(id: string): Promise<Organization> {
  return request<Organization>(
    `/organizations/${id}`,
    {},
    getAccessToken() ?? undefined,
  );
}

export async function updateOrganization(
  id: string,
  data: { name?: string; slug?: string },
): Promise<Organization> {
  return request<Organization>(
    `/organizations/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(data),
    },
    getAccessToken() ?? undefined,
  );
}

export async function listProjects(status?: string): Promise<Project[]> {
  const query = status
    ? `?limit=100&status=${encodeURIComponent(status)}`
    : "?limit=100";
  return request<Project[]>(
    `/projects${query}`,
    {},
    getAccessToken() ?? undefined,
  );
}

export async function createProject(data: {
  name: string;
  description?: string;
  startDate?: string;
  endDate?: string;
}): Promise<Project> {
  return request<Project>(
    "/projects",
    {
      method: "POST",
      body: JSON.stringify({
        name: data.name,
        description: data.description || null,
        start_date: data.startDate || null,
        end_date: data.endDate || null,
      }),
    },
    getAccessToken() ?? undefined,
  );
}

export async function updateProject(
  id: string,
  data: {
    name?: string;
    description?: string;
    startDate?: string;
    endDate?: string;
  },
): Promise<Project> {
  const body: Record<string, string | null> = {};
  if (data.name !== undefined) body.name = data.name;
  if (data.description !== undefined)
    body.description = data.description || null;
  if (data.startDate !== undefined) body.start_date = data.startDate || null;
  if (data.endDate !== undefined) body.end_date = data.endDate || null;
  return request<Project>(
    `/projects/${id}`,
    { method: "PATCH", body: JSON.stringify(body) },
    getAccessToken() ?? undefined,
  );
}

export async function archiveProject(id: string): Promise<void> {
  await request<unknown>(
    `/projects/${id}`,
    { method: "DELETE" },
    getAccessToken() ?? undefined,
  );
}

export async function listDepartments(
  projectId: string,
  status: string | null = "active",
): Promise<Department[]> {
  const params = new URLSearchParams({ limit: "100" });
  if (status) params.set("status", status);
  return request<Department[]>(
    `/projects/${projectId}/departments?${params}`,
    {},
    getAccessToken() ?? undefined,
  );
}

export async function createDepartment(
  projectId: string,
  name: string,
): Promise<Department> {
  return request<Department>(
    `/projects/${projectId}/departments`,
    { method: "POST", body: JSON.stringify({ name }) },
    getAccessToken() ?? undefined,
  );
}

export async function updateDepartment(
  id: string,
  data: {
    name?: string;
    primaryContactWorkerId?: string | null;
    status?: string;
  },
): Promise<Department> {
  const body: Record<string, string | null> = {};
  if (data.name !== undefined) body.name = data.name;
  if (data.primaryContactWorkerId !== undefined)
    body.primary_contact_worker_id = data.primaryContactWorkerId;
  if (data.status !== undefined) body.status = data.status;
  return request<Department>(
    `/departments/${id}`,
    { method: "PATCH", body: JSON.stringify(body) },
    getAccessToken() ?? undefined,
  );
}

export async function listWorkers(
  departmentId: string,
  status: string | null = "active",
): Promise<Worker[]> {
  const params = new URLSearchParams({ limit: "100" });
  if (status) params.set("status", status);
  return request<Worker[]>(
    `/departments/${departmentId}/workers?${params}`,
    {},
    getAccessToken() ?? undefined,
  );
}

export async function createWorker(
  departmentId: string,
  data: { fullName: string; phoneNumber: string; consentStatus: string },
): Promise<Worker> {
  return request<Worker>(
    `/departments/${departmentId}/workers`,
    {
      method: "POST",
      body: JSON.stringify({
        full_name: data.fullName,
        phone_number: data.phoneNumber,
        consent_status: data.consentStatus,
        contact_channel: "whatsapp",
      }),
    },
    getAccessToken() ?? undefined,
  );
}

export async function updateWorker(
  id: string,
  data: {
    fullName?: string;
    phoneNumber?: string;
    consentStatus?: string;
    status?: string;
    departmentId?: string;
  },
): Promise<Worker> {
  const body: Record<string, string> = {};
  if (data.fullName !== undefined) body.full_name = data.fullName;
  if (data.phoneNumber !== undefined) body.phone_number = data.phoneNumber;
  if (data.consentStatus !== undefined)
    body.consent_status = data.consentStatus;
  if (data.status !== undefined) body.status = data.status;
  if (data.departmentId !== undefined) body.department_id = data.departmentId;
  return request<Worker>(
    `/workers/${id}`,
    { method: "PATCH", body: JSON.stringify(body) },
    getAccessToken() ?? undefined,
  );
}

export async function archiveWorker(id: string): Promise<void> {
  await request<unknown>(
    `/workers/${id}`,
    { method: "DELETE" },
    getAccessToken() ?? undefined,
  );
}

export async function listWorkItems(
  projectId: string,
  filters: { departmentId?: string; status?: string; priority?: string } = {},
): Promise<WorkItem[]> {
  const params = new URLSearchParams({ limit: "100" });
  if (filters.departmentId) params.set("department_id", filters.departmentId);
  if (filters.status) params.set("status", filters.status);
  if (filters.priority) params.set("priority", filters.priority);
  return request<WorkItem[]>(
    `/projects/${projectId}/work_items?${params}`,
    {},
    getAccessToken() ?? undefined,
  );
}

export async function createWorkItem(
  projectId: string,
  data: {
    departmentId: string;
    title: string;
    description?: string;
    priority: string;
    workerId?: string;
    dueAt?: string;
  },
): Promise<WorkItem> {
  return request<WorkItem>(
    `/projects/${projectId}/work_items`,
    {
      method: "POST",
      body: JSON.stringify({
        department_id: data.departmentId,
        title: data.title,
        description: data.description || null,
        priority: data.priority,
        worker_id: data.workerId || null,
        due_at: data.dueAt || null,
      }),
    },
    getAccessToken() ?? undefined,
  );
}

export async function updateWorkItem(
  id: string,
  data: {
    title?: string;
    description?: string;
    priority?: string;
    workerId?: string | null;
    dueAt?: string | null;
  },
): Promise<WorkItem> {
  const body: Record<string, string | null> = {};
  if (data.title !== undefined) body.title = data.title;
  if (data.description !== undefined)
    body.description = data.description || null;
  if (data.priority !== undefined) body.priority = data.priority;
  if (data.workerId !== undefined) body.worker_id = data.workerId;
  if (data.dueAt !== undefined) body.due_at = data.dueAt;
  return request<WorkItem>(
    `/work_items/${id}`,
    { method: "PATCH", body: JSON.stringify(body) },
    getAccessToken() ?? undefined,
  );
}

export async function updateWorkItemStatus(
  id: string,
  status: string,
  reason?: string,
): Promise<void> {
  await request<unknown>(
    `/work_items/${id}/status`,
    { method: "PATCH", body: JSON.stringify({ status, reason }) },
    getAccessToken() ?? undefined,
  );
}

export async function listWorkItemHistory(
  id: string,
): Promise<WorkItemHistory[]> {
  return request<WorkItemHistory[]>(
    `/work_items/${id}/history`,
    {},
    getAccessToken() ?? undefined,
  );
}

export async function listCommunicationJobs(
  status?: string,
): Promise<CommunicationJob[]> {
  const params = new URLSearchParams({ limit: "100" });
  if (status) params.set("status", status);
  return request<CommunicationJob[]>(
    `/communication-jobs?${params}`,
    {},
    getAccessToken() ?? undefined,
  );
}

export async function listOutboundMessages(
  status?: string,
): Promise<OutboundMessage[]> {
  const params = new URLSearchParams({ limit: "100" });
  if (status) params.set("status", status);
  return request<OutboundMessage[]>(
    `/messages?${params}`,
    {},
    getAccessToken() ?? undefined,
  );
}

export async function listCommunicationJobHistory(
  id: string,
): Promise<CommunicationJobHistory[]> {
  return request<CommunicationJobHistory[]>(
    `/communication-jobs/${id}/history`,
    {},
    getAccessToken() ?? undefined,
  );
}

export async function listMessageHistory(
  id: string,
): Promise<MessageStatusHistory[]> {
  return request<MessageStatusHistory[]>(
    `/messages/${id}/history`,
    {},
    getAccessToken() ?? undefined,
  );
}

export async function listTemplates(
  projectId: string,
): Promise<MessageTemplate[]> {
  return request<MessageTemplate[]>(
    `/projects/${projectId}/templates?limit=100`,
    {},
    getAccessToken() ?? undefined,
  );
}

export async function createTemplate(
  projectId: string,
  data: {
    name: string;
    body: string;
    variableSchema: Record<string, TemplateVariableConfig>;
    providerTemplateName?: string | null;
    providerTemplateLanguage?: string | null;
  },
): Promise<MessageTemplate> {
  return request<MessageTemplate>(
    `/projects/${projectId}/templates`,
    {
      method: "POST",
      body: JSON.stringify({
        name: data.name,
        channel: "whatsapp",
        body: data.body,
        variable_schema: data.variableSchema,
        provider_template_name: data.providerTemplateName || null,
        provider_template_language: data.providerTemplateLanguage || null,
      }),
    },
    getAccessToken() ?? undefined,
  );
}

export async function updateTemplate(
  id: string,
  data: {
    name: string;
    body: string;
    variableSchema: Record<string, TemplateVariableConfig>;
    providerTemplateName?: string | null;
    providerTemplateLanguage?: string | null;
  },
): Promise<MessageTemplate> {
  return request<MessageTemplate>(
    `/templates/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        name: data.name,
        body: data.body,
        variable_schema: data.variableSchema,
        provider_template_name: data.providerTemplateName || null,
        provider_template_language: data.providerTemplateLanguage || null,
      }),
    },
    getAccessToken() ?? undefined,
  );
}

export async function archiveTemplate(id: string): Promise<void> {
  await request<unknown>(
    `/templates/${id}`,
    { method: "DELETE" },
    getAccessToken() ?? undefined,
  );
}

export async function listSchedules(projectId: string): Promise<Schedule[]> {
  return request<Schedule[]>(
    `/projects/${projectId}/schedules?limit=100`,
    {},
    getAccessToken() ?? undefined,
  );
}

export async function createSchedule(
  projectId: string,
  data: Omit<
    Schedule,
    | "id"
    | "organizationId"
    | "projectId"
    | "status"
    | "nextRunAtUtc"
    | "createdAt"
    | "updatedAt"
  >,
): Promise<Schedule> {
  return request<Schedule>(
    `/projects/${projectId}/schedules`,
    { method: "POST", body: JSON.stringify(data) },
    getAccessToken() ?? undefined,
  );
}

export async function updateSchedule(
  id: string,
  data: Partial<
    Pick<
      Schedule,
      | "departmentId"
      | "templateId"
      | "timezone"
      | "windowStartLocal"
      | "windowEndLocal"
      | "intervalSeconds"
      | "workerIds"
      | "workItemIds"
    >
  >,
): Promise<Schedule> {
  return request<Schedule>(
    `/schedules/${id}`,
    { method: "PATCH", body: JSON.stringify(data) },
    getAccessToken() ?? undefined,
  );
}

export async function activateSchedule(id: string): Promise<Schedule> {
  return request<Schedule>(
    `/schedules/${id}/activate`,
    { method: "POST" },
    getAccessToken() ?? undefined,
  );
}

export async function pauseSchedule(id: string): Promise<Schedule> {
  return request<Schedule>(
    `/schedules/${id}/pause`,
    { method: "POST" },
    getAccessToken() ?? undefined,
  );
}

export function storeTokens(tokens: TokenPair): void {
  window.localStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
  window.localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
}

export function storeLoginEmail(email: string): void {
  window.localStorage.setItem("workpulse.loginEmail", email);
}

export function clearTokens(): void {
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  window.localStorage.removeItem("workpulse.loginEmail");
}

export function getAccessToken(): string | null {
  return window.localStorage.getItem(ACCESS_TOKEN_KEY);
}

function getRefreshToken(): string | null {
  return window.localStorage.getItem(REFRESH_TOKEN_KEY);
}
