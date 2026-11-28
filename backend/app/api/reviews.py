from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc
from typing import Optional, List, Dict, Any
from datetime import datetime, timezone

from app.database.session import get_db
from app.models.entities import PlatformReview, User
from app.api.deps import get_current_user, get_current_user_optional

router = APIRouter(prefix="/reviews", tags=["Platform Reviews & Rating"])

@router.post("")
async def create_or_update_review(
    req: dict,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Submits or updates user's review for Venstogram platform.
    Rating must be an integer between 1 and 5.
    """
    raw_rating = req.get("rating", 5)
    try:
        rating = int(raw_rating)
    except (ValueError, TypeError):
        rating = 5

    if rating < 1:
        rating = 1
    elif rating > 5:
        rating = 5

    review_text = str(req.get("review_text", "")).strip()[:1000]

    # Check if user already submitted a review
    res = await db.execute(
        select(PlatformReview).where(PlatformReview.user_id == current_user.id)
    )
    existing_rev = res.scalars().first()

    if existing_rev:
        existing_rev.rating = rating
        existing_rev.review_text = review_text
        existing_rev.is_visible = True
        existing_rev.created_at = datetime.now(timezone.utc)
        review_obj = existing_rev
    else:
        review_obj = PlatformReview(
            user_id=current_user.id,
            rating=rating,
            review_text=review_text,
            is_visible=True,
            created_at=datetime.now(timezone.utc)
        )
        db.add(review_obj)

    await db.commit()
    await db.refresh(review_obj)

    return {
        "status": "ok",
        "message": "Спасибо за ваш отзыв о платформе Venstogram!",
        "review": {
            "id": review_obj.id,
            "rating": review_obj.rating,
            "review_text": review_obj.review_text,
            "created_at": review_obj.created_at.isoformat() if review_obj.created_at else None
        }
    }


@router.get("")
async def get_platform_reviews(
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db)
):
    """
    Returns platform rating stats and public visible reviews.
    """
    # Calculate average rating of visible reviews
    stat_res = await db.execute(
        select(
            func.avg(PlatformReview.rating),
            func.count(PlatformReview.id)
        ).where(PlatformReview.is_visible == True)
    )
    avg_rating, total_count = stat_res.first()
    
    calculated_avg = round(float(avg_rating), 2) if avg_rating is not None else 4.95
    display_count = total_count or 0

    rev_res = await db.execute(
        select(PlatformReview)
        .where(PlatformReview.is_visible == True)
        .order_by(desc(PlatformReview.created_at))
        .limit(limit)
    )
    reviews = rev_res.scalars().all()

    items = []
    for r in reviews:
        u_res = await db.execute(select(User).where(User.id == r.user_id))
        author = u_res.scalars().first()
        items.append({
            "id": r.id,
            "user_id": r.user_id,
            "username": author.username if author else f"user_{r.user_id}",
            "first_name": author.first_name if author else "",
            "avatar_url": author.avatar_url if author else "",
            "rating": r.rating,
            "review_text": r.review_text,
            "created_at": r.created_at.isoformat() if r.created_at else None
        })

    return {
        "average_rating": calculated_avg,
        "total_reviews": display_count,
        "reviews": items
    }


@router.get("/my")
async def get_my_review(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(
        select(PlatformReview).where(PlatformReview.user_id == current_user.id)
    )
    rev = res.scalars().first()
    if not rev:
        return {"has_review": False, "review": None}
    return {
        "has_review": True,
        "review": {
            "id": rev.id,
            "rating": rev.rating,
            "review_text": rev.review_text,
            "is_visible": rev.is_visible,
            "created_at": rev.created_at.isoformat() if rev.created_at else None
        }
    }
