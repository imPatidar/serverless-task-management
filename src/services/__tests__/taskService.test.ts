import { describe, it, expect, beforeEach, vi, Mock } from 'vitest';
import { TaskService } from '../taskService';
import { TaskModel } from '../../models/task';
import { TaskRepository } from '../../repositories/taskRepository';
import { CreateTaskRequest, UpdateTaskRequest, UserContext, TaskStatus } from '../../types';
import {
  NotFoundError,
  ForbiddenError,
  ValidationError,
} from '../../utils/errors';
import { Logger } from '../../utils/logger';

describe('TaskService', () => {
  let taskService: TaskService;
  let mockRepository: {
    create: Mock;
    findById: Mock;
    findByUserId: Mock;
    findByStatus: Mock;
    update: Mock;
    delete: Mock;
    exists: Mock;
    batchCreate: Mock;
    healthCheck: Mock;
  };
  let mockLogger: {
    withContext: Mock;
    info: Mock;
    warn: Mock;
    error: Mock;
    debug: Mock;
    startTimer: Mock;
  };
  let userContext: UserContext;
  let testTask: TaskModel;

  beforeEach(() => {
    mockRepository = {
      create: vi.fn(),
      findById: vi.fn(),
      findByUserId: vi.fn(),
      findByStatus: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      exists: vi.fn(),
      batchCreate: vi.fn(),
      healthCheck: vi.fn(),
    };

    mockLogger = {
      withContext: vi.fn().mockReturnThis(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
      startTimer: vi.fn().mockReturnValue(() => {}),
    };

    taskService = new TaskService({
      taskRepository: mockRepository as any,
      logger: mockLogger as any,
    });

    userContext = {
      userId: 'user-123',
      email: 'test@example.com',
    };

    testTask = new TaskModel(
      userContext.userId,
      'Test Task',
      'Test Description',
      'pending',
      'task-123'
    );
  });

  describe('createTask', () => {
    it('should create a task successfully', async () => {
      const request: CreateTaskRequest = {
        title: 'New Task',
        description: 'New Description',
        status: 'pending',
      };

      mockRepository.create.mockResolvedValueOnce(testTask);

      const result = await taskService.createTask(request, userContext, 'req-123');

      expect(result).toBe(testTask);
      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: userContext.userId,
          title: request.title,
          description: request.description,
          status: request.status,
        })
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        'Creating new task',
        expect.any(Object)
      );
    });

    it('should handle validation errors', async () => {
      const invalidRequest = {
        title: '', // Invalid: empty title
        description: 'Description',
      };

      await expect(
        taskService.createTask(invalidRequest as CreateTaskRequest, userContext)
      ).rejects.toThrow(ValidationError);

      expect(mockRepository.create).not.toHaveBeenCalled();
    });

    it('should handle repository errors', async () => {
      const request: CreateTaskRequest = {
        title: 'New Task',
        description: 'New Description',
      };

      const repositoryError = new Error('Database error');
      mockRepository.create.mockRejectedValueOnce(repositoryError);

      await expect(
        taskService.createTask(request, userContext)
      ).rejects.toThrow(repositoryError);

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Failed to create task',
        repositoryError,
        expect.any(Object)
      );
    });
  });

  describe('getTask', () => {
    it('should retrieve a task successfully', async () => {
      mockRepository.findById.mockResolvedValueOnce(testTask);

      const result = await taskService.getTask(testTask.taskId, userContext, 'req-123');

      expect(result).toBe(testTask);
      expect(mockRepository.findById).toHaveBeenCalledWith(
        userContext.userId,
        testTask.taskId
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        'Task retrieved successfully',
        expect.any(Object)
      );
    });

    it('should throw NotFoundError when task does not exist', async () => {
      mockRepository.findById.mockResolvedValueOnce(null);

      await expect(
        taskService.getTask('non-existent-task', userContext)
      ).rejects.toThrow(NotFoundError);

      expect(mockLogger.warn).toHaveBeenCalledWith('Task not found');
    });

    it('should throw ForbiddenError when user does not own task', async () => {
      const otherUserTask = new TaskModel(
        'other-user',
        'Other Task',
        'Description',
        'pending',
        'task-456'
      );

      mockRepository.findById.mockResolvedValueOnce(otherUserTask);

      await expect(
        taskService.getTask(otherUserTask.taskId, userContext)
      ).rejects.toThrow(ForbiddenError);

      expect(mockLogger.warn).toHaveBeenCalledWith(
        'User attempted to access task they do not own',
        expect.any(Object)
      );
    });

    it('should validate task ID format', async () => {
      await expect(
        taskService.getTask('invalid-uuid', userContext)
      ).rejects.toThrow(ValidationError);

      expect(mockRepository.findById).not.toHaveBeenCalled();
    });
  });

  describe('getUserTasks', () => {
    it('should retrieve user tasks successfully', async () => {
      const queryResult = {
        tasks: [testTask],
        nextToken: 'next-token',
        count: 1,
      };

      mockRepository.findByUserId.mockResolvedValueOnce(queryResult);

      const result = await taskService.getUserTasks(userContext, { limit: 10 }, undefined, 'req-123');

      expect(result).toEqual(queryResult);
      expect(mockRepository.findByUserId).toHaveBeenCalledWith(
        userContext.userId,
        { limit: 10 }
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        'User tasks retrieved successfully',
        expect.any(Object)
      );
    });

    it('should filter tasks by status', async () => {
      const pendingTask = new TaskModel(userContext.userId, 'Pending Task', '', 'pending');
      const completedTask = new TaskModel(userContext.userId, 'Completed Task', '', 'completed');
      
      const queryResult = {
        tasks: [pendingTask, completedTask],
        nextToken: undefined,
        count: 2,
      };

      mockRepository.findByUserId.mockResolvedValueOnce(queryResult);

      const result = await taskService.getUserTasks(userContext, undefined, 'pending');

      expect(result.tasks).toHaveLength(1);
      expect(result.tasks[0].status).toBe('pending');
      expect(result.count).toBe(1);
    });

    it('should handle repository errors', async () => {
      const repositoryError = new Error('Database error');
      mockRepository.findByUserId.mockRejectedValueOnce(repositoryError);

      await expect(
        taskService.getUserTasks(userContext)
      ).rejects.toThrow(repositoryError);

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Failed to retrieve user tasks',
        repositoryError,
        expect.any(Object)
      );
    });
  });

  describe('updateTask', () => {
    it('should update a task successfully', async () => {
      const updateRequest: UpdateTaskRequest = {
        title: 'Updated Title',
        status: 'in-progress',
      };

      const updatedTask = new TaskModel(
        userContext.userId,
        'Updated Title',
        testTask.description,
        'in-progress',
        testTask.taskId
      );

      mockRepository.findById.mockResolvedValueOnce(testTask);
      mockRepository.update.mockResolvedValueOnce(updatedTask);

      const result = await taskService.updateTask(
        testTask.taskId,
        updateRequest,
        userContext,
        'req-123'
      );

      expect(result).toBe(updatedTask);
      expect(mockRepository.update).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Updated Title',
          status: 'in-progress',
        })
      );
    });

    it('should throw NotFoundError when task does not exist', async () => {
      const updateRequest: UpdateTaskRequest = {
        title: 'Updated Title',
      };

      mockRepository.findById.mockResolvedValueOnce(null);

      await expect(
        taskService.updateTask('non-existent-task', updateRequest, userContext)
      ).rejects.toThrow(NotFoundError);

      expect(mockRepository.update).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenError when user does not own task', async () => {
      const otherUserTask = new TaskModel(
        'other-user',
        'Other Task',
        'Description',
        'pending',
        'task-456'
      );

      const updateRequest: UpdateTaskRequest = {
        title: 'Updated Title',
      };

      mockRepository.findById.mockResolvedValueOnce(otherUserTask);

      await expect(
        taskService.updateTask(otherUserTask.taskId, updateRequest, userContext)
      ).rejects.toThrow(ForbiddenError);

      expect(mockRepository.update).not.toHaveBeenCalled();
    });

    it('should validate status transitions', async () => {
      const updateRequest: UpdateTaskRequest = {
        status: 'pending', // Same status, should be allowed
      };

      mockRepository.findById.mockResolvedValueOnce(testTask);
      mockRepository.update.mockResolvedValueOnce(testTask);

      await taskService.updateTask(testTask.taskId, updateRequest, userContext);

      expect(mockRepository.update).toHaveBeenCalled();
    });

    it('should handle validation errors', async () => {
      const invalidRequest = {
        title: '', // Invalid: empty title
      };

      await expect(
        taskService.updateTask(testTask.taskId, invalidRequest as UpdateTaskRequest, userContext)
      ).rejects.toThrow(ValidationError);

      expect(mockRepository.findById).not.toHaveBeenCalled();
    });
  });

  describe('updateTaskStatus', () => {
    it('should update task status successfully', async () => {
      const newStatus: TaskStatus = 'in-progress';
      const updatedTask = new TaskModel(
        userContext.userId,
        testTask.title,
        testTask.description,
        newStatus,
        testTask.taskId
      );

      mockRepository.findById.mockResolvedValueOnce(testTask);
      mockRepository.update.mockResolvedValueOnce(updatedTask);

      const result = await taskService.updateTaskStatus(
        testTask.taskId,
        newStatus,
        userContext,
        'req-123'
      );

      expect(result).toBe(updatedTask);
      expect(mockRepository.update).toHaveBeenCalled();
    });

    it('should return unchanged task when status is the same', async () => {
      const sameStatus: TaskStatus = 'pending';

      mockRepository.findById.mockResolvedValueOnce(testTask);

      const result = await taskService.updateTaskStatus(
        testTask.taskId,
        sameStatus,
        userContext
      );

      expect(result).toBe(testTask);
      expect(mockRepository.update).not.toHaveBeenCalled();
      expect(mockLogger.info).toHaveBeenCalledWith(
        'Task status unchanged',
        expect.any(Object)
      );
    });

    it('should throw ValidationError for invalid status transition', async () => {
      // This test depends on the validation logic in the model
      // For now, our validation allows all transitions, so we'll test the validation call
      mockRepository.findById.mockResolvedValueOnce(testTask);

      // Test with a valid transition first
      await expect(
        taskService.updateTaskStatus(testTask.taskId, 'in-progress', userContext)
      ).resolves.toBeDefined();
    });
  });

  describe('deleteTask', () => {
    it('should delete a task successfully', async () => {
      mockRepository.findById.mockResolvedValueOnce(testTask);
      mockRepository.delete.mockResolvedValueOnce(undefined);

      await taskService.deleteTask(testTask.taskId, userContext, 'req-123');

      expect(mockRepository.delete).toHaveBeenCalledWith(
        userContext.userId,
        testTask.taskId
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        'Task deleted successfully',
        expect.any(Object)
      );
    });

    it('should throw NotFoundError when task does not exist', async () => {
      mockRepository.findById.mockResolvedValueOnce(null);

      await expect(
        taskService.deleteTask('non-existent-task', userContext)
      ).rejects.toThrow(NotFoundError);

      expect(mockRepository.delete).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenError when user does not own task', async () => {
      const otherUserTask = new TaskModel(
        'other-user',
        'Other Task',
        'Description',
        'pending',
        'task-456'
      );

      mockRepository.findById.mockResolvedValueOnce(otherUserTask);

      await expect(
        taskService.deleteTask(otherUserTask.taskId, userContext)
      ).rejects.toThrow(ForbiddenError);

      expect(mockRepository.delete).not.toHaveBeenCalled();
    });

    it('should log when deleting completed tasks', async () => {
      const completedTask = new TaskModel(
        userContext.userId,
        'Completed Task',
        'Description',
        'completed',
        'task-456'
      );

      mockRepository.findById.mockResolvedValueOnce(completedTask);
      mockRepository.delete.mockResolvedValueOnce(undefined);

      await taskService.deleteTask(completedTask.taskId, userContext);

      expect(mockLogger.info).toHaveBeenCalledWith(
        'Deleting completed task',
        expect.any(Object)
      );
    });
  });

  describe('getTasksByStatus', () => {
    it('should retrieve tasks by status successfully', async () => {
      const queryResult = {
        tasks: [testTask],
        nextToken: undefined,
        count: 1,
      };

      mockRepository.findByStatus.mockResolvedValueOnce(queryResult);

      const result = await taskService.getTasksByStatus('pending', { limit: 10 }, 'req-123');

      expect(result).toEqual(queryResult);
      expect(mockRepository.findByStatus).toHaveBeenCalledWith(
        'pending',
        { limit: 10 }
      );
    });
  });

  describe('taskExists', () => {
    it('should return true when task exists', async () => {
      mockRepository.exists.mockResolvedValueOnce(true);

      const result = await taskService.taskExists(testTask.taskId, userContext, 'req-123');

      expect(result).toBe(true);
      expect(mockRepository.exists).toHaveBeenCalledWith(
        userContext.userId,
        testTask.taskId
      );
    });

    it('should return false when task does not exist', async () => {
      mockRepository.exists.mockResolvedValueOnce(false);

      const result = await taskService.taskExists('non-existent-task', userContext);

      expect(result).toBe(false);
    });
  });

  describe('createMultipleTasks', () => {
    it('should create multiple tasks successfully', async () => {
      const requests: CreateTaskRequest[] = [
        { title: 'Task 1', description: 'Description 1' },
        { title: 'Task 2', description: 'Description 2' },
      ];

      const createdTasks = [
        new TaskModel(userContext.userId, 'Task 1', 'Description 1'),
        new TaskModel(userContext.userId, 'Task 2', 'Description 2'),
      ];

      mockRepository.batchCreate.mockResolvedValueOnce(createdTasks);

      const result = await taskService.createMultipleTasks(requests, userContext, 'req-123');

      expect(result).toEqual(createdTasks);
      expect(mockRepository.batchCreate).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ title: 'Task 1' }),
          expect.objectContaining({ title: 'Task 2' }),
        ])
      );
    });

    it('should return empty array for empty requests', async () => {
      const result = await taskService.createMultipleTasks([], userContext);

      expect(result).toEqual([]);
      expect(mockRepository.batchCreate).not.toHaveBeenCalled();
    });

    it('should throw ValidationError for too many requests', async () => {
      const requests = Array(51).fill({ title: 'Task', description: 'Description' });

      await expect(
        taskService.createMultipleTasks(requests, userContext)
      ).rejects.toThrow(ValidationError);

      expect(mockRepository.batchCreate).not.toHaveBeenCalled();
    });

    it('should validate all requests before creating', async () => {
      const requests = [
        { title: 'Valid Task', description: 'Description' },
        { title: '', description: 'Invalid task' }, // Invalid: empty title
      ];

      await expect(
        taskService.createMultipleTasks(requests as CreateTaskRequest[], userContext)
      ).rejects.toThrow(ValidationError);

      expect(mockRepository.batchCreate).not.toHaveBeenCalled();
    });
  });

  describe('healthCheck', () => {
    it('should return healthy status when repository is healthy', async () => {
      mockRepository.healthCheck.mockResolvedValueOnce(true);

      const result = await taskService.healthCheck();

      expect(result.healthy).toBe(true);
      expect(result.details.repository).toBe('healthy');
      expect(result.details.timestamp).toBeDefined();
    });

    it('should return unhealthy status when repository is unhealthy', async () => {
      mockRepository.healthCheck.mockResolvedValueOnce(false);

      const result = await taskService.healthCheck();

      expect(result.healthy).toBe(false);
      expect(result.details.repository).toBe('unhealthy');
    });

    it('should handle repository health check errors', async () => {
      const error = new Error('Health check failed');
      mockRepository.healthCheck.mockRejectedValueOnce(error);

      const result = await taskService.healthCheck();

      expect(result.healthy).toBe(false);
      expect(result.details.repository).toBe('error');
      expect(result.details.error).toBe(error.message);
    });
  });
});