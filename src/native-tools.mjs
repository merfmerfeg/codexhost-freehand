// Run the helper with the interpreter that owns this FreeHand installation. No
// keys travel in argv or in the Host extension's settings/response payloads.
const interpreter = `set -eu
cli=$(command -v "$1") || exit 1
IFS= read -r shebang < "$cli"
case "$shebang" in
  '#!/usr/bin/env python3') py=$(command -v python3);;
  '#!'*) py=\${shebang#??};;
  *) exit 1;;
esac
script=$2
shift 2
exec "$py" -I -c "$script" "$@"`;

const modelSettings = `import json, sys
from pathlib import Path
from freehand import session
cwd = Path.cwd()
result = {}
for model in json.load(sys.stdin):
    config = session.new_config(cwd, interactive=True, overrides={"model": model})
    levels = session.model_efforts(config, model)
    default = config.get("reasoning_effort")
    result[model] = ([default] if default in levels else []) + [level for level in levels if level != default]
print(json.dumps({"models": result, "defaultModel": session.new_config(cwd, interactive=True).get("model")}))
`;

export async function nativeThinking(runner, models) {
  const args = ['-c', interpreter, 'freehand-models', runner.executable, modelSettings];
  return JSON.parse(await runner.inputCommand('/bin/sh', args, JSON.stringify(models)));
}

// FreeHand forwards request_extra from the ACP entry point. Its CLI exposes only --effort.
const localAcp = `import json, sys
from pathlib import Path
from freehand import acp, session
from freehand.runtime import providers
overrides, fields = json.loads(sys.argv[1])
if "reasoning_effort" in fields:
    host, _, slug = providers._chat_target(overrides["api_base"], overrides["model"])
    fields = providers._chat_effort(fields["reasoning_effort"], host, slug) or fields
extra = dict(session.new_config(Path.cwd(), interactive=True, overrides=overrides).get("request_extra") or {})
if "chat_template_kwargs" in fields:
    fields["chat_template_kwargs"] = {**(extra.get("chat_template_kwargs") or {}), **fields["chat_template_kwargs"]}
overrides["request_extra"] = {**extra, **fields}
sys.exit(acp.run(overrides))
`;

export function startLocalAcp(runner, cwd, overrides, fields) {
  return runner.start(['-c', interpreter, 'freehand-acp', runner.executable, localAcp,
    JSON.stringify([overrides, fields])], cwd, '/bin/sh');
}

const helper = `import json, sys, urllib.request, urllib.error, socket
from freehand.runtime import auth
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

def run():
    args = json.load(sys.stdin)
    store = auth.Store()
    key = args.get("key") or (store.api_keys().get(args["slot"]) if args.get("slot") else None)
    headers = {"Accept":"application/json"}
    if key:
        headers["Authorization"] = "Bearer " + key
    req = urllib.request.Request(args["url"] + "/models", headers=headers)
    with urllib.request.build_opener(NoRedirect()).open(req, timeout=10) as res:
        raw = res.read(2**20 + 1)
    if len(raw) > 2**20:
        raise ValueError()
    models = {}
    for m in json.loads(raw)["data"]:
        mid = m.get("id") if isinstance(m, dict) else None
        if isinstance(mid, str) and 0 < len(mid) <= 200 and not any(ord(c)<32 or ord(c)==127 for c in mid):
            label = m.get("name") if isinstance(m.get("name"), str) else mid
            models[mid] = {"id": mid, "label": label[:160]}
            levels = m.get("supported_reasoning_efforts", m.get("supported_reasoning_levels"))
            if isinstance(levels, list):
                levels = [level.get("effort") if isinstance(level, dict) else level for level in levels]
                models[mid]["efforts"] = list(dict.fromkeys(level for level in levels
                    if level in ("none", "low", "medium", "high", "xhigh", "max")))
    if not models:
        return {"error": "The server returned an empty model catalog."}
    if args.get("save") and args.get("key"):
        store.set_api_key(args["slot"], key)
    return {"models": list(models.values()), "hasKey": bool(key)}
try:
    out = run()
except urllib.error.HTTPError as e:
    out = {"error": ("Access denied. Check the API key for this server." if e.code in (401,403) else "The server returned HTTP " + str(e.code) + ". Check the API base URL.")}
except (urllib.error.URLError, TimeoutError, socket.timeout):
    out = {"error": "FreeHand could not reach the server. Check the API base URL and network connection."}
except (KeyError, ValueError, TypeError, AttributeError):
    out = {"error": "The server response did not contain an OpenAI-compatible model catalog."}
except Exception:
    out = {"error": "FreeHand could not read the catalog or store the API key."}
print(json.dumps(out))
`;

export async function probe(runner, request) {
  const text = await runner.inputCommand('/bin/sh', ['-c', interpreter, 'freehand-settings', runner.executable, helper], JSON.stringify(request));
  const result = JSON.parse(text);
  if (result.error) throw new Error(result.error);
  return result;
}
