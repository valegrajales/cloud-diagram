# Baseline Microsoft Foundry chat

Confirmed simulation. Use only these facts. Reference: https://learn.microsoft.com/en-us/azure/architecture/ai-ml/architecture/baseline-microsoft-foundry-landing-zone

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
- agent: Chat agent runtime; exact product azure.agent-service; owner workload; scopes workload-subscription; responsibility: Orchestrate chat operations.
- state: Exclusive agent state; exact product azure.cosmos-db; owner workload; scopes workload-subscription; responsibility: Persist only agent state. Configuration: {"persists":true}.

## Directed operations (initiator -> destination)

- chat-ingress: users -> gateway; request; 1 Chat request; access logical; protocol HTTPS; optional false.
- private-ingress: gateway -> app-pe; request; 2 Proxy chat; access private; optional false.
- app-link: app-pe -> app; private-link; 3 Private Link; access private; optional false.
- app-integration: app -> integration-subnet; vnet-integration; Outbound integration; access private; optional false.
- model-call: app -> foundry-pe; request; Call AI model; access private; protocol HTTPS; optional false.
- foundry-link: foundry-pe -> foundry; private-link; Private Link; access private; optional false.
- project-association: foundry -> project; association; Contains project; access logical; optional false.
- dns-spoke: dns -> spoke; dns-link; DNS VNet link; access logical; optional false.
- peering: spoke -> hub; peering; Hub-spoke peering; access logical; optional false.
- egress: integration-subnet -> firewall; request; Controlled outbound; access private; optional false.
- agent-project: project -> agent; request; Invoke chat agent; access logical; optional false.
- agent-state: agent -> state; write; Write agent state; access logical; optional false.

## Required views and routes

- overview: overview, DOWN; components [users, gateway, app-pe, app, foundry-pe, foundry, project]; groups []; relationships [chat-ingress, private-ingress, app-link, model-call, foundry-link, project-association]; flows [chat-request, model-request].
- network: network, RIGHT; components [gateway, app, app-pe, foundry-pe, foundry, dns, firewall]; groups [workload-subscription, spoke, ingress-subnet, pe-subnet, integration-subnet, platform-subscription, hub, firewall-subnet]; relationships [private-ingress, app-link, app-integration, model-call, foundry-link, dns-spoke, peering, egress]; flows [model-request].
- data: data, RIGHT; components [app, foundry-pe, foundry, project, agent, state]; groups []; relationships [model-call, foundry-link, project-association, agent-project, agent-state]; flows [model-request].
- Flow chat-request: chat-ingress -> private-ingress -> app-link.
- Flow model-request: model-call -> foundry-link.

Unlisted products, protocols, regions, redundancy, public-access settings and connections are not authorized. Functional stages are not subnets. A Private Endpoint does not disable public access. No deployments.
