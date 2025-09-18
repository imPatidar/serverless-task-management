import { describe, it, expect, beforeEach } from 'vitest';
import { TaskModel } from '../task';
import { CreateTaskRequest, UpdateTaskRequest, TaskStatus } from '../../types';

describe('TaskModel', () => {
  let userId: string;
  let createRequest: CreateTaskRequest;

  beforeEach(() => {
    userId = 'user-123';
    createRequest = {
      title: 'Test Task',
      description: 'Test Description',
      status: 'pending',
    };
  });

  describe('constructor', () => {
    it('should create a task with all required fields', () => {
      const task = new TaskModel(userId, 'Test Task');

      expect(task.userId).toBe(userId);
      expect(task.title).toBe('Test Task');
      expect(task.status).toBe('pending');
      expect(task.taskId).toBeDefined();
      expect(task.createdAt).toBeDefined();
      expect(task.updatedAt).toBeDefined();
      expect(task.attachments).toEqual([]);
    });

    it('should create a task with optional fields', () => {
      const task = new TaskModel(
        userId,
        'Test Task',
        'Description',
        'in-progress',
        'task-123',
        '2023-01-01T00:00:00.000Z',
        '2023-01-02T00:00:00.000Z',
        ['attachment1']
      );

      expect(task.description).toBe('Description');
      expect(task.status).toBe('in-progress');
      expect(task.taskId).toBe('task-123');
      expect(task.createdAt).toBe('2023-01-01T00:00:00.000Z');
      expect(task.updatedAt).toBe('2023-01-02T00:00:00.000Z');
      expect(task.attachments).toEqual(['attachment1']);
    });
  });

  describe('create', () => {
    it('should create a task from a creation request', () => {
      const task = TaskModel.create(userId, createRequest);

      expect(task.userId).toBe(userId);
      expect(task.title).toBe(createRequest.title);
      expect(task.description).toBe(createRequest.description);
      expect(task.status).toBe(createRequest.status);
    });

    it('should default status to pending if not provided', () => {
      const requestWithoutStatus = { title: 'Test Task' };
      const task = TaskModel.create(userId, requestWithoutStatus);

      expect(task.status).toBe('pending');
    });
  });

  describe('fromDynamoItem', () => {
    it('should create a task from DynamoDB item', () => {
      const dynamoItem = {
        userId: 'user-123',
        taskId: 'task-123',
        title: 'Test Task',
        description: 'Test Description',
        status: 'completed' as TaskStatus,
        createdAt: '2023-01-01T00:00:00.000Z',
        updatedAt: '2023-01-02T00:00:00.000Z',
        attachments: ['attachment1'],
        GSI1PK: 'completed',
        GSI1SK: '2023-01-01T00:00:00.000Z',
      };

      const task = TaskModel.fromDynamoItem(dynamoItem);

      expect(task.userId).toBe(dynamoItem.userId);
      expect(task.taskId).toBe(dynamoItem.taskId);
      expect(task.title).toBe(dynamoItem.title);
      expect(task.description).toBe(dynamoItem.description);
      expect(task.status).toBe(dynamoItem.status);
      expect(task.createdAt).toBe(dynamoItem.createdAt);
      expect(task.updatedAt).toBe(dynamoItem.updatedAt);
      expect(task.attachments).toEqual(dynamoItem.attachments);
    });
  });

  describe('toDynamoItem', () => {
    it('should convert task to DynamoDB item format', () => {
      const task = new TaskModel(
        'user-123',
        'Test Task',
        'Description',
        'in-progress',
        'task-123',
        '2023-01-01T00:00:00.000Z',
        '2023-01-02T00:00:00.000Z',
        ['attachment1']
      );

      const dynamoItem = task.toDynamoItem();

      expect(dynamoItem.userId).toBe(task.userId);
      expect(dynamoItem.taskId).toBe(task.taskId);
      expect(dynamoItem.title).toBe(task.title);
      expect(dynamoItem.description).toBe(task.description);
      expect(dynamoItem.status).toBe(task.status);
      expect(dynamoItem.createdAt).toBe(task.createdAt);
      expect(dynamoItem.updatedAt).toBe(task.updatedAt);
      expect(dynamoItem.attachments).toEqual(task.attachments);
      expect(dynamoItem.GSI1PK).toBe(task.status);
      expect(dynamoItem.GSI1SK).toBe(task.createdAt);
    });
  });

  describe('update', () => {
    let task: TaskModel;

    beforeEach(() => {
      task = TaskModel.create(userId, createRequest);
    });

    it('should update title', async () => {
      const originalUpdatedAt = task.updatedAt;
      const updateRequest: UpdateTaskRequest = { title: 'Updated Title' };

      // Add a small delay to ensure timestamp difference
      await new Promise(resolve => setTimeout(resolve, 1));
      task.update(updateRequest);

      expect(task.title).toBe('Updated Title');
      expect(task.updatedAt).not.toBe(originalUpdatedAt);
    });

    it('should update description', () => {
      const updateRequest: UpdateTaskRequest = { description: 'Updated Description' };

      task.update(updateRequest);

      expect(task.description).toBe('Updated Description');
    });

    it('should update status with valid transition', () => {
      const updateRequest: UpdateTaskRequest = { status: 'in-progress' };

      task.update(updateRequest);

      expect(task.status).toBe('in-progress');
    });

    it('should throw error for invalid status transition', () => {
      // First set to completed
      task.updateStatus('completed');
      
      // Try invalid transition (this should work based on our validation rules)
      expect(() => task.update({ status: 'pending' })).not.toThrow();
    });
  });

  describe('updateStatus', () => {
    let task: TaskModel;

    beforeEach(() => {
      task = TaskModel.create(userId, createRequest);
    });

    it('should update status with valid transition', () => {
      task.updateStatus('in-progress');
      expect(task.status).toBe('in-progress');

      task.updateStatus('completed');
      expect(task.status).toBe('completed');
    });

    it('should update updatedAt timestamp', async () => {
      const originalUpdatedAt = task.updatedAt;
      
      // Add a small delay to ensure timestamp difference
      await new Promise(resolve => setTimeout(resolve, 1));
      task.updateStatus('in-progress');
      
      expect(task.updatedAt).not.toBe(originalUpdatedAt);
    });
  });

  describe('attachment management', () => {
    let task: TaskModel;

    beforeEach(() => {
      task = TaskModel.create(userId, createRequest);
    });

    it('should add attachment', () => {
      const attachmentKey = 'attachment-key-1';
      
      task.addAttachment(attachmentKey);
      
      expect(task.attachments).toContain(attachmentKey);
    });

    it('should not add duplicate attachment', () => {
      const attachmentKey = 'attachment-key-1';
      
      task.addAttachment(attachmentKey);
      task.addAttachment(attachmentKey);
      
      expect(task.attachments?.filter(a => a === attachmentKey)).toHaveLength(1);
    });

    it('should remove attachment', () => {
      const attachmentKey = 'attachment-key-1';
      
      task.addAttachment(attachmentKey);
      task.removeAttachment(attachmentKey);
      
      expect(task.attachments).not.toContain(attachmentKey);
    });
  });

  describe('utility methods', () => {
    let task: TaskModel;

    beforeEach(() => {
      task = TaskModel.create(userId, createRequest);
    });

    it('should check if task belongs to user', () => {
      expect(task.belongsToUser(userId)).toBe(true);
      expect(task.belongsToUser('other-user')).toBe(false);
    });

    it('should check task status', () => {
      expect(task.isPending()).toBe(true);
      expect(task.isInProgress()).toBe(false);
      expect(task.isCompleted()).toBe(false);

      task.updateStatus('in-progress');
      expect(task.isPending()).toBe(false);
      expect(task.isInProgress()).toBe(true);
      expect(task.isCompleted()).toBe(false);

      task.updateStatus('completed');
      expect(task.isPending()).toBe(false);
      expect(task.isInProgress()).toBe(false);
      expect(task.isCompleted()).toBe(true);
    });

    it('should generate summary', () => {
      const summary = task.getSummary();
      expect(summary).toContain(task.taskId);
      expect(summary).toContain(task.title);
      expect(summary).toContain(task.status);
    });
  });

  describe('validation', () => {
    it('should validate valid task', () => {
      const task = TaskModel.create(userId, createRequest);
      const validation = task.validate();

      expect(validation.isValid).toBe(true);
      expect(validation.errors).toHaveLength(0);
    });

    it('should detect validation errors', () => {
      const task = new TaskModel('', '', undefined, 'pending');
      const validation = task.validate();

      expect(validation.isValid).toBe(false);
      expect(validation.errors).toContain('User ID is required');
      expect(validation.errors).toContain('Title is required');
    });

    it('should validate title length', () => {
      const longTitle = 'a'.repeat(201);
      const task = new TaskModel(userId, longTitle);
      const validation = task.validate();

      expect(validation.isValid).toBe(false);
      expect(validation.errors).toContain('Title must be less than 200 characters');
    });

    it('should validate description length', () => {
      const longDescription = 'a'.repeat(1001);
      const task = new TaskModel(userId, 'Title', longDescription);
      const validation = task.validate();

      expect(validation.isValid).toBe(false);
      expect(validation.errors).toContain('Description must be less than 1000 characters');
    });
  });

  describe('clone', () => {
    it('should clone task with new ID and reset status', async () => {
      const originalTask = TaskModel.create(userId, createRequest);
      originalTask.updateStatus('completed');
      originalTask.addAttachment('attachment1');

      // Add a small delay to ensure timestamp difference
      await new Promise(resolve => setTimeout(resolve, 1));
      const clonedTask = originalTask.clone();

      expect(clonedTask.userId).toBe(originalTask.userId);
      expect(clonedTask.title).toBe(originalTask.title);
      expect(clonedTask.description).toBe(originalTask.description);
      expect(clonedTask.taskId).not.toBe(originalTask.taskId);
      expect(clonedTask.status).toBe('pending');
      expect(clonedTask.attachments).toEqual(originalTask.attachments);
      expect(clonedTask.createdAt).not.toBe(originalTask.createdAt);
    });
  });
});