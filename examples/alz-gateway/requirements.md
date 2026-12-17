# AI Landing Zone / gateway

Confirmed simulation. Use only these facts. Reference: https://azure.github.io/AI-Landing-Zones/#reference-architectures

Owners: workload = Workload team; platform = Platform team; consumer = Consumers.

## Boundaries

- workload-subscription: Workload subscription; type subscription; owner workload.
- spoke: Workload spoke VNet; type vnet; owner workload; parent workload-subscription.
- ingress-subnet: Gateway subnet; type subnet; owner workload; parent spoke.
- pe-subnet: Private Endpoint subnet; type subnet; owner workload; parent spoke.
- integration-subnet: App integration subnet; type subnet; owner workload; parent spoke.
- platform-subscription: Platform subscription; type subscription; owner platform.
- hub: Platform hub VNet; type vnet; owner platform; parent platform-subscription.
- firewall-subnet: AzureFirewallSubnet; type subnet; owner platform; parent hub.
- ai-subscription: Shared AI subscription; type subscription; owner platform.
- ai-vnet: AI Gateway VNet; type vnet; owner platform; parent ai-subscription.
- ai-subnet: AI Gateway subnet; type subnet; owner platform; parent ai-vnet.

## Confirmed components

- users: Chat users; kind actor; owner consumer; scopes none; responsibility: Initiate chat requests.
- gateway: Chat web gateway; exact product azure.application-gateway; owner workload; scopes ingress-subnet; responsibility: Inspect and proxy chat. Configuration: {"waf":true}.
- app: Chat application; exact product azure.app-service; owner workload; scopes workload-subscription; responsibility: Serve chat UI. Configuration: {"hosting":"multitenant","integrationSubnet":"integration-subnet"}. Public access: unknown; do not infer a different value.
- app-pe: App private endpoint; exact product azure.private-endpoint; owner workload; scopes pe-subnet; responsibility: Private chat ingress. Configuration: {"target":"app"}.
- foundry: Workload Foundry resource; exact product azure.foundry; owner workload; scopes workload-subscription; responsibility: Own workload models. Public access: unknown; do not infer a different value.
- project: Chat Foundry project; exact product azure.foundry-project; owner workload; scopes workload-subscription; responsibility: Expose workload AI project. Configuration: {"parentResource":"foundry"}.
- foundry-pe: Foundry private endpoint; exact product azure.private-endpoint; owner workload; scopes pe-subnet; responsibility: Private model ingress. Configuration: {"target":"foundry"}.
- dns: Private DNS zones; exact product azure.private-dns; owner platform; scopes workload-subscription; responsibility: Resolve private service endpoints.
- firewall: Controlled egress; exact product azure.firewall; owner platform; scopes firewall-subnet; responsibility: Inspect workload egress.
- ai-gateway: Shared AI Gateway; exact product azure.ai-gateway; owner platform; scopes ai-subnet; responsibility: Govern shared model consumption. Configuration: {"mode":"internal","tier":"premium"}.

## Directed operations (initiator -> destination)

- chat-ingress: users -> gateway; request; 1 Chat request; access logical; protocol HTTPS; optional false.
- private-ingress: gateway -> app-pe; request; 2 Proxy chat; access private; optional false.
- app-link: app-pe -> app; private-link; 3 Private Link; access private; optional false.
- app-integration: app -> integration-subnet; vnet-integration; Outbound integration; access private; optional false.
- model-call: app -> ai-gateway; request; Call AI model; access private; protocol HTTPS; optional false.
- foundry-link: foundry-pe -> foundry; private-link; Private Link; access private; optional false.
- project-association: foundry -> project; association; Contains project; access logical; optional false.
- dns-spoke: dns -> spoke; dns-link; DNS VNet link; access logical; optional false.
- peering: spoke -> hub; peering; Hub-spoke peering; access logical; optional false.
- egress: integration-subnet -> firewall; request; Controlled outbound; access private; optional false.
- ai-forward: ai-gateway -> foundry-pe; request; Forward model call; access private; protocol HTTPS; optional false.

## Required views and routes

- overview: overview, DOWN; components [users, gateway, app-pe, app, ai-gateway, foundry-pe, foundry, project]; groups []; relationships [chat-ingress, private-ingress, app-link, model-call, foundry-link, project-association, ai-forward]; flows [chat-request, model-request].
- network: network, RIGHT; components [gateway, app, app-pe, foundry-pe, foundry, dns, firewall]; groups [workload-subscription, spoke, ingress-subnet, pe-subnet, integration-subnet, platform-subscription, hub, firewall-subnet]; relationships [private-ingress, app-link, app-integration, foundry-link, dns-spoke, peering, egress]; flows [].
- data: data, RIGHT; components [app, foundry-pe, foundry, project, ai-gateway]; groups []; relationships [model-call, foundry-link, project-association, ai-forward]; flows [model-request].
- ai-network: network, RIGHT; components [ai-gateway, foundry-pe, foundry]; groups [ai-subscription, ai-vnet, ai-subnet, workload-subscription, spoke, pe-subnet]; relationships [foundry-link, ai-forward]; flows [].
- Flow chat-request: chat-ingress -> private-ingress -> app-link.
- Flow model-request: model-call -> ai-forward -> foundry-link.

Unlisted products, protocols, regions, redundancy, public-access settings and connections are not authorized. Functional stages are not subnets. A Private Endpoint does not disable public access. No deployments.
