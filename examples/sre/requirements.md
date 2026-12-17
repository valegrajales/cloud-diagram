# Scalable cloud applications & SRE

Confirmed simulation. Use only these facts. Reference: https://learn.microsoft.com/en-us/azure/architecture/example-scenario/apps/scalable-apps-performance-modeling-site-reliability

Owners: workload = Workload team; platform = Platform team; consumer = Consumers.

## Boundaries

No boundary placement is specified.

## Confirmed components

- clients: Client applications; kind actor; owner consumer; scopes none; responsibility: Initiate API requests.
- front-door: Global entry; exact product azure.front-door; owner workload; scopes none; responsibility: Terminate public HTTPS and apply WAF.
- apim: API management; exact product azure.apim; owner workload; scopes none; responsibility: Apply API policies. Configuration: {"mode":"none","tier":"standard"}.
- agc: Container ingress; exact product azure.agc; owner workload; scopes none; responsibility: Distribute requests to AKS.
- aks: Domain workloads; exact product azure.aks; owner workload; scopes none; responsibility: Process API requests.
- cosmos: Product and profile data; exact product azure.cosmos-db; owner workload; scopes none; responsibility: Persist flexible data.
- sql: Transaction data; exact product azure.sql-database; owner workload; scopes none; responsibility: Persist orders and payments.
- storage: Content storage; exact product azure.storage; owner workload; scopes none; responsibility: Store files and media.
- redis: API cache; exact product azure.redis; owner workload; scopes none; responsibility: Cache API responses.
- entra: Workforce identity; exact product entra.id; owner workload; scopes none; responsibility: Authenticate independently of routing.
- monitor: Platform telemetry; exact product azure.monitor; owner workload; scopes none; responsibility: Observe each request layer.
- insights: Application telemetry; exact product azure.insights; owner workload; scopes none; responsibility: Collect request traces.

## Directed operations (initiator -> destination)

- request-1: clients -> front-door; request; 1 API request; access logical; protocol HTTPS; optional false.
- request-2: front-door -> apim; request; 2 API request; access logical; protocol HTTPS; optional false.
- request-3: apim -> agc; request; 3 API request; access logical; protocol HTTPS; optional false.
- request-4: agc -> aks; request; 4 API request; access logical; protocol HTTPS; optional false.
- read-cosmos: aks -> cosmos; read; Read workload data; access logical; optional false.
- read-sql: aks -> sql; read; Read workload data; access logical; optional false.
- read-storage: aks -> storage; read; Read workload data; access logical; optional false.
- api-cache: apim -> redis; read; Read cache; access logical; optional false.
- auth: clients -> entra; identity; Authenticate; access logical; protocol OIDC; optional false.
- metrics-front-door: front-door -> monitor; telemetry; Emit metrics; access logical; optional false.
- metrics-apim: apim -> monitor; telemetry; Emit metrics; access logical; optional false.
- metrics-agc: agc -> monitor; telemetry; Emit metrics; access logical; optional false.
- metrics-aks: aks -> monitor; telemetry; Emit metrics; access logical; optional false.
- traces: aks -> insights; telemetry; Emit traces; access logical; optional false.

## Required views and routes

- overview: overview, DOWN; components [clients, front-door, apim, agc, aks]; groups []; relationships [request-1, request-2, request-3, request-4]; flows [request].
- data: data, DOWN; components [apim, aks, cosmos, sql, storage, redis]; groups []; relationships [read-cosmos, read-sql, read-storage, api-cache]; flows [].
- operations: operations, DOWN; components [clients, front-door, apim, agc, aks, entra, monitor, insights]; groups []; relationships [auth, metrics-front-door, metrics-apim, metrics-agc, metrics-aks, traces]; flows [].
- Flow request: request-1 -> request-2 -> request-3 -> request-4.

Unlisted products, protocols, regions, redundancy, public-access settings and connections are not authorized. Functional stages are not subnets. A Private Endpoint does not disable public access. No deployments.
