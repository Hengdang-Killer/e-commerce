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