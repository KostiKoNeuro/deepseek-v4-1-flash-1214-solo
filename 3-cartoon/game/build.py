"""Inline src/style.css and src/js/*.js into a single self-contained index.html."""
from pathlib import Path

root = Path(__file__).parent
tpl = (root / "src" / "template.html").read_text(encoding="utf-8")
css = (root / "src" / "style.css").read_text(encoding="utf-8")
parts = []
for p in sorted((root / "src" / "js").glob("*.js")):
    parts.append(p.read_text(encoding="utf-8"))
js = "\n\n".join(parts)
html = tpl.replace("/*__CSS__*/", css).replace("/*__JS__*/", js)
(root / "index.html").write_text(html, encoding="utf-8")
print("built index.html:", len(html), "bytes from", len(parts), "js parts")
