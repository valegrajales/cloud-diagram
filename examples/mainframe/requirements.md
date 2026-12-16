# Modernize mainframe data

Confirmed simulation. Use only these facts. Reference: https://learn.microsoft.com/en-us/azure/architecture/example-scenario/mainframe/modernize-mainframe-data-to-azure

Owners: workload = Workload team; platform = Platform team; consumer = Consumers.

## Boundaries

- onprem: On-premises systems; type on-premises; owner workload.
- azure: Azure subscription; type subscription; owner workload.

## Confirmed components

- source: Mainframe files and Db2; kind external; owner workload; scopes onprem; responsibility: Source objects and records.
- conversion: Object conversion; kind application; owner workload; scopes onprem; responsibility: Convert object definitions, not ingestion.
- runtime: Self-hosted runtime; kind application; owner workload; scopes onprem; responsibility: Extract source records.
- adf: Data ingestion; exact product azure.data-factory; owner workload; scopes azure; responsibility: Orchestrate ingestion.
- transform: Data transformation; exact product fabric.notebook; owner workload; scopes none; responsibility: Convert and transform records.
- sql: Relational target; exact product azure.sql-database; owner workload; scopes azure; responsibility: Persist migrated relational records. Configuration: {"persists":true}.
- storage: File target; exact product azure.storage; owner workload; scopes azure; responsibility: Persist migrated files. Configuration: {"persists":true}.

## Directed operations (initiator -> destination)

- extract-definitions: source -> conversion; conversion; Extract definitions; access logical; optional false.
- create-objects: conversion -> sql; conversion; Create target objects; access logical; optional false.
- extract-records: runtime -> source; read; Read records; access logical; optional false.
- orchestrate: adf -> runtime; request; Orchestrate extraction; access logical; optional false.
- ingest: adf -> transform; event; Transform records; access logical; optional false.
- write-sql: transform -> sql; write; Write relational data; access logical; optional false.
- write-files: transform -> storage; write; Write file data; access logical; optional false.

## Required views and routes

- overview: overview, RIGHT; components [source, conversion, adf, transform, sql, storage]; groups [onprem, azure]; relationships [extract-definitions, create-objects, ingest, write-sql, write-files]; flows [].
- data: data, DOWN; components [source, conversion, runtime, adf, transform, sql, storage]; groups [onprem, azure]; relationships [extract-definitions, create-objects, extract-records, orchestrate, ingest, write-sql, write-files]; flows [].


Unlisted products, protocols, regions, redundancy, public-access settings and connections are not authorized. Functional stages are not subnets. A Private Endpoint does not disable public access. No deployments.
