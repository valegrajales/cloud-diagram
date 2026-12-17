---
name: azure-diagram
description: Create or update evidence-led Azure, Microsoft Fabric, Microsoft Entra and Power Platform architecture diagrams from requirements or an architecture.json. Use for cloud architecture, private networking, data pipelines, AI landing zones, architecture HTML, SVG, PNG or editable Excalidraw deliverables. Clarify missing decisions, preserve official service identity and generate locally without a diagramming service, cloud deployment or external MCP.
compatibility: Node.js >=22.12; the bundled cloud-diagram CLI; locally imported official icon packs.
---

# Azure diagram

Produce one navigable offline HTML per solution, plus SVG, PNG and native
Excalidraw for each view. The confirmed `architecture.json` is the source of
truth. The deterministic CLI does not use AI, infer connections or call a
service. Text interpretation uses the model of the user's chosen client.

## 1. Establish the facts

Read the supplied requirements and any existing canonical model. Read
[the model contract](references/model-contract.md) and the bundled
`schemas/architecture.schema.json` before writing a model. Locate the plugin
root from this skill's location (two directories above); do not assume the
user's current directory is the plugin checkout.

Separate explicit requirements, confirmed answers, reference inspiration and
open questions. A reference architecture is not approval to add its services.
Use stable IDs and retain evidence per component, boundary and relationship.
Do not copy private requirement passages into diagram labels.

If a necessary fact is absent or contradictory, ask grouped questions using
the host's structured question tool. Record unresolved decisions and stop
before generation. When interaction is unavailable, return the unanswered
questions and the blocked model; do not manufacture answers. Ask about:

- The exact product, deployment variant and actual owner.
- The initiator, destination and operation of each connection.
- What persists, where it persists and who owns it.
- Administrative scope versus network placement; inbound versus outbound.
- Access mechanism and public access as independent settings.

Do not introduce a database, APIM, firewall, endpoint, DNS zone, protocol,
region or availability design merely because it would be conventional. A
neutral logical data element is appropriate only when the user explicitly
wants that abstraction, not as a substitute for an unresolved Microsoft product.

## 2. Author the canonical model

Use schema version `1.0`, stable lowercase IDs and the exact declared topology.
Resolve products with `cloud-diagram catalog find "<exact name or alias>"`.
Use canonical IDs from the catalog, not names guessed from an icon filename.
An ambiguous result such as "Foundry" requires choosing the confirmed resource
or project, not the first result.

Apply the network distinctions in the model contract. Keep evidence sources
and confirmed answers in the JSON, not in visible diagram copy. Record unknown
public access as `unknown`; a Private Endpoint does not disable it.

Choose a question for each view. Start with a readable overview, then add
network/security, data/integration or operations details as needed. Limit
each view to 12 primary nodes and split earlier when text becomes too small.
Keep real products and relationships covered across the views. A summary
declares real members and a detail view; its labeled logical association is
not a fabricated direct runtime hop.

Preserve the explicitly requested named flows and their ordered steps. If none
are specified, leave `flows` and each view's flow selection empty rather than
promoting plausible graph traversals to confirmed workflows. The individual
directed operations remain visible and inspectable.

If updating a solution, preserve IDs and evidence that still apply. Keep the
previous JSON and run `cloud-diagram diff <before.json> <after.json>`.
Explain actual topology/ownership/access changes before rendering.

## 3. Validate, render and inspect

Use an installed `cloud-diagram`, or invoke the shipped CLI with
`node "<plugin-root>\dist\cli.js"`. For a source checkout, follow the README's
locked installation and build instructions. Never install a newer dependency
or alter enterprise package policies to make a run pass.

```text
cloud-diagram validate architecture.json --icons .cache\icons --json
cloud-diagram generate architecture.json --icons .cache\icons --out output\review-001 --json
cloud-diagram check output\review-001 --json
```

Paths above illustrate Windows; use the local platform's path separators.
Choose a fresh output directory for every accepted run. A retouched SVG or
Excalidraw file is an independent copy: never overwrite it, reverse-import it
or treat it as the canonical input.

If an icon is missing, import the original local ZIP with `icons import`
following the README. Use only a cataloged, digest-verified original SVG.
Never draw a replacement icon, download a random logo, distort artwork or
publish an icon gallery. Missing mappings block delivery.

Treat every nonzero exit as a failure. Use the diagnostic's ID, field and
action. Repair facts only with confirmation. For layout failures, split views
or shorten display wording without deleting operations, protocols or meaning;
do not bypass checks, hand-edit the generated scene or add per-example coordinates.

Inspect the actual SVG/PNG and HTML. Check the HTML offline at 1440x900,
1600x1000 and 1920x1080: views, search, shared selection, focus, routes, fit,
zoom, pan, keyboard and exports. Check that overview text is readable and
use focused details rather than shrinking it. Reopen native Excalidraw locally,
move a resource group, edit a label, save and reopen to verify arrow bindings
and embedded artwork. Do not upload the solution to a hosted editor.

## 4. Deliver

Give the exact canonical JSON and new delivery directory. The directory
contains `index.html`, `manifest.json` and one `.svg`, `.png`, `.excalidraw`
and `.scene.json` per view. Include source/receipt hashes when requested.
State separately what the artifact checker, real browser and image-capable
reviewer actually established. Do not label an automated screenshot capture
as human approval, or a diagram review as a deployment/security certification.
Use `azure-diagram-review` for an independent requirements-to-artifacts review.
