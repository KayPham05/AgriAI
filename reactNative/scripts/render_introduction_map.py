"""Render the existing web SVG geometry into a native PNG; no runtime dependency."""
from pathlib import Path

from playwright.sync_api import sync_playwright


def main():
    root = Path(__file__).resolve().parents[1]
    source = root / "dist/introduction/map.svg"
    target = root / "assets/introduction/vietnam-map.png"
    target.parent.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 480, "height": 727}, device_scale_factor=2)
        page.set_content('<style>body{margin:0}</style>' + source.read_text(encoding="utf-8"))
        page.locator("svg").screenshot(path=str(target), omit_background=True)
        browser.close()
    print(f"Rendered native map: {target.name}")


if __name__ == "__main__":
    main()
