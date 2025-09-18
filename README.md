# Serverless Task Management API

A production-ready, scalable serverless Task Management API built with AWS Lambda, DynamoDB, and TypeScript. This enterprise-grade solution provides complete CRUD operations for task management with comprehensive security, performance optimization, and extensive testing coverage.

## 🚀 Features

### Core Functionality
- **Complete CRUD Operations**: Create, read, update, and delete tasks with full validation
- **Task Status Management**: Workflow-driven status transitions (pending → in-progress → completed)
- **File Attachments**: S3 integration for secure file uploads and management
- **Pagination Support**: Efficient pagination for large datasets with cursor-based navigation
- **Bulk Operations**: Batch task creation and management for improved performance

### Technical Excellence
- **Serverless Architecture**: Built on AWS Lambda for automatic scaling and cost optimization
- **TypeScript**: Full type safety with strict compilation settings
- **Clean Architecture**: Layered design with clear separation of concerns
- **Comprehensive Testing**: 80%+ test coverage with unit and integration tests
- **Performance Optimized**: Single-table DynamoDB design with efficient access patterns

### Security & Compliance
- **JWT Authentication**: Secure API access with AWS Cognito integration
- **Role-Based Access Control**: Fine-grained permissions and user authorization
- **Input Validation**: Comprehensive request validation using Zod schemas
- **Secrets Management**: AWS Secrets Manager integration for sensitive data
- **Audit Logging**: Complete request/response logging with correlation IDs

### DevOps & Monitoring
- **Infrastructure as Code**: Serverless Framework configuration for reproducible deployments
- **CloudWatch Integration**: Centralized logging and monitoring
- **Health Checks**: Built-in service health monitoring
- **Error Handling**: Structured error responses with proper HTTP status codes
- **Performance Metrics**: Request timing and performance monitoring

## 📋 API Endpoints

### Task Management
| Method | Endpoint | Description | Authentication |
|--------|----------|-------------|----------------|
| POST | `/tasks` | Create a new task | Required |
| GET | `/tasks` | Get all tasks for authenticated user | Required |
| GET | `/tasks/:id` | Get specific task by ID | Required |
| PUT | `/tasks/:id` | Update entire task | Required |
| PATCH | `/tasks/:id/status` | Update only task status | Required |
| DELETE | `/tasks/:id` | Delete task | Required |

### Query Parameters (GET /tasks)
- `limit`: Number of tasks to return (1-100, default: 20)
- `nextToken`: Pagination cursor for next page
- `status`: Filter by task status (pending, in-progress, completed)

### Request/Response Examples

#### Create Task
```bash
POST /tasks
Authorization: Bearer <jwt-token>
Content-Type: application/json

{
  "title": "Complete project documentation",
  "description": "Write comprehensive API documentation",
  "status": "pending"
}
```

#### Response
```json
{
  "success": true,
  "data": {
    "userId": "user-123",
    "taskId": "550e8400-e29b-41d4-a716-446655440000",
    "title": "Complete project documentation",
    "description": "Write comprehensive API documentation",
    "status": "pending",
    "createdAt": "2023-12-01T10:00:00.000Z",
    "updatedAt": "2023-12-01T10:00:00.000Z",
    "attachments": []
  }
}
```

## 🏗️ Architecture

### System Architecture
```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   API Gateway   │────│  Lambda Functions │────│    DynamoDB     │
│                 │    │                  │    │                 │
│ • Rate Limiting │    │ • Task Handlers  │    │ • Single Table  │
│ • Authentication│    │ • Auth Service   │    │ • GSI Indexes   │
│ • Request/Resp  │    │ • Validation     │    │ • Auto Scaling  │
└─────────────────┘    └──────────────────┘    └─────────────────┘
         │                       │                       │
         │              ┌──────────────────┐            │
         │              │   Step Functions │            │
         │              │                  │            │
         │              │ • Workflow Mgmt  │            │
         │              │ • Status Transit │            │
         │              └──────────────────┘            │
         │                       │                       │
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   CloudWatch    │    │       S3         │    │   AWS Cognito   │
│                 │    │                  │    │                 │
│ • Logging       │    │ • File Storage   │    │ • User Auth     │
│ • Monitoring    │    │ • Attachments    │    │ • JWT Tokens    │
│ • Alerting      │    │ • Pre-signed URLs│    │ • User Mgmt     │
└─────────────────┘    └──────────────────┘    └─────────────────┘
```

### Code Architecture
```
src/
├── handlers/           # Lambda function entry points
│   ├── tasks/         # Task CRUD operations
│   ├── auth/          # Authentication handlers
│   └── workflows/     # Step Functions handlers
├── services/          # Business logic layer
│   ├── taskService.ts # Core task operations
│   ├── authService.ts # Authentication & authorization
│   └── s3Service.ts   # File management
├── repositories/      # Data access layer
│   └── taskRepository.ts # DynamoDB operations
├── models/           # Data models and validation
│   ├── task.ts       # Task entity model
│   └── apiResponse.ts # Response formatting
├── utils/            # Shared utilities
│   ├── validation.ts # Input validation schemas
│   ├── logger.ts     # Structured logging
│   ├── errors.ts     # Error handling
│   └── constants.ts  # Configuration constants
└── types/            # TypeScript type definitions
    └── index.ts      # Shared interfaces and types
```

### Data Model

#### DynamoDB Table Design
```
Table: Tasks
├── PK: userId (Partition Key)
├── SK: taskId (Sort Key)
├── Attributes:
│   ├── title (String, required)
│   ├── description (String, optional)
│   ├── status (String, enum)
│   ├── createdAt (String, ISO 8601)
│   ├── updatedAt (String, ISO 8601)
│   └── attachments (List of Strings)
└── GSI1: Status Index
    ├── GSI1PK: status
    └── GSI1SK: createdAt
```

#### Access Patterns
1. **Get user tasks**: Query by userId (PK)
2. **Get specific task**: Query by userId (PK) + taskId (SK)
3. **Get tasks by status**: Query GSI1 by status
4. **Paginated queries**: Using LastEvaluatedKey

## 🛠️ Setup Instructions

### Prerequisites
- **Node.js 18+** with npm
- **AWS CLI** configured with appropriate credentials
- **Serverless Framework CLI** (`npm install -g serverless`)
- **AWS Account** with permissions for Lambda, DynamoDB, S3, API Gateway

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd serverless-task-api

# Install dependencies
npm install

# Install development dependencies
npm install --save-dev

# Build the project
npm run build
```

### Environment Configuration

Create environment-specific configuration:

```bash
# Development environment
export AWS_REGION=us-east-1
export TASKS_TABLE=serverless-task-api-tasks-dev
export S3_BUCKET=serverless-task-api-attachments-dev
export JWT_SECRET=your-development-jwt-secret

# Production environment
export AWS_REGION=us-east-1
export TASKS_TABLE=serverless-task-api-tasks-prod
export S3_BUCKET=serverless-task-api-attachments-prod
export JWT_SECRET=your-production-jwt-secret
```

### Development Workflow

```bash
# Development mode with file watching
npm run dev

# Run linting
npm run lint
npm run lint:fix

# Format code
npm run format

# Run tests
npm test
npm run test:coverage
npm run test:ui

# Build for production
npm run build
```

### Deployment

```bash
# Deploy to development environment
npm run deploy:dev

# Deploy to production environment
npm run deploy:prod

# View deployment logs
npm run logs -- --function createTask

# Remove deployment
npm run remove
```

## 🧪 Testing Strategy

### Test Coverage
- **Unit Tests**: Business logic, validation, models
- **Integration Tests**: API endpoints, database operations
- **Mock Testing**: AWS services, external dependencies
- **Coverage Target**: 80%+ across all metrics

### Test Structure
```
src/
├── models/__tests__/
│   └── task.test.ts          # Task model unit tests
├── services/__tests__/
│   ├── taskService.test.ts   # Business logic tests
│   └── authService.test.ts   # Authentication tests
├── repositories/__tests__/
│   └── taskRepository.test.ts # Data access tests
├── handlers/__tests__/
│   └── auth/
│       └── authorizer.test.ts # Lambda authorizer tests
└── utils/__tests__/
    └── validation.test.ts     # Validation logic tests
```

### Running Tests

```bash
# Run all tests
npm test

# Run specific test file
npm test -- src/models/__tests__/task.test.ts

# Run tests with coverage
npm run test:coverage

# Run tests in watch mode
npm test -- --watch

# Run tests with UI
npm run test:ui
```

### Test Examples

```typescript
// Unit test example
describe('TaskService', () => {
  it('should create task with valid input', async () => {
    const request = {
      title: 'Test Task',
      description: 'Test Description'
    };
    
    const result = await taskService.createTask(request, userContext);
    
    expect(result.title).toBe('Test Task');
    expect(result.status).toBe('pending');
  });
});

// Integration test example
describe('Task API', () => {
  it('should create and retrieve task', async () => {
    const createResponse = await request(app)
      .post('/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Integration Test' });
    
    expect(createResponse.status).toBe(201);
    
    const getResponse = await request(app)
      .get(`/tasks/${createResponse.body.data.taskId}`)
      .set('Authorization', `Bearer ${token}`);
    
    expect(getResponse.status).toBe(200);
    expect(getResponse.body.data.title).toBe('Integration Test');
  });
});
```

## 🔒 Security Implementation

### Authentication Flow
1. **User Registration/Login**: AWS Cognito handles user management
2. **JWT Token Generation**: Cognito issues JWT tokens
3. **API Gateway Authorization**: Lambda authorizer validates tokens
4. **Request Processing**: User context extracted and validated
5. **Resource Access Control**: User can only access their own tasks

### Security Features

#### Input Validation
```typescript
// Zod schema validation
const CreateTaskSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
  status: z.enum(['pending', 'in-progress', 'completed'])
});
```

#### Error Sanitization
```typescript
// Production error handling
if (process.env.NODE_ENV === 'production') {
  // Hide internal error details
  return { message: 'Internal server error' };
} else {
  // Show detailed errors in development
  return { message: error.message, stack: error.stack };
}
```

#### Secrets Management
```typescript
// AWS Secrets Manager integration
const secret = await secretsManager.getSecretValue({
  SecretId: 'prod/task-api/jwt-secret'
}).promise();
```

## 📊 Monitoring & Observability

### CloudWatch Integration
- **Structured Logging**: JSON-formatted logs with correlation IDs
- **Performance Metrics**: Request duration, memory usage, cold starts
- **Error Tracking**: Automatic error logging with stack traces
- **Custom Metrics**: Business metrics like task creation rates

### Logging Example
```typescript
logger.info('Task created successfully', {
  taskId: task.taskId,
  userId: userContext.userId,
  duration: '150ms',
  requestId: 'req-123'
});
```

### Health Checks
```typescript
// Service health monitoring
app.get('/health', async (req, res) => {
  const health = await Promise.all([
    taskService.healthCheck(),
    authService.healthCheck(),
    repository.healthCheck()
  ]);
  
  res.json({
    status: health.every(h => h.healthy) ? 'healthy' : 'unhealthy',
    services: health
  });
});
```

## 🚀 Performance Optimization

### DynamoDB Optimization
- **Single-table design** for reduced latency
- **Efficient access patterns** with proper key design
- **Global Secondary Indexes** for query flexibility
- **Connection pooling** for Lambda functions

### Lambda Optimization
- **Minimal cold starts** with optimized bundle size
- **Connection reuse** across invocations
- **Memory optimization** based on workload analysis
- **Concurrent execution** limits for cost control

### Caching Strategy
- **API Gateway caching** for read-heavy operations
- **Lambda memory caching** for frequently accessed data
- **CloudFront distribution** for static assets

## 🔧 Configuration Management

### Environment Variables
```bash
# Core configuration
AWS_REGION=us-east-1
TASKS_TABLE=serverless-task-api-tasks
S3_BUCKET=serverless-task-api-attachments
JWT_SECRET=your-jwt-secret

# Feature flags
ENABLE_WORKFLOWS=true
ENABLE_FILE_UPLOADS=true
MAX_TASKS_PER_USER=1000

# Performance tuning
LAMBDA_TIMEOUT=30
LAMBDA_MEMORY=512
DYNAMO_READ_CAPACITY=5
DYNAMO_WRITE_CAPACITY=5
```

### Serverless Configuration
```yaml
# serverless.yml
service: serverless-task-api
provider:
  name: aws
  runtime: nodejs18.x
  environment:
    TASKS_TABLE: ${self:service}-tasks-${self:provider.stage}
    S3_BUCKET: ${self:service}-attachments-${self:provider.stage}
functions:
  createTask:
    handler: src/handlers/tasks/create.handler
    events:
      - http:
          path: /tasks
          method: post
          authorizer: auth
```

## 🤝 Contributing

### Development Guidelines
1. **Code Style**: Follow TypeScript best practices with ESLint/Prettier
2. **Testing**: Maintain 80%+ test coverage for all new code
3. **Documentation**: Update README and inline documentation
4. **Security**: Follow OWASP guidelines for secure coding
5. **Performance**: Consider scalability in all implementations

### Pull Request Process
1. Fork the repository and create a feature branch
2. Implement changes with comprehensive tests
3. Run full test suite and ensure all tests pass
4. Update documentation for any API changes
5. Submit pull request with detailed description
6. Address code review feedback
7. Merge after approval and CI/CD validation

### Code Review Checklist
- [ ] Code follows TypeScript best practices
- [ ] All tests pass with adequate coverage
- [ ] Security considerations addressed
- [ ] Performance implications considered
- [ ] Documentation updated
- [ ] Error handling implemented
- [ ] Logging added for debugging

## 📚 Additional Resources

### AWS Services Documentation
- [AWS Lambda Developer Guide](https://docs.aws.amazon.com/lambda/)
- [DynamoDB Developer Guide](https://docs.aws.amazon.com/dynamodb/)
- [API Gateway Developer Guide](https://docs.aws.amazon.com/apigateway/)
- [AWS Cognito Documentation](https://docs.aws.amazon.com/cognito/)

### Development Tools
- [Serverless Framework](https://www.serverless.com/framework/docs/)
- [Vitest Testing Framework](https://vitest.dev/)
- [Zod Validation Library](https://zod.dev/)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

For support and questions:
- Create an issue in the GitHub repository
- Check existing documentation and examples
- Review the troubleshooting section below

### Troubleshooting

#### Common Issues
1. **Build Failures**: Ensure Node.js 18+ and all dependencies installed
2. **Test Failures**: Check AWS credentials and environment variables
3. **Deployment Issues**: Verify Serverless Framework configuration
4. **Authentication Errors**: Confirm JWT secret and Cognito setup

#### Debug Commands
```bash
# Check TypeScript compilation
npm run build

# Validate serverless configuration
serverless print

# Test AWS credentials
aws sts get-caller-identity

# Check service logs
serverless logs --function createTask --tail
```