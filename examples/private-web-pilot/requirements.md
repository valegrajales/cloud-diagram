# Private web application

Confirmed simulation. Use only these facts. Reference: https://learn.microsoft.com/en-us/azure/architecture/icons/

Owners: workload = Workload team; platform = Platform team; consumer = Consumers.

## Boundaries

- subscription: Workload subscription; type subscription; owner workload.
- vnet: Workload VNet; type vnet; owner workload; parent subscription.
- gateway-subnet: Application Gateway subnet; type subnet; owner workload; parent vnet.
- endpoints-subnet: Private Endpoint subnet; type subnet; owner workload; parent vnet.
- integration-subnet: App integration subnet; type subnet; owner workload; parent vnet.

## Confirmed components

- clients: Public clients; kind actor; owner consumer; scopes none; responsibility: Initiate web requests.
- gateway: Web gateway + WAF; exact product azure.application-gateway; owner workload; scopes gateway-subnet; responsibility: Inspect and proxy web traffic. Configuration: {"waf":true}. Public access: enabled; do not infer a different value.
- waf: WAF policy; exact product azure.waf; owner workload; scopes subscription; responsibility: Application Gateway request protection.
- app-endpoint: Web private endpoint; exact product azure.private-endpoint; owner workload; scopes endpoints-subnet; responsibility: Private inbound interface. Configuration: {"target":"app"}.
- app: Web application; exact product azure.app-service; owner workload; scopes subscription; responsibility: Process requests and persist orders. Configuration: {"hosting":"multitenant","integrationSubnet":"integration-subnet"}. Public access: unknown; do not infer a different value.
- sql-endpoint: SQL private endpoint; exact product azure.private-endpoint; owner workload; scopes endpoints-subnet; responsibility: Private database interface. Configuration: {"target":"sql"}.
- sql: Orders database; exact product azure.sql-database; owner workload; scopes subscription; responsibility: Persist orders. Configuration: {"persists":true}. Public access: unknown; do not infer a different value.
- dns: Private DNS zones; exact product azure.private-dns; owner workload; scopes subscription; responsibility: Resolve app and SQL private names.
- persistence: Orders persistence; kind summary; owner workload; scopes none; responsibility: Private data path; open detail. Summary members: sql-endpoint, sql; detail view data.

## Directed operations (initiator -> destination)

- ingress: clients -> gateway; request; 1 Web request; access public; protocol HTTPS; optional false.
- waf-policy: waf -> gateway; association; WAF policy; access logical; optional false.
- gateway-app-pe: gateway -> app-endpoint; request; 2 Proxy request; access private; protocol HTTPS; optional false.
- app-pe-link: app-endpoint -> app; private-link; 3 Private Link; access private; optional false.
- outbound-integration: app -> integration-subnet; vnet-integration; 4 Outbound integration; access private; optional false.
- integration-sql-pe: integration-subnet -> sql-endpoint; write; 5 Write orders; access private; protocol TDS/TLS; optional false.
- sql-pe-link: sql-endpoint -> sql; private-link; 6 Private Link; access private; optional false.
- dns-vnet: dns -> vnet; dns-link; VNet DNS link; access logical; optional false.
- data-summary: app -> persistence; association; Data path in detail; access logical; optional false.

## Required views and routes

- overview: overview, RIGHT; components [clients, gateway, app-endpoint, app, persistence]; groups []; relationships [ingress, gateway-app-pe, app-pe-link, data-summary]; flows [web-request].
- network: network, RIGHT; components [gateway, waf, app-endpoint, app, dns]; groups [subscription, vnet, gateway-subnet, endpoints-subnet]; relationships [waf-policy, gateway-app-pe, app-pe-link, dns-vnet]; flows [].
- data: data, RIGHT; components [app, sql-endpoint, sql]; groups [integration-subnet, vnet]; relationships [outbound-integration, integration-sql-pe, sql-pe-link]; flows [order-write].
- Flow web-request: ingress -> gateway-app-pe -> app-pe-link.
- Flow order-write: outbound-integration -> integration-sql-pe -> sql-pe-link.

Unlisted products, protocols, regions, redundancy, public-access settings and connections are not authorized. Functional stages are not subnets. A Private Endpoint does not disable public access. No deployments.
