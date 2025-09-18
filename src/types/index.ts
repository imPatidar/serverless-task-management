// Core type definitions for the Task Management API

export type TaskStatus = 'pending' | 'in-progress' | 'completed';

export interface Task {
  userId: string;
  taskId: string;
  title: string;
  description?: string;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
  attachments?: string[];
}

export interface CreateTaskRequest {
  title: string;
  description?: string;
  status?: TaskStatus;
}

export interface UpdateTaskRequest {
  title?: string;
  description?: string;
  status?: TaskStatus;
}

export interface UpdateStatusRequest {
  status: TaskStatus;
}

export interface PaginationParams {
  limit?: number;
  nextToken?: string;
}

export interface PaginationResponse {
  nextToken?: string;
  limit: number;
  count: number;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: ApiError;
  pagination?: PaginationResponse;
}

export interface ApiError {
  code: string;
  message: string;
  details?: any;
  timestamp: string;
  requestId: string;
}

export interface UserContext {
  userId: string;
  email?: string;
  roles?: string[];
}

export interface LambdaContext {
  requestId: string;
  user: UserContext;
}

// DynamoDB item structure
export interface TaskDynamoItem {
  userId: string;
  taskId: string;
  title: string;
  description?: string;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
  attachments?: string[];
  GSI1PK?: string; // For status-based queries
  GSI1SK?: string; // For sorting by creation date
}

// S3 attachment metadata
export interface AttachmentMetadata {
  key: string;
  originalName: string;
  contentType: string;
  size: number;
  uploadedAt: string;
}

// Workflow related types
export interface WorkflowInput {
  taskId: string;
  userId: string;
  currentStatus: TaskStatus;
  targetStatus: TaskStatus;
  timestamp: string;
}

export interface WorkflowResult {
  success: boolean;
  taskId: string;
  finalStatus: TaskStatus;
  message?: string;
}