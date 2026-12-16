"""Own disposable PostgreSQL/API fixtures for catalog HTTP and Android QA.

Uses the exact local project backend image, without the project's DB/credentials.
State and logs belong in ignored dist/. Always stop the named fixture afterward.
"""
import argparse
import json
import secrets
import shutil
import socket
import subprocess
import time
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LABEL = "agri183.catalog.qa"


def run(*args, input_text=None, timeout=180):
    result = subprocess.run(args, input=input_text, capture_output=True, text=True,
                            encoding="utf-8", timeout=timeout)
    if result.returncode:
        raise RuntimeError(f"{args[0]} {args[1]} failed: {result.stderr[-1200:]}")
    return result.stdout.strip()


def request(origin, path):
    with urllib.request.urlopen(origin + path, timeout=10) as response:
        return json.load(response)


def stop(state):
    prefix = state["prefix"]
    if not prefix.startswith("agri183-catalog-qa-"):
        raise RuntimeError("Refusing cleanup outside this fixture namespace")
    for name in reversed(state["containers"]):
        check = subprocess.run(["docker", "inspect", "--format", '{{index .Config.Labels "' + LABEL + '"}}', name], capture_output=True, text=True)
        if check.returncode == 0 and check.stdout.strip() == prefix:
            run("docker", "rm", "-f", "-v", name)
    check = subprocess.run(["docker", "network", "inspect", "--format", '{{index .Labels "' + LABEL + '"}}', prefix], capture_output=True, text=True)
    if check.returncode == 0 and check.stdout.strip() == prefix:
        run("docker", "network", "rm", prefix)


def sql_literal(value):
    return "'" + value.replace("'", "''") + "'"


def prepare_preview(state_file):
    state = json.loads(state_file.read_text(encoding="utf-8"))
    preview = state_file.parent / "preview"
    preview.mkdir()
    for name in ("src", "assets"):
        shutil.copytree(ROOT / name, preview / name)
    for name in ("package.json", "pnpm-lock.yaml", "pnpm.ps1", ".nvmrc", "tsconfig.json"):
        shutil.copy2(ROOT / name, preview / name)
    app = json.loads((ROOT / "app.json").read_text(encoding="utf-8"))
    app["expo"].update(name="AgriVision QA", slug="agrivision-catalog-qa", scheme="agrivision-qa")
    (preview / "app.json").write_text(json.dumps(app, ensure_ascii=False, indent=2), encoding="utf-8")
    # Separate Expo experience: never submit/clear the user's saved app token
    # against the QA database. Dependencies are reused without modification.
    for name in ("node_modules", ".tools"):
        target = str(ROOT / name).replace("'", "''")
        link = str(preview / name).replace("'", "''")
        run("powershell", "-NoProfile", "-Command", f"New-Item -ItemType Junction -Path '{link}' -Target '{target}' | Out-Null")
    state["preview"] = str(preview)
    state_file.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"preview": str(preview), "origin": state["origin"]}))


def start(port):
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", port))
    prefix = "agri183-catalog-qa-" + secrets.token_hex(4)
    state = {"prefix": prefix, "containers": [], "origin": f"http://127.0.0.1:{port}"}
    folder = ROOT / "dist/catalog-qa" / prefix
    folder.mkdir(parents=True)
    state_file = folder / "state.json"
    image = run("docker", "inspect", "--format", "{{.Image}}", "agriai-backend-1")
    postgres = run("docker", "image", "inspect", "--format", "{{.Id}}", "postgres:16-alpine")
    state.update(backend_image=image, postgres_image=postgres)
    try:
        # Docker Desktop does not publish host ports for an internal network.
        # Use a dedicated bridge; only the API is published, on loopback only.
        run("docker", "network", "create", "--label", f"{LABEL}={prefix}", prefix)
        db = prefix + "-db"
        state["containers"].append(db)
        run("docker", "run", "-d", "--name", db, "--label", f"{LABEL}={prefix}", "--network", prefix,
            "--tmpfs", "/var/lib/postgresql/data:rw,size=512m", "-e", "POSTGRES_DB=agri183_catalog_qa",
            "-e", "POSTGRES_HOST_AUTH_METHOD=trust", postgres)
        deadline = time.monotonic() + 40
        while True:
            ready = subprocess.run(["docker", "exec", db, "pg_isready", "-U", "postgres"], capture_output=True)
            if ready.returncode == 0:
                break
            if time.monotonic() > deadline:
                raise RuntimeError("Disposable PostgreSQL did not become ready")
            time.sleep(0.3)
        settings = ["-e", "ASPNETCORE_ENVIRONMENT=Production", "-e", f"ConnectionStrings__DefaultConnection=Host={db};Database=agri183_catalog_qa;Username=postgres",
                    "-e", "JwtSettings__Secret=" + secrets.token_hex(32), "-e", "AiService__BaseUrl=http://127.0.0.1:9",
                    "-e", "R2__ServiceUrl=https://catalog-qa.r2.cloudflarestorage.com", "-e", "R2__BucketName=qa-unused",
                    "-e", "R2__AccessKeyId=qa-unused", "-e", "R2__SecretAccessKey=qa-unused"]
        migration = prefix + "-migration"
        state["containers"].append(migration)
        migration_log = run("docker", "run", "--name", migration, "--label", f"{LABEL}={prefix}", "--network", prefix,
                            *settings, image, "--migrate")
        (folder / "migration.log").write_text(migration_log, encoding="utf-8")
        api = prefix + "-api"
        state["containers"].append(api)
        run("docker", "run", "-d", "--name", api, "--label", f"{LABEL}={prefix}", "--network", prefix,
            "--security-opt", "no-new-privileges:true", "--cap-drop", "ALL", "-p", f"127.0.0.1:{port}:8080", *settings, image)
        deadline = time.monotonic() + 40
        while True:
            try:
                request(state["origin"], "/api/plants")
                break
            except (OSError, ValueError):
                if time.monotonic() > deadline:
                    raise RuntimeError("Disposable backend did not become ready")
                time.sleep(0.3)
        pairs = request(state["origin"], "/api/plant-diseases?pageNumber=1&pageSize=100")["items"]
        pair_a = next(pair for pair in pairs if pair["conditionType"] in ("Disease", "Unknown"))
        pair_b = next(pair for pair in pairs if pair["plantId"] != pair_a["plantId"] and pair["diseaseId"] != pair_a["diseaseId"] and pair["conditionType"] in ("Disease", "Unknown"))
        state.update(pair_a=pair_a, pair_b=pair_b, medicine_ids=[], document_ids=[])
        statements = ["BEGIN;"]
        for index in range(1, 25):
            med_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f"agrivision/catalog/qa/medicine/{index}"))
            doc_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f"agrivision/catalog/qa/document/{index}"))
            pair_id = str(uuid.UUID((pair_b if index == 23 else pair_a)["id"]))
            state["medicine_ids"].append(med_id)
            state["document_ids"].append(doc_id)
            published = "false" if index == 24 else "true"
            source = state["origin"] + "/api/health"
            content = "<h2>Bài đọc kiểm thử QA</h2>" + "".join(f"<p>Đoạn {n}: Nội dung giả lập chỉ để kiểm thử khả năng đọc và cuộn, không phải khuyến nghị chăm sóc.</p>" for n in range(1, 41)) + "<script>qa_script_must_not_render()</script><p>KẾT THÚC TÀI LIỆU QA</p>"
            statements.append(f"INSERT INTO medicines (id,product_name,active_ingredient,target_use,source_url,safety_warning,label_reference,is_approved,is_public,is_active,created_at,updated_at) VALUES ('{med_id}', 'QA Thuốc tham khảo {index:02d}', 'Hoạt chất QA - dữ liệu giả lập', 'Chỉ dành cho kiểm thử', '{source}', 'QA: không sử dụng nội dung này để xử lý cây.', 'Nhãn QA {index:02d}', true, {published}, true, now(), now());")
            statements.append(f"INSERT INTO medicine_uses (medicine_id,plant_disease_id,label_directions,is_label_verified,is_approved) VALUES ('{med_id}','{pair_id}','Hướng dẫn nhãn QA, không áp dụng thực tế.',true,true);")
            statements.append(f"INSERT INTO knowledge_documents (id,title,content,source_url,is_approved,is_public,is_active,created_at,updated_at) VALUES ('{doc_id}','QA Tài liệu {index:02d}',{sql_literal(content)},'{source}',{published},{published},true,now(),now());")
            statements.append(f"INSERT INTO knowledge_document_plant_diseases (knowledge_document_id,plant_disease_id) VALUES ('{doc_id}','{pair_id}');")
            # Link/content triggers invalidate approval, as in the production
            # create -> link -> review -> publish workflow. Publish last.
            statements.append(f"UPDATE knowledge_documents SET is_approved={published},is_public={published} WHERE id='{doc_id}';")
        statements.append("COMMIT;")
        run("docker", "exec", "-i", db, "psql", "-U", "postgres", "-d", "agri183_catalog_qa", "-v", "ON_ERROR_STOP=1", input_text="\n".join(statements))
        for endpoint in ("medicines", "knowledge-documents"):
            page = request(state["origin"], f"/api/{endpoint}?pageNumber=1&pageSize=20")
            if page["totalCount"] != 23 or len(page["items"]) != 20:
                raise RuntimeError(f"Fixture public {endpoint} did not match the seeded 23 records")
        state_file.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
        print(json.dumps({"state_file": str(state_file), "origin": state["origin"], "public_medicines": 23, "public_documents": 23}))
    except BaseException:
        for name in state["containers"]:
            logs = subprocess.run(["docker", "logs", "--tail", "100", name], capture_output=True, text=True, encoding="utf-8")
            (folder / (name + ".log")).write_text(logs.stdout + logs.stderr, encoding="utf-8")
        stop(state)
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["start", "stop", "preview"])
    parser.add_argument("--port", type=int, default=15983)
    parser.add_argument("--state", type=Path)
    arguments = parser.parse_args()
    if arguments.action == "start":
        start(arguments.port)
    elif arguments.action == "preview":
        if not arguments.state:
            parser.error("--state is required for preview")
        prepare_preview(arguments.state)
    else:
        if not arguments.state:
            parser.error("--state is required for stop")
        stop(json.loads(arguments.state.read_text(encoding="utf-8")))
        print("Removed only this fixture's labelled containers/network.")
