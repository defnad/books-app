import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useCookies } from 'react-cookie';
import {
  ArrowLeft,
  BookOpen,
  Gift,
  Undo2,
  Trash2,
  Plus,
  Edit,
} from 'lucide-react';
import { GiveBookModal } from '../Catalog/GiveBookModal';

const API_BASE = import.meta.env.DEV
  ? '/api'
  : 'https://books-solaris.sherstde.ru/api';

const formatDate = (iso) => {
  if (!iso) return '';
  const parts = String(iso).split('-');
  if (parts.length === 3) return `${parts[2]}.${parts[1]}.${parts[0]}`;
  return iso;
};

const getUserLabel = (id) => {
  if (id == null) return '';
  try {
    const raw = localStorage.getItem('usersCache');
    const list = raw ? JSON.parse(raw) : [];
    const u = list.find((x) => String(x.id) === String(id));
    if (!u) return `@user${id}`;
    const name = u.username || u.login || u.name || u.email || `user${id}`;
    return name.startsWith('@') ? name : `@${name}`;
  } catch {
    return `@user${id}`;
  }
};

export function BookPage({ books = [], onUpdateBook, onDeleteBook, onAddBook }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [cookies] = useCookies(['sessionId', 'userId']);
  const currentUserId = cookies.userId;
  const sessionId = cookies.sessionId;
  const headers = sessionId ? { SessionID: sessionId } : {};

  const [remoteBook, setRemoteBook] = useState(null);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [giveOpen, setGiveOpen] = useState(false);

  const localBook = useMemo(
    () => books.find((b) => String(b.id) === String(id)) || null,
    [books, id]
  );

  // Если книги нет в контексте (чужая), подгружаем с сервера
  useEffect(() => {
    if (localBook) return;
    if (!id) return;

    let cancelled = false;
    setLoadingRemote(true);

    fetch(`${API_BASE}/books`, { headers })
      .then((r) => (r.ok ? r.json() : { books: [] }))
      .then((data) => {
        if (cancelled) return;
        const list = data.books || data.book || [];
        const found = list.find((b) => String(b.id) === String(id));
        if (found) {
          const cover =
            found.cover_url || found.cover || found.image || found.image_url || '';
          setRemoteBook({ ...found, cover });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingRemote(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, localBook, headers]);

  if (loadingRemote && !localBook && !remoteBook) {
    return (
      <div style={{ maxWidth: 900, margin: '40px auto', padding: 24 }}>
        Загрузка...
      </div>
    );
  }

  const book = localBook || remoteBook;

  if (!book) {
    return (
      <div
        style={{
          maxWidth: 600,
          margin: '40px auto',
          padding: 24,
          textAlign: 'center',
        }}
      >
        <h2>Книга не найдена</h2>
        <button
          onClick={() => navigate('/')}
          style={{
            marginTop: 16,
            padding: '10px 18px',
            borderRadius: 10,
            border: '1px solid #ccc',
            background: 'transparent',
            cursor: 'pointer',
          }}
        >
          Вернуться в каталог
        </button>
      </div>
    );
  }

  const cover =
    book.cover || book.cover_url || book.image || book.image_url || '';

  const isOwnedByMe =
    String(book.owner_id ?? book.user_id ?? '') === String(currentUserId);
  const isGivenByMe = isOwnedByMe && Boolean(book.is_taken);
  const isBorrowedByMe = Boolean(book.is_borrowed) && !isOwnedByMe;
  const canGive = isOwnedByMe && !book.is_taken && !book.is_borrowed;
  const canCopy = !isOwnedByMe;

  const ownerId = book.owner_id ?? book.user_id;
  const ownerLabel = ownerId != null ? getUserLabel(ownerId) : '';

  let statusText = 'На полке';
  let statusBg = 'rgba(34,197,94,0.16)';
  let statusColor = '#16a34a';

  if (isBorrowedByMe) {
    statusText = 'Взята';
    statusBg = 'rgba(99,102,241,0.18)';
    statusColor = '#6366f1';
  } else if (isGivenByMe) {
    statusText = 'Отдана';
    statusBg = 'rgba(245,158,11,0.18)';
    statusColor = '#d97706';
  } else if (!isOwnedByMe) {
    statusText = 'Чужая книга';
    statusBg = 'rgba(128,128,128,0.15)';
    statusColor = '#6b7280';
  }

  const year = book.release_year || book.year || '';
  const recipient =
    book.given_to_username ||
    book.given_to_name ||
    book.given_to_email ||
    '';
  const giver =
    book.borrowed_from_username || book.borrowed_from_name || '';

  const handleReturn = () => {
    onUpdateBook(book.id, {
      is_taken: false,
      is_borrowed: false,
      share_id: book.share_id,
    });
  };

  const handleDelete = () => {
    if (!onDeleteBook) return;
    onDeleteBook(book.id);
    navigate('/');
  };

  const handleCopy = async () => {
    if (!onAddBook) return;
    await onAddBook({
      title: book.title,
      author: book.author,
      year,
      cover,
      language: book.language || '',
      genre: book.genre || '',
      pages: book.pages || '',
      description: book.description || '',
    });
    navigate('/');
  };

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '20px 16px 48px' }}>
      <button
        type="button"
        onClick={() => navigate(-1)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '9px 16px',
          borderRadius: 10,
          border: '1px solid #ccc',
          background: 'transparent',
          cursor: 'pointer',
          marginBottom: 18,
        }}
      >
        <ArrowLeft size={18} /> Назад
      </button>

      <div
        style={{
          display: 'flex',
          gap: 24,
          flexWrap: 'wrap',
          padding: 24,
          borderRadius: 20,
          background: 'var(--bg-card, #fff)',
          border: '1px solid rgba(128,128,128,0.2)',
        }}
      >
        <div
          style={{
            width: 240,
            height: 340,
            borderRadius: 14,
            background: 'rgba(128,128,128,0.15)',
            overflow: 'hidden',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {cover ? (
            <img
              src={cover}
              alt={book.title}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <BookOpen size={64} />
          )}
        </div>

        <div style={{ flex: 1, minWidth: 240 }}>
          <h1 style={{ margin: '0 0 8px', fontSize: 26, fontWeight: 800 }}>
            {book.title || 'Без названия'}
          </h1>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '4px 10px',
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 700,
              background: statusBg,
              color: statusColor,
              marginBottom: 14,
            }}
          >
            {statusText}
          </div>

          {/* Все поля книги */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              marginBottom: 16,
              fontSize: 14,
            }}
          >
            <p style={{ margin: 0 }}>
              <strong>Автор:</strong> {book.author || '—'}
            </p>
            <p style={{ margin: 0 }}>
              <strong>Год издания:</strong> {year || '—'}
            </p>
            <p style={{ margin: 0 }}>
              <strong>Жанр:</strong> {book.genre || '—'}
            </p>
            <p style={{ margin: 0 }}>
              <strong>Язык:</strong> {book.language || '—'}
            </p>
            <p style={{ margin: 0 }}>
              <strong>Количество страниц:</strong> {book.pages || '—'}
            </p>
            {!isOwnedByMe && ownerLabel && (
              <p style={{ margin: 0 }}>
                <strong>Владелец:</strong> {ownerLabel}
              </p>
            )}
          </div>

          {book.description && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>Описание</div>
              <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
                {book.description}
              </p>
            </div>
          )}

          {isGivenByMe && recipient && (
            <p style={{ margin: '4px 0', fontSize: 14 }}>
              Кому: <strong>{recipient}</strong>
            </p>
          )}
          {isGivenByMe && book.return_date && (
            <p style={{ margin: '4px 0', fontSize: 14 }}>
              До: <strong>{formatDate(book.return_date)}</strong>
            </p>
          )}
          {isBorrowedByMe && giver && (
            <p style={{ margin: '4px 0', fontSize: 14 }}>
              От: <strong>{giver}</strong>
            </p>
          )}
          {isBorrowedByMe && book.return_date && (
            <p style={{ margin: '4px 0', fontSize: 14 }}>
              До: <strong>{formatDate(book.return_date)}</strong>
            </p>
          )}

          <div
            style={{
              display: 'flex',
              gap: 10,
              flexWrap: 'wrap',
              marginTop: 20,
            }}
          >
            {canGive && (
              <button
                type="button"
                onClick={() => setGiveOpen(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 16px',
                  borderRadius: 10,
                  border: 'none',
                  background: 'linear-gradient(135deg, #7c3aed, #a855f7)',
                  color: '#fff',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Gift size={16} /> Отдать
              </button>
            )}

            {(isGivenByMe || isBorrowedByMe) && (
              <button
                type="button"
                onClick={handleReturn}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 16px',
                  borderRadius: 10,
                  border: '1px solid rgba(128,128,128,0.3)',
                  background: 'transparent',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                <Undo2 size={16} /> Вернуть
              </button>
            )}

            {isOwnedByMe && !book.is_taken && (
              <button
                type="button"
                onClick={() => navigate(`/edit/${book.id}`)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 16px',
                  borderRadius: 10,
                  border: '1px solid rgba(128,128,128,0.3)',
                  background: 'transparent',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                <Edit size={16} /> Редактировать
              </button>
            )}

            {isOwnedByMe && !book.is_taken && onDeleteBook && (
              <button
                type="button"
                onClick={handleDelete}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 16px',
                  borderRadius: 10,
                  border: '1px solid rgba(248,113,113,0.4)',
                  background: 'transparent',
                  color: '#f87171',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Trash2 size={16} /> Удалить
              </button>
            )}

            {canCopy && (
              <button
                type="button"
                onClick={handleCopy}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 16px',
                  borderRadius: 10,
                  border: 'none',
                  background: 'linear-gradient(135deg, #7c3aed, #a855f7)',
                  color: '#fff',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Plus size={16} /> Добавить в мои книги
              </button>
            )}
          </div>
        </div>
      </div>

      <GiveBookModal
        open={giveOpen}
        books={books}
        lockBookId={book.id}
        onClose={() => setGiveOpen(false)}
        onSave={onUpdateBook}
      />
    </div>
  );
}