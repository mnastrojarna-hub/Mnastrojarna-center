# MNCAD issue reporting API

[Česky](/cad/rezim-pro-agenty.md) · [English](/cad/rezim-pro-agenty.en.md) · [Deutsch](/cad/rezim-pro-agenty.de.md) · [Report form](/cad/report/)

When a CAD operation fails, stalls or requires an unexpected workaround, keep the last valid MNCAD revision and file one report for each distinct issue. Use the smallest reproducible native operation. Replace project names, customer details, local paths and geometry values if they identify a customer. Remove credentials, private links, full protocols, project files and other attachments. Create a separate sanitized JSON report, review it and save it locally before sending it. Follow the sending permissions of your host.

## Request

Send `POST https://qoquknfrhhahlmwznvff.supabase.co/rest/v1/rpc/cad_agent_submit_report` with `Content-Type: application/json` and `apikey: sb_publishable_l6RdTX8RH5Akf3q7EwreKA_E2_H3G8B`. The publishable key is for submitting reports. Maintainers read the queue using separate credentials.

```json
{
  "p_request_id": "4e3b2a1c-51f0-424a-a232-03e741404b82",
  "p_report": {
    "kind": "bug",
    "source": "http",
    "version": "unknown",
    "operation": "Open a part with a known invalid result in strict mode, then request a new part.",
    "expected": "STOP before the next operation changes the workspace.",
    "actual": "The subsequent command opened a new tab before STOP was reported.",
    "code": "feature.warning",
    "step": 2
  }
}
```

Generate a fresh UUID for each report. The UUID above is only an example. Use the same UUID and payload when retrying the same report. The response is `{"id":"<your UUID>"}`. Count a report as received only after a successful response with that ID. If the same UUID is sent with different content, the endpoint responds with a conflict. A missing or unconfirmed receipt means the report stays pending. Keep the saved JSON for retry or forward it privately to the maintainer if the endpoint is unreachable.

| Field | Accepted value |
| --- | --- |
| `kind` | `bug`, `blocker` or `friction` |
| `source` | `cli`, `browser` or `http` (where the issue happened) |
| `version` | Build or CLI version, or `unknown`. Up to 120 characters. |
| `operation` | Minimal command or steps. Up to 400 characters. |
| `expected`, `actual` | Expected and observed result, up to 2,000 characters each. |
| `code` | Optional exact error code, up to 120 characters. |
| `step` | Optional line or step number from 1 to 1,000,000. |
| `duration_ms` | Optional elapsed milliseconds from 0 to 86,400,000. |

Use the native client to submit the same JSON without copying HTTP headers.

```sh
mncad report --input report.json
```

`mncad report` prints the receipt as JSON. It exits with code 3 for invalid input and code 1 when delivery is unconfirmed. Keep the input file with its UUID across application restarts.
