import { describe, it, expect, beforeEach, vi } from 'vitest';
import { APIGatewayTokenAuthorizerEvent, Context } from 'aws-lambda';
import { handler, extractUserContextFromEvent, createTestToken, requireAdmin, requireOwnershipOrAdmin } from '../authorizer';
import { AuthService } from '../../services/authService';
import { UnauthorizedError } from '../../utils/errors';

// Mock the AuthService
vi.mock('@/services/authService');

describe('Lambda Authorizer', () => {
  let mockAuthService: {
    verifyToken: vi.Mock;
    extractUserContext: vi.Mock;
    createAuthPolicy: vi.Mock;
  };
  let mockEvent: APIGatewayTokenAuthorizerEvent;
  let mockContext: Context;

  beforeEach(() => {
    mockAuthService = {
      verifyToken: vi.fn(),
      extractUserContext: vi.fn(),
      createAuthPolicy: vi.fn(),
    };

    // Mock the AuthService constructor to return our mock
    (AuthService as any).mockImplementation(() => mockAuthService);

    mockEvent = {
      type: 'TOKEN',
      methodArn: 'arn:aws:execute-api:us-east-1:123456789012:abcdef123/test/GET/tasks',
      authorizationToken: 'Bearer valid-jwt-token',
    };

    mockContext = {
      awsRequestId: 'test-request-id',
      functionName: 'authorizer',
      functionVersion: '1',
      invokedFunctionArn: 'arn:aws:lambda:us-east-1:123456789012:function:authorizer',
      memoryLimitInMB: '128',
      remainingTimeInMillis: 30000,
      logGroupName: '/aws/lambda/authorizer',
      logStreamName: '2023/01/01/[$LATEST]abcdef123456',
      callbackWaitsForEmptyEventLoop: true,
      getRemainingTimeInMillis: () => 30000,
      done: vi.fn(),
      fail: vi.fn(),
      succeed: vi.fn(),
    };
  });

  describe('handler', () => {
    it('should return Allow policy for valid token', async () => {
      const mockPayload = {
        sub: 'user-123',
        email: 'test@example.com',
        roles: ['user'],
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      const mockUserContext = {
        userId: 'user-123',
        email: 'test@example.com',
        roles: ['user'],
      };

      const mockPolicy = {
        principalId: 'user-123',
        policyDocument: {
          Version: '2012-10-17',
          Statement: [
            {
              Action: 'execute-api:Invoke',
              Effect: 'Allow',
              Resource: mockEvent.methodArn,
            },
          ],
        },
        context: {
          userId: 'user-123',
          email: 'test@example.com',
          roles: JSON.stringify(['user']),
          tokenExp: mockPayload.exp.toString(),
        },
      };

      mockAuthService.verifyToken.mockResolvedValueOnce(mockPayload);
      mockAuthService.extractUserContext.mockReturnValueOnce(mockUserContext);
      mockAuthService.createAuthPolicy.mockReturnValueOnce(mockPolicy);

      const result = await handler(mockEvent, mockContext);

      expect(result).toEqual(mockPolicy);
      expect(mockAuthService.verifyToken).toHaveBeenCalledWith('Bearer valid-jwt-token');
      expect(mockAuthService.extractUserContext).toHaveBeenCalledWith(mockPayload);
      expect(mockAuthService.createAuthPolicy).toHaveBeenCalledWith(
        'user-123',
        'Allow',
        mockEvent.methodArn,
        expect.objectContaining({
          userId: 'user-123',
          email: 'test@example.com',
          roles: JSON.stringify(['user']),
          tokenExp: mockPayload.exp.toString(),
        })
      );
    });

    it('should return Deny policy for missing token', async () => {
      const eventWithoutToken = {
        ...mockEvent,
        authorizationToken: '',
      };

      const mockDenyPolicy = {
        principalId: 'unauthorized',
        policyDocument: {
          Version: '2012-10-17',
          Statement: [
            {
              Action: 'execute-api:Invoke',
              Effect: 'Deny',
              Resource: mockEvent.methodArn,
            },
          ],
        },
        context: {},
      };

      mockAuthService.createAuthPolicy.mockReturnValueOnce(mockDenyPolicy);

      const result = await handler(eventWithoutToken, mockContext);

      expect(result).toEqual(mockDenyPolicy);
      expect(mockAuthService.createAuthPolicy).toHaveBeenCalledWith(
        'unauthorized',
        'Deny',
        mockEvent.methodArn
      );
    });

    it('should return Deny policy for invalid token', async () => {
      const unauthorizedError = new UnauthorizedError('Invalid token');
      mockAuthService.verifyToken.mockRejectedValueOnce(unauthorizedError);

      const mockDenyPolicy = {
        principalId: 'unauthorized',
        policyDocument: {
          Version: '2012-10-17',
          Statement: [
            {
              Action: 'execute-api:Invoke',
              Effect: 'Deny',
              Resource: mockEvent.methodArn,
            },
          ],
        },
        context: {},
      };

      mockAuthService.createAuthPolicy.mockReturnValueOnce(mockDenyPolicy);

      const result = await handler(mockEvent, mockContext);

      expect(result).toEqual(mockDenyPolicy);
      expect(mockAuthService.createAuthPolicy).toHaveBeenCalledWith(
        'unauthorized',
        'Deny',
        mockEvent.methodArn
      );
    });

    it('should return Deny policy for unexpected errors', async () => {
      const unexpectedError = new Error('Database connection failed');
      mockAuthService.verifyToken.mockRejectedValueOnce(unexpectedError);

      const mockDenyPolicy = {
        principalId: 'error',
        policyDocument: {
          Version: '2012-10-17',
          Statement: [
            {
              Action: 'execute-api:Invoke',
              Effect: 'Deny',
              Resource: mockEvent.methodArn,
            },
          ],
        },
        context: {},
      };

      mockAuthService.createAuthPolicy.mockReturnValueOnce(mockDenyPolicy);

      const result = await handler(mockEvent, mockContext);

      expect(result).toEqual(mockDenyPolicy);
      expect(mockAuthService.createAuthPolicy).toHaveBeenCalledWith(
        'error',
        'Deny',
        mockEvent.methodArn
      );
    });
  });

  describe('extractUserContextFromEvent', () => {
    it('should extract user context from API Gateway event', () => {
      const mockEvent = {
        requestContext: {
          authorizer: {
            userId: 'user-123',
            email: 'test@example.com',
            roles: JSON.stringify(['user']),
          },
        },
      };

      const result = extractUserContextFromEvent(mockEvent);

      expect(result).toEqual({
        userId: 'user-123',
        email: 'test@example.com',
        roles: ['user'],
      });
    });

    it('should handle missing email in context', () => {
      const mockEvent = {
        requestContext: {
          authorizer: {
            userId: 'user-123',
            roles: JSON.stringify(['user']),
          },
        },
      };

      const result = extractUserContextFromEvent(mockEvent);

      expect(result).toEqual({
        userId: 'user-123',
        email: undefined,
        roles: ['user'],
      });
    });

    it('should handle missing roles in context', () => {
      const mockEvent = {
        requestContext: {
          authorizer: {
            userId: 'user-123',
            email: 'test@example.com',
          },
        },
      };

      const result = extractUserContextFromEvent(mockEvent);

      expect(result).toEqual({
        userId: 'user-123',
        email: 'test@example.com',
        roles: [],
      });
    });

    it('should throw UnauthorizedError for missing authorizer context', () => {
      const mockEvent = {
        requestContext: {},
      };

      expect(() => extractUserContextFromEvent(mockEvent)).toThrow(UnauthorizedError);
      expect(() => extractUserContextFromEvent(mockEvent)).toThrow('No authorization context found');
    });

    it('should throw UnauthorizedError for missing user ID', () => {
      const mockEvent = {
        requestContext: {
          authorizer: {
            email: 'test@example.com',
          },
        },
      };

      expect(() => extractUserContextFromEvent(mockEvent)).toThrow(UnauthorizedError);
      expect(() => extractUserContextFromEvent(mockEvent)).toThrow('No user ID in authorization context');
    });

    it('should throw UnauthorizedError for missing request context', () => {
      const mockEvent = {};

      expect(() => extractUserContextFromEvent(mockEvent)).toThrow(UnauthorizedError);
    });
  });

  describe('createTestToken', () => {
    beforeEach(() => {
      // Reset NODE_ENV for each test
      delete process.env.NODE_ENV;
    });

    it('should create test token in non-production environment', () => {
      process.env.NODE_ENV = 'development';

      const token = createTestToken('test-user', 'test@example.com', ['user']);

      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
    });

    it('should create test token with default values', () => {
      process.env.NODE_ENV = 'test';

      const token = createTestToken();

      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
    });

    it('should throw error in production environment', () => {
      process.env.NODE_ENV = 'production';

      expect(() => createTestToken()).toThrow('Test tokens cannot be created in production');
    });
  });

  describe('requireAdmin', () => {
    it('should not throw for admin user', () => {
      const adminContext = { roles: ['admin'] };

      expect(() => requireAdmin(adminContext)).not.toThrow();
    });

    it('should throw UnauthorizedError for non-admin user', () => {
      const userContext = { roles: ['user'] };

      expect(() => requireAdmin(userContext)).toThrow(UnauthorizedError);
      expect(() => requireAdmin(userContext)).toThrow('Admin access required');
    });

    it('should throw UnauthorizedError for user without roles', () => {
      const userContext = {};

      expect(() => requireAdmin(userContext)).toThrow(UnauthorizedError);
    });
  });

  describe('requireOwnershipOrAdmin', () => {
    it('should not throw for resource owner', () => {
      const userContext = { userId: 'user-123', roles: ['user'] };
      const resourceOwnerId = 'user-123';

      expect(() => requireOwnershipOrAdmin(userContext, resourceOwnerId)).not.toThrow();
    });

    it('should not throw for admin accessing other user resource', () => {
      const adminContext = { userId: 'admin-123', roles: ['admin'] };
      const resourceOwnerId = 'user-123';

      expect(() => requireOwnershipOrAdmin(adminContext, resourceOwnerId)).not.toThrow();
    });

    it('should throw UnauthorizedError for non-owner non-admin', () => {
      const userContext = { userId: 'user-123', roles: ['user'] };
      const resourceOwnerId = 'other-user-123';

      expect(() => requireOwnershipOrAdmin(userContext, resourceOwnerId)).toThrow(UnauthorizedError);
      expect(() => requireOwnershipOrAdmin(userContext, resourceOwnerId)).toThrow('Access denied: insufficient permissions');
    });

    it('should throw UnauthorizedError for user without roles', () => {
      const userContext = { userId: 'user-123' };
      const resourceOwnerId = 'other-user-123';

      expect(() => requireOwnershipOrAdmin(userContext, resourceOwnerId)).toThrow(UnauthorizedError);
    });
  });
});