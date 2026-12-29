import React, { useState, useEffect, useRef } from 'react';
import { Navigate, Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useCookies } from 'react-cookie';
import {
  BookOpen,
  Library,
  User,
  Settings,
  LogOut,
  Bell,
  BellRing,
  BellOff,
  CheckCheck,
} from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import { useUser, extractAvatar } from '../../context/UserContext';
import {
  readNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../../context/useBooks';

const UI = {
  ru: {
    notifications: 'Уведомления',
    empty: 'Пока нет уведомлений',
    disabled: 'Уведомления выключены',
    enable: 'Включить',
    disable: 'Отключить',
    markAll: 'Прочитать все',
    receivedTitle: 'Вам отдали книгу',
    returnDueOwnerTitle: 'Время забрать книгу',
    returnDueBorrowerTitle: 'Время сдать книгу',
    requestTitle: 'Запрос на книгу',
    requestAccepted: 'Запрос принят',
    requestDenied: 'Запрос отклонён',
    from: 'От',
    until: 'До',
    returnOwnerMeta: 'Забрать у',
    returnBorrowerMeta: 'Вернуть',
    requestFrom: 'Запрос от',
  },
  en: {
    notifications: 'Notifications',
    empty: 'No notifications yet',
    disabled: 'Notifications are off',
    enable: 'Enable',
    disable: 'Disable',
    markAll: 'Mark all as read',
    receivedTitle: 'A book was given to you',
    returnDueOwnerTitle: 'Time to get the book back',
    returnDueBorrowerTitle: 'Time to return the book',
    requestTitle: 'Book request',
    requestAccepted: 'Request accepted',
    requestDenied: 'Request denied',
    from: 'From',
    until: 'Until',
    returnOwnerMeta: 'Get back from',
    returnBorrowerMeta: 'Return to',
    requestFrom: 'Request from',
  },
  zh: {
    notifications: '通知',
    empty: '暂无通知',
    disabled: '通知已关闭',
    enable: '开启',
    disable: '关闭',
    markAll: '全部标为已读',
    receivedTitle: '有人借给您一本书',
    returnDueOwnerTitle: '该取回书了',
    returnDueBorrowerTitle: '该还书了',
    requestTitle: '借书请求',
    requestAccepted: '请求已接受',
    requestDenied: '请求已拒绝',
    from: '来自',
    until: '截止',
    returnOwnerMeta: '取回于',
    returnBorrowerMeta: '归还给',
    requestFrom: '请求来自',
  },
};

const getAvatarById = (id) => {
  if (id == null) return '';
  try {
    const raw = localStorage.getItem('usersCache');
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return '';
    const u = list.find((x) => String(x.id ?? x.user_id) === String(id));
    return extractAvatar(u);
  } catch {
    return '';
  }
};

const getNotifAvatar = (n) => {
  if (n.otherAvatar) return n.otherAvatar;
  if (n.giverAvatar) return n.giverAvatar;
  if (n.requesterAvatar) return n.requesterAvatar;
  const uid =
    n.otherUserId ?? n.giverId ?? n.requesterId ?? n.ownerId ?? null;
  return uid != null ? getAvatarById(uid) : '';
};

const getNotifOtherName = (n) =>
  n.otherName ||
  n.giverName ||
  n.requesterName ||
  n.ownerName ||
  'Пользователь';

const getOtherUserId = (n) =>
  n.otherUserId ?? n.giverId ?? n.requesterId ?? n.ownerId ?? null;

const getNotifTitle = (n, ui) => {
  switch (n.type) {
    case 'received':
      return ui.receivedTitle;
    case 'return-due-owner':
      return ui.returnDueOwnerTitle;
    case 'return-due-borrower':
      return ui.returnDueBorrowerTitle;
    case 'request':
      return ui.requestTitle;
    case 'request-accepted':
      return ui.requestAccepted;
    case 'request-denied':
      return ui.requestDenied;
    default:
      return 'Уведомление';
  }
};

const getMetaPrefix = (n, ui) => {
  if (n.type === 'return-due-owner') return ui.returnOwnerMeta;
  if (n.type === 'return-due-borrower') return ui.returnBorrowerMeta;
  if (n.type === 'request') return ui.requestFrom;
  if (n.type === 'request-accepted' || n.type === 'request-denied') {
    return ui.from;
  }
  return ui.from;
};

const NotifMeta = ({ n, ui, formatDate, userId }) => {
  const otherName = getNotifOtherName(n);
  const otherId = getOtherUserId(n);
  const prefix = getMetaPrefix(n, ui);

  const canLink =
    otherId != null && String(otherId) !== String(userId) && otherName;

  return (
    <div className="pr-notif-meta">
      {prefix}:{' '}
      {canLink ? (
        <Link
          to={`/user/${otherId}`}
          onClick={(e) => e.stopPropagation()}
          className="pr-notif-user-link"
        >
          {otherName}
        </Link>
      ) : (
        <span>{otherName}</span>
      )}
      {n.returnDate ? ` · ${ui.until}: ${formatDate(n.returnDate)}` : ''}
    </div>
  );
};

export function ProtectedRoute() {
  const [cookies, , removeCookie] = useCookies([
    'isAuth',
    'userId',
    'sessionId',
    'userName',
    'userEmail',
    'userUsername',
  ]);
  const location = useLocation();
  const navigate = useNavigate();
  const { lang, setLang, t } = useTranslation();
  const { user } = useUser();

  const userId = cookies.userId;
  const ui = UI[lang] || UI.ru;

  const [notificationsEnabled, setNotificationsEnabled] = useState(() => {
    const saved = localStorage.getItem('notificationsEnabled');
    return saved === null ? true : saved === 'true';
  });

  const [notifications, setNotifications] = useState(() =>
    readNotifications(userId)
  );
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const bellWrapRef = useRef(null);

  useEffect(() => {
    localStorage.setItem('notificationsEnabled', String(notificationsEnabled));
  }, [notificationsEnabled]);

  useEffect(() => {
    setNotifications(readNotifications(userId));

    const handleNotifUpdate = (e) => {
      if (
        e?.detail?.userId != null &&
        String(e.detail.userId) !== String(userId)
      ) {
        return;
      }
      setNotifications(readNotifications(userId));
    };

    const handleFocus = () => setNotifications(readNotifications(userId));

    window.addEventListener('notifications-updated', handleNotifUpdate);
    window.addEventListener('books-updated', handleNotifUpdate);
    window.addEventListener('storage', handleNotifUpdate);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.removeEventListener('notifications-updated', handleNotifUpdate);
      window.removeEventListener('books-updated', handleNotifUpdate);
      window.removeEventListener('storage', handleNotifUpdate);
      window.removeEventListener('focus', handleFocus);
    };
  }, [userId]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const handleClickOutside = (e) => {
      if (bellWrapRef.current && !bellWrapRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [dropdownOpen]);

  const isAuthorized = Boolean(
    cookies.isAuth || cookies.userId || cookies.sessionId
  );

  if (!isAuthorized) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  const displayName =
    user?.name ||
    cookies.userName ||
    localStorage.getItem('profileName') ||
    '';
  const avatarUrl =
    extractAvatar(user) ||
    localStorage.getItem('profileAvatar') ||
    '';
  const initial =
    (displayName || cookies.userEmail || '?')
      .trim()
      .replace(/^@+/, '')
      .charAt(0)
      .toUpperCase() || '?';

  const handleLogout = () => {
    [
      'isAuth',
      'userId',
      'sessionId',
      'userName',
      'userEmail',
      'userUsername',
    ].forEach((c) => removeCookie(c, { path: '/' }));
    navigate('/login');
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleBellClick = () => {
    setDropdownOpen((prev) => !prev);
    setNotifications(readNotifications(userId));
  };

  const handleToggleEnable = (e) => {
    e.stopPropagation();
    setNotificationsEnabled((prev) => !prev);
  };

  const handleNotificationClick = (n) => {
    const next = markNotificationRead(userId, n.id);
    setNotifications(next);
    setDropdownOpen(false);
    if (n.bookId != null) {
      navigate(`/book/${n.bookId}`, { state: { notification: n } });
    }
  };

  const handleNotificationKeyDown = (e, n) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleNotificationClick(n);
    }
  };

  const handleMarkAll = (e) => {
    e.stopPropagation();
    const next = markAllNotificationsRead(userId);
    setNotifications(next);
  };

  const formatDate = (iso) => {
    if (!iso) return '';
    const parts = String(iso).split('-');
    if (parts.length === 3) return `${parts[2]}.${parts[1]}.${parts[0]}`;
    return iso;
  };

  const isActive = (path) =>
    path === '/'
      ? location.pathname === '/'
      : location.pathname.startsWith(path);

  return (
    <div className="pr-layout">
      <style>{`
        .pr-layout {
          display: flex;
          min-height: 100vh;
          background: #ffffff;
          color: #1f2937;
        }
        body.dark-theme .pr-layout,
        html.dark-theme .pr-layout {
          background: #0b0d12;
          color: #f3f4f6;
        }
        .pr-sidebar {
          width: 240px;
          flex-shrink: 0;
          padding: 18px 14px 16px;
          border-right: 1px solid rgba(128,128,128,0.18);
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          background: #ffffff;
        }
        body.dark-theme .pr-sidebar,
        html.dark-theme .pr-sidebar {
          background: #0b0d12;
          border-right-color: rgba(255,255,255,0.08);
        }
        .pr-brand {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 4px 8px 14px;
          text-decoration: none;
          color: inherit;
          cursor: pointer;
          border-radius: 10px;
          transition: opacity 0.15s, background 0.15s;
        }
        .pr-brand:hover { opacity: 0.85; background: rgba(128,128,128,0.08); }
        .pr-brand-title { font-size: 20px; font-weight: 800; line-height: 1.1; }
        .pr-brand-sub { font-size: 12px; opacity: 0.7; }
        .pr-nav { display: flex; flex-direction: column; gap: 6px; }
        .pr-nav-link {
          display: flex !important; align-items: center !important; gap: 12px !important;
          padding: 10px 14px !important; border-radius: 10px !important;
          text-decoration: none !important; background: transparent !important;
          color: #1f2937 !important; -webkit-text-fill-color: #1f2937 !important;
          font-weight: 500 !important;
          transition: background 0.15s, color 0.15s !important;
        }
        .pr-nav-link svg { color: #1f2937 !important; stroke: #1f2937 !important; flex-shrink: 0; }
        .pr-nav-link:hover { background: rgba(128,128,128,0.14) !important; }
        .pr-nav-link.active, .pr-nav-link.active:hover {
          background: #ede9fe !important; color: #6d28d9 !important;
          -webkit-text-fill-color: #6d28d9 !important; font-weight: 700 !important;
        }
        .pr-nav-link.active svg, .pr-nav-link.active:hover svg {
          color: #6d28d9 !important; stroke: #6d28d9 !important;
        }
        body.dark-theme .pr-nav-link, html.dark-theme .pr-nav-link {
          color: #e5e7eb !important; -webkit-text-fill-color: #e5e7eb !important;
          background: transparent !important;
        }
        body.dark-theme .pr-nav-link svg, html.dark-theme .pr-nav-link svg {
          color: #e5e7eb !important; stroke: #e5e7eb !important;
        }
        body.dark-theme .pr-nav-link:hover, html.dark-theme .pr-nav-link:hover {
          background: rgba(255,255,255,0.06) !important;
        }
        body.dark-theme .pr-nav-link.active, html.dark-theme .pr-nav-link.active,
        body.dark-theme .pr-nav-link.active:hover, html.dark-theme .pr-nav-link.active:hover {
          background: #7c3aed !important; color: #ffffff !important;
          -webkit-text-fill-color: #ffffff !important; font-weight: 700 !important;
        }
        body.dark-theme .pr-nav-link.active svg, html.dark-theme .pr-nav-link.active svg {
          color: #ffffff !important; stroke: #ffffff !important;
        }
        .pr-footer {
          display: flex; flex-direction: column; gap: 10px;
          padding-top: 12px; border-top: 1px solid rgba(128,128,128,0.18);
        }
        .pr-lang-row { display: flex; gap: 6px; }
        .pr-lang-btn {
          flex: 1; padding: 6px 4px; font-size: 12px; font-weight: 700;
          border-radius: 8px; border: 1px solid rgba(128,128,128,0.3);
          background: transparent; color: inherit; cursor: pointer;
        }
        .pr-lang-btn.active {
          background: #7c3aed; border-color: #7c3aed;
          color: #fff; -webkit-text-fill-color: #fff;
        }
        .pr-logout {
          display: flex; align-items: center; justify-content: center; gap: 8px;
          padding: 9px 12px; border-radius: 10px;
          border: 1px solid rgba(248,113,113,0.4); background: transparent;
          color: #f87171; font-weight: 600; cursor: pointer;
        }
        .pr-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
        .pr-header {
          display: flex; align-items: center; justify-content: flex-end;
          gap: 10px; padding: 6px 28px 4px;
        }
        .pr-header-right { display: flex; align-items: center; gap: 12px; }
        .pr-bell-wrap { position: relative; }
        .pr-icon-btn {
          width: 40px; height: 40px; border-radius: 50%; border: none;
          background: transparent; color: inherit;
          display: flex; align-items: center; justify-content: center;
          cursor: pointer; padding: 0;
          transition: background 0.15s, color 0.2s, transform 0.15s;
        }
        .pr-icon-btn svg { display: block; }
        .pr-icon-btn:hover { background: rgba(128,128,128,0.15); }
        .pr-icon-btn:active { transform: scale(0.92); }
        body.dark-theme .pr-icon-btn:hover, html.dark-theme .pr-icon-btn:hover {
          background: rgba(255,255,255,0.08);
        }
        .pr-icon-btn.active { color: #7c3aed; }
        body.dark-theme .pr-icon-btn.active, html.dark-theme .pr-icon-btn.active { color: #a78bfa; }
        .pr-icon-btn.muted { color: #9ca3af; opacity: 0.75; }
        .pr-badge {
          position: absolute; top: 2px; right: 2px;
          min-width: 18px; height: 18px; padding: 0 5px;
          border-radius: 999px; background: #ef4444; color: #fff;
          font-size: 11px; font-weight: 800;
          display: flex; align-items: center; justify-content: center;
          box-shadow: 0 0 0 2px #ffffff;
        }
        body.dark-theme .pr-badge, html.dark-theme .pr-badge {
          box-shadow: 0 0 0 2px #0b0d12;
        }
        .pr-notif-dropdown {
          position: absolute; top: 44px; right: 0; width: 360px;
          max-height: 420px; display: flex; flex-direction: column;
          background: #ffffff; color: #1f2937;
          border: 1px solid rgba(128,128,128,0.22); border-radius: 16px;
          box-shadow: 0 18px 40px rgba(0,0,0,0.25); z-index: 1000; overflow: hidden;
        }
        body.dark-theme .pr-notif-dropdown, html.dark-theme .pr-notif-dropdown {
          background: #181c26; color: #f3f4f6;
          border-color: rgba(255,255,255,0.1);
          box-shadow: 0 18px 40px rgba(0,0,0,0.55);
        }
        .pr-notif-head {
          display: flex; align-items: center; justify-content: space-between;
          gap: 8px; padding: 12px 14px;
          border-bottom: 1px solid rgba(128,128,128,0.18);
          font-weight: 700; font-size: 15px;
        }
        .pr-notif-head-actions { display: flex; align-items: center; gap: 6px; }
        .pr-notif-small-btn {
          border: none; background: transparent; color: inherit;
          cursor: pointer; opacity: 0.75; padding: 5px; border-radius: 8px;
          display: flex; align-items: center; gap: 4px;
          font-size: 12px; font-weight: 600;
        }
        .pr-notif-small-btn:hover { opacity: 1; background: rgba(128,128,128,0.15); }
        .pr-notif-list { overflow-y: auto; max-height: 350px; }
        .pr-notif-item {
          width: 100%; display: flex; gap: 10px; align-items: flex-start;
          padding: 11px 14px; background: transparent;
          border-bottom: 1px solid rgba(128,128,128,0.12);
          text-align: left; color: inherit; cursor: pointer;
          transition: background 0.15s;
        }
        .pr-notif-item:last-child { border-bottom: none; }
        .pr-notif-item:hover { background: rgba(124, 58, 237, 0.1); }
        .pr-notif-item.unread { background: rgba(124, 58, 237, 0.08); }
        .pr-notif-avatar {
          width: 40px; height: 40px; border-radius: 50%;
          object-fit: cover; flex-shrink: 0;
          background: rgba(128,128,128,0.18);
        }
        .pr-notif-cover {
          width: 40px; height: 54px; border-radius: 6px;
          object-fit: cover; background: rgba(128,128,128,0.18);
          flex-shrink: 0; display: flex; align-items: center;
          justify-content: center; font-size: 18px;
        }
        .pr-notif-body { flex: 1; min-width: 0; }
        .pr-notif-title {
          font-size: 13px; font-weight: 700; margin-bottom: 2px;
          display: flex; align-items: center; gap: 6px;
        }
        .pr-notif-dot {
          width: 8px; height: 8px; border-radius: 50%;
          background: #7c3aed; flex-shrink: 0;
        }
        .pr-notif-book {
          font-size: 13px; opacity: 0.9;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .pr-notif-meta {
          font-size: 12px; opacity: 0.8; margin-top: 3px;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .pr-notif-user-link {
          color: #7c3aed;
          text-decoration: none;
          font-weight: 700;
          cursor: pointer;
        }
        body.dark-theme .pr-notif-user-link,
        html.dark-theme .pr-notif-user-link {
          color: #a78bfa;
        }
        .pr-notif-user-link:hover { text-decoration: underline; }
        .pr-notif-empty {
          padding: 24px 14px; text-align: center;
          font-size: 13px; opacity: 0.7;
        }
        .pr-avatar-btn {
          width: 40px; height: 40px; border-radius: 50%;
          background: linear-gradient(135deg, #7c3aed, #a855f7);
          color: #fff; font-weight: 700; font-size: 15px;
          display: flex; align-items: center; justify-content: center;
          overflow: hidden; text-decoration: none; flex-shrink: 0;
          border: 2px solid transparent;
          transition: border-color 0.15s, transform 0.15s;
        }
        .pr-avatar-btn:hover {
          border-color: rgba(124, 58, 237, 0.6);
          transform: scale(1.05);
        }
        .pr-avatar-btn img {
          width: 100%; height: 100%; object-fit: cover; display: block;
        }
        .pr-avatar-btn span { line-height: 1; }
        .pr-content {
          flex: 1; min-width: 0; padding: 0 28px 20px; overflow-x: hidden;
        }
        @media (max-width: 768px) {
          .pr-layout { flex-direction: column; }
          .pr-sidebar {
            width: 100%; border-right: none;
            border-bottom: 1px solid rgba(128,128,128,0.18);
          }
          .pr-header { padding: 6px 16px 4px; }
          .pr-content { padding: 0 16px 20px; }
          .pr-notif-dropdown { width: 300px; }
        }
      `}</style>

      <aside className="pr-sidebar">
        <div>
          <Link to="/" className="pr-brand" title="На главную">
            <BookOpen size={26} />
            <div>
              <div className="pr-brand-title">Bookly</div>
              <div className="pr-brand-sub">{t('nav.subtitle')}</div>
            </div>
          </Link>

          <nav className="pr-nav">
            <Link
              to="/"
              className={`pr-nav-link ${isActive('/') ? 'active' : ''}`}
            >
              <Library size={20} />
              {t('nav.library')}
            </Link>

            <Link
              to="/profile"
              className={`pr-nav-link ${isActive('/profile') ? 'active' : ''}`}
            >
              <User size={20} />
              {t('nav.profile')}
            </Link>

            <Link
              to="/settings"
              className={`pr-nav-link ${isActive('/settings') ? 'active' : ''}`}
            >
              <Settings size={20} />
              {t('nav.settings')}
            </Link>
          </nav>
        </div>

        <div className="pr-footer">
          <div className="pr-lang-row">
            {[
              { code: 'ru', label: 'RU' },
              { code: 'en', label: 'EN' },
              { code: 'zh', label: '中文' },
            ].map((item) => (
              <button
                key={item.code}
                type="button"
                className={`pr-lang-btn ${lang === item.code ? 'active' : ''}`}
                onClick={() => setLang(item.code)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button type="button" className="pr-logout" onClick={handleLogout}>
            <LogOut size={16} />
            {t('nav.logout')}
          </button>
        </div>
      </aside>

      <div className="pr-main">
        <header className="pr-header">
          <div className="pr-header-right">
            <div className="pr-bell-wrap" ref={bellWrapRef}>
              <button
                type="button"
                className={`pr-icon-btn ${
                  !notificationsEnabled
                    ? 'muted'
                    : unreadCount > 0
                    ? 'active'
                    : ''
                }`}
                onClick={handleBellClick}
                title={ui.notifications}
                aria-label={ui.notifications}
              >
                {!notificationsEnabled ? (
                  <BellOff size={21} strokeWidth={2} />
                ) : unreadCount > 0 ? (
                  <BellRing size={21} strokeWidth={2} />
                ) : (
                  <Bell size={21} strokeWidth={2} />
                )}
                {notificationsEnabled && unreadCount > 0 && (
                  <span className="pr-badge">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {dropdownOpen && (
                <div
                  className="pr-notif-dropdown"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="pr-notif-head">
                    <span>{ui.notifications}</span>
                    <div className="pr-notif-head-actions">
                      {notificationsEnabled && unreadCount > 0 && (
                        <button
                          type="button"
                          className="pr-notif-small-btn"
                          onClick={handleMarkAll}
                          title={ui.markAll}
                        >
                          <CheckCheck size={16} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="pr-notif-small-btn"
                        onClick={handleToggleEnable}
                      >
                        {notificationsEnabled ? ui.disable : ui.enable}
                      </button>
                    </div>
                  </div>

                  {!notificationsEnabled ? (
                    <div className="pr-notif-empty">
                      {ui.disabled}
                      <div style={{ marginTop: 10 }}>
                        <button
                          type="button"
                          className="export-btn"
                          onClick={handleToggleEnable}
                        >
                          {ui.enable}
                        </button>
                      </div>
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="pr-notif-empty">{ui.empty}</div>
                  ) : (
                    <div className="pr-notif-list">
                      {notifications.map((n) => {
                        const title = getNotifTitle(n, ui);
                        const avatar = getNotifAvatar(n);

                        return (
                          <div
                            role="button"
                            tabIndex={0}
                            key={n.id}
                            className={`pr-notif-item ${
                              n.read ? '' : 'unread'
                            }`}
                            onClick={() => handleNotificationClick(n)}
                            onKeyDown={(e) =>
                              handleNotificationKeyDown(e, n)
                            }
                          >
                            {avatar ? (
                              <img
                                src={avatar}
                                alt=""
                                className="pr-notif-avatar"
                              />
                            ) : n.bookCover ? (
                              <img
                                src={n.bookCover}
                                alt={n.bookTitle}
                                className="pr-notif-cover"
                              />
                            ) : (
                              <div className="pr-notif-cover">📚</div>
                            )}

                            <div className="pr-notif-body">
                              <div className="pr-notif-title">
                                {!n.read && <span className="pr-notif-dot" />}
                                {title}
                              </div>
                              <div className="pr-notif-book">
                                «{n.bookTitle || 'Без названия'}»
                                {n.bookAuthor ? ` — ${n.bookAuthor}` : ''}
                              </div>
                              <NotifMeta
                                n={n}
                                ui={ui}
                                formatDate={formatDate}
                                userId={userId}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <Link
              to="/profile"
              className="pr-avatar-btn"
              title="Профиль"
              aria-label="Профиль"
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="avatar" />
              ) : (
                <span>{initial}</span>
              )}
            </Link>
          </div>
        </header>

        <main className="pr-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default ProtectedRoute;