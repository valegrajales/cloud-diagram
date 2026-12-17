# Canonical architecture contract

Use this skill's own `scripts/cloud-diagram.mjs` launcher. After approved setup,
run `paths` and read the returned `schema` and `catalog` files in the prepared
runtime, not in the plugin, downloaded skill or consumer project. The schema
rejects additional properties. The notes below explain semantics, not an
alternate schema; no repository checkout or sibling skill is required.

## Top-level fields

| Field | Meaning |
|---|---|
| `schemaVersion` | Exactly `"1.0"` |
| `id`, `title`, `purpose` | Stable ID, concise visible title, private authoring purpose |
| `revision`, `date`, `status` | String revision, ISO date, `proposed`, `declared` or `observed` |
| `scope` | `included` and `excluded` arrays; exclusion does not mean a negative architectural fact |
| `owners` | Objects with stable `id` and actual display `name` |
| `evidence` | Objects with `id`, `kind`, `source`, `statement` |
| `decisions` | Confirmed answers or unresolved questions; unresolved blocks rendering |
| `boundaries`, `components` | Explicit scopes and actual entities |
| `relationships`, `flows` | Directed operations and connected sequences of their IDs |
| `views` | Selections of that same graph, not separate topologies |

IDs match `^[a-z][a-z0-9-]{0,63}$`. IDs are unique within each collection;
components and boundaries also share a namespace. Every component, boundary
and relationship cites at least one existing requirement or confirmation.
Reference-only evidence cannot establish a solution-specific fact.

Evidence kinds are `requirement`, `confirmation`, `reference`. Use a filename
or source reference in `source`, and a minimal accurate statement. The HTML
does not contain full evidence records, but the separately delivered JSON
does: review it before distributing the folder.

Decisions contain `id`, `question`, `status`, `evidence`, and an `answer` when
confirmed. Use `status: "unresolved"` with an empty evidence array for an
unanswered question. A JSON draft with such a decision is deliberately invalid
for generation; that is a clarification outcome, not a failed safety mechanism.

## Components and products

Components require `id`, `name`, `kind`, `role`, `owner`, `memberships`,
`evidence`. Kinds are `actor`, `application`, `service`, `data`, `external`,
`summary`. Use `service` plus the exact catalog ID for a Microsoft product.
Separate instances have separate IDs, even if they share one product icon.
Use neutral shapes for confirmed custom apps, actors, external systems and
logical data concepts only.

`publicAccess` can be `enabled`, `disabled`, `unknown`, `not-applicable`.
Do not infer `disabled` from private connectivity. Each PE target needs this
independently recorded; `unknown` is honest when that fact is outside scope.

Optional `config` fields:

| Field | Contract |
|---|---|
| `target` | Private Endpoint's exact component ID |
| `hosting` | `multitenant`, `ase`, `injected` or `saas`, only when confirmed |
| `integrationSubnet` | App Service's distinct outbound subnet ID |
| `mode`, `tier` | Explicit APIM networking mode and tier |
| `waf` | Explicit WAF property, not an automatic security recommendation |
| `parentResource` | Foundry project's distinct Foundry resource ID |
| `persists` | Explicit persistence responsibility |

Summary nodes have `members` and `detailView`. Every member is a real component
visible in that detail. Edges involving summaries are `association`, labeled
as a pointer to detail. Include actual runtime edges elsewhere.

## Boundaries and Azure placement

Boundaries require `id`, `name`, `kind`, `owner`, `evidence`; `parent` is
optional. Kinds: `tenant`, `subscription`, `resource-group`, `region`, `zone`,
`vnet`, `subnet`, `security`, `workspace`, `cluster`, `functional`, `on-premises`.

Administrative ownership, network placement and processing stages are
different axes. A component can cite more than one axis; select one coherent
containment hierarchy per view. Do not put a functional stage or subscription
inside a VNet to make a box fit. A subnet's parent is its actual VNet.

- A multitenant PaaS is outside the VNet. A Private Endpoint is an interface
  inside exactly one subnet, with `config.target` and a directed
  `private-link` edge from the endpoint to that PaaS.
- Multitenant App Service uses `azure.app-service` and
  `config.hosting: "multitenant"`. A deployed App Service Environment uses the
  distinct `azure.ase` product. Inbound PE and outbound integration are not
  interchangeable. Integration uses a different subnet from PEs, and an edge
  `App Service -> integration subnet` of kind `vnet-integration`.
- A Private DNS zone is outside the VNet, with a `dns-link` edge
  `DNS zone -> VNet`. It is configuration, not a hop between app and database.
- APIM requires `config.mode` and `config.tier`. Modes `internal` or `external`
  represent injection and require exactly one subnet and a supported declared
  tier. `none`, `private-endpoint` and `outbound-integration` do not put the
  APIM service inside a subnet. A private endpoint is a separate component.
  The local supported-tier rules are bounded, not a replacement for current
  product documentation.
- Foundry resource (`azure.foundry`) and project (`azure.foundry-project`) are
  distinct; the project names its resource in `config.parentResource`.
- Fabric stages are functional groups/workspaces, not Azure subnets.
- VNet peering joins VNet boundary IDs, not app component IDs.

The CLI includes rule sources in actionable diagnostics. Never "fix" a
contradiction by changing the requested architecture without confirmation.

## Relationships, flows and views

Relationships require `id`, `from`, `to`, `kind`, `label`, `access`,
`optional`, `evidence`. `protocol` and `data` are optional: omit unknown
protocols instead of guessing HTTPS.

Kinds: `request`, `read`, `write`, `event`, `identity`, `telemetry`, `peering`,
`dns-link`, `private-link`, `vnet-integration`, `association`, `conversion`.
`access` is `public`, `private`, `logical` or `unknown`. A reader initiates
a read: consumer -> store. Represent an independently relevant response as
another relationship, not by reversing the request. Keep identity, metrics
and configuration distinct from application traffic.

A flow has `id`, `name`, `steps`: relationship IDs in connected directed
order. Previous destination equals next initiator. Associations, DNS and
peering are not serial request hops. Use separate side flows.

A view requires `id`, `title`, `question`, `kind`, `nodes`, `edges`, `groups`,
`flows`, `direction`. `kind` is `overview`, `network`, `data` or `operations`;
`direction` is `RIGHT` or `DOWN`. Arrays contain IDs, not new objects.

The first view is the overview. At most 12 primary nodes per view; each
selected relationship includes both actual endpoints (component or boundary).
Every component and relationship is covered somewhere. A view can trace a
flow only when its whole sequence is present. Use multiple focused views
before reducing text, omitting a requirement or inventing an abbreviated hop.

## Minimal confirmed custom flow

```json
{
  "schemaVersion": "1.0",
  "id": "orders",
  "title": "Orders",
  "purpose": "Explain the confirmed custom request.",
  "revision": "1",
  "date": "2026-01-01",
  "status": "proposed",
  "scope": {"included": ["Custom request only"], "excluded": ["Unspecified products and networking"]},
  "owners": [{"id": "orders-team", "name": "Orders team"}],
  "evidence": [{"id": "brief", "kind": "requirement", "source": "requirements.md", "statement": "Client calls worker; both are custom applications owned by Orders team."}],
  "decisions": [],
  "boundaries": [],
  "components": [
    {"id": "client", "name": "Client", "kind": "application", "role": "Submit orders", "owner": "orders-team", "memberships": [], "evidence": ["brief"]},
    {"id": "worker", "name": "Worker", "kind": "application", "role": "Process orders", "owner": "orders-team", "memberships": [], "evidence": ["brief"]}
  ],
  "relationships": [
    {"id": "submit", "from": "client", "to": "worker", "kind": "request", "label": "Submit orders", "access": "logical", "optional": false, "evidence": ["brief"]}
  ],
  "flows": [{"id": "order-request", "name": "Order request", "steps": ["submit"]}],
  "views": [
    {"id": "overview", "title": "Order request", "question": "Who submits orders?", "kind": "overview", "nodes": ["client", "worker"], "edges": ["submit"], "groups": [], "flows": ["order-request"], "direction": "RIGHT"}
  ]
}
```

This is a schema example, not authorization to add a client, worker or team
to another solution. Replace example facts only with that solution's facts.
