import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import { useCookies } from 'react-cookie';
import {
  ArrowLeft,
  BookOpen,
  User as UserIcon,
  Mail,
  Library,
  RefreshCw,
  Plus,
  Camera,
} from 'lucide-react';
import { useUser, extractAvatar, sanitizeAvatar } from '../context/UserContext';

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

const getUserAvatar = (u) => extractAvatar(u);

const getUserId = (u) => u?.id ?? u?.user_id ?? u?.userId;

const formatDate = (iso) => {
  if (!iso) return '';
  const parts = String(iso).split('-');
  if (parts.length === 3) return `${parts[2]}.${parts[1]}.${parts[0]}`;
  return iso;
};

const extractUsers = (data) => {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.users)) return data.users;
  if (data && Array.isArray(data.results)) return data.results;
  return [];
};

const isOwnedBy = (book, uid) =>
  String(book?.owner_id ?? book?.user_id ?? '') === String(uid);

const isGivenBy = (book, uid) =>
  Boolean(book?.is_taken) && isOwnedBy(book, uid);

const isGivenTo = (book, uid) =>
  Boolean(book?.is_borrowed) && !isOwnedBy(book, uid);

const isShelfBook = (book) => !book?.is_taken && !book?.is_borrowed;

const extractRecipientLabel = (book) => {
  const parts = [];
  if (book?.given_to_username) parts.push(book.given_to_username);
  if (book?.given_to_name && book.given_to_name !== book.given_to_username) {
    parts.push(book.given_to_name);
  }
  if (book?.given_to_email) parts.push(`(${book.given_to_email})`);
  return parts.join(' ');
};

const MiniAvatar = ({ src, size = 16 }) => {
  if (!src) return null;
  return (
    <img
      src={src}
      alt=""
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        objectFit: 'cover',
        display: 'inline-block',
        verticalAlign: 'middle',
        marginRight: 5,
        flexShrink: 0,
      }}
    />
  );
};

const fileToResizedDataUrl = (file, maxSize = 160, quality = 0.72) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          const ratio = Math.min(maxSize / width, maxSize / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

export function UserProfilePage({
  books: ownBooksFromContext = [],
  onAddBook,
}) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [cookies] = useCookies([
    'sessionId',
    'userId',
    'userEmail',
    'userName',
    'userUsername',
  ]);
  const sessionId = cookies.sessionId;
  const currentUserId = cookies.userId;

  const { user: currentUser, updateUser } = useUser();

  const targetId = id || currentUserId;

  const [userInfo, setUserInfo] = useState(location.state?.user || null);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('all');
  const [avatarUploading, setAvatarUploading] = useState(false);

  const fileInputRef = useRef(null);

  const headers = sessionId ? { SessionID: sessionId } : {};

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const [booksRes, sharesRes, usersRes] = await Promise.all([
        fetch(`${API_BASE}/books`, { headers }),
        fetch(`${API_BASE}/shares`, { headers }),
        fetch(`${API_BASE}/users`, { headers }),
      ]);

      const booksData = booksRes.ok ? await booksRes.json() : { books: [] };
      const sharesData = sharesRes.ok ? await sharesRes.json() : { shares: [] };
      const usersData = usersRes.ok ? await usersRes.json() : { users: [] };

      const allBooks = Array.isArray(booksData)
        ? booksData
        : booksData.books || booksData.book || [];
      const allShares = Array.isArray(sharesData)
        ? sharesData
        : sharesData.shares || sharesData.share || [];
      const allUsers = extractUsers(usersData);

      try {
        localStorage.setItem('usersCache', JSON.stringify(allUsers));
      } catch {
        // ignore
      }

      const userMap = {};
      allUsers.forEach((u) => {
        userMap[u.id ?? u.user_id ?? u.userId] = u;
      });

      const foundUser =
        allUsers.find(
          (u) => String(u.id ?? u.user_id ?? u.userId) === String(targetId)
        ) || null;

      setUserInfo((prev) => ({
        ...(prev || {}),
        ...(foundUser || {}),
      }));

      if (foundUser) {
        const av = extractAvatar(foundUser);
        const myEmail = String(cookies.userEmail || currentUser?.email || '')
          .trim()
          .toLowerCase();
        const foundEmail = String(foundUser.email || '')
          .trim()
          .toLowerCase();
        const isMe =
          String(foundUser.id ?? foundUser.user_id ?? foundUser.userId) ===
            String(currentUserId) ||
          (myEmail && foundEmail && myEmail === foundEmail);

        if (isMe && av && av !== (currentUser?.avatar || '')) {
          updateUser({ avatar: av, avatar_url: av });
          try {
            localStorage.setItem('profileAvatar', av);
          } catch {
            // ignore
          }
        }
      }

      const bookMap = {};
      allBooks.forEach((b) => {
        const cover =
          b.cover || b.image || b.cover_url || b.image_url || '';
        bookMap[b.id] = {
          ...b,
          cover,
          language: b.language || '',
          genre: b.genre || '',
          description: b.description || '',
          pages: b.pages || '',
          year: b.year || b.release_year || '',
        };
      });

      allShares.forEach((share) => {
        const book = bookMap[share.book_id];
        if (!book) return;

        if (Number(share.giver_id) === Number(targetId)) {
          book.is_taken = true;
          book.given_to_id = share.taker_id;
          const taker = userMap[share.taker_id];
          book.given_to_username = taker
            ? `@${taker.username || taker.name}`
            : `@user${share.taker_id}`;
          book.given_to_name = taker ? taker.name : '';
          book.given_to_email = taker ? taker.email : '';
          book.given_to_avatar = getUserAvatar(taker);
          book.return_date = share.final_date || '';
          book.share_id = share.id;
        }

        if (Number(share.taker_id) === Number(targetId)) {
          book.is_borrowed = true;
          book.borrowed_from_id = share.giver_id;
          const giver = userMap[share.giver_id];
          book.borrowed_from_username = giver
            ? `@${giver.username || giver.name}`
            : `@user${share.giver_id}`;
          book.borrowed_from_name = giver ? giver.name : '';
          book.borrowed_from_avatar = getUserAvatar(giver);
          book.return_date = share.final_date || '';
          book.share_id = share.id;
        }
      });

      const visible = Object.values(bookMap).filter(
        (b) =>
          Number(b.owner_id ?? b.user_id) === Number(targetId) ||
          b.is_borrowed
      );

      setBooks(visible);
    } catch (e) {
      console.error('Ошибка загрузки профиля:', e);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetId, sessionId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    const onFocus = () => loadProfile();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadProfile]);

  // === Гибкое определение «свой профиль» ===
  const isSelf = useMemo(() => {
    if (!id) return true;

    const tId = String(targetId);
    if (String(currentUserId) === tId) return true;
    if (currentUser?.id != null && String(currentUser.id) === tId) return true;

    const myEmail = String(cookies.userEmail || currentUser?.email || '')
      .trim()
      .toLowerCase();
    const infoEmail = String(userInfo?.email || '')
      .trim()
      .toLowerCase();
    if (myEmail && infoEmail && myEmail === infoEmail) return true;

    const myUsername = String(
      cookies.userUsername || currentUser?.username || ''
    )
      .trim()
      .toLowerCase()
      .replace(/^@+/, '');
    const infoUsername = String(userInfo?.username || '')
      .trim()
      .toLowerCase()
      .replace(/^@+/, '');
    if (myUsername && infoUsername && myUsername === infoUsername) return true;

    const myName = String(cookies.userName || currentUser?.name || '')
      .trim()
      .toLowerCase();
    const infoName = String(userInfo?.name || '')
      .trim()
      .toLowerCase();
    if (myName && infoName && myName === infoName) return true;

    return false;
  }, [id, targetId, currentUserId, currentUser, cookies, userInfo]);

  const sourceBooks = useMemo(() => {
    const base =
      isSelf &&
      Array.isArray(ownBooksFromContext) &&
      ownBooksFromContext.length > 0
        ? ownBooksFromContext
        : books;

    return base.filter((b) => {
      if (!b) return false;
      const owned =
        String(b.owner_id ?? b.user_id ?? '') === String(targetId);
      const givenTo = String(b.given_to_id ?? '') === String(targetId);
      return owned || givenTo || isGivenTo(b, targetId);
    });
  }, [isSelf, ownBooksFromContext, books, targetId]);

  const shelfBooks = useMemo(
    () => sourceBooks.filter((b) => isShelfBook(b)),
    [sourceBooks]
  );
  const givenBooks = useMemo(
    () => sourceBooks.filter((b) => isGivenBy(b, targetId)),
    [sourceBooks, targetId]
  );
  const borrowedBooks = useMemo(
    () => sourceBooks.filter((b) => isGivenTo(b, targetId)),
    [sourceBooks, targetId]
  );

  const filteredBooks = useMemo(() => {
    switch (activeFilter) {
      case 'shelf':
        return shelfBooks;
      case 'given':
        return givenBooks;
      case 'borrowed':
        return borrowedBooks;
      default:
        return sourceBooks;
    }
  }, [activeFilter, sourceBooks, shelfBooks, givenBooks, borrowedBooks]);

  const statusOf = (book) => {
    if (isGivenTo(book, targetId)) return { text: 'Взята', cls: 'borrowed' };
    if (isGivenBy(book, targetId)) return { text: 'Отдана', cls: 'given' };
    return { text: 'На полке', cls: 'shelf' };
  };

  const badgeStyle = (cls) => {
    if (cls === 'given') {
      return { background: 'rgba(245,158,11,0.18)', color: '#d97706' };
    }
    if (cls === 'borrowed') {
      return { background: 'rgba(99,102,241,0.18)', color: '#6366f1' };
    }
    return { background: 'rgba(34,197,94,0.16)', color: '#16a34a' };
  };

  const profileAvatar = sanitizeAvatar(
    getUserAvatar(userInfo) ||
      (isSelf
        ? currentUser?.avatar ||
          currentUser?.avatar_url ||
          localStorage.getItem('profileAvatar') ||
          ''
        : '')
  );

  const handleAvatarClick = () => {
    if (!isSelf) return;
    fileInputRef.current?.click();
  };

  const persistAvatarOnServer = async (dataUrl, file) => {
    if (!currentUserId) return dataUrl;

    const fullPayload = {
      name: userInfo?.name || currentUser?.name || cookies.userName || '',
      email: userInfo?.email || currentUser?.email || cookies.userEmail || '',
      username:
        userInfo?.username ||
        currentUser?.username ||
        cookies.userUsername ||
        '',
      avatar_url: dataUrl,
      avatar: dataUrl,
    };

    const candidates = [
      { url: `${API_BASE}/user/${currentUserId}`, method: 'PATCH' },
      { url: `${API_BASE}/user/${currentUserId}`, method: 'PUT' },
      { url: `${API_BASE}/user/${currentUserId}`, method: 'POST' },
      { url: `${API_BASE}/users/${currentUserId}`, method: 'PATCH' },
      { url: `${API_BASE}/users/${currentUserId}`, method: 'PUT' },
    ];

    for (const { url, method } of candidates) {
      try {
        const response = await fetch(url, {
          method,
          headers: {
            'Content-Type': 'application/json',
            ...(sessionId ? { SessionID: sessionId } : {}),
          },
          body: JSON.stringify(fullPayload),
        });
        if (response.ok) {
          const data = await response.json().catch(() => null);
          return extractAvatar(data) || extractAvatar(data?.user) || dataUrl;
        }
        if (response.status === 404 || response.status === 405) continue;
        if (response.status === 400) break;
      } catch {
        // try next
      }
    }

    if (file) {
      const fd = new FormData();
      fd.append('avatar', file);
      fd.append('file', file);
      fd.append('name', fullPayload.name);
      fd.append('email', fullPayload.email);
      fd.append('username', fullPayload.username);
      fd.append('avatar_url', dataUrl);

      const formCandidates = [
        { url: `${API_BASE}/user/${currentUserId}`, method: 'POST' },
        { url: `${API_BASE}/user/${currentUserId}`, method: 'PATCH' },
        { url: `${API_BASE}/user/${currentUserId}/avatar`, method: 'POST' },
        { url: `${API_BASE}/users/${currentUserId}`, method: 'POST' },
      ];

      for (const { url, method } of formCandidates) {
        try {
          const response = await fetch(url, {
            method,
            headers: sessionId ? { SessionID: sessionId } : {},
            body: fd,
          });
          if (response.ok) {
            const data = await response.json().catch(() => null);
            return extractAvatar(data) || extractAvatar(data?.user) || dataUrl;
          }
        } catch {
          // try next
        }
      }
    }

    return dataUrl;
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !isSelf) return;

    setAvatarUploading(true);
    try {
      const dataUrl = await fileToResizedDataUrl(file);

      setUserInfo((prev) => ({
        ...(prev || {}),
        avatar: dataUrl,
        avatar_url: dataUrl,
      }));
      try {
        localStorage.setItem('profileAvatar', dataUrl);
      } catch {
        // ignore
      }
      updateUser({ avatar: dataUrl, avatar_url: dataUrl });

      try {
        const raw = localStorage.getItem('usersCache');
        const list = raw ? JSON.parse(raw) : [];
        if (Array.isArray(list)) {
          const next = list.map((u) =>
            String(u.id ?? u.user_id ?? u.userId) === String(currentUserId)
              ? { ...u, avatar_url: dataUrl, avatar: dataUrl }
              : u
          );
          localStorage.setItem('usersCache', JSON.stringify(next));
        }
      } catch {
        // ignore
      }

      const saved = await persistAvatarOnServer(dataUrl, file);

      setUserInfo((prev) => ({
        ...(prev || {}),
        avatar: saved,
        avatar_url: saved,
      }));
      try {
        localStorage.setItem('profileAvatar', saved);
      } catch {
        // ignore
      }
      updateUser({ avatar: saved, avatar_url: saved });
      window.dispatchEvent(new Event('user-updated'));
    } catch (err) {
      console.error('Не удалось обработать аватар:', err);
    } finally {
      setAvatarUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div
      style={{ maxWidth: 1100, margin: '0 auto', padding: '20px 16px 48px' }}
    >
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
          onClick={handleAvatarClick}
          title={isSelf ? 'Изменить фото профиля' : getDisplayName(userInfo)}
          style={{
            position: 'relative',
            width: 96,
            height: 96,
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #7c3aed, #a855f7)',
            color: '#fff',
            fontSize: 36,
            fontWeight: 800,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            flexShrink: 0,
            cursor: isSelf ? 'pointer' : 'default',
          }}
        >
          {profileAvatar ? (
            <img
              src={profileAvatar}
              alt="avatar"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
              }}
            />
          ) : (
            getInitial(userInfo)
          )}

          {isSelf && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(180deg, rgba(0,0,0,0.0) 40%, rgba(0,0,0,0.55) 100%)',
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'center',
                paddingBottom: 8,
                opacity: avatarUploading ? 0.5 : 1,
                transition: 'opacity 0.15s',
              }}
            >
              <Camera size={18} color="#fff" />
            </div>
          )}
        </div>

        {isSelf && (
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            style={{ display: 'none' }}
          />
        )}

        <div style={{ flex: 1, minWidth: 0 }}>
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

          {isSelf && (
            <button
              type="button"
              onClick={handleAvatarClick}
              disabled={avatarUploading}
              style={{
                marginTop: 10,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 12px',
                borderRadius: 8,
                border: '1px solid rgba(128,128,128,0.3)',
                background: 'transparent',
                color: 'inherit',
                fontWeight: 600,
                fontSize: 13,
                cursor: avatarUploading ? 'wait' : 'pointer',
              }}
            >
              <Camera size={14} />{' '}
              {avatarUploading ? 'Загрузка...' : 'Изменить фото'}
            </button>
          )}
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
          { label: 'На полке', value: shelfBooks.length },
          { label: 'Отдано', value: givenBooks.length },
          { label: 'Взято', value: borrowedBooks.length },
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
              { key: 'shelf', label: `На полке (${shelfBooks.length})` },
              { key: 'given', label: `Отдано (${givenBooks.length})` },
              { key: 'borrowed', label: `Взято (${borrowedBooks.length})` },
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
                    activeFilter === f.key ? '#7c3aed' : 'transparent',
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
              const cover =
                book.cover ||
                book.image ||
                book.cover_url ||
                book.image_url ||
                '';
              const recipient = extractRecipientLabel(book);
              const owner =
                book.borrowed_from_username ||
                book.borrowed_from_name ||
                (book.owner_id != null ? `@user${book.owner_id}` : '');
              const showOwner = st.cls === 'borrowed' && owner;

              const ownerId = book.owner_id ?? book.user_id;
              const isMine = String(ownerId ?? '') === String(currentUserId);
              const isBorrowedByMe = Boolean(book.is_borrowed);

              // Кнопка «В мои книги» только у чужих книг, которые я ещё не взял
              const canCopy = !isMine && !isBorrowedByMe && Boolean(onAddBook);

              const handleCopyBook = async (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!onAddBook) return;
                await onAddBook({
                  title: book.title || '',
                  author: book.author || '',
                  year: book.release_year || book.year || '',
                  cover,
                  language: book.language || '',
                  genre: book.genre || '',
                  pages: book.pages || '',
                  description: book.description || '',
                });
              };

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
                  <Link
                    to={`/book/${book.id}`}
                    style={{
                      display: 'block',
                      textDecoration: 'none',
                      color: 'inherit',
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
                          display: 'block',
                        }}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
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
                  </Link>

                  <Link
                    to={`/book/${book.id}`}
                    style={{
                      textDecoration: 'none',
                      color: 'inherit',
                    }}
                  >
                    <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
                      {book.title || 'Без названия'}
                    </h3>
                  </Link>

                  {book.author && (
                    <p style={{ margin: 0, fontSize: 13, opacity: 0.75 }}>
                      {book.author}
                    </p>
                  )}

                  {book.genre || book.language ? (
                    <p style={{ margin: 0, fontSize: 12, opacity: 0.75 }}>
                      {[book.genre, book.language].filter(Boolean).join(' · ')}
                    </p>
                  ) : null}

                  {st.cls === 'given' && recipient && (
                    <p style={{ margin: 0, fontSize: 12, opacity: 0.9 }}>
                      Кому:{' '}
                      <MiniAvatar src={book.given_to_avatar} size={16} />
                      {recipient}
                    </p>
                  )}

                  {showOwner && (
                    <p style={{ margin: 0, fontSize: 12, opacity: 0.9 }}>
                      От:{' '}
                      <MiniAvatar src={book.borrowed_from_avatar} size={16} />
                      {owner}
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
                      ...badgeStyle(st.cls),
                    }}
                  >
                    {st.text}
                  </span>

                  {canCopy && (
                    <button
                      type="button"
                      onClick={handleCopyBook}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        padding: '7px 10px',
                        borderRadius: 8,
                        border: 'none',
                        background:
                          'linear-gradient(135deg, #7c3aed, #a855f7)',
                        color: '#fff',
                        fontWeight: 600,
                        fontSize: 12,
                        cursor: 'pointer',
                        marginTop: 4,
                      }}
                    >
                      <Plus size={14} /> В мои книги
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}