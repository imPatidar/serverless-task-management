import { TaskModel } from '@/models/task';
import { TaskRepository, TaskQueryResult } from '@/repositories/taskRepository';
import {
  CreateTaskRequest,
  UpdateTaskRequest,
  TaskStatus,
  PaginationParams,
  UserContext,
} from '@/types';
import {
  validateCreateTask,
  validateUpdateTask,
  validateUpdateStatus,
  validateTaskId,
  validateStatusTransition,
} from '@/utils/validation';
import {
  NotFoundError,
  ForbiddenError,
  ValidationError,
} from '@/utils/errors';
import { Logger, createOperationLogger } from '@/utils/logger';

export interface TaskServiceDependencies {
  taskRepository: TaskRepository;
  logger?: Logger;
}

export class TaskService {
  private taskRepository: TaskRepository;
  private logger: Logger;

  constructor(dependencies: TaskServiceDependencies) {
    this.taskRepository = dependencies.taskRepository;
    this.logger = dependencies.logger || createOperationLogger('TaskService');
  }

  async createTask(
    request: CreateTaskRequest,
    userContext: UserContext,
    requestId?: string
  ): Promise<TaskModel> {
    const logger = this.logger.withContext({
      operation: 'createTask',
      userId: userContext.userId,
      requestId,
    });

    const endTimer = logger.startTimer('createTask');

    try {
      logger.info('Creating new task', { request: { title: request.title, status: request.status } });

      // Validate the request
      const validatedRequest = validateCreateTask(request);
      
      // Create the task model
      const task = TaskModel.create(userContext.userId, validatedRequest);
      
      // Save to repository
      const createdTask = await this.taskRepository.create(task);
      
      logger.info('Task created successfully', {
        taskId: createdTask.taskId,
        title: createdTask.title,
        status: createdTask.status,
      });

      return createdTask;
    } catch (error) {
      logger.error('Failed to create task', error, { request });
      throw error;
    } finally {
      endTimer();
    }
  }

  async getTask(
    taskId: string,
    userContext: UserContext,
    requestId?: string
  ): Promise<TaskModel> {
    const logger = this.logger.withContext({
      operation: 'getTask',
      userId: userContext.userId,
      taskId,
      requestId,
    });

    const endTimer = logger.startTimer('getTask');

    try {
      logger.info('Retrieving task');

      // Validate task ID format
      validateTaskId(taskId);

      // Find the task
      const task = await this.taskRepository.findById(userContext.userId, taskId);
      
      if (!task) {
        logger.warn('Task not found');
        throw new NotFoundError('Task', taskId);
      }

      // Verify ownership (additional security check)
      if (!task.belongsToUser(userContext.userId)) {
        logger.warn('User attempted to access task they do not own', {
          taskOwner: task.userId,
        });
        throw new ForbiddenError('You do not have permission to access this task');
      }

      logger.info('Task retrieved successfully', {
        title: task.title,
        status: task.status,
      });

      return task;
    } catch (error) {
      logger.error('Failed to retrieve task', error);
      throw error;
    } finally {
      endTimer();
    }
  }

  async getUserTasks(
    userContext: UserContext,
    pagination?: PaginationParams,
    statusFilter?: TaskStatus,
    requestId?: string
  ): Promise<TaskQueryResult> {
    const logger = this.logger.withContext({
      operation: 'getUserTasks',
      userId: userContext.userId,
      requestId,
    });

    const endTimer = logger.startTimer('getUserTasks');

    try {
      logger.info('Retrieving user tasks', {
        pagination,
        statusFilter,
      });

      // Get tasks from repository
      const result = await this.taskRepository.findByUserId(userContext.userId, pagination);

      // Apply status filter if provided (client-side filtering for simplicity)
      // In a real implementation, you might want to use a GSI for this
      let filteredTasks = result.tasks;
      if (statusFilter) {
        filteredTasks = result.tasks.filter(task => task.status === statusFilter);
      }

      const filteredResult: TaskQueryResult = {
        tasks: filteredTasks,
        nextToken: result.nextToken,
        count: filteredTasks.length,
      };

      logger.info('User tasks retrieved successfully', {
        totalCount: filteredResult.count,
        hasNextPage: !!filteredResult.nextToken,
      });

      return filteredResult;
    } catch (error: any) {
      logger.error('Failed to retrieve user tasks', error, { pagination, statusFilter });
      throw error;
    } finally {
      endTimer();
    }
  }

  async updateTask(
    taskId: string,
    request: UpdateTaskRequest,
    userContext: UserContext,
    requestId?: string
  ): Promise<TaskModel> {
    const logger = this.logger.withContext({
      operation: 'updateTask',
      userId: userContext.userId,
      taskId,
      requestId,
    });

    const endTimer = logger.startTimer('updateTask');

    try {
      logger.info('Updating task', { 
        updates: {
          title: request.title ? '[UPDATED]' : undefined,
          description: request.description !== undefined ? '[UPDATED]' : undefined,
          status: request.status,
        }
      });

      // Validate inputs
      validateTaskId(taskId);
      const validatedRequest = validateUpdateTask(request);

      // Get existing task
      const existingTask = await this.taskRepository.findById(userContext.userId, taskId);
      if (!existingTask) {
        logger.warn('Task not found for update');
        throw new NotFoundError('Task', taskId);
      }

      // Verify ownership
      if (!existingTask.belongsToUser(userContext.userId)) {
        logger.warn('User attempted to update task they do not own', {
          taskOwner: existingTask.userId,
        });
        throw new ForbiddenError('You do not have permission to update this task');
      }

      // Validate status transition if status is being updated
      if (validatedRequest.status && validatedRequest.status !== existingTask.status) {
        if (!validateStatusTransition(existingTask.status, validatedRequest.status)) {
          logger.warn('Invalid status transition attempted', {
            currentStatus: existingTask.status,
            targetStatus: validatedRequest.status,
          });
          throw new ValidationError(
            `Invalid status transition from '${existingTask.status}' to '${validatedRequest.status}'`,
            'status'
          );
        }
      }

      // Apply updates
      existingTask.update(validatedRequest);

      // Save to repository
      const updatedTask = await this.taskRepository.update(existingTask);

      logger.info('Task updated successfully', {
        title: updatedTask.title,
        status: updatedTask.status,
        updatedAt: updatedTask.updatedAt,
      });

      return updatedTask;
    } catch (error) {
      logger.error('Failed to update task', error, { request });
      throw error;
    } finally {
      endTimer();
    }
  }

  async updateTaskStatus(
    taskId: string,
    newStatus: TaskStatus,
    userContext: UserContext,
    requestId?: string
  ): Promise<TaskModel> {
    const logger = this.logger.withContext({
      operation: 'updateTaskStatus',
      userId: userContext.userId,
      taskId,
      requestId,
    });

    const endTimer = logger.startTimer('updateTaskStatus');

    try {
      logger.info('Updating task status', { newStatus });

      // Validate inputs
      validateTaskId(taskId);
      validateUpdateStatus({ status: newStatus });

      // Get existing task
      const existingTask = await this.taskRepository.findById(userContext.userId, taskId);
      if (!existingTask) {
        logger.warn('Task not found for status update');
        throw new NotFoundError('Task', taskId);
      }

      // Verify ownership
      if (!existingTask.belongsToUser(userContext.userId)) {
        logger.warn('User attempted to update status of task they do not own', {
          taskOwner: existingTask.userId,
        });
        throw new ForbiddenError('You do not have permission to update this task');
      }

      // Check if status is actually changing
      if (existingTask.status === newStatus) {
        logger.info('Task status unchanged', { currentStatus: existingTask.status });
        return existingTask;
      }

      // Validate status transition
      if (!validateStatusTransition(existingTask.status, newStatus)) {
        logger.warn('Invalid status transition attempted', {
          currentStatus: existingTask.status,
          targetStatus: newStatus,
        });
        throw new ValidationError(
          `Invalid status transition from '${existingTask.status}' to '${newStatus}'`,
          'status'
        );
      }

      // Update status
      existingTask.updateStatus(newStatus);

      // Save to repository
      const updatedTask = await this.taskRepository.update(existingTask);

      logger.info('Task status updated successfully', {
        previousStatus: existingTask.status,
        newStatus: updatedTask.status,
        updatedAt: updatedTask.updatedAt,
      });

      return updatedTask;
    } catch (error) {
      logger.error('Failed to update task status', error, { newStatus });
      throw error;
    } finally {
      endTimer();
    }
  }

  async deleteTask(
    taskId: string,
    userContext: UserContext,
    requestId?: string
  ): Promise<void> {
    const logger = this.logger.withContext({
      operation: 'deleteTask',
      userId: userContext.userId,
      taskId,
      requestId,
    });

    const endTimer = logger.startTimer('deleteTask');

    try {
      logger.info('Deleting task');

      // Validate task ID format
      validateTaskId(taskId);

      // Get existing task to verify ownership
      const existingTask = await this.taskRepository.findById(userContext.userId, taskId);
      if (!existingTask) {
        logger.warn('Task not found for deletion');
        throw new NotFoundError('Task', taskId);
      }

      // Verify ownership
      if (!existingTask.belongsToUser(userContext.userId)) {
        logger.warn('User attempted to delete task they do not own', {
          taskOwner: existingTask.userId,
        });
        throw new ForbiddenError('You do not have permission to delete this task');
      }

      // Check if task is in a state that allows deletion
      // For example, you might want to prevent deletion of completed tasks
      // This is a business rule that can be customized
      if (existingTask.isCompleted()) {
        logger.info('Deleting completed task', { 
          title: existingTask.title,
          completedAt: existingTask.updatedAt,
        });
      }

      // Delete from repository
      await this.taskRepository.delete(userContext.userId, taskId);

      logger.info('Task deleted successfully', {
        title: existingTask.title,
        status: existingTask.status,
      });
    } catch (error) {
      logger.error('Failed to delete task', error);
      throw error;
    } finally {
      endTimer();
    }
  }

  async getTasksByStatus(
    status: TaskStatus,
    pagination?: PaginationParams,
    requestId?: string
  ): Promise<TaskQueryResult> {
    const logger = this.logger.withContext({
      operation: 'getTasksByStatus',
      requestId,
    });

    const endTimer = logger.startTimer('getTasksByStatus');

    try {
      logger.info('Retrieving tasks by status', { status, pagination });

      // This is typically an admin operation
      const result = await this.taskRepository.findByStatus(status, pagination);

      logger.info('Tasks retrieved by status successfully', {
        status,
        count: result.count,
        hasNextPage: !!result.nextToken,
      });

      return result;
    } catch (error) {
      logger.error('Failed to retrieve tasks by status', error, { status, pagination });
      throw error;
    } finally {
      endTimer();
    }
  }

  async taskExists(
    taskId: string,
    userContext: UserContext,
    requestId?: string
  ): Promise<boolean> {
    const logger = this.logger.withContext({
      operation: 'taskExists',
      userId: userContext.userId,
      taskId,
      requestId,
    });

    try {
      logger.debug('Checking if task exists');

      validateTaskId(taskId);
      const exists = await this.taskRepository.exists(userContext.userId, taskId);

      logger.debug('Task existence check completed', { exists });
      return exists;
    } catch (error) {
      logger.error('Failed to check task existence', error);
      throw error;
    }
  }

  // Bulk operations for efficiency
  async createMultipleTasks(
    requests: CreateTaskRequest[],
    userContext: UserContext,
    requestId?: string
  ): Promise<TaskModel[]> {
    const logger = this.logger.withContext({
      operation: 'createMultipleTasks',
      userId: userContext.userId,
      requestId,
    });

    const endTimer = logger.startTimer('createMultipleTasks');

    try {
      logger.info('Creating multiple tasks', { count: requests.length });

      if (requests.length === 0) {
        return [];
      }

      if (requests.length > 50) {
        throw new ValidationError('Cannot create more than 50 tasks at once', 'requests');
      }

      // Validate all requests first
      const validatedRequests = requests.map(request => validateCreateTask(request));

      // Create task models
      const tasks = validatedRequests.map(request => 
        TaskModel.create(userContext.userId, request)
      );

      // Use batch create if available
      const createdTasks = await this.taskRepository.batchCreate(tasks);

      logger.info('Multiple tasks created successfully', {
        requested: requests.length,
        created: createdTasks.length,
      });

      return createdTasks;
    } catch (error) {
      logger.error('Failed to create multiple tasks', error, { count: requests.length });
      throw error;
    } finally {
      endTimer();
    }
  }

  // Health check for the service
  async healthCheck(): Promise<{ healthy: boolean; details: any }> {
    const logger = this.logger.withContext({ operation: 'healthCheck' });

    try {
      logger.debug('Performing health check');

      const repositoryHealthy = await this.taskRepository.healthCheck();

      const result = {
        healthy: repositoryHealthy,
        details: {
          repository: repositoryHealthy ? 'healthy' : 'unhealthy',
          timestamp: new Date().toISOString(),
        },
      };

      logger.info('Health check completed', result);
      return result;
    } catch (error: any) {
      logger.error('Health check failed', error);
      return {
        healthy: false,
        details: {
          repository: 'error',
          error: error.message,
          timestamp: new Date().toISOString(),
        },
      };
    }
  }
}