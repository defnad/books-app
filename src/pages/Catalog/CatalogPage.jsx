import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useCookies } from 'react-cookie';
import { MoreVertical, Edit, Trash2, Plus, Search, X, Gift } from 'lucide-react';
import { BookPickerModal } from './BookPickerModal';
import { DeleteConfirmModal } from './DeleteConfirmModal';
import './CatalogPage.css';
import './GiveBookModal.css';

const API_URL = 'https://books-solaris.sherstde.ru/api';

export function CatalogPage({ books = [], onDeleteBook, onUpdateBook, searchQuery = '' }) {
  const navigate = useNavigate();
  const location = useLocation();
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

  const [isGiveModalOpen, setIsGiveModalOpen] = useState(false);
  const [giveBookId, setGiveBookId] = useState('');
  const [recipientQuery, setRecipientQuery] = useState('');
  const [selectedRecipient, setSelectedRecipient] = useState(null);

  useEffect(() => {
    if (!sessionId) return;

    const loadUsers = async () => {
      setUsersLoading(true);
      try {
        const res = await fetch(`${API_URL}/users`, {
          headers: { SessionID: sessionId },
        });
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : data.users || [];
          setAllUsers(list);
        }
      } catch {
        // ignore
      } finally {
        setUsersLoading(false);
      }
    };

    loadUsers();
  }, [sessionId]);

  const normalizedUserQuery = userQuery.trim().toLowerCase();
  const foundUsers = normalizedUserQuery
    ? allUsers.filter((u) => {
        const uname = String(u.name || '').toLowerCase();
        const uemail = String(u.email || '').toLowerCase();
        return uname.includes(normalizedUserQuery) || uemail.includes(normalizedUserQuery);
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

  const query = searchQuery.toLowerCase().trim();

  const filteredBooks = books.filter((book) => {
    if (activeTab === 'given' && !book.is_taken) return false;
    if (activeTab === 'taken' && !book.is_borrowed) return false;
    if (query === '') return true;

    const title = book.title ? book.title.toLowerCase() : '';
    const author = book.author ? book.author.toLowerCase() : '';
    return title.includes(query) || author.includes(query);
  });

  const myBooksForPicker = books.filter((b) => !b.is_taken && !b.is_borrowed);

  const openPicker = (mode) => {
    setPickerMode(mode);
    setIsPickerOpen(true);
  };

  const handleSelectBook = (bookId, extraData = {}) => {
    if (pickerMode === 'given') {
      onUpdateBook(bookId, { is_taken: true, is_borrowed: false, ...extraData });
    }
    if (pickerMode === 'taken') {
      onUpdateBook(bookId, { is_taken: false, is_borrowed: true, ...extraData });
    }
    setIsPickerOpen(false);
  };

  const openGiveModal = (bookId = '') => {
    setGiveBookId(bookId);
    setRecipientQuery('');
    setSelectedRecipient(null);
    setIsGiveModalOpen(true);
  };

  const handleGiveSubmit = (e) => {
    e.preventDefault();
    if (!giveBookId) {
      alert('Выберите книгу');
      return;
    }
    if (!selectedRecipient) {
      alert('Выберите получателя (юз или почту)');
      return;
    }

    onUpdateBook(giveBookId, {
      is_taken: true,
      is_borrowed: false,
      given_to_id: selectedRecipient.id,
      given_to_name: selectedRecipient.name || '',
      given_to_email: selectedRecipient.email || '',
    });

    setIsGiveModalOpen(false);
  };

  const filteredRecipients = recipientQuery.trim()
    ? allUsers.filter((u) => {
        if (String(u.id) === String(currentUserId)) return false;
        const q = recipientQuery.trim().toLowerCase();
        const uname = String(u.name || '').toLowerCase();
        const uemail = String(u.email || '').toLowerCase();
        return uname.includes(q) || uemail.includes(q);
      })
    : [];

  const handleConfirmDelete = () => {
    if (!bookToDelete) return;
    const bookId = bookToDelete.id;

    const originalConfirm = window.confirm;
    window.confirm = () => true;

    if (activeTab === 'my' && onDeleteBook) onDeleteBook(bookId);
    if (activeTab === 'given') {
      onUpdateBook(bookId, {
        is_taken: false,
        given_to_id: null,
        given_to_name: '',
        given_to_email: '',
      });
    }
    if (activeTab === 'taken') onUpdateBook(bookId, { is_borrowed: false });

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
    const bookCover = book.cover || book.image;

    let statusText = 'У меня';
    let statusClass = 'status-badge my-status';

    if (book.is_taken) {
      statusText = 'Отдана';
      statusClass = 'status-badge given-status';
    } else if (book.is_borrowed) {
      statusText = 'Взята';
      statusClass = 'status-badge taken-status';
    }

    const recipientLabel =
      book.given_to_name || book.given_to_email
        ? `${book.given_to_name || ''}${
            book.given_to_name && book.given_to_email
              ? ' (' + book.given_to_email + ')'
              : book.given_to_email || ''
          }`
        : '';

    return (
      <Link to={`/book/${book.id}`} key={book.id} className="book-card-link">
        <div className="book-card">
          <div className="book-cover-wrapper">
            <img src={bookCover} alt={book.title} className="book-cover" />
          </div>

          <div className="book-info">
            <h3 className="book-title">{book.title}</h3>
            <p className="book-author">{book.author}</p>

            {book.is_taken && recipientLabel && (
              <p
                className="book-recipient"
                style={{ fontSize: '12px', opacity: 0.85, margin: '4px 0' }}
              >
                Кому: <strong>{recipientLabel}</strong>
              </p>
            )}

            <div className="book-footer">
              <span className={statusClass}>{statusText}</span>

              <div className="more-menu-container">
                <button className="more-btn" onClick={(e) => toggleMenu(e, book.id)}>
                  <MoreVertical size={18} />
                </button>

                {activeMenuId === book.id && (
                  <div className="dropdown-menu">
                    <button
                      className="dropdown-item"
                      onClick={(e) => handleEditClick(e, book.id)}
                    >
                      <Edit size={16} /> Редактировать
                    </button>
                    <button
                      className="dropdown-item delete-item"
                      onClick={(e) => handleDeleteClick(e, book)}
                    >
                      <Trash2 size={16} /> Удалить
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </Link>
    );
  };

  const renderBookGrid = (bookList, showAddPlaceholder = true) => {
    return (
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
                  <p>Добавить книгу</p>
                </div>
              </Link>
            ) : activeTab === 'given' ? (
              <div className="add-card-link" onClick={() => openGiveModal()}>
                <div className="add-placeholder-content">
                  <span className="plus-icon">
                    <Plus size={24} />
                  </span>
                  <p>Отдать книгу</p>
                </div>
              </div>
            ) : (
              <div className="add-card-link" onClick={() => openPicker(activeTab)}>
                <div className="add-placeholder-content">
                  <span className="plus-icon">
                    <Plus size={24} />
                  </span>
                  <p>Выбрать книгу</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Поиск пользователей */}
      <div style={{ position: 'relative', marginBottom: '20px' }}>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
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
            placeholder="Поиск пользователей по юзу или почте..."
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
            {usersLoading && <p className="setting-desc">Загружаем...</p>}

            {!usersLoading && foundUsers.length === 0 && (
              <p className="setting-desc" style={{ margin: 0 }}>
                Никого не найдено
              </p>
            )}

            {!usersLoading && foundUsers.length > 0 && (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {foundUsers.map((u) => {
                  const isSelf = String(u.id) === String(currentUserId);
                  return (
                    <li
                      key={u.id}
                      style={{
                        padding: '6px 0',
                        borderBottom: '1px solid rgba(128,128,128,0.15)',
                      }}
                    >
                      <Link
                        to={`/user/${u.id}`}
                        state={{ user: u }}
                        style={{
                          textDecoration: 'none',
                          color: 'inherit',
                          display: 'block',
                        }}
                      >
                        <strong>{u.name || 'без юза'}</strong>
                        {isSelf ? ' (ты)' : ''}
                        {u.email ? ` (${u.email})` : ''}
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
          {['my', 'given', 'taken'].map((tab) => {
            const tabLabels = {
              my: 'Мои книги',
              given: 'Отдано',
              taken: 'Взято',
            };
            return (
              <button
                key={tab}
                className={activeTab === tab ? 'tab-btn active' : 'tab-btn'}
                onClick={() => setActiveTab(tab)}
              >
                {tabLabels[tab]}
              </button>
            );
          })}
        </div>

        {activeTab !== 'taken' && (
          activeTab === 'my' ? (
            <Link to="/addbook" className="add-book-btn">
              <Plus size={16} /> Добавить книгу
            </Link>
          ) : (
            <button className="add-book-btn" onClick={() => openGiveModal()}>
              <Plus size={16} /> Отдать книгу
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

      {isGiveModalOpen && (
        <div
          className="give-modal-overlay"
          onClick={() => setIsGiveModalOpen(false)}
        >
          <div
            className="give-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="give-modal-header">
              <h3 className="give-modal-title">
                <Gift size={20} /> Отдать книгу
              </h3>
              <button
                type="button"
                className="give-modal-close"
                onClick={() => setIsGiveModalOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleGiveSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
              <div className="give-modal-body">
                <div>
                  <label className="give-field-label" htmlFor="give-book-select">
                    Выберите свою книгу
                  </label>
                  <select
                    id="give-book-select"
                    className="give-select"
                    value={giveBookId}
                    onChange={(e) => setGiveBookId(e.target.value)}
                    required
                  >
                    <option value="">— Выберите книгу из своей полки —</option>
                    {myBooksForPicker.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title} {b.author ? `— ${b.author}` : ''}
                      </option>
                    ))}
                  </select>
                  {myBooksForPicker.length === 0 && (
                    <div className="give-warning-text">
                      Нет доступных книг для отдачи (все уже отданы или взяты).
                    </div>
                  )}
                </div>

                <div>
                  <label className="give-field-label" htmlFor="give-recipient-input">
                    Кому отдаёте (поиск по юзу или почте)
                  </label>

                  {selectedRecipient ? (
                    <div className="give-selected-recipient">
                      <div className="give-selected-left">
                        <div className="give-selected-avatar">
                          {(selectedRecipient.name || selectedRecipient.email || '?')
                            .trim()
                            .replace(/^@/, '')
                            .charAt(0)}
                        </div>
                        <div className="give-user-info">
                          <span className="give-user-name">
                            {selectedRecipient.name || 'без юза'}
                          </span>
                          {selectedRecipient.email && (
                            <span className="give-user-email">
                              {selectedRecipient.email}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="give-selected-clear"
                        onClick={() => {
                          setSelectedRecipient(null);
                          setRecipientQuery('');
                        }}
                        title="Сбросить получателя"
                      >
                        <X size={18} />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="give-search-wrapper">
                        <Search size={16} className="give-search-icon" />
                        <input
                          id="give-recipient-input"
                          type="text"
                          className="give-input give-search-input"
                          value={recipientQuery}
                          onChange={(e) => setRecipientQuery(e.target.value)}
                          placeholder="Введите юз или почту получателя..."
                        />
                      </div>

                      {recipientQuery.trim().length > 0 && (
                        <div className="give-users-list">
                          {filteredRecipients.length === 0 ? (
                            <div className="give-empty-text">
                              Никого не найдено
                            </div>
                          ) : (
                            filteredRecipients.map((u) => (
                              <button
                                type="button"
                                key={u.id}
                                className="give-user-item"
                                onClick={() => {
                                  setSelectedRecipient(u);
                                  setRecipientQuery(u.name || u.email || '');
                                }}
                              >
                                <div className="give-user-avatar">
                                  {(u.name || u.email || '?')
                                    .trim()
                                    .replace(/^@/, '')
                                    .charAt(0)}
                                </div>
                                <div className="give-user-info">
                                  <span className="give-user-name">
                                    {u.name || 'без юза'}
                                  </span>
                                  {u.email && (
                                    <span className="give-user-email">
                                      {u.email}
                                    </span>
                                  )}
                                </div>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="give-modal-footer">
                <button
                  type="button"
                  className="give-btn-cancel"
                  onClick={() => setIsGiveModalOpen(false)}
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="give-btn-submit"
                  disabled={!giveBookId || !selectedRecipient}
                >
                  Отдать книгу
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}