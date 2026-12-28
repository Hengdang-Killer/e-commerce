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

# Frontend Architecture :-

## Cart Architecture :-
Unlike orders, shopping carts contain temporary, frequently modified information. Redis is appropriate for this workload because it provides low-latency reads, writes and expiration.
![](docu-images/cart-architecture.png)

## Redis Data Structure :-
I am using one Redis hash per buyer.
I am using one Redis hash per buyer.

| Property                     | Value                              |
| ---------------------------- | ---------------------------------- |
| Redis key                    | `cart:v1:<userId>`                 |
| Data structure               | Hash                               |
| Hash field                   | Product UUID                       |
| Hash value                   | Quantity                           |
| TTL                          | 30 days from last modification     |
| Maximum distinct products    | 20                                 |
| Maximum quantity per product | 100                                |

## Cart API Contract :-
All endpoints require an authenticated BUYER.
| Method | Endpoint                     | Responsibility           |
| ------ | ---------------------------- | -----------------------  |
| GET    | `/api/cart`                  | Retrieve cart            |
| POST   | `/api/cart/items`            | Add or increment product |
| PATCH  | `/api/cart/items/:productId` | Set quantity             |
| DELETE | `/api/cart/items/:productId` | Remove product           |
| DELETE | `/api/cart`                  | Clear cart               | 

## Checkout Idempotency Lifecycle :-
Since in this project backend supports idempotent order creation the frontend must not generate a new idempotency key on every retry.
![](docu-images/checkout-idempotency-lifecycle.png)

# Deployment :-

## Architecture :-
![](docu-images/deployment-architecture.png)

## Request Flow :-
![](docu-images/deployment-request-flow.png)

## Container Startup Flow :-
![](docu-images/container-startup.png)

