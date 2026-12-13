"""Read actual Chromium downloads using an independent spreadsheet reader."""
import csv
import json
from pathlib import Path
from openpyxl import load_workbook

ROOT = Path("test-results/browser/exports")
HEADERS = {
    "assets": ["Tag", "Name", "Category", "Site", "Status", "Assigned user", "RAM", "Storage"],
    "staff": ["ID", "Name", "Email", "Role", "Seniority", "Site", "Status", "Assigned devices"],
    "inventory": ["Tag", "Name", "Category", "Site", "Status", "Purchase date", "Policy age"],
    "capex": ["Tag", "Category", "Site", "Status", "Cost USD", "Book years",
              "Estimated NBV USD", "Recorded NBV USD", "Effective NBV USD", "NBV source"],
}

def csv_text(value):
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)

def verify(label):
    spec = json.loads((ROOT / (label + ".json")).read_text(encoding="utf-8"))
    kind = spec["kind"]
    with (ROOT / (label + ".csv")).open(encoding="utf-8-sig", newline="") as stream:
        csv_rows = list(csv.reader(stream))
    book = load_workbook(ROOT / (label + ".xlsx"), read_only=True, data_only=False)
    try:
        assert book.sheetnames == ["Demo"]
        sheet = book["Demo"]
        cells = list(sheet.iter_rows())
        assert not any(cell.data_type == "f" for row in cells for cell in row)
        rows = [[cell.value for cell in row] for row in cells]
    finally:
        book.close()
    # Both files must agree with each other and the visible, independently recorded cohort.
    assert rows[0] == HEADERS[kind] == csv_rows[0], label
    assert [[csv_text(v) for v in row] for row in rows] == csv_rows, label
    records = rows[1:]
    assert records and [row[0] for row in records] == spec["ids"], label
    assert len(set(spec["ids"])) == len(spec["ids"]), label
    site_index = {"assets": 3, "staff": 5, "inventory": 3, "capex": 2}[kind]
    if spec["site"] != "All sites":
        assert all(row[site_index] == spec["site"] for row in records), label
    if kind == "assets":
        assert records == [["DEMO-004", "Spare laptop", "Laptop", "Demo Office A",
                            "Available", "Unassigned", "16 GB", "256 GB"]], label
    if kind == "staff":
        assert records[0][0:3] == ["DEMO-EMP-001", "Alex Example", "demo-001@example.invalid"]
        assert records[0][-1] == 2 and type(records[0][-1]) is int, label
    if kind == "inventory":
        assert any(row[0] == "DEMO-021" and row[4] == "Retired" for row in records), label
    if kind == "capex":
        assert all(row[3] != "Retired" for row in records), label
        for row in records:
            assert all(v is None or type(v) in (int, float) for v in row[4:9]), label
            assert row[8] == (row[7] if row[7] is not None else row[6]), label
        if "finance" in spec:
            expected = spec["finance"]
            row = next(row for row in records if row[0] == expected["tag"])
            assert [row[4], row[7], row[8], row[9]] == [expected["cost"], expected["recorded"], expected["effective"], "Recorded"], label
    print("PASS independent export", label)

if __name__ == "__main__":
    labels = [f"app-parity-{width}-{kind}" for width in (390, 1440)
              for kind in ("assets", "staff", "inventory", "capex", "capex-site")]
    for label in labels:
        verify(label)
    print(f"Independent reader: {len(labels)} CSV/XLSX pairs validated")
