// Application constants and configuration

export const AWS_REGION = process.env['AWS_REGION'] || 'us-east-1';
export const TASKS_TABLE = process.env['TASKS_TABLE'] || 'serverless-task-api-tasks';
export const S3_BUCKET = process.env['S3_BUCKET'] || 'serverless-task-api-attachments';
export const JWT_SECRET = process.env['JWT_SECRET'] || 'your-jwt-secret';

// DynamoDB configuration
export const DYNAMO_CONFIG = {
  region: AWS_REGION,
  // Use local DynamoDB for development/testing
  ...(process.env['NODE_ENV'] === 'development' && {
    endpoint: 'http://localhost:8000',
  }),
};

// Pagination defaults
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

// GSI names
export const GSI_NAMES = {
  STATUS_INDEX: 'GSI1', // For querying by status
} as const;

// Error codes
export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  CONFLICT: 'CONFLICT',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  INVALID_INPUT: 'INVALID_INPUT',
  INVALID_STATUS: 'INVALID_STATUS',
  INVALID_TASK_ID: 'INVALID_TASK_ID',
  INVALID_PAGINATION: 'INVALID_PAGINATION',
} as const;

// HTTP status codes
export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
} as const;

// Task status transitions
export const STATUS_TRANSITIONS = {
  pending: ['in-progress', 'completed'],
  'in-progress': ['pending', 'completed'],
  completed: ['pending', 'in-progress'],
} as const;

// File upload constraints
export const FILE_CONSTRAINTS = {
  MAX_SIZE: 10 * 1024 * 1024, // 10MB
  ALLOWED_TYPES: [
    'image/jpeg',
    'image/png',
    'image/gif',
    'application/pdf',
    'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ],
} as const;

// Lambda configuration
export const LAMBDA_CONFIG = {
  TIMEOUT: 30000, // 30 seconds
  MEMORY: 512, // MB
} as const;