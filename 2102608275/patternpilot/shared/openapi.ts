export function buildOpenApiSpec(serverUrl: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'PatternPilot Public API',
      version: '1.0.0',
      description:
        'Beginner-friendly API for identifying software design patterns, recommending solutions, spotting anti-patterns, and refactoring messy code.',
    },
    servers: [{ url: serverUrl, description: 'PatternPilot API Server' }],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'x-api-key',
          description: 'API key listed in the server API_KEYS environment variable.',
        },
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          required: ['error'],
          properties: {
            error: {
              type: 'object',
              required: ['code', 'message'],
              properties: {
                code: { type: 'string', example: 'INVALID_INPUT' },
                message: {
                  type: 'string',
                  example: 'Please provide valid code under 6,000 characters.',
                },
              },
            },
          },
        },
        Language: {
          type: 'string',
          enum: ['Python', 'Java', 'JavaScript', 'C++'],
        },
      },
    },
    paths: {
      '/api/v1/health': {
        get: {
          summary: 'Health check',
          description: 'Returns server status and API version. No API key required.',
          responses: {
            '200': {
              description: 'Service is healthy',
              content: {
                'application/json': {
                  example: { status: 'ok', service: 'PatternPilot API', version: '1.0.0' },
                },
              },
            },
          },
        },
      },
      '/api/v1/patterns': {
        get: {
          summary: 'List all 23 Gang of Four design patterns',
          description:
            'Returns all classic design patterns grouped with plain-English summaries and analogies. No API key required.',
          responses: {
            '200': {
              description: 'List of 23 design patterns',
            },
          },
        },
      },
      '/api/v1/identify': {
        post: {
          summary: 'Identify the design pattern in code',
          security: [{ ApiKeyAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['code', 'language'],
                  properties: {
                    code: { type: 'string', maxLength: 6000 },
                    language: { $ref: '#/components/schemas/Language' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Pattern identified successfully' },
            '400': { description: 'Invalid input' },
            '401': { description: 'Missing API key' },
            '403': { description: 'Invalid API key' },
            '422': { description: 'Input is not valid source code' },
            '429': { description: 'Rate limit exceeded (20 requests per minute)' },
            '500': { description: 'Internal or AI parsing error' },
          },
        },
      },
      '/api/v1/recommend': {
        post: {
          summary: 'Recommend design patterns for a problem',
          security: [{ ApiKeyAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['problem'],
                  properties: {
                    problem: { type: 'string', maxLength: 2000 },
                    language: { $ref: '#/components/schemas/Language' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Recommendations generated successfully' },
            '400': { description: 'Invalid input' },
            '401': { description: 'Missing API key' },
            '403': { description: 'Invalid API key' },
            '422': { description: 'Input is not a valid software design problem' },
            '429': { description: 'Rate limit exceeded' },
            '500': { description: 'Internal or AI parsing error' },
          },
        },
      },
      '/api/v1/antipatterns': {
        post: {
          summary: 'Find anti-patterns and bad habits in code',
          security: [{ ApiKeyAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['code', 'language'],
                  properties: {
                    code: { type: 'string', maxLength: 6000 },
                    language: { $ref: '#/components/schemas/Language' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Anti-patterns analyzed successfully' },
            '400': { description: 'Invalid input' },
            '401': { description: 'Missing API key' },
            '403': { description: 'Invalid API key' },
            '422': { description: 'Input is not valid source code' },
            '429': { description: 'Rate limit exceeded' },
            '500': { description: 'Internal or AI parsing error' },
          },
        },
      },
      '/api/v1/refactor': {
        post: {
          summary: 'Refactor messy code using a chosen pattern',
          security: [{ ApiKeyAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['code', 'language', 'pattern'],
                  properties: {
                    code: { type: 'string', maxLength: 6000 },
                    language: { $ref: '#/components/schemas/Language' },
                    pattern: { type: 'string', maxLength: 100 },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Refactored code generated successfully' },
            '400': { description: 'Invalid input' },
            '401': { description: 'Missing API key' },
            '403': { description: 'Invalid API key' },
            '422': { description: 'Input is not valid source code' },
            '429': { description: 'Rate limit exceeded' },
            '500': { description: 'Internal or AI parsing error' },
          },
        },
      },
    },
  };
}
