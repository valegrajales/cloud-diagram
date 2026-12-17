# Polyglot persistence

Confirmed simulation. Use only these facts. Reference: https://learn.microsoft.com/en-us/azure/architecture/databases/idea/combine-relational-nosql

Owners: workload = Workload team; platform = Platform team; consumer = Consumers; team-profile = Profile team; team-session = Session team; team-catalog = Catalog team; team-cart = Cart team; team-orders = Orders team; team-inventory = Inventory team; team-payments = Payments team.

## Boundaries

No boundary placement is specified.

## Confirmed components

- clients: Client applications; kind actor; owner consumer; scopes none; responsibility: Call domain APIs.
- apim: API gateway; exact product azure.apim; owner workload; scopes none; responsibility: Route to seven domain services. Configuration: {"mode":"none","tier":"standard"}.
- domains: Seven domain services; kind summary; owner workload; scopes none; responsibility: Four NoSQL and three relational owners. Summary members: profile, session, catalog, cart, orders, inventory, payments; detail view domain-services.
- profile: Profile service; kind application; owner team-profile; scopes none; responsibility: Own its domain data exclusively.
- profile-store: Profile data; exact product azure.cosmos-db; owner team-profile; scopes none; responsibility: Private domain persistence. Configuration: {"persists":true}.
- session: Session service; kind application; owner team-session; scopes none; responsibility: Own its domain data exclusively.
- session-store: Session data; exact product azure.cosmos-db; owner team-session; scopes none; responsibility: Private domain persistence. Configuration: {"persists":true}.
- catalog: Catalog service; kind application; owner team-catalog; scopes none; responsibility: Own its domain data exclusively.
- catalog-store: Catalog data; exact product azure.cosmos-db; owner team-catalog; scopes none; responsibility: Private domain persistence. Configuration: {"persists":true}.
- cart: Cart service; kind application; owner team-cart; scopes none; responsibility: Own its domain data exclusively.
- cart-store: Cart data; exact product azure.cosmos-db; owner team-cart; scopes none; responsibility: Private domain persistence. Configuration: {"persists":true}.
- orders: Orders service; kind application; owner team-orders; scopes none; responsibility: Own its domain data exclusively.
- orders-store: Orders data; exact product azure.sql-database; owner team-orders; scopes none; responsibility: Private domain persistence. Configuration: {"persists":true}.
- inventory: Inventory service; kind application; owner team-inventory; scopes none; responsibility: Own its domain data exclusively.
- inventory-store: Inventory data; exact product azure.sql-database; owner team-inventory; scopes none; responsibility: Private domain persistence. Configuration: {"persists":true}.
- payments: Payments service; kind application; owner team-payments; scopes none; responsibility: Own its domain data exclusively.
- payments-store: Payments data; exact product azure.sql-database; owner team-payments; scopes none; responsibility: Private domain persistence. Configuration: {"persists":true}.

## Directed operations (initiator -> destination)

- client-api: clients -> apim; request; Call APIs; access logical; protocol HTTPS; optional false.
- domains-summary: apim -> domains; association; Routes shown in detail; access logical; optional false.
- route-profile: apim -> profile; request; Route profile; access logical; optional false.
- store-profile: profile -> profile-store; write; Write profile; access logical; optional false.
- route-session: apim -> session; request; Route session; access logical; optional false.
- store-session: session -> session-store; write; Write session; access logical; optional false.
- route-catalog: apim -> catalog; request; Route catalog; access logical; optional false.
- store-catalog: catalog -> catalog-store; write; Write catalog; access logical; optional false.
- route-cart: apim -> cart; request; Route cart; access logical; optional false.
- store-cart: cart -> cart-store; write; Write cart; access logical; optional false.
- route-orders: apim -> orders; request; Route orders; access logical; optional false.
- store-orders: orders -> orders-store; write; Write orders; access logical; optional false.
- route-inventory: apim -> inventory; request; Route inventory; access logical; optional false.
- store-inventory: inventory -> inventory-store; write; Write inventory; access logical; optional false.
- route-payments: apim -> payments; request; Route payments; access logical; optional false.
- store-payments: payments -> payments-store; write; Write payments; access logical; optional false.
- cart-session: cart -> session; read; Read session API; access logical; optional false.
- inventory-catalog: inventory -> catalog; read; Read catalog API; access logical; optional false.
- orders-catalog: orders -> catalog; read; Read catalog API; access logical; optional false.

## Required views and routes

- overview: overview, RIGHT; components [clients, apim, domains]; groups []; relationships [client-api, domains-summary]; flows [].
- domain-services: data, DOWN; components [apim, profile, session, catalog, cart, orders, inventory, payments]; groups []; relationships [route-profile, route-session, route-catalog, route-cart, route-orders, route-inventory, route-payments, cart-session, inventory-catalog, orders-catalog]; flows [].
- nosql: data, DOWN; components [profile, profile-store, session, session-store, catalog, catalog-store, cart, cart-store]; groups []; relationships [store-profile, store-session, store-catalog, store-cart, cart-session]; flows [].
- relational: data, DOWN; components [orders, orders-store, inventory, inventory-store, payments, payments-store]; groups []; relationships [store-orders, store-inventory, store-payments]; flows [].


Unlisted products, protocols, regions, redundancy, public-access settings and connections are not authorized. Functional stages are not subnets. A Private Endpoint does not disable public access. No deployments.
