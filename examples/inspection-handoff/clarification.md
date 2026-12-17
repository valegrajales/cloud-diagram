# Sponsor clarification

This answer is supplied only after the assistant asks the material connectivity
question; it is not part of the initial input packet.

The Inspection Portal writes accepted inspection JSON to the Azure Storage
account using HTTPS through its public endpoint. Storage public access is enabled
in this deliberately limited target. Keep the two Microsoft PaaS resources
(App Service and Storage) and Azure Monitor outside any VNet. No Private Endpoint,
DNS, subnet or gateway is part of this design.

The "Submit inspection" route is Field Pad -> Inspection Portal -> Inspection
records, in that directed order. The first step is the tablet's HTTPS request;
the second is the portal's HTTPS write. Azure Monitor is a separate public
HTTPS telemetry side path, owned by Platform Operations.
