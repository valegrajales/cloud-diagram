# Mobile inspection handoff

## Desired target

Help the fictional Facilities Operations team explain its inspection handoff.
Inspectors already use a custom tablet application called Field Pad. It submits
inspection records to Inspection Portal, a custom workload hosted on multitenant
Azure App Service. The app persists the accepted inspection record in the store
chosen by the accepted ADR. Facilities Operations owns Field Pad, the portal
and the record store.

The tablet submits over HTTPS to the portal's public endpoint. The portal sends
telemetry to Azure Monitor over HTTPS, using its public endpoint, as a side path,
not part of the record-submission route. Monitor is owned by Platform Operations.
Both Microsoft services are outside any VNet in this limited logical design.
The store's network access has not been decided in this brief; do not infer a
Private Endpoint, VNet, subnet, DNS or public-access disablement from the word
"internal" in the workshop notes.

## Views and route

An overview should explain "Where does an inspection go?" and include all
confirmed workloads and telemetry. A data detail should explain the portal's
record-write operation without the tablet or telemetry. Show the named
"Submit inspection" route only after its full directed path is confirmed.
Do not add identity, CI/CD, availability or deployment resources; these are out
of scope. Use the same architecture across all required output formats.

## Supplied sources

`context.svg` is a rough sketch of custom workloads only; it is not a map of
Microsoft service placement. `request-flow.mmd` captures proposed operations.
`workshop.txt` contains discussion and alternatives, not automatically accepted
decisions. Use both ADRs to establish which record store is current.
