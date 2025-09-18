import { describe, it, expect } from 'vitest';
import {
  validateCreateTask,
  validateUpdateTask,
  validateUpdateStatus,
  validateTaskId,
  validatePagination,
  validateStatusTransition,
  getValidTransitions,
  ValidationError,
} from '../validation';
import { TaskStatus } from '../../types';

describe('Validation Utils', () => {
  describe('validateCreateTask', () => {
    it('should validate valid create task request', () => {
      const validRequest = {
        title: 'Test Task',
        description: 'Test Description',
        status: 'pending' as TaskStatus,
      };

      const result = validateCreateTask(validRequest);

      expect(result.title).toBe('Test Task');
      expect(result.description).toBe('Test Description');
      expect(result.status).toBe('pending');
    });

    it('should use default status when not provided', () => {
      const request = {
        title: 'Test Task',
        description: 'Test Description',
      };

      const result = validateCreateTask(request);

      expect(result.status).toBe('pending');
    });

    it('should trim whitespace from title and description', () => {
      const request = {
        title: '  Test Task  ',
        description: '  Test Description  ',
      };

      const result = validateCreateTask(request);

      expect(result.title).toBe('Test Task');
      expect(result.description).toBe('Test Description');
    });

    it('should throw ValidationError for empty title', () => {
      const request = {
        title: '',
        description: 'Test Description',
      };

      expect(() => validateCreateTask(request)).toThrow(ValidationError);
      expect(() => validateCreateTask(request)).toThrow('Title is required');
    });

    it('should throw ValidationError for title too long', () => {
      const request = {
        title: 'a'.repeat(201),
        description: 'Test Description',
      };

      expect(() => validateCreateTask(request)).toThrow(ValidationError);
      expect(() => validateCreateTask(request)).toThrow('Title must be less than 200 characters');
    });

    it('should throw ValidationError for description too long', () => {
      const request = {
        title: 'Test Task',
        description: 'a'.repeat(1001),
      };

      expect(() => validateCreateTask(request)).toThrow(ValidationError);
      expect(() => validateCreateTask(request)).toThrow('Description must be less than 1000 characters');
    });

    it('should throw ValidationError for invalid status', () => {
      const request = {
        title: 'Test Task',
        status: 'invalid-status' as TaskStatus,
      };

      expect(() => validateCreateTask(request)).toThrow(ValidationError);
    });
  });

  describe('validateUpdateTask', () => {
    it('should validate valid update request', () => {
      const validRequest = {
        title: 'Updated Task',
        description: 'Updated Description',
        status: 'in-progress' as TaskStatus,
      };

      const result = validateUpdateTask(validRequest);

      expect(result.title).toBe('Updated Task');
      expect(result.description).toBe('Updated Description');
      expect(result.status).toBe('in-progress');
    });

    it('should validate partial update request', () => {
      const request = {
        title: 'Updated Task',
      };

      const result = validateUpdateTask(request);

      expect(result.title).toBe('Updated Task');
      expect(result.description).toBeUndefined();
      expect(result.status).toBeUndefined();
    });

    it('should validate empty update request', () => {
      const request = {};

      const result = validateUpdateTask(request);

      expect(result.title).toBeUndefined();
      expect(result.description).toBeUndefined();
      expect(result.status).toBeUndefined();
    });

    it('should throw ValidationError for empty title', () => {
      const request = {
        title: '',
      };

      expect(() => validateUpdateTask(request)).toThrow(ValidationError);
      expect(() => validateUpdateTask(request)).toThrow('Title cannot be empty');
    });
  });

  describe('validateUpdateStatus', () => {
    it('should validate valid status update', () => {
      const request = {
        status: 'completed' as TaskStatus,
      };

      const result = validateUpdateStatus(request);

      expect(result.status).toBe('completed');
    });

    it('should throw ValidationError for invalid status', () => {
      const request = {
        status: 'invalid-status' as TaskStatus,
      };

      expect(() => validateUpdateStatus(request)).toThrow(ValidationError);
    });

    it('should throw ValidationError for missing status', () => {
      const request = {};

      expect(() => validateUpdateStatus(request)).toThrow(ValidationError);
    });
  });

  describe('validateTaskId', () => {
    it('should validate valid UUID', () => {
      const validUuid = '123e4567-e89b-12d3-a456-426614174000';

      const result = validateTaskId(validUuid);

      expect(result).toBe(validUuid);
    });

    it('should throw ValidationError for invalid UUID', () => {
      const invalidUuid = 'not-a-uuid';

      expect(() => validateTaskId(invalidUuid)).toThrow(ValidationError);
      expect(() => validateTaskId(invalidUuid)).toThrow('Invalid task ID format');
    });

    it('should throw ValidationError for empty string', () => {
      expect(() => validateTaskId('')).toThrow(ValidationError);
    });
  });

  describe('validatePagination', () => {
    it('should validate valid pagination parameters', () => {
      const query = {
        limit: '10',
        nextToken: 'token123',
        status: 'pending',
      };

      const result = validatePagination(query);

      expect(result.limit).toBe(10);
      expect(result.nextToken).toBe('token123');
      expect(result.status).toBe('pending');
    });

    it('should use default limit when not provided', () => {
      const query = {};

      const result = validatePagination(query);

      expect(result.limit).toBe(20);
      expect(result.nextToken).toBeUndefined();
      expect(result.status).toBeUndefined();
    });

    it('should convert string limit to number', () => {
      const query = {
        limit: '50',
      };

      const result = validatePagination(query);

      expect(result.limit).toBe(50);
    });

    it('should throw ValidationError for limit too high', () => {
      const query = {
        limit: '101',
      };

      expect(() => validatePagination(query)).toThrow(ValidationError);
    });

    it('should throw ValidationError for limit too low', () => {
      const query = {
        limit: '0',
      };

      expect(() => validatePagination(query)).toThrow(ValidationError);
    });

    it('should throw ValidationError for invalid status', () => {
      const query = {
        status: 'invalid-status',
      };

      expect(() => validatePagination(query)).toThrow(ValidationError);
    });
  });

  describe('validateStatusTransition', () => {
    it('should allow valid transitions from pending', () => {
      expect(validateStatusTransition('pending', 'in-progress')).toBe(true);
      expect(validateStatusTransition('pending', 'completed')).toBe(true);
    });

    it('should allow valid transitions from in-progress', () => {
      expect(validateStatusTransition('in-progress', 'pending')).toBe(true);
      expect(validateStatusTransition('in-progress', 'completed')).toBe(true);
    });

    it('should allow valid transitions from completed', () => {
      expect(validateStatusTransition('completed', 'pending')).toBe(true);
      expect(validateStatusTransition('completed', 'in-progress')).toBe(true);
    });

    it('should reject same status transitions', () => {
      expect(validateStatusTransition('pending', 'pending')).toBe(false);
      expect(validateStatusTransition('in-progress', 'in-progress')).toBe(false);
      expect(validateStatusTransition('completed', 'completed')).toBe(false);
    });
  });

  describe('getValidTransitions', () => {
    it('should return valid transitions for pending', () => {
      const transitions = getValidTransitions('pending');
      expect(transitions).toEqual(['in-progress', 'completed']);
    });

    it('should return valid transitions for in-progress', () => {
      const transitions = getValidTransitions('in-progress');
      expect(transitions).toEqual(['pending', 'completed']);
    });

    it('should return valid transitions for completed', () => {
      const transitions = getValidTransitions('completed');
      expect(transitions).toEqual(['pending', 'in-progress']);
    });
  });

  describe('ValidationError', () => {
    it('should create ValidationError with all properties', () => {
      const error = new ValidationError('Test message', 'testField', 'TEST_CODE');

      expect(error.message).toBe('Test message');
      expect(error.field).toBe('testField');
      expect(error.code).toBe('TEST_CODE');
      expect(error.name).toBe('ValidationError');
    });

    it('should use default code when not provided', () => {
      const error = new ValidationError('Test message', 'testField');

      expect(error.code).toBe('VALIDATION_ERROR');
    });
  });
});