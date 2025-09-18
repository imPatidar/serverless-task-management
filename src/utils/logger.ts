// Structured logging utility for CloudWatch integration

export interface LogContext {
  requestId?: string;
  userId?: string;
  taskId?: string;
  operation?: string;
  [key: string]: any;
}

export enum LogLevel {
  DEBUG = 'DEBUG',
  INFO = 'INFO',
  WARN = 'WARN',
  ERROR = 'ERROR',
}

export class Logger {
  private context: LogContext;
  private serviceName: string;

  constructor(serviceName: string = 'task-api', context: LogContext = {}) {
    this.serviceName = serviceName;
    this.context = context;
  }

  // Create a new logger instance with additional context
  withContext(additionalContext: LogContext): Logger {
    return new Logger(this.serviceName, {
      ...this.context,
      ...additionalContext,
    });
  }

  private log(level: LogLevel, message: string, data?: any): void {
    const logEntry = {
      timestamp: new Date().toISOString(),
      level,
      service: this.serviceName,
      message,
      context: this.context,
      ...(data && { data: this.sanitizeData(data) }),
    };

    // In production, this goes to CloudWatch
    // In development, we format it nicely for console
    if (process.env['NODE_ENV'] === 'development') {
      console.log(JSON.stringify(logEntry, null, 2));
    } else {
      console.log(JSON.stringify(logEntry));
    }
  }

  debug(message: string, data?: any): void {
    this.log(LogLevel.DEBUG, message, data);
  }

  info(message: string, data?: any): void {
    this.log(LogLevel.INFO, message, data);
  }

  warn(message: string, data?: any): void {
    this.log(LogLevel.WARN, message, data);
  }

  error(message: string, error?: Error | any, data?: any): void {
    const errorData = {
      ...data,
      ...(error && {
        error: {
          name: error.name,
          message: error.message,
          stack: error.stack,
          ...(error.code && { code: error.code }),
          ...(error.statusCode && { statusCode: error.statusCode }),
        },
      }),
    };

    this.log(LogLevel.ERROR, message, errorData);
  }

  // Sanitize sensitive data from logs
  private sanitizeData(data: any): any {
    if (!data || typeof data !== 'object') {
      return data;
    }

    const sensitiveFields = [
      'password',
      'token',
      'authorization',
      'secret',
      'key',
      'credential',
      'auth',
    ];

    const sanitized = { ...data };

    for (const field of sensitiveFields) {
      if (field in sanitized) {
        sanitized[field] = '[REDACTED]';
      }
    }

    // Recursively sanitize nested objects
    for (const key in sanitized) {
      if (typeof sanitized[key] === 'object' && sanitized[key] !== null) {
        sanitized[key] = this.sanitizeData(sanitized[key]);
      }
    }

    return sanitized;
  }

  // Performance logging helpers
  startTimer(operation: string): () => void {
    const startTime = Date.now();
    
    return () => {
      const duration = Date.now() - startTime;
      this.info(`Operation completed: ${operation}`, {
        operation,
        duration: `${duration}ms`,
        performance: true,
      });
    };
  }

  // Request/response logging
  logRequest(method: string, path: string, headers?: any, body?: any): void {
    this.info('Incoming request', {
      http: {
        method,
        path,
        headers: this.sanitizeData(headers),
        ...(body && { body: this.sanitizeData(body) }),
      },
    });
  }

  logResponse(statusCode: number, body?: any, duration?: number): void {
    this.info('Outgoing response', {
      http: {
        statusCode,
        ...(body && { body: this.sanitizeData(body) }),
        ...(duration && { duration: `${duration}ms` }),
      },
    });
  }
}

// Default logger instance
export const logger = new Logger();

// Create logger with request context
export function createRequestLogger(requestId: string, userId?: string): Logger {
  return logger.withContext({
    requestId,
    userId,
  });
}

// Create logger with operation context
export function createOperationLogger(
  operation: string,
  requestId?: string,
  userId?: string,
  taskId?: string
): Logger {
  return logger.withContext({
    operation,
    requestId,
    userId,
    taskId,
  });
}