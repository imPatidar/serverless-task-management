import {
  DynamoDBClient,
  QueryCommand,
  GetItemCommand,
  PutItemCommand,
  UpdateItemCommand,
  DeleteItemCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import { TaskModel } from '@/models/task';
import { TaskDynamoItem, TaskStatus, PaginationParams } from '@/types';
import { TASKS_TABLE, DYNAMO_CONFIG, GSI_NAMES, DEFAULT_PAGE_SIZE } from '@/utils/constants';
import { handleDynamoDBError, NotFoundError, DatabaseError } from '@/utils/errors';

export interface TaskQueryResult {
  tasks: TaskModel[];
  nextToken?: string | undefined;
  count: number;
}

export interface TaskRepository {
  create(task: TaskModel): Promise<TaskModel>;
  findById(userId: string, taskId: string): Promise<TaskModel | null>;
  findByUserId(userId: string, pagination?: PaginationParams): Promise<TaskQueryResult>;
  findByStatus(status: TaskStatus, pagination?: PaginationParams): Promise<TaskQueryResult>;
  update(task: TaskModel): Promise<TaskModel>;
  delete(userId: string, taskId: string): Promise<void>;
  exists(userId: string, taskId: string): Promise<boolean>;
  batchCreate(tasks: TaskModel[]): Promise<TaskModel[]>;
  healthCheck(): Promise<boolean>;
}

export class DynamoDBTaskRepository implements TaskRepository {
  private client: DynamoDBClient;
  private tableName: string;

  constructor(client?: DynamoDBClient) {
    this.client = client || new DynamoDBClient(DYNAMO_CONFIG);
    this.tableName = TASKS_TABLE;
  }

  async create(task: TaskModel): Promise<TaskModel> {
    try {
      const item = task.toDynamoItem();
      
      const command = new PutItemCommand({
        TableName: this.tableName,
        Item: marshall(item),
        // Prevent overwriting existing items
        ConditionExpression: 'attribute_not_exists(userId) AND attribute_not_exists(taskId)',
      });

      await this.client.send(command);
      return task;
    } catch (error) {
      throw handleDynamoDBError(error);
    }
  }

  async findById(userId: string, taskId: string): Promise<TaskModel | null> {
    try {
      const command = new GetItemCommand({
        TableName: this.tableName,
        Key: marshall({
          userId,
          taskId,
        }),
      });

      const result = await this.client.send(command);
      
      if (!result.Item) {
        return null;
      }

      const item = unmarshall(result.Item) as TaskDynamoItem;
      return TaskModel.fromDynamoItem(item);
    } catch (error) {
      throw handleDynamoDBError(error);
    }
  }

  async findByUserId(userId: string, pagination?: PaginationParams): Promise<TaskQueryResult> {
    try {
      const limit = pagination?.limit || DEFAULT_PAGE_SIZE;
      
      const command = new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: 'userId = :userId',
        ExpressionAttributeValues: marshall({
          ':userId': userId,
        }),
        Limit: limit,
        ScanIndexForward: false, // Sort by taskId descending (most recent first)
        ...(pagination?.nextToken && {
          ExclusiveStartKey: JSON.parse(
            Buffer.from(pagination.nextToken, 'base64').toString('utf-8')
          ),
        }),
      });

      const result = await this.client.send(command);
      
      const tasks = (result.Items || []).map(item => {
        const dynamoItem = unmarshall(item) as TaskDynamoItem;
        return TaskModel.fromDynamoItem(dynamoItem);
      });

      let nextToken: string | undefined;
      if (result.LastEvaluatedKey) {
        nextToken = Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64');
      }

      return {
        tasks,
        nextToken,
        count: tasks.length,
      };
    } catch (error) {
      throw handleDynamoDBError(error);
    }
  }

  async findByStatus(status: TaskStatus, pagination?: PaginationParams): Promise<TaskQueryResult> {
    try {
      const limit = pagination?.limit || DEFAULT_PAGE_SIZE;
      
      const command = new QueryCommand({
        TableName: this.tableName,
        IndexName: GSI_NAMES.STATUS_INDEX,
        KeyConditionExpression: 'GSI1PK = :status',
        ExpressionAttributeValues: marshall({
          ':status': status,
        }),
        Limit: limit,
        ScanIndexForward: false, // Sort by creation date descending
        ...(pagination?.nextToken && {
          ExclusiveStartKey: JSON.parse(
            Buffer.from(pagination.nextToken, 'base64').toString('utf-8')
          ),
        }),
      });

      const result = await this.client.send(command);
      
      const tasks = (result.Items || []).map(item => {
        const dynamoItem = unmarshall(item) as TaskDynamoItem;
        return TaskModel.fromDynamoItem(dynamoItem);
      });

      let nextToken: string | undefined;
      if (result.LastEvaluatedKey) {
        nextToken = Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64');
      }

      return {
        tasks,
        nextToken,
        count: tasks.length,
      };
    } catch (error) {
      throw handleDynamoDBError(error);
    }
  }

  async update(task: TaskModel): Promise<TaskModel> {
    try {
      // First check if the task exists
      const existingTask = await this.findById(task.userId, task.taskId);
      if (!existingTask) {
        throw new NotFoundError('Task', task.taskId);
      }

      const item = task.toDynamoItem();
      
      const command = new UpdateItemCommand({
        TableName: this.tableName,
        Key: marshall({
          userId: task.userId,
          taskId: task.taskId,
        }),
        UpdateExpression: `
          SET title = :title,
              description = :description,
              #status = :status,
              updatedAt = :updatedAt,
              attachments = :attachments,
              GSI1PK = :gsi1pk,
              GSI1SK = :gsi1sk
        `,
        ExpressionAttributeNames: {
          '#status': 'status', // 'status' is a reserved word in DynamoDB
        },
        ExpressionAttributeValues: marshall({
          ':title': item.title,
          ':description': item.description || '',
          ':status': item.status,
          ':updatedAt': item.updatedAt,
          ':attachments': item.attachments || [],
          ':gsi1pk': item.GSI1PK,
          ':gsi1sk': item.GSI1SK,
        }),
        // Ensure the item exists before updating
        ConditionExpression: 'attribute_exists(userId) AND attribute_exists(taskId)',
        ReturnValues: 'ALL_NEW',
      });

      const result = await this.client.send(command);
      
      if (!result.Attributes) {
        throw new DatabaseError('Update operation did not return updated item');
      }

      const updatedItem = unmarshall(result.Attributes) as TaskDynamoItem;
      return TaskModel.fromDynamoItem(updatedItem);
    } catch (error) {
      throw handleDynamoDBError(error);
    }
  }

  async delete(userId: string, taskId: string): Promise<void> {
    try {
      // First check if the task exists
      const existingTask = await this.findById(userId, taskId);
      if (!existingTask) {
        throw new NotFoundError('Task', taskId);
      }

      const command = new DeleteItemCommand({
        TableName: this.tableName,
        Key: marshall({
          userId,
          taskId,
        }),
        // Ensure the item exists before deleting
        ConditionExpression: 'attribute_exists(userId) AND attribute_exists(taskId)',
      });

      await this.client.send(command);
    } catch (error) {
      throw handleDynamoDBError(error);
    }
  }

  async exists(userId: string, taskId: string): Promise<boolean> {
    try {
      const task = await this.findById(userId, taskId);
      return task !== null;
    } catch (error) {
      // If it's a not found error, return false
      if (error instanceof NotFoundError) {
        return false;
      }
      throw error;
    }
  }

  // Utility method for batch operations (useful for testing)
  async batchCreate(tasks: TaskModel[]): Promise<TaskModel[]> {
    // For simplicity, we'll create tasks one by one
    // In a real implementation, you might want to use BatchWriteItem
    const createdTasks: TaskModel[] = [];
    
    for (const task of tasks) {
      try {
        const createdTask = await this.create(task);
        createdTasks.push(createdTask);
      } catch (error) {
        // Log error but continue with other tasks
        console.error(`Failed to create task ${task.taskId}:`, error);
      }
    }
    
    return createdTasks;
  }

  // Health check method
  async healthCheck(): Promise<boolean> {
    try {
      // Try to query the table with a limit of 1
      const command = new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: 'userId = :userId',
        ExpressionAttributeValues: marshall({
          ':userId': 'health-check-user',
        }),
        Limit: 1,
      });

      await this.client.send(command);
      return true;
    } catch (error) {
      console.error('DynamoDB health check failed:', error);
      return false;
    }
  }
}