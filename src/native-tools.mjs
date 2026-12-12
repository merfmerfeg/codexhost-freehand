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
exec "$py" -I -c "$2"`;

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
    if not models:
        return {"error": "Сервер вернул пустой каталог моделей."}
    if args.get("save") and args.get("key"):
        store.set_api_key(args["slot"], key)
    return {"models": list(models.values()), "hasKey": bool(key)}
try:
    out = run()
except urllib.error.HTTPError as e:
    out = {"error": ("Сервер отказал в доступе. Проверьте API-ключ." if e.code in (401,403) else "Сервер вернул HTTP " + str(e.code) + ". Проверьте адрес API.")}
except (urllib.error.URLError, TimeoutError, socket.timeout):
    out = {"error": "FreeHand не смог подключиться к серверу. Проверьте адрес и сеть."}
except (KeyError, ValueError, TypeError, AttributeError):
    out = {"error": "Ответ сервера не содержит каталог OpenAI-совместимых моделей."}
except Exception:
    out = {"error": "Не удалось прочитать каталог или сохранить ключ в FreeHand."}
print(json.dumps(out))
`;

export async function probe(runner, request) {
  const text = await runner.inputCommand('/bin/sh', ['-c', interpreter, 'freehand-settings', runner.executable, helper], JSON.stringify(request));
  const result = JSON.parse(text);
  if (result.error) throw new Error(result.error);
  return result;
}
