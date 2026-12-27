import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useCookies } from 'react-cookie';
import {
  MoreVertical,
  Edit,
  Trash2,
  Plus,
  Search,
  BookOpen,
} from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import { BookPickerModal } from './BookPickerModal';
import { DeleteConfirmModal } from './DeleteConfirmModal';
import { GiveBookModal } from './GiveBookModal';
import { extractAvatar } from '../../context/UserContext';
import './CatalogPage.css';

const API_URL = import.meta.env.DEV
  ? '/api'
  : 'https://books-solaris.sherstde.ru/api';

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

const normalizeUsers = (data) => {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.users)) return data.users;
  if (data && Array.isArray(data.results)) return data.results;
  if (data && Array.isArray(data.items)) return data.items;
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

export function CatalogPage({
  books = [],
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
  const [userQuery, setUserQuery] = useState('');
  const [usersLoading, setUsersLoading] = useState(false);

  const [giveModalOpen, setGiveModalOpen] = useState(false);
  const [giveLockBookId, setGiveLockBookId] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const loadUsers = async () => {
      setUsersLoading(true);
      try {
        const headers = sessionId ? { SessionID: sessionId } : {};
        let res = await fetch(`${API_URL}/users`, { headers });
        if (!res.ok) res = await fetch(`${API_URL}/users`);

        if (res.ok) {
          const data = await res.json();
          const list = normalizeUsers(data);
          if (!cancelled) {
            setAllUsers(list);
            try {
              localStorage.setItem('usersCache', JSON.stringify(list));
            } catch {
              // ignore
            }
          }
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setUsersLoading(false);
      }
    };

    loadUsers();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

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

  // === Классификация книг ===
  const isOwnedByMe = (book) =>
    String(book?.owner_id ?? book?.user_id ?? '') === String(currentUserId);

  const isGivenByMe = (book) => isOwnedByMe(book) && Boolean(book?.is_taken);

  const isBorrowedByMe = (book) =>
    Boolean(book?.is_borrowed) && !isOwnedByMe(book);

  const isOnShelf = (book) => !book?.is_taken && !book?.is_borrowed;

  // Счётчики: «Мои книги» = все книги, «Отдано» = отданные, «Взято» = взятые
  const myCount = books.length;
  const givenCount = books.filter((b) => isGivenByMe(b)).length;
  const takenCount = books.filter((b) => isBorrowedByMe(b)).length;

  const query = searchQuery.toLowerCase().trim();

  const filteredBooks = books.filter((book) => {
    // «Мои книги» — показываем ВСЕ книги пользователя (свои + отданные + взятые)
    if (activeTab === 'given' && !isGivenByMe(book)) return false;
    if (activeTab === 'taken' && !isBorrowedByMe(book)) return false;

    if (query === '') return true;

    const title = book.title ? book.title.toLowerCase() : '';
    const author = book.author ? book.author.toLowerCase() : '';
    return title.includes(query) || author.includes(query);
  });

  const myBooksForPicker = books.filter(
    (b) => isOwnedByMe(b) && !b.is_taken
  );

  const openPicker = (mode) => {
    setPickerMode(mode);
    setIsPickerOpen(true);
  };

  const handleSelectBook = (bookId, extraData = {}) => {
    const target = books.find((b) => String(b.id) === String(bookId));
    const realId = target ? target.id : bookId;

    if (pickerMode === 'given') {
      onUpdateBook(realId, {
        is_taken: true,
        is_borrowed: false,
        ...extraData,
      });
    }
    if (pickerMode === 'taken') {
      onUpdateBook(realId, {
        is_taken: false,
        is_borrowed: true,
        ...extraData,
      });
    }
    setIsPickerOpen(false);
  };

  const openGiveModal = (bookId = null) => {
    setGiveLockBookId(bookId ? String(bookId) : null);
    setGiveModalOpen(true);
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
      // Взятые или отданные — вернуть, а не удалить
      onUpdateBook(book.id, {
        is_taken: false,
        is_borrowed: false,
        share_id: book.share_id,
      });
    } else if (owned && onDeleteBook) {
      // Своя книга на полке — удалить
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
      book.cover ||
      book.image ||
      book.cover_url ||
      book.image_url ||
      '';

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
          {activeTab === 'my' ? (
            <Link to="/addbook" className="add-card-link">
              <div className="add-placeholder-content">
                <span className="plus-icon">
                  <Plus size={24} />
                </span>
                <p>{t('catalog.addBook', 'Добавить книгу')}</p>
              </div>
            </Link>
          ) : activeTab === 'given' ? (
            <div className="add-card-link" onClick={() => openGiveModal()}>
              <div className="add-placeholder-content">
                <span className="plus-icon">
                  <Plus size={24} />
                </span>
                <p>{t('catalog.giveBook', 'Отдать книгу')}</p>
              </div>
            </div>
          ) : (
            <div
              className="add-card-link"
              onClick={() => openPicker(activeTab)}
            >
              <div className="add-placeholder-content">
                <span className="plus-icon">
                  <Plus size={24} />
                </span>
                <p>{t('catalog.chooseBook', 'Выбрать книгу')}</p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const tabLabels = {
    my: `${t('catalog.myBooks', 'Мои книги')} (${myCount})`,
    given: `${t('catalog.given', 'Отдано')} (${givenCount})`,
    taken: `${t('catalog.taken', 'Взято')} (${takenCount})`,
  };

  return (
    <>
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
              'Поиск пользователей по юзу или почте...'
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
              maxHeight: '260px',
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

            {!usersLoading && foundUsers.length === 0 && (
              <p className="setting-desc" style={{ margin: 0 }}>
                {t('catalog.noUsers', 'Никого не найдено')}
              </p>
            )}

            {!usersLoading && foundUsers.length > 0 && (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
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
            )}
          </div>
        )}
      </div>

      <div className="subheader">
        <div className="tabs">
          {['my', 'given', 'taken'].map((tab) => (
            <button
              key={tab}
              className={activeTab === tab ? 'tab-btn active' : 'tab-btn'}
              onClick={() => setActiveTab(tab)}
            >
              {tabLabels[tab]}
            </button>
          ))}
        </div>

        {activeTab !== 'taken' && (
          activeTab === 'my' ? (
            <Link to="/addbook" className="add-book-btn">
              <Plus size={16} /> {t('catalog.addBook', 'Добавить книгу')}
            </Link>
          ) : (
            <button className="add-book-btn" onClick={() => openGiveModal()}>
              <Plus size={16} /> {t('catalog.giveBook', 'Отдать книгу')}
            </button>
          )
        )}
      </div>

      {renderBookGrid(filteredBooks, activeTab !== 'taken')}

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
    </>
  );
}