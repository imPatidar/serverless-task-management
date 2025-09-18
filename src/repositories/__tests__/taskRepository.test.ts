import { describe, it, expect, beforeEach, vi, Mock } from 'vitest';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import { DynamoDBTaskRepository } from '../taskRepository';
import { TaskModel } from '../../models/task';
import { TaskStatus } from '../../types';
import { NotFoundError, ConflictError } from '../../utils/errors';

// Mock the DynamoDB client
vi.mock('@aws-sdk/client-dynamodb');

describe('DynamoDBTaskRepository', () => {
  let repository: DynamoDBTaskRepository;
  let mockClient: {
    send: Mock;
  };
  let testTask: TaskModel;
  let userId: string;

  beforeEach(() => {
    mockClient = {
      send: vi.fn(),
    };
    
    repository = new DynamoDBTaskRepository(mockClient as any);
    userId = 'test-user-123';
    testTask = new TaskModel(
      userId,
      'Test Task',
      'Test Description',
      'pending',
      'task-123',
      '2023-01-01T00:00:00.000Z',
      '2023-01-01T00:00:00.000Z'
    );
  });

  describe('create', () => {
    it('should create a new task successfully', async () => {
      mockClient.send.mockResolvedValueOnce({});

      const result = await repository.create(testTask);

      expect(result).toBe(testTask);
      expect(mockClient.send).toHaveBeenCalledWith(
        expect.objectContaining({
          input: expect.objectContaining({
            TableName: expect.any(String),
            Item: marshall(testTask.toDynamoItem()),
            ConditionExpression: 'attribute_not_exists(userId) AND attribute_not_exists(taskId)',
          }),
        })
      );
    });

    it('should throw ConflictError when task already exists', async () => {
      const error = new Error('ConditionalCheckFailedException');
      error.name = 'ConditionalCheckFailedException';
      mockClient.send.mockRejectedValueOnce(error);

      await expect(repository.create(testTask)).rejects.toThrow(ConflictError);
    });

    it('should handle DynamoDB errors', async () => {
      const error = new Error('ValidationException');
      error.name = 'ValidationException';
      mockClient.send.mockRejectedValueOnce(error);

      await expect(repository.create(testTask)).rejects.toThrow();
    });
  });

  describe('findById', () => {
    it('should find task by ID successfully', async () => {
      const dynamoItem = testTask.toDynamoItem();
      mockClient.send.mockResolvedValueOnce({
        Item: marshall(dynamoItem),
      });

      const result = await repository.findById(userId, testTask.taskId);

      expect(result).toBeInstanceOf(TaskModel);
      expect(result?.taskId).toBe(testTask.taskId);
      expect(result?.userId).toBe(userId);
      expect(mockClient.send).toHaveBeenCalledWith(
        expect.objectContaining({
          input: expect.objectContaining({
            TableName: expect.any(String),
            Key: marshall({
              userId,
              taskId: testTask.taskId,
            }),
          }),
        })
      );
    });

    it('should return null when task not found', async () => {
      mockClient.send.mockResolvedValueOnce({});

      const result = await repository.findById(userId, 'non-existent-task');

      expect(result).toBeNull();
    });

    it('should handle DynamoDB errors', async () => {
      const error = new Error('ResourceNotFoundException');
      error.name = 'ResourceNotFoundException';
      mockClient.send.mockRejectedValueOnce(error);

      await expect(repository.findById(userId, testTask.taskId)).rejects.toThrow(NotFoundError);
    });
  });

  describe('findByUserId', () => {
    it('should find tasks by user ID with default pagination', async () => {
      const dynamoItem = testTask.toDynamoItem();
      mockClient.send.mockResolvedValueOnce({
        Items: [marshall(dynamoItem)],
        Count: 1,
      });

      const result = await repository.findByUserId(userId);

      expect(result.tasks).toHaveLength(1);
      expect(result.tasks[0]).toBeInstanceOf(TaskModel);
      expect(result.count).toBe(1);
      expect(result.nextToken).toBeUndefined();
      expect(mockClient.send).toHaveBeenCalledWith(
        expect.objectContaining({
          input: expect.objectContaining({
            TableName: expect.any(String),
            KeyConditionExpression: 'userId = :userId',
            Limit: 20, // Default page size
            ScanIndexForward: false,
          }),
        })
      );
    });

    it('should handle pagination parameters', async () => {
      const nextToken = Buffer.from(JSON.stringify({ userId, taskId: 'last-task' })).toString('base64');
      const pagination = { limit: 10, nextToken };

      mockClient.send.mockResolvedValueOnce({
        Items: [],
        Count: 0,
      });

      await repository.findByUserId(userId, pagination);

      expect(mockClient.send).toHaveBeenCalledWith(
        expect.objectContaining({
          input: expect.objectContaining({
            Limit: 10,
            ExclusiveStartKey: { userId, taskId: 'last-task' },
          }),
        })
      );
    });

    it('should return next token when more items available', async () => {
      const dynamoItem = testTask.toDynamoItem();
      const lastEvaluatedKey = { userId, taskId: 'last-task' };
      
      mockClient.send.mockResolvedValueOnce({
        Items: [marshall(dynamoItem)],
        Count: 1,
        LastEvaluatedKey: lastEvaluatedKey,
      });

      const result = await repository.findByUserId(userId);

      expect(result.nextToken).toBeDefined();
      expect(result.nextToken).toBe(
        Buffer.from(JSON.stringify(lastEvaluatedKey)).toString('base64')
      );
    });
  });

  describe('findByStatus', () => {
    it('should find tasks by status', async () => {
      const dynamoItem = testTask.toDynamoItem();
      mockClient.send.mockResolvedValueOnce({
        Items: [marshall(dynamoItem)],
        Count: 1,
      });

      const result = await repository.findByStatus('pending');

      expect(result.tasks).toHaveLength(1);
      expect(result.tasks[0].status).toBe('pending');
      expect(mockClient.send).toHaveBeenCalledWith(
        expect.objectContaining({
          input: expect.objectContaining({
            IndexName: 'GSI1',
            KeyConditionExpression: 'GSI1PK = :status',
            ExpressionAttributeValues: marshall({
              ':status': 'pending',
            }),
          }),
        })
      );
    });
  });

  describe('update', () => {
    it('should update task successfully', async () => {
      const updatedTask = new TaskModel(
        userId,
        'Updated Task',
        'Updated Description',
        'in-progress',
        testTask.taskId,
        testTask.createdAt,
        new Date().toISOString()
      );

      // Mock findById to return existing task
      mockClient.send
        .mockResolvedValueOnce({
          Item: marshall(testTask.toDynamoItem()),
        })
        // Mock update operation
        .mockResolvedValueOnce({
          Attributes: marshall(updatedTask.toDynamoItem()),
        });

      const result = await repository.update(updatedTask);

      expect(result).toBeInstanceOf(TaskModel);
      expect(result.title).toBe('Updated Task');
      expect(result.status).toBe('in-progress');
    });

    it('should throw NotFoundError when task does not exist', async () => {
      // Mock findById to return null
      mockClient.send.mockResolvedValueOnce({});

      await expect(repository.update(testTask)).rejects.toThrow(NotFoundError);
    });

    it('should handle conditional check failures', async () => {
      // Mock findById to return existing task
      mockClient.send.mockResolvedValueOnce({
        Item: marshall(testTask.toDynamoItem()),
      });

      // Mock update to fail with conditional check
      const error = new Error('ConditionalCheckFailedException');
      error.name = 'ConditionalCheckFailedException';
      mockClient.send.mockRejectedValueOnce(error);

      await expect(repository.update(testTask)).rejects.toThrow(ConflictError);
    });
  });

  describe('delete', () => {
    it('should delete task successfully', async () => {
      // Mock findById to return existing task
      mockClient.send
        .mockResolvedValueOnce({
          Item: marshall(testTask.toDynamoItem()),
        })
        // Mock delete operation
        .mockResolvedValueOnce({});

      await repository.delete(userId, testTask.taskId);

      expect(mockClient.send).toHaveBeenCalledTimes(2);
      expect(mockClient.send).toHaveBeenLastCalledWith(
        expect.objectContaining({
          input: expect.objectContaining({
            TableName: expect.any(String),
            Key: marshall({
              userId,
              taskId: testTask.taskId,
            }),
            ConditionExpression: 'attribute_exists(userId) AND attribute_exists(taskId)',
          }),
        })
      );
    });

    it('should throw NotFoundError when task does not exist', async () => {
      // Mock findById to return null
      mockClient.send.mockResolvedValueOnce({});

      await expect(repository.delete(userId, testTask.taskId)).rejects.toThrow(NotFoundError);
    });
  });

  describe('exists', () => {
    it('should return true when task exists', async () => {
      mockClient.send.mockResolvedValueOnce({
        Item: marshall(testTask.toDynamoItem()),
      });

      const result = await repository.exists(userId, testTask.taskId);

      expect(result).toBe(true);
    });

    it('should return false when task does not exist', async () => {
      mockClient.send.mockResolvedValueOnce({});

      const result = await repository.exists(userId, 'non-existent-task');

      expect(result).toBe(false);
    });

    it('should return false when NotFoundError is thrown', async () => {
      const error = new NotFoundError('Task');
      mockClient.send.mockRejectedValueOnce(error);

      const result = await repository.exists(userId, testTask.taskId);

      expect(result).toBe(false);
    });
  });

  describe('batchCreate', () => {
    it('should create multiple tasks', async () => {
      const tasks = [
        testTask,
        new TaskModel(userId, 'Task 2', 'Description 2'),
      ];

      mockClient.send.mockResolvedValue({});

      const result = await repository.batchCreate(tasks);

      expect(result).toHaveLength(2);
      expect(mockClient.send).toHaveBeenCalledTimes(2);
    });

    it('should continue creating tasks even if some fail', async () => {
      const tasks = [
        testTask,
        new TaskModel(userId, 'Task 2', 'Description 2'),
      ];

      mockClient.send
        .mockRejectedValueOnce(new Error('First task failed'))
        .mockResolvedValueOnce({});

      const result = await repository.batchCreate(tasks);

      expect(result).toHaveLength(1);
      expect(result[0].title).toBe('Task 2');
    });
  });

  describe('healthCheck', () => {
    it('should return true when DynamoDB is healthy', async () => {
      mockClient.send.mockResolvedValueOnce({
        Items: [],
        Count: 0,
      });

      const result = await repository.healthCheck();

      expect(result).toBe(true);
    });

    it('should return false when DynamoDB is unhealthy', async () => {
      mockClient.send.mockRejectedValueOnce(new Error('Connection failed'));

      const result = await repository.healthCheck();

      expect(result).toBe(false);
    });
  });
});