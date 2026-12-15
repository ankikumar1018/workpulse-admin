export type User = {
  id: string;
  organizationId: string;
  email: string;
  role: string;
  status: string;
};

export type Organization = {
  id: string;
  name: string;
  slug: string;
  status: string;
  subscriptionStatus: string | null;
};

export type Project = {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  status: string;
  startDate: string | null;
  endDate: string | null;
};

export type Department = {
  id: string;
  organizationId: string;
  projectId: string;
  name: string;
  primaryContactWorkerId: string | null;
  status: string;
};

export type Worker = {
  id: string;
  organizationId: string;
  departmentId: string;
  fullName: string;
  phoneNumber: string;
  contactChannel: string;
  consentStatus: string;
  status: string;
};

export type WorkItem = {
  id: string;
  organizationId: string;
  projectId: string;
  departmentId: string;
  workerId: string | null;
  title: string;
  description: string | null;
  priority: string;
  status: string;
  dueAt: string | null;
};

export type WorkItemHistory = {
  id: string;
  previousStatus: string;
  newStatus: string;
  reason: string | null;
  createdAt: string;
};

export type TemplateVariableMode = "dynamic" | "custom";

export type TemplateVariableSource =
  | "worker.full_name"
  | "project.name"
  | "department.name"
  | "work_item.title"
  | "work_item.priority"
  | "work_item.status"
  | "work_item.due_at";

export type TemplateVariableConfig = {
  mode: TemplateVariableMode;
  source?: TemplateVariableSource | null;
  custom_value?: string | null;
};

export type MessageTemplate = {
  id: string;
  organizationId: string;
  projectId: string;
  name: string;
  channel: string;
  body: string;
  variableSchema: Record<string, TemplateVariableConfig>;
  providerTemplateName: string | null;
  providerTemplateLanguage: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};

export type Schedule = {
  id: string;
  organizationId: string;
  projectId: string;
  departmentId: string;
  templateId: string;
  timezone: string;
  windowStartLocal: string;
  windowEndLocal: string;
  intervalSeconds: number;
  status: string;
  nextRunAtUtc: string | null;
  createdAt: string;
  updatedAt: string;
  workerIds: string[];
  workItemIds: string[];
};

export type CommunicationJob = {
  id: string;
  organizationId: string;
  scheduleId: string | null;
  templateId: string;
  workItemId: string | null;
  workerId: string;
  channel: string;
  executionAt: string;
  status: string;
  attemptCount: number;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type OutboundMessage = {
  id: string;
  organizationId: string;
  scheduleId: string | null;
  workItemId: string | null;
  workerId: string;
  channel: string;
  recipientPhoneNumber: string;
  renderedBody: string;
  providerName: string | null;
  providerMessageId: string | null;
  deliveryStatus: string;
  errorCode: string | null;
  errorMessage: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CommunicationJobHistory = {
  id: string;
  organizationId: string;
  jobId: string;
  previousStatus: string | null;
  newStatus: string;
  reasonCode: string | null;
  reason: string | null;
  queueReference: string | null;
  createdAt: string;
};

export type MessageStatusHistory = {
  id: string;
  organizationId: string;
  messageId: string;
  previousStatus: string | null;
  newStatus: string;
  actorUserId: string | null;
  providerName: string | null;
  providerMessageId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
};

export type TokenPair = {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
};

export type ApiEnvelope<T> = {
  status: string;
  data: T;
  timestamp: string;
};

export type PaginationMetadata = {
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
};

export type PagedList<T> = {
  items: T[];
  pagination: PaginationMetadata;
};

export type ApiError = {
  detail?: string;
  message?: string;
  error?: {
    message?: string;
    details?: { field?: string; issue?: string }[] | null;
  };
};
