"""
Buat ulang data/data.js dari file Excel "Alat Peraga LK".

Pemakaian:
    pip install openpyxl
    python tools/xlsx_ke_data.py "Alat_Peraga_LK.xlsx"

Catatan:
- Setiap sheet menjadi satu kategori (Gambar Flanel, Gambar Peraga, Gambar Print).
- Baris data dimulai setelah baris header "KODE | JUDUL".
- Nilai gambar yang sudah ada di data/data.js tetap dipertahankan (dicocokkan lewat kategori + kode).
- Excel harus pernah disimpan dari Excel/LibreOffice supaya kode hasil rumus ikut tersimpan.
"""
import json, re, sys, datetime, pathlib
import openpyxl

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "data.js"

def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", str(s).lower()).strip("-")

def load_existing():
    if not OUT.exists():
        return {}
    txt = OUT.read_text(encoding="utf-8")
    m = re.search(r"=\s*(\{.*\})\s*;?\s*$", txt, re.S)
    if not m:
        return {}
    data = json.loads(m.group(1))
    return {(i["kategori"], i["kode"]): i.get("gambar", "") for i in data.get("items", [])}

def to_js(data):
    """Format sama dengan hasil 'Unduh untuk publikasi' di website: satu item per baris."""
    j = lambda v: json.dumps(v, ensure_ascii=False)
    lines = [
        "// Data katalog alat peraga. Dibuat lewat Mode Edit di website atau tools/xlsx_ke_data.py.",
        "// Boleh diedit manual, asal format JSON-nya tetap benar.",
        "window.ALAT_PERAGA = {",
        f' "updated": {j(data["updated"])},',
        ' "categories": [',
        ",\n".join("  " + j(c) for c in data["categories"]),
        " ],",
        ' "items": [',
        ",\n".join("  " + j(i) for i in data["items"]),
        " ]",
        "};",
        "",
    ]
    return "\n".join(lines)

def main(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    old_images = load_existing()
    categories, items = [], []
    for ws in wb.worksheets:
        name = ws.title.strip()
        cid = slug(name.replace("Gambar", "")) or slug(name)
        categories.append({"id": cid, "nama": name})
        started = False
        for row in ws.iter_rows(values_only=True):
            kode, judul = (list(row) + [None, None])[:2]
            if not started:
                if str(kode or "").strip().upper() == "KODE":
                    started = True
                continue
            if kode is None and judul is None:
                continue
            if isinstance(kode, float) and kode.is_integer():
                kode = int(kode)
            kode = str(kode or "").strip()
            judul = re.sub(r"\s+", " ", str(judul or "")).strip()
            if not kode and not judul:
                continue
            items.append({
                "id": f"{cid}-{slug(kode) or len(items)}",
                "kategori": cid,
                "kode": kode,
                "judul": judul,
                "gambar": old_images.get((cid, kode), ""),
            })
    # pastikan id unik
    seen = {}
    for it in items:
        base = it["id"]
        if base in seen:
            seen[base] += 1
            it["id"] = f"{base}-{seen[base]}"
        else:
            seen[base] = 1
    data = {
        "updated": datetime.datetime.now().isoformat(timespec="seconds"),
        "categories": categories,
        "items": items,
    }
    OUT.write_text(to_js(data), encoding="utf-8")
    print(f"{len(items)} item dari {len(categories)} kategori ditulis ke {OUT}")

if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit("Pemakaian: python tools/xlsx_ke_data.py <file.xlsx>")
    main(sys.argv[1])
