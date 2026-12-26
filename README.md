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
