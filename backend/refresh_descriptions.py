"""Recompute description field for every bot from its full instructions
so descriptions no longer get cut off in the UI. Non-destructive: keeps the
full instructions verbatim."""
import asyncio, os, re
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
load_dotenv()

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
    c = AsyncIOMotorClient(os.environ['MONGO_URL'])
    db = c[os.environ['DB_NAME']]
    n = 0
    async for b in db.bots.find({}, {"_id": 0, "id": 1, "instructions": 1}):
        desc = short_description(b.get("instructions") or "")
        await db.bots.update_one({"id": b["id"]}, {"$set": {"description": desc}})
        n += 1
    print(f"Updated descriptions for {n} bots.")

asyncio.run(main())
