# Vehicle Operations · Mercedes-Benz developer test

An operations dashboard for vehicle orders, written in Next.js Pages Router, TypeScript, Material UI and PostgreSQL. Orders, vehicles, customer search and reports are available from the dashboard navigation. Open Vehicles to browse the catalog or add a vehicle. The Excel download on Reports exports the same rows displayed in the table.

## Run locally

Use Node.js 24 and Docker Compose. The full setup and test suite were verified on Node.js 24.16.0.

```sh
docker compose up -d
docker compose exec -T postgres pg_isready -U admin -d database
npm ci
npm run dev
```

Open [the dashboard](http://localhost:3000). If PostgreSQL is still initializing, rerun the readiness command after startup completes. The Compose database is reachable on `127.0.0.1:5555` for local development. The development defaults match Compose. For another database, set `DATABASE_URL` or the standard `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD` and `PGDATABASE` variables.

On a fresh database PostgreSQL runs the seed and integrity SQL automatically. If you already initialized the database from the starter, apply the integrity SQL once:

```sh
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U admin -d database < init-db/migrate-order-integrity.sql
```

The migration keeps the latest current history entry per order, enforces one current entry, indexes tag names case-insensitively, and advances the vehicle ID sequence beyond the seed IDs.

## API

| Method and path | Behavior |
| --- | --- |
| `GET /api/orders` | Returns one row per order with customer, vehicle, tags, order date, status and status date. |
| `GET /api/product-descriptions` | Returns album titles used as description suggestions in the form. |
| `GET /api/products` | Returns the vehicle catalog, newest IDs first, with descriptions and tags. |
| `POST /api/products` | Creates a vehicle and its tags. Send `model`, `description`, `year`, `gears` and an optional `tags` array. The trimmed description must equal a title from JSONPlaceholder's albums endpoint, including case. |
| `PATCH /api/orders/:orderId/status` | Send `action` (`advance` or `cancel`) and `expectedStatus`. A stale status or unavailable transition returns 409. |
| `GET /api/orders/search` | Supports `model`, `description`, repeated `tags`, `startDate`, `endDate` and `gears`. Returns each matching customer and their matching order IDs. |
| `GET /api/orders/report` | Returns non-empty groups by vehicle ID, order year and month, and current status. |

Write requests use `Content-Type: application/json`. Validation errors include an error code, message and field where applicable.

```text
GET /api/orders/search?model=GLA&tags=SUV&tags=Coupe&gears=6
PATCH /api/orders/36/status  {"action":"advance","expectedStatus":"Pending"}
POST /api/products          {"model":"GLC","description":"quidem molestiae enim","year":2024,"gears":8,"tags":["SUV"]}
```

The order lifecycle is Pending → Shipped → Delivered. Pending or shipped orders may be cancelled. Delivered and cancelled orders are final. Creating a vehicle adds it to the catalog. Orders appear after a customer has placed an order for that vehicle.

Search matches the model exactly, the description by case-insensitive substring, and the gear count exactly. All supplied filters must match the same order. Tags match any supplied tag, ignoring case. Date filters use UTC calendar days with an inclusive start and exclusive end. The report includes the current UTC calendar month and the preceding eleven months. It counts each order once using its order date and current status.

## Quality checks

```sh
npm run lint
npm run typecheck
npm test -- --runInBand
npm run build
TEST_DATABASE_URL=postgresql://admin:password@127.0.0.1:5555/database npm run test:integration
```

The PostgreSQL suite uses a disposable schema and leaves existing order data alone. It verifies seed repair, joins, product creation, rollback, concurrent status changes, customer filters and report boundaries. The other suites cover API contracts, album provider errors and the dashboard interactions.

## Structure

- `src/pages` contains the dashboard entry point and thin Next.js API handlers.
- `src/features` contains UI and shared order actions, grouped by workflow.
- `src/server` contains input parsing, order queries and product creation.
- `src/database` contains the database pool and transaction helper.
- `init-db` contains the original data and integrity migration.

## Cloud deployment

Provide the actual managed PostgreSQL URL and credentials through the hosting platform's secret configuration at deployment time. Keep PostgreSQL on a private network. Configure API authentication and authorization before making the application accessible to other users. The local assessment does not define user accounts or permissions.
