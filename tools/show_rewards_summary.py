import json
from pathlib import Path

d = json.loads(Path(__file__).resolve().parent.parent.joinpath("data", "rewards", "rewards_rules.json").read_text(encoding="utf-8"))
for sheet in d["sheets"]:
    print("=" * 80)
    print(sheet["title"], sheet["state"], sheet["stats"])
    for table in sheet["tables"]:
        print(f"\nTABLE header_row={table['header_row']} heading={table['heading']!r} rules={len(table['rules'])}")
        print("columns:", table["columns"])
        for rule in table["rules"][:8]:
            print(
                " ",
                rule["row"],
                "|",
                rule["category"].replace("\n", " / "),
                "|",
                rule["subcategory"].replace("\n", " / "),
                "|",
                rule["section"].replace("\n", " / "),
                "|",
                rule["reward"],
                "|",
                rule["localization"],
            )
