"""Merge additional operational instruction .docx files from a second archive.
Only inserts bots whose (normalized_name) is not already present.
Assigns them to categories by best-match to existing categories, or a new 'Additional' category.
"""
import os
import re
import uuid
import asyncio
from pathlib import Path
from datetime import datetime, timezone

from motor.motor_asyncio import AsyncIOMotorClient
from docx import Document
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]

SOURCE_DIR = Path("/tmp/aiwt2/AIWebTools Operational Instructions (0-9 to Co)")


def clean_bot_name(filename: str) -> str:
    stem = Path(filename).stem
    stem = re.sub(r"\s*[-–]\s*Operational\s+Instructions.*$", "", stem, flags=re.IGNORECASE)
    stem = re.sub(r"\s*Operational\s+Instructions.*$", "", stem, flags=re.IGNORECASE)
    stem = re.sub(r"\s*\[.*?\]\s*", " ", stem)
    stem = re.sub(r"\bGPT\b\s*$", "", stem).strip()
    return (stem or Path(filename).stem).strip(" -")


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", s.lower())


def extract_docx_text(path: Path) -> str:
    try:
        doc = Document(str(path))
        parts = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                for cell in row.cells:
                    if cell.text.strip():
                        parts.append(cell.text.strip())
        return "\n".join(parts)
    except Exception:
        return ""


def short_description(text: str, max_len: int = 500) -> str:
    if not text:
        return "Custom GPT with operational instructions."
    lines = [l.strip() for l in text.split("\n") if l.strip()]
    body = " ".join(lines[1:12]) if len(lines) > 1 else lines[0]
    body = re.sub(r"\s+", " ", body)
    if len(body) > max_len:
        body = body[: max_len - 1] + "…"
    return body


async def main():
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]

    # existing names (normalized)
    existing = set()
    async for b in db.bots.find({}, {"_id": 0, "name": 1}):
        existing.add(norm(b["name"]))
    print(f"Existing bots: {len(existing)}")

    # Load categories
    cats = await db.categories.find({}, {"_id": 0}).to_list(500)
    cat_by_norm_word = {}
    for c in cats:
        words = re.split(r"[,\s]+", c["name"].lower())
        for w in words:
            w = w.strip(",.:; ")
            if len(w) >= 4:
                cat_by_norm_word.setdefault(w, c["id"])

    # find or create catch-all category
    misc = next((c for c in cats if c["name"].lower().startswith("additional")), None)
    if not misc:
        misc = {
            "_id": str(uuid.uuid4()),
            "id": str(uuid.uuid4()),
            "name": "Additional & Custom Bots",
            "slug": "43-additional-custom-bots",
            "raw_name": "43 Additional Custom",
            "bot_count": 0,
            "order": 99,
        }
        misc["_id"] = misc["id"]
        await db.categories.insert_one(misc)

    added = 0
    per_cat_delta: dict[str, int] = {}

    docs = list(SOURCE_DIR.rglob("*.docx"))
    print(f"Scanning {len(docs)} candidate docs from archive 2…")

    to_insert = []
    for docx_file in sorted(docs):
        name = clean_bot_name(docx_file.name)
        key = norm(name)
        if not key or key in existing:
            continue
        existing.add(key)
        text = extract_docx_text(docx_file)
        desc = short_description(text)

        # Best-match category by any matching word in name/description
        cat_id = None
        cat_name = "Additional & Custom Bots"
        cat_slug = "43-additional-custom-bots"
        candidates = (name + " " + desc).lower()
        for w, cid in cat_by_norm_word.items():
            if re.search(rf"\b{re.escape(w)}\b", candidates):
                cat_id = cid
                # find its name
                for c in cats:
                    if c["id"] == cid:
                        cat_name = c["name"]
                        cat_slug = c["slug"]
                        break
                break
        if not cat_id:
            cat_id = misc["id"]

        is_image = any(k in cat_name.lower() or k in name.lower() for k in ["image", "visual", "coloring", "video", "film prompt", "art"])
        bot_id = str(uuid.uuid4())
        to_insert.append(
            {
                "_id": bot_id,
                "id": bot_id,
                "name": name,
                "category_id": cat_id,
                "category_name": cat_name,
                "category_slug": cat_slug,
                "description": desc,
                "instructions": text,
                "is_image_bot": is_image,
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
        )
        per_cat_delta[cat_id] = per_cat_delta.get(cat_id, 0) + 1
        added += 1

    B = 500
    for i in range(0, len(to_insert), B):
        await db.bots.insert_many(to_insert[i : i + B])

    # Update bot_count per category
    for cid, delta in per_cat_delta.items():
        await db.categories.update_one({"id": cid}, {"$inc": {"bot_count": delta}})

    total = await db.bots.count_documents({})
    print(f"\nAdded {added} new bots (skipped duplicates). Library total: {total}.")
    client.close()


if __name__ == "__main__":
    asyncio.run(main())
