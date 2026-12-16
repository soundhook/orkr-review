"""ORKr deploy gate. A deploy script may only be generated for a tree that has a FRESH pass from the real-plan-shaped fixture suite.
Pass = /workspace/orkr-review/deploy-pass/<tree_hash>.json, written only by run-fixture-suite.sh when every combo passed, less than 2 hours old,
and tree_hash = sha256 over every file under public/ and src/ (relative path + file sha256). Changing one byte of the tree voids the pass.
The generated deploy script carries GATE = {tree, expires}; the shared deploy tail refuses to run without it or after it expires.
Rollback scripts (restoring a build that already was live) are the one exemption: gate_for_rollback()."""
import hashlib, json, os, sys, time
ROOT = "/workspace/orkr-review"; PASS_DIR = ROOT + "/deploy-pass"; MAX_AGE = 2 * 3600
def tree_hash(tree):
    h = hashlib.sha256()
    for top in ("public", "src"):
        base = os.path.join(tree, top)
        if not os.path.isdir(base): raise SystemExit("DEPLOY GATE: refused. " + base + " is missing.")
        for d, _, ns in sorted(os.walk(base)):
            for n in sorted(ns):
                p = os.path.join(d, n); rel = os.path.relpath(p, tree)
                h.update(rel.encode() + b"\0" + hashlib.sha256(open(p, "rb").read()).hexdigest().encode() + b"\n")
    return h.hexdigest()
def pass_file(th): return os.path.join(PASS_DIR, th[:32] + ".json")
def require_pass(tree, max_age=MAX_AGE):
    th = tree_hash(tree); pf = pass_file(th)
    def refuse(why): raise SystemExit("DEPLOY GATE: refused. " + why + "\n  tree: " + tree + "\n  tree hash: " + th[:32] + "\n  Run: bash " + ROOT + "/gate/run-fixture-suite.sh " + tree + "\n  (see " + ROOT + "/DEPLOY-GATE.md)")
    if not os.path.exists(pf): refuse("no pass file from the real-plan fixture suite for this exact tree (public/ + src/).")
    j = json.load(open(pf))
    if j.get("tree_hash") != th or j.get("fail", 1) != 0 or j.get("combos_passed") != j.get("combos_total") or not j.get("combos_total"): refuse("the pass file does not match this tree or records failures.")
    age = time.time() - j["pass_at"]
    if age > max_age: refuse("the pass is %d minutes old (limit %d). Rerun the suite." % (age // 60, max_age // 60))
    return {"tree": th[:32], "pass_at": int(j["pass_at"] * 1000), "expires": int((j["pass_at"] + max_age) * 1000), "combos": j["combos_total"]}
def gate_for_rollback(): return {"tree": "rollback", "rollback": True, "expires": int((time.time() + 24 * 3600) * 1000)}
if __name__ == "__main__":
    t = sys.argv[1]; print(json.dumps(require_pass(t)))
