# Event-driven research intake

Confirmed simulation. Use only these facts. Reference: Unseen acceptance scenario

Owners: workload = Workload team; platform = Platform team; consumer = Consumers.

## Boundaries

- workspace: Research workspace; type workspace; owner workload.

## Confirmed components

- researcher: Researcher; kind actor; owner consumer; scopes none; responsibility: Submit a study request.
- intake: Research intake; exact product power-platform.apps; owner workload; scopes none; responsibility: Capture study request.
- workflow: Approval workflow; exact product power-platform.automate; owner workload; scopes none; responsibility: Approve and publish request.
- events: Study events; exact product azure.event-hubs; owner workload; scopes none; responsibility: Buffer approved requests.
- stream: Study event ingestion; exact product fabric.eventstream; owner workload; scopes workspace; responsibility: Ingest approved requests.
- store: Study event history; exact product fabric.eventhouse; owner workload; scopes workspace; responsibility: Persist event history. Configuration: {"persists":true}.

## Directed operations (initiator -> destination)

- submit: researcher -> intake; request; Submit study; access logical; optional false.
- approve: intake -> workflow; request; Request approval; access logical; optional false.
- publish: workflow -> events; event; Publish approved study; access logical; optional false.
- consume: events -> stream; event; Deliver study event; access logical; optional false.
- persist: stream -> store; write; Write event history; access logical; optional false.

## Required views and routes

- overview: overview, DOWN; components [researcher, intake, workflow, events, stream, store]; groups []; relationships [submit, approve, publish, consume, persist]; flows [study].
- data: data, RIGHT; components [events, stream, store]; groups [workspace]; relationships [consume, persist]; flows [].
- Flow study: submit -> approve -> publish -> consume -> persist.

Unlisted products, protocols, regions, redundancy, public-access settings and connections are not authorized. Functional stages are not subnets. A Private Endpoint does not disable public access. No deployments.
