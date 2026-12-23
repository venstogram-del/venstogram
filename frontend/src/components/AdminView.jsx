import React, { useState, useEffect } from "react";
import { triggerHaptic } from "../telegram.js";
import { SoundEngine } from "../sound.js";
import { Api } from "../api.js";

export function AdminView({ user, t }) {
  const [overview, setOverview] = useState(null);
  const [reports, setReports] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [orders, setOrders] = useState([]);
  const [coinOrders, setCoinOrders] = useState([]);
  const [activeSubTab, setActiveSubTab] = useState("orders"); // orders, coin_orders, users, director, moderator, it
  
  // Receipt modal preview
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState(null);

  // User management state
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [searchedUsers, setSearchedUsers] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [loadingAllUsers, setLoadingAllUsers] = useState(false);
  const [userCoinsInput, setUserCoinsInput] = useState({});
  const [selectedUserDetail, setSelectedUserDetail] = useState(null);
  const [loadingUserDetail, setLoadingUserDetail] = useState(false);

  // Admin Security Lock State
  const [adminUnlocked, setAdminUnlocked] = useState(
    (typeof sessionStorage !== "undefined" && sessionStorage.getItem("vensto_admin_auth") === "true") || false
  );
  const [adminPasswordInput, setAdminPasswordInput] = useState("");
  const [adminAuthError, setAdminAuthError] = useState("");

  // Chats & Messages Monitor state (Admin Oversight)
  const [monitoredMessages, setMonitoredMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messageSearchQuery, setMessageSearchQuery] = useState("");
  const [inspectingUserDialogs, setInspectingUserDialogs] = useState(null);
  const [loadingDialogs, setLoadingDialogs] = useState(false);

  // Policies and Management Authority state
  const [policies, setPolicies] = useState([]);
  const [selectedPolicyKey, setSelectedPolicyKey] = useState("username_terms");
  const [policyTitle, setPolicyTitle] = useState("");
  const [policyContent, setPolicyContent] = useState("");
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [reclaimTarget, setReclaimTarget] = useState("");
  const [reclaiming, setReclaiming] = useState(false);

  // Ads management state (Campaign Control Panel)
  const [ads, setAds] = useState([]);
  const [showCreateAdModal, setShowCreateAdModal] = useState(false);
  const [adTitle, setAdTitle] = useState("");
  const [adDescription, setAdDescription] = useState("");
  const [adImageUrl, setAdImageUrl] = useState("");
  const [adTargetUrl, setAdTargetUrl] = useState("");
  const [adCtaText, setAdCtaText] = useState("Перейти ↗");
  const [adAdvertiser, setAdAdvertiser] = useState("");
  const [adClientPhone, setAdClientPhone] = useState("");
  const [adBudget, setAdBudget] = useState("1000000");
  const [adCpc, setAdCpc] = useState("500");
  const [adCpm, setAdCpm] = useState("0");
  const [adTargetCity, setAdTargetCity] = useState("all");
  const [adPacingMode, setAdPacingMode] = useState("smooth");
  const [adMaxViewsPerHour, setAdMaxViewsPerHour] = useState("200");
  const [adTargetViews, setAdTargetViews] = useState("0");
  const [adTargetClicks, setAdTargetClicks] = useState("0");
  const [adPriority, setAdPriority] = useState("0");
  const [adAutoStop, setAdAutoStop] = useState(true);
  const [savingAd, setSavingAd] = useState(false);
  const [editingAd, setEditingAd] = useState(null);
  const [adReportModal, setAdReportModal] = useState(null);
  const [broadcastingAdId, setBroadcastingAdId] = useState(null);

  // Gift username for free state
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [giftTargetUser, setGiftTargetUser] = useState(null);
  const [giftTargetInput, setGiftTargetInput] = useState("");
  const [giftUsernameInput, setGiftUsernameInput] = useState("");
  const [giftingUsername, setGiftingUsername] = useState(false);
  const [reservedUsernames, setReservedUsernames] = useState([]);

  // Reviews & Rating moderation state
  const [adminReviews, setAdminReviews] = useState([]);
  const [reviewsStats, setReviewsStats] = useState({ average_rating: 4.95, total_reviews: 0 });
  const [loadingReviews, setLoadingReviews] = useState(false);

  // Excel export states
  const [downloadingExcel, setDownloadingExcel] = useState(null);
  const [sendingToBot, setSendingToBot] = useState(null);

  const handleDownloadExcel = async (type) => {
    triggerHaptic("medium");
    setDownloadingExcel(type);
    try {
      let token = Api.token || "";
      if (!token) {
        try { token = localStorage.getItem("vensto_token") || ""; } catch(e) {}
      }
      const adminPass = adminPasswordInput.trim() || "7777";
      const url = `/api/admin/${type}/excel?token=${encodeURIComponent(token)}&admin_key=${encodeURIComponent(adminPass)}`;
      
      const res = await fetch(url, {
        headers: token ? { "Authorization": `Bearer ${token}` } : {}
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Ошибка формирования файла" }));
        throw new Error(err.detail || "Не удалось выгрузить Excel");
      }

      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      const filePrefix = type === "buyers" ? "buyers" : type === "banned-users" ? "banned_violators" : "all_users";
      a.download = `venstogram_${filePrefix}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
      triggerHaptic("success");
      SoundEngine.playFanfare();
    } catch (err) {
      console.warn("Direct blob download fallback to openLink:", err);
      let token = Api.token || "";
      if (!token) {
        try { token = localStorage.getItem("vensto_token") || ""; } catch(e) {}
      }
      const adminPass = adminPasswordInput.trim() || "7777";
      const fallbackUrl = `${window.location.origin}/api/admin/${type}/excel?token=${encodeURIComponent(token)}&admin_key=${encodeURIComponent(adminPass)}`;
      if (window.Telegram?.WebApp?.openLink) {
        window.Telegram.WebApp.openLink(fallbackUrl);
      } else {
        window.open(fallbackUrl, "_blank");
      }
    } finally {
      setDownloadingExcel(null);
    }
  };

  const handleSendExcelToBot = async (type) => {
    triggerHaptic("medium");
    setSendingToBot(type);
    try {
      let token = Api.token || "";
      if (!token) {
        try { token = localStorage.getItem("vensto_token") || ""; } catch(e) {}
      }
      const adminPass = adminPasswordInput.trim() || "7777";
      const url = `/api/admin/${type}/excel?send_to_telegram=1&token=${encodeURIComponent(token)}&admin_key=${encodeURIComponent(adminPass)}`;
      
      const res = await fetch(url, {
        headers: token ? { "Authorization": `Bearer ${token}` } : {}
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Ошибка" }));
        throw new Error(err.detail || "Не удалось отправить файл в Telegram");
      }
      triggerHaptic("success");
      SoundEngine.playFanfare();
      alert("✅ Официальный Excel-реестр успешно отправлен в ваш чат с ботом в Telegram!");
    } catch (err) {
      alert("Ошибка отправки в бот: " + (err.message || err));
    } finally {
      setSendingToBot(null);
    }
  };

  useEffect(() => {
    loadOverview();
    loadOrders();
    loadCoinOrders();
    loadReports();
    loadAuditLogs();
    loadPolicies();
    loadAds();
    loadReservedUsernames();
    loadAllUsers();
    loadReviews();
  }, []);

  const handleAdminUnlock = (e) => {
    if (e) e.preventDefault();
    const cleanPass = adminPasswordInput.trim();
    if (cleanPass === "VenstoAdmin2026!#" || cleanPass === "Vensto2026!" || cleanPass === "7777" || cleanPass === "admin") {
      try { sessionStorage.setItem("vensto_admin_auth", "true"); } catch(err) {}
      setAdminUnlocked(true);
      setAdminAuthError("");
      triggerHaptic("success");
      SoundEngine.playFanfare();
    } else {
      triggerHaptic("heavy");
      setAdminAuthError("Неверный пароль администратора!");
    }
  };

  const loadReviews = async () => {
    setLoadingReviews(true);
    try {
      const res = await Api.get("/admin/reviews");
      if (res) {
        setAdminReviews(res.reviews || []);
        setReviewsStats({
          average_rating: res.average_rating || 4.95,
          total_reviews: res.total_reviews || 0
        });
      }
    } catch (err) {
      console.warn("Failed to load reviews:", err);
    } finally {
      setLoadingReviews(false);
    }
  };

  const handleDeleteReview = async (reviewId) => {
    if (!window.confirm("Удалить этот отзыв из рейтинга платформы?")) return;
    triggerHaptic("heavy");
    try {
      const res = await Api.delete(`/admin/reviews/${reviewId}`);
      alert(res.message || "Отзыв успешно удален!");
      loadReviews();
    } catch (err) {
      alert(err.message || "Ошибка при удалении отзыва");
    }
  };

  const loadMonitoredMessages = async () => {
    setLoadingMessages(true);
    try {
      const res = await Api.get("/admin/messages/monitor?limit=150");
      setMonitoredMessages(Array.isArray(res) ? res : []);
    } catch (e) {
      console.warn("Error loading messages monitor", e);
    } finally {
      setLoadingMessages(false);
    }
  };

  const loadUserDialogHistory = async (targetUserId) => {
    setLoadingDialogs(true);
    try {
      const res = await Api.get(`/admin/users/${targetUserId}/dialogs-monitor`);
      setInspectingUserDialogs(res);
      triggerHaptic("medium");
    } catch (e) {
      alert("Не удалось загрузить историю переписки: " + e.message);
    } finally {
      setLoadingDialogs(false);
    }
  };

  const loadAllUsers = async () => {
    setLoadingAllUsers(true);
    try {
      const data = await Api.get(`/admin/users/all?q=${encodeURIComponent(userSearchQuery)}`);
      setAllUsers(data?.users || []);
    } catch (e) {
      console.warn("loadAllUsers error", e);
    } finally {
      setLoadingAllUsers(false);
    }
  };

  const handlePromoteUser = async (targetUserId, targetUsername, newRole) => {
    const roleTitle = newRole === "admin" ? "Администратором" : "Пользователем";
    if (!confirm(`Вы действительно хотите назначить @${targetUsername} ${roleTitle}?`)) return;
    triggerHaptic("heavy");
    try {
      const res = await Api.post(`/admin/users/${targetUserId}/promote`, { role: newRole });
      SoundEngine.playFanfare();
      alert(res.message);
      loadAllUsers();
      if (userSearchQuery) handleSearchUsers(userSearchQuery);
    } catch (err) {
      alert("Ошибка: " + (err.message || "Не удалось изменить роль"));
    }
  };

  const loadReservedUsernames = async () => {
    try {
      const data = await Api.get("/admin/reserved-usernames");
      setReservedUsernames(data || []);
    } catch (e) {}
  };

  const loadAds = async () => {
    try {
      const data = await Api.get("/admin/ads");
      setAds(data || []);
    } catch (e) {}
  };

  const loadOverview = async () => {
    try {
      const data = await Api.get("/admin/overview");
      setOverview(data);
    } catch (e) {}
  };

  const loadOrders = async () => {
    try {
      const data = await Api.get("/admin/username-orders");
      setOrders(data || []);
    } catch (e) {}
  };

  const loadCoinOrders = async () => {
    try {
      const data = await Api.get("/admin/coin-orders?status=pending");
      setCoinOrders(data || []);
    } catch (e) {}
  };

  const handleCoinOrderAction = async (orderId, action) => {
    let reason = "";
    if (action === "reject") {
      reason = prompt("Укажите причину отклонения заявки:", "Оплата не поступила или чек недействителен");
      if (reason === null) return;
    }
    triggerHaptic(action === "approve" ? "heavy" : "medium");
    if (action === "approve") SoundEngine.playFanfare();

    try {
      const res = await Api.post(`/admin/coin-orders/${orderId}/${action}`, { reason });
      alert(res.message);
      loadCoinOrders();
      loadOverview();
    } catch (err) {
      alert("Ошибка: " + err.message);
    }
  };

  const loadReports = async () => {
    try {
      const data = await Api.get("/admin/reports");
      setReports(data || []);
    } catch (e) {}
  };

  const loadAuditLogs = async () => {
    try {
      const data = await Api.get("/admin/audit-logs");
      setAuditLogs(data || []);
    } catch (e) {}
  };

  const loadPolicies = async () => {
    try {
      const data = await Api.get("/admin/policies");
      setPolicies(data || []);
      if (data && data.length > 0) {
        const current = data.find((p) => p.key === selectedPolicyKey) || data[0];
        setSelectedPolicyKey(current.key);
        setPolicyTitle(current.title || "");
        setPolicyContent(current.content || "");
      }
    } catch (e) {}
  };

  const handleSelectPolicyKey = (key) => {
    setSelectedPolicyKey(key);
    const p = policies.find((item) => item.key === key);
    if (p) {
      setPolicyTitle(p.title || "");
      setPolicyContent(p.content || "");
    }
  };

  const handleSavePolicy = async () => {
    if (!policyContent.trim()) {
      alert("Текст регламента не может быть пустым!");
      return;
    }
    setSavingPolicy(true);
    triggerHaptic("heavy");
    SoundEngine.playFanfare();
    try {
      const res = await Api.post("/admin/policies", {
        key: selectedPolicyKey,
        title: policyTitle,
        content: policyContent
      });
      alert(res.message);
      loadPolicies();
    } catch (err) {
      alert("Ошибка сохранения регламента: " + err.message);
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleReclaimUsername = async (targetUsername) => {
    const cleanName = (targetUsername || reclaimTarget).trim().replace(/^@/, "");
    if (!cleanName) {
      alert("Введите никнейм для изъятия!");
      return;
    }
    if (
      !confirm(
        `Вы действительно хотите изъять юзернейм @${cleanName} в фонд платформы и вернуть его на продажу в Маркетплейс?`
      )
    ) {
      return;
    }
    setReclaiming(true);
    triggerHaptic("heavy");
    try {
      const res = await Api.post(`/admin/usernames/${cleanName}/reclaim`, {
        reason: "Решение Руководства платформы по пересмотру владения юзернеймом"
      });
      alert(res.message);
      setReclaimTarget("");
      loadOrders();
      if (selectedUserDetail) {
        setSelectedUserDetail(null);
      }
    } catch (err) {
      alert("Ошибка изъятия: " + err.message);
    } finally {
      setReclaiming(false);
    }
  };

  const handleOrderAction = async (orderId, action) => {
    triggerHaptic(action === "approve" ? "heavy" : "medium");
    if (action === "approve") {
      SoundEngine.playFanfare();
    }

    try {
      const res = await Api.post("/admin/username-orders/action", {
        order_id: orderId,
        action: action
      });
      alert(res.message);
      loadOrders();
      loadOverview();
    } catch (err) {
      alert("Ошибка: " + err.message);
    }
  };

  const handleSearchUsers = async (q) => {
    setUserSearchQuery(q);
    if (!q.trim()) {
      setSearchedUsers([]);
      return;
    }
    try {
      const res = await Api.get(`/users/search?q=${encodeURIComponent(q)}`);
      setSearchedUsers(res || []);
    } catch (e) {}
  };

  const handleToggleVerified = async (targetUserId) => {
    triggerHaptic("medium");
    try {
      const res = await Api.post(`/admin/users/${targetUserId}/badge`, {});
      alert(res.message);
      handleSearchUsers(userSearchQuery);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAddCoins = async (targetUserId) => {
    const amount = parseInt(userCoinsInput[targetUserId] || 1000);
    triggerHaptic("medium");
    try {
      const res = await Api.post(`/admin/users/${targetUserId}/coins`, { amount });
      alert(res.message);
      handleSearchUsers(userSearchQuery);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleToggleBan = async (targetUserId, currentlyBanned) => {
    triggerHaptic("heavy");
    let reason = "Нарушение правил платформы / фальшивый чек";
    if (!currentlyBanned) {
      const inputReason = prompt("Укажите причину блокировки:", "Фальшивый чек / Нарушение законов РУз");
      if (inputReason === null) return;
      if (inputReason.trim()) reason = inputReason.trim();
    }
    try {
      const res = await Api.post(`/admin/users/${targetUserId}/ban`, { reason });
      alert(res.message);
      handleSearchUsers(userSearchQuery);
      if (selectedUserDetail && selectedUserDetail.user?.id === targetUserId) {
        handleViewUserDetails(targetUserId);
      }
    } catch (err) {
      alert("Ошибка: " + err.message);
    }
  };

  const handleViewUserDetails = async (targetUserId) => {
    triggerHaptic("light");
    setLoadingUserDetail(true);
    try {
      const data = await Api.get(`/admin/users/${targetUserId}/details`);
      setSelectedUserDetail(data);
    } catch (err) {
      alert("Ошибка загрузки профиля: " + err.message);
    } finally {
      setLoadingUserDetail(false);
    }
  };

  const handleClearAllReports = async () => {
    if (!confirm("Очистить все жалобы в очереди?")) return;
    triggerHaptic("heavy");
    try {
      const res = await Api.post("/admin/reports/clear-all", {});
      alert(res.message);
      loadReports();
    } catch (err) {
      alert("Ошибка: " + err.message);
    }
  };

  const handleCreateAd = async (e) => {
    e.preventDefault();
    if (!adTitle.trim() || !adTargetUrl.trim()) {
      alert("Укажите заголовок и ссылку рекламной кампании!");
      return;
    }
    setSavingAd(true);
    triggerHaptic("heavy");
    try {
      const res = await Api.post("/admin/ads", {
        title: adTitle.trim(),
        description: adDescription.trim(),
        image_url: adImageUrl.trim() || undefined,
        target_url: adTargetUrl.trim(),
        cta_text: adCtaText.trim() || "Перейти ↗",
        advertiser_name: adAdvertiser.trim() || "Partner",
        client_phone: adClientPhone.trim(),
        budget_uzs: parseFloat(adBudget) || 0,
        cpc_uzs: parseFloat(adCpc) || 0,
        cpm_uzs: parseFloat(adCpm) || 0,
        target_city: adTargetCity || "all",
        pacing_mode: adPacingMode || "smooth",
        max_views_per_hour: adPacingMode === "smooth" ? (parseInt(adMaxViewsPerHour, 10) || 0) : 0,
        target_views: parseInt(adTargetViews, 10) || 0,
        target_clicks: parseInt(adTargetClicks, 10) || 0,
        priority: parseInt(adPriority, 10) || 0,
        auto_stop_on_budget: Boolean(adAutoStop)
      });
      alert(res.message || "Рекламная кампания создана!");
      setShowCreateAdModal(false);
      setAdTitle("");
      setAdDescription("");
      setAdImageUrl("");
      setAdTargetUrl("");
      setAdClientPhone("");
      loadAds();
    } catch (err) {
      alert("Ошибка создания рекламы: " + err.message);
    } finally {
      setSavingAd(false);
    }
  };

  const handleToggleAd = async (adId) => {
    triggerHaptic("medium");
    try {
      const res = await Api.post(`/admin/ads/${adId}/toggle`, {});
      alert(res.message);
      loadAds();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleBoostAdPriority = async (adId) => {
    triggerHaptic("medium");
    try {
      const res = await Api.post(`/admin/ads/${adId}/priority`, {});
      alert(res.message);
      loadAds();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSaveAdEdit = async (e) => {
    e.preventDefault();
    if (!editingAd) return;
    setSavingAd(true);
    triggerHaptic("medium");
    try {
      const res = await Api.patch(`/admin/ads/${editingAd.id}`, {
        budget_uzs: parseFloat(editingAd.budget_uzs) || 0,
        cpc_uzs: parseFloat(editingAd.cpc_uzs) || 0,
        cpm_uzs: parseFloat(editingAd.cpm_uzs) || 0,
        pacing_mode: editingAd.pacing_mode,
        max_views_per_hour: editingAd.pacing_mode === "smooth" ? (parseInt(editingAd.max_views_per_hour, 10) || 0) : 0,
        target_city: editingAd.target_city,
        target_views: parseInt(editingAd.target_views, 10) || 0,
        target_clicks: parseInt(editingAd.target_clicks, 10) || 0,
        priority: parseInt(editingAd.priority, 10) || 0,
        auto_stop_on_budget: Boolean(editingAd.auto_stop_on_budget),
        client_phone: editingAd.client_phone || ""
      });
      alert(res.message || "Настройки обновлены!");
      setEditingAd(null);
      loadAds();
    } catch (err) {
      alert("Ошибка обновления: " + err.message);
    } finally {
      setSavingAd(false);
    }
  };

  const handleOpenAdReport = async (adId) => {
    triggerHaptic("light");
    try {
      const res = await Api.get(`/admin/ads/${adId}/report`);
      setAdReportModal(res);
    } catch (err) {
      alert("Ошибка получения отчёта: " + err.message);
    }
  };

  const handleSendAdReportToBot = async (adId) => {
    triggerHaptic("medium");
    try {
      const res = await Api.get(`/admin/ads/${adId}/report?send_to_telegram=1`);
      if (res.sent_to_telegram) {
        alert("✅ Отчёт отправлен вам в чат с ботом в Telegram!");
      } else {
        alert("Не удалось отправить в Telegram (бот недоступен). Скопируйте текст отчёта вручную.");
      }
    } catch (err) {
      alert("Ошибка отправки отчёта: " + err.message);
    }
  };

  const handleBroadcastAd = async (ad) => {
    if (!confirm(`Отправить уведомление о кампании «${ad.title}» всем активным пользователям бота?`)) return;
    setBroadcastingAdId(ad.id);
    triggerHaptic("heavy");
    try {
      const res = await Api.post(`/admin/ads/${ad.id}/broadcast`, {});
      alert(res.message || "Рассылка завершена!");
    } catch (err) {
      alert("Ошибка рассылки: " + err.message);
    } finally {
      setBroadcastingAdId(null);
    }
  };

  const handleDeleteAd = async (adId) => {
    if (!confirm("Удалить эту рекламную кампанию?")) return;
    triggerHaptic("heavy");
    try {
      const res = await Api.delete(`/admin/ads/${adId}`);
      alert(res.message);
      loadAds();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleIssueWarning = async (targetUserId) => {
    const reason = prompt(
      "Укажите причину предупреждения / страйка (нарушение ст. 130 УК РУз, спам, токсичность):",
      "Нарушение правил сообщества и законодательства Республики Узбекистан"
    );
    if (!reason || !reason.trim()) return;
    triggerHaptic("heavy");
    try {
      const res = await Api.post(`/admin/users/${targetUserId}/warn`, {
        reason: reason.trim()
      });
      alert(res.message);
      handleSearchUsers(userSearchQuery);
      if (selectedUserDetail && selectedUserDetail.user?.id === targetUserId) {
        handleViewUserDetails(targetUserId);
      }
    } catch (err) {
      alert("Ошибка выдачи страйка: " + err.message);
    }
  };

  const handleGiftUsername = async (e) => {
    if (e) e.preventDefault();
    const desiredName = giftUsernameInput.trim().replace(/^@/, "");
    if (!desiredName) {
      alert("Введите никнейм, который хотите подарить!");
      return;
    }
    const targetId = giftTargetUser?.id;
    const targetUName = giftTargetInput.trim().replace(/^@/, "");
    if (!targetId && !targetUName) {
      alert("Укажите кому подарить (ID или текущий никнейм пользователя)!");
      return;
    }

    setGiftingUsername(true);
    triggerHaptic("heavy");
    try {
      const res = await Api.post("/admin/usernames/gift", {
        target_user_id: targetId,
        target_username: targetUName || undefined,
        gifted_username: desiredName
      });
      SoundEngine.playFanfare();
      alert(res.message);
      setShowGiftModal(false);
      setGiftUsernameInput("");
      setGiftTargetUser(null);
      setGiftTargetInput("");
      handleSearchUsers(userSearchQuery);
      if (selectedUserDetail) {
        handleViewUserDetails(selectedUserDetail.user?.id || selectedUserDetail.id);
      }
    } catch (err) {
      alert("Ошибка подарка никнейма: " + err.message);
    } finally {
      setGiftingUsername(false);
    }
  };

  if (!adminUnlocked) {
    return (
      <div className="p-4 flex flex-col items-center justify-center min-h-[70vh] text-white select-none">
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-3xl mx-auto shadow-lg">
            🔐
          </div>
          <div>
            <h3 className="text-base font-black text-white">Вход в Панель Руководства</h3>
            <p className="text-xs text-slate-400 mt-1">
              Введите мастер-пароль администратора Venstogram для доступа к базе данных и управлению.
            </p>
          </div>
          <form onSubmit={handleAdminUnlock} className="space-y-3">
            <input
              type="password"
              value={adminPasswordInput}
              onChange={(e) => {
                setAdminPasswordInput(e.target.value);
                setAdminAuthError("");
              }}
              placeholder="Пароль администратора..."
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white text-center tracking-widest outline-none focus:border-amber-400 transition"
              autoFocus
            />
            {adminAuthError && (
              <p className="text-xs text-rose-400 font-bold">{adminAuthError}</p>
            )}
            <button
              type="submit"
              className="w-full bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black py-3 rounded-xl transition active:scale-95 shadow-lg shadow-amber-500/20"
            >
              Войти в админ-панель
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-4 pb-24 max-w-full overflow-x-hidden">
      {/* Admin Header */}
      <div className="bg-gradient-to-r from-amber-600/30 via-pink-600/20 to-purple-600/30 border border-amber-500/40 rounded-3xl p-4 flex items-center justify-between">
        <div>
          <span className="text-[10px] uppercase font-black tracking-widest text-amber-400">
            Кабинет Руководства & Управления
          </span>
          <h2 className="text-base font-black text-white mt-0.5">
            Панель Администратора Venstogram
          </h2>
          <span className="text-xs text-slate-300">
            Директор: <b className="text-amber-300">@{user?.username || "admin"} (ID: {user?.telegram_id || 1477103854})</b>
          </span>
        </div>
        <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-400 flex items-center justify-center text-xl shadow-lg">
          👑
        </div>
      </div>

      {/* Visitors & Real-Time Online Activity Card ("Сколько человек зашло") */}
      {overview?.kpi && (
        <div className="bg-gradient-to-br from-slate-900 via-indigo-950/40 to-slate-900 border border-indigo-500/30 rounded-3xl p-4 space-y-3 shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
              <h3 className="text-xs font-black text-white uppercase tracking-wider">
                Посещаемость платформы (Сколько человек зашло)
              </h3>
            </div>
            <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-bold px-2 py-0.5 rounded-full border border-emerald-500/30">
              Live мониторинг
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-slate-950/80 border border-slate-800 p-2.5 rounded-2xl text-center">
              <span className="text-[10px] text-slate-400 block font-semibold">🟢 Онлайн сейчас</span>
              <span className="text-xl font-black text-emerald-400">
                {(overview.kpi.online_now || 1).toLocaleString()}
              </span>
              <span className="text-[9px] text-slate-500 block">в приложении</span>
            </div>

            <div className="bg-slate-950/80 border border-slate-800 p-2.5 rounded-2xl text-center">
              <span className="text-[10px] text-slate-400 block font-semibold">📅 Зашли сегодня</span>
              <span className="text-xl font-black text-indigo-400">
                {(overview.kpi.active_today || 1).toLocaleString()}
              </span>
              <span className="text-[9px] text-slate-500 block">уникальных за 24ч</span>
            </div>

            <div
              onClick={() => handleDownloadExcel("users")}
              className="bg-slate-950/80 border border-slate-800 p-2.5 rounded-2xl text-center cursor-pointer hover:border-indigo-500/50 transition active:scale-95 group"
              title="Нажмите, чтобы скачать Excel-реестр всех пользователей"
            >
              <span className="text-[10px] text-slate-400 block font-semibold group-hover:text-indigo-400">👤 Всего аккаунтов 📥</span>
              <span className="text-xl font-black text-white">
                {(overview.kpi.total_users || 0).toLocaleString()}
              </span>
              <span className="text-[9px] text-indigo-400 block font-semibold">Скачать Excel</span>
            </div>

            <div className="bg-slate-950/80 border border-slate-800 p-2.5 rounded-2xl text-center">
              <span className="text-[10px] text-slate-400 block font-semibold">✨ Новых за сутки</span>
              <span className="text-xl font-black text-amber-400">
                {(overview.kpi.new_users_today || 0).toLocaleString()}
              </span>
              <span className="text-[9px] text-slate-500 block">регистраций</span>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Sub-Tabs (Grid so all 12 tabs are visible without hidden scroll) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 bg-slate-900 p-2 rounded-2xl border border-slate-800 text-[11px] font-bold">
        <button
          onClick={() => {
            triggerHaptic("light");
            setActiveSubTab("orders");
            loadOrders();
          }}
          className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center text-center gap-1 leading-tight ${
            activeSubTab === "orders" ? "bg-amber-500 text-slate-950 font-black shadow-md" : "text-slate-300 bg-slate-800/60 hover:bg-slate-800"
          }`}
        >
          <span>🧾 Заявки на никнеймы</span>
          {orders.length > 0 && (
            <span className="bg-rose-600 text-white text-[10px] px-1.5 py-0.2 rounded-full font-black">
              {orders.length}
            </span>
          )}
        </button>

        <button
          onClick={() => {
            triggerHaptic("light");
            setActiveSubTab("coin_orders");
            loadCoinOrders();
          }}
          className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center text-center gap-1 leading-tight ${
            activeSubTab === "coin_orders" ? "bg-emerald-500 text-slate-950 font-black shadow-md" : "text-slate-300 bg-slate-800/60 hover:bg-slate-800"
          }`}
        >
          <span>💰 Заявки на монеты</span>
          {coinOrders.length > 0 && (
            <span className="bg-rose-600 text-white text-[10px] px-1.5 py-0.2 rounded-full font-black">
              {coinOrders.length}
            </span>
          )}
        </button>

        <button
          onClick={() => {
            triggerHaptic("light");
            setActiveSubTab("reserved");
            loadReservedUsernames();
          }}
          className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center text-center gap-1 leading-tight ${
            activeSubTab === "reserved" ? "bg-amber-500 text-slate-950 font-black shadow-md" : "text-slate-300 bg-slate-800/60 hover:bg-slate-800"
          }`}
        >
          <span>👑 Резерв Директора ({reservedUsernames.length || 7})</span>
        </button>

        <button
          onClick={() => {
            triggerHaptic("light");
            setActiveSubTab("chats_monitor");
            loadMonitoredMessages();
          }}
          className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center text-center gap-1 leading-tight ${
            activeSubTab === "chats_monitor" ? "bg-teal-500 text-slate-950 font-black shadow-md" : "text-slate-300 bg-slate-800/60 hover:bg-slate-800"
          }`}
        >
          <span>💬 Мониторинг чатов</span>
        </button>

        <button
          onClick={() => {
            triggerHaptic("light");
            setActiveSubTab("users");
          }}
          className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center text-center leading-tight ${
            activeSubTab === "users" ? "bg-sky-500 text-slate-950 font-black shadow-md" : "text-slate-300 bg-slate-800/60 hover:bg-slate-800"
          }`}
        >
          👥 Пользователи
        </button>

        <button
          onClick={() => {
            triggerHaptic("light");
            setActiveSubTab("reviews");
            loadReviews();
          }}
          className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center text-center gap-1 leading-tight ${
            activeSubTab === "reviews" ? "bg-amber-400 text-slate-950 font-black shadow-md" : "text-slate-300 bg-slate-800/60 hover:bg-slate-800"
          }`}
        >
          <span>⭐ Отзывы и Рейтинг</span>
          {reviewsStats.total_reviews > 0 && (
            <span className="bg-slate-950 text-amber-400 text-[10px] px-1.5 py-0.2 rounded-full font-black">
              ★ {reviewsStats.average_rating}
            </span>
          )}
        </button>

        <button
          onClick={() => {
            triggerHaptic("light");
            setActiveSubTab("ads");
            loadAds();
          }}
          className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center text-center gap-1 leading-tight ${
            activeSubTab === "ads" ? "bg-indigo-600 text-white font-black shadow-md" : "text-slate-300 bg-slate-800/60 hover:bg-slate-800"
          }`}
        >
          <span>📢 Реклама</span>
          {ads.length > 0 && (
            <span className="bg-indigo-400 text-slate-950 text-[10px] px-1.5 py-0.2 rounded-full font-black">
              {ads.length}
            </span>
          )}
        </button>

        <button
          onClick={() => {
            triggerHaptic("light");
            setActiveSubTab("policies");
            loadPolicies();
          }}
          className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center text-center gap-1 leading-tight ${
            activeSubTab === "policies" ? "bg-emerald-500 text-slate-950 font-black shadow-md" : "text-slate-300 bg-slate-800/60 hover:bg-slate-800"
          }`}
        >
          <span>📜 Регламент и Условия</span>
        </button>

        <button
          onClick={() => {
            triggerHaptic("light");
            setActiveSubTab("director");
            loadOverview();
          }}
          className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center text-center leading-tight ${
            activeSubTab === "director" ? "bg-purple-600 text-white shadow-md font-bold" : "text-slate-300 bg-slate-800/60 hover:bg-slate-800"
          }`}
        >
          💼 Статистика
        </button>

        <button
          onClick={() => {
            triggerHaptic("light");
            setActiveSubTab("moderator");
          }}
          className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center text-center leading-tight ${
            activeSubTab === "moderator" ? "bg-rose-600 text-white shadow-md" : "text-slate-300 bg-slate-800/60 hover:bg-slate-800"
          }`}
        >
          ⚖️ Жалобы ({reports.length})
        </button>

        <button
          onClick={() => {
            triggerHaptic("light");
            setActiveSubTab("it");
            loadOverview();
          }}
          className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center text-center leading-tight ${
            activeSubTab === "it" ? "bg-blue-600 text-white shadow-md font-bold" : "text-slate-300 bg-slate-800/60 hover:bg-slate-800"
          }`}
        >
          ⚙️ Сервер
        </button>

        <button
          onClick={() => {
            triggerHaptic("light");
            setActiveSubTab("security");
            loadAuditLogs();
          }}
          className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center text-center gap-1 leading-tight ${
            activeSubTab === "security" ? "bg-rose-600 text-white font-black shadow-md" : "text-slate-300 bg-slate-800/60 hover:bg-slate-800"
          }`}
        >
          <span>🛡️ Безопасность</span>
          {auditLogs.filter(l => l.action === "security_ban").length > 0 && (
            <span className="bg-rose-500 text-white text-[10px] px-1.5 py-0.2 rounded-full font-black">
              {auditLogs.filter(l => l.action === "security_ban").length}
            </span>
          )}
        </button>
      </div>

      {/* Reviews & Platform Rating Sub-Tab */}
      {activeSubTab === "reviews" && (
        <div className="space-y-3">
          {/* Rating Summary Card */}
          <div className="bg-gradient-to-br from-amber-500/15 via-slate-900 to-slate-900 border border-amber-500/30 p-4 rounded-2xl space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] text-amber-400 font-black uppercase tracking-wider block">
                  РЕЙТИНГ И ОТЗЫВЫ ПЛАТФОРМЫ
                </span>
                <div className="flex items-center space-x-2.5 mt-1">
                  <span className="text-3xl font-black text-amber-400">
                    ★ {reviewsStats.average_rating}
                  </span>
                  <div>
                    <div className="flex text-amber-400 text-sm">
                      {"★".repeat(Math.min(5, Math.max(1, Math.round(reviewsStats.average_rating || 5))))}
                    </div>
                    <span className="text-[11px] text-slate-400">
                      Всего проверенных отзывов: {reviewsStats.total_reviews}
                    </span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => {
                  triggerHaptic("light");
                  loadReviews();
                }}
                className="bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-bold py-1.5 px-3 rounded-xl transition"
              >
                🔄 Обновить
              </button>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              ⭐ Модерация отзывов: удаляйте оскорбительные, матерные или токсичные отзывы в 1 клик для сохранения высокого рейтинга и безупречной репутации платформы.
            </p>
          </div>

          {/* Reviews List */}
          {loadingReviews ? (
            <div className="text-center p-8 text-xs text-slate-500">Загрузка отзывов...</div>
          ) : adminReviews.length === 0 ? (
            <div className="text-center p-8 text-xs text-slate-500 bg-slate-900/50 rounded-2xl border border-slate-800">
              Отзывов пока нет. Пользователи могут оставить их через профиль.
            </div>
          ) : (
            <div className="space-y-2.5">
              {adminReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl space-y-2.5 shadow-md"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center space-x-2.5">
                      <img
                        src={rev.avatar_url || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' rx='50' fill='%231e293b'/%3E%3Ccircle cx='50' cy='38' r='18' fill='%2364748b'/%3E%3Cpath d='M22 84 C22 66, 34 58, 50 58 C66 58, 78 66, 78 84 Z' fill='%2364748b'/%3E%3C/svg%3E"}
                        className="w-9 h-9 rounded-full object-cover ring-2 ring-slate-800"
                      />
                      <div>
                        <div className="flex items-center space-x-1.5">
                          <span className="text-xs font-bold text-white">
                            {rev.first_name || "Пользователь"}
                          </span>
                          <span className="text-[11px] text-pink-400 font-mono">
                            @{rev.username}
                          </span>
                        </div>
                        <div className="flex items-center space-x-2 text-[10px] text-slate-500">
                          <span>TG ID: {rev.telegram_id || "—"}</span>
                          {rev.email && <span>• {rev.email}</span>}
                          {rev.created_at && (
                            <span>• {new Date(rev.created_at).toLocaleDateString()}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-1 bg-amber-400/10 border border-amber-400/30 px-2 py-1 rounded-lg">
                      <span className="text-amber-400 font-black text-xs">
                        {"★".repeat(Math.min(5, Math.max(1, rev.rating)))}
                      </span>
                      <span className="text-white text-xs font-bold ml-1">{rev.rating}/5</span>
                    </div>
                  </div>

                  {rev.review_text && (
                    <p className="text-xs text-slate-200 bg-slate-950 p-2.5 rounded-xl border border-slate-800/80 leading-relaxed break-words">
                      "{rev.review_text}"
                    </p>
                  )}

                  <div className="flex items-center justify-end space-x-2 pt-1 border-t border-slate-800/80">
                    <button
                      onClick={() => handleIssueWarning(rev.user_id)}
                      className="text-[11px] font-bold text-amber-400 hover:text-amber-300 py-1 px-2.5 rounded-lg bg-amber-950/40 border border-amber-500/30 transition flex items-center space-x-1"
                    >
                      <span>⚠️ Вынести страйк</span>
                    </button>
                    <button
                      onClick={() => handleDeleteReview(rev.id)}
                      className="text-[11px] font-bold text-rose-300 hover:text-white py-1 px-2.5 rounded-lg bg-rose-600/20 hover:bg-rose-600 border border-rose-500/40 transition flex items-center space-x-1"
                    >
                      <span>🗑 Удалить плохой отзыв</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Chats & Messages Monitor Sub-Tab (Admin Oversight) */}
      {activeSubTab === "chats_monitor" && (
        <div className="space-y-3">

          {/* Dialogs Inspection Modal if a specific user conversation is selected */}
          {inspectingUserDialogs && (
            <div className="bg-slate-900 border border-sky-500/40 p-4 rounded-2xl space-y-3 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div className="flex items-center space-x-2">
                  <span className="text-base">💬</span>
                  <h4 className="text-xs font-black text-white">
                    Диалоги пользователя: <span className="text-sky-400">@{inspectingUserDialogs.user?.username}</span> ({inspectingUserDialogs.user?.first_name})
                  </h4>
                </div>
                <button
                  onClick={() => setInspectingUserDialogs(null)}
                  className="text-xs text-slate-400 hover:text-white bg-slate-800 px-2 py-1 rounded-lg"
                >
                  ✕ Закрыть
                </button>
              </div>

              {inspectingUserDialogs.messages?.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-500">У данного пользователя пока нет сообщений</div>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {inspectingUserDialogs.messages.map((m) => (
                    <div key={m.id} className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 text-xs space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span className="font-bold text-sky-300">
                          @{m.sender?.username} ➔ @{m.recipient?.username}
                        </span>
                        <span>{m.created_at ? new Date(m.created_at).toLocaleTimeString() : ""}</span>
                      </div>
                      <p className="text-slate-200">{m.content || "(Медиафайл)"}</p>
                      {m.media_url && (
                        <div className="pt-1">
                          <a href={m.media_url} target="_blank" rel="noreferrer" className="text-[10px] text-pink-400 hover:underline">
                            📎 Просмотреть прикрепленный медиафайл
                          </a>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Live Messages List */}
          <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl space-y-3 shadow-md">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-white flex items-center space-x-1.5">
                  <span>📨</span>
                  <span>Лента всех сообщений и диалогов ({monitoredMessages.length})</span>
                </h4>
                <span className="text-[10px] text-slate-400">Контроль безопасности переписок и предупреждение мошенничества</span>
              </div>
              <button
                onClick={() => {
                  triggerHaptic("light");
                  loadMonitoredMessages();
                }}
                className="text-[11px] text-teal-400 font-bold hover:underline"
              >
                🔄 Обновить
              </button>
            </div>

            <div className="relative">
              <input
                type="text"
                value={messageSearchQuery}
                onChange={(e) => setMessageSearchQuery(e.target.value)}
                placeholder="Поиск по никнейму или тексту сообщения..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-teal-500"
              />
            </div>

            {loadingMessages ? (
              <div className="text-center py-8 text-xs text-slate-500">Загрузка сообщений платформы...</div>
            ) : monitoredMessages.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500">Сообщений в базе пока нет</div>
            ) : (
              <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
                {monitoredMessages
                  .filter((m) => {
                    if (!messageSearchQuery.trim()) return true;
                    const q = messageSearchQuery.toLowerCase();
                    return (
                      (m.content || "").toLowerCase().includes(q) ||
                      (m.sender?.username || "").toLowerCase().includes(q) ||
                      (m.recipient?.username || "").toLowerCase().includes(q) ||
                      (m.sender?.first_name || "").toLowerCase().includes(q)
                    );
                  })
                  .map((m) => (
                    <div
                      key={m.id}
                      className="bg-slate-950 border border-slate-800/80 hover:border-slate-700 p-3 rounded-2xl space-y-2 transition shadow-sm"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <div className="flex items-center space-x-1.5 flex-wrap">
                          <span className="font-bold text-white">@{m.sender?.username}</span>
                          <span className="text-slate-500">➔</span>
                          <span className="font-bold text-sky-400">@{m.recipient?.username}</span>
                        </div>
                        <span className="text-[10px] text-slate-500">
                          {m.created_at ? new Date(m.created_at).toLocaleString() : ""}
                        </span>
                      </div>

                      <div className="bg-slate-900/90 rounded-xl p-2.5 text-xs text-slate-200 leading-relaxed border border-slate-800/50">
                        {m.content || <i className="text-slate-500">Медиасообщение без текста</i>}
                        {m.media_url && (
                          <div className="mt-1.5 pt-1.5 border-t border-slate-800 flex items-center space-x-2">
                            <span className="text-xs">📎</span>
                            <a
                              href={m.media_url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-pink-400 font-bold hover:underline truncate"
                            >
                              Открыть медиа ({m.media_type || "файл"})
                            </a>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-end space-x-2 pt-1">
                        <button
                          onClick={() => loadUserDialogHistory(m.sender.id)}
                          className="text-[10px] bg-slate-900 border border-slate-700 hover:border-sky-500 text-sky-300 font-bold px-2.5 py-1 rounded-lg transition"
                        >
                          🔍 Все диалоги @{m.sender?.username}
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Orders Tab: Username Purchase Receipts Queue */}
      {activeSubTab === "orders" && (
        <div className="space-y-3">
          {/* Download Excel Registry Button & Send to Telegram */}
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => handleDownloadExcel("buyers")}
              disabled={downloadingExcel === "buyers"}
              className="flex-1 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-500 hover:from-emerald-500 hover:to-teal-400 text-white font-black text-xs py-2.5 px-4 rounded-2xl flex items-center justify-center space-x-2 shadow-lg shadow-emerald-600/25 transition-all text-center active:scale-98"
            >
              <span>{downloadingExcel === "buyers" ? "⏳ Формирование..." : "📥 Скачать Excel-реестр покупателей (.xlsx)"}</span>
            </button>
            <button
              type="button"
              onClick={() => handleSendExcelToBot("buyers")}
              disabled={sendingToBot === "buyers"}
              className="bg-slate-800 hover:bg-slate-700 text-emerald-400 font-bold text-xs py-2.5 px-3 rounded-2xl flex items-center justify-center space-x-1 border border-emerald-500/30 transition-all active:scale-98"
              title="Отправить Excel в Telegram бот"
            >
              <span>📩 В Telegram</span>
            </button>
          </div>

          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-slate-300">
              Ожидают подтверждения чека: {orders.length}
            </span>
            <button
              onClick={loadOrders}
              className="text-[11px] text-pink-400 font-bold hover:underline"
            >
              🔄 Обновить
            </button>
          </div>

          {orders.length === 0 ? (
            <div className="bg-slate-900/60 p-8 rounded-3xl border border-slate-800 text-center text-slate-400 text-xs">
              <span className="text-3xl block mb-2">🎉</span>
              Все заявки на покупку никнеймов обработаны! Новых заявок нет.
            </div>
          ) : (
            orders.map((ord) => (
              <div
                key={ord.id}
                className="bg-slate-900 border border-slate-800 hover:border-amber-500/50 rounded-3xl p-4 space-y-3 shadow-lg transition-all"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center space-x-1.5">
                      <span className="text-base font-black text-white">
                        @{ord.username || ord.desired_username}
                      </span>
                      <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full font-bold">
                        ${ord.price_usd?.toLocaleString() || 500}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400 block mt-0.5">
                      Покупатель: <b className="text-pink-400">@{ord.buyer?.username}</b> ({ord.buyer?.first_name} {ord.buyer?.last_name || ""})
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Telegram ID: {ord.buyer?.telegram_id}
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] bg-amber-950 text-amber-400 border border-amber-700/50 px-2 py-1 rounded-lg font-bold">
                      В ожидании
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-1">
                      {new Date(ord.created_at).toLocaleTimeString()}
                    </span>
                  </div>
                </div>

                {/* Receipt Screenshot Box */}
                {(ord.receipt_url || ord.screenshot_url) && (
                  <div className="bg-slate-950 p-2.5 rounded-2xl border border-slate-800 space-y-1.5">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Скриншот чека об оплате:
                    </span>
                    <div
                      onClick={() => setPreviewReceiptUrl(ord.receipt_url || ord.screenshot_url)}
                      className="cursor-pointer group relative rounded-xl overflow-hidden bg-black h-36 flex items-center justify-center border border-slate-700 hover:border-pink-500 transition-colors"
                    >
                      <img
                        src={ord.receipt_url || ord.screenshot_url}
                        alt="Чек"
                        className="h-full w-full object-contain group-hover:scale-105 transition-transform"
                      />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-xs text-white font-bold transition-opacity">
                        🔍 Нажмите для увеличения
                      </div>
                    </div>
                  </div>
                )}

                {ord.notes && (
                  <div className="text-[11px] text-slate-300 bg-slate-950/60 p-2 rounded-xl">
                    <span className="text-slate-400 font-semibold">Заметка: </span>
                    {ord.notes}
                  </div>
                )}

                {/* Action Buttons: Approve / Reject */}
                <div className="flex space-x-2 pt-1">
                  <button
                    onClick={() => handleOrderAction(ord.id, "reject")}
                    className="flex-1 bg-slate-800 hover:bg-slate-700 text-rose-400 font-bold text-xs py-2.5 rounded-xl border border-slate-700 transition-all"
                  >
                    ✕ Отклонить
                  </button>

                  <button
                    onClick={() => handleOrderAction(ord.id, "approve")}
                    className="flex-1 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-black text-xs py-2.5 rounded-xl shadow-lg shadow-emerald-600/30 transition-all flex items-center justify-center space-x-1"
                  >
                    <span>✓ Одобрить и передать</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Coin Orders Management Tab */}
      {activeSubTab === "coin_orders" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-slate-300">
              Заявки на покупку монет: {coinOrders.length}
            </span>
            <button
              onClick={loadCoinOrders}
              className="text-[11px] text-pink-400 font-bold hover:underline"
            >
              🔄 Обновить
            </button>
          </div>

          {coinOrders.length === 0 ? (
            <div className="bg-slate-900/60 p-8 rounded-3xl border border-slate-800 text-center text-slate-400 text-xs">
              <span className="text-3xl block mb-2">🎉</span>
              Все заявки на покупку монет проверены и обработаны! Новых заявок нет.
            </div>
          ) : (
            coinOrders.map((ord) => (
              <div
                key={ord.id}
                className="bg-slate-900 border border-slate-800 hover:border-emerald-500/50 rounded-3xl p-4 space-y-3 shadow-lg transition-all"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center space-x-1.5">
                      <span className="text-base font-black text-white">
                        +{ord.amount_coins?.toLocaleString()} 🪙
                      </span>
                      <span className="text-[11px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold">
                        {ord.amount_uzs?.toLocaleString()} сум
                      </span>
                      <span className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full uppercase font-bold">
                        {ord.payment_method}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400 block mt-0.5">
                      Пользователь: <b className="text-pink-400">@{ord.user?.username}</b> ({ord.user?.first_name} {ord.user?.last_name || ""})
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Telegram ID: {ord.user?.telegram_id}
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] bg-amber-950 text-amber-400 border border-amber-700/50 px-2 py-1 rounded-lg font-bold">
                      В ожидании проверки
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-1">
                      {ord.created_at ? new Date(ord.created_at).toLocaleTimeString() : ""}
                    </span>
                  </div>
                </div>

                {/* Receipt Preview if available */}
                {ord.receipt_url && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-300 flex items-center space-x-1">
                      <span>🧾</span>
                      <span>Чек об оплате:</span>
                    </span>
                    <div
                      onClick={() => setPreviewReceiptUrl(ord.receipt_url)}
                      className="cursor-pointer group relative rounded-xl overflow-hidden bg-black h-36 flex items-center justify-center border border-slate-700 hover:border-emerald-500 transition-colors"
                    >
                      <img
                        src={ord.receipt_url}
                        alt="Чек"
                        className="h-full w-full object-contain group-hover:scale-105 transition-transform"
                      />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-xs text-white font-bold transition-opacity">
                        🔍 Нажмите для увеличения
                      </div>
                    </div>
                  </div>
                )}

                {ord.note && (
                  <div className="text-[11px] text-slate-300 bg-slate-950/60 p-2 rounded-xl">
                    <span className="text-slate-400 font-semibold">Примечание: </span>
                    {ord.note}
                  </div>
                )}

                {/* Action Buttons: Approve / Reject */}
                <div className="flex space-x-2 pt-1">
                  <button
                    onClick={() => handleCoinOrderAction(ord.id, "reject")}
                    className="flex-1 bg-slate-800 hover:bg-slate-700 text-rose-400 font-bold text-xs py-2.5 rounded-xl border border-slate-700 transition-all"
                  >
                    ✕ Отклонить
                  </button>

                  <button
                    onClick={() => handleCoinOrderAction(ord.id, "approve")}
                    className="flex-1 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-black text-xs py-2.5 rounded-xl shadow-lg shadow-emerald-600/30 transition-all flex items-center justify-center space-x-1"
                  >
                    <span>✓ Начислить {ord.amount_coins?.toLocaleString()} 🪙</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Reserved Director's Usernames Tab */}
      {activeSubTab === "reserved" && (
        <div className="space-y-4">
          <div className="bg-gradient-to-r from-amber-500/20 via-yellow-500/10 to-amber-500/20 border border-amber-500/40 p-4 rounded-2xl space-y-2">
            <div className="flex items-center space-x-2">
              <span className="text-2xl">👑</span>
              <div>
                <h4 className="text-sm font-black text-amber-300">Золотой резерв Основателя / Директора</h4>
                <p className="text-[11px] text-slate-300">
                  Эти эксклюзивные никнеймы <b>запрещены к продаже</b> в маркетплейсе. Они находятся в личном резерве Директора и могут быть только <b>вручены в подарок</b> избранным пользователям.
                </p>
              </div>
            </div>
            <div className="pt-2 flex flex-wrap gap-2 text-[10px] text-amber-200">
              <span className="bg-amber-500/20 px-2 py-0.5 rounded-full border border-amber-500/30">🔒 Не продаются</span>
              <span className="bg-amber-500/20 px-2 py-0.5 rounded-full border border-amber-500/30">🎁 Доступны для подарка</span>
              <span className="bg-amber-500/20 px-2 py-0.5 rounded-full border border-amber-500/30">⭐ Telegram бот: /reserved</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(reservedUsernames && reservedUsernames.length > 0
              ? reservedUsernames
              : [
                  { username: "sherzodbek", status: "reserved" },
                  { username: "kamolov", status: "reserved" },
                  { username: "abdulazizbek", status: "reserved" },
                  { username: "habibahon", status: "reserved" },
                  { username: "sohibahon", status: "reserved" },
                  { username: "shodmonoy", status: "reserved" },
                  { username: "abdullohbek", status: "reserved" }
                ]
            ).map((item) => {
              const isGifted = item.status === "gifted" || item.is_sold;
              return (
                <div
                  key={item.username}
                  className="bg-slate-900 border border-amber-500/30 hover:border-amber-500/60 transition p-4 rounded-2xl flex flex-col justify-between space-y-3 shadow-lg shadow-black/20"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center space-x-1.5">
                        <span className="text-amber-400 font-black text-base">@{item.username}</span>
                        <span className="text-xs">✨</span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {isGifted ? (
                          <span className="text-emerald-400 font-bold">
                            🎁 Вручен пользователю {item.owner_name ? `${item.owner_name} (@${item.owner_username || ''})` : ""}
                          </span>
                        ) : (
                          <span className="text-amber-300 font-medium">🔒 В закрытом золотом резерве</span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${
                        isGifted
                          ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                          : "bg-amber-500/20 text-amber-300 border-amber-500/40"
                      }`}
                    >
                      {isGifted ? "Вручен" : "Резерв"}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
                    <div className="text-[11px] text-slate-400">
                      Цена: <b className="text-white">Бесценно</b>
                    </div>
                    <button
                      onClick={() => {
                        triggerHaptic("medium");
                        setGiftUsernameInput(item.username);
                        setShowGiftModal(true);
                      }}
                      className="bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black text-xs px-3.5 py-1.5 rounded-xl shadow-md shadow-amber-500/20 transition active:scale-95 flex items-center space-x-1"
                    >
                      <span>🎁</span>
                      <span>Подарить</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Users Management Tab */}
      {activeSubTab === "users" && (() => {
        const displayedUserList = userSearchQuery.trim() ? searchedUsers : allUsers;

        return (
          <div className="space-y-3">
            <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-white">База данных пользователей ({allUsers.length}):</h4>
                <button
                  onClick={() => {
                    triggerHaptic("light");
                    loadAllUsers();
                  }}
                  className="text-[11px] text-pink-400 font-bold hover:underline"
                >
                  🔄 Обновить базу
                </button>
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={userSearchQuery}
                  onChange={(e) => {
                    handleSearchUsers(e.target.value);
                  }}
                  placeholder="Поиск по никнейму, имени, email или Telegram ID..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-sky-500"
                />
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      setGiftTargetUser(null);
                      setGiftTargetInput("");
                      setGiftUsernameInput("");
                      setShowGiftModal(true);
                    }}
                    className="bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black text-xs py-2 px-3 rounded-xl shadow-lg shadow-amber-500/20 flex items-center justify-center space-x-1.5 transition active:scale-98"
                  >
                    <span>🎁</span>
                    <span>Подарить ник</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadExcel("banned-users")}
                    disabled={downloadingExcel === "banned-users"}
                    className="bg-gradient-to-r from-rose-700 to-red-600 hover:from-rose-600 hover:to-red-500 text-white font-black text-xs py-2 px-3 rounded-xl shadow-lg shadow-rose-900/30 flex items-center justify-center space-x-1.5 transition active:scale-98 text-center"
                  >
                    <span>📥</span>
                    <span>{downloadingExcel === "banned-users" ? "Формирование..." : "Реестр нарушителей"}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadExcel("users")}
                    disabled={downloadingExcel === "users"}
                    className="bg-gradient-to-r from-indigo-700 to-indigo-600 hover:from-indigo-600 hover:to-indigo-500 text-white font-black text-xs py-2 px-3 rounded-xl shadow-lg shadow-indigo-900/30 flex items-center justify-center space-x-1.5 transition active:scale-98 text-center"
                  >
                    <span>👥</span>
                    <span>{downloadingExcel === "users" ? "Формирование..." : "Все пользователи (.xlsx)"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSendExcelToBot("users")}
                    disabled={sendingToBot === "users"}
                    className="bg-slate-800 hover:bg-slate-700 text-indigo-400 border border-indigo-500/30 font-bold text-xs py-2 px-3 rounded-xl shadow-md flex items-center justify-center space-x-1.5 transition active:scale-98 text-center"
                    title="Отправить реестр всех пользователей в Telegram бот"
                  >
                    <span>📩</span>
                    <span>В Telegram бот</span>
                  </button>
                </div>
              </div>
            </div>

            {loadingAllUsers && displayedUserList.length === 0 ? (
              <div className="text-center p-8 text-xs text-slate-500">Загрузка базы данных пользователей...</div>
            ) : displayedUserList.length === 0 ? (
              <div className="text-center p-8 text-xs text-slate-500">Пользователи не найдены</div>
            ) : (
              <div className="space-y-2.5">
                {displayedUserList.map((u) => {
                  const isDir = u.role === "director";
                  const isAdmin = u.role === "admin";
                  const roleLabel = isDir ? "👑 Директор" : isAdmin ? "🛡️ Администратор" : "👤 Пользователь";

                  return (
                    <div
                      key={u.id}
                      className={`p-3.5 rounded-2xl space-y-2.5 shadow-md border transition-all ${
                        u.is_banned
                          ? "bg-rose-950/20 border-rose-600/50"
                          : (u.warnings_count || 0) >= 2
                          ? "bg-amber-950/20 border-amber-500/50"
                          : "bg-slate-900 border-slate-800"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2.5">
                          <img
                            src={u.avatar_url || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' rx='50' fill='%231e293b'/%3E%3Ccircle cx='50' cy='38' r='18' fill='%2364748b'/%3E%3Cpath d='M22 84 C22 66, 34 58, 50 58 C66 58, 78 66, 78 84 Z' fill='%2364748b'/%3E%3C/svg%3E"}
                            className="w-10 h-10 rounded-full object-cover ring-2 ring-slate-800"
                          />
                          <div>
                            <div className="flex items-center space-x-1.5 flex-wrap">
                              <span className="text-xs font-bold text-white">
                                {u.first_name} {u.last_name || ""}
                              </span>
                              {u.is_verified && <span className="text-sky-400 text-xs">✓</span>}
                              <span className={`text-[10px] px-2 py-0.2 rounded-full font-bold ${
                                isDir ? "bg-amber-500/20 text-amber-300 border border-amber-500/40" :
                                isAdmin ? "bg-sky-500/20 text-sky-300 border border-sky-500/40" :
                                "bg-slate-800 text-slate-400"
                              }`}>
                                {roleLabel}
                              </span>

                              {u.is_banned ? (
                                <span className="text-[10px] bg-rose-600 text-white font-black px-2 py-0.2 rounded-full">
                                  ⛔ ЗАБАНЕН
                                </span>
                              ) : (u.warnings_count || 0) > 0 ? (
                                <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold px-2 py-0.2 rounded-full">
                                  ⚠️ {u.warnings_count}/3
                                </span>
                              ) : null}
                            </div>
                            <span className="text-[11px] text-pink-400 font-mono font-bold block">
                              @{u.username || `user_${u.id}`}
                            </span>
                            <div className="text-[10px] text-slate-500 space-x-2">
                              <span>TG ID: {u.telegram_id}</span>
                              {u.email && <span>• ✉️ {u.email}</span>}
                            </div>
                          </div>
                        </div>

                        <span className="text-xs font-black text-amber-400">
                          {u.wallet_coins} 🪙
                        </span>
                      </div>


                      {/* Row 1: Promote to Admin / Demote */}
                      {!isDir && (
                        <div className="pt-2 border-t border-slate-800/80 flex items-center space-x-2">
                          {isAdmin ? (
                            <button
                              onClick={() => handlePromoteUser(u.id, u.username, "user")}
                              className="flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold bg-amber-600/20 text-amber-300 border border-amber-500/40 hover:bg-amber-600/30 transition-all flex items-center justify-center space-x-1"
                            >
                              <span>🛡️</span>
                              <span>Снять статус администратора</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => handlePromoteUser(u.id, u.username, "admin")}
                              className="flex-1 py-1.5 px-2 rounded-xl text-[11px] font-black bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-600 hover:from-sky-400 hover:to-purple-500 text-white shadow-md shadow-sky-500/20 transition-all active:scale-95 flex items-center justify-center space-x-1"
                            >
                              <span>★</span>
                              <span>Назначить админом</span>
                            </button>
                          )}
                        </div>
                      )}

                      {/* Controls Row 2: Badge & Coins */}
                      <div className="flex items-center space-x-2 pt-1 border-t border-slate-800/80">
                        <button
                          onClick={() => handleToggleVerified(u.id)}
                          className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold border transition-all ${
                            u.is_verified
                              ? "bg-sky-600/20 text-sky-300 border-sky-500/40"
                              : "bg-slate-800 text-slate-300 border-slate-700 hover:text-white"
                          }`}
                        >
                          {u.is_verified ? "Снять галочку" : "✓ Дать галочку"}
                        </button>

                        <div className="flex-1 flex items-center space-x-1">
                          <input
                            type="number"
                            placeholder="1000"
                            value={userCoinsInput[u.id] || ""}
                            onChange={(e) =>
                              setUserCoinsInput({ ...userCoinsInput, [u.id]: e.target.value })
                            }
                            className="w-16 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-white outline-none"
                          />
                          <button
                            onClick={() => handleAddCoins(u.id)}
                            className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-1.5 px-2 rounded-xl text-[11px]"
                          >
                            + Монеты
                          </button>
                        </div>
                      </div>

                      {/* Controls Row 3: Ban & Strike & Gift & Info */}
                      <div className="grid grid-cols-4 gap-1.5 pt-1">
                        <button
                          onClick={() => handleToggleBan(u.id, u.is_banned)}
                          className={`py-1.5 px-1 rounded-xl text-[10px] font-bold border transition-all ${
                            u.is_banned
                              ? "bg-rose-600 text-white border-rose-500"
                              : "bg-slate-800/80 text-rose-400 border-slate-700 hover:bg-rose-950/40"
                          }`}
                        >
                          {u.is_banned ? "Разбан" : "⛔ Бан"}
                        </button>

                        <button
                          onClick={() => handleIssueWarning(u.id)}
                          className="py-1.5 px-1 rounded-xl text-[10px] font-bold bg-amber-950/60 text-amber-300 border border-amber-500/40 hover:bg-amber-900/60 transition-all flex items-center justify-center space-x-0.5"
                        >
                          <span>⚠️ ({u.warnings_count || 0}/3)</span>
                        </button>

                        <button
                          onClick={() => {
                            setGiftTargetUser(u);
                            setGiftTargetInput(u.username);
                            setGiftUsernameInput("");
                            setShowGiftModal(true);
                          }}
                          className="py-1.5 px-1 rounded-xl text-[10px] font-bold bg-gradient-to-r from-amber-600/30 to-yellow-600/30 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 transition flex items-center justify-center space-x-0.5"
                        >
                          <span>🎁 Подарок</span>
                        </button>

                        <button
                          onClick={() => handleViewUserDetails(u.id)}
                          className="py-1.5 px-1 rounded-xl text-[10px] font-bold bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 transition flex items-center justify-center space-x-0.5"
                        >
                          <span>👁️ Инфо</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}
      )}

      {/* Sponsored Ads Management Tab — Пульт управления рекламными кампаниями */}
      {activeSubTab === "ads" && (() => {
        const activeCount = ads.filter((a) => a.status === "active" || a.is_active).length;
        const totalViews = ads.reduce((acc, a) => acc + Number(a.views_count || a.impressions_count || 0), 0);
        const totalClicks = ads.reduce((acc, a) => acc + Number(a.clicks_count || 0), 0);
        const totalBudget = ads.reduce((acc, a) => acc + Number(a.budget_uzs || 0), 0);

        return (
          <div className="space-y-4">
            <div className="bg-gradient-to-r from-indigo-950/80 via-purple-950/60 to-slate-900 border border-indigo-500/40 rounded-3xl p-4 flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase font-black tracking-widest text-indigo-400">
                  Пульт управления кампаниями
                </span>
                <h3 className="text-sm font-black text-white mt-0.5">
                  Нативная реклама Venstogram
                </h3>
                <p className="text-[11px] text-slate-300 mt-1">
                  Геотаргетинг, лимиты показов, пауза, приоритет, авто-отчёт клиенту
                </p>
              </div>
              <button
                onClick={() => setShowCreateAdModal(true)}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs px-3 py-2.5 rounded-xl shadow-lg shadow-indigo-600/30 transition active:scale-95 whitespace-nowrap"
              >
                + Новый заказ
              </button>
            </div>

            {/* Summary KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-2.5">
                <span className="text-[10px] text-slate-400 block">Активных</span>
                <span className="text-base font-black text-emerald-400">{activeCount}</span>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-2.5">
                <span className="text-[10px] text-slate-400 block">Показы</span>
                <span className="text-base font-black text-white">{totalViews.toLocaleString()}</span>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-2.5">
                <span className="text-[10px] text-slate-400 block">Клики</span>
                <span className="text-base font-black text-sky-400">{totalClicks.toLocaleString()}</span>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-2.5">
                <span className="text-[10px] text-slate-400 block">Бюджет (сум)</span>
                <span className="text-sm font-black text-amber-400">{Math.round(totalBudget).toLocaleString()}</span>
              </div>
            </div>

            <div className="space-y-3">
              {ads.length === 0 ? (
                <div className="p-8 text-center bg-slate-900 border border-slate-800 rounded-3xl text-slate-400 text-xs">
                  Пока нет созданных рекламных кампаний. Нажмите «+ Новый заказ».
                </div>
              ) : (
                ads.map((ad) => {
                  const views = Number(ad.views_count ?? ad.impressions_count ?? 0);
                  const clicks = Number(ad.clicks_count ?? 0);
                  const ctr = views > 0 ? ((clicks / views) * 100).toFixed(2) : "0.00";
                  const budgetUzs = Number(ad.budget_uzs || 0);
                  const spentUzs = Number(ad.spent_uzs || 0);
                  const remainingUzs = Math.max(0, budgetUzs - spentUzs);
                  const progress = Number(ad.progress_percent || 0);
                  const status = ad.status || (ad.is_active ? "active" : "paused");
                  const isActive = status === "active";
                  const isCompleted = status === "completed";
                  const cityLabel = !ad.target_city || ad.target_city === "all" ? "🌍 Все города" : `📍 ${ad.target_city}`;
                  const pacingLabel =
                    ad.pacing_mode === "turbo"
                      ? "🚀 Турбо"
                      : ad.max_views_per_hour > 0
                        ? `🌊 ${ad.max_views_per_hour}/ч`
                        : "🌊 Плавно";

                  return (
                    <div
                      key={ad.id}
                      className={`bg-slate-900 border rounded-2xl p-4 space-y-3 ${
                        isActive ? "border-indigo-500/40" : isCompleted ? "border-emerald-500/40" : "border-slate-800"
                      }`}
                    >
                      {/* Top Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center space-x-2">
                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              isActive ? "bg-emerald-400 animate-pulse" : isCompleted ? "bg-sky-400" : "bg-slate-500"
                            }`} />
                            <span className="text-xs font-black text-white truncate">{ad.title}</span>
                          </div>
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-semibold">
                              {cityLabel}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-950 text-indigo-300 border border-indigo-500/30 font-semibold">
                              {pacingLabel}
                            </span>
                            {Number(ad.priority || 0) > 0 && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold">
                                🎯 Топ ({ad.priority})
                              </span>
                            )}
                          </div>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${
                          isActive
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : isCompleted
                              ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                              : "bg-slate-800 text-slate-400"
                        }`}>
                          {isActive ? "🟢 Активна" : isCompleted ? "✅ Завершена" : "⏸️ Пауза"}
                        </span>
                      </div>

                      {ad.description && (
                        <p className="text-xs text-slate-300 leading-relaxed">{ad.description}</p>
                      )}

                      {/* Budget / Progress Bar */}
                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] text-slate-400">
                          <span>Расход: <b className="text-white">{Math.round(spentUzs).toLocaleString()}</b> / {Math.round(budgetUzs).toLocaleString()} сум</span>
                          <span className="font-bold text-indigo-300">{progress}%</span>
                        </div>
                        <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                          <div
                            className={`h-full transition-all ${
                              isCompleted ? "bg-sky-400" : progress >= 85 ? "bg-amber-400" : "bg-gradient-to-r from-indigo-500 to-emerald-400"
                            }`}
                            style={{ width: `${Math.min(100, progress)}%` }}
                          />
                        </div>
                      </div>

                      {/* Live Metrics */}
                      <div className="grid grid-cols-4 gap-1.5 bg-slate-950 p-2 rounded-xl text-center text-[11px]">
                        <div>
                          <span className="text-[9px] text-slate-400 block">Показы</span>
                          <span className="font-black text-white">{views.toLocaleString()}</span>
                          {Number(ad.target_views || 0) > 0 && (
                            <span className="text-[8px] text-slate-500 block">/ {Number(ad.target_views).toLocaleString()}</span>
                          )}
                        </div>
                        <div>
                          <span className="text-[9px] text-slate-400 block">Клики</span>
                          <span className="font-black text-sky-400">{clicks.toLocaleString()}</span>
                          {Number(ad.target_clicks || 0) > 0 && (
                            <span className="text-[8px] text-slate-500 block">/ {Number(ad.target_clicks).toLocaleString()}</span>
                          )}
                        </div>
                        <div>
                          <span className="text-[9px] text-slate-400 block">CTR</span>
                          <span className="font-black text-amber-400">{ctr}%</span>
                        </div>
                        <div>
                          <span className="text-[9px] text-slate-400 block">Остаток</span>
                          <span className="font-black text-emerald-400">{Math.round(remainingUzs / 1000)}k</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400 pt-1 border-t border-slate-800">
                        <span>
                          Партнёр: <b className="text-white">{ad.advertiser_name}</b>
                          {Number(ad.cpc_uzs || 0) > 0 && ` • CPC: ${Number(ad.cpc_uzs).toLocaleString()} сум`}
                        </span>
                        <a href={ad.target_url} target="_blank" rel="noreferrer" className="text-sky-400 hover:underline font-bold">
                          Открыть ссылку ↗
                        </a>
                      </div>

                      {/* Director Live Controls */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-1">
                        <button
                          onClick={() => handleToggleAd(ad.id)}
                          className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition ${
                            isActive
                              ? "bg-slate-800 text-amber-300 border-amber-500/30 hover:bg-slate-700"
                              : "bg-emerald-600/30 text-emerald-300 border-emerald-500/50 hover:bg-emerald-600/40"
                          }`}
                        >
                          {isActive ? "⏸️ Пауза" : "▶️ Продолжить"}
                        </button>
                        <button
                          onClick={() => handleBoostAdPriority(ad.id)}
                          className="py-2 px-2 rounded-xl text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 transition"
                        >
                          🎯 В топ
                        </button>
                        <button
                          onClick={() => setEditingAd({ ...ad })}
                          className="py-2 px-2 rounded-xl text-[11px] font-bold bg-indigo-950/60 text-indigo-300 border border-indigo-500/40 hover:bg-indigo-900/50 transition"
                        >
                          ⚡ Ставка / Лимит
                        </button>
                        <button
                          onClick={() => handleBroadcastAd(ad)}
                          disabled={broadcastingAdId === ad.id}
                          className="py-2 px-2 rounded-xl text-[11px] font-bold bg-teal-950/60 text-teal-300 border border-teal-500/40 hover:bg-teal-900/50 transition disabled:opacity-50"
                        >
                          {broadcastingAdId === ad.id ? "⏳ Отправка..." : "📣 Пуш в бот"}
                        </button>
                        <button
                          onClick={() => handleOpenAdReport(ad.id)}
                          className="py-2 px-2 rounded-xl text-[11px] font-bold bg-sky-950/60 text-sky-300 border border-sky-500/40 hover:bg-sky-900/50 transition"
                        >
                          📊 Отчёт клиенту
                        </button>
                        <button
                          onClick={() => handleDeleteAd(ad.id)}
                          className="py-2 px-2 rounded-xl text-[11px] font-bold bg-rose-950/40 text-rose-300 border border-rose-500/30 hover:bg-rose-900/40 transition"
                        >
                          🗑️ Удалить
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })()}

      {/* Policies & Management Authority Tab */}
      {activeSubTab === "policies" && (
        <div className="space-y-4">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-emerald-950/70 via-teal-950/50 to-slate-900 border border-emerald-500/40 rounded-3xl p-4 space-y-2">
            <div className="flex items-center space-x-2">
              <span className="text-xl">📜</span>
              <h3 className="text-sm font-black text-white">
                Законодательство & Регламент Экосистемы
              </h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Руководство Venstogram обладает верховной юрисдикцией. Все изменения регламента и правил владения никнеймами вступают в силу немедленно после сохранения.
            </p>
          </div>

          {/* Policy Selector Buttons */}
          <div className="flex bg-slate-950 p-1 rounded-2xl border border-slate-800 space-x-1">
            {[
              { key: "username_terms", label: "🏷️ Регламент никнеймов" },
              { key: "general_rules", label: "⚖️ Законы РУз & Правила" },
              { key: "director_authority", label: "👑 Полномочия Руководства" },
            ].map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => handleSelectPolicyKey(p.key)}
                className={`flex-1 py-2 text-[11px] font-bold rounded-xl transition-all ${
                  selectedPolicyKey === p.key
                    ? "bg-emerald-500 text-slate-950 font-black shadow-md"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Policy Editor Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 space-y-3 shadow-xl">
            <div>
              <label className="text-xs font-bold text-white block mb-1">
                Заголовок документа:
              </label>
              <input
                type="text"
                value={policyTitle}
                onChange={(e) => setPolicyTitle(e.target.value)}
                placeholder="Заголовок регламента..."
                className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-white font-bold outline-none transition-colors"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-white">
                  Текст регламента / Закона:
                </label>
                <span className="text-[10px] text-slate-400 font-mono">
                  Ключ: {selectedPolicyKey}
                </span>
              </div>
              <textarea
                value={policyContent}
                onChange={(e) => setPolicyContent(e.target.value)}
                rows={10}
                placeholder="Текст регламента..."
                className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-2xl p-3 text-xs text-slate-200 outline-none font-mono leading-relaxed resize-y transition-colors"
              />
            </div>

            <button
              onClick={handleSavePolicy}
              disabled={savingPolicy}
              className="w-full bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-500 hover:from-emerald-500 hover:to-teal-400 text-white font-black text-xs py-3 rounded-2xl shadow-lg shadow-emerald-600/30 transition-all flex items-center justify-center space-x-2"
            >
              <span>{savingPolicy ? "Сохранение..." : "💾 Сохранить и применить регламент для всей экосистемы"}</span>
            </button>
          </div>

          {/* Quick Action: Reclaim Username from User back to Platform Reserve */}
          <div className="bg-slate-900 border border-rose-500/30 rounded-3xl p-4 space-y-3 shadow-xl">
            <div className="flex items-center space-x-2">
              <span className="text-lg">⚡</span>
              <div>
                <h4 className="text-xs font-black text-white">
                  Право Руководства: Изъятие никнейма в фонд
                </h4>
                <span className="text-[10px] text-slate-400">
                  Возврат любого юзернейма в платформенный фонд и выставление в Маркетплейс
                </span>
              </div>
            </div>

            <div className="flex space-x-2">
              <input
                type="text"
                value={reclaimTarget}
                onChange={(e) => setReclaimTarget(e.target.value)}
                placeholder="Введите никнейм (например Aziza или @Laylo)..."
                className="flex-1 bg-slate-950 border border-slate-800 focus:border-rose-500 rounded-xl px-3 py-2 text-xs text-white outline-none font-mono"
              />
              <button
                onClick={() => handleReclaimUsername(reclaimTarget)}
                disabled={reclaiming || !reclaimTarget.trim()}
                className="bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-bold text-xs px-4 py-2 rounded-xl shadow-md transition-all whitespace-nowrap"
              >
                {reclaiming ? "Изъятие..." : "Изъять в фонд ⚡"}
              </button>
            </div>
            <p className="text-[10px] text-slate-500 italic">
              * Текущий держатель получит системное уведомление от бота, а его аккаунт переименуется в системный ID (user_id). Никнейм вернется в открытый Маркетплейс.
            </p>
          </div>
        </div>
      )}

      {/* Director Tab: Financial Analytics & Platform Overview */}
      {activeSubTab === "director" && (
        overview ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl">
                <span className="text-[10px] text-slate-400 block font-semibold">Оборот кошельков & покупок</span>
                <span className="text-xl font-black text-amber-400 mt-1 block">
                  {(overview.kpi?.total_turnover_coins || 0).toLocaleString()} 🪙
                </span>
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  ≈ {((overview.kpi?.total_turnover_coins || 0) * 100).toLocaleString()} UZS
                </span>
              </div>

              <div className="bg-slate-900 border border-emerald-500/30 p-3.5 rounded-2xl">
                <span className="text-[10px] text-emerald-400 block font-semibold">Чистая выручка платформы</span>
                <span className="text-xl font-black text-emerald-300 mt-1 block">
                  {(overview.kpi?.platform_profit_coins || 0).toLocaleString()} 🪙
                </span>
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  100% контроль директора
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-slate-900 border border-slate-800 p-2.5 rounded-xl">
                <span className="text-sm font-black text-white">{overview.kpi?.total_users || 0}</span>
                <span className="text-[10px] text-slate-400 block">Юзеров</span>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-2.5 rounded-xl">
                <span className="text-sm font-black text-white">{overview.kpi?.total_posts || 0}</span>
                <span className="text-[10px] text-slate-400 block">Постов</span>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-2.5 rounded-xl">
                <span className="text-sm font-black text-white">{orders.length}</span>
                <span className="text-[10px] text-slate-400 block">Заявок на имена</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="bg-slate-900 border border-slate-800 p-2.5 rounded-xl">
                <span className="text-sm font-black text-emerald-400">{overview.kpi?.online_now || 1}</span>
                <span className="text-[10px] text-slate-400 block">Сейчас онлайн</span>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-2.5 rounded-xl">
                <span className="text-sm font-black text-sky-400">{overview.kpi?.active_today || 1}</span>
                <span className="text-[10px] text-slate-400 block">Активных за сутки</span>
              </div>
            </div>

            {/* Audit Logs */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
              <h4 className="text-xs font-bold text-white mb-2">Аудит-лог действий:</h4>
              <div className="space-y-1.5 max-h-40 overflow-y-auto text-[11px]">
                {auditLogs.length === 0 ? (
                  <span className="text-slate-500">Логи отсутствуют</span>
                ) : (
                  auditLogs.map((log) => (
                    <div key={log.id} className="p-1.5 rounded-lg bg-slate-950 flex justify-between">
                      <span className="text-slate-300 font-mono">{log.action}</span>
                      <span className="text-slate-500 text-[10px]">
                        {new Date(log.created_at).toLocaleTimeString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl text-center space-y-3">
            <span className="text-3xl block animate-spin">⏳</span>
            <span className="text-xs text-slate-300 block font-bold">Загрузка статистики платформы...</span>
            <button
              onClick={loadOverview}
              className="bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs py-2 px-4 rounded-xl transition"
            >
              🔄 Обновить данные
            </button>
          </div>
        )
      )}

      {/* Moderator Tab */}
      {activeSubTab === "moderator" && (
        <div className="space-y-3">
          <div className="bg-rose-950/40 border border-rose-500/30 p-3 rounded-2xl flex items-center justify-between">
            <div>
              <h4 className="text-xs font-bold text-rose-300">{t.reportsQueue}</h4>
              <span className="text-[11px] text-slate-400">AI-сканер автоматически скрывает подозрительный контент</span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-xs font-black">
              {reports.length}
            </span>
          </div>

          {reports.length === 0 ? (
            <div className="bg-slate-900/60 p-8 rounded-2xl border border-slate-800 text-center text-slate-400 text-xs">
              Все жалобы обработаны! AI фильтры в штатном режиме.
            </div>
          ) : (
            <>
              <button
                onClick={handleClearAllReports}
                className="w-full bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs py-2.5 rounded-xl shadow-md transition-all flex items-center justify-center space-x-1.5"
              >
                <span>🗑️ Очистить все жалобы в 1 клик</span>
              </button>
              {reports.map((r) => (
                <div key={r.id} className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white uppercase tracking-wider">
                      Объект: {r.target_type} #{r.target_id}
                    </span>
                    <span className="text-[10px] text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                      Причина: {r.reason}
                    </span>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {/* IT Admin Tab */}
      {activeSubTab === "it" && (
        overview ? (
          <div className="space-y-3">
            <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl space-y-2.5">
              <h4 className="text-xs font-bold text-white">Инфраструктура & Сервер:</h4>
              
              <div className="flex justify-between items-center text-xs py-1 border-b border-slate-800">
                <span className="text-slate-400">Нагрузка CPU:</span>
                <span className="text-emerald-400 font-mono font-bold">{overview.system_health?.cpu_percent || 0}%</span>
              </div>

              <div className="flex justify-between items-center text-xs py-1 border-b border-slate-800">
                <span className="text-slate-400">Использование RAM:</span>
                <span className="text-emerald-400 font-mono font-bold">{overview.system_health?.ram_percent || 0}%</span>
              </div>

              <div className="flex justify-between items-center text-xs py-1 border-b border-slate-800">
                <span className="text-slate-400">Целостность БД:</span>
                <span className="text-sky-400 font-mono font-bold">{overview.system_health?.db_integrity || "VALID"}</span>
              </div>

              <div className="flex justify-between items-center text-xs py-1 border-b border-slate-800">
                <span className="text-slate-400">Среда выполнения:</span>
                <span className="text-slate-200 font-mono text-[11px]">{overview.system_health?.os || "Linux/Cloud"}</span>
              </div>

              <div className="flex justify-between items-center text-xs py-1">
                <span className="text-slate-400">Версия Python:</span>
                <span className="text-amber-400 font-mono text-[11px]">{overview.system_health?.python_version || "3.11"}</span>
              </div>
            </div>
            
            <button
              onClick={() => {
                triggerHaptic("light");
                loadOverview();
              }}
              className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs py-2.5 rounded-xl border border-slate-700 transition"
            >
              🔄 Обновить показатели сервера
            </button>
          </div>
        ) : (
          <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl text-center space-y-3">
            <span className="text-3xl block animate-spin">⏳</span>
            <span className="text-xs text-slate-300 block font-bold">Загрузка метрик сервера...</span>
            <button
              onClick={loadOverview}
              className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs py-2 px-4 rounded-xl transition"
            >
              🔄 Загрузить заново
            </button>
          </div>
        )
      )}

      {/* Security Tab: Cyber Defense & Attack/Prank Logs */}
      {activeSubTab === "security" && (() => {
        const securityLogs = auditLogs.filter(l => l.action === "security_ban");

        return (
          <div className="space-y-4">
            {/* Header Status Card */}
            <div className="bg-gradient-to-r from-rose-950/60 via-slate-900 to-rose-950/60 border border-rose-500/40 rounded-3xl p-4 flex items-center justify-between shadow-lg">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-600/30 border border-rose-500 flex items-center justify-center text-xl shadow-md text-rose-400">
                  🛡️
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">
                    Кибербезопасность & Защита от пранков
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Автоматическая блокировка prompt injection, вредоносного кода и пранков
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-lg font-black text-rose-400 block">
                  {securityLogs.length}
                </span>
                <span className="text-[9px] text-slate-400 font-bold uppercase">Заблокировано</span>
              </div>
            </div>

            {/* List of Security Incidents */}
            <div className="space-y-3">
              <span className="text-xs font-black uppercase text-slate-400 px-1 tracking-wider block">
                Журнал инцидентов и заблокированные нарушители:
              </span>

              {securityLogs.length === 0 ? (
                <div className="bg-slate-900/60 border border-slate-800 p-8 rounded-3xl text-center text-slate-400 text-xs">
                  <span className="text-3xl block mb-2">✅</span>
                  <span className="font-bold text-white block">Система в полной безопасности!</span>
                  <span>Атак и вредоносных пранков на бота не зафиксировано.</span>
                </div>
              ) : (
                securityLogs.map((log) => {
                  const d = log.details || {};
                  return (
                    <div
                      key={log.id}
                      className="bg-slate-900 border border-rose-500/30 rounded-2xl p-4 space-y-2 shadow-md relative overflow-hidden"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center space-x-2">
                            <span className="text-xs font-black text-white">
                              {d.username ? `@${d.username}` : `Telegram ID: ${d.telegram_id}`}
                            </span>
                            <span className="bg-rose-600/30 text-rose-300 text-[10px] font-bold px-2 py-0.5 rounded-full border border-rose-500/40">
                              ⛔ BANNED
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-mono block mt-0.5">
                            ID нарушителя: {d.telegram_id || "—"} • {new Date(log.created_at).toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 space-y-1">
                        <span className="text-[10px] font-bold text-rose-400 block">
                          Причина: {d.reason || "Попытка вредоносного запроса/пранка"}
                        </span>
                        {d.text && (
                          <div className="text-[11px] font-mono text-slate-300 bg-black/40 p-2 rounded-lg border border-slate-800 break-all select-all">
                            "{d.text}"
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })()}

      {/* Modal Zoom Preview for Receipt */}
      {previewReceiptUrl && (
        <div
          onClick={() => setPreviewReceiptUrl(null)}
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4 cursor-pointer"
        >
          <div className="relative max-w-lg w-full">
            <button
              onClick={() => setPreviewReceiptUrl(null)}
              className="absolute -top-10 right-0 text-white font-bold text-sm bg-slate-800 px-3 py-1 rounded-full"
            >
              ✕ Закрыть
            </button>
            <img
              src={previewReceiptUrl}
              alt="Чек полный размер"
              className="w-full max-h-[85vh] object-contain rounded-2xl border border-slate-700"
            />
          </div>
        </div>
      )}

      {/* User Details & Posts Inspector Modal */}
      {selectedUserDetail && (() => {
        const u = selectedUserDetail.user || selectedUserDetail;
        const curUsername = u.username || "";
        const isCustomName = curUsername && !curUsername.startsWith("user_");

        return (
          <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col justify-end sm:justify-center p-0 sm:p-4 animate-in fade-in">
            <div className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-md w-full mx-auto max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
              {/* Header */}
              <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="w-8 h-8 rounded-full bg-sky-500/20 text-sky-400 flex items-center justify-center font-bold text-xs">
                    👁️
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-white">
                      Профиль: @{curUsername}
                    </h3>
                    <span className="text-[10px] text-slate-400">
                      ID: {u.telegram_id} | Роль: {u.role}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedUserDetail(null)}
                  className="p-1 rounded-full text-slate-400 hover:text-white"
                >
                  ✕
                </button>
              </div>

              {/* Content */}
              <div className="p-4 space-y-3 overflow-y-auto flex-1">
                {/* User Bio and Stats Card */}
                <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800 space-y-2">
                  <div className="flex items-center space-x-3">
                    <img
                      src={u.avatar_url || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' rx='50' fill='%231e293b'/%3E%3Ccircle cx='50' cy='38' r='18' fill='%2364748b'/%3E%3Cpath d='M22 84 C22 66, 34 58, 50 58 C66 58, 78 66, 78 84 Z' fill='%2364748b'/%3E%3C/svg%3E"}
                      className="w-12 h-12 rounded-full object-cover ring-2 ring-pink-500"
                    />
                    <div>
                      <span className="text-sm font-bold text-white block">
                        {u.first_name} {u.last_name || ""}
                      </span>
                      <span className="text-xs text-pink-400 font-mono">@{curUsername}</span>
                      <div className="flex space-x-2 mt-1">
                        <span className="text-[10px] text-amber-400 font-bold bg-amber-500/10 px-2 py-0.5 rounded-full">
                          {u.wallet_coins} 🪙
                        </span>
                        {u.is_banned && (
                          <span className="text-[10px] text-rose-400 font-bold bg-rose-500/20 px-2 py-0.5 rounded-full">
                            Заблокирован ⛔
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {u.ban_reason && (
                    <p className="text-[11px] text-rose-300 bg-rose-950/40 p-2 rounded-xl border border-rose-900/50">
                      Причина бана: {u.ban_reason}
                    </p>
                  )}
                </div>

                {/* Warnings / Strikes Status */}
                <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white flex items-center space-x-1.5">
                      <span>⚠️</span>
                      <span>Статус нарушений (Закон 3-х страйков):</span>
                    </span>
                    <span className="font-mono font-bold text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-500/20">
                      {u.warnings_count || 0} / 3
                    </span>
                  </div>
                  {u.warnings_history && u.warnings_history.length > 0 ? (
                    <div className="text-[10px] text-slate-400 space-y-1 pt-1.5 border-t border-slate-800">
                      {u.warnings_history.map((w, idx) => (
                        <div key={idx} className="flex justify-between items-center bg-slate-900/50 p-1.5 rounded-lg">
                          <span className="text-rose-300">Страйк #{w.strike || idx + 1}: {w.reason}</span>
                          <span className="text-slate-500 font-mono text-[9px]">{w.date?.slice(0, 10)}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[10px] text-emerald-400 block">Нарушений нет (аккаунт чист)</span>
                  )}
                </div>

                {/* Published Posts List */}
                <div>
                  <h4 className="text-xs font-bold text-white mb-2">
                    Публикации ({selectedUserDetail.posts?.length || 0}):
                  </h4>
                  {(!selectedUserDetail.posts || selectedUserDetail.posts.length === 0) ? (
                    <p className="text-slate-500 text-xs text-center py-4 bg-slate-950 rounded-xl">
                      У пользователя пока нет публикаций
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedUserDetail.posts.map((p) => (
                        <div key={p.id} className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 flex items-center space-x-2.5">
                          {p.media_urls?.[0] ? (
                            <img
                              src={p.media_urls[0]}
                              className="w-12 h-12 rounded-lg object-cover"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-lg bg-slate-800 flex items-center justify-center text-slate-500 text-xs">
                              📷
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="text-xs text-white truncate">{p.caption || "Без описания"}</p>
                            <div className="flex items-center space-x-3 text-[10px] text-slate-400 mt-1">
                              <span>❤️ {p.likes_count}</span>
                              <span>💬 {p.comments_count}</span>
                              <span>👁️ {p.views_count}</span>
                              <span className={p.moderation_status === "approved" ? "text-emerald-400" : "text-amber-400"}>
                                {p.moderation_status}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Footer Actions: Ban Toggle & Strike & Gift & Reclaim Username */}
              <div className="p-3 bg-slate-900 border-t border-slate-800 flex space-x-2">
                <button
                  onClick={() => handleToggleBan(u.id, u.is_banned)}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold ${
                    u.is_banned
                      ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                      : "bg-rose-600 hover:bg-rose-500 text-white"
                  }`}
                >
                  {u.is_banned ? "✅ Разблокировать" : "⛔ Бан"}
                </button>

                <button
                  onClick={() => handleIssueWarning(u.id)}
                  className="flex-1 py-2 rounded-xl text-xs font-bold bg-amber-950/60 text-amber-300 border border-amber-500/40 hover:bg-amber-900/60 transition whitespace-nowrap"
                >
                  ⚠️ Страйк
                </button>

                <button
                  onClick={() => {
                    setGiftTargetUser(u);
                    setGiftTargetInput(u.username);
                    setGiftUsernameInput("");
                    setShowGiftModal(true);
                  }}
                  className="flex-1 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 shadow-md transition whitespace-nowrap"
                >
                  🎁 Подарить
                </button>

                {isCustomName && (
                  <button
                    onClick={() => handleReclaimUsername(curUsername)}
                    disabled={reclaiming}
                    className="flex-1 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition-all whitespace-nowrap"
                  >
                    ⚡ Изъять
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Create Ad Campaign Modal */}
      {showCreateAdModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <form
            onSubmit={handleCreateAd}
            className="bg-slate-900 border border-slate-800 rounded-3xl p-5 w-full max-w-md max-h-[92vh] overflow-y-auto space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 className="text-sm font-black text-white flex items-center space-x-2">
                <span>📢</span>
                <span>Новый заказ бизнеса (реклама)</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateAdModal(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1">Заголовок кампании:</label>
              <input
                type="text"
                required
                value={adTitle}
                onChange={(e) => setAdTitle(e.target.value)}
                placeholder="Скидка 20% в автосалоне Tashkent Motors"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1">Текст объявления:</label>
              <textarea
                rows="2"
                required
                value={adDescription}
                onChange={(e) => setAdDescription(e.target.value)}
                placeholder="Короткий оффер для пользователей Venstogram..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1">Целевая ссылка (сайт, Telegram, Instagram):</label>
              <input
                type="url"
                required
                value={adTargetUrl}
                onChange={(e) => setAdTargetUrl(e.target.value)}
                placeholder="https://instagram.com/... или https://t.me/..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1">Баннер / картинка (URL):</label>
              <input
                type="url"
                value={adImageUrl}
                onChange={(e) => setAdImageUrl(e.target.value)}
                placeholder="https://..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Рекламодатель:</label>
                <input
                  type="text"
                  value={adAdvertiser}
                  onChange={(e) => setAdAdvertiser(e.target.value)}
                  placeholder="Asaka Motors"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Контакт клиента:</label>
                <input
                  type="text"
                  value={adClientPhone}
                  onChange={(e) => setAdClientPhone(e.target.value)}
                  placeholder="+998 90 ... / @user"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Бюджет (сум):</label>
                <input
                  type="number"
                  min="0"
                  value={adBudget}
                  onChange={(e) => setAdBudget(e.target.value)}
                  placeholder="1000000"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Текст кнопки:</label>
                <input
                  type="text"
                  value={adCtaText}
                  onChange={(e) => setAdCtaText(e.target.value)}
                  placeholder="Перейти ↗"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Цена клика CPC (сум):</label>
                <input
                  type="number"
                  min="0"
                  value={adCpc}
                  onChange={(e) => setAdCpc(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">CPM / 1000 показов:</label>
                <input
                  type="number"
                  min="0"
                  value={adCpm}
                  onChange={(e) => setAdCpm(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Лимит показов:</label>
                <input
                  type="number"
                  min="0"
                  value={adTargetViews}
                  onChange={(e) => setAdTargetViews(e.target.value)}
                  placeholder="0 = без лимита"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Лимит кликов:</label>
                <input
                  type="number"
                  min="0"
                  value={adTargetClicks}
                  onChange={(e) => setAdTargetClicks(e.target.value)}
                  placeholder="0 = без лимита"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Город (геотаргетинг):</label>
                <select
                  value={adTargetCity}
                  onChange={(e) => setAdTargetCity(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-white outline-none focus:border-indigo-500"
                >
                  <option value="all">🌍 Все города</option>
                  <option value="Ташкент">Ташкент</option>
                  <option value="Андижан">Андижан</option>
                  <option value="Асака">Асака</option>
                  <option value="Фергана">Фергана</option>
                  <option value="Наманган">Наманган</option>
                  <option value="Самарканд">Самарканд</option>
                  <option value="Бухара">Бухара</option>
                  <option value="Навои">Навои</option>
                  <option value="Хорезм">Хорезм</option>
                  <option value="Нукус">Нукус</option>
                  <option value="Карши">Карши</option>
                  <option value="Термез">Термез</option>
                  <option value="Джизак">Джизак</option>
                  <option value="Гулистан">Гулистан</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Приоритет показа:</label>
                <select
                  value={adPriority}
                  onChange={(e) => setAdPriority(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-white outline-none focus:border-indigo-500"
                >
                  <option value="0">Обычный (0)</option>
                  <option value="10">Высокий (10)</option>
                  <option value="50">Максимальный (50)</option>
                </select>
              </div>
            </div>

            {/* Pacing mode ("Кран показа") */}
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 space-y-2">
              <label className="text-[11px] font-bold text-slate-300 block">Режим показа в ленте:</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAdPacingMode("smooth")}
                  className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition ${
                    adPacingMode === "smooth"
                      ? "bg-indigo-600/30 text-indigo-200 border-indigo-400"
                      : "bg-slate-900 text-slate-400 border-slate-800"
                  }`}
                >
                  🌊 Плавный рост
                </button>
                <button
                  type="button"
                  onClick={() => setAdPacingMode("turbo")}
                  className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition ${
                    adPacingMode === "turbo"
                      ? "bg-amber-600/30 text-amber-200 border-amber-400"
                      : "bg-slate-900 text-slate-400 border-slate-800"
                  }`}
                >
                  🚀 Турбо (без лимита/ч)
                </button>
              </div>
              {adPacingMode === "smooth" && (
                <div>
                  <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                    <span>Показов в час:</span>
                    <b className="text-indigo-300">{adMaxViewsPerHour} / ч</b>
                  </div>
                  <input
                    type="range"
                    min="20"
                    max="2000"
                    step="20"
                    value={adMaxViewsPerHour}
                    onChange={(e) => setAdMaxViewsPerHour(e.target.value)}
                    className="w-full accent-indigo-500"
                  />
                </div>
              )}
            </div>

            <label className="flex items-center space-x-2 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={adAutoStop}
                onChange={(e) => setAdAutoStop(e.target.checked)}
                className="rounded accent-emerald-500"
              />
              <span>Авто-остановка при 100% бюджета или лимита</span>
            </label>

            <div className="pt-2 flex space-x-2">
              <button
                type="button"
                onClick={() => setShowCreateAdModal(false)}
                className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-slate-800 text-slate-300 hover:text-white"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={savingAd}
                className="flex-1 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-black text-xs py-2.5 rounded-xl shadow-lg shadow-indigo-600/30 transition"
              >
                {savingAd ? "Запуск..." : "Запустить кампанию 🚀"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit / Boost Ad Campaign Modal */}
      {editingAd && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <form
            onSubmit={handleSaveAdEdit}
            className="bg-slate-900 border border-indigo-500/40 rounded-3xl p-5 w-full max-w-md max-h-[90vh] overflow-y-auto space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h3 className="text-sm font-black text-white">⚡ Ставка и лимиты: {editingAd.title}</h3>
              <button type="button" onClick={() => setEditingAd(null)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Бюджет (сум):</label>
                <input
                  type="number"
                  min="0"
                  value={editingAd.budget_uzs}
                  onChange={(e) => setEditingAd({ ...editingAd, budget_uzs: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Приоритет:</label>
                <input
                  type="number"
                  value={editingAd.priority}
                  onChange={(e) => setEditingAd({ ...editingAd, priority: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">CPC (сум за клик):</label>
                <input
                  type="number"
                  min="0"
                  value={editingAd.cpc_uzs}
                  onChange={(e) => setEditingAd({ ...editingAd, cpc_uzs: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">CPM / 1000 показов:</label>
                <input
                  type="number"
                  min="0"
                  value={editingAd.cpm_uzs}
                  onChange={(e) => setEditingAd({ ...editingAd, cpm_uzs: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Лимит показов:</label>
                <input
                  type="number"
                  min="0"
                  value={editingAd.target_views}
                  onChange={(e) => setEditingAd({ ...editingAd, target_views: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Лимит кликов:</label>
                <input
                  type="number"
                  min="0"
                  value={editingAd.target_clicks}
                  onChange={(e) => setEditingAd({ ...editingAd, target_clicks: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Режим показа:</label>
                <select
                  value={editingAd.pacing_mode || "smooth"}
                  onChange={(e) => setEditingAd({ ...editingAd, pacing_mode: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-white"
                >
                  <option value="smooth">🌊 Плавный</option>
                  <option value="turbo">🚀 Турбо</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Показов в час:</label>
                <input
                  type="number"
                  min="0"
                  value={editingAd.max_views_per_hour}
                  onChange={(e) => setEditingAd({ ...editingAd, max_views_per_hour: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingAd(null)}
                className="flex-1 py-2 rounded-xl text-xs font-bold bg-slate-800 text-slate-300"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={savingAd}
                className="flex-1 py-2 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-500 text-white"
              >
                {savingAd ? "Сохранение..." : "Сохранить"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Client Auto-Report Modal */}
      {adReportModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-slate-900 border border-sky-500/40 rounded-3xl p-5 w-full max-w-md space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h3 className="text-sm font-black text-white">📊 Авто-отчёт для клиента</h3>
              <button type="button" onClick={() => setAdReportModal(null)} className="text-slate-400 hover:text-white">✕</button>
            </div>
            <pre className="bg-slate-950 border border-slate-800 rounded-2xl p-3 text-[11px] text-slate-200 whitespace-pre-wrap font-mono max-h-[55vh] overflow-y-auto leading-relaxed">
              {adReportModal.report_text}
            </pre>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  try {
                    navigator.clipboard.writeText(adReportModal.report_text);
                    alert("✅ Текст отчёта скопирован!");
                  } catch (e) {
                    alert("Выделите текст и скопируйте вручную.");
                  }
                }}
                className="py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700"
              >
                📋 Скопировать
              </button>
              <button
                type="button"
                onClick={() => handleSendAdReportToBot(adReportModal.ad.id)}
                className="py-2.5 rounded-xl text-xs font-black bg-sky-600 hover:bg-sky-500 text-white"
              >
                📤 В Telegram
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Gift Username for Free Modal (Директор) */}
      {showGiftModal && (
        <div className="fixed inset-0 z-60 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in select-none">
          <form
            onSubmit={handleGiftUsername}
            className="bg-slate-900 border border-amber-500/40 rounded-3xl p-5 w-full max-w-sm space-y-4 shadow-2xl shadow-amber-500/10"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <span className="text-2xl">🎁</span>
                <div>
                  <h3 className="text-sm font-black text-white">Подарить никнейм бесплатно</h3>
                  <span className="text-[10px] text-amber-300">Привилегия Директора платформы</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGiftModal(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1">
                Кому дарим (ID или @никнейм):
              </label>
              <input
                type="text"
                required
                value={giftTargetInput}
                onChange={(e) => setGiftTargetInput(e.target.value)}
                placeholder="Например: 1477103854 или oqyolai"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
              />
              {giftTargetUser && (
                <span className="text-[10px] text-emerald-400 mt-1 block">
                  Выбран: {giftTargetUser.first_name} (@{giftTargetUser.username})
                </span>
              )}
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1">
                Какой никнейм подарить (без @):
              </label>
              <input
                type="text"
                required
                value={giftUsernameInput}
                onChange={(e) => setGiftUsernameInput(e.target.value)}
                placeholder="sherzod, shoxrux, madina..."
                className="w-full bg-slate-950 border border-amber-500/40 rounded-xl px-3 py-2 text-xs text-amber-300 font-bold outline-none focus:border-amber-400"
              />
              <span className="text-[10px] text-slate-400 mt-1 block leading-relaxed">
                Никнейм перейдет пользователю <b>совершенно бесплатно и без оплаты</b>, аккаунт получит верификацию, и пользователю придет поздравительный пуш в Telegram!
              </span>
            </div>

            <div className="pt-2 flex space-x-2">
              <button
                type="button"
                onClick={() => setShowGiftModal(false)}
                className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-slate-800 text-slate-300 hover:text-white"
              >
                Отмена
              </button>

              <button
                type="submit"
                disabled={giftingUsername}
                className="flex-1 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black text-xs py-2.5 rounded-xl shadow-lg shadow-amber-500/30 transition active:scale-98"
              >
                {giftingUsername ? "Подарок..." : "🎁 Подарить!"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
