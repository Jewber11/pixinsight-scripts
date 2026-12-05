#!/usr/bin/env python3
"""Embed the four local workflow guides in a PixInsight JavaScript include file."""
from pathlib import Path
import argparse
import json
import re

GUIDES = {
    "galaxy": "01_Galaxy_LRGB_Ha_Workflow.md",
    "sho": "02_SHO_Nebula_Workflow.md",
    "hoo": "03_HOO_SNR_Workflow.md",
    "dust": "04_IFN_Dust_Reflection_Workflow.md",
}


def stages(text, family):
    headings = list(re.finditer(r"^# (\d+)\. (.+)$", text, re.M))
    result = []
    for index, heading in enumerate(headings):
        number = int(heading.group(1))
        title = heading.group(2).strip()
        if "summary chain" in title.lower():
            continue
        end = headings[index + 1].start() if index + 1 < len(headings) else len(text)
        body = text[heading.end():end]
        body = re.sub(r"^---\s*$", "", body, flags=re.M).strip()
        result.append({"id": f"{family}-{number}", "title": title, "detail": body})
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("workflow_directory", type=Path)
    args = parser.parse_args()
    data = {
        key: stages((args.workflow_directory / name).read_text(encoding="utf-8"), key)
        for key, name in GUIDES.items()
    }
    output = Path(__file__).with_name("guide_data.jsh")
    output.write_text(
        "/* Embedded from the four workflow guides in ~/Desktop/pi_processing/workflows. */\n"
        + "var WN_GUIDES = " + json.dumps(data, ensure_ascii=True, indent=2) + ";\n",
        encoding="utf-8",
    )
    print("Wrote", output, "with", sum(map(len, data.values())), "stages")


if __name__ == "__main__":
    main()
