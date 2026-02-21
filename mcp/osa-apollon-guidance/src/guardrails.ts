export type GuardrailWarning = {
  code: string;
  message: string;
  suggestion?: string;
};

export type GuardrailsReport = {
  warnings: GuardrailWarning[];
};

export function checkGuardrails(touchedPaths: string[]): GuardrailsReport {
  const normalized = touchedPaths
    .map((p) => normalizePath(p))
    .filter((p) => p !== '');

  const warnings: GuardrailWarning[] = [];

  const has = (prefix: string) => normalized.some((p) => p === prefix || p.startsWith(`${prefix}/`));

  if (has('frontend/src/api/generated')) {
    warnings.push({
      code: 'GENERATED_CODE_EDIT',
      message: 'Detected touched paths under frontend/src/api/generated (generated code).',
      suggestion:
        'Do not edit generated code. Regenerate it via `cd frontend && npm run api:generate:all` after backend API contract updates.',
    });
  }

  if (has('backend/Api/Specifications/monolith.swagger.json')) {
    warnings.push({
      code: 'GENERATED_CONTRACT_EDIT',
      message: 'Detected direct edits to backend/Api/Specifications/monolith.swagger.json (generated contract).',
      suggestion:
        'Do not hand-edit monolith swagger output. Rebuild host to regenerate: `cd backend && dotnet build Host/OSA.Backend.Host/OSA.Backend.Host.csproj`.',
    });
  }

  if (has('backend/Api/Specifications')) {
    warnings.push({
      code: 'OPENAPI_REGEN',
      message: 'Backend API specification files were touched.',
      suggestion:
        'After API changes: regenerate backend contract and frontend client via `cd backend && dotnet build Host/OSA.Backend.Host/OSA.Backend.Host.csproj` and `cd frontend && npm run api:generate:all`.',
    });
  }

  if (has('backend/Infrastructure/OSA.Backend.Infrastructure/Schema')) {
    warnings.push({
      code: 'SCHEMA_MIGRATION_CHANGED',
      message: 'Schema migration infrastructure files were touched.',
      suggestion:
        'Verify migration behavior with tests and startup migration settings (`Database__EnableSchemaMigrations`).',
    });
  }

  if (has('backend/docker/oracle/init')) {
    warnings.push({
      code: 'ORACLE_INIT_SCRIPT_CHANGED',
      message: 'Oracle initialization scripts were touched.',
      suggestion:
        'Init scripts affect new database bootstrap only. Validate against existing migration workflow before relying on init script changes.',
    });
  }

  if (normalized.some((p) => p.startsWith('frontend/src/') && (p.endsWith('.ts') || p.endsWith('.tsx')))) {
    warnings.push({
      code: 'I18N_NO_HARDCODED_TEXT',
      message: 'Frontend source files were touched.',
      suggestion:
        'Do not hardcode user-facing strings; add i18n keys under frontend/src/i18n/messages/{cs,en}/ and use translation helpers.',
    });
  }

  return { warnings };
}

function normalizePath(p: string): string {
  let out = p.trim().replaceAll('\\', '/');
  while (out.startsWith('./')) out = out.slice(2);
  while (out.startsWith('/')) out = out.slice(1);
  return out;
}
