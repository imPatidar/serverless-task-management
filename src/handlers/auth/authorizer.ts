import {
  APIGatewayTokenAuthorizerEvent,
  APIGatewayAuthorizerResult,
  Context,
} from 'aws-lambda';
import { AuthService } from '@/services/authService';
import { createRequestLogger } from '@/utils/logger';
import { UnauthorizedError } from '@/utils/errors';

// Initialize auth service
const authService = new AuthService();

/**
 * Lambda authorizer function for API Gateway
 * Validates JWT tokens and creates authorization policies
 */
export const handler = async (
  event: APIGatewayTokenAuthorizerEvent,
  context: Context
): Promise<APIGatewayAuthorizerResult> => {
  const logger = createRequestLogger(context.awsRequestId);
  
  logger.info('Authorizer invoked', {
    methodArn: event.methodArn,
    type: event.type,
  });

  try {
    // Extract token from the authorization header
    const token = event.authorizationToken;
    
    if (!token) {
      logger.warn('No authorization token provided');
      throw new UnauthorizedError('No authorization token provided');
    }

    // Verify the JWT token
    const payload = await authService.verifyToken(token);
    const userContext = authService.extractUserContext(payload);

    logger.info('Token verified successfully', {
      userId: userContext.userId,
      email: userContext.email,
      roles: userContext.roles,
    });

    // Create authorization policy
    const policy = authService.createAuthPolicy(
      userContext.userId,
      'Allow',
      event.methodArn,
      {
        // Pass user context to the Lambda function
        userId: userContext.userId,
        email: userContext.email || '',
        roles: JSON.stringify(userContext.roles || []),
        // Add token expiration for monitoring
        tokenExp: payload.exp.toString(),
      }
    );

    logger.info('Authorization policy created', {
      principalId: policy.principalId,
      effect: 'Allow',
    });

    return policy;
  } catch (error) {
    logger.error('Authorization failed', error);

    // For security reasons, we always return Unauthorized for any auth failure
    // This prevents information leakage about why auth failed
    if (error instanceof UnauthorizedError) {
      // Return a deny policy
      return authService.createAuthPolicy(
        'unauthorized',
        'Deny',
        event.methodArn
      );
    }

    // For unexpected errors, also deny
    logger.error('Unexpected error in authorizer', error);
    return authService.createAuthPolicy(
      'error',
      'Deny',
      event.methodArn
    );
  }
};

/**
 * Extract user context from API Gateway event context
 * This is used in the main Lambda functions after authorization
 */
export function extractUserContextFromEvent(event: any): {
  userId: string;
  email?: string;
  roles?: string[];
} {
  const authorizer = event.requestContext?.authorizer;
  
  if (!authorizer) {
    throw new UnauthorizedError('No authorization context found');
  }

  const userId = authorizer.userId;
  if (!userId) {
    throw new UnauthorizedError('No user ID in authorization context');
  }

  return {
    userId,
    email: authorizer.email || undefined,
    roles: authorizer.roles ? JSON.parse(authorizer.roles) : [],
  };
}

/**
 * Middleware function to extract and validate user context
 * Can be used in Lambda functions to get user context
 */
export function withAuth<R>(
  handler: (userContext: { userId: string; email?: string; roles?: string[] }, event: any, context?: any) => R
) {
  return (event: any, context?: any): R => {
    const userContext = extractUserContextFromEvent(event);
    return handler(userContext, event, context);
  };
}

/**
 * Create a test token for development/testing
 * This should only be used in non-production environments
 */
export function createTestToken(
  userId: string = 'test-user',
  email: string = 'test@example.com',
  roles: string[] = ['user']
): string {
  if (process.env['NODE_ENV'] === 'production') {
    throw new Error('Test tokens cannot be created in production');
  }

  return authService.createToken(userId, email, roles, '24h');
}

/**
 * Validate admin access
 * Helper function to check if user has admin privileges
 */
export function requireAdmin(userContext: { roles?: string[] }): void {
  if (!userContext.roles?.includes('admin')) {
    throw new UnauthorizedError('Admin access required');
  }
}

/**
 * Validate resource ownership or admin access
 * Helper function to check if user can access a resource
 */
export function requireOwnershipOrAdmin(
  userContext: { userId: string; roles?: string[] },
  resourceOwnerId: string
): void {
  const isOwner = userContext.userId === resourceOwnerId;
  const isAdmin = userContext.roles?.includes('admin');

  if (!isOwner && !isAdmin) {
    throw new UnauthorizedError('Access denied: insufficient permissions');
  }
}