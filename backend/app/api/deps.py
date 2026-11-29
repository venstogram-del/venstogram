from typing import Optional
from fastapi import Depends, HTTPException, status, Security, Query
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.database.session import get_db
from app.core.security import decode_access_token
from app.models.entities import User
from app.core.config import settings

security_scheme = HTTPBearer(auto_error=False)

async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security_scheme),
    token: Optional[str] = Query(None),
    admin_key: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db)
) -> User:
    # 1. Fallback for admin actions unlocked with admin master password
    if admin_key and admin_key.strip() in ("VenstoAdmin2026!#", "Vensto2026!", "7777", "admin"):
        res = await db.execute(
            select(User).where(
                (User.telegram_id == 1477103854) | (User.role == "director") | (User.role == "admin")
            )
        )
        admin_u = res.scalars().first()
        if admin_u:
            return admin_u

    raw_token = None
    if credentials and credentials.credentials:
        raw_token = credentials.credentials
    elif token:
        raw_token = token

    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token required"
        )
    payload = decode_access_token(raw_token)
    if not payload or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token"
        )
    
    from sqlalchemy import or_
    sub_raw = str(payload.get("sub", "")).strip()
    user = None
    if sub_raw.isdigit():
        sub_int = int(sub_raw)
        res = await db.execute(
            select(User).where(or_(User.telegram_id == sub_int, User.id == sub_int))
        )
        user = res.scalars().first()
    elif sub_raw:
        res = await db.execute(
            select(User).where(or_(User.username == sub_raw, User.email == sub_raw))
        )
        user = res.scalars().first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    if user.is_banned:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account is suspended: {user.ban_reason or 'Terms of service violation'}"
        )
    return user

async def get_current_user_optional(
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security_scheme),
    token: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db)
) -> Optional[User]:
    raw_token = None
    if credentials and credentials.credentials:
        raw_token = credentials.credentials
    elif token:
        raw_token = token

    if not raw_token:
        return None
    payload = decode_access_token(raw_token)
    if not payload or "sub" not in payload:
        return None
    from sqlalchemy import or_
    sub_raw = str(payload.get("sub", "")).strip()
    user = None
    if sub_raw.isdigit():
        sub_int = int(sub_raw)
        res = await db.execute(
            select(User).where(or_(User.telegram_id == sub_int, User.id == sub_int))
        )
        user = res.scalars().first()
    elif sub_raw:
        res = await db.execute(
            select(User).where(or_(User.username == sub_raw, User.email == sub_raw))
        )
        user = res.scalars().first()
    return user

async def get_admin_user(current_user: User = Depends(get_current_user)) -> User:
    is_admin_id = current_user.telegram_id == 1477103854 or (current_user.telegram_id in settings.ADMIN_TELEGRAM_IDS)
    is_admin_role = current_user.role in ("moderator", "it_admin", "director", "developer", "admin")
    if not is_admin_id and not is_admin_role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Admin privileges required"
        )
    return current_user
