import React, { useState, useEffect } from 'react';
import { useCookies } from 'react-cookie';
import { Gift, X, Search, Calendar } from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import { extractAvatar } from '../../context/UserContext';
import './GiveBookModal.css';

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

const getUserId = (u) => u?.id ?? u?.user_id ?? u?.userId;

const getUserHandle = (u) => {
  const raw = String(
    u?.username || u?.login || u?.name || u?.user_name || ''
  ).trim();
  if (!raw) return '';
  return raw.startsWith('@') ? raw : `@${raw}`;
};

const normalizeUsers = (data) => {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.users)) return data.users;
  if (data && Array.isArray(data.results)) return data.results;
  if (data && Array.isArray(data.items)) return data.items;
  return [];
};

export function GiveBookModal({
  open = false,
  books = [],
  lockBookId = null,
  onClose,
  onSave,
}) {
  const { t } = useTranslation();
  const [cookies] = useCookies(['sessionId', 'userId']);
  const sessionId = cookies.sessionId;
  const currentUserId = cookies.userId;

  const todayStr = getTodayStr();

  const [allUsers, setAllUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [giveBookId, setGiveBookId] = useState(
    lockBookId ? String(lockBookId) : ''
  );
  const [recipientQuery, setRecipientQuery] = useState('');
  const [selectedRecipient, setSelectedRecipient] = useState(null);
  const [returnDate, setReturnDate] = useState(todayStr);
  const [dateError, setDateError] = useState('');

  const myBooksForPicker = books.filter(
    (b) =>
      String(b.owner_id ?? b.user_id ?? '') === String(currentUserId) &&
      !b.is_taken &&
      !b.is_borrowed &&
      (!lockBookId || String(b.id) === String(lockBookId))
  );

  useEffect(() => {
    if (!open) return;

    setGiveBookId(lockBookId ? String(lockBookId) : '');
    setRecipientQuery('');
    setSelectedRecipient(null);
    setReturnDate(getTodayStr());
    setDateError('');

    let cancelled = false;
    setUsersLoading(true);
    (async () => {
      try {
        const headers = sessionId ? { SessionID: sessionId } : {};
        let res = await fetch(`${API_URL}/users`, { headers });
        if (!res.ok) res = await fetch(`${API_URL}/users`);
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) setAllUsers(normalizeUsers(data));
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setUsersLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lockBookId, sessionId]);

  if (!open) return null;

  const normalizedRecipientQuery = recipientQuery
    .trim()
    .toLowerCase()
    .replace(/^@/, '');

  const filteredRecipients = normalizedRecipientQuery
    ? allUsers.filter((u) => {
        if (String(getUserId(u)) === String(currentUserId)) return false;
        const uname = String(u.username || u.login || u.name || '')
          .toLowerCase()
          .replace(/^@/, '');
        const realName = String(u.name || '').toLowerCase();
        const uemail = String(u.email || '').toLowerCase();
        return (
          uname.includes(normalizedRecipientQuery) ||
          realName.includes(normalizedRecipientQuery) ||
          uemail.includes(normalizedRecipientQuery)
        );
      })
    : [];

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!giveBookId) {
      alert(t('giveModal.chooseBookAlert', 'Выберите книгу'));
      return;
    }
    if (!selectedRecipient) {
      alert(
        t(
          'giveModal.chooseRecipientAlert',
          'Выберите получателя (юз или почту)'
        )
      );
      return;
    }
    if (!returnDate) {
      setDateError(
        t(
          'giveModal.dateRequired',
          'Укажите дату, до какого числа отдаёте книгу'
        )
      );
      return;
    }
    if (returnDate < getTodayStr()) {
      setDateError(t('giveModal.datePast', 'Нельзя указать прошедшую дату'));
      return;
    }
    setDateError('');

    const selectedBook = books.find((b) => String(b.id) === String(giveBookId));
    const realBookId = selectedBook ? selectedBook.id : giveBookId;

    if (typeof onSave === 'function') {
      onSave(realBookId, {
        is_taken: true,
        is_borrowed: false,
        given_to_id: getUserId(selectedRecipient),
        given_to_username: getUserHandle(selectedRecipient),
        given_to_name: selectedRecipient.name || '',
        given_to_email: selectedRecipient.email || '',
        given_to_avatar: extractAvatar(selectedRecipient),
        return_date: returnDate,
      });
    }

    if (typeof onClose === 'function') onClose();
  };

  const lockedBook = lockBookId
    ? myBooksForPicker.find((b) => String(b.id) === String(lockBookId))
    : null;

  return (
    <div className="give-modal-overlay" onClick={onClose}>
      <div className="give-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="give-modal-header">
          <h3 className="give-modal-title">
            <Gift size={20} /> {t('giveModal.title', 'Отдать книгу')}
          </h3>
          <button
            type="button"
            className="give-modal-close"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            minHeight: 0,
          }}
        >
          <div className="give-modal-body">
            {lockBookId ? (
              lockedBook ? (
                <div>
                  <label className="give-field-label">Книга</label>
                  <div
                    style={{
                      padding: '10px 14px',
                      borderRadius: 10,
                      background: 'rgba(99, 102, 241, 0.08)',
                      border: '1px solid rgba(99, 102, 241, 0.25)',
                      fontWeight: 600,
                    }}
                  >
                    {lockedBook.title}
                    {lockedBook.author ? ` — ${lockedBook.author}` : ''}
                  </div>
                </div>
              ) : (
                <div className="give-warning-text">
                  {t(
                    'giveModal.noBooks',
                    'Нет доступных книг для отдачи (все уже отданы или взяты).'
                  )}
                </div>
              )
            ) : (
              <div>
                <label className="give-field-label" htmlFor="give-book-select">
                  {t('giveModal.selectBook', 'Выберите свою книгу')}
                </label>
                <select
                  id="give-book-select"
                  className="give-select"
                  value={giveBookId}
                  onChange={(e) => setGiveBookId(e.target.value)}
                  required
                >
                  <option value="">
                    {t(
                      'giveModal.selectBookPlaceholder',
                      '— Выберите книгу из своей полки —'
                    )}
                  </option>
                  {myBooksForPicker.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} {b.author ? `— ${b.author}` : ''}
                    </option>
                  ))}
                </select>
                {myBooksForPicker.length === 0 && (
                  <div className="give-warning-text">
                    {t(
                      'giveModal.noBooks',
                      'Нет доступных книг для отдачи (все уже отданы или взяты).'
                    )}
                  </div>
                )}
              </div>
            )}

            <div>
              <label
                className="give-field-label"
                htmlFor="give-recipient-input"
              >
                {t(
                  'giveModal.recipientLabel',
                  'Кому отдаёте (поиск по юзу, имени или почте)'
                )}
              </label>

              {selectedRecipient ? (
                <div className="give-selected-recipient">
                  <div className="give-selected-left">
                    {extractAvatar(selectedRecipient) ? (
                      <img
                        src={extractAvatar(selectedRecipient)}
                        alt=""
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: '50%',
                          objectFit: 'cover',
                          flexShrink: 0,
                        }}
                      />
                    ) : (
                      <div className="give-selected-avatar">
                        {(
                          selectedRecipient.username ||
                          selectedRecipient.name ||
                          selectedRecipient.email ||
                          '?'
                        )
                          .trim()
                          .replace(/^@/, '')
                          .charAt(0)
                          .toUpperCase()}
                      </div>
                    )}
                    <div className="give-user-info">
                      <span className="give-user-name">
                        {getUserHandle(selectedRecipient) ||
                          selectedRecipient.name ||
                          '—'}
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
                      placeholder={t(
                        'giveModal.recipientPlaceholder',
                        'Введите @юз, имя или почту получателя...'
                      )}
                    />
                  </div>

                  {recipientQuery.trim().length > 0 && (
                    <div className="give-users-list">
                      {filteredRecipients.length === 0 ? (
                        <div className="give-empty-text">
                          {usersLoading
                            ? t(
                                'giveModal.loadingUsers',
                                'Загружаем пользователей...'
                              )
                            : t('giveModal.noRecipients', 'Никого не найдено')}
                        </div>
                      ) : (
                        filteredRecipients.map((u) => {
                          const av = extractAvatar(u);
                          return (
                            <button
                              type="button"
                              key={getUserId(u)}
                              className="give-user-item"
                              onClick={() => {
                                setSelectedRecipient(u);
                                setRecipientQuery(
                                  getUserHandle(u) || u.email || ''
                                );
                              }}
                            >
                              {av ? (
                                <img
                                  src={av}
                                  alt=""
                                  style={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: '50%',
                                    objectFit: 'cover',
                                    flexShrink: 0,
                                  }}
                                />
                              ) : (
                                <div className="give-user-avatar">
                                  {(u.username || u.name || u.email || '?')
                                    .trim()
                                    .replace(/^@/, '')
                                    .charAt(0)
                                    .toUpperCase()}
                                </div>
                              )}
                              <div className="give-user-info">
                                <span className="give-user-name">
                                  {getUserHandle(u) || u.name || '—'}
                                </span>
                                {u.email && (
                                  <span className="give-user-email">
                                    {u.email}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            <div>
              <label className="give-field-label" htmlFor="give-return-date">
                {t(
                  'giveModal.returnDateLabel',
                  'До какого числа (дата возврата)'
                )}
              </label>
              <div className="give-search-wrapper">
                <Calendar size={16} className="give-search-icon" />
                <input
                  id="give-return-date"
                  type="date"
                  className="give-input give-search-input"
                  min={todayStr}
                  value={returnDate}
                  onChange={(e) => {
                    setReturnDate(e.target.value);
                    setDateError('');
                  }}
                  required
                />
              </div>
              {dateError && <div className="give-warning-text">{dateError}</div>}
            </div>
          </div>

          <div className="give-modal-footer">
            <button
              type="button"
              className="give-btn-cancel"
              onClick={onClose}
            >
              {t('common.cancel', 'Отмена')}
            </button>
            <button
              type="submit"
              className="give-btn-submit"
              disabled={!giveBookId || !selectedRecipient}
            >
              {t('giveModal.submit', 'Отдать книгу')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}