# Azure NetApp Files analytics

Confirmed simulation. Use only these facts. Reference: https://learn.microsoft.com/en-us/azure/architecture/solution-ideas/articles/analytics-netapp-object-api

Owners: workload = Workload team; platform = Platform team; consumer = Consumers.

## Boundaries

- gateway-vnet: gateway vnet; type vnet; owner workload.
- databricks-vnet: databricks vnet; type vnet; owner workload.
- workload-vnet: workload vnet; type vnet; owner workload.
- gateway-subnet: Gateway VM subnet; type subnet; owner workload; parent gateway-vnet.
- databricks-subnet: Databricks subnet; type subnet; owner workload; parent databricks-vnet.
- anf-subnet: Delegated ANF subnet; type subnet; owner workload; parent workload-vnet.
- apps-subnet: Application subnet; type subnet; owner workload; parent workload-vnet.

## Confirmed components

- onelake: OneLake shortcut; exact product fabric.onelake; owner workload; scopes none; responsibility: Reference existing ANF files.
- gateway: Windows data gateway; exact product microsoft.data-gateway; owner workload; scopes gateway-subnet; responsibility: Initiate outbound cloud connection and read ANF.
- endpoint: Object REST API; exact product azure.netapp; owner workload; scopes anf-subnet; responsibility: S3-compatible interface on ANF.
- files: Shared NFS / SMB files; kind data; owner workload; scopes anf-subnet; responsibility: One underlying ANF dataset. Configuration: {"persists":true}.
- writers: Existing application VMs; exact product azure.vm; owner workload; scopes apps-subnet; responsibility: Write NFS and SMB files.
- databricks: Alternative Spark analytics; exact product azure.databricks; owner workload; scopes databricks-subnet; responsibility: Read through Hadoop S3A without OneLake.
- notebook: Fabric processing; exact product fabric.notebook; owner workload; scopes none; responsibility: Read referenced data and derive tables.

## Directed operations (initiator -> destination)

- shortcut-gateway: onelake -> gateway; association; Shortcut connection; access logical; optional false.
- gateway-outbound: gateway -> onelake; request; Outbound cloud connection; access logical; protocol HTTPS; optional false.
- gateway-read: gateway -> endpoint; read; Read objects; access private; protocol HTTPS/S3; optional false.
- databricks-read: databricks -> endpoint; read; Alternative S3A read; access private; protocol HTTPS; optional true.
- endpoint-files: endpoint -> files; read; Access existing files; access private; optional false.
- nfs-smb-write: writers -> files; write; Write shared files; access private; protocol NFS/SMB; optional false.
- notebook-read: notebook -> onelake; read; Read shortcut; access logical; optional false.
- gateway-peering: gateway-vnet -> workload-vnet; peering; VNet peering; access logical; optional false.
- databricks-peering: databricks-vnet -> workload-vnet; peering; VNet peering; access logical; optional false.

## Required views and routes

- overview: overview, DOWN; components [onelake, gateway, endpoint, files, writers, databricks, notebook]; groups []; relationships [shortcut-gateway, gateway-outbound, gateway-read, databricks-read, endpoint-files, nfs-smb-write, notebook-read]; flows [fabric-read, s3a-read].
- network: network, RIGHT; components [gateway, endpoint, files, writers, databricks]; groups [gateway-vnet, databricks-vnet, workload-vnet, gateway-subnet, databricks-subnet, anf-subnet, apps-subnet]; relationships [gateway-read, databricks-read, endpoint-files, nfs-smb-write, gateway-peering, databricks-peering]; flows [fabric-read, s3a-read].
- Flow fabric-read: gateway-read -> endpoint-files.
- Flow s3a-read: databricks-read -> endpoint-files.

Unlisted products, protocols, regions, redundancy, public-access settings and connections are not authorized. Functional stages are not subnets. A Private Endpoint does not disable public access. No deployments.
