import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useCookies } from 'react-cookie';
import {
  MoreVertical,
  Edit,
  Trash2,
  Plus,
  Search,
  BookOpen,
  Send,
  Check,
  X,
} from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import { extractAvatar } from '../../context/UserContext';
import {
  fetchBookRequests,
  createBookRequestApi,
  respondBookRequestApi,
} from '../../context/useBooks';
import { BookPickerModal } from './BookPickerModal';
import { DeleteConfirmModal } from './DeleteConfirmModal';
import { GiveBookModal } from './GiveBookModal';
import './CatalogPage.css';

const API_URL = import.meta.env.DEV
  ? '/api'
  : 'https://books-solaris.sherstde.ru/api';

const getTodayStr = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const formatDate = (iso) => {
  if (!iso) return '';
  const parts = String(iso).split('-');
  if (parts.length === 3) return `${parts[2]}.${parts[1]}.${parts[0]}`;
  return iso;
};

const getUserId = (u) => u?.id ?? u?.user_id ?? u?.userId;

const getUserHandle = (u) => {
  const raw = String(
    u?.username || u?.login || u?.name || u?.user_name || ''
  ).trim();
  if (!raw) return '';
  return raw.startsWith('@') ? raw : `@${raw}`;
};

const getUserAvatar = (u) => extractAvatar(u);

const normalizeList = (
  data,
  keys = ['books', 'book', 'users', 'shares', 'results', 'items', 'requests']
) => {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  for (const k of keys) {
    if (Array.isArray(data[k])) return data[k];
  }
  return [];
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

const getRequestRequesterId = (r) =>
  r.requester_id ?? r.requesterId ?? r.user_id ?? r.userId ?? null;

const getRequestOwnerId = (r) =>
  r.owner_id ?? r.ownerId ?? r.giver_id ?? null;

const getRequestBookId = (r) => r.book_id ?? r.bookId ?? null;

const getRequestReturnDate = (r) =>
  r.final_date ?? r.return_date ?? r.returnDate ?? '';

const getRequestStatus = (r) => String(r.status || 'pending').toLowerCase();

const getRequestBookTitle = (r) =>
  r.book_title ?? r.bookTitle ?? r.title ?? '';

const getRequestBookAuthor = (r) =>
  r.book_author ?? r.bookAuthor ?? r.author ?? '';

const getRequestBookCover = (r) =>
  r.book_cover ?? r.bookCover ?? r.cover ?? r.image ?? '';

export function CatalogPage({
  books = [],
  allBooks = [],
  allShares = [],
  onDeleteBook,
  onUpdateBook,
  searchQuery = '',
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const [cookies] = useCookies(['sessionId', 'userId']);
  const sessionId = cookies.sessionId;
  const currentUserId = cookies.userId;

  const [activeTab, setActiveTab] = useState('my');
  const [activeMenuId, setActiveMenuId] = useState(null);

  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState(null);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [bookToDelete, setBookToDelete] = useState(null);

  const [allUsers, setAllUsers] = useState([]);
  const [remoteBooks, setRemoteBooks] = useState([]);
  const [remoteShares, setRemoteShares] = useState([]);
  const [userQuery, setUserQuery] = useState('');
  const [usersLoading, setUsersLoading] = useState(false);

  const [giveModalOpen, setGiveModalOpen] = useState(false);
  const [giveLockBookId, setGiveLockBookId] = useState(null);

  // === Запросы ===
  const [requestsList, setRequestsList] = useState([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestModal, setRequestModal] = useState({ open: false, book: null });
  const [requestReturnDate, setRequestReturnDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().split('T')[0];
  });

  const loadRequests = async () => {
    if (!sessionId) return;
    setRequestsLoading(true);
    try {
      const list = await fetchBookRequests(sessionId);
      setRequestsList(Array.isArray(list) ? list : []);
    } catch (e) {
      console.error('Не удалось загрузить запросы:', e);
      setRequestsList([]);
    } finally {
      setRequestsLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  useEffect(() => {
    const onFocus = () => loadRequests();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  // Загрузка пользователей, книг и передач с бэка
  useEffect(() => {
    let cancelled = false;

    const loadData = async () => {
      setUsersLoading(true);
      try {
        const headers = sessionId ? { SessionID: sessionId } : {};

        const [usersRes, booksRes, sharesRes] = await Promise.all([
          fetch(`${API_URL}/users`, { headers }).catch(() => null),
          fetch(`${API_URL}/books`, { headers }).catch(() => null),
          fetch(`${API_URL}/shares`, { headers }).catch(() => null),
        ]);

        if (!cancelled) {
          if (usersRes && usersRes.ok) {
            const uData = await usersRes.json();
            const uList = normalizeList(uData, ['users', 'results', 'items']);
            setAllUsers(uList);
            try {
              localStorage.setItem('usersCache', JSON.stringify(uList));
            } catch {}
          }

          if (booksRes && booksRes.ok) {
            const bData = await booksRes.json();
            const bList = normalizeList(bData, [
              'books',
              'book',
              'items',
              'results',
            ]);
            setRemoteBooks(
              bList.map((b) => ({
                ...b,
                cover:
                  b.cover_url || b.cover || b.image || b.image_url || '',
              }))
            );
          }

          if (sharesRes && sharesRes.ok) {
            const sData = await sharesRes.json();
            const sList = normalizeList(sData, [
              'shares',
              'share',
              'items',
              'results',
            ]);
            setRemoteShares(sList);
          }
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setUsersLoading(false);
      }
    };

    loadData();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const mergedBooks = useMemo(() => {
    const map = new Map();
    (Array.isArray(allBooks) ? allBooks : []).forEach((b) => {
      if (b && b.id != null) {
        map.set(String(b.id), {
          ...b,
          cover: b.cover || b.cover_url || b.image || b.image_url || '',
        });
      }
    });
    (remoteBooks || []).forEach((b) => {
      if (b && b.id != null && !map.has(String(b.id))) {
        map.set(String(b.id), b);
      } else if (b && b.id != null) {
        const existing = map.get(String(b.id));
        map.set(String(b.id), {
          ...b,
          ...existing,
          cover: existing.cover || b.cover || b.cover_url || '',
          owner_id: existing.owner_id ?? b.owner_id ?? b.user_id,
        });
      }
    });
    return Array.from(map.values());
  }, [allBooks, remoteBooks]);

  const mergedShares = useMemo(() => {
    const list =
      Array.isArray(allShares) && allShares.length > 0
        ? allShares
        : remoteShares;
    return Array.isArray(list) ? list : [];
  }, [allShares, remoteShares]);

  const normalizedUserQuery = userQuery.trim().toLowerCase().replace(/^@/, '');

  const foundUsers = normalizedUserQuery
    ? allUsers.filter((u) => {
        const uname = String(u.username || u.login || u.name || '')
          .toLowerCase()
          .replace(/^@/, '');
        const realName = String(u.name || '').toLowerCase();
        const uemail = String(u.email || '').toLowerCase();
        return (
          uname.includes(normalizedUserQuery) ||
          realName.includes(normalizedUserQuery) ||
          uemail.includes(normalizedUserQuery)
        );
      })
    : [];

  const myRequests = useMemo(
    () =>
      requestsList.filter(
        (r) => String(getRequestRequesterId(r)) === String(currentUserId)
      ),
    [requestsList, currentUserId]
  );
  const incomingRequests = useMemo(
    () =>
      requestsList.filter(
        (r) => String(getRequestOwnerId(r)) === String(currentUserId)
      ),
    [requestsList, currentUserId]
  );

  const hasPendingRequestFor = (bookId) =>
    myRequests.some(
      (r) =>
        String(getRequestBookId(r)) === String(bookId) &&
        getRequestStatus(r) === 'pending'
    );

  const isOwnedByMe = (book) =>
    String(book?.owner_id ?? book?.user_id ?? '') === String(currentUserId);

  const isBookBusy = (book) => {
    if (book.is_taken || book.is_borrowed) return true;
    return mergedShares.some((s) => String(s.book_id) === String(book.id));
  };

  const foundBooks = normalizedUserQuery
    ? mergedBooks
        .filter((b) => {
          if (!b || !b.title) return false;
          const title = String(b.title || '').toLowerCase();
          const author = String(b.author || '').toLowerCase();
          const genre = String(b.genre || '').toLowerCase();
          const language = String(b.language || '').toLowerCase();
          return (
            title.includes(normalizedUserQuery) ||
            author.includes(normalizedUserQuery) ||
            genre.includes(normalizedUserQuery) ||
            language.includes(normalizedUserQuery)
          );
        })
        .slice(0, 20)
    : [];

  useEffect(() => {
    const handleOutsideClick = () => setActiveMenuId(null);
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (location.state?.activeTab) {
      setActiveTab(location.state.activeTab);
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  const isGivenByMe = (book) => isOwnedByMe(book) && Boolean(book?.is_taken);
  const isBorrowedByMe = (book) =>
    Boolean(book?.is_borrowed) && !isOwnedByMe(book);
  const isOnShelf = (book) => !book?.is_taken && !book?.is_borrowed;

  const shelfCount = books.filter(
    (b) => isOwnedByMe(b) && isOnShelf(b)
  ).length;
  const myCount = books.length;
  const givenCount = books.filter((b) => isGivenByMe(b)).length;
  const takenCount = books.filter((b) => isBorrowedByMe(b)).length;
  const requestsCount =
    myRequests.filter((r) => getRequestStatus(r) === 'pending').length +
    incomingRequests.filter((r) => getRequestStatus(r) === 'pending').length;

  const query = searchQuery.toLowerCase().trim();

  const filteredBooks = books.filter((book) => {
    if (activeTab === 'shelf' && !(isOwnedByMe(book) && isOnShelf(book)))
      return false;
    if (activeTab === 'given' && !isGivenByMe(book)) return false;
    if (activeTab === 'taken' && !isBorrowedByMe(book)) return false;

    if (query === '') return true;
    const title = book.title ? book.title.toLowerCase() : '';
    const author = book.author ? book.author.toLowerCase() : '';
    return title.includes(query) || author.includes(query);
  });

  const myBooksForPicker = books.filter((b) => isOwnedByMe(b) && !b.is_taken);

  const openPicker = (mode) => {
    setPickerMode(mode);
    setIsPickerOpen(true);
  };

  const handleSelectBook = (bookId, extraData = {}) => {
    const target = books.find((b) => String(b.id) === String(bookId));
    const realId = target ? target.id : bookId;

    if (pickerMode === 'given') {
      onUpdateBook(realId, { is_taken: true, is_borrowed: false, ...extraData });
    }
    if (pickerMode === 'taken') {
      onUpdateBook(realId, { is_taken: false, is_borrowed: true, ...extraData });
    }
    setIsPickerOpen(false);
  };

  const openGiveModal = (bookId = null) => {
    setGiveLockBookId(bookId ? String(bookId) : null);
    setGiveModalOpen(true);
  };

  const openRequestModal = (book) => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    setRequestReturnDate(d.toISOString().split('T')[0]);
    setRequestModal({ open: true, book });
  };

  const closeRequestModal = () => setRequestModal({ open: false, book: null });

  const submitBookRequest = async () => {
    const book = requestModal.book;
    if (!book) return;

    try {
      await createBookRequestApi(sessionId, book.id, requestReturnDate);
      closeRequestModal();
      await loadRequests();
      setActiveTab('requests');
    } catch (err) {
      alert(err.message || 'Не удалось отправить запрос');
    }
  };

  const handleAcceptRequest = async (req) => {
    try {
      await respondBookRequestApi(sessionId, req.id, 'approved');
      await loadRequests();
      window.dispatchEvent(new Event('books-updated'));
    } catch (err) {
      alert(err.message || 'Не удалось принять запрос');
    }
  };

  const handleDenyRequest = async (req) => {
    try {
      await respondBookRequestApi(sessionId, req.id, 'rejected');
      await loadRequests();
    } catch (err) {
      alert(err.message || 'Не удалось отклонить запрос');
    }
  };

  const handleConfirmDelete = () => {
    if (!bookToDelete) return;

    const book = bookToDelete;
    const owned = isOwnedByMe(book);
    const borrowed = isBorrowedByMe(book);
    const given = owned && Boolean(book.is_taken);

    const originalConfirm = window.confirm;
    window.confirm = () => true;

    if (borrowed || given) {
      onUpdateBook(book.id, {
        is_taken: false,
        is_borrowed: false,
        share_id: book.share_id,
      });
    } else if (owned && onDeleteBook) {
      onDeleteBook(book.id);
    }

    window.confirm = originalConfirm;
    setIsDeleteConfirmOpen(false);
    setBookToDelete(null);
  };

  const toggleMenu = (e, bookId) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveMenuId(activeMenuId === bookId ? null : bookId);
  };

  const handleEditClick = (e, bookId) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveMenuId(null);
    navigate(`/edit/${bookId}`);
  };

  const handleDeleteClick = (e, book) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveMenuId(null);
    setBookToDelete(book);
    setIsDeleteConfirmOpen(true);
  };

  const renderBookCard = (book) => {
    const owned = isOwnedByMe(book);
    const borrowed = isBorrowedByMe(book);
    const given = owned && Boolean(book.is_taken);

    const cover =
      book.cover || book.image || book.cover_url || book.image_url || '';

    const metaParts = [];
    if (book.genre) metaParts.push(book.genre);
    if (book.language) metaParts.push(book.language);
    const metaLine = metaParts.join(' · ');

    let statusText = t('catalog.statusMy', 'У меня');
    let statusClass = 'status-badge my-status';
    if (borrowed) {
      statusText = t('catalog.statusTaken', 'Взята');
      statusClass = 'status-badge taken-status';
    } else if (given) {
      statusText = t('catalog.statusGiven', 'Отдана');
      statusClass = 'status-badge given-status';
    }

    const recipientParts = [];
    if (book.given_to_username) recipientParts.push(book.given_to_username);
    if (book.given_to_name && book.given_to_name !== book.given_to_username) {
      recipientParts.push(book.given_to_name);
    }
    if (book.given_to_email) recipientParts.push(`(${book.given_to_email})`);
    const recipientLabel = recipientParts.join(' ');

    const ownerLabel =
      book.borrowed_from_username ||
      book.borrowed_from_name ||
      (book.owner_id != null ? `@user${book.owner_id}` : '');

    return (
      <Link to={`/book/${book.id}`} key={book.id} className="book-card-link">
        <div className="book-card">
          <div className="book-cover-wrapper">
            {cover ? (
              <img
                src={cover}
                alt={book.title}
                className="book-cover"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            ) : (
              <div
                className="book-cover"
                style={{
                  background: 'rgba(128,128,128,0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <BookOpen size={34} />
              </div>
            )}
          </div>

          <div className="book-info">
            <h3 className="book-title">{book.title}</h3>
            <p className="book-author">{book.author}</p>

            {metaLine && (
              <p
                className="book-recipient"
                style={{ fontSize: '12px', opacity: 0.75, margin: '2px 0' }}
              >
                {metaLine}
              </p>
            )}

            {given && recipientLabel && (
              <p
                className="book-recipient"
                style={{ fontSize: '12px', opacity: 0.85, margin: '4px 0' }}
              >
                {t('catalog.toWhom', 'Кому')}:{' '}
                <MiniAvatar src={book.given_to_avatar} size={16} />
                <strong>{recipientLabel}</strong>
              </p>
            )}

            {given && book.return_date && (
              <p
                className="book-recipient"
                style={{ fontSize: '12px', opacity: 0.85, margin: '2px 0' }}
              >
                {t('catalog.until', 'До')}:{' '}
                <strong>{formatDate(book.return_date)}</strong>
              </p>
            )}

            {borrowed && ownerLabel && (
              <p
                className="book-recipient"
                style={{ fontSize: '12px', opacity: 0.85, margin: '4px 0' }}
              >
                {t('catalog.fromWhom', 'От')}:{' '}
                <MiniAvatar src={book.borrowed_from_avatar} size={16} />
                <strong>{ownerLabel}</strong>
              </p>
            )}

            {borrowed && book.return_date && (
              <p
                className="book-recipient"
                style={{ fontSize: '12px', opacity: 0.85, margin: '2px 0' }}
              >
                {t('catalog.until', 'До')}:{' '}
                <strong>{formatDate(book.return_date)}</strong>
              </p>
            )}

            <div className="book-footer">
              <span className={statusClass}>{statusText}</span>
              {(owned || borrowed) && (
                <div className="more-menu-container">
                  <button
                    className="more-btn"
                    onClick={(e) => toggleMenu(e, book.id)}
                  >
                    <MoreVertical size={18} />
                  </button>
                  {activeMenuId === book.id && (
                    <div className="dropdown-menu">
                      {owned && !book.is_taken && (
                        <button
                          className="dropdown-item"
                          onClick={(e) => handleEditClick(e, book.id)}
                        >
                          <Edit size={16} />{' '}
                          {t('common.edit', 'Редактировать')}
                        </button>
                      )}
                      <button
                        className="dropdown-item delete-item"
                        onClick={(e) => handleDeleteClick(e, book)}
                      >
                        <Trash2 size={16} />{' '}
                        {borrowed || given
                          ? t('catalog.returnBook', 'Вернуть')
                          : t('common.delete', 'Удалить')}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </Link>
    );
  };

  const renderBookGrid = (bookList, showAddPlaceholder = true) => (
    <div className="books-grid">
      {bookList.map(renderBookCard)}
      {showAddPlaceholder && (
        <div className="book-card add-card-placeholder">
          {activeTab === 'my' || activeTab === 'shelf' ? (
            <Link to="/addbook" className="add-card-link">
              <div className="add-placeholder-content">
                <span className="plus-icon">
                  <Plus size={24} />
                </span>
                <p>{t('catalog.addBook', 'Добавить книгу')}</p>
              </div>
            </Link>
          ) : (
            <div className="add-card-link" onClick={() => openGiveModal()}>
              <div className="add-placeholder-content">
                <span className="plus-icon">
                  <Plus size={24} />
                </span>
                <p>{t('catalog.giveBook', 'Отдать книгу')}</p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const tabLabels = {
    my: `${t('catalog.myBooks', 'Мои книги')} (${myCount})`,
    shelf: `${t('catalog.shelf', 'На полке')} (${shelfCount})`,
    given: `${t('catalog.given', 'Отдано')} (${givenCount})`,
    taken: `${t('catalog.taken', 'Взято')} (${takenCount})`,
    requests: `${t('catalog.requests', 'Запросы')} (${requestsCount})`,
  };

  return (
    <>
      {/* Поиск пользователей и книг */}
      <div style={{ position: 'relative', marginBottom: '20px' }}>
        <div
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <Search
            size={18}
            style={{
              position: 'absolute',
              left: '12px',
              opacity: 0.6,
              pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            className="form-input"
            value={userQuery}
            onChange={(e) => setUserQuery(e.target.value)}
            placeholder={t(
              'catalog.searchUsers',
              'Поиск пользователей и книг...'
            )}
            style={{
              width: '100%',
              padding: '10px 12px 10px 38px',
              boxSizing: 'border-box',
              borderRadius: '8px',
            }}
          />
        </div>

        {normalizedUserQuery.length > 0 && (
          <div
            className="book-card"
            style={{
              marginTop: '8px',
              padding: '12px 16px',
              maxHeight: '420px',
              overflowY: 'auto',
              position: 'relative',
              zIndex: 10,
            }}
          >
            {usersLoading && (
              <p className="setting-desc">
                {t('common.loading', 'Загрузка...')}
              </p>
            )}

            {foundUsers.length > 0 && (
              <>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    opacity: 0.6,
                    marginBottom: 6,
                    letterSpacing: 0.5,
                  }}
                >
                  ПОЛЬЗОВАТЕЛИ
                </div>
                <ul
                  style={{ listStyle: 'none', padding: 0, margin: '0 0 12px' }}
                >
                  {foundUsers.map((u) => {
                    const isSelf =
                      String(getUserId(u)) === String(currentUserId);
                    const handle = getUserHandle(u);
                    const av = getUserAvatar(u);
                    return (
                      <li
                        key={getUserId(u)}
                        style={{
                          padding: '6px 0',
                          borderBottom: '1px solid rgba(128,128,128,0.15)',
                        }}
                      >
                        <Link
                          to={`/user/${getUserId(u)}`}
                          state={{ user: u }}
                          style={{
                            textDecoration: 'none',
                            color: 'inherit',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          {av ? (
                            <img
                              src={av}
                              alt=""
                              style={{
                                width: 26,
                                height: 26,
                                borderRadius: '50%',
                                objectFit: 'cover',
                                flexShrink: 0,
                              }}
                            />
                          ) : (
                            <span
                              style={{
                                width: 26,
                                height: 26,
                                borderRadius: '50%',
                                background: '#7c3aed',
                                color: '#fff',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 12,
                                fontWeight: 700,
                                flexShrink: 0,
                              }}
                            >
                              {(u.name || u.username || '?')
                                .trim()
                                .replace(/^@+/, '')
                                .charAt(0)
                                .toUpperCase() || '?'}
                            </span>
                          )}
                          <span>
                            {handle && <strong>{handle}</strong>}
                            {u.name && u.name !== handle && (
                              <span> — {u.name}</span>
                            )}
                            {isSelf ? ` ${t('common.you', '(ты)')}` : ''}
                            {u.email ? ` (${u.email})` : ''}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            {foundBooks.length > 0 && (
              <>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    opacity: 0.6,
                    marginBottom: 6,
                    letterSpacing: 0.5,
                  }}
                >
                  КНИГИ
                </div>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  {foundBooks.map((b) => {
                    const ownerId = b.owner_id ?? b.user_id;
                    const owner = allUsers.find(
                      (u) => String(getUserId(u)) === String(ownerId)
                    );
                    const ownerName = owner
                      ? getUserHandle(owner)
                      : `@user${ownerId}`;
                    const mine =
                      String(ownerId ?? '') === String(currentUserId);
                    const busy = isBookBusy(b);
                    const pending = hasPendingRequestFor(b.id);
                    const cover =
                      b.cover ||
                      b.image ||
                      b.cover_url ||
                      b.image_url ||
                      '';

                    return (
                      <li
                        key={b.id}
                        style={{
                          padding: '8px 0',
                          borderBottom: '1px solid rgba(128,128,128,0.15)',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                          }}
                        >
                          <Link
                            to={`/book/${b.id}`}
                            style={{ flexShrink: 0, lineHeight: 0 }}
                          >
                            {cover ? (
                              <img
                                src={cover}
                                alt=""
                                style={{
                                  width: 34,
                                  height: 46,
                                  objectFit: 'cover',
                                  borderRadius: 5,
                                  flexShrink: 0,
                                }}
                              />
                            ) : (
                              <div
                                style={{
                                  width: 34,
                                  height: 46,
                                  borderRadius: 5,
                                  background: 'rgba(128,128,128,0.15)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexShrink: 0,
                                }}
                              >
                                <BookOpen size={16} />
                              </div>
                            )}
                          </Link>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <Link
                              to={`/book/${b.id}`}
                              style={{
                                textDecoration: 'none',
                                color: 'inherit',
                              }}
                            >
                              <div
                                style={{
                                  fontWeight: 600,
                                  fontSize: 14,
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {b.title}
                              </div>
                            </Link>
                            <div
                              style={{
                                fontSize: 12,
                                opacity: 0.7,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {b.author || '—'} · {ownerName}
                            </div>
                          </div>

                          {mine ? (
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '4px 8px',
                                borderRadius: 999,
                                background: 'rgba(128,128,128,0.15)',
                                color: 'inherit',
                                flexShrink: 0,
                              }}
                            >
                              Ваша
                            </span>
                          ) : busy ? (
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '4px 8px',
                                borderRadius: 999,
                                background: 'rgba(245,158,11,0.15)',
                                color: '#d97706',
                                flexShrink: 0,
                              }}
                            >
                              Занята
                            </span>
                          ) : pending ? (
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '4px 8px',
                                borderRadius: 999,
                                background: 'rgba(99,102,241,0.15)',
                                color: '#6366f1',
                                flexShrink: 0,
                              }}
                            >
                              Запрос отправлен
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                openRequestModal({ ...b, owner_id: ownerId })
                              }
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '6px 10px',
                                borderRadius: 8,
                                border: 'none',
                                background:
                                  'linear-gradient(135deg, #7c3aed, #a855f7)',
                                color: '#fff',
                                fontWeight: 600,
                                fontSize: 12,
                                cursor: 'pointer',
                                flexShrink: 0,
                              }}
                            >
                              <Send size={13} /> Запросить
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            {!usersLoading &&
              foundUsers.length === 0 &&
              foundBooks.length === 0 && (
                <p className="setting-desc" style={{ margin: 0 }}>
                  Никого и ничего не найдено
                </p>
              )}
          </div>
        )}
      </div>

      {/* Вкладки */}
      <div className="subheader">
        <div className="tabs">
          {['my', 'shelf', 'given', 'taken', 'requests'].map((tab) => (
            <button
              key={tab}
              className={activeTab === tab ? 'tab-btn active' : 'tab-btn'}
              onClick={() => setActiveTab(tab)}
            >
              {tabLabels[tab]}
            </button>
          ))}
        </div>

        {(activeTab === 'my' ||
          activeTab === 'shelf' ||
          activeTab === 'given') && (
          activeTab === 'given' ? (
            <button className="add-book-btn" onClick={() => openGiveModal()}>
              <Plus size={16} /> {t('catalog.giveBook', 'Отдать книгу')}
            </button>
          ) : (
            <Link to="/addbook" className="add-book-btn">
              <Plus size={16} /> {t('catalog.addBook', 'Добавить книгу')}
            </Link>
          )
        )}
      </div>

      {/* Вкладка Запросы */}
      {activeTab === 'requests' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="book-card" style={{ padding: 20 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 17, fontWeight: 700 }}>
              Запросы ко мне
              {requestsLoading ? ' …' : ''}
            </h3>
            {incomingRequests.length === 0 ? (
              <p style={{ margin: 0, opacity: 0.7, fontSize: 14 }}>
                Нет входящих запросов
              </p>
            ) : (
              incomingRequests.map((req) => {
                const status = getRequestStatus(req);
                const requesterId = getRequestRequesterId(req);
                const requester = allUsers.find(
                  (u) => String(getUserId(u)) === String(requesterId)
                );
                const requesterName =
                  requester?.name ||
                  requester?.username ||
                  req.requester_name ||
                  'Пользователь';
                const requesterAvatar = getUserAvatar(requester);
                const bookTitle = getRequestBookTitle(req);
                const bookAuthor = getRequestBookAuthor(req);
                const returnDate = getRequestReturnDate(req);

                return (
                  <div
                    key={req.id}
                    style={{
                      padding: '10px 0',
                      borderBottom: '1px solid rgba(128,128,128,0.15)',
                      display: 'flex',
                      gap: 12,
                      alignItems: 'center',
                      flexWrap: 'wrap',
                    }}
                  >
                    <MiniAvatar src={requesterAvatar} size={34} />
                    <div style={{ flex: 1, minWidth: 200 }}>
                      <div style={{ fontSize: 14 }}>
                        <strong>{requesterName}</strong> хочет взять «
                        {bookTitle}»
                      </div>
                      <div style={{ fontSize: 12, opacity: 0.7 }}>
                        {bookAuthor ? `${bookAuthor} · ` : ''}
                        {returnDate ? `до ${formatDate(returnDate)}` : ''}
                      </div>
                    </div>
                    {status === 'pending' ? (
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          onClick={() => handleAcceptRequest(req)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '7px 12px',
                            borderRadius: 8,
                            border: 'none',
                            background:
                              'linear-gradient(135deg, #22c55e, #16a34a)',
                            color: '#fff',
                            fontWeight: 600,
                            fontSize: 13,
                            cursor: 'pointer',
                          }}
                        >
                          <Check size={14} /> Разрешить
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDenyRequest(req)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '7px 12px',
                            borderRadius: 8,
                            border: '1px solid rgba(248,113,113,0.4)',
                            background: 'transparent',
                            color: '#f87171',
                            fontWeight: 600,
                            fontSize: 13,
                            cursor: 'pointer',
                          }}
                        >
                          <X size={14} /> Отклонить
                        </button>
                      </div>
                    ) : (
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          padding: '4px 10px',
                          borderRadius: 999,
                          background:
                            status === 'approved'
                              ? 'rgba(34,197,94,0.15)'
                              : 'rgba(248,113,113,0.15)',
                          color:
                            status === 'approved' ? '#16a34a' : '#f87171',
                        }}
                      >
                        {status === 'approved' && 'Принят'}
                        {status === 'rejected' && 'Отклонён'}
                        {status === 'cancelled' && 'Отменён'}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="book-card" style={{ padding: 20 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 17, fontWeight: 700 }}>
              Мои запросы
            </h3>
            {myRequests.length === 0 ? (
              <p style={{ margin: 0, opacity: 0.7, fontSize: 14 }}>
                Вы ещё не отправляли запросов. Найдите книгу в поиске и нажмите
                «Запросить».
              </p>
            ) : (
              myRequests.map((req) => {
                const status = getRequestStatus(req);
                const ownerId = getRequestOwnerId(req);
                const owner = allUsers.find(
                  (u) => String(getUserId(u)) === String(ownerId)
                );
                const ownerName =
                  owner?.name ||
                  owner?.username ||
                  req.owner_name ||
                  (ownerId != null ? `@user${ownerId}` : 'Пользователь');
                const bookTitle = getRequestBookTitle(req);
                const bookCover = getRequestBookCover(req);
                const returnDate = getRequestReturnDate(req);

                return (
                  <div
                    key={req.id}
                    style={{
                      padding: '10px 0',
                      borderBottom: '1px solid rgba(128,128,128,0.15)',
                      display: 'flex',
                      gap: 12,
                      alignItems: 'center',
                      flexWrap: 'wrap',
                    }}
                  >
                    {bookCover ? (
                      <img
                        src={bookCover}
                        alt=""
                        style={{
                          width: 34,
                          height: 46,
                          objectFit: 'cover',
                          borderRadius: 5,
                          flexShrink: 0,
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 34,
                          height: 46,
                          borderRadius: 5,
                          background: 'rgba(128,128,128,0.15)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <BookOpen size={16} />
                      </div>
                    )}
                    <div style={{ flex: 1, minWidth: 200 }}>
                      <div style={{ fontSize: 14 }}>«{bookTitle}»</div>
                      <div style={{ fontSize: 12, opacity: 0.7 }}>
                        {ownerName}
                        {returnDate ? ` · до ${formatDate(returnDate)}` : ''}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        padding: '4px 10px',
                        borderRadius: 999,
                        background:
                          status === 'pending'
                            ? 'rgba(99,102,241,0.15)'
                            : status === 'approved'
                            ? 'rgba(34,197,94,0.15)'
                            : 'rgba(248,113,113,0.15)',
                        color:
                          status === 'pending'
                            ? '#6366f1'
                            : status === 'approved'
                            ? '#16a34a'
                            : '#f87171',
                      }}
                    >
                      {status === 'pending' && 'В ожидании'}
                      {status === 'approved' && 'Принят'}
                      {status === 'rejected' && 'Отклонён'}
                      {status === 'cancelled' && 'Отменён'}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        renderBookGrid(filteredBooks, activeTab !== 'taken')
      )}

      {isPickerOpen && (
        <BookPickerModal
          books={myBooksForPicker}
          mode={pickerMode}
          onSelect={handleSelectBook}
          onClose={() => setIsPickerOpen(false)}
        />
      )}

      {isDeleteConfirmOpen && (
        <DeleteConfirmModal
          onConfirm={handleConfirmDelete}
          onClose={() => setIsDeleteConfirmOpen(false)}
        />
      )}

      <GiveBookModal
        open={giveModalOpen}
        books={books}
        lockBookId={giveLockBookId}
        onClose={() => setGiveModalOpen(false)}
        onSave={onUpdateBook}
      />

      {/* Модалка запроса книги */}
      {requestModal.open && requestModal.book && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16,
          }}
          onClick={closeRequestModal}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 420,
              background: '#fff',
              color: '#1f2937',
              borderRadius: 16,
              padding: 24,
              boxShadow: '0 20px 50px rgba(0,0,0,0.35)',
            }}
          >
            <h3 style={{ margin: '0 0 12px', fontSize: 18 }}>
              Запросить книгу
            </h3>
            <div
              style={{
                display: 'flex',
                gap: 12,
                marginBottom: 16,
                alignItems: 'center',
              }}
            >
              {(requestModal.book.cover || requestModal.book.image) && (
                <img
                  src={requestModal.book.cover || requestModal.book.image}
                  alt=""
                  style={{
                    width: 46,
                    height: 64,
                    objectFit: 'cover',
                    borderRadius: 6,
                  }}
                />
              )}
              <div>
                <div style={{ fontWeight: 700 }}>
                  {requestModal.book.title}
                </div>
                <div style={{ fontSize: 13, opacity: 0.7 }}>
                  {requestModal.book.author}
                </div>
              </div>
            </div>

            <label
              style={{
                display: 'block',
                fontSize: 13,
                fontWeight: 600,
                marginBottom: 6,
              }}
            >
              До какого числа (дата возврата)
            </label>
            <input
              type="date"
              value={requestReturnDate}
              min={getTodayStr()}
              onChange={(e) => setRequestReturnDate(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '10px 12px',
                borderRadius: 10,
                border: '1px solid rgba(128,128,128,0.3)',
                fontSize: 14,
                marginBottom: 16,
              }}
            />

            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 10,
              }}
            >
              <button
                type="button"
                onClick={closeRequestModal}
                style={{
                  padding: '10px 16px',
                  borderRadius: 10,
                  border: '1px solid rgba(128,128,128,0.35)',
                  background: 'transparent',
                  color: 'inherit',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={submitBookRequest}
                style={{
                  padding: '10px 18px',
                  borderRadius: 10,
                  border: 'none',
                  background: 'linear-gradient(135deg, #7c3aed, #a855f7)',
                  color: '#fff',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Отправить запрос
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}