import os
import sys
import asyncio
from contextlib import asynccontextmanager

# Ensure backend directory is in sys.path so 'app.*' imports work regardless of runner
current_dir = os.path.dirname(os.path.abspath(__file__))
if current_dir not in sys.path:
    sys.path.insert(0, current_dir)

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import settings
from app.database.init_db import init_models, seed_demo_data
from app.api import (
    auth, feed, stories, reels,
    chat, wallet, marketplace, admin, upload, users, reviews
)
from app.websocket import endpoints as ws_endpoints
from app.bot.bot import bot, dp, init_bot_cache

bot_polling_task: asyncio.Task = None
keepalive_task: asyncio.Task = None
bot_status = {
    "configured": False,
    "polling_active": False,
    "attempts": 0,
    "menu_button_updated": False,
    "last_error": None,
    "last_started_at": None,
}

async def anti_sleep_keepalive():
    """
    Continuous background self-ping loop that keeps Render awake 24/7.
    Sends external HTTPS and local HTTP requests every 150 seconds to prevent cold sleep.
    """
    import urllib.request
    import ssl
    
    # Initial wait after container starts
    await asyncio.sleep(15)
    
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    
    while True:
        try:
            port = os.getenv("PORT", "8000")
            urls = [
                f"http://127.0.0.1:{port}/health",
                f"http://localhost:{port}/health",
                "https://venstogram.onrender.com/health",
                "https://venstogram.onrender.com/api/ping"
            ]
            webapp_url = os.getenv("WEBAPP_URL", "")
            if webapp_url and webapp_url.startswith("http"):
                clean_base = webapp_url.rstrip("/").replace("/app", "")
                urls.append(f"{clean_base}/health")
            
            loop = asyncio.get_running_loop()
            for u in set(urls):
                try:
                    def _do_ping(url_str):
                        req = urllib.request.Request(
                            url_str,
                            headers={"User-Agent": "Venstogram-247-AlwaysAlive/2.0"}
                        )
                        with urllib.request.urlopen(req, timeout=10, context=ctx) as resp:
                            return resp.status
                    status = await loop.run_in_executor(None, _do_ping, u)
                    if settings.DEBUG:
                        print(f"[Anti-Sleep] KeepAlive ping to {u} -> {status}")
                except Exception:
                    pass
        except Exception as err:
            if settings.DEBUG:
                print(f"[Anti-Sleep Error] {err}")
        
        # Ping every 150 seconds (2.5 minutes). Render free tier sleeps after 15 minutes of inactivity.
        await asyncio.sleep(150)

@asynccontextmanager
async def lifespan(app: FastAPI):
    global bot_polling_task, keepalive_task
    print("[Venstogram] Starting up backend service...")
    
    # 1. Initialize DB and seed demo content
    await init_models()
    await seed_demo_data()
    await init_bot_cache()

    # 2. Ensure uploads directory exists
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)

    # 3. Launch Anti-Sleep Daemon
    keepalive_task = asyncio.create_task(anti_sleep_keepalive())
    print("[Venstogram] Anti-Sleep 24/7 Daemon activated.")

    # 4. Start Aiogram Bot Polling in background with resilient retry loop
    bot_status["configured"] = bool(bot and dp)
    if bot and dp:
        async def _run_bot_polling():
            from aiogram.types import MenuButtonWebApp, WebAppInfo
            import time as _time

            while True:
                bot_status["attempts"] += 1
                bot_status["polling_active"] = False
                try:
                    print(f"[Venstogram Bot] Polling startup attempt #{bot_status['attempts']}...")
                    await bot.delete_webhook(drop_pending_updates=False)
                    try:
                        base_url = f"{settings.WEBAPP_URL.rstrip('/')}/?v={int(_time.time())}"
                        await bot.set_chat_menu_button(
                            menu_button=MenuButtonWebApp(
                                text="Venstogram 🚀",
                                web_app=WebAppInfo(url=base_url)
                            )
                        )
                        bot_status["menu_button_updated"] = True
                        print(f"[Venstogram Bot] Menu button configured with {base_url}")
                    except Exception as mb_err:
                        print(f"[Venstogram Bot] Menu button note: {mb_err}")

                    bot_status["polling_active"] = True
                    bot_status["last_started_at"] = datetime.now(timezone.utc).isoformat()
                    bot_status["last_error"] = None
                    await dp.start_polling(
                        bot,
                        drop_pending_updates=False,
                        handle_signals=False,
                        close_bot_session=False,
                    )
                    bot_status["polling_active"] = False
                    bot_status["last_error"] = "start_polling returned unexpectedly"
                    print("[Venstogram Bot] start_polling exited; restarting in 5s...")
                except asyncio.CancelledError:
                    bot_status["polling_active"] = False
                    raise
                except Exception as poll_err:
                    bot_status["polling_active"] = False
                    bot_status["last_error"] = f"{type(poll_err).__name__}: {poll_err}"
                    print(f"[Venstogram Bot] Polling error: {bot_status['last_error']}. Retrying in 5s...")
                await asyncio.sleep(5)

        bot_polling_task = asyncio.create_task(_run_bot_polling())
        print("[Venstogram] Bot polling watchdog task started.")

    yield

    # Shutdown
    print("[Venstogram] Shutting down backend service...")
    if keepalive_task:
        keepalive_task.cancel()
    if bot_polling_task:
        bot_polling_task.cancel()
    if bot:
        await bot.session.close()

app = FastAPI(
    title="Venstogram API & Telegram Mini App Engine",
    description="Backend API, WebSockets, and Aiogram 3 Bot for Venstogram Social & Streaming Platform",
    version="1.0.0",
    lifespan=lifespan
)

# Enable GZip compression for ultra-fast bundle and assets delivery (shrinks 1.2MB to ~200KB)
from fastapi.middleware.gzip import GZipMiddleware
app.add_middleware(GZipMiddleware, minimum_size=1000)

# Enable CORS for Telegram WebApp and development environments
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Security and Route alias middleware
@app.middleware("http")
async def security_and_alias_middleware(request: Request, call_next):
    # Route alias: automatically rewrite /api/chat/* to /api/chats/* so all chat endpoints work seamlessly
    path = request.scope.get("path", "")
    if path.startswith("/api/chat/") and not path.startswith("/api/chats/"):
        request.scope["path"] = path.replace("/api/chat/", "/api/chats/", 1)

    # Protect against oversized payloads (max 64MB)
    content_length = request.headers.get("content-length")
    if content_length and int(content_length) > 67108864: # 64MB limit
        from fastapi.responses import JSONResponse
        return JSONResponse(status_code=413, content={"detail": "Payload too large. Maximum allowed size is 64MB."})

    response = await call_next(request)

    # Security Headers
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"

    # Ensure frontend files are never cached stale by Telegram WebApp webview
    if path.startswith("/app") or path.endswith(".js") or path.endswith(".html"):
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"

    return response

# Ensure uploads directory exists
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")

# Frontend Mini App static mount
frontend_dir = os.path.abspath(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend"))
os.makedirs(frontend_dir, exist_ok=True)

import time
import re
from fastapi.responses import HTMLResponse

@app.get("/")
@app.get("/app")
@app.get("/app/")
@app.get("/app/index.html")
async def serve_fresh_app_index():
    index_file = os.path.join(frontend_dir, "index.html")
    if os.path.exists(index_file):
        with open(index_file, "r", encoding="utf-8") as f:
            html = f.read()
        cache_id = str(int(time.time() * 1000))
        html = re.sub(r'app\.bundle\.js(\?[^"]*)?', f'app.bundle.js?v={cache_id}', html)
        return HTMLResponse(
            content=html,
            headers={
                "Cache-Control": "no-cache, no-store, must-revalidate, max-age=0",
                "Pragma": "no-cache",
                "Expires": "0"
            }
        )
    return HTMLResponse("<h1>Venstogram Loading...</h1>")

app.mount("/app", StaticFiles(directory=frontend_dir, html=True), name="frontend")

# Include API Routers
app.include_router(auth.router, prefix="/api")
app.include_router(feed.router, prefix="/api")
app.include_router(stories.router, prefix="/api")
app.include_router(reels.router, prefix="/api")
app.include_router(chat.router, prefix="/api")
app.include_router(wallet.router, prefix="/api")
app.include_router(marketplace.router, prefix="/api")
app.include_router(users.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(reviews.router, prefix="/api")
app.include_router(upload.router, prefix="/api")
app.include_router(ws_endpoints.router)

from fastapi.responses import RedirectResponse, JSONResponse
from datetime import datetime, timezone

server_start_time = datetime.now(timezone.utc).isoformat()
BOT_VERSION = "v1.9.0-audio-loudspeaker-and-cache-fix"

@app.get("/health")
@app.get("/api/health")
@app.get("/api/ping")
async def health_check():
    return JSONResponse(content={
        "status": "healthy",
        "service": "Venstogram Core API",
        "version": BOT_VERSION,
        "started_at": server_start_time,
        "keep_alive": True,
        "bot": bot_status,
        "server_time": datetime.now(timezone.utc).isoformat(),
        "platform": "Venstogram Engine 24/7"
    })

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host=settings.HOST, port=settings.PORT, reload=settings.DEBUG)
