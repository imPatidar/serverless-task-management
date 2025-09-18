import jwt from 'jsonwebtoken';
import { UserContext } from '@/types';
import { UnauthorizedError, ForbiddenError } from '@/utils/errors';
import { Logger, createOperationLogger } from '@/utils/logger';
import { JWT_SECRET } from '@/utils/constants';

export interface JWTPayload {
  sub: string; // User ID
  email?: string;
  roles?: string[];
  iat: number;
  exp: number;
  iss?: string;
  aud?: string;
}

export interface AuthServiceDependencies {
  jwtSecret?: string;
  logger?: Logger;
}

export class AuthService {
  private jwtSecret: string;
  private logger: Logger;

  constructor(dependencies: AuthServiceDependencies = {}) {
    this.jwtSecret = dependencies.jwtSecret || JWT_SECRET;
    this.logger = dependencies.logger || createOperationLogger('AuthService');
    
    if (!this.jwtSecret || this.jwtSecret === 'your-jwt-secret') {
      this.logger.warn('Using default JWT secret - this should not happen in production');
    }
  }

  /**
   * Verify and decode a JWT token
   */
  async verifyToken(token: string): Promise<JWTPayload> {
    const logger = this.logger.withContext({ operation: 'verifyToken' });

    try {
      logger.debug('Verifying JWT token');

      if (!token) {
        throw new UnauthorizedError('No token provided');
      }

      // Remove 'Bearer ' prefix if present
      const cleanToken = token.replace(/^Bearer\s+/i, '');

      // Verify the token
      const decoded = jwt.verify(cleanToken, this.jwtSecret) as JWTPayload;

      // Validate required fields
      if (!decoded.sub) {
        logger.warn('Token missing required subject (user ID)');
        throw new UnauthorizedError('Invalid token: missing user ID');
      }

      // Check token expiration (jwt.verify already does this, but let's be explicit)
      const now = Math.floor(Date.now() / 1000);
      if (decoded.exp && decoded.exp < now) {
        logger.warn('Token has expired', { 
          exp: decoded.exp, 
          now,
          expiredBy: now - decoded.exp 
        });
        throw new UnauthorizedError('Token has expired');
      }

      logger.debug('Token verified successfully', {
        userId: decoded.sub,
        email: decoded.email,
        roles: decoded.roles,
        expiresAt: new Date(decoded.exp * 1000).toISOString(),
      });

      return decoded;
    } catch (error: any) {
      if (error instanceof jwt.JsonWebTokenError) {
        logger.warn('JWT verification failed', { error: error.message });
        throw new UnauthorizedError(`Invalid token: ${error.message}`);
      }

      if (error instanceof jwt.TokenExpiredError) {
        logger.warn('JWT token expired', { expiredAt: error.expiredAt });
        throw new UnauthorizedError('Token has expired');
      }

      if (error instanceof jwt.NotBeforeError) {
        logger.warn('JWT token not active yet', { notBefore: error.date });
        throw new UnauthorizedError('Token not yet valid');
      }

      // Re-throw our custom errors
      if (error instanceof UnauthorizedError) {
        throw error;
      }

      logger.error('Unexpected error during token verification', error);
      throw new UnauthorizedError('Token verification failed');
    }
  }

  /**
   * Extract user context from JWT payload
   */
  extractUserContext(payload: JWTPayload): UserContext {
    return {
      userId: payload.sub,
      email: payload.email,
      roles: payload.roles || [],
    };
  }

  /**
   * Create a JWT token (useful for testing)
   */
  createToken(
    userId: string,
    email?: string,
    roles?: string[],
    expiresIn: string = '24h'
  ): string {
    const logger = this.logger.withContext({ 
      operation: 'createToken',
      userId,
    });

    try {
      logger.debug('Creating JWT token', { email, roles, expiresIn });

      const payload = {
        sub: userId,
        email,
        roles,
        iss: 'serverless-task-api',
        aud: 'task-management',
      };

      const token = jwt.sign(payload, this.jwtSecret, {
        expiresIn: expiresIn,
        algorithm: 'HS256',
      } as jwt.SignOptions);

      logger.debug('JWT token created successfully');
      return token;
    } catch (error) {
      logger.error('Failed to create JWT token', error);
      throw new Error('Token creation failed');
    }
  }

  /**
   * Validate user permissions for specific operations
   */
  validatePermissions(
    userContext: UserContext,
    requiredRoles?: string[],
    resourceOwnerId?: string
  ): void {
    const logger = this.logger.withContext({
      operation: 'validatePermissions',
      userId: userContext.userId,
    });

    try {
      logger.debug('Validating user permissions', {
        requiredRoles,
        userRoles: userContext.roles,
        resourceOwnerId,
      });

      // Check if user is accessing their own resources
      if (resourceOwnerId && resourceOwnerId !== userContext.userId) {
        // Check if user has admin role to access other users' resources
        if (!userContext.roles?.includes('admin')) {
          logger.warn('User attempted to access resource they do not own', {
            resourceOwnerId,
          });
          throw new ForbiddenError('You do not have permission to access this resource');
        }
      }

      // Check role-based permissions
      if (requiredRoles && requiredRoles.length > 0) {
        const userRoles = userContext.roles || [];
        const hasRequiredRole = requiredRoles.some(role => userRoles.includes(role));

        if (!hasRequiredRole) {
          logger.warn('User lacks required roles', {
            requiredRoles,
            userRoles,
          });
          throw new ForbiddenError(
            `Access denied. Required roles: ${requiredRoles.join(', ')}`
          );
        }
      }

      logger.debug('Permission validation successful');
    } catch (error) {
      if (error instanceof ForbiddenError) {
        throw error;
      }

      logger.error('Unexpected error during permission validation', error);
      throw new ForbiddenError('Permission validation failed');
    }
  }

  /**
   * Check if user has admin privileges
   */
  isAdmin(userContext: UserContext): boolean {
    return userContext.roles?.includes('admin') || false;
  }

  /**
   * Check if user can access resource
   */
  canAccessResource(userContext: UserContext, resourceOwnerId: string): boolean {
    return userContext.userId === resourceOwnerId || this.isAdmin(userContext);
  }

  /**
   * Refresh token validation (for future implementation)
   */
  async validateRefreshToken(refreshToken: string): Promise<boolean> {
    const logger = this.logger.withContext({ operation: 'validateRefreshToken' });

    try {
      logger.debug('Validating refresh token');

      // In a real implementation, you would:
      // 1. Check if refresh token exists in database
      // 2. Verify it hasn't been revoked
      // 3. Check expiration
      // 4. Validate associated user still exists

      // For now, just verify it's a valid JWT
      jwt.verify(refreshToken, this.jwtSecret);
      
      logger.debug('Refresh token validated successfully');
      return true;
    } catch (error: any) {
      logger.warn('Refresh token validation failed', { error: error.message });
      return false;
    }
  }

  /**
   * Extract token from Authorization header
   */
  extractTokenFromHeader(authorizationHeader?: string): string | null {
    if (!authorizationHeader) {
      return null;
    }

    const matches = authorizationHeader.match(/^Bearer\s+(.+)$/i);
    return matches ? matches[1] || null : null;
  }

  /**
   * Create authorization policy for API Gateway
   */
  createAuthPolicy(
    principalId: string,
    effect: 'Allow' | 'Deny',
    resource: string,
    context?: Record<string, any>
  ): any {
    return {
      principalId,
      policyDocument: {
        Version: '2012-10-17',
        Statement: [
          {
            Action: 'execute-api:Invoke',
            Effect: effect,
            Resource: resource,
          },
        ],
      },
      context: context || {},
    };
  }

  /**
   * Health check for auth service
   */
  async healthCheck(): Promise<{ healthy: boolean; details: any }> {
    const logger = this.logger.withContext({ operation: 'healthCheck' });

    try {
      logger.debug('Performing auth service health check');

      // Test JWT operations
      const testToken = this.createToken('health-check-user', 'test@example.com', [], '1m');
      await this.verifyToken(testToken);

      const result = {
        healthy: true,
        details: {
          jwtOperations: 'healthy',
          timestamp: new Date().toISOString(),
        },
      };

      logger.info('Auth service health check completed', result);
      return result;
    } catch (error: any) {
      logger.error('Auth service health check failed', error);
      return {
        healthy: false,
        details: {
          jwtOperations: 'error',
          error: error.message,
          timestamp: new Date().toISOString(),
        },
      };
    }
  }
}