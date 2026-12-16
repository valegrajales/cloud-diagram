# Enterprise BI with Microsoft Fabric

Confirmed simulation. Use only these facts. Reference: https://learn.microsoft.com/en-us/azure/architecture/example-scenario/analytics/enterprise-bi-microsoft-fabric

Owners: workload = Workload team; platform = Platform team; consumer = Consumers.

## Boundaries

- ingest-stage: Ingest; type functional; owner workload.
- store-stage: Store; type functional; owner workload.
- process-stage: Process; type functional; owner workload.
- serve-stage: Serve; type functional; owner workload.

## Confirmed components

- source: SQL data source; exact product azure.sql-database; owner workload; scopes none; responsibility: Provide business data.
- pipeline: Batch ingestion; exact product fabric.pipeline; owner workload; scopes ingest-stage; responsibility: Load batch changes.
- eventstream: Real-time ingestion; exact product fabric.eventstream; owner workload; scopes ingest-stage; responsibility: Ingest events independently.
- onelake: OneLake storage; exact product fabric.onelake; owner workload; scopes store-stage; responsibility: Unified logical storage.
- lakehouse: Lakehouse tables; exact product fabric.lakehouse; owner workload; scopes store-stage; responsibility: Persist batch tables. Configuration: {"persists":true}.
- warehouse: Enterprise warehouse; exact product fabric.warehouse; owner workload; scopes store-stage; responsibility: Persist dimensional data. Configuration: {"persists":true}.
- eventhouse: Eventhouse events; exact product fabric.eventhouse; owner workload; scopes store-stage; responsibility: Persist real-time events. Configuration: {"persists":true}.
- notebook: Batch transformation; exact product fabric.notebook; owner workload; scopes process-stage; responsibility: Transform lakehouse data.
- semantic: BI semantic model; exact product fabric.semantic-model; owner workload; scopes serve-stage; responsibility: Model enterprise measures.
- powerbi: Business reports; exact product power-bi; owner workload; scopes serve-stage; responsibility: Query the semantic model.
- entra: BI identity; exact product entra.id; owner platform; scopes none; responsibility: Authenticate business users.
- users: Business users; kind actor; owner consumer; scopes none; responsibility: View reports.

## Directed operations (initiator -> destination)

- extract: pipeline -> source; read; Read changed rows; access logical; optional false.
- load: pipeline -> lakehouse; write; Load batch tables; access logical; optional false.
- lakehouse-storage: lakehouse -> onelake; association; OneLake storage; access logical; optional false.
- warehouse-storage: warehouse -> onelake; association; OneLake storage; access logical; optional false.
- events: source -> eventstream; event; Emit CDC events; access logical; optional true.
- store-events: eventstream -> eventhouse; write; Persist event stream; access logical; optional false.
- transform-read: notebook -> lakehouse; read; Read batch tables; access logical; optional false.
- transform-write: notebook -> warehouse; write; Write dimensions; access logical; optional false.
- model-read: semantic -> warehouse; read; Read dimensions; access logical; optional false.
- report-query: powerbi -> semantic; read; Query measures; access logical; optional false.
- view-report: users -> powerbi; request; View reports; access logical; optional false.
- identity: users -> entra; identity; Authenticate; access logical; optional false.

## Required views and routes

- overview: overview, DOWN; components [source, pipeline, lakehouse, notebook, warehouse, semantic, powerbi, users]; groups []; relationships [extract, load, transform-read, transform-write, model-read, report-query, view-report]; flows [bi-query].
- storage: data, DOWN; components [pipeline, lakehouse, warehouse, onelake, notebook]; groups [ingest-stage, store-stage, process-stage]; relationships [load, lakehouse-storage, warehouse-storage, transform-read, transform-write]; flows [].
- realtime: data, DOWN; components [source, eventstream, eventhouse, users, powerbi, entra]; groups []; relationships [events, store-events, view-report, identity]; flows [realtime-path].
- Flow bi-query: view-report -> report-query -> model-read.
- Flow realtime-path: events -> store-events.

Unlisted products, protocols, regions, redundancy, public-access settings and connections are not authorized. Functional stages are not subnets. A Private Endpoint does not disable public access. No deployments.
