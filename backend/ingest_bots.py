"""Ingest 1,748 operational instruction .docx files into MongoDB.
Reads /tmp/aiwebtools/01_OPERATIONAL_INSTRUCTIONS/<category>/<bot>.docx
Creates two collections: `bots` and `categories`.
Idempotent: drops and re-creates the collections.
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

SOURCE_DIR = Path("/tmp/aiwebtools/01_OPERATIONAL_INSTRUCTIONS")


def slugify(text: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9]+", "-", text).strip("-").lower()
    return s or "misc"


def clean_category_name(raw: str) -> str:
    # "01 Afterlife- Divination - Spirit"  -> "Afterlife, Divination, Spirit"
    s = re.sub(r"^\d+\s+", "", raw).strip()
    s = s.replace("- ", ", ").replace("-", ", ")
    s = re.sub(r"\s+", " ", s)
    parts = [p.strip() for p in s.split(",") if p.strip()]
    return ", ".join(parts)


def clean_bot_name(filename: str) -> str:
    stem = Path(filename).stem
    # Remove trailing " - Operational Instructions" variants
    stem = re.sub(r"\s*[-–]\s*Operational\s+Instructions.*$", "", stem, flags=re.IGNORECASE)
    stem = re.sub(r"\s*Operational\s+Instructions.*$", "", stem, flags=re.IGNORECASE)
    stem = re.sub(r"\s*\[.*?\]\s*", " ", stem)
    stem = re.sub(r"\bGPT\b\s*$", "", stem).strip()
    if not stem:
        stem = Path(filename).stem
    return stem.strip(" -")


def extract_docx_text(path: Path) -> str:
    try:
        doc = Document(str(path))
        parts = []
        for p in doc.paragraphs:
            t = p.text.strip()
            if t:
                parts.append(t)
        for table in doc.tables:
            for row in table.rows:
                for cell in row.cells:
                    t = cell.text.strip()
                    if t:
                        parts.append(t)
        return "\n".join(parts)
    except Exception as e:
        return f""


def short_description(text: str, max_len: int = 500) -> str:
    if not text:
        return "Custom GPT with operational instructions."
    first_line = text.split("\n", 1)[0]
    # Skip if it's just the title
    lines = [l.strip() for l in text.split("\n") if l.strip()]
    body = " ".join(lines[1:12]) if len(lines) > 1 else first_line
    body = re.sub(r"\s+", " ", body)
    if len(body) > max_len:
        body = body[: max_len - 1] + "…"
    return body or "Custom GPT with operational instructions."


async def main():
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]

    print(f"Connected to {DB_NAME}. Dropping bots+categories…")
    await db.bots.drop()
    await db.categories.drop()

    categories = []
    bots = []

    if not SOURCE_DIR.exists():
        print(f"Source dir missing: {SOURCE_DIR}")
        return

    for cat_dir in sorted(SOURCE_DIR.iterdir()):
        if not cat_dir.is_dir():
            continue
        cat_raw = cat_dir.name
        cat_name = clean_category_name(cat_raw)
        cat_slug = slugify(cat_raw)
        cat_id = str(uuid.uuid4())
        bot_count = 0

        for docx_file in sorted(cat_dir.iterdir()):
            if docx_file.suffix.lower() != ".docx":
                continue
            name = clean_bot_name(docx_file.name)
            text = extract_docx_text(docx_file)
            desc = short_description(text)
            is_image = any(
                k in cat_name.lower() or k in name.lower()
                for k in ["image generation", "visual art", "coloring", "video", "film prompt"]
            )
            bot = {
                "_id": str(uuid.uuid4()),
                "id": str(uuid.uuid4()),
                "name": name,
                "category_id": cat_id,
                "category_name": cat_name,
                "category_slug": cat_slug,
                "description": desc,
                "instructions": text,
                "is_image_bot": is_image,
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
            bots.append(bot)
            bot_count += 1

        categories.append(
            {
                "_id": cat_id,
                "id": cat_id,
                "name": cat_name,
                "slug": cat_slug,
                "raw_name": cat_raw,
                "bot_count": bot_count,
                "order": int(re.match(r"^(\d+)", cat_raw).group(1)) if re.match(r"^\d+", cat_raw) else 99,
            }
        )
        print(f"  {cat_raw}: {bot_count} bots")

    if categories:
        await db.categories.insert_many(categories)
    # Insert bots in chunks
    B = 500
    for i in range(0, len(bots), B):
        await db.bots.insert_many(bots[i : i + B])

    await db.bots.create_index("category_id")
    await db.bots.create_index("name")
    await db.bots.create_index([("name", "text"), ("description", "text")])

    print(f"\nDone. Categories={len(categories)}  Bots={len(bots)}")
    client.close()


if __name__ == "__main__":
    asyncio.run(main())
