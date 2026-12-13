import asyncio
import os
import sys
from datetime import datetime, timedelta, timezone

backend_dir = os.path.join(os.path.dirname(__file__), "backend")
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.database.session import AsyncSessionLocal
from app.models.entities import User, UsernameListing
from sqlalchemy import select


BOYS_NAMES = [
    "aziz", "alisher", "shoxrux", "jasur", "sardor", "farrux", "bobur", "otabek",
    "dilshod", "sanjar", "bekzod", "javohir", "islom", "azamat", "eldor", "umar",
    "akmal", "anvar", "umid", "rustam", "temur", "ulugbek", "davron", "sherzod",
    "jamshid", "mirzo", "firdavs", "behruz", "diyor", "abbos", "doniyor", "ilhom",
    "oybek", "jahongir", "kamol", "muhammad", "abdulloh", "ibrohim", "yusuf", "bilol",
]

GIRLS_NAMES = [
    "madina", "sevara", "malika", "laylo", "rayhon", "kamola", "nigora", "shahzoda",
    "dilnoza", "gulnora", "zarina", "shaxnoza", "yulduz", "nozima", "shirin", "aziza",
    "feruza", "dildora", "mohira", "zilola", "munisa", "lola", "asaliya", "jasmina",
    "kumush", "nargiza", "gulchehra", "roza", "sabina", "amina", "muslima", "fotima",
    "zuhra", "marjona", "parizoda", "sevinch", "oysha", "zebo", "gulnoza", "dinora",
]

CARS = ["mercedes", "bmw", "malibu", "onix", "gentra"]

CITIES_12 = [
    "toshkent", "samarqand", "buxoro", "andijon", "fargona", "namangan",
    "xiva", "termiz", "qarshi", "nukus", "jizzax", "navoiy",
]

SPECIAL_500 = ["uzbek", "ozbekiston", "uz", "uzb"]


async def upsert_listing(session, owner_id: int, username: str, price_usd: int, category: str, ends_at: datetime):
    res = await session.execute(select(UsernameListing).where(UsernameListing.username == username))
    existing = res.scalars().first()
    price_uzs = float(price_usd * 13000)
    coins = int(price_usd * 130)
    if existing:
        existing.price_usd = price_usd
        existing.price_uzs = price_uzs
        existing.current_price_coins = coins
        existing.buyout_price_coins = coins
        existing.category = category
        existing.is_sold = False
        existing.expires_at = ends_at
    else:
        session.add(
            UsernameListing(
                username=username,
                seller_id=owner_id,
                price_usd=price_usd,
                price_uzs=price_uzs,
                current_price_coins=coins,
                buyout_price_coins=coins,
                category=category,
                expires_at=ends_at,
                is_sold=False,
            )
        )


async def main():
    async with AsyncSessionLocal() as session:
        res = await session.execute(select(User).where(User.role == "director"))
        owner = res.scalars().first()
        if not owner:
            res = await session.execute(select(User).limit(1))
            owner = res.scalars().first()
        if not owner:
            print("No user found in DB to assign as seller.")
            return

        far_future = datetime.now(timezone.utc) + timedelta(days=365)

        for name in BOYS_NAMES + GIRLS_NAMES:
            await upsert_listing(session, owner.id, name, 100, "names", far_future)

        for car in CARS:
            await upsert_listing(session, owner.id, car, 100, "cars", far_future)

        for city in CITIES_12:
            await upsert_listing(session, owner.id, city, 100, "cities", far_future)

        for tag in SPECIAL_500:
            await upsert_listing(session, owner.id, tag, 500, "vip", far_future)

        await upsert_listing(session, owner.id, "ou", 10000, "vip", far_future)

        await session.commit()
        print("Seeded Uzbek names, cars, 12 cities ($100), uzbek/ozbekiston/uz/uzb ($500), and ou ($10,000)!")


if __name__ == "__main__":
    asyncio.run(main())
