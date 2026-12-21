import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useCookies } from 'react-cookie';
import {
  ArrowLeft,
  BookOpen,
  User as UserIcon,
  Mail,
  AtSign,
  ChevronLeft,
  ChevronRight,
  X,
  Library,
  Bookmark,
  Gift,
  Hash,
} from 'lucide-react';

const API_URL = '/api';

const getHandle = (name) => {
  const s = String(name || '').trim();
  if (!s) return '@unknown';
  return s.startsWith('@') ? s : `@${s}`;
};

const getInitial = (user) => {
  const raw = String(user?.name || user?.email || '?').trim().replace(/^@+/, '');
  return raw ? raw.charAt(0).toUpperCase() : '?';
};

const getBookOwnerId = (book) =>
  book?.user_id ?? book?.userId ?? book?.owner_id ?? book?.ownerId ?? null;

const isBookArray = (arr) =>
  Array.isArray(arr) &&
  (arr.length === 0 ||
    arr.some(
      (item) =>
        item &&
        typeof item === 'object' &&
        ('title' in item || 'author' in item || 'cover' in item || 'is_taken' in item)
    ));

// Загрузка информации о пользователе
const fetchUserInfo = async (userId, sessionId) => {
  const headers = sessionId ? { SessionID: sessionId } : {};

  // Пробуем список всех пользователей
  for (const url of [`${API_URL}/users`, '/users']) {
    try {
      const res = await fetch(url, { headers });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : data.users || data.results || [];
        const found = list.find((u) => String(u.id ?? u.user_id) === String(userId));
        if (found) return found;
      }
    } catch {
      // пробуем дальше
    }
  }

  // Пробуем точечные эндпоинты пользователя
  for (const url of [`${API_URL}/user/${userId}`, `${API_URL}/users/${userId}`]) {
    try {
      const res = await fetch(url, { headers });
      if (res.ok) {
        const data = await res.json();
        return data.user || data;
      }
    } catch {
      // ignore
    }
  }

  return null;
};

// Загрузка книг пользователя (несколько стратегий)
const fetchUserBooks = async (userId, sessionId, userInfo) => {
  const headers = sessionId ? { SessionID: sessionId } : {};

  // 1. Если книги пришли прямо внутри объекта пользователя
  if (userInfo && Array.isArray(userInfo.books)) {
    return userInfo.books;
  }

  const targetId = String(userId);

  const normalizeList = (data, fromDirectUserEndpoint = false) => {
    let list = [];
    if (Array.isArray(data)) list = data;
    else if (data && Array.isArray(data.books)) list = data.books;
    else if (data && Array.isArray(data.items)) list = data.items;
    else if (data && Array.isArray(data.results)) list = data.results;
    else if (data && Array.isArray(data.library)) list = data.library;

    if (!isBookArray(list)) return null;

    // Если у книг есть владелец, проверяем, что они принадлежат нужному пользователю
    const withOwner = list.filter((b) => getBookOwnerId(b) != null);
    if (withOwner.length > 0 && !fromDirectUserEndpoint) {
      const filtered = list.filter((b) => String(getBookOwnerId(b)) === targetId);
      // Если фильтрация дала результат — возвращаем его
      if (filtered.length > 0) return filtered;
      // Если все книги оказались чужими — значит эндпоинт вернул не то
      return [];
    }

    return list;
  };

  // 2. Специфичные эндпоинты для книг конкретного пользователя
  const directUrls = [
    `${API_URL}/user/${userId}/books`,
    `${API_URL}/users/${userId}/books`,
    `${API_URL}/books/user/${userId}`,
    `${API_URL}/books/${userId}`,
    `${API_URL}/books?user_id=${userId}`,
    `${API_URL}/books?userId=${userId}`,
    `${API_URL}/books?owner_id=${userId}`,
    `${API_URL}/books?user=${userId}`,
  ];

  for (const url of directUrls) {
    try {
      const res = await fetch(url, { headers });
      if (res.ok) {
        const data = await res.json();
        const normalized = normalizeList(data, true);
        if (normalized !== null) return normalized;
      }
    } catch {
      // пробуем следующий
    }
  }

  // 3. Общие эндпоинты всех книг с фильтрацией на клиенте
  const globalUrls = [
    `${API_URL}/books`,
    `${API_URL}/all_books`,
    `${API_URL}/books/all`,
    `${API_URL}/library`,
    `/books`,
  ];

  for (const url of globalUrls) {
    try {
      const res = await fetch(url, { headers });
      if (res.ok) {
        const data = await res.json();
        const normalized = normalizeList(data, false);
        if (normalized !== null && normalized.length > 0) {
          return normalized;
        }
        // Если у книг есть owner и ни одна не подошла — продолжаем
        if (normalized !== null && normalized.length === 0) {
          const rawList = Array.isArray(data) ? data : data.books || [];
          const hasOwnerField = rawList.some((b) => getBookOwnerId(b) != null);
          if (!hasOwnerField && rawList.length > 0) {
            // Эндпоинт вернул книги без указания владельца — доверяем только если это /books?user_id...
            return rawList;
          }
        }
      }
    } catch {
      // ignore
    }
  }

  return [];
};

export function UserProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [cookies] = useCookies(['sessionId', 'userId']);
  const sessionId = cookies.sessionId;
  const currentUserId = cookies.userId;

  const preloadedUser = location.state?.user || null;

  const [userInfo, setUserInfo] = useState(preloadedUser);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [selectedBook, setSelectedBook] = useState(null);

  const shelfRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError('');

      try {
        let info = preloadedUser;
        if (!info || String(info.id) !== String(id)) {
          info = await fetchUserInfo(id, sessionId);
        }
        const userBooks = await fetchUserBooks(id, sessionId, info);

        if (!cancelled) {
          setUserInfo(info);
          setBooks(userBooks);
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Ошибка загрузки');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, sessionId]);

  const shelfCount = books.filter((b) => !b.is_taken && !b.is_borrowed).length;
  const givenCount = books.filter((b) => b.is_taken).length;
  const borrowedCount = books.filter((b) => b.is_borrowed).length;

  const filteredBooks = books.filter((b) => {
    if (activeFilter === 'shelf') return !b.is_taken && !b.is_borrowed;
    if (activeFilter === 'given') return Boolean(b.is_taken);
    if (activeFilter === 'borrowed') return Boolean(b.is_borrowed);
    return true;
  });

  const scrollShelf = (dir) => {
    if (!shelfRef.current) return;
    const amount = dir * 340;
    shelfRef.current.scrollBy({ left: amount, behavior: 'smooth' });
  };

  const statusOf = (book) => {
    if (book.is_taken) return { text: 'Отдана', cls: 'up-badge-given' };
    if (book.is_borrowed) return { text: 'Взята', cls: 'up-badge-taken' };
    return { text: 'На полке', cls: 'up-badge-shelf' };
  };

  const renderCover = (book, className = 'up-book-cover') => {
    const src = book.cover || book.image || book.cover_url;
    if (src) {
      return <img src={src} alt={book.title} className={className} />;
    }
    return (
      <div className={`${className} up-cover-placeholder`}>
        <BookOpen size={32} />
      </div>
    );
  };

  const isSelf = String(id) === String(currentUserId);

  return (
    <div className="up-page">
      <style>{`
        .up-page {
          max-width: 1100px;
          margin: 0 auto;
          padding: 20px 16px 48px;
          color: #1f2937;
        }
        body.dark-theme .up-page,
        html.dark-theme .up-page {
          color: #f3f4f6;
        }
        .up-topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 18px;
          gap: 12px;
        }
        .up-back-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 9px 16px;
          border-radius: 10px;
          border: 1px solid rgba(128,128,128,0.3);
          background: transparent;
          color: inherit;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s;
        }
        .up-back-btn:hover {
          background: rgba(128,128,128,0.12);
        }
        .up-hero {
          position: relative;
          border-radius: 20px;
          overflow: hidden;
          background: #ffffff;
          box-shadow: 0 10px 30px rgba(0,0,0,0.08);
          border: 1px solid rgba(128,128,128,0.15);
          margin-bottom: 24px;
        }
        body.dark-theme .up-hero,
        html.dark-theme .up-hero {
          background: #1f2430;
          border-color: rgba(255,255,255,0.08);
          box-shadow: 0 10px 30px rgba(0,0,0,0.4);
        }
        .up-hero-banner {
          height: 110px;
          background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 50%, #ec4899 100%);
          opacity: 0.9;
        }
        .up-hero-body {
          padding: 0 24px 24px;
          display: flex;
          flex-wrap: wrap;
          align-items: flex-end;
          gap: 18px;
          margin-top: -44px;
          position: relative;
        }
        .up-avatar {
          width: 92px;
          height: 92px;
          border-radius: 50%;
          border: 4px solid #ffffff;
          background: linear-gradient(135deg, #6366f1, #8b5cf6);
          color: #fff;
          font-size: 34px;
          font-weight: 800;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
          box-shadow: 0 6px 18px rgba(0,0,0,0.18);
        }
        body.dark-theme .up-avatar,
        html.dark-theme .up-avatar {
          border-color: #1f2430;
        }
        .up-avatar img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .up-main-info {
          flex: 1;
          min-width: 220px;
          padding-bottom: 4px;
        }
        .up-name-row {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 10px;
        }
        .up-name {
          margin: 0;
          font-size: 24px;
          font-weight: 800;
        }
        .up-self-tag {
          font-size: 12px;
          font-weight: 700;
          padding: 3px 10px;
          border-radius: 999px;
          background: rgba(99,102,241,0.15);
          color: #6366f1;
        }
        .up-meta {
          display: flex;
          flex-wrap: wrap;
          gap: 14px;
          margin-top: 8px;
          font-size: 14px;
          opacity: 0.85;
        }
        .up-meta-item {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .up-stats {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
          padding: 0 24px 22px;
        }
        @media (max-width: 640px) {
          .up-stats {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        .up-stat-card {
          padding: 12px 14px;
          border-radius: 14px;
          background: rgba(128,128,128,0.08);
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .up-stat-value {
          font-size: 22px;
          font-weight: 800;
          line-height: 1.1;
        }
        .up-stat-label {
          font-size: 12px;
          opacity: 0.75;
        }
        .up-section {
          background: #ffffff;
          border-radius: 20px;
          padding: 20px 22px 24px;
          border: 1px solid rgba(128,128,128,0.15);
          box-shadow: 0 8px 24px rgba(0,0,0,0.06);
        }
        body.dark-theme .up-section,
        html.dark-theme .up-section {
          background: #1f2430;
          border-color: rgba(255,255,255,0.08);
          box-shadow: 0 8px 24px rgba(0,0,0,0.35);
        }
        .up-section-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
          margin-bottom: 16px;
        }
        .up-section-title {
          display: flex;
          align-items: center;
          gap: 8px;
          margin: 0;
          font-size: 19px;
          font-weight: 700;
        }
        .up-filters {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }
        .up-filter-btn {
          padding: 6px 12px;
          border-radius: 999px;
          border: 1px solid rgba(128,128,128,0.25);
          background: transparent;
          color: inherit;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.15s;
        }
        .up-filter-btn.active {
          background: #6366f1;
          border-color: #6366f1;
          color: #fff;
        }
        .up-shelf-wrapper {
          position: relative;
        }
        .up-shelf {
          display: flex;
          gap: 16px;
          overflow-x: auto;
          scroll-snap-type: x mandatory;
          padding: 6px 4px 14px;
          scrollbar-width: thin;
        }
        .up-shelf::-webkit-scrollbar {
          height: 8px;
        }
        .up-shelf::-webkit-scrollbar-thumb {
          background: rgba(128,128,128,0.35);
          border-radius: 999px;
        }
        .up-book-card {
          flex: 0 0 180px;
          scroll-snap-align: start;
          border-radius: 16px;
          background: rgba(128,128,128,0.07);
          padding: 12px;
          cursor: pointer;
          transition: transform 0.15s, box-shadow 0.15s;
          border: 1px solid rgba(128,128,128,0.15);
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .up-book-card:hover {
          transform: translateY(-3px);
          box-shadow: 0 10px 22px rgba(0,0,0,0.12);
        }
        .up-book-cover {
          width: 100%;
          height: 220px;
          object-fit: cover;
          border-radius: 10px;
          background: rgba(128,128,128,0.15);
          display: block;
        }
        .up-cover-placeholder {
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 0.6;
        }
        .up-book-title {
          margin: 0;
          font-size: 15px;
          font-weight: 700;
          line-height: 1.3;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .up-book-author {
          margin: 0;
          font-size: 13px;
          opacity: 0.75;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .up-badge {
          align-self: flex-start;
          font-size: 11px;
          font-weight: 700;
          padding: 3px 9px;
          border-radius: 999px;
        }
        .up-badge-shelf {
          background: rgba(34,197,94,0.16);
          color: #16a34a;
        }
        .up-badge-given {
          background: rgba(245,158,11,0.18);
          color: #d97706;
        }
        .up-badge-taken {
          background: rgba(99,102,241,0.18);
          color: #6366f1;
        }
        .up-shelf-arrow {
          position: absolute;
          top: 42%;
          transform: translateY(-50%);
          width: 38px;
          height: 38px;
          border-radius: 50%;
          border: 1px solid rgba(128,128,128,0.3);
          background: #ffffff;
          color: #1f2937;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          z-index: 2;
          box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        }
        body.dark-theme .up-shelf-arrow,
        html.dark-theme .up-shelf-arrow {
          background: #2a3140;
          color: #f3f4f6;
          border-color: rgba(255,255,255,0.15);
        }
        .up-shelf-arrow.left { left: -8px; }
        .up-shelf-arrow.right { right: -8px; }
        .up-empty {
          text-align: center;
          padding: 36px 16px;
          opacity: 0.75;
        }
        .up-empty-icon {
          font-size: 40px;
          margin-bottom: 8px;
        }
        .up-modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,0.55);
          backdrop-filter: blur(3px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
          padding: 16px;
        }
        .up-modal {
          width: 100%;
          max-width: 520px;
          background: #ffffff;
          color: #1f2937;
          border-radius: 18px;
          padding: 20px;
          position: relative;
          max-height: 88vh;
          overflow-y: auto;
          box-shadow: 0 20px 50px rgba(0,0,0,0.35);
        }
        body.dark-theme .up-modal,
        html.dark-theme .up-modal {
          background: #1f2430;
          color: #f3f4f6;
        }
        .up-modal-close {
          position: absolute;
          top: 14px;
          right: 14px;
          background: transparent;
          border: none;
          color: inherit;
          cursor: pointer;
          opacity: 0.7;
          padding: 4px;
        }
        .up-modal-cover {
          width: 170px;
          height: 240px;
          object-fit: cover;
          border-radius: 12px;
          display: block;
          margin: 0 auto 16px;
          background: rgba(128,128,128,0.15);
        }
        .up-modal-title {
          margin: 0 0 6px;
          font-size: 20px;
          text-align: center;
        }
        .up-modal-author {
          margin: 0 0 12px;
          text-align: center;
          opacity: 0.8;
        }
        .up-modal-row {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          padding: 8px 0;
          border-bottom: 1px solid rgba(128,128,128,0.15);
          font-size: 14px;
        }
      `}</style>

      <div className="up-topbar">
        <button type="button" className="up-back-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={18} /> Назад
        </button>
        <span style={{ fontSize: '13px', opacity: 0.65 }}>
          Профиль пользователя #{id}
        </span>
      </div>

      {/* === ШАПКА ПРОФИЛЯ === */}
      <div className="up-hero">
        <div className="up-hero-banner" />
        <div className="up-hero-body">
          <div className="up-avatar">
            {userInfo?.avatar ? (
              <img src={userInfo.avatar} alt={userInfo.name || 'avatar'} />
            ) : (
              getInitial(userInfo || { name: location.state?.user?.name })
            )}
          </div>

          <div className="up-main-info">
            <div className="up-name-row">
              <h1 className="up-name">
                {userInfo?.name || 'Пользователь'}
              </h1>
              {isSelf && <span className="up-self-tag">Это ты</span>}
            </div>

            <div className="up-meta">
              <span className="up-meta-item">
                <AtSign size={15} />
                {getHandle(userInfo?.name || userInfo?.username)}
              </span>

              {userInfo?.email && (
                <span className="up-meta-item">
                  <Mail size={15} />
                  {userInfo.email}
                </span>
              )}

              <span className="up-meta-item">
                <Hash size={15} />
                ID: {userInfo?.id ?? id}
              </span>
            </div>
          </div>
        </div>

        <div className="up-stats">
          <div className="up-stat-card">
            <span className="up-stat-value">{books.length}</span>
            <span className="up-stat-label">Всего книг</span>
          </div>
          <div className="up-stat-card">
            <span className="up-stat-value">{shelfCount}</span>
            <span className="up-stat-label">На полке</span>
          </div>
          <div className="up-stat-card">
            <span className="up-stat-value">{givenCount}</span>
            <span className="up-stat-label">Отдано</span>
          </div>
          <div className="up-stat-card">
            <span className="up-stat-value">{borrowedCount}</span>
            <span className="up-stat-label">Взято</span>
          </div>
        </div>
      </div>

      {/* === КНИГИ ПОЛЬЗОВАТЕЛЯ === */}
      <div className="up-section">
        <div className="up-section-header">
          <h2 className="up-section-title">
            <Library size={20} />
            Книги пользователя
            <span
              style={{
                fontSize: '13px',
                fontWeight: 600,
                opacity: 0.65,
                marginLeft: '4px',
              }}
            >
              ({filteredBooks.length})
            </span>
          </h2>

          <div className="up-filters">
            {[
              { key: 'all', label: 'Все' },
              { key: 'shelf', label: 'На полке' },
              { key: 'given', label: 'Отдано' },
              { key: 'borrowed', label: 'Взято' },
            ].map((f) => (
              <button
                key={f.key}
                type="button"
                className={`up-filter-btn ${activeFilter === f.key ? 'active' : ''}`}
                onClick={() => setActiveFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {loading && (
          <div className="up-empty">
            <p>Загружаем профиль и книги...</p>
          </div>
        )}

        {!loading && error && (
          <div className="up-empty" style={{ color: '#ef4444' }}>
            <p>{error}</p>
          </div>
        )}

        {!loading && !error && filteredBooks.length === 0 && (
          <div className="up-empty">
            <div className="up-empty-icon">📚</div>
            <p style={{ margin: 0 }}>
              {books.length === 0
                ? 'У этого пользователя пока нет книг.'
                : 'В этой категории у пользователя нет книг.'}
            </p>
          </div>
        )}

        {!loading && !error && filteredBooks.length > 0 && (
          <div className="up-shelf-wrapper">
            {filteredBooks.length > 2 && (
              <>
                <button
                  type="button"
                  className="up-shelf-arrow left"
                  onClick={() => scrollShelf(-1)}
                  aria-label="Листать влево"
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  type="button"
                  className="up-shelf-arrow right"
                  onClick={() => scrollShelf(1)}
                  aria-label="Листать вправо"
                >
                  <ChevronRight size={20} />
                </button>
              </>
            )}

            <div className="up-shelf" ref={shelfRef}>
              {filteredBooks.map((book) => {
                const st = statusOf(book);
                return (
                  <div
                    key={book.id}
                    className="up-book-card"
                    onClick={() => setSelectedBook(book)}
                  >
                    {renderCover(book)}
                    <h3 className="up-book-title">{book.title || 'Без названия'}</h3>
                    {book.author && (
                      <p className="up-book-author">{book.author}</p>
                    )}
                    <span className={`up-badge ${st.cls}`}>{st.text}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* === МОДАЛКА КНИГИ === */}
      {selectedBook && (
        <div
          className="up-modal-overlay"
          onClick={() => setSelectedBook(null)}
        >
          <div className="up-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="up-modal-close"
              onClick={() => setSelectedBook(null)}
            >
              <X size={22} />
            </button>

            {renderCover(selectedBook, 'up-modal-cover')}

            <h2 className="up-modal-title">{selectedBook.title}</h2>
            {selectedBook.author && (
              <p className="up-modal-author">{selectedBook.author}</p>
            )}

            <div className="up-modal-row">
              <span>Статус</span>
              <strong>{statusOf(selectedBook).text}</strong>
            </div>

            {selectedBook.is_taken &&
              (selectedBook.given_to_name || selectedBook.given_to_email) && (
                <div className="up-modal-row">
                  <span>Кому отдана</span>
                  <strong>
                    {[
                      selectedBook.given_to_name,
                      selectedBook.given_to_email
                        ? `(${selectedBook.given_to_email})`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  </strong>
                </div>
              )}

            {selectedBook.description && (
              <div style={{ marginTop: '14px', fontSize: '14px', lineHeight: 1.5 }}>
                {selectedBook.description}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}