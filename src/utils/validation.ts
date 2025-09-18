import { z } from 'zod';
import { TaskStatus } from '@/types';

// Task status enum schema
export const TaskStatusSchema = z.enum(['pending', 'in-progress', 'completed']);

// UUID validation pattern
const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Base schemas for common validations
export const UuidSchema = z.string().regex(uuidRegex, 'Invalid UUID format');
export const NonEmptyStringSchema = z.string().min(1, 'Field cannot be empty');
export const OptionalStringSchema = z.string().optional();

// Task creation schema
export const CreateTaskSchema = z.object({
  title: z
    .string()
    .min(1, 'Title is required')
    .max(200, 'Title must be less than 200 characters')
    .trim(),
  description: z
    .string()
    .max(1000, 'Description must be less than 1000 characters')
    .trim()
    .optional(),
  status: TaskStatusSchema.default('pending'),
});

// Task update schema
export const UpdateTaskSchema = z.object({
  title: z
    .string()
    .min(1, 'Title cannot be empty')
    .max(200, 'Title must be less than 200 characters')
    .trim()
    .optional(),
  description: z
    .string()
    .max(1000, 'Description must be less than 1000 characters')
    .trim()
    .optional(),
  status: TaskStatusSchema.optional(),
});

// Status update schema
export const UpdateStatusSchema = z.object({
  status: TaskStatusSchema,
});

// Pagination schema
export const PaginationSchema = z.object({
  limit: z
    .number()
    .int()
    .min(1, 'Limit must be at least 1')
    .max(100, 'Limit cannot exceed 100')
    .default(20),
  nextToken: z.string().optional(),
});

// Query parameters schema for GET /tasks
export const GetTasksQuerySchema = z.object({
  limit: z
    .string()
    .optional()
    .transform(val => (val ? parseInt(val, 10) : 20))
    .pipe(z.number().int().min(1).max(100)),
  nextToken: z.string().optional(),
  status: TaskStatusSchema.optional(),
});

// Path parameters schema
export const TaskIdParamSchema = z.object({
  id: UuidSchema,
});

// Attachment upload schema
export const AttachmentUploadSchema = z.object({
  fileName: z
    .string()
    .min(1, 'File name is required')
    .max(255, 'File name too long'),
  contentType: z
    .string()
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9!#$&\-\^_]*\/[a-zA-Z0-9][a-zA-Z0-9!#$&\-\^_.]*$/, 
      'Invalid content type'),
  size: z
    .number()
    .int()
    .min(1, 'File size must be greater than 0')
    .max(10 * 1024 * 1024, 'File size cannot exceed 10MB'), // 10MB limit
});

// Validation helper functions
export class ValidationError extends Error {
  constructor(
    message: string,
    public field: string,
    public code: string = 'VALIDATION_ERROR'
  ) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function validateCreateTask(data: unknown): z.infer<typeof CreateTaskSchema> {
  try {
    return CreateTaskSchema.parse(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const firstError = error.errors[0];
      throw new ValidationError(
        firstError?.message || 'Validation failed',
        firstError?.path.join('.') || 'unknown',
        'INVALID_INPUT'
      );
    }
    throw error;
  }
}

export function validateUpdateTask(data: unknown): z.infer<typeof UpdateTaskSchema> {
  try {
    return UpdateTaskSchema.parse(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const firstError = error.errors[0];
      throw new ValidationError(
        firstError?.message || 'Validation failed',
        firstError?.path.join('.') || 'unknown',
        'INVALID_INPUT'
      );
    }
    throw error;
  }
}

export function validateUpdateStatus(data: unknown): z.infer<typeof UpdateStatusSchema> {
  try {
    return UpdateStatusSchema.parse(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const firstError = error.errors[0];
      throw new ValidationError(
        firstError?.message || 'Validation failed',
        firstError?.path.join('.') || 'unknown',
        'INVALID_STATUS'
      );
    }
    throw error;
  }
}

export function validateTaskId(taskId: string): string {
  try {
    return UuidSchema.parse(taskId);
  } catch (error) {
    throw new ValidationError('Invalid task ID format', 'taskId', 'INVALID_TASK_ID');
  }
}

export function validatePagination(query: unknown): z.infer<typeof GetTasksQuerySchema> {
  try {
    return GetTasksQuerySchema.parse(query);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const firstError = error.errors[0];
      throw new ValidationError(
        firstError?.message || 'Invalid pagination parameters',
        firstError?.path.join('.') || 'unknown',
        'INVALID_PAGINATION'
      );
    }
    throw error;
  }
}

// Status transition validation
export function validateStatusTransition(currentStatus: TaskStatus, newStatus: TaskStatus): boolean {
  const validTransitions: Record<TaskStatus, TaskStatus[]> = {
    pending: ['in-progress', 'completed'],
    'in-progress': ['pending', 'completed'],
    completed: ['pending', 'in-progress'], // Allow reopening completed tasks
  };

  return validTransitions[currentStatus]?.includes(newStatus) ?? false;
}

export function getValidTransitions(currentStatus: TaskStatus): TaskStatus[] {
  const validTransitions: Record<TaskStatus, TaskStatus[]> = {
    pending: ['in-progress', 'completed'],
    'in-progress': ['pending', 'completed'],
    completed: ['pending', 'in-progress'],
  };

  return validTransitions[currentStatus] || [];
}