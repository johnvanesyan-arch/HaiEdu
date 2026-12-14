"""Rebuild the planning map from two local, fingerprinted ARLIS appendices.

This is an offline editorial tool for the 2026 Physics programme. It neither
contacts a provider nor produces database rows, item approvals or releases.
"""
import argparse
import hashlib
import json
import re
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path
from zipfile import ZipFile

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
OUTPUT = Path(__file__).resolve().parents[1] / "docs/content/physics-8-12-programme-map-20261214.json"
SOURCES = {
    "standard": (229259, 367070, "619a30f43ca972d138e738dbfff0797d17f8bb12ff533894490b88af99537397"),
    "programme": (229331, 367081, "966f79b4570fa3c6cee0263bd3776ac4aff0fcea6242d2c48121256309f53478"),
}
# Editorial search references, by theme in printed order. Row numbers are
# one-based in the applicable band table. These are deliberately many-to-many.
REFERENCES = {
    8: ["5-12", "36-38,41-43", "13-18", "47,54-57", "58-61"],
    9: ["62-67,70-71", "68-69,72-77", "78-80", "81-83", "84-91"],
    10: ["1-3", "2-3", "4-6", "9-10", "4-8", "11-12,15-16", "17-20",
         "23-26", "27-34", "21-22", "13-14", "35-37", "38-41"],
    11: ["42-48", "49-51", "52-61", "62-67", "68-70", "71", "72-76", "77-80", "81-82"],
    12: ["83-86", "91-92", "85,87-90", "93-96", "97-98,102", "99-104", "105-110", "111-115"],
}
# Two pairs of separately numbered outcomes share a single Word paragraph.
SPLITS = {(12, 3): "7․ Հյույգենսի", (12, 6): "9․Ներկայացնել լազերների"}
EXPECTED = {8: (28, 6), 9: (31, 7), 10: (68, 19), 11: (53, 9), 12: (70, 8)}


def verify(condition, message):
    if not condition:
        raise ValueError(message)


def text(node):
    return " ".join("".join(t.text or "" for t in node.iter(W + "t")).split())


def load(path, source):
    verify(hashlib.sha256(path.read_bytes()).hexdigest() == SOURCES[source][2],
           f"Unexpected {source} revision. Reconcile the source before rebuilding.")
    with ZipFile(path) as z:
        return ET.fromstring(z.read("word/document.xml")).find(W + "body")


def standards(body):
    tables = body.findall(W + "tbl")
    bands = {}
    for index, (band, size) in enumerate([("7-9", 91), ("10-12", 115)]):
        rows = tables[index].findall(W + "tr")
        verify(len(rows) == size, band)
        codes = []
        for row in rows:
            cells = [text(p) for p in row.iter(W + "p") if text(p)]
            verify(len(cells) == 2 and "/" in cells[0], cells[0])
            codes.append(cells[0])
        bands[band] = codes
    return bands


def expand(spec):
    result = []
    for part in spec.split(","):
        ends = [int(value) for value in part.split("-")]
        result.extend(range(ends[0], ends[-1] + 1))
    return result


def outcomes(grade, number, entries, seen):
    verify(entries[0][1].startswith("Թեմայի նպատակին"), (grade, number))
    result = []
    kind = None
    counts = Counter()
    for paragraph, statement in entries[1:]:
        marker = re.fullmatch(r"(?:[12][.․]\s*)?(Պարտադիր|Լրացուցիչ)", statement)
        if marker:
            kind = "mandatory" if marker[1] == "Պարտադիր" else "additional"
            continue
        verify(kind, (grade, number, paragraph))
        parts = [statement]
        split = SPLITS.get((grade, number))
        if split and split in statement:
            at = statement.index(split)
            parts = [statement[:at], statement[at:]]
            seen.add((grade, number))
        for part, value in enumerate(parts, 1):
            counts[kind] += 1
            ordinal = counts[kind]
            printed = re.match(r"^(\d+)[․.)]", value)
            if printed:
                verify(int(printed[1]) == ordinal, (grade, number, kind, ordinal))
            result.append({
                "localId": f"PHY{grade}-T{number:02}-{kind[0].upper()}{ordinal:02}",
                "level": kind, "paragraph": paragraph, "part": part, "statementHy": value,
            })
    verify(counts["mandatory"] > 0, (grade, number))
    return result


def extract(body, codes):
    grade = table = 0
    units = []
    seen = set()
    for block in body:
        if block.tag == W + "p":
            heading = re.fullmatch(r"(\d+)-ՐԴ ԴԱՍԱՐԱՆ", text(block))
            if heading:
                grade = int(heading[1])
            continue
        if block.tag != W + "tbl":
            continue
        table += 1
        if grade not in REFERENCES:
            continue
        band = "7-9" if grade <= 9 else "10-12"
        rows = block.findall(W + "tr")
        for i, row in enumerate(rows):
            heading = re.fullmatch(r"ԹԵՄԱ (\d+)", text(row))
            if heading:
                number = int(heading[1])
                refs = expand(REFERENCES[grade][number - 1])
                units.append({
                    "grade": grade, "theme": number, "titleHy": text(rows[i + 1]),
                    "themeTable": table, "themeRow": i + 1, "standardBand": band,
                    "candidateStandardRows": refs,
                    "candidateStandardLabels": [codes[band][r - 1] for r in refs],
                })
            if text(row).upper().startswith("ՎԵՐՋՆԱՐԴՅՈՒՆՔ"):
                unit = units[-1]
                verify(unit["grade"] == grade and "outcomes" not in unit, (grade, table, i))
                entries = [(n, text(p)) for n, p in enumerate(rows[i + 1].iter(W + "p"), 1) if text(p)]
                unit.update(outcomeTable=table, outcomeRow=i + 2,
                            outcomes=outcomes(grade, unit["theme"], entries, seen))
    verify(seen == set(SPLITS), "Joined paragraphs were not accounted for")
    verify([(u["grade"], u["theme"]) for u in units] ==
           [(g, n) for g, refs in REFERENCES.items() for n in range(1, len(refs) + 1)],
           "Theme sequence changed")
    for g, expected in EXPECTED.items():
        counts = Counter(o["level"] for u in units if u["grade"] == g for o in u["outcomes"])
        verify((counts["mandatory"], counts["additional"]) == expected, (g, counts))
    return units


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("standard", type=Path)
    parser.add_argument("programme", type=Path)
    parser.add_argument("--write", action="store_true", help="rewrite the offline map after validation")
    args = parser.parse_args()
    codes = standards(load(args.standard, "standard"))
    themes = extract(load(args.programme, "programme"), codes)
    result = {
        "schemaVersion": "haiedu-physics-8-12-source-plan-v1",
        "status": "planning-only",
        "sources": {role: {"act": f"https://www.arlis.am/hy/acts/{act}",
                           "attachment": f"https://www.arlis.am/acts/files/{file_id}/{digest}",
                           "sha256": digest}
                    for role, (act, file_id, digest) in SOURCES.items()},
        "locatorNote": "One-based DOCX table, row, paragraph and part. Whitespace normalized. Local IDs are editorial. Candidate standard rows are thematic leads only.",
        "themes": themes,
    }
    data = (json.dumps(result, ensure_ascii=False, indent=2) + "\n").encode()
    if args.write:
        OUTPUT.write_bytes(data)
    else:
        verify(OUTPUT.read_bytes() == data, "Stored map differs from the verified source projection")
    print(len(themes), "themes", sum(len(t["outcomes"]) for t in themes), "outcomes", hashlib.sha256(data).hexdigest())


if __name__ == "__main__":
    main()
