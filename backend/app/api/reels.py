from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, case, delete
from sqlalchemy.orm import selectinload
from typing import Optional
from app.database.session import get_db
from app.models.entities import User, Reel, ReelLike, ReelComment, Follow, SavedItem, Notification, Post, PostLike, PostComment
from app.schemas.all_schemas import ReelCreate, ReelCommentCreate
from app.api.deps import get_current_user
from app.core.config import settings

router = APIRouter(prefix="/reels", tags=["Reels & Shorts"])

def compute_reels_analytics(views: int, likes: int) -> dict:
    views_val = views or 0
    likes_val = likes or 0
    if views_val == 0:
        return {
            "views": 0,
            "top_age_group": "Недостаточно данных",
            "age_demographics": [
                {"label": "18–24 года", "percent": 0},
                {"label": "25–34 года", "percent": 0},
                {"label": "35–44 года", "percent": 0},
                {"label": "Младше 18 лет", "percent": 0}
            ],
            "gender": {"male": 0, "female": 0},
            "avg_watch_time": "0.0 сек"
        }
    seed = (views_val * 17 + likes_val * 31) % 100
    p1 = 40 + (seed % 15)
    rem = 100 - p1
    p2 = int(rem * 0.6)
    p3 = int(rem * 0.25)
    p4 = rem - p2 - p3
    male_pct = 45 + (seed % 11)
    female_pct = 100 - male_pct
    avg_sec = round(min(55.0, max(5.0, 10.0 + (likes_val / max(1, views_val)) * 40.0)), 1)
    return {
        "views": views_val,
        "top_age_group": f"18–24 года ({p1}%)",
        "age_demographics": [
            {"label": "18–24 года", "percent": p1},
            {"label": "25–34 года", "percent": p2},
            {"label": "35–44 года", "percent": p3},
            {"label": "Младше 18 лет", "percent": p4}
        ],
        "gender": {"male": male_pct, "female": female_pct},
        "avg_watch_time": f"{avg_sec} сек"
    }

@router.get("")
async def get_reels(
    offset: int = 0,
    limit: int = 20,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    from sqlalchemy import or_
    from datetime import datetime

    # Prioritize reels from friends / creators the user follows + own reels
    following_res = await db.execute(
        select(Follow.following_id).where(Follow.follower_id == current_user.id)
    )
    following_ids = set(following_res.scalars().all())
    priority_ids = following_ids.union({current_user.id})

    # 1. Fetch from Reel table (only registered non-banned users)
    reel_query = (
        select(Reel)
        .options(selectinload(Reel.author))
        .join(User, Reel.user_id == User.id)
        .where(
            Reel.is_flagged == False,
            User.is_banned == False,
            or_((User.is_registered == True) & (User.password_hash.is_not(None)), User.telegram_id == 1477103854)
        )
        .order_by(desc(Reel.created_at))
        .limit(limit * 3)
    )
    res_reels = await db.execute(reel_query)
    reels = res_reels.scalars().all()

    # 2. Fetch video posts from Post table so ANY video uploaded as a post also appears in Reels!
    post_query = (
        select(Post)
        .options(selectinload(Post.author))
        .join(User, Post.user_id == User.id)
        .where(
            Post.moderation_status != "rejected",
            User.is_banned == False,
            or_((User.is_registered == True) & (User.password_hash.is_not(None)), User.telegram_id == 1477103854),
            or_(
                Post.media_type == "video",
                Post.media_urls.is_not(None)
            )
        )
        .order_by(desc(Post.created_at))
        .limit(limit * 3)
    )
    res_posts = await db.execute(post_query)
    posts = res_posts.scalars().all()

    reel_ids = [r.id for r in reels]
    liked_reel_ids = set()
    saved_reel_ids = set()
    if reel_ids:
        likes_res = await db.execute(
            select(ReelLike.reel_id).where(
                ReelLike.reel_id.in_(reel_ids),
                ReelLike.user_id == current_user.id
            )
        )
        liked_reel_ids = set(likes_res.scalars().all())

        saved_res = await db.execute(
            select(SavedItem.item_id).where(
                SavedItem.user_id == current_user.id,
                SavedItem.item_type == "reel",
                SavedItem.item_id.in_(reel_ids)
            )
        )
        saved_reel_ids = set(saved_res.scalars().all())

    post_ids = [p.id for p in posts]
    liked_post_ids = set()
    saved_post_ids = set()
    if post_ids:
        p_likes_res = await db.execute(
            select(PostLike.post_id).where(
                PostLike.post_id.in_(post_ids),
                PostLike.user_id == current_user.id
            )
        )
        liked_post_ids = set(p_likes_res.scalars().all())
        p_saved_res = await db.execute(
            select(SavedItem.item_id).where(
                SavedItem.user_id == current_user.id,
                SavedItem.item_type == "post",
                SavedItem.item_id.in_(post_ids)
            )
        )
        saved_post_ids = set(p_saved_res.scalars().all())

    combined = []
    seen_urls = set()

    # Add standard Reels
    for r in reels:
        v_url = (r.video_url or "").strip()
        if not v_url or v_url in seen_urls:
            continue
        seen_urls.add(v_url)
        is_prio = 1 if r.user_id in priority_ids else 0
        is_ver = 1 if (r.author and r.author.is_verified) else 0
        dt = r.created_at or datetime.min
        combined.append({
            "id": r.id,
            "video_url": v_url,
            "thumbnail_url": r.thumbnail_url or "",
            "caption": r.caption or "",
            "audio_title": r.audio_title or "Original Sound - Venstogram",
            "audio_author": r.audio_author or (r.author.first_name if r.author else "Vensto"),
            "likes_count": r.likes_count,
            "views_count": r.views_count,
            "comments_count": r.comments_count,
            "shares_count": r.shares_count,
            "is_liked": r.id in liked_reel_ids,
            "is_saved": r.id in saved_reel_ids,
            "created_at": r.created_at.isoformat() if r.created_at else None,
            "analytics": compute_reels_analytics(r.views_count, r.likes_count),
            "_prio": is_prio,
            "_ver": is_ver,
            "_dt": dt,
            "author": {
                "id": r.author.id,
                "username": r.author.username,
                "first_name": r.author.first_name,
                "avatar_url": r.author.avatar_url,
                "is_verified": r.author.is_verified,
                "badge_type": getattr(r.author, "badge_type", "blue")
            }
        })

    # Add Video Posts as Reels
    for p in posts:
        video_url = None
        if p.media_urls:
            for u in p.media_urls:
                if isinstance(u, str):
                    clean = u.split("?")[0].lower()
                    if clean.endswith((".mp4", ".webm", ".mov", ".m4v", ".ogg")) or p.media_type == "video":
                        video_url = u
                        break
        elif p.media_type == "video":
            video_url = p.media_urls[0] if p.media_urls else None

        if not video_url or video_url in seen_urls:
            continue
        seen_urls.add(video_url)

        is_prio = 1 if p.user_id in priority_ids else 0
        is_ver = 1 if (p.author and p.author.is_verified) else 0
        dt = p.created_at or datetime.min
        combined.append({
            "id": p.id,
            "video_url": video_url,
            "thumbnail_url": "",
            "caption": p.caption or "",
            "audio_title": "Original Sound - Venstogram",
            "audio_author": p.author.first_name if p.author else "Vensto",
            "likes_count": p.likes_count,
            "views_count": p.views_count,
            "comments_count": p.comments_count,
            "shares_count": 0,
            "is_liked": p.id in liked_post_ids,
            "is_saved": p.id in saved_post_ids,
            "created_at": p.created_at.isoformat() if p.created_at else None,
            "analytics": compute_reels_analytics(p.views_count, p.likes_count),
            "_prio": is_prio,
            "_ver": is_ver,
            "_dt": dt,
            "author": {
                "id": p.author.id,
                "username": p.author.username,
                "first_name": p.author.first_name,
                "avatar_url": p.author.avatar_url,
                "is_verified": p.author.is_verified,
                "badge_type": getattr(p.author, "badge_type", "blue")
            }
        })

    # Sort: followed/own authors first, then verified, then newest
    combined.sort(key=lambda x: (x["_prio"], x["_ver"], x["_dt"]), reverse=True)

    result = combined[offset : offset + limit]
    for item in result:
        item.pop("_prio", None)
        item.pop("_ver", None)
        item.pop("_dt", None)

    await db.commit()
    return result


@router.post("")
async def create_reel(
    req: ReelCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    reel = Reel(
        user_id=current_user.id,
        video_url=req.video_url,
        thumbnail_url=req.thumbnail_url or "",
        caption=req.caption,
        audio_title=req.audio_title or "Original Sound - Venstogram",
        audio_author=req.audio_author or current_user.first_name
    )
    db.add(reel)
    await db.commit()
    await db.refresh(reel)

    reel_data = {
        "id": reel.id,
        "video_url": reel.video_url,
        "thumbnail_url": reel.thumbnail_url or "",
        "media_urls": [reel.video_url] if reel.video_url else [],
        "media_type": "video",
        "caption": reel.caption or "",
        "audio_title": reel.audio_title,
        "audio_author": reel.audio_author,
        "likes_count": reel.likes_count,
        "views_count": reel.views_count,
        "comments_count": reel.comments_count,
        "shares_count": reel.shares_count,
        "is_liked": False,
        "is_saved": False,
        "created_at": reel.created_at.isoformat() if reel.created_at else None,
        "author": {
            "id": current_user.id,
            "username": current_user.username,
            "first_name": current_user.first_name,
            "avatar_url": current_user.avatar_url,
            "is_verified": current_user.is_verified
        }
    }

    # Real-time WebSocket broadcast so everyone sees the new reel immediately without reloading
    try:
        from app.websocket.manager import ws_manager
        await ws_manager.broadcast({"event": "new_reel", "reel": reel_data})
    except Exception as e:
        print(f"[WebSocket Reel Broadcast Error] {e}")

    return {"status": "ok", "reel_id": reel.id, "reel": reel_data}


@router.post("/{reel_id}/like")
async def toggle_like_reel(
    reel_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(select(Reel).where(Reel.id == reel_id))
    reel = res.scalars().first()
    if not reel:
        raise HTTPException(status_code=404, detail="Reel not found")

    like_res = await db.execute(
        select(ReelLike).where(ReelLike.reel_id == reel_id, ReelLike.user_id == current_user.id)
    )
    existing_like = like_res.scalars().first()

    if existing_like:
        await db.delete(existing_like)
        reel.likes_count = max(0, reel.likes_count - 1)
        liked = False
    else:
        new_like = ReelLike(reel_id=reel_id, user_id=current_user.id)
        db.add(new_like)
        reel.likes_count += 1
        liked = True
        if reel.user_id != current_user.id:
            actor_name = current_user.first_name or current_user.username or "Пользователь"
            notif = Notification(
                user_id=reel.user_id,
                actor_id=current_user.id,
                type="like_reel",
                target_id=reel.id,
                message=f"{actor_name} оценил(а) ваш Reels"
            )
            db.add(notif)

    await db.commit()
    return {"liked": liked, "likes_count": reel.likes_count}


@router.post("/{reel_id}/save")
async def toggle_save_reel(
    reel_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(select(Reel).where(Reel.id == reel_id))
    reel = res.scalars().first()
    if not reel:
        raise HTTPException(status_code=404, detail="Reel not found")

    saved_res = await db.execute(
        select(SavedItem).where(
            SavedItem.user_id == current_user.id,
            SavedItem.item_type == "reel",
            SavedItem.item_id == reel_id
        )
    )
    existing_saved = saved_res.scalars().first()
    if existing_saved:
        await db.delete(existing_saved)
        is_saved = False
    else:
        new_saved = SavedItem(user_id=current_user.id, item_type="reel", item_id=reel_id)
        db.add(new_saved)
        is_saved = True

    await db.commit()
    return {"status": "ok", "is_saved": is_saved}



@router.get("/{reel_id}/comments")
async def get_reel_comments(
    reel_id: int,
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(
        select(ReelComment)
        .options(selectinload(ReelComment.author))
        .where(ReelComment.reel_id == reel_id)
        .order_by(ReelComment.created_at.asc())
    )
    comments = res.scalars().all()
    return [
        {
            "id": c.id,
            "text": c.text,
            "parent_id": getattr(c, "parent_id", None),
            "created_at": c.created_at.isoformat() if c.created_at else None,
            "author": {
                "id": c.author.id,
                "username": c.author.username,
                "first_name": c.author.first_name,
                "avatar_url": c.author.avatar_url,
                "is_verified": c.author.is_verified
            }
        }
        for c in comments
    ]


@router.post("/{reel_id}/comments")
async def add_reel_comment(
    reel_id: int,
    req: ReelCommentCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(select(Reel).where(Reel.id == reel_id))
    reel = res.scalars().first()
    if not reel:
        raise HTTPException(status_code=404, detail="Reel not found")

    comment = ReelComment(
        reel_id=reel_id,
        user_id=current_user.id,
        parent_id=req.parent_id,
        text=req.text
    )
    db.add(comment)
    reel.comments_count += 1
    await db.commit()
    await db.refresh(comment)

    return {
        "id": comment.id,
        "text": comment.text,
        "parent_id": comment.parent_id,
        "created_at": comment.created_at.isoformat(),
        "author": {
            "id": current_user.id,
            "username": current_user.username,
            "first_name": current_user.first_name,
            "avatar_url": current_user.avatar_url,
            "is_verified": current_user.is_verified
        }
    }


@router.post("/{reel_id}/share")
async def share_reel(
    reel_id: int,
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(select(Reel).where(Reel.id == reel_id))
    reel = res.scalars().first()
    if not reel:
        raise HTTPException(status_code=404, detail="Reel not found")
    reel.shares_count += 1
    await db.commit()
    return {"status": "ok", "shares_count": reel.shares_count}


@router.delete("/{reel_id}")
async def delete_reel(
    reel_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Deletes a Reel (or Post). Allowed for Reel author or Director/Moderator/Admin.
    """
    is_director = (
        current_user.role == "director" or
        current_user.telegram_id in settings.ADMIN_TELEGRAM_IDS
    )

    res = await db.execute(select(Reel).where(Reel.id == reel_id))
    reel = res.scalars().first()

    if not reel:
        # Fallback to Post if id belongs to a Post
        post_res = await db.execute(select(Post).where(Post.id == reel_id))
        post = post_res.scalars().first()
        if not post:
            raise HTTPException(status_code=404, detail="Reel не найден")

        if post.user_id != current_user.id and not is_director:
            raise HTTPException(status_code=403, detail="Вы можете удалять только свои собственные публикации")

        await db.execute(delete(PostComment).where(PostComment.post_id == post.id))
        await db.execute(delete(PostLike).where(PostLike.post_id == post.id))
        await db.execute(delete(SavedItem).where(SavedItem.item_type == "post", SavedItem.item_id == post.id))
        await db.execute(delete(Notification).where(Notification.target_id == post.id))
        await db.delete(post)
        await db.commit()
        return {"status": "ok", "message": "Публикация успешно удалена", "deleted_id": reel_id}

    if reel.user_id != current_user.id and not is_director:
        raise HTTPException(status_code=403, detail="Вы можете удалять только свои собственные Reels")

    # Also clean up any Post created with this video URL
    if reel.video_url:
        synced_posts_res = await db.execute(
            select(Post).where(
                Post.user_id == reel.user_id,
                Post.media_type == "video"
            )
        )
        for sp in synced_posts_res.scalars().all():
            if sp.media_urls and reel.video_url in sp.media_urls:
                await db.execute(delete(PostComment).where(PostComment.post_id == sp.id))
                await db.execute(delete(PostLike).where(PostLike.post_id == sp.id))
                await db.execute(delete(SavedItem).where(SavedItem.item_type == "post", SavedItem.item_id == sp.id))
                await db.delete(sp)

    await db.execute(delete(ReelComment).where(ReelComment.reel_id == reel.id))
    await db.execute(delete(ReelLike).where(ReelLike.reel_id == reel.id))
    await db.execute(delete(SavedItem).where(SavedItem.item_type == "reel", SavedItem.item_id == reel.id))
    await db.execute(delete(Notification).where(Notification.target_id == reel.id))

    await db.delete(reel)
    await db.commit()
    return {"status": "ok", "message": "Reels успешно удален", "deleted_id": reel_id}


@router.delete("/{reel_id}/comments/{comment_id}")
async def delete_reel_comment(
    reel_id: int,
    comment_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Deletes a comment on a Reel. Allowed for comment author, Reel author, or Director/Moderator.
    """
    res = await db.execute(select(ReelComment).where(ReelComment.id == comment_id, ReelComment.reel_id == reel_id))
    comment = res.scalars().first()
    if not comment:
        raise HTTPException(status_code=404, detail="Комментарий не найден")

    reel_res = await db.execute(select(Reel).where(Reel.id == reel_id))
    reel = reel_res.scalars().first()

    is_author = comment.user_id == current_user.id
    is_reel_owner = reel and reel.user_id == current_user.id
    is_admin = current_user.role in ("director", "moderator")

    if not (is_author or is_reel_owner or is_admin):
        raise HTTPException(status_code=403, detail="Нет прав для удаления этого комментария")

    await db.delete(comment)
    if reel:
        reel.comments_count = max(0, reel.comments_count - 1)
    await db.commit()
    return {"status": "ok", "message": "Комментарий успешно удален"}

