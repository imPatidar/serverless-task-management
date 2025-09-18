# Serverless Task Management API

A scalable, serverless Task Management API built with AWS Lambda, DynamoDB, and TypeScript. This API provides complete CRUD operations for task management with enterprise-grade security, performance, and testability.

## 🚀 Features

- **Serverless Architecture**: Built on AWS Lambda for automatic scaling
- **TypeScript**: Full type safety and modern JavaScript features
- **DynamoDB**: NoSQL database optimized for performance
- **JWT Authentication**: Secure API access with AWS Cognito
- **File Attachments**: S3 integration for task attachments
- **Workflow Management**: Step Functions for task status transitions
- **Comprehensive Testing**: 80%+ test coverage with Vitest
- **Infrastructure as Code**: Serverless Framework configuration

## 📋 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/tasks` | Create a new task |
| GET | `/tasks` | Get all tasks for user |
| GET | `/tasks/:id` | Get specific task |
| PUT | `/tasks/:id` | Update task |
| DELETE | `/tasks/:id` | Delete task |
| PATCH | `/tasks/:id/status` | Update task status |

## 🛠️ Setup Instructions

### Prerequisites

- Node.js 18+ 
- AWS CLI configured
- Serverless Framework CLI

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd serverless-task-api

# Install dependencies
npm install

# Build the project
npm run build
```

### Development

```bash
# Start development mode with watch
npm run dev

# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Lint code
npm run lint

# Format code
npm run format
```

### Deployment

```bash
# Deploy to development
npm run deploy:dev

# Deploy to production
npm run deploy:prod

# Remove deployment
npm run remove
```

## 🏗️ Architecture

The API follows clean architecture principles with clear separation of concerns:

- **Handlers**: Lambda function entry points
- **Services**: Business logic layer
- **Repositories**: Data access layer
- **Models**: Data models and validation
- **Utils**: Shared utilities and helpers

## 🧪 Testing

The project includes comprehensive testing with:

- Unit tests for business logic
- Integration tests for API endpoints
- Mocked AWS services for isolated testing
- Coverage reporting with 80%+ threshold

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Generate coverage report
npm run test:coverage
```

## 🔒 Security

- JWT token validation with AWS Cognito
- User-scoped data access
- Input validation with Zod schemas
- Secrets management with AWS Secrets Manager
- Least privilege IAM roles

## 📊 Monitoring

- CloudWatch logging for all operations
- Performance metrics and alarms
- Error tracking and alerting
- Request correlation IDs

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Ensure all tests pass
6. Submit a pull request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.