## Summary

Describe the change and why it improves AgentGate.

## Related Issue

Closes #(issue)

## Type of Change

- [ ] Bug fix (non-breaking change fixing an issue)
- [ ] New feature (non-breaking change adding functionality)
- [ ] Security hardening / policy update
- [ ] UI / Tactical HUD enhancement
- [ ] Documentation / OpenAPI specification update

## Verification Checklist

- [ ] `npm run verify` passes locally (backend & frontend typecheck, tests, lint, builds)
- [ ] Security invariants preserved (`AUTH_MODE=oidc` fails closed, audit isolation intact, zero secrets committed)
- [ ] `backend/openapi.yaml` updated and validated (if API contracts changed)
- [ ] Documentation updated (`README.md`, `CHANGELOG.md`, or `docs/ARCHITECTURE.md` if applicable)
- [ ] Screenshots attached (for UI changes)
