import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useCookies } from 'react-cookie';
import {
  ArrowLeft,
  BookOpen,
  User as UserIcon,
  Mail,
  Library,
  RefreshCw,
} from 'lucide-react';

const API_PREFIXES = ['https://books-solaris.sherstde.ru/api'];

const getHandle = (user) => {
  const raw = String(
    user?.username || user?.login || user?.name || user?.user_name || ''
  ).trim();
  if (!raw) return '@unknown';
  return raw.startsWith('@') ? raw : `@${raw}`;
};

const getDisplayName = (user) => {
  return (
    user?.name ||
    user?.user_name ||
    user?.username ||
    user?.login ||
    'Пользователь'
  );
};

const getInitial = (user) => {
  const raw = String(getDisplayName(user) || user?.email || '?')
    .trim()
    .replace(/^@+/, '');
  return raw ? raw.charAt(0).toUpperCase() : '?';
};

const getUserId = (u) => u?.id ?? u?.user_id ?? u?.userId;

const getBookOwnerId = (b) => {
  if (!b || typeof b !== 'object') return null;
  const direct =
    b.owner_id ??
    b.ownerId ??
    b.user_id ??
    b.userId ??
    b.id_user ??
    b.idUser ??
    b.owner ??
    b.user ??
    b.created_by ??
    b.author_id;
  if (typeof direct === 'number' || typeof direct === 'string') return direct;
  if (direct && typeof direct === 'object') return direct.id ?? direct.user_id;
  return b.user?.id ?? b.owner?.id ?? null;
};

const extractList = (data) => {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  return (
    data.books ||
    data.items ||
    data.results ||
    data.data ||
    data.library ||
    data.users ||
    []
  );
};

export function UserProfilePage({ books: ownBooksFromContext = [] }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [cookies] = useCookies(['sessionId', 'userId']);
  const sessionId = cookies.sessionId;
  const currentUserId = cookies.userId;

  const isSelf = String(id) === String(currentUserId);

  const [userInfo, setUserInfo] = useState(location.state?.user || null);
  const [fetchedBooks, setFetchedBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadProfile = async () => {
    setLoading(true);
    setError('');

    const headers = sessionId ? { SessionID: sessionId } : {};

    try {
      let foundUser = location.state?.user || null;

      for (const prefix of API_PREFIXES) {
        if (foundUser) break;

        const userUrls = [
          `${prefix}/users`,
          `${prefix}/users/${id}`,
          `${prefix}/user/${id}`,
        ];

        for (const url of userUrls) {
          try {
            const res = await fetch(url, { headers });
            if (!res.ok) continue;
            const data = await res.json();

            if (Array.isArray(data) || Array.isArray(data.users)) {
              const list = extractList(data);
              const match = list.find((u) => String(getUserId(u)) === String(id));
              if (match) {
                foundUser = match;
                break;
              }
            } else if (data && typeof data === 'object') {
              const candidate = data.user || data;
              if (
                String(getUserId(candidate)) === String(id) ||
                !getUserId(candidate)
              ) {
                foundUser = candidate;
                break;
              }
            }
          } catch {
            // пробуем дальше
          }
        }
      }

      let loadedBooks = [];

      if (Array.isArray(foundUser?.books) && foundUser.books.length > 0) {
        loadedBooks = foundUser.books;
      }

      if (loadedBooks.length === 0 && isSelf && ownBooksFromContext.length > 0) {
        loadedBooks = ownBooksFromContext;
      }

      const tryFetchList = async (url, hdrs) => {
        try {
          const res = await fetch(url, { headers: hdrs });
          if (!res.ok) return null;
          const data = await res.json();
          const list = extractList(data);
          return Array.isArray(list) ? list : null;
        } catch {
          return null;
        }
      };

      if (loadedBooks.length === 0) {
        outer: for (const prefix of API_PREFIXES) {
          const userSpecificUrls = [
            `${prefix}/books/${id}`,
            `${prefix}/books/user/${id}`,
            `${prefix}/users/${id}/books`,
            `${prefix}/user/${id}/books`,
            `${prefix}/books?user_id=${id}`,
            `${prefix}/books?userId=${id}`,
            `${prefix}/books?owner_id=${id}`,
            `${prefix}/books?ownerId=${id}`,
            `${prefix}/books?owner=${id}`,
            `${prefix}/books?user=${id}`,
          ];

          for (const url of userSpecificUrls) {
            const attempts = [await tryFetchList(url, headers)];
            if (!sessionId) attempts.push(await tryFetchList(url, {}));

            for (const list of attempts) {
              if (list && list.length > 0) {
                loadedBooks = list;
                break outer;
              }
            }
          }

          const globalUrls = [
            `${prefix}/books`,
            `${prefix}/books/`,
            `${prefix}/all_books`,
            `${prefix}/library`,
          ];

          for (const url of globalUrls) {
            const attempts = [
              await tryFetchList(url, headers),
              await tryFetchList(url, {}),
            ];

            for (const list of attempts) {
              if (!list || list.length === 0) continue;

              if (isSelf) {
                loadedBooks = list;
                break outer;
              }

              const matched = list.filter(
                (b) => String(getBookOwnerId(b)) === String(id)
              );
              if (matched.length > 0) {
                loadedBooks = matched;
                break outer;
              }
            }
          }
        }
      }

      if (loadedBooks.length === 0 && isSelf && ownBooksFromContext.length > 0) {
        loadedBooks = ownBooksFromContext;
      }

      setUserInfo(foundUser);
      setFetchedBooks(loadedBooks);
    } catch (err) {
      setError(err.message || 'Ошибка загрузки профиля');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, sessionId]);

  const booksToShow =
    isSelf && ownBooksFromContext.length > 0
      ? ownBooksFromContext
      : fetchedBooks;

  const statusOf = (book) => {
    if (book.is_taken) return { text: 'Отдана', cls: 'up-badge-given' };
    if (book.is_borrowed) return { text: 'Взята', cls: 'up-badge-taken' };
    return { text: 'На полке', cls: 'up-badge-shelf' };
  };

  const renderCover = (book) => {
    const src = book.cover || book.image || book.cover_url || book.img;
    if (src) {
      return <img src={src} alt={book.title} className="up-book-cover" />;
    }
    return (
      <div className="up-book-cover up-cover-placeholder">
        <BookOpen size={34} />
      </div>
    );
  };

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
          gap: 12px;
          margin-bottom: 18px;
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
        }
        .up-back-btn:hover {
          background: rgba(128,128,128,0.12);
        }
        .up-hero {
          border-radius: 20px;
          background: #ffffff;
          border: 1px solid rgba(128,128,128,0.15);
          box-shadow: 0 10px 30px rgba(0,0,0,0.08);
          padding: 24px;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 20px;
          margin-bottom: 24px;
        }
        body.dark-theme .up-hero,
        html.dark-theme .up-hero {
          background: #181c26;
          border-color: rgba(255,255,255,0.08);
          box-shadow: 0 10px 30px rgba(0,0,0,0.4);
        }
        .up-avatar {
          width: 96px;
          height: 96px;
          border-radius: 50%;
          background: linear-gradient(135deg, #6366f1, #8b5cf6);
          color: #fff;
          font-size: 36px;
          font-weight: 800;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
          box-shadow: 0 6px 18px rgba(0,0,0,0.18);
        }
        .up-avatar img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .up-main-info {
          flex: 1;
          min-width: 220px;
        }
        .up-name {
          margin: 0 0 8px;
          font-size: 26px;
          font-weight: 800;
        }
        .up-meta {
          display: flex;
          flex-wrap: wrap;
          gap: 14px;
          font-size: 14px;
          opacity: 0.85;
        }
        .up-meta-item {
          display: inline-flex;
          align-items: center;
          gap: 6px;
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
          background: #181c26;
          border-color: rgba(255,255,255,0.08);
          box-shadow: 0 8px 24px rgba(0,0,0,0.35);
        }
        .up-section-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 16px;
        }
        .up-section-title {
          margin: 0;
          font-size: 19px;
          font-weight: 700;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .up-books-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
          gap: 18px;
        }
        .up-book-card {
          border-radius: 16px;
          background: rgba(128,128,128,0.07);
          padding: 12px;
          border: 1px solid rgba(128,128,128,0.15);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        body.dark-theme .up-book-card,
        html.dark-theme .up-book-card {
          background: #222736;
          border-color: rgba(255, 255, 255, 0.08);
        }
        .up-book-cover {
          width: 100%;
          height: 210px;
          object-fit: cover;
          border-radius: 10px;
          background: rgba(128,128,128,0.15);
          display: block;
        }
        body.dark-theme .up-book-cover,
        html.dark-theme .up-book-cover {
          background: rgba(255, 255, 255, 0.06);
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
        }
        .up-book-author {
          margin: 0;
          font-size: 13px;
          opacity: 0.75;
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
        body.dark-theme .up-badge-shelf,
        html.dark-theme .up-badge-shelf {
          background: rgba(52, 211, 153, 0.16);
          color: #34d399;
        }
        .up-badge-given {
          background: rgba(245,158,11,0.18);
          color: #d97706;
        }
        body.dark-theme .up-badge-given,
        html.dark-theme .up-badge-given {
          background: rgba(251, 191, 36, 0.16);
          color: #fbbf24;
        }
        .up-badge-taken {
          background: rgba(99,102,241,0.18);
          color: #6366f1;
        }
        body.dark-theme .up-badge-taken,
        html.dark-theme .up-badge-taken {
          background: rgba(129, 140, 248, 0.18);
          color: #818cf8;
        }
        .up-empty {
          text-align: center;
          padding: 36px 16px;
          opacity: 0.75;
        }
      `}</style>

      <div className="up-topbar">
        <button
          type="button"
          className="up-back-btn"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft size={18} /> Назад
        </button>

        <button
          type="button"
          className="up-back-btn"
          onClick={loadProfile}
          disabled={loading}
        >
          <RefreshCw size={16} /> {loading ? 'Загрузка...' : 'Обновить'}
        </button>
      </div>

      <div className="up-hero">
        <div className="up-avatar">
          {userInfo?.avatar ? (
            <img src={userInfo.avatar} alt={getDisplayName(userInfo)} />
          ) : (
            getInitial(userInfo)
          )}
        </div>

        <div className="up-main-info">
          <h1 className="up-name">{getDisplayName(userInfo)}</h1>
          <div className="up-meta">
            <span className="up-meta-item">{getHandle(userInfo)}</span>

            {userInfo?.email && (
              <span className="up-meta-item">
                <Mail size={15} />
                {userInfo.email}
              </span>
            )}

            <span className="up-meta-item">
              <UserIcon size={15} />
              ID: {getUserId(userInfo) ?? id}
            </span>
          </div>
        </div>
      </div>

      <div className="up-section">
        <div className="up-section-header">
          <h2 className="up-section-title">
            <Library size={20} />
            Книги пользователя
            <span style={{ fontSize: '13px', fontWeight: 600, opacity: 0.65 }}>
              ({booksToShow.length})
            </span>
          </h2>
        </div>

        {loading && booksToShow.length === 0 && (
          <div className="up-empty">
            <p>Загружаем профиль и книги...</p>
          </div>
        )}

        {!loading && error && (
          <div className="up-empty" style={{ color: '#ef4444' }}>
            <p>{error}</p>
          </div>
        )}

        {!loading && !error && booksToShow.length === 0 && (
          <div className="up-empty">
            <p style={{ margin: 0 }}>У этого пользователя пока нет книг.</p>
          </div>
        )}

        {booksToShow.length > 0 && (
          <div className="up-books-grid">
            {booksToShow.map((book) => {
              const st = statusOf(book);
              return (
                <div key={book.id} className="up-book-card">
                  {renderCover(book)}
                  <h3 className="up-book-title">
                    {book.title || book.name || 'Без названия'}
                  </h3>
                  {book.author && (
                    <p className="up-book-author">{book.author}</p>
                  )}
                  <span className={`up-badge ${st.cls}`}>{st.text}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}