import { ApiResponse, PaginationResponse } from '@/types';

export class ApiResponseBuilder<T = any> {
  private response: ApiResponse<T>;

  constructor() {
    this.response = {
      success: false,
    };
  }

  /**
   * Create a successful response
   */
  static success<T>(data?: T): ApiResponseBuilder<T> {
    const builder = new ApiResponseBuilder<T>();
    builder.response.success = true;
    if (data !== undefined) {
      builder.response.data = data;
    }
    return builder;
  }

  /**
   * Create an error response
   */
  static error(
    code: string,
    message: string,
    details?: any,
    requestId?: string
  ): ApiResponseBuilder<never> {
    const builder = new ApiResponseBuilder<never>();
    builder.response.success = false;
    builder.response.error = {
      code,
      message,
      details,
      timestamp: new Date().toISOString(),
      requestId: requestId || 'unknown',
    };
    return builder;
  }

  /**
   * Add pagination information to the response
   */
  withPagination(pagination: PaginationResponse): ApiResponseBuilder<T> {
    this.response.pagination = pagination;
    return this;
  }

  /**
   * Build the final response
   */
  build(): ApiResponse<T> {
    return this.response;
  }
}

// Common error response builders
export class ErrorResponses {
  static badRequest(message: string, details?: any, requestId?: string): ApiResponse<never> {
    return ApiResponseBuilder.error('BAD_REQUEST', message, details, requestId).build();
  }

  static unauthorized(message: string = 'Unauthorized', requestId?: string): ApiResponse<never> {
    return ApiResponseBuilder.error('UNAUTHORIZED', message, undefined, requestId).build();
  }

  static forbidden(message: string = 'Forbidden', requestId?: string): ApiResponse<never> {
    return ApiResponseBuilder.error('FORBIDDEN', message, undefined, requestId).build();
  }

  static notFound(resource: string = 'Resource', requestId?: string): ApiResponse<never> {
    return ApiResponseBuilder.error(
      'NOT_FOUND',
      `${resource} not found`,
      undefined,
      requestId
    ).build();
  }

  static conflict(message: string, requestId?: string): ApiResponse<never> {
    return ApiResponseBuilder.error('CONFLICT', message, undefined, requestId).build();
  }

  static internalError(message: string = 'Internal server error', requestId?: string): ApiResponse<never> {
    return ApiResponseBuilder.error(
      'INTERNAL_ERROR',
      message,
      undefined,
      requestId
    ).build();
  }

  static validationError(field: string, message: string, requestId?: string): ApiResponse<never> {
    return ApiResponseBuilder.error(
      'VALIDATION_ERROR',
      `Validation failed for field '${field}': ${message}`,
      { field, validationMessage: message },
      requestId
    ).build();
  }

  static serviceUnavailable(message: string = 'Service temporarily unavailable', requestId?: string): ApiResponse<never> {
    return ApiResponseBuilder.error(
      'SERVICE_UNAVAILABLE',
      message,
      undefined,
      requestId
    ).build();
  }
}

// Success response helpers
export class SuccessResponses {
  static ok<T>(data: T): ApiResponse<T> {
    return ApiResponseBuilder.success(data).build();
  }

  static created<T>(data: T): ApiResponse<T> {
    return ApiResponseBuilder.success(data).build();
  }

  static noContent(): ApiResponse<undefined> {
    return ApiResponseBuilder.success<undefined>(undefined).build();
  }

  static paginated<T>(
    data: T,
    pagination: PaginationResponse
  ): ApiResponse<T> {
    return ApiResponseBuilder.success(data).withPagination(pagination).build();
  }
}

// HTTP status code mapping
export function getHttpStatusCode(response: ApiResponse): number {
  if (response.success) {
    return 200;
  }

  if (!response.error) {
    return 500;
  }

  switch (response.error.code) {
    case 'BAD_REQUEST':
    case 'VALIDATION_ERROR':
      return 400;
    case 'UNAUTHORIZED':
      return 401;
    case 'FORBIDDEN':
      return 403;
    case 'NOT_FOUND':
      return 404;
    case 'CONFLICT':
      return 409;
    case 'SERVICE_UNAVAILABLE':
      return 503;
    case 'INTERNAL_ERROR':
    default:
      return 500;
  }
}

// Response formatting for Lambda
export function formatLambdaResponse(response: ApiResponse, corsHeaders: boolean = true): any {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (corsHeaders) {
    headers['Access-Control-Allow-Origin'] = '*';
    headers['Access-Control-Allow-Headers'] = 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token';
    headers['Access-Control-Allow-Methods'] = 'GET,POST,PUT,PATCH,DELETE,OPTIONS';
  }

  return {
    statusCode: getHttpStatusCode(response),
    headers,
    body: JSON.stringify(response),
  };
}