"""Explicit Android catalog QA; synthetic API fixture and user-approved device only."""
import argparse
import json
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path


class AndroidCatalog:
    def __init__(self, adb, serial, output):
        self.adb = [adb, "-s", serial]
        self.output = output
        output.mkdir(parents=True, exist_ok=True)

    def run(self, *args):
        return subprocess.run([*self.adb, *args], check=True, capture_output=True, timeout=20).stdout

    def shell(self, *args):
        return self.run("shell", *args).decode("utf-8").strip()

    def tree(self):
        windows = self.shell("dumpsys", "window")
        focused = [line for line in windows.splitlines() if "mCurrentFocus=" in line]
        if not any("host.exp.exponent" in line for line in focused):
            raise RuntimeError("Expo is not foreground; stopped before reading another app")
        self.shell("uiautomator", "dump", "/sdcard/agri183-catalog-qa.xml")
        return ET.fromstring(self.run("exec-out", "cat", "/sdcard/agri183-catalog-qa.xml"))

    @staticmethod
    def bounds(node):
        return [int(value) for value in re.findall(r"\d+", node.get("bounds", ""))]

    def find(self, tree, label, prefix=False):
        for node in tree.iter("node"):
            values = (node.get("content-desc", ""), node.get("text", ""))
            matched = any(value.startswith(label) if prefix else value == label for value in values)
            bounds = self.bounds(node)
            if matched and len(bounds) == 4 and bounds[2] > bounds[0] and bounds[3] > bounds[1]:
                return node
        return None

    def wait(self, label, prefix=False):
        deadline = time.monotonic() + 45
        while time.monotonic() < deadline:
            tree = self.tree()
            if self.find(tree, label, prefix) is not None:
                return tree
            time.sleep(0.2)
        raise AssertionError(f"Expected QA content was not reached: {label}")

    def launch(self, path):
        self.shell("am", "start", "-a", "android.intent.action.VIEW", "-d", "exp://127.0.0.1:8097/--/" + path, "host.exp.exponent")
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            windows = self.shell("dumpsys", "window")
            if any("mCurrentFocus=" in line and "host.exp.exponent" in line for line in windows.splitlines()):
                return
            time.sleep(0.2)
        raise RuntimeError("Expo did not become foreground after launching QA")

    def tap(self, tree, label, prefix=False):
        node = self.find(tree, label, prefix)
        if node is None:
            raise AssertionError(f"Missing visible action: {label}")
        left, top, right, bottom = self.bounds(node)
        self.shell("input", "tap", str((left + right) // 2), str((top + bottom) // 2))

    def reach(self, label, prefix=False, limit=60):
        for _ in range(limit):
            tree = self.tree()
            if self.find(tree, label, prefix) is not None:
                return tree
            for _ in range(3):
                self.shell("input", "swipe", "350", "1320", "350", "720", "120")
        raise AssertionError(f"Cannot scroll to QA content: {label}")

    def save(self, name, tree):
        ET.ElementTree(tree).write(self.output / (name + ".xml"), encoding="utf-8")
        (self.output / (name + ".png")).write_bytes(self.run("exec-out", "screencap", "-p"))


def check(device, state):
    cases = []
    original_scale = device.shell("settings", "get", "system", "font_scale")
    try:
        device.launch("catalog/medicines")
        tree = device.wait("QA Thuốc tham khảo 01", prefix=True)
        device.tap(tree, "QA Thuốc tham khảo 01", prefix=True)
        device.wait("QA Thuốc tham khảo 01")
        tree = device.reach("QA: không sử dụng nội dung này để xử lý cây.")
        device.save("medicine-detail-100", tree)
        cases.append("Native medicine detail: real QA warning/title")

        device.launch("catalog/medicines")
        device.wait("QA Thuốc tham khảo 01", prefix=True)
        tree = device.reach("Tải thêm")
        device.tap(tree, "Tải thêm")
        tree = device.reach("QA Thuốc tham khảo 23", prefix=True)
        device.save("medicine-page2", tree)
        cases.append("Native medicine load-more reaches page 2 record 23")

        for index, scale in enumerate((1.0, 2.0)):
            device.shell("settings", "put", "system", "font_scale", str(scale))
            # Android recreates the Expo activity after a font configuration
            # change. Let it settle before delivering the test route intent.
            time.sleep(3)
            # A different record remounts the detail instead of preserving the
            # previous record's end-of-article scroll position after font change.
            device.launch("catalog/documents/" + state["document_ids"][index])
            if scale == 2.0:
                # Expo Go consumes the first intent while rebuilding its
                # experience on this device. Reopen once after that transition.
                time.sleep(5)
                device.launch("catalog/documents/" + state["document_ids"][index])
            tree = device.wait(f"QA Tài liệu {index + 1:02d}")
            device.save(f"document-{int(scale * 100)}-top", tree)
            tree = device.reach("Nguồn: 127.0.0.1")
            assert any("KẾT THÚC TÀI LIỆU QA" in node.get("text", "") for node in tree.iter("node"))
            assert not any("qa_script_must_not_render" in node.get("text", "") for node in tree.iter("node"))
            source = device.find(tree, "Nguồn: 127.0.0.1")
            left, top, right, bottom = device.bounds(source)
            assert 0 <= left < right <= 720 and top < bottom <= 1520
            assert bottom - top >= 96, "Source action is smaller than 48 logical at density 2"
            device.save(f"document-{int(scale * 100)}-end", tree)
            cases.append(f"Native long document {int(scale * 100)}%: end reachable, no script text, source target >=48 logical")
    finally:
        device.shell("settings", "put", "system", "font_scale", original_scale)
        device.shell("am", "start", "-a", "android.intent.action.VIEW", "-d", "exp://127.0.0.1:8096/--/catalog", "host.exp.exponent")
        (device.output / "result.json").write_text(json.dumps({"cases": cases, "original_font_scale": original_scale, "restored_font_scale": device.shell("settings", "get", "system", "font_scale")}, ensure_ascii=False, indent=2), encoding="utf-8")
    return cases


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--adb", required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--state", required=True, type=Path)
    parser.add_argument("--allow-physical-device", action="store_true")
    args = parser.parse_args()
    if not args.serial.startswith("emulator-") and not args.allow_physical_device:
        parser.error("Physical devices require explicit --allow-physical-device after user approval")
    state = json.loads(args.state.read_text(encoding="utf-8"))
    device = AndroidCatalog(args.adb, args.serial, args.state.parent / "native")
    print(json.dumps(check(device, state), ensure_ascii=False))
