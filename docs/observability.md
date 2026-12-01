# Observability and data boundaries

- Emit correlated audit events and traces; redact secrets and sensitive payloads.
- Document exactly what leaves the customer environment, including LLM traffic.
- Metadata, authorization context, agent inputs, and configured telemetry may
  cross the SaaS boundary; review data handling before connecting sensitive
  workloads.
