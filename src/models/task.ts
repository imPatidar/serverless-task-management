import { v4 as uuidv4 } from 'uuid';
import { Task, TaskStatus, TaskDynamoItem, CreateTaskRequest, UpdateTaskRequest } from '@/types';
import { validateStatusTransition } from '@/utils/validation';

export class TaskModel implements Task {
  public userId: string;
  public taskId: string;
  public title: string;
  public description?: string;
  public status: TaskStatus;
  public createdAt: string;
  public updatedAt: string;
  public attachments?: string[];

  constructor(
    userId: string,
    title: string,
    description?: string,
    status: TaskStatus = 'pending',
    taskId?: string,
    createdAt?: string,
    updatedAt?: string,
    attachments?: string[]
  ) {
    this.userId = userId;
    this.taskId = taskId || uuidv4();
    this.title = title;
    this.description = description;
    this.status = status;
    this.createdAt = createdAt || new Date().toISOString();
    this.updatedAt = updatedAt || new Date().toISOString();
    this.attachments = attachments || [];
  }

  /**
   * Create a new task from a creation request
   */
  static create(userId: string, request: CreateTaskRequest): TaskModel {
    return new TaskModel(
      userId,
      request.title,
      request.description,
      request.status || 'pending'
    );
  }

  /**
   * Create a TaskModel from a DynamoDB item
   */
  static fromDynamoItem(item: TaskDynamoItem): TaskModel {
    return new TaskModel(
      item.userId,
      item.title,
      item.description,
      item.status,
      item.taskId,
      item.createdAt,
      item.updatedAt,
      item.attachments
    );
  }

  /**
   * Convert the task to a DynamoDB item format
   */
  toDynamoItem(): TaskDynamoItem {
    return {
      userId: this.userId,
      taskId: this.taskId,
      title: this.title,
      description: this.description,
      status: this.status,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      attachments: this.attachments,
      // GSI fields for querying by status
      GSI1PK: this.status,
      GSI1SK: this.createdAt,
    };
  }

  /**
   * Convert to plain Task interface for API responses
   */
  toTask(): Task {
    return {
      userId: this.userId,
      taskId: this.taskId,
      title: this.title,
      description: this.description,
      status: this.status,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      attachments: this.attachments,
    };
  }

  /**
   * Update the task with new data
   */
  update(request: UpdateTaskRequest): void {
    if (request.title !== undefined) {
      this.title = request.title;
    }
    
    if (request.description !== undefined) {
      this.description = request.description;
    }
    
    if (request.status !== undefined) {
      this.updateStatus(request.status);
    }
    
    this.updatedAt = new Date().toISOString();
  }

  /**
   * Update only the status with validation
   */
  updateStatus(newStatus: TaskStatus): void {
    if (!validateStatusTransition(this.status, newStatus)) {
      throw new Error(
        `Invalid status transition from '${this.status}' to '${newStatus}'`
      );
    }
    
    this.status = newStatus;
    this.updatedAt = new Date().toISOString();
  }

  /**
   * Add an attachment to the task
   */
  addAttachment(attachmentKey: string): void {
    if (!this.attachments) {
      this.attachments = [];
    }
    
    if (!this.attachments.includes(attachmentKey)) {
      this.attachments.push(attachmentKey);
      this.updatedAt = new Date().toISOString();
    }
  }

  /**
   * Remove an attachment from the task
   */
  removeAttachment(attachmentKey: string): void {
    if (this.attachments) {
      const index = this.attachments.indexOf(attachmentKey);
      if (index > -1) {
        this.attachments.splice(index, 1);
        this.updatedAt = new Date().toISOString();
      }
    }
  }

  /**
   * Check if the task belongs to the specified user
   */
  belongsToUser(userId: string): boolean {
    return this.userId === userId;
  }

  /**
   * Check if the task is completed
   */
  isCompleted(): boolean {
    return this.status === 'completed';
  }

  /**
   * Check if the task is in progress
   */
  isInProgress(): boolean {
    return this.status === 'in-progress';
  }

  /**
   * Check if the task is pending
   */
  isPending(): boolean {
    return this.status === 'pending';
  }

  /**
   * Get a summary of the task for logging
   */
  getSummary(): string {
    return `Task ${this.taskId}: "${this.title}" (${this.status})`;
  }

  /**
   * Validate the task data
   */
  validate(): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!this.userId || this.userId.trim().length === 0) {
      errors.push('User ID is required');
    }

    if (!this.taskId || this.taskId.trim().length === 0) {
      errors.push('Task ID is required');
    }

    if (!this.title || this.title.trim().length === 0) {
      errors.push('Title is required');
    }

    if (this.title && this.title.length > 200) {
      errors.push('Title must be less than 200 characters');
    }

    if (this.description && this.description.length > 1000) {
      errors.push('Description must be less than 1000 characters');
    }

    if (!['pending', 'in-progress', 'completed'].includes(this.status)) {
      errors.push('Invalid status');
    }

    try {
      new Date(this.createdAt);
    } catch {
      errors.push('Invalid createdAt date');
    }

    try {
      new Date(this.updatedAt);
    } catch {
      errors.push('Invalid updatedAt date');
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  /**
   * Clone the task with a new ID (useful for duplicating tasks)
   */
  clone(): TaskModel {
    return new TaskModel(
      this.userId,
      this.title,
      this.description,
      'pending', // Reset status for cloned tasks
      undefined, // Generate new ID
      undefined, // New creation time
      undefined, // New update time
      [...(this.attachments || [])] // Copy attachments array
    );
  }
}