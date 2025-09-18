// Test setup file for Vitest
import { beforeAll, afterAll, beforeEach, afterEach } from 'vitest';

// Global test setup
beforeAll(() => {
  // Set test environment variables
  process.env['NODE_ENV'] = 'test';
  process.env['AWS_REGION'] = 'us-east-1';
  process.env['TASKS_TABLE'] = 'test-tasks-table';
  process.env['S3_BUCKET'] = 'test-attachments-bucket';
});

afterAll(() => {
  // Cleanup after all tests
});

beforeEach(() => {
  // Setup before each test
});

afterEach(() => {
  // Cleanup after each test
});