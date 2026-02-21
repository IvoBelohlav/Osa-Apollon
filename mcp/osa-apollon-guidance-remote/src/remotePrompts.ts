import { z } from 'zod';

export function registerPrompts(server: any): void {
  server.registerPrompt(
    'osa_apollon_frontend_change',
    {
      title: 'OSA Apollon Frontend Change',
      description: 'Guardrailed prompt template for OSA Apollon frontend changes.',
      argsSchema: {
        goal: z.string().describe('What you want to change in the frontend'),
      },
    },
    async ({ goal }: { goal: string }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              'You are modifying the OSA Apollon frontend (React + TS + Vite).',
              '',
              `Goal: ${goal}`,
              '',
              'Guardrails:',
              '- Use feature-first structure under frontend/src/features/<feature>/; avoid cross-feature imports.',
              '- Never hardcode user-facing strings; add i18n keys under frontend/src/i18n/messages/{cs,en}/.',
              '- Do not edit generated API client code under frontend/src/api/generated/. Regenerate via npm run api:generate:all.',
              '- Every new functionality needs at least 3 unit tests: happy path, edge case, error case.',
              '',
              'Process:',
              '1. Find the closest existing pattern in a similar feature and follow it.',
              '2. Implement minimal changes first; keep files < 500 lines (split if needed).',
              '3. Run: cd frontend && npm run lint && npm run test (and build if needed).',
            ].join('\n'),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'osa_apollon_backend_change',
    {
      title: 'OSA Apollon Backend Change',
      description: 'Guardrailed prompt template for OSA Apollon backend changes.',
      argsSchema: {
        goal: z.string().describe('What you want to change in the backend'),
      },
    },
    async ({ goal }: { goal: string }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              'You are modifying the OSA Apollon backend (.NET 8 modular monolith, ASP.NET Core).',
              '',
              `Goal: ${goal}`,
              '',
              'Guardrails:',
              '- backend/Api/Specifications/monolith.swagger.json is generated output; do not hand-edit it.',
              '- Keep module changes within backend/Modules/<Module>/ and shared cross-cutting concerns in Core/Infrastructure/Host.',
              '- Do not edit generated frontend API client code under frontend/src/api/generated/.',
              '- Database schema behavior is managed through backend/Infrastructure/OSA.Backend.Infrastructure/Schema and Oracle init scripts.',
              '- Every new functionality needs at least 3 tests: happy path, edge case, error case.',
              '',
              'Process:',
              '1. Implement backend changes in module/host code.',
              '2. Regenerate API contract: cd backend && dotnet build Host/OSA.Backend.Host/OSA.Backend.Host.csproj.',
              '3. Regenerate frontend API client: cd frontend && npm run api:generate:all.',
              '4. Verify backend tests: cd backend && dotnet test tests/OSA.Backend.Tests/OSA.Backend.Tests.csproj -c Release.',
            ].join('\n'),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'osa_apollon_openapi_change',
    {
      title: 'OSA Apollon OpenAPI Change',
      description: 'Guardrailed prompt template for OpenAPI-first changes.',
      argsSchema: {
        goal: z.string().describe('What you want to change in the OpenAPI contract'),
      },
    },
    async ({ goal }: { goal: string }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              'You are changing the OSA Apollon API contract.',
              '',
              `Goal: ${goal}`,
              '',
              'Guardrails:',
              '- backend/Api/Specifications/monolith.swagger.json is generated; do not edit it manually.',
              '- Do not edit generated code in frontend/src/api/generated/.',
              '',
              'Process:',
              '1. Update source API definitions/controllers (typically under backend/Modules and backend/Api/Specifications/OSA_*_BE when needed).',
              '2. Regenerate backend swagger output: cd backend && dotnet build Host/OSA.Backend.Host/OSA.Backend.Host.csproj.',
              '3. Regenerate frontend client: cd frontend && npm run api:generate:all.',
              '4. Update implementations and tests (happy, edge, error).',
            ].join('\n'),
          },
        },
      ],
    }),
  );
}
