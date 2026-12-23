import React, { useState, useEffect, useRef } from "react";
import { triggerHaptic, tg, safeConfirm } from "../telegram.js";
import { SoundEngine } from "../sound.js";
import { Api } from "../api.js";
import { AudienceStatsModal } from "./AudienceStatsModal.jsx";
import { CityLocationModal } from "./CityLocationModal.jsx";

export function FeedView({ posts = [], setPosts, t, onOpenProfile, user }) {
  const isVideoMedia = (url, mediaType) => {
    if (mediaType === "video") return true;
    if (!url) return false;
    const clean = url.split("?")[0].toLowerCase();
    return clean.endsWith(".mp4") || clean.endsWith(".webm") || clean.endsWith(".mov") || clean.endsWith(".m4v") || clean.endsWith(".ogg") || clean.includes("/video");
  };

  const [activeCommentsPostId, setActiveCommentsPostId] = useState(null);
  const [comments, setComments] = useState([]);
  const [newCommentText, setNewCommentText] = useState("");
  const [loadingComments, setLoadingComments] = useState(false);
  const [animatingHeartPostId, setAnimatingHeartPostId] = useState(null);
  const [inspectPost, setInspectPost] = useState(null);
  const [optionsPost, setOptionsPost] = useState(null);
  const [shareItem, setShareItem] = useState(null);
  const [ads, setAds] = useState([]);
  const [selectedStatsPost, setSelectedStatsPost] = useState(null);
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [suggestedUsers, setSuggestedUsers] = useState([]);
  const [dismissedSuggestions, setDismissedSuggestions] = useState(() => {
    try {
      return sessionStorage.getItem("vensto_dismiss_suggested") === "true";
    } catch (e) {
      return false;
    }
  });
  const commentInputRef = useRef(null);

  useEffect(() => {
    Api.get("/posts/ads/active")
      .then((data) => {
        if (Array.isArray(data)) setAds(data);
      })
      .catch((err) => console.log("Failed to load active ads:", err));

    Api.get("/users/suggested")
      .then((data) => {
        if (Array.isArray(data)) setSuggestedUsers(data);
      })
      .catch(() => {});
  }, []);

  const handleFollowSuggested = async (author) => {
    if (!author || !author.id) return;
    triggerHaptic("medium");
    try {
      const res = await Api.post(`/users/${author.id}/follow`, {});
      setSuggestedUsers((prev) =>
        Array.isArray(prev) ? prev.map((u) => (u && u.id === author.id ? { ...u, is_following: res?.is_following } : u)) : []
      );
      if (res?.is_following) {
        SoundEngine.playFanfare();
        triggerHaptic("success");
        // Reload feed to immediately show newly followed user's posts & reels!
        Api.get("/posts")
          .then((feed) => {
            if (Array.isArray(feed)) setPosts(feed);
          })
          .catch(() => {});
        // Smoothly hide from suggestions after follow
        setTimeout(() => {
          setSuggestedUsers((prev) => (Array.isArray(prev) ? prev.filter((u) => u.id !== author.id) : []));
        }, 500);
      }
    } catch (err) {
      alert(err.message || "Xatolik yuz berdi");
    }
  };

  const handleDismissUser = (authorId, e) => {
    if (e) e.stopPropagation();
    triggerHaptic("light");
    setSuggestedUsers((prev) => (Array.isArray(prev) ? prev.filter((u) => u.id !== authorId) : []));
  };

  const handleDismissAllSuggestions = () => {
    triggerHaptic("medium");
    setDismissedSuggestions(true);
    try {
      sessionStorage.setItem("vensto_dismiss_suggested", "true");
    } catch (e) {}
  };

  const handleAdClick = (ad) => {
    triggerHaptic("medium");
    Api.post(`/posts/ads/${ad.id}/click`, {}).catch(() => {});
    if (ad.target_url) {
      if (ad.target_url.startsWith("https://t.me/") && window.Telegram?.WebApp?.openTelegramLink) {
        window.Telegram.WebApp.openTelegramLink(ad.target_url);
      } else {
        window.open(ad.target_url, "_blank");
      }
    }
  };

  const handleLike = async (post) => {
    triggerHaptic("medium");
    SoundEngine.playLike();

    const nextLiked = !post.is_liked;
    const delta = nextLiked ? 1 : -1;

    // Optimistic UI update
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? {
              ...p,
              is_liked: nextLiked,
              likes_count: Math.max(0, (p.likes_count || 0) + delta)
            }
          : p
      )
    );

    try {
      if (post.item_type === "reel") {
        await Api.post(`/reels/${post.id}/like`, {});
      } else {
        await Api.post(`/posts/${post.id}/like`, {});
      }
    } catch (e) {
      // Revert optimistic like update if error
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? {
                ...p,
                is_liked: !nextLiked,
                likes_count: Math.max(0, (p.likes_count || 0) - delta)
              }
            : p
        )
      );
    }
  };

  const handleDoubleTap = (post) => {
    setAnimatingHeartPostId(post.id);
    setTimeout(() => setAnimatingHeartPostId(null), 800);
    if (!post.is_liked) {
      handleLike(post);
    } else {
      triggerHaptic("light");
      SoundEngine.playLike();
    }
  };

  const openComments = async (postId) => {
    triggerHaptic("light");
    setActiveCommentsPostId(postId);
    setLoadingComments(true);
    const targetPost = posts.find((p) => p.id === postId);
    const isReel = targetPost?.item_type === "reel";
    try {
      const endpoint = isReel ? `/reels/${postId}/comments` : `/posts/${postId}/comments`;
      const res = await Api.get(endpoint);
      setComments(Array.isArray(res) ? res : []);
    } catch (e) {
      setComments([]);
    } finally {
      setLoadingComments(false);
    }
  };

  const submitComment = async (e) => {
    e.preventDefault();
    if (!newCommentText.trim() || !activeCommentsPostId) return;

    triggerHaptic("light");
    const textToSend = newCommentText;
    setNewCommentText("");

    const targetPost = posts.find((p) => p.id === activeCommentsPostId);
    const isReel = targetPost?.item_type === "reel";
    const endpoint = isReel ? `/reels/${activeCommentsPostId}/comments` : `/posts/${activeCommentsPostId}/comments`;

    try {
      const newComment = await Api.post(endpoint, {
        text: textToSend
      });
      setComments((prev) => [...prev, newComment]);
      // Update comment count on post
      setPosts((prev) =>
        prev.map((p) =>
          p.id === activeCommentsPostId ? { ...p, comments_count: (p.comments_count || 0) + 1 } : p
        )
      );
    } catch (e) {}
  };

  const handleToggleSave = async (post) => {
    if (!post) return;
    triggerHaptic("medium");
    const nextSaved = !post.is_saved;
    setPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, is_saved: nextSaved } : p))
    );
    try {
      if (post.item_type === "reel") {
        await Api.post(`/reels/${post.id}/save`, {});
      } else {
        await Api.post(`/posts/${post.id}/save`, {});
      }
    } catch (e) {
      console.warn("Save post error", e);
      // Revert optimistic save update if error
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, is_saved: !nextSaved } : p))
      );
    }
  };

  const handleDownloadVideo = (post) => {
    if (!post) return;
    triggerHaptic("medium");
    const videoUrl =
      post.video_url ||
      (Array.isArray(post.media_urls) &&
        post.media_urls.find(
          (u) =>
            typeof u === "string" &&
            (u.includes(".mp4") || u.includes(".mov") || u.includes(".webm") || u.startsWith("data:video"))
        ));
    if (!videoUrl) return;
    try {
      const link = document.createElement("a");
      link.href = videoUrl;
      link.download = `venstogram_video_${post.id}.mp4`;
      link.target = "_blank";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (e) {
      console.warn("Download video error", e);
    }
  };

  const handleDeletePost = async (targetPost) => {
    const postId = typeof targetPost === "object" ? targetPost.id : targetPost;
    const itemType = typeof targetPost === "object" ? (targetPost.item_type || "post") : "post";
    const confirmed = await safeConfirm("Вы действительно хотите удалить эту публикацию?");
    if (!confirmed) return;
    triggerHaptic("heavy");
    try {
      if (itemType === "reel") {
        try {
          await Api.delete(`/reels/${postId}`);
        } catch (e) {
          await Api.delete(`/posts/${postId}`);
        }
      } else {
        try {
          await Api.delete(`/posts/${postId}`);
        } catch (e) {
          await Api.delete(`/reels/${postId}`);
        }
      }
      setPosts((prev) => prev.filter((p) => !(p.id === postId && (p.item_type || "post") === itemType)));
      if (inspectPost && inspectPost.id === postId) {
        setInspectPost(null);
      }
      triggerHaptic("success");
    } catch (err) {
      alert("Ошибка удаления публикации: " + err.message);
    }
  };

  const handleCopyPostLink = (targetPost) => {
    triggerHaptic("success");
    const link = `https://t.me/venstogrambot?startapp=${targetPost.item_type === "reel" ? "reel" : "post"}_${targetPost.id}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).catch(() => {});
    }
    alert("✓ Ссылка на публикацию скопирована!");
    setOptionsPost(null);
  };

  const handleReportPost = async (targetPost) => {
    const confirmed = await safeConfirm("Пожаловаться на эту публикацию за нарушение правил сообщества?");
    if (!confirmed) return;
    triggerHaptic("heavy");
    try {
      await Api.post(`/posts/${targetPost.id}/report`, { reason: "Жалоба пользователя на контент" });
      alert("✓ Жалоба отправлена Администрации на проверку.");
    } catch (err) {
      alert("Ошибка отправки жалобы: " + err.message);
    }
    setOptionsPost(null);
  };

  const handleDeleteComment = async (postId, commentId) => {
    if (!confirm("Удалить этот комментарий?")) return;
    triggerHaptic("medium");
    try {
      await Api.delete(`/posts/${postId}/comments/${commentId}`);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, comments_count: Math.max(0, p.comments_count - 1) } : p
        )
      );
    } catch (err) {
      alert("Ошибка удаления комментария: " + err.message);
    }
  };

  const handleReplyToComment = (authorUsername) => {
    triggerHaptic("light");
    if (!authorUsername) return;
    setNewCommentText(`@${authorUsername}, `);
    setTimeout(() => {
      commentInputRef.current?.focus();
    }, 50);
  };

  const handleShare = (post) => {
    triggerHaptic("light");
    setShareItem(post);
  };

  return (
    <div className="space-y-4 pb-20">
      {/* Top Suggested Creators Strip (Dismissible with X) */}
      {!dismissedSuggestions && Array.isArray(suggestedUsers) && suggestedUsers.filter((u) => u && u.id && u.id !== user?.id).length > 0 && (
        <div className="mx-4 mt-2 p-3 bg-slate-900/90 border border-slate-800 rounded-2xl shadow-lg animate-in fade-in duration-200">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800/60">
            <div className="flex items-center space-x-1.5">
              <span className="text-sm">✨</span>
              <span className="text-[11px] font-extrabold text-pink-400">
                Рекомендованные авторы / Tavsiya etilganlar:
              </span>
            </div>
            <button
              type="button"
              onClick={handleDismissAllSuggestions}
              className="w-6 h-6 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center font-bold text-xs transition active:scale-90"
              title="Закрыть рекомендации (✕)"
            >
              ✕
            </button>
          </div>

          <div className="flex space-x-2.5 overflow-x-auto no-scrollbar py-1">
            {suggestedUsers
              .filter((author) => author && author.id && author.id !== user?.id)
              .map((author) => (
                <div
                  key={author.id}
                  className="flex-shrink-0 w-28 bg-slate-950/80 border border-slate-800/80 rounded-xl p-2.5 flex flex-col items-center text-center relative group"
                >
                  <button
                    type="button"
                    onClick={(e) => handleDismissUser(author.id, e)}
                    className="absolute top-1 right-1 w-4 h-4 rounded-full bg-slate-800/90 text-slate-400 hover:text-white flex items-center justify-center text-[9px] font-bold transition active:scale-90"
                    title="Быстро скрыть (✕)"
                  >
                    ✕
                  </button>

                  <div
                    onClick={() => onOpenProfile && author?.id && onOpenProfile(author.id)}
                    className="cursor-pointer flex flex-col items-center"
                  >
                    <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-pink-500 to-amber-500 p-0.5 mb-1.5 flex items-center justify-center">
                      {author.avatar_url ? (
                        <img src={author.avatar_url} className="w-full h-full rounded-full object-cover" />
                      ) : (
                        <span className="text-white font-bold text-xs">
                          {(author.first_name?.[0] || author.username?.[0] || "V").toUpperCase()}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-bold text-white truncate max-w-[90px]">
                      {author.name || author.first_name || author.username}
                    </span>
                    <span className="text-[10px] text-pink-400 truncate max-w-[90px] -mt-0.5">
                      @{author.username}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleFollowSuggested(author)}
                    className={`mt-2 w-full py-1 font-bold text-[10px] rounded-lg shadow-sm transition active:scale-95 ${
                      author.is_following
                        ? "bg-slate-800 text-slate-300 border border-slate-700"
                        : "bg-gradient-to-r from-pink-600 to-rose-500 text-white shadow-pink-500/20"
                    }`}
                  >
                    {author.is_following ? "✓" : "+ Obuna"}
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {posts.map((post, index) => (
        <React.Fragment key={`${post.item_type || 'post'}_${post.id}`}>
          <article className="bg-white border-b border-slate-100 pb-4">
            {/* Post Header */}
            <div className="flex items-center justify-between px-4 py-2.5">
              <div
                className="flex items-center space-x-2.5 cursor-pointer"
                onClick={() => onOpenProfile && (post.author?.id || post.user_id) && onOpenProfile(post.author?.id || post.user_id)}
              >
                <img
                  src={post.author?.avatar_url || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' rx='50' fill='%231e293b'/%3E%3Ccircle cx='50' cy='38' r='18' fill='%2364748b'/%3E%3Cpath d='M22 84 C22 66, 34 58, 50 58 C66 58, 78 66, 78 84 Z' fill='%2364748b'/%3E%3C/svg%3E"}
                  alt={post.author?.username || "user"}
                  className="w-9 h-9 rounded-full object-cover ring-2 ring-pink-500/30"
                />
                <div>
                  <div className="flex items-center space-x-1">
                    <span className="text-xs font-bold text-slate-900 tracking-tight">
                      {post.author?.username || `user_${post.user_id || 1}`}
                    </span>
                    {post.author.badge_type === "gold_founder" ? (
                      <span className="text-amber-500 text-xs font-bold" title="Золотая Галочка Основателя">
                        👑
                      </span>
                    ) : post.author.is_verified ? (
                      <span className="text-sky-500 text-xs" title="Venstogram Verified">
                        ✓
                      </span>
                    ) : null}
                  </div>
                  {post.location && (
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        triggerHaptic("light");
                        setSelectedLocation(post.location);
                      }}
                      className="text-[10px] text-sky-600 hover:text-sky-700 font-semibold block -mt-0.5 cursor-pointer hover:underline"
                    >
                      📍 {post.location.replace(/^📍\s*/, "")}
                    </span>
                  )}
                </div>
              </div>

            <div className="flex items-center space-x-1">
              {(Boolean(user?.id && (post.user_id === user.id || post.author?.id === user.id)) || user?.role === "director" || user?.telegram_id === 1477103854) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeletePost(post);
                  }}
                  className="text-rose-500 hover:text-rose-600 p-1 text-sm font-bold transition-transform active:scale-90"
                  title="Удалить публикацию"
                >
                  🗑️
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic("light");
                  setOptionsPost(post);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg active:scale-95 transition"
                title="Опции публикации"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="1.5" />
                  <circle cx="6" cy="12" r="1.5" />
                  <circle cx="18" cy="12" r="1.5" />
                </svg>
              </button>
            </div>
          </div>

          {/* Media Content with Double Tap / Click to Inspect */}
          <div
            className="relative w-full aspect-square bg-slate-100 overflow-hidden select-none cursor-pointer"
            onClick={() => setInspectPost(post)}
            onDoubleClick={(e) => {
              e.stopPropagation();
              handleDoubleTap(post);
            }}
          >
            {(() => {
              const mediaSrc = (post.media_urls && post.media_urls[0]) || post.video_url || "";
              if (!mediaSrc) {
                return (
                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                    <span>Медиа недоступно</span>
                  </div>
                );
              }
              if (isVideoMedia(mediaSrc, post.media_type) || post.item_type === "reel") {
                return (
                  <div className="w-full h-full bg-black flex items-center justify-center">
                    <video
                      src={mediaSrc}
                      controls
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-contain"
                    />
                  </div>
                );
              }
              return (
                <img
                  src={mediaSrc}
                  alt="Post content"
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              );
            })()}

            {/* Double Tap Heart Animation */}
            {animatingHeartPostId === post.id && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none animate-ping">
                <span className="text-7xl text-pink-500 drop-shadow-2xl">❤️</span>
              </div>
            )}
          </div>

          {/* Action Buttons Bar */}
          <div className="px-4 pt-3 flex items-center justify-between">
            <div className="flex items-center space-x-4">
              {/* Like Button */}
              <button
                onClick={() => handleLike(post)}
                className="flex items-center space-x-1 text-slate-700 hover:text-pink-500 transition-colors"
              >
                <svg
                  className={`w-6 h-6 transition-transform active:scale-125 ${
                    post.is_liked ? "text-pink-500 fill-pink-500" : "fill-none stroke-currentColor"
                  }`}
                  viewBox="0 0 24 24"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                  />
                </svg>
              </button>

              {/* Comment Button */}
              <button
                onClick={() => openComments(post.id)}
                className="text-slate-700 hover:text-slate-900 transition-colors"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                  />
                </svg>
              </button>

              {/* Share via Telegram switchInlineQuery */}
              <button
                onClick={() => handleShare(post)}
                className="text-slate-700 hover:text-sky-500 transition-colors"
              >
                <svg className="w-6 h-6 -rotate-12" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              </button>
            </div>

            <div className="flex items-center space-x-2">
              {/* Save Video to Device / Download Button */}
              {Boolean(
                post.video_url ||
                  post.media_type === "video" ||
                  (Array.isArray(post.media_urls) &&
                    post.media_urls.some(
                      (u) =>
                        typeof u === "string" &&
                        (u.includes(".mp4") || u.includes(".mov") || u.includes(".webm") || u.startsWith("data:video"))
                    ))
              ) && (
                <button
                  onClick={() => handleDownloadVideo(post)}
                  className="text-slate-500 hover:text-pink-600 p-1 rounded-full hover:bg-slate-100 transition-colors active:scale-125"
                  title="Сохранить видео на устройство"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                </button>
              )}

              {/* Bookmark / Save to Profile */}
              <button
                onClick={() => handleToggleSave(post)}
                className="text-slate-400 hover:text-amber-500 transition-transform active:scale-125 p-1"
                title={post.is_saved ? "Сохранено в закладки" : "Сохранить"}
              >
                <svg
                  className={`w-6 h-6 transition-colors ${
                    post.is_saved
                      ? "text-amber-500 fill-amber-500 drop-shadow-[0_0_8px_rgba(245,158,11,0.6)]"
                      : "text-slate-400 fill-none"
                  }`}
                  viewBox="0 0 24 24"
                  strokeWidth="2"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                </svg>
              </button>
            </div>
          </div>

          {/* Likes & Views / Analytics Count */}
          <div className="px-4 mt-2 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900">
              {post.likes_count.toLocaleString()} {t.likes}
            </span>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setSelectedStatsPost(post);
              }}
              className="text-[11px] text-pink-600 hover:text-pink-700 font-bold flex items-center space-x-1 bg-pink-50 border border-pink-200 px-2.5 py-1 rounded-xl active:scale-95 transition"
            >
              <span>👁️ {post.views_count?.toLocaleString() || 120}</span>
              <span className="text-[10px]">📊 {t.statsAndAge || "Статистика"}</span>
            </button>
          </div>

          {/* Caption & Hashtags */}
          <div className="px-4 mt-1 text-xs text-slate-700 leading-relaxed">
            <span className="font-bold text-slate-900 mr-1.5">{post.author.username}</span>
            <span>{post.caption}</span>
          </div>

          {/* Comments Link */}
          {post.comments_count > 0 && (
            <button
              onClick={() => openComments(post.id)}
              className="px-4 mt-1 text-[11px] text-slate-500 hover:text-slate-800 block"
            >
              {t.viewAllComments || "Посмотреть все"} {post.comments_count} {t.comments}
            </button>
          )}
          </article>

          {/* Sponsored Ad Injection */}
          {ads.length > 0 && (index === 0 || (index + 1) % 3 === 0) && (
            <div className="mx-3 my-2 bg-gradient-to-br from-slate-900 via-indigo-950/40 to-slate-900 border border-indigo-500/30 rounded-2xl p-4 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-300 bg-indigo-500/20 px-2 py-0.5 rounded-full border border-indigo-500/30">
                    {t.sponsored || "Реклама"}
                  </span>
                </div>
                <span className="text-[11px] text-slate-400 font-medium">@{ads[index % ads.length].advertiser_name}</span>
              </div>

              {(ads[index % ads.length].media_url || ads[index % ads.length].image_url) && (
                <div className="relative aspect-video rounded-xl overflow-hidden bg-slate-950">
                  <img
                    src={ads[index % ads.length].media_url || ads[index % ads.length].image_url}
                    alt={ads[index % ads.length].title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div>
                <h4 className="text-xs font-bold text-white">{ads[index % ads.length].title}</h4>
                <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                  {ads[index % ads.length].description}
                </p>
              </div>

              <button
                onClick={() => handleAdClick(ads[index % ads.length])}
                className="w-full bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-black text-xs py-2.5 rounded-xl transition shadow-lg shadow-indigo-600/30 flex items-center justify-center space-x-1 active:scale-98"
              >
                <span>{ads[index % ads.length].cta_text || "Перейти ↗"}</span>
              </button>
            </div>
          )}
        </React.Fragment>
      ))}

      {posts.length === 0 && (
        <div className="p-6 text-center space-y-4 bg-slate-900/60 border border-slate-800 rounded-3xl mx-4 my-6">
          <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-pink-500 via-rose-500 to-amber-400 flex items-center justify-center text-3xl mx-auto shadow-xl shadow-pink-500/20">
            ✨
          </div>
          <div>
            <h3 className="text-base font-black text-white">
              {t.appName || "Venstogram"} — Lenta
            </h3>
            <p className="text-xs text-slate-300 mt-1 max-w-xs mx-auto leading-relaxed">
              Tavsiya etilgan blogerlarga obuna bo'ling yoki o'zingizning birinchi postingizni chiqaring!
            </p>
          </div>

          {/* Suggested Bloggers */}
          {!dismissedSuggestions && Array.isArray(suggestedUsers) && suggestedUsers.filter((u) => u && u.id && u.id !== user?.id).length > 0 && (
            <div className="space-y-2 pt-2 text-left animate-in fade-in duration-200">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-pink-400">
                  Tavsiya etilgan mualliflar / Рекомендованные авторы:
                </span>
                <button
                  type="button"
                  onClick={handleDismissAllSuggestions}
                  className="w-5 h-5 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center font-bold text-[10px] transition active:scale-90"
                  title="Закрыть рекомендации (✕)"
                >
                  ✕
                </button>
              </div>
              <div className="flex flex-col space-y-2">
                {suggestedUsers
                  .filter((author) => author && author.id && author.id !== user?.id)
                  .map((author) => (
                    <div
                      key={author.id}
                      className="flex items-center justify-between p-2.5 bg-slate-950/80 rounded-2xl border border-slate-800"
                    >
                      <div
                        onClick={() => onOpenProfile && author?.id && onOpenProfile(author.id)}
                        className="flex items-center space-x-2.5 cursor-pointer text-left min-w-0"
                      >
                        <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-pink-500 to-amber-500 flex items-center justify-center text-white font-bold text-sm overflow-hidden flex-shrink-0">
                          {author.avatar_url ? (
                            <img src={author.avatar_url} className="w-full h-full object-cover" />
                          ) : (
                            (author.first_name?.[0] || author.username?.[0] || "V").toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center space-x-1">
                            <span className="text-xs font-bold text-white truncate">
                              {author.name || author.first_name || author.username}
                            </span>
                            {author.is_verified && <span className="text-sky-400 text-[10px]">✓</span>}
                          </div>
                          <span className="text-[11px] text-pink-400 font-medium block truncate">
                            @{author.username}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center space-x-1.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => handleFollowSuggested(author)}
                          className={`px-3 py-1.5 font-bold text-xs rounded-xl shadow-sm transition active:scale-95 ${
                            author.is_following
                              ? "bg-slate-800 text-slate-300 border border-slate-700"
                              : "bg-gradient-to-r from-pink-600 to-rose-500 text-white shadow-pink-500/20"
                          }`}
                        >
                          {author.is_following ? "Obunadasiz ✓" : "+ Obuna"}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDismissUser(author.id, e)}
                          className="w-7 h-7 rounded-xl bg-slate-900 border border-slate-800 text-slate-500 hover:text-white flex items-center justify-center text-xs font-bold transition active:scale-90"
                          title="Быстро скрыть (✕)"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Comments Drawer / Bottom Sheet */}
      {activeCommentsPostId && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex flex-col justify-end">
          <div className="bg-slate-900 border-t border-slate-800 rounded-t-3xl max-h-[75vh] flex flex-col animate-in slide-in-from-bottom duration-200">
            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <span className="text-sm font-bold text-white">{t.comments}</span>
              <button
                onClick={() => setActiveCommentsPostId(null)}
                className="p-1 rounded-full text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            {/* Comments List */}
            <div className="p-4 overflow-y-auto space-y-3 flex-1">
              {loadingComments ? (
                <div className="text-center py-6 text-slate-400 text-xs">Загрузка комментариев...</div>
              ) : comments.length === 0 ? (
                <div className="text-center py-8 text-slate-400 text-xs">Комментариев пока нет. Будьте первыми!</div>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="flex items-start space-x-2.5">
                    <img
                      src={c.author?.avatar_url || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' rx='50' fill='%231e293b'/%3E%3Ccircle cx='50' cy='38' r='18' fill='%2364748b'/%3E%3Cpath d='M22 84 C22 66, 34 58, 50 58 C66 58, 78 66, 78 84 Z' fill='%2364748b'/%3E%3C/svg%3E"}
                      className="w-7 h-7 rounded-full object-cover shrink-0 mt-0.5"
                    />
                    <div className="flex-1 bg-slate-950/70 p-2.5 rounded-xl border border-slate-800/60">
                      <div className="flex items-center justify-between mb-0.5">
                        <div className="flex items-center space-x-1">
                          <span className="text-xs font-bold text-white">@{c.author?.username}</span>
                          {c.author?.is_verified && <span className="text-sky-400 text-[10px]">✓</span>}
                        </div>
                        <div className="flex items-center space-x-2">
                          <button
                            type="button"
                            onClick={() => handleReplyToComment(c.author?.username)}
                            className="text-[10px] text-sky-400 hover:underline font-bold"
                          >
                            Ответить
                          </button>
                          {(c.author?.id === user?.id || c.user_id === user?.id || user?.role === "director") && (
                            <button
                              type="button"
                              onClick={() => handleDeleteComment(activeCommentsPostId, c.id)}
                              className="text-[10px] text-rose-500 hover:text-rose-400"
                              title="Удалить комментарий"
                            >
                              🗑️
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5">{c.text}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Input Form */}
            <form onSubmit={submitComment} className="p-3 border-t border-slate-800 flex items-center space-x-2 bg-slate-950">
              <input
                type="text"
                ref={commentInputRef}
                value={newCommentText}
                onChange={(e) => setNewCommentText(e.target.value)}
                placeholder={t.writeComment}
                className="flex-1 bg-slate-900 border border-slate-700 rounded-full px-4 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-pink-500"
              />
              <button
                type="submit"
                disabled={!newCommentText.trim()}
                className="bg-pink-600 hover:bg-pink-500 disabled:opacity-40 text-white text-xs font-bold px-4 py-2 rounded-full transition-all"
              >
                {t.post}
              </button>
            </form>
          </div>
        </div>
      )}
      {/* Full Post Inspection Modal */}
      {inspectPost && (
        <PostModal
          post={inspectPost}
          currentUser={user}
          onClose={() => setInspectPost(null)}
          onPostUpdated={(updated) => {
            setPosts((prev) => prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p)));
          }}
          onPostDeleted={(deletedId) => {
            setPosts((prev) => prev.filter((p) => p.id !== deletedId));
            setInspectPost(null);
          }}
        />
      )}
      {/* Multi-Friend Share Modal */}
      {shareItem && (
        <ShareModal
          item={shareItem}
          type="post"
          onClose={() => setShareItem(null)}
          t={t}
        />
      )}

      {/* Audience Views & Age Demographics Modal */}
      {selectedStatsPost && (
        <AudienceStatsModal
          post={selectedStatsPost}
          onClose={() => setSelectedStatsPost(null)}
        />
      )}

      {/* City & Geolocation Modal */}
      {selectedLocation && (
        <CityLocationModal
          locationName={selectedLocation}
          onClose={() => setSelectedLocation(null)}
        />
      )}

      {/* Post Options Action Sheet */}
      {optionsPost && (
        <div
          className="fixed inset-0 z-70 bg-black/70 backdrop-blur-sm flex flex-col justify-end p-0 sm:p-4 animate-in fade-in select-none"
          onClick={() => setOptionsPost(null)}
        >
          <div
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-sm w-full mx-auto overflow-hidden shadow-2xl p-4 space-y-1.5 border border-slate-100 animate-in slide-in-from-bottom duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-1 bg-slate-200 rounded-full mx-auto mb-2" />

            {/* Share */}
            <button
              onClick={() => {
                const target = optionsPost;
                setOptionsPost(null);
                setShareItem(target);
              }}
              className="w-full py-3 px-4 flex items-center space-x-3 text-slate-800 font-bold text-sm hover:bg-slate-50 rounded-2xl active:bg-slate-100 transition text-left"
            >
              <span className="text-lg">↗️</span>
              <span>Поделиться публикацией</span>
            </button>

            {/* Copy Link */}
            <button
              onClick={() => handleCopyPostLink(optionsPost)}
              className="w-full py-3 px-4 flex items-center space-x-3 text-slate-800 font-bold text-sm hover:bg-slate-50 rounded-2xl active:bg-slate-100 transition text-left"
            >
              <span className="text-lg">🔗</span>
              <span>Скопировать ссылку</span>
            </button>

            {/* Statistics */}
            <button
              onClick={() => {
                const target = optionsPost;
                setOptionsPost(null);
                setSelectedStatsPost(target);
              }}
              className="w-full py-3 px-4 flex items-center space-x-3 text-slate-800 font-bold text-sm hover:bg-slate-50 rounded-2xl active:bg-slate-100 transition text-left"
            >
              <span className="text-lg">📊</span>
              <span>Статистика аудитории</span>
            </button>

            {/* Report */}
            <button
              onClick={() => handleReportPost(optionsPost)}
              className="w-full py-3 px-4 flex items-center space-x-3 text-amber-600 font-bold text-sm hover:bg-amber-50 rounded-2xl active:bg-amber-100 transition text-left"
            >
              <span className="text-lg">⚠️</span>
              <span>Пожаловаться</span>
            </button>

            {/* Delete (if author or director) */}
            {(Boolean(user?.id && (optionsPost.user_id === user.id || optionsPost.author?.id === user.id)) || user?.role === "director" || user?.telegram_id === 1477103854) && (
              <button
                onClick={() => {
                  const target = optionsPost;
                  setOptionsPost(null);
                  handleDeletePost(target);
                }}
                className="w-full py-3 px-4 flex items-center space-x-3 text-rose-600 font-bold text-sm hover:bg-rose-50 rounded-2xl active:bg-rose-100 transition text-left border-t border-slate-100"
              >
                <span className="text-lg">🗑️</span>
                <span>Удалить публикацию</span>
              </button>
            )}

            {/* Cancel */}
            <button
              onClick={() => setOptionsPost(null)}
              className="w-full py-2.5 text-center text-slate-500 font-bold text-sm hover:text-slate-800"
            >
              Отмена
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
