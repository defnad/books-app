import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useCookies } from 'react-cookie';
import {
  ArrowLeft,
  BookOpen,
  Gift,
  Undo2,
  Trash2,
} from 'lucide-react';
import { GiveBookModal } from '../Catalog/GiveBookModal';

const formatDate = (iso) => {
  if (!iso) return '';
  const parts = String(iso).split('-');
  if (parts.length === 3) return `${parts[2]}.${parts[1]}.${parts[0]}`;
  return iso;
};

export function BookPage({ books = [], onUpdateBook, onDeleteBook }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [cookies] = useCookies(['userId']);
  const currentUserId = cookies.userId;

  const [giveOpen, setGiveOpen] = useState(false);

  const book = books.find((b) => String(b.id) === String(id));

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
    book.cover || book.image || book.cover_url || book.image_url || '';

  const isOwnedByMe =
    String(book.owner_id ?? book.user_id ?? '') === String(currentUserId);
  const isGivenByMe = isOwnedByMe && Boolean(book.is_taken);
  const isBorrowedByMe = Boolean(book.is_borrowed) && !isOwnedByMe;
  const canGive = isOwnedByMe && !book.is_taken && !book.is_borrowed;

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

  const recipient =
    book.given_to_username ||
    book.given_to_name ||
    book.given_to_email ||
    '';
  const owner =
    book.borrowed_from_username || book.borrowed_from_name || '';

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
  }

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
            width: 220,
            height: 300,
            borderRadius: 14,
            background: 'rgba(128,128,128,0.15)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            overflow: 'hidden',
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

          {book.author && (
            <p style={{ margin: '0 0 12px', fontSize: 16, opacity: 0.8 }}>
              {book.author}
            </p>
          )}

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
          {isBorrowedByMe && owner && (
            <p style={{ margin: '4px 0', fontSize: 14 }}>
              От: <strong>{owner}</strong>
            </p>
          )}
          {isBorrowedByMe && book.return_date && (
            <p style={{ margin: '4px 0', fontSize: 14 }}>
              До: <strong>{formatDate(book.return_date)}</strong>
            </p>
          )}

          {book.release_year && (
            <p style={{ margin: '8px 0', fontSize: 14, opacity: 0.8 }}>
              Год издания: {book.release_year}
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
                  background: 'linear-gradient(135deg, #6366f1, #7c3aed)',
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