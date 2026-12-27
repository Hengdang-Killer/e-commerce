# Architecture :-

## Architecture Diagram :-
![](docu-images/main-architecture.png)

## Flow Diagram :-
![](docu-images/flow-diagram.png)

## Working :-
1. The React application sends requests to the API Gateway.
2. The gateway authenticates requests and applies Redis-based rate limiting.
3. The Auth Service handles registration, login, JWTs, and role validation.
4. The Catalog Service handles products and inventory.
5. The Order Service handles order creation, inventory reservation, and idempotency.
6. BullMQ processes asynchronous order and notification jobs.
7. Socket.IO sends real-time order updates to the frontend.
8. Kafka provides an event-streaming demonstration for order events.
9. Prometheus and Grafana monitor application performance.

## ER Diagram :-
![](docu-images/er-diagram.png)

# Authentication and Authorization :-

## Architecture
![](docu-images/authn-authz%20model.png)

## Flow Diagram
![](docu-images/authN-authZ-flow.png)

# Product Management :-

## Architecture :-
![](docu-images/product-arch.png)

## Product APIs :-
![](docu-images/product-api.png)

# Order Management :-

## Flow Diagram :-
![](docu-images/order-sequence.png)

## Order State Transitions :-
![](docu-images/order-state-transitions.png)

## Inventory Reservation Lifecycle :-
![](docu-images/order-inventory-lifecycle.png)

## API Endpoints :-
![](docu-images/product-api.png)

# Event-Driven Integration :-

## Event Processing Sequence :-
![](docu-images/event-sequence.png)

## Kafka Topics :-
|------------------------------|------------|
|  Topic	                   |  Partitions|
|ecommerce.order-events.v1	   |      3     |
|ecommerce.order-events.dlq.v1 |	  1	    |
|------------------------------|------------|

## Consumer Failure Handling :-
![](docu-images/kafka-failure-handling.png)

## Socket.IO Architecture :-
![](docu-images/websocket-infrastructure.png)

## Worker Shutdown Sequence :-
![](docu-images/worker-shutdown-sequence.png)

## Failed BullMQ job retry script :-
Failed jobs should remain inspectable. I am not silently deleting a failed business operation.

Creating a controlled operator script that retries failed jobs in small batches in <mark>apps/api/src/scripts/retry-failed-jobs.ts</mark>

### Inspect failed notification jobs :-
```pnpm --filter @ecommerce/api jobs:retry notifications```

#### Retry after resolving the root cause :-
```pnpm --filter @ecommerce/api jobs:retry notifications --confirm```

### Inspect failed expiration jobs :-
```pnpm --filter @ecommerce/api jobs:retry reservation-expiry```

### Retry :-
```pnpm --filter @ecommerce/api jobs:retry reservation-expiry --confirm```

The script processes a maximum of 100 failed jobs per execution to avoid flooding Redis and the workers during recovery.