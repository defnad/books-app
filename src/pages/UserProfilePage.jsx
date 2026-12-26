import React, { useState, useEffect, useMemo, useCallback } from 'react';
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

const API_BASE = import.meta.env.DEV
  ? '/api'
  : 'https://books-solaris.sherstde.ru/api';

const getHandle = (user) => {
  const raw = String(
    user?.username || user?.login || user?.name || user?.user_name || ''
  ).trim();
  if (!raw) return '@unknown';
  return raw.startsWith('@') ? raw : `@${raw}`;
};

const getDisplayName = (user) =>
  user?.name ||
  user?.user_name ||
  user?.username ||
  user?.login ||
  'Пользователь';

const getInitial = (user) => {
  const raw = String(getDisplayName(user) || user?.email || '?')
    .trim()
    .replace(/^@+/, '');
  return raw ? raw.charAt(0).toUpperCase() : '?';
};

const getUserId = (u) => u?.id ?? u?.user_id ?? u?.userId;

const formatDate = (iso) => {
  if (!iso) return '';
  const parts = String(iso).split('-');
  if (parts.length === 3) return `${parts[2]}.${parts[1]}.${parts[0]}`;
  return iso;
};

const readLocalBooks = (uid) => {
  if (!uid && uid !== 0) return [];
  try {
    const raw = localStorage.getItem(`books_${uid}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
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

  const targetId = id || currentUserId;
  const isSelf = !id || String(targetId) === String(currentUserId);

  const [userInfo, setUserInfo] = useState(location.state?.user || null);
  const [localBooks, setLocalBooks] = useState(() => readLocalBooks(targetId));
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('all');

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setLocalBooks(readLocalBooks(targetId));

    const headers = sessionId ? { SessionID: sessionId } : {};

    try {
      let foundUser = location.state?.user || null;

      if (!foundUser) {
        if (isSelf) {
          foundUser = {
            id: currentUserId,
            name: cookies.userName || localStorage.getItem('profileName') || '',
            username:
              cookies.userUsername ||
              localStorage.getItem('profileUsername') ||
              '',
            email:
              cookies.userEmail ||
              localStorage.getItem('profileEmail') ||
              '',
            avatar: localStorage.getItem('profileAvatar') || '',
          };
        }

        try {
          const res = await fetch(`${API_BASE}/users`, { headers });
          if (res.ok) {
            const data = await res.json();
            const list = extractList(data);
            const match =
              list.find((u) => String(getUserId(u)) === String(targetId)) ||
              null;
            if (match) {
              foundUser = { ...(foundUser || {}), ...match };
            }
          }
        } catch {
          // ignore
        }
      }

      setUserInfo(foundUser);
    } finally {
      setLoading(false);
    }
  }, [
    targetId,
    isSelf,
    currentUserId,
    sessionId,
    location.state,
    cookies.userName,
    cookies.userUsername,
    cookies.userEmail,
  ]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    const refreshLocal = () => setLocalBooks(readLocalBooks(targetId));

    const handleBooksUpdated = (e) => {
      if (
        e?.detail?.userId != null &&
        String(e.detail.userId) !== String(targetId)
      ) {
        return;
      }
      refreshLocal();
    };

    window.addEventListener('focus', refreshLocal);
    window.addEventListener('storage', refreshLocal);
    window.addEventListener('books-updated', handleBooksUpdated);

    return () => {
      window.removeEventListener('focus', refreshLocal);
      window.removeEventListener('storage', refreshLocal);
      window.removeEventListener('books-updated', handleBooksUpdated);
    };
  }, [targetId]);

  const sourceBooks = useMemo(() => {
    if (isSelf) {
      const fromCtx = Array.isArray(ownBooksFromContext)
        ? ownBooksFromContext
        : [];
      return fromCtx.length > 0 ? fromCtx : localBooks;
    }
    return localBooks;
  }, [isSelf, ownBooksFromContext, localBooks]);

  const shelfCount = useMemo(
    () => sourceBooks.filter((b) => !b.is_taken && !b.is_borrowed).length,
    [sourceBooks]
  );
  const givenCount = useMemo(
    () => sourceBooks.filter((b) => Boolean(b.is_taken)).length,
    [sourceBooks]
  );
  const borrowedCount = useMemo(
    () => sourceBooks.filter((b) => Boolean(b.is_borrowed)).length,
    [sourceBooks]
  );

  const filteredBooks = useMemo(() => {
    return sourceBooks.filter((book) => {
      if (activeFilter === 'shelf') return !book.is_taken && !book.is_borrowed;
      if (activeFilter === 'given') return Boolean(book.is_taken);
      if (activeFilter === 'borrowed') return Boolean(book.is_borrowed);
      return true;
    });
  }, [sourceBooks, activeFilter]);

  const statusOf = (book) => {
    if (book.is_taken) return { text: 'Отдана', cls: 'up-badge-given' };
    if (book.is_borrowed) return { text: 'Взята', cls: 'up-badge-taken' };
    return { text: 'На полке', cls: 'up-badge-shelf' };
  };

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: '20px 16px 48px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginBottom: 18,
        }}
      >
        <button
          type="button"
          onClick={() => navigate(-1)}
          style={{
            padding: '9px 16px',
            borderRadius: 10,
            border: '1px solid #ccc',
            background: 'transparent',
            cursor: 'pointer',
          }}
        >
          <ArrowLeft
            size={18}
            style={{ verticalAlign: 'middle', marginRight: 6 }}
          />{' '}
          Назад
        </button>
        <button
          type="button"
          onClick={loadProfile}
          disabled={loading}
          style={{
            padding: '9px 16px',
            borderRadius: 10,
            border: '1px solid #ccc',
            background: 'transparent',
            cursor: 'pointer',
          }}
        >
          <RefreshCw
            size={16}
            style={{ verticalAlign: 'middle', marginRight: 6 }}
          />{' '}
          {loading ? 'Загрузка...' : 'Обновить'}
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          gap: 20,
          alignItems: 'center',
          padding: 24,
          borderRadius: 20,
          background: 'var(--bg-card, #fff)',
          border: '1px solid rgba(128,128,128,0.2)',
          marginBottom: 18,
        }}
      >
        <div
          style={{
            width: 96,
            height: 96,
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
            color: '#fff',
            fontSize: 36,
            fontWeight: 800,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          {userInfo?.avatar ? (
            <img
              src={userInfo.avatar}
              alt="avatar"
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            getInitial(userInfo)
          )}
        </div>
        <div style={{ flex: 1 }}>
          <h1 style={{ margin: '0 0 8px', fontSize: 26, fontWeight: 800 }}>
            {getDisplayName(userInfo)}
          </h1>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 14,
              fontSize: 14,
              opacity: 0.85,
            }}
          >
            <span>{getHandle(userInfo)}</span>
            {userInfo?.email && (
              <span>
                <Mail size={15} style={{ verticalAlign: 'middle' }} />{' '}
                {userInfo.email}
              </span>
            )}
            <span>
              <UserIcon size={15} style={{ verticalAlign: 'middle' }} /> ID:{' '}
              {getUserId(userInfo) ?? targetId}
            </span>
          </div>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: 12,
          marginBottom: 18,
        }}
      >
        {[
          { label: 'Всего книг', value: sourceBooks.length },
          { label: 'На полке', value: shelfCount },
          { label: 'Отдано', value: givenCount },
          { label: 'Взято', value: borrowedCount },
        ].map((s) => (
          <div
            key={s.label}
            style={{
              padding: '14px 16px',
              borderRadius: 16,
              background: 'var(--bg-card, #fff)',
              border: '1px solid rgba(128,128,128,0.2)',
            }}
          >
            <div style={{ fontSize: 24, fontWeight: 800 }}>{s.value}</div>
            <div style={{ fontSize: 13, opacity: 0.75 }}>{s.label}</div>
          </div>
        ))}
      </div>

      <div
        style={{
          padding: 24,
          borderRadius: 20,
          background: 'var(--bg-card, #fff)',
          border: '1px solid rgba(128,128,128,0.2)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 16,
          }}
        >
          <h2
            style={{
              margin: 0,
              fontSize: 19,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Library size={20} /> Книги пользователя ({filteredBooks.length})
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {[
              { key: 'all', label: `Все (${sourceBooks.length})` },
              { key: 'shelf', label: `На полке (${shelfCount})` },
              { key: 'given', label: `Отдано (${givenCount})` },
              { key: 'borrowed', label: `Взято (${borrowedCount})` },
            ].map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setActiveFilter(f.key)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 999,
                  border: '1px solid rgba(128,128,128,0.25)',
                  background:
                    activeFilter === f.key ? '#6366f1' : 'transparent',
                  color: activeFilter === f.key ? '#fff' : 'inherit',
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 13,
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {loading && sourceBooks.length === 0 ? (
          <p style={{ textAlign: 'center', padding: 36, opacity: 0.75 }}>
            Загружаем профиль и книги...
          </p>
        ) : filteredBooks.length === 0 ? (
          <p style={{ textAlign: 'center', padding: 36, opacity: 0.75 }}>
            {sourceBooks.length === 0
              ? 'У этого пользователя пока нет книг.'
              : 'В этой категории нет книг.'}
          </p>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
              gap: 18,
            }}
          >
            {filteredBooks.map((book) => {
              const st = statusOf(book);
              const cover = book.cover || book.image;
              const recipient =
                book.given_to_username ||
                book.given_to_name ||
                book.given_to_email ||
                '';
              const giver =
                book.borrowed_from_username || book.borrowed_from_name || '';

              return (
                <div
                  key={book.id}
                  style={{
                    padding: 12,
                    borderRadius: 16,
                    background: 'rgba(128,128,128,0.07)',
                    border: '1px solid rgba(128,128,128,0.15)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  {cover ? (
                    <img
                      src={cover}
                      alt={book.title}
                      style={{
                        width: '100%',
                        height: 210,
                        objectFit: 'cover',
                        borderRadius: 10,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: '100%',
                        height: 210,
                        borderRadius: 10,
                        background: 'rgba(128,128,128,0.15)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <BookOpen size={34} />
                    </div>
                  )}

                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
                    {book.title || 'Без названия'}
                  </h3>

                  {book.author && (
                    <p style={{ margin: 0, fontSize: 13, opacity: 0.75 }}>
                      {book.author}
                    </p>
                  )}

                  {book.is_taken && recipient && (
                    <p style={{ margin: 0, fontSize: 12, opacity: 0.9 }}>
                      Кому: {recipient}
                    </p>
                  )}

                  {book.is_borrowed && giver && (
                    <p style={{ margin: 0, fontSize: 12, opacity: 0.9 }}>
                      От: {giver}
                    </p>
                  )}

                  {(book.is_taken || book.is_borrowed) && book.return_date && (
                    <p style={{ margin: 0, fontSize: 12, opacity: 0.9 }}>
                      До: {formatDate(book.return_date)}
                    </p>
                  )}

                  <span
                    style={{
                      alignSelf: 'flex-start',
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '3px 9px',
                      borderRadius: 999,
                      background: book.is_taken
                        ? 'rgba(245,158,11,0.18)'
                        : book.is_borrowed
                        ? 'rgba(99,102,241,0.18)'
                        : 'rgba(34,197,94,0.16)',
                      color: book.is_taken
                        ? '#d97706'
                        : book.is_borrowed
                        ? '#6366f1'
                        : '#16a34a',
                    }}
                  >
                    {st.text}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}