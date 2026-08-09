# REAL SALES RC security review

## Scope

This review covers the local advisor loop, BusinessPack isolation, release gates,
test fixtures, environment handling, and external-service boundaries.

## Findings

- HTTP acceptance uses a clearly named disposable customer, writes only to that
  fixture, removes its records and customer, and proves `lead-001` unchanged.
- The fixture-isolation gate proves no disposable customer or record remains.
- Preflight reads only `DATABASE_URL`, keeps it process-local, and never prints the
  URL, password, query parameters, or raw parser/database errors.
- Dify remains disabled. Acceptance uses no real AI provider or production API.
- Draft creation does not write a WeCom input and does not send automatically.
- Battle-record persistence remains behind explicit human confirmation.
- No Prisma schema, migration, seed, PostgreSQL configuration, or environment file
  is changed by the release verification workflow.

## Accepted read boundary

The gates read the approved local `marketclaw_core` BusinessPack, customer,
arsenal, reply-phrase, and battle-record state to validate product behavior. Raw
customer communication and secrets are not written to gate logs.

## Residual risks

- Some legacy CNAS-first wording remains in product-specific fallback branches.
  The centralized signal contract and metadata ranking reduce this coupling, but
  a future BusinessPack must still pass the documented acceptance template.
- Browser smoke writes ignored screenshots and a JSON report under
  `acceptance-artifacts`; these are local diagnostic artifacts, not source changes.
