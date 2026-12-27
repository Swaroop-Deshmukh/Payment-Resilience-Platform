# Distributed Payment Processing & Transaction Resilience Platform

Phase 1: Initial Spring Boot backend with Java 21, Maven, PostgreSQL connectivity, and a `/api/health` endpoint.

## Prerequisites
- Java 21
- Maven 3.9+
- PostgreSQL 19 running on `localhost:5433`

## Database Setup
Create the database in PostgreSQL (if it does not exist yet):
```sql
CREATE DATABASE payment_platform;
```

## Configuration (Environment Variables)
Database credentials are **never** hardcoded. Set these environment variables before running the application:

| Variable | Default | Description |
| :--- | :--- | :--- |
| `DB_HOST` | `localhost` | PostgreSQL host |
| `DB_PORT` | `5433` | PostgreSQL port |
| `DB_NAME` | `payment_platform` | Database name |
| `DB_USER` | `postgres` | Database username |
| `DB_PASSWORD` | *(none)* | Database password (required) |

Example in PowerShell:
```powershell
$env:DB_PASSWORD = "your_postgres_password"
```

## Running the Application
```powershell
mvn spring-boot:run
```
Once started, test the health endpoint:
```powershell
Invoke-RestMethod http://localhost:8080/api/health
```
Expected response:
```json
{
  "status": "UP",
  "service": "payment-resilience-platform"
}
```

## Running Tests
```powershell
mvn test
```

## Phase 8: Resilience, Recovery & Reconciliation
- **Outbox Retry & Dead-Letter Policy:** Failed Kafka publications use exponential backoff with jitter (`app.outbox.base-backoff-ms`, `app.outbox.max-backoff-ms`) up to `app.outbox.max-retries` (default `5`), then transition to `DEAD_LETTER`.
- **Kafka Delivery Guarantees:** At-least-once delivery with idempotent consumption (`processed_events` `ON CONFLICT DO NOTHING`) and `consumer_dead_letters` for malformed or permanently failing messages.
- **Reconciliation:** `ReconciliationService` records `reconciliation_runs` and `reconciliation_mismatches` without ever mutating wallet balances or ledger entries.
- **Admin Recovery APIs (`/api/admin/recovery/**`, `ADMIN` role required):**
  - `GET /api/admin/recovery/outbox/failed`
  - `POST /api/admin/recovery/outbox/{id}/retry`
  - `GET /api/admin/recovery/consumer-dead-letters`
  - `POST /api/admin/recovery/reconciliation/run`
  - `GET /api/admin/recovery/reconciliation/runs`
  - `GET /api/admin/recovery/reconciliation/runs/{runId}/mismatches`
