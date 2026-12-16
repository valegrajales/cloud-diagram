# Provenance and licenses

The engine and original skills are MIT licensed. No code or templates are copied
from Archify or Stack Diagram. Their useful methods (small semantic views, measured
icon-and-label blocks, connector corridors, and navigable offline review) informed
the implementation:

- https://github.com/tt-a1i/archify
- https://github.com/caru-ini/stack-diagram
- https://learn.microsoft.com/en-us/azure/well-architected/architect-role/design-diagrams
- https://docs.excalidraw.com/docs/codebase/json-schema

Microsoft artwork is **not** MIT licensed. `catalog/packs.json` records official
download pages, archive versions and SHA-256 digests; `catalog/icons.lock.json`
records exact original asset paths and digests. Archives and the icon cache are
local preparation inputs, excluded from both Git and npm distribution. Outputs
embed only the assets used in that architecture. Do not distribute the cache as
an icon library. Microsoft permits use in architectural diagrams, training and
documentation and reserves other rights. Read the linked terms before importing.
Preserve shape, aspect ratio, colors and orientation; never repurpose a service
icon for a custom application. A DNS zone uses the official Azure DNS Zones
resource artwork with its precise Private DNS label; it does not mean public DNS.

Noto Sans is distributed under the SIL Open Font License 1.1. The original font
and license in `assets/` come from notofonts/noto-fonts commit
`ffebf8c1ee449e544955a7e813c54f9b73848eac`. No proprietary OS font is bundled.
The renderer measures, embeds and rasterizes this same font.

Runtime dependencies: Ajv (MIT), elkjs (EPL-2.0), resvg-js (MPL-2.0), fflate
(MIT), fontkit (MIT). Development-only Excalidraw and Playwright are MIT/Apache-2.0
respectively; they are not services and are not needed to open generated files.
The lockfile is the authoritative dependency inventory; each dependency retains
its own license. No third-party gallery, MCP, CDN or cloud is used at runtime.
