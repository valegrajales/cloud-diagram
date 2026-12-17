# Protect APIs

Confirmed simulation. Use only these facts. Reference: https://learn.microsoft.com/en-us/azure/architecture/web-apps/api-management/architectures/protect-apis

Owners: workload = Workload team; platform = Platform team; consumer = Consumers.

## Boundaries

- vnet: API VNet; type vnet; owner workload.
- ag-subnet: AG subnet; type subnet; owner workload; parent vnet.
- apim-subnet: APIM subnet; type subnet; owner workload; parent vnet.
- aks-subnet: AKS subnet; type subnet; owner workload; parent vnet.
- ase-subnet: ASE subnet; type subnet; owner workload; parent vnet.

## Confirmed components

- external: External clients; kind actor; owner consumer; scopes none; responsibility: Call external API URLs.
- internal: Internal clients; kind actor; owner consumer; scopes vnet; responsibility: Call internal API URLs.
- gateway: API web gateway; exact product azure.application-gateway; owner workload; scopes ag-subnet; responsibility: Proxy approved URL patterns. Configuration: {"waf":true}. Public access: enabled; do not infer a different value.
- waf: API WAF policy; exact product azure.waf; owner workload; scopes none; responsibility: Inspect incoming requests.
- apim: Internal API gateway; exact product azure.apim; owner workload; scopes apim-subnet; responsibility: Apply internal API policies. Configuration: {"mode":"internal","tier":"premium"}.
- aks: Container APIs; exact product azure.aks; owner workload; scopes aks-subnet; responsibility: Host container backends.
- ase: Isolated web APIs; exact product azure.ase; owner workload; scopes ase-subnet; responsibility: Host isolated web backends.
- sinkpool: Empty sinkpool; kind data; owner workload; scopes ag-subnet; responsibility: No target; reject unmatched URLs.

## Directed operations (initiator -> destination)

- external-ingress: external -> gateway; request; External URLs; access public; protocol HTTPS; optional false.
- internal-ingress: internal -> gateway; request; Internal URLs; access private; protocol HTTPS; optional false.
- proxy-apim: gateway -> apim; request; Proxy approved API; access private; protocol HTTPS; optional false.
- apply-waf: waf -> gateway; association; Apply WAF policy; access logical; optional false.
- unmatched: gateway -> sinkpool; request; Unmatched URLs; access logical; optional false.
- api-aks: apim -> aks; request; Call container API; access private; optional false.
- api-ase: apim -> ase; request; Call web API; access private; optional false.

## Required views and routes

- overview: overview, DOWN; components [external, internal, gateway, apim, aks, ase]; groups []; relationships [external-ingress, internal-ingress, proxy-apim, api-aks, api-ase]; flows [external-api, internal-api].
- network: network, DOWN; components [external, internal, gateway, waf, apim, aks, ase, sinkpool]; groups [vnet, ag-subnet, apim-subnet, aks-subnet, ase-subnet]; relationships [external-ingress, internal-ingress, proxy-apim, apply-waf, unmatched, api-aks, api-ase]; flows [external-api, internal-api].
- Flow external-api: external-ingress -> proxy-apim -> api-aks.
- Flow internal-api: internal-ingress -> proxy-apim -> api-ase.

Unlisted products, protocols, regions, redundancy, public-access settings and connections are not authorized. Functional stages are not subnets. A Private Endpoint does not disable public access. No deployments.
