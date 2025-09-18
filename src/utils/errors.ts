// Custom error classes for the application

export class AppError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 500,
    public details?: any
  ) {
    super(message);
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, field?: string, details?: any) {
    super(message, 'VALIDATION_ERROR', 400, { field, ...details });
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string = 'Resource', id?: string) {
    const message = id ? `${resource} with ID '${id}' not found` : `${resource} not found`;
    super(message, 'NOT_FOUND', 404, { resource, id });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string = 'Unauthorized access') {
    super(message, 'UNAUTHORIZED', 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string = 'Access forbidden') {
    super(message, 'FORBIDDEN', 403);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details?: any) {
    super(message, 'CONFLICT', 409, details);
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message: string = 'Service temporarily unavailable') {
    super(message, 'SERVICE_UNAVAILABLE', 503);
  }
}

export class DatabaseError extends AppError {
  constructor(message: string, originalError?: Error) {
    super(message, 'DATABASE_ERROR', 500, { originalError: originalError?.message });
  }
}

// Error handling utilities
export function isAppError(error: any): error is AppError {
  return error instanceof AppError;
}

export function handleDynamoDBError(error: any): AppError {
  if (error.name === 'ResourceNotFoundException') {
    return new NotFoundError('Table or item');
  }
  
  if (error.name === 'ConditionalCheckFailedException') {
    return new ConflictError('Item already exists or condition not met');
  }
  
  if (error.name === 'ValidationException') {
    return new ValidationError('Invalid request parameters', undefined, { 
      dynamoError: error.message 
    });
  }
  
  if (error.name === 'ProvisionedThroughputExceededException') {
    return new ServiceUnavailableError('Database capacity exceeded, please try again');
  }
  
  if (error.name === 'ThrottlingException') {
    return new ServiceUnavailableError('Request rate too high, please slow down');
  }
  
  // Generic database error
  return new DatabaseError('Database operation failed', error);
}

export function handleS3Error(error: any): AppError {
  if (error.name === 'NoSuchBucket') {
    return new ServiceUnavailableError('Storage service unavailable');
  }
  
  if (error.name === 'NoSuchKey') {
    return new NotFoundError('File');
  }
  
  if (error.name === 'AccessDenied') {
    return new ForbiddenError('Access denied to storage resource');
  }
  
  return new AppError('Storage operation failed', 'STORAGE_ERROR', 500, {
    originalError: error.message
  });
}

export function sanitizeErrorForClient(error: AppError): Partial<AppError> {
  // Don't expose internal details in production
  const isProduction = process.env['NODE_ENV'] === 'production';
  
  return {
    message: error.message,
    code: error.code,
    statusCode: error.statusCode,
    ...((!isProduction || error.statusCode < 500) && { details: error.details }),
  };
}