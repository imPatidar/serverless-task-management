import { describe, it, expect, beforeEach, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { AuthService, JWTPayload } from '../authService';
import { UserContext } from '../../types';
import { UnauthorizedError, ForbiddenError } from '../../utils/errors';

describe('AuthService', () => {
  let authService: AuthService;
  let testSecret: string;
  let testUserId: string;
  let testEmail: string;
  let testRoles: string[];

  beforeEach(() => {
    testSecret = 'test-jwt-secret-key';
    testUserId = 'user-123';
    testEmail = 'test@example.com';
    testRoles = ['user'];

    authService = new AuthService({
      jwtSecret: testSecret,
    });
  });

  describe('verifyToken', () => {
    it('should verify a valid token successfully', async () => {
      const token = jwt.sign(
        {
          sub: testUserId,
          email: testEmail,
          roles: testRoles,
        },
        testSecret,
        { expiresIn: '1h' }
      );

      const result = await authService.verifyToken(token);

      expect(result.sub).toBe(testUserId);
      expect(result.email).toBe(testEmail);
      expect(result.roles).toEqual(testRoles);
      expect(result.exp).toBeDefined();
      expect(result.iat).toBeDefined();
    });

    it('should verify token with Bearer prefix', async () => {
      const token = jwt.sign(
        { sub: testUserId, email: testEmail },
        testSecret,
        { expiresIn: '1h' }
      );

      const result = await authService.verifyToken(`Bearer ${token}`);

      expect(result.sub).toBe(testUserId);
      expect(result.email).toBe(testEmail);
    });

    it('should throw UnauthorizedError for empty token', async () => {
      await expect(authService.verifyToken('')).rejects.toThrow(UnauthorizedError);
      await expect(authService.verifyToken('')).rejects.toThrow('No token provided');
    });

    it('should throw UnauthorizedError for invalid token', async () => {
      const invalidToken = 'invalid.jwt.token';

      await expect(authService.verifyToken(invalidToken)).rejects.toThrow(UnauthorizedError);
      await expect(authService.verifyToken(invalidToken)).rejects.toThrow('Invalid token');
    });

    it('should throw UnauthorizedError for expired token', async () => {
      const expiredToken = jwt.sign(
        { sub: testUserId, email: testEmail },
        testSecret,
        { expiresIn: '-1h' } // Expired 1 hour ago
      );

      await expect(authService.verifyToken(expiredToken)).rejects.toThrow(UnauthorizedError);
      await expect(authService.verifyToken(expiredToken)).rejects.toThrow('expired');
    });

    it('should throw UnauthorizedError for token without subject', async () => {
      const tokenWithoutSub = jwt.sign(
        { email: testEmail }, // Missing 'sub' field
        testSecret,
        { expiresIn: '1h' }
      );

      await expect(authService.verifyToken(tokenWithoutSub)).rejects.toThrow(UnauthorizedError);
      await expect(authService.verifyToken(tokenWithoutSub)).rejects.toThrow('missing user ID');
    });

    it('should throw UnauthorizedError for token signed with wrong secret', async () => {
      const wrongSecret = 'wrong-secret';
      const token = jwt.sign(
        { sub: testUserId, email: testEmail },
        wrongSecret,
        { expiresIn: '1h' }
      );

      await expect(authService.verifyToken(token)).rejects.toThrow(UnauthorizedError);
    });

    it('should handle not-before tokens', async () => {
      const futureToken = jwt.sign(
        { sub: testUserId, email: testEmail },
        testSecret,
        { 
          expiresIn: '2h',
          notBefore: '1h' // Not valid for 1 hour
        }
      );

      await expect(authService.verifyToken(futureToken)).rejects.toThrow(UnauthorizedError);
      await expect(authService.verifyToken(futureToken)).rejects.toThrow('not yet valid');
    });
  });

  describe('extractUserContext', () => {
    it('should extract user context from JWT payload', () => {
      const payload: JWTPayload = {
        sub: testUserId,
        email: testEmail,
        roles: testRoles,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      const userContext = authService.extractUserContext(payload);

      expect(userContext.userId).toBe(testUserId);
      expect(userContext.email).toBe(testEmail);
      expect(userContext.roles).toEqual(testRoles);
    });

    it('should handle payload without optional fields', () => {
      const payload: JWTPayload = {
        sub: testUserId,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      const userContext = authService.extractUserContext(payload);

      expect(userContext.userId).toBe(testUserId);
      expect(userContext.email).toBeUndefined();
      expect(userContext.roles).toEqual([]);
    });
  });

  describe('createToken', () => {
    it('should create a valid JWT token', () => {
      const token = authService.createToken(testUserId, testEmail, testRoles, '1h');

      expect(token).toBeDefined();
      expect(typeof token).toBe('string');

      // Verify the created token
      const decoded = jwt.verify(token, testSecret) as JWTPayload;
      expect(decoded.sub).toBe(testUserId);
      expect(decoded.email).toBe(testEmail);
      expect(decoded.roles).toEqual(testRoles);
      expect(decoded.iss).toBe('serverless-task-api');
      expect(decoded.aud).toBe('task-management');
    });

    it('should create token with default expiration', () => {
      const token = authService.createToken(testUserId);

      const decoded = jwt.verify(token, testSecret) as JWTPayload;
      expect(decoded.sub).toBe(testUserId);
      expect(decoded.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
    });

    it('should create token without optional fields', () => {
      const token = authService.createToken(testUserId);

      const decoded = jwt.verify(token, testSecret) as JWTPayload;
      expect(decoded.sub).toBe(testUserId);
      expect(decoded.email).toBeUndefined();
      expect(decoded.roles).toBeUndefined();
    });
  });

  describe('validatePermissions', () => {
    let userContext: UserContext;

    beforeEach(() => {
      userContext = {
        userId: testUserId,
        email: testEmail,
        roles: ['user'],
      };
    });

    it('should allow user to access their own resources', () => {
      expect(() => {
        authService.validatePermissions(userContext, undefined, testUserId);
      }).not.toThrow();
    });

    it('should throw ForbiddenError when user tries to access other user resources', () => {
      const otherUserId = 'other-user-123';

      expect(() => {
        authService.validatePermissions(userContext, undefined, otherUserId);
      }).toThrow(ForbiddenError);
    });

    it('should allow admin to access any user resources', () => {
      const adminContext: UserContext = {
        userId: testUserId,
        email: testEmail,
        roles: ['admin'],
      };

      const otherUserId = 'other-user-123';

      expect(() => {
        authService.validatePermissions(adminContext, undefined, otherUserId);
      }).not.toThrow();
    });

    it('should validate required roles', () => {
      const requiredRoles = ['admin'];

      expect(() => {
        authService.validatePermissions(userContext, requiredRoles);
      }).toThrow(ForbiddenError);
    });

    it('should allow access when user has required role', () => {
      const adminContext: UserContext = {
        userId: testUserId,
        email: testEmail,
        roles: ['admin'],
      };

      const requiredRoles = ['admin'];

      expect(() => {
        authService.validatePermissions(adminContext, requiredRoles);
      }).not.toThrow();
    });

    it('should allow access when user has one of multiple required roles', () => {
      const moderatorContext: UserContext = {
        userId: testUserId,
        email: testEmail,
        roles: ['moderator'],
      };

      const requiredRoles = ['admin', 'moderator'];

      expect(() => {
        authService.validatePermissions(moderatorContext, requiredRoles);
      }).not.toThrow();
    });

    it('should handle user without roles', () => {
      const userWithoutRoles: UserContext = {
        userId: testUserId,
        email: testEmail,
      };

      const requiredRoles = ['admin'];

      expect(() => {
        authService.validatePermissions(userWithoutRoles, requiredRoles);
      }).toThrow(ForbiddenError);
    });
  });

  describe('isAdmin', () => {
    it('should return true for admin user', () => {
      const adminContext: UserContext = {
        userId: testUserId,
        email: testEmail,
        roles: ['admin'],
      };

      expect(authService.isAdmin(adminContext)).toBe(true);
    });

    it('should return false for non-admin user', () => {
      const userContext: UserContext = {
        userId: testUserId,
        email: testEmail,
        roles: ['user'],
      };

      expect(authService.isAdmin(userContext)).toBe(false);
    });

    it('should return false for user without roles', () => {
      const userContext: UserContext = {
        userId: testUserId,
        email: testEmail,
      };

      expect(authService.isAdmin(userContext)).toBe(false);
    });
  });

  describe('canAccessResource', () => {
    let userContext: UserContext;

    beforeEach(() => {
      userContext = {
        userId: testUserId,
        email: testEmail,
        roles: ['user'],
      };
    });

    it('should return true for resource owner', () => {
      const result = authService.canAccessResource(userContext, testUserId);
      expect(result).toBe(true);
    });

    it('should return false for non-owner non-admin', () => {
      const result = authService.canAccessResource(userContext, 'other-user');
      expect(result).toBe(false);
    });

    it('should return true for admin accessing any resource', () => {
      const adminContext: UserContext = {
        userId: testUserId,
        email: testEmail,
        roles: ['admin'],
      };

      const result = authService.canAccessResource(adminContext, 'other-user');
      expect(result).toBe(true);
    });
  });

  describe('extractTokenFromHeader', () => {
    it('should extract token from Bearer header', () => {
      const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...';
      const header = `Bearer ${token}`;

      const result = authService.extractTokenFromHeader(header);
      expect(result).toBe(token);
    });

    it('should handle case-insensitive Bearer prefix', () => {
      const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...';
      const header = `bearer ${token}`;

      const result = authService.extractTokenFromHeader(header);
      expect(result).toBe(token);
    });

    it('should return null for missing header', () => {
      const result = authService.extractTokenFromHeader(undefined);
      expect(result).toBeNull();
    });

    it('should return null for invalid header format', () => {
      const result = authService.extractTokenFromHeader('InvalidHeader');
      expect(result).toBeNull();
    });

    it('should return null for empty header', () => {
      const result = authService.extractTokenFromHeader('');
      expect(result).toBeNull();
    });
  });

  describe('createAuthPolicy', () => {
    it('should create authorization policy with Allow effect', () => {
      const principalId = 'user-123';
      const resource = 'arn:aws:execute-api:us-east-1:123456789012:abcdef123/test/GET/tasks';
      const context = { userId: 'user-123', email: 'test@example.com' };

      const policy = authService.createAuthPolicy(principalId, 'Allow', resource, context);

      expect(policy.principalId).toBe(principalId);
      expect(policy.policyDocument.Version).toBe('2012-10-17');
      expect(policy.policyDocument.Statement).toHaveLength(1);
      expect(policy.policyDocument.Statement[0].Effect).toBe('Allow');
      expect(policy.policyDocument.Statement[0].Resource).toBe(resource);
      expect(policy.context).toEqual(context);
    });

    it('should create authorization policy with Deny effect', () => {
      const principalId = 'unauthorized';
      const resource = 'arn:aws:execute-api:us-east-1:123456789012:abcdef123/test/GET/tasks';

      const policy = authService.createAuthPolicy(principalId, 'Deny', resource);

      expect(policy.principalId).toBe(principalId);
      expect(policy.policyDocument.Statement[0].Effect).toBe('Deny');
      expect(policy.context).toEqual({});
    });
  });

  describe('validateRefreshToken', () => {
    it('should validate a valid refresh token', async () => {
      const refreshToken = jwt.sign(
        { sub: testUserId, type: 'refresh' },
        testSecret,
        { expiresIn: '7d' }
      );

      const result = await authService.validateRefreshToken(refreshToken);
      expect(result).toBe(true);
    });

    it('should reject invalid refresh token', async () => {
      const invalidToken = 'invalid.refresh.token';

      const result = await authService.validateRefreshToken(invalidToken);
      expect(result).toBe(false);
    });

    it('should reject expired refresh token', async () => {
      const expiredToken = jwt.sign(
        { sub: testUserId, type: 'refresh' },
        testSecret,
        { expiresIn: '-1d' }
      );

      const result = await authService.validateRefreshToken(expiredToken);
      expect(result).toBe(false);
    });
  });

  describe('healthCheck', () => {
    it('should return healthy status when JWT operations work', async () => {
      const result = await authService.healthCheck();

      expect(result.healthy).toBe(true);
      expect(result.details.jwtOperations).toBe('healthy');
      expect(result.details.timestamp).toBeDefined();
    });

    it('should return unhealthy status when JWT operations fail', async () => {
      // Create auth service with invalid secret to cause failures
      const invalidAuthService = new AuthService({
        jwtSecret: '', // Invalid secret
      });

      const result = await invalidAuthService.healthCheck();

      expect(result.healthy).toBe(false);
      expect(result.details.jwtOperations).toBe('error');
      expect(result.details.error).toBeDefined();
    });
  });
});