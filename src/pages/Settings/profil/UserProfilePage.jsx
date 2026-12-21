import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useCookies } from 'react-cookie';
import { ArrowLeft, BookOpen, User as UserIcon } from 'lucide-react';
import './UserProfilePage.css';

const API_URL = '/api';

// Пробуем несколько возможных путей для книг пользователя
const fetchUserBooks = async (userId, sessionId) => {
  const urls = [
    `${API_URL}/books?user_id=${userId}`,
    `${API_URL}/books?userId=${userId}`,
    `${API_URL}/user/${userId}/books`,
    `${API_URL}/users/${userId}/books`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: sessionId ? { SessionID: sessionId } : {},
      });
      if (res.ok) {
        const data = await res.json();
        // Может прийти массив или объект { books: [...] }
        return Array.isArray(data) ? data : data.books || [];
      }
      // 404 — пробуем следующий
      if (res.status !== 404) {
        throw new Error(`Ошибка загрузки книг: ${res.status}`);
      }
    } catch (e) {
      // сеть/исключение — пробуем дальше
    }
  }
  return [];
};

const fetchUserInfo = async (userId, sessionId) => {
  try {
    const res = await fetch(`${API_URL}/users`, {
      headers: sessionId ? { SessionID: sessionId } : {},
    });
    if (!res.ok) return null;
    const data = await res.json();
    const list = Array.isArray(data) ? data : data.users || [];
    return list.find((u) => String(u.id) === String(userId)) || null;
  } catch {
    return null;
  }
};

export function UserProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [cookies] = useCookies(['sessionId']);
  const sessionId = cookies.sessionId;

  const [userInfo, setUserInfo] = useState(null);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [info, userBooks] = await Promise.all([
          fetchUserInfo(id, sessionId),
          fetchUserBooks(id, sessionId),
        ]);
        if (!cancelled) {
          setUserInfo(info);
          setBooks(userBooks);
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [id, sessionId]);

  const statusOf = (book) => {
    if (book.is_taken) return 'Отдана другу';
    if (book.is_borrowed) return 'Взята почитать';
    return 'На полке';
  };

  return (
    <div className="settings-container" style={{ padding: '24px' }}>
      <button
        type="button"
        className="export-btn secondary"
        onClick={() => navigate(-1)}
        style={{ marginBottom: '16px' }}
      >
        <ArrowLeft size={16} /> Назад
      </button>

      <div className="book-card settings-card" style={{ marginBottom: '20px' }}>
        <div className="card-section-header">
          <UserIcon size={18} />
          <h2 className="settings-title">Профиль пользователя</h2>
        </div>

        {loading ? (
          <p className="setting-desc">Загружаем данные...</p>
        ) : error ? (
          <p style={{ color: 'red' }}>{error}</p>
        ) : (
          <>
            <p className="setting-desc" style={{ marginBottom: '6px' }}>
              Юз / имя: <strong>{userInfo?.name || 'неизвестно'}</strong>
            </p>
            {userInfo?.email && (
              <p className="setting-desc" style={{ marginBottom: '0' }}>
                Почта: {userInfo.email}
              </p>
            )}
          </>
        )}
      </div>

      <div className="book-card settings-card">
        <div className="card-section-header">
          <BookOpen size={18} />
          <h2 className="settings-title">Книги пользователя</h2>
        </div>

        {loading && <p className="setting-desc">Загружаем книги...</p>}

        {!loading && !error && books.length === 0 && (
          <p className="setting-desc">У этого пользователя пока нет книг.</p>
        )}

        {!loading && books.length > 0 && (
          <ul style={{ paddingLeft: '18px', margin: 0 }}>
            {books.map((book) => (
              <li key={book.id} style={{ marginBottom: '8px' }}>
                <Link to={`/book/${book.id}`}>
                  <strong>{book.title}</strong>
                </Link>
                {book.author ? ` — ${book.author}` : ''}{' '}
                <span style={{ opacity: 0.7 }}>({statusOf(book)})</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}