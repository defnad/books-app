import { useState, useEffect } from 'react';
import { useCookies } from 'react-cookie';

export function useBooks(userId) {
  const [cookies] = useCookies([
    'sessionId',
    'userId',
    'userName',
    'userUsername',
    'userEmail',
  ]);

  const effectiveUserId = userId || cookies.userId;
  const getKey = (id) => (id || id === 0 ? `books_${id}` : null);

  const loadBooksForUser = (id) => {
    const key = getKey(id);
    if (!key) return [];
    try {
      const stored = localStorage.getItem(key);
      if (!stored) return [];
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const saveBooksForUser = (id, list) => {
    const key = getKey(id);
    if (!key) return;
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch {
      // ignore
    }
  };

  const notifyBooksUpdated = (targetUserId) => {
    try {
      window.dispatchEvent(
        new CustomEvent('books-updated', { detail: { userId: targetUserId } })
      );
      window.dispatchEvent(new Event('storage'));
    } catch {
      // ignore
    }
  };

  const [books, setBooks] = useState(() => loadBooksForUser(effectiveUserId));

  // Загрузка при смене пользователя
  useEffect(() => {
    setBooks(loadBooksForUser(effectiveUserId));
  }, [effectiveUserId]);

  // Обновление при изменениях в localStorage / из другой вкладки
  useEffect(() => {
    const handleExternalUpdate = (e) => {
      if (
        e?.detail?.userId &&
        String(e.detail.userId) !== String(effectiveUserId)
      ) {
        return;
      }
      setBooks(loadBooksForUser(effectiveUserId));
    };

    window.addEventListener('books-updated', handleExternalUpdate);
    window.addEventListener('storage', handleExternalUpdate);

    return () => {
      window.removeEventListener('books-updated', handleExternalUpdate);
      window.removeEventListener('storage', handleExternalUpdate);
    };
  }, [effectiveUserId]);

  const handleAddBook = (newBook) => {
    const bookWithId = { ...newBook, id: newBook?.id ?? Date.now() };
    setBooks((prev) => {
      const next = [...prev, bookWithId];
      saveBooksForUser(effectiveUserId, next);
      return next;
    });
  };

  const handleDeleteBook = (id) => {
    if (!window.confirm('Вы уверены, что хотите удалить эту книгу?')) return;

    const currentBooks = loadBooksForUser(effectiveUserId);
    const targetBook = currentBooks.find((b) => String(b.id) === String(id));

    const nextCurrent = currentBooks.filter((b) => String(b.id) !== String(id));
    saveBooksForUser(effectiveUserId, nextCurrent);
    setBooks(nextCurrent);

    if (targetBook?.is_taken && targetBook.given_to_id) {
      // Удаляем копию у получателя
      const recipientId = targetBook.given_to_id;
      if (String(recipientId) !== String(effectiveUserId)) {
        const recipientBooks = loadBooksForUser(recipientId);
        const filtered = recipientBooks.filter(
          (b) => !(String(b.id) === String(id) && (b.is_borrowed || b.borrowed_from_id))
        );
        saveBooksForUser(recipientId, filtered);
        notifyBooksUpdated(recipientId);
      }
    }

    if (targetBook?.is_borrowed && targetBook.borrowed_from_id) {
      // Возвращаем книгу владельцу на полку
      const ownerId = targetBook.borrowed_from_id;
      if (String(ownerId) !== String(effectiveUserId)) {
        const ownerBooks = loadBooksForUser(ownerId);
        const nextOwner = ownerBooks.map((b) => {
          if (String(b.id) === String(id)) {
            return {
              ...b,
              is_taken: false,
              given_to_id: null,
              given_to_username: '',
              given_to_name: '',
              given_to_email: '',
              return_date: '',
            };
          }
          return b;
        });
        saveBooksForUser(ownerId, nextOwner);
        notifyBooksUpdated(ownerId);
      }
    }
  };

  const handleUpdateBook = (id, updates = {}) => {
    const currentBooks = loadBooksForUser(effectiveUserId);
    const prevBook = currentBooks.find((b) => String(b.id) === String(id));
    const updatedBook = prevBook
      ? { ...prevBook, ...updates }
      : { id, ...updates };

    // Случай 1: получатель возвращает взятую книгу (is_borrowed: false)
    if (updates.is_borrowed === false && prevBook?.borrowed_from_id) {
      // Убираем книгу из списка получателя
      const nextCurrent = currentBooks.filter((b) => String(b.id) !== String(id));
      saveBooksForUser(effectiveUserId, nextCurrent);
      setBooks(nextCurrent);

      // Владельцу возвращаем статус «На полке»
      const ownerId = prevBook.borrowed_from_id;
      if (String(ownerId) !== String(effectiveUserId)) {
        const ownerBooks = loadBooksForUser(ownerId);
        const nextOwner = ownerBooks.map((b) => {
          if (String(b.id) === String(id)) {
            return {
              ...b,
              is_taken: false,
              given_to_id: null,
              given_to_username: '',
              given_to_name: '',
              given_to_email: '',
              return_date: '',
            };
          }
          return b;
        });
        saveBooksForUser(ownerId, nextOwner);
        notifyBooksUpdated(ownerId);
      }
      return;
    }

    // Обычное обновление у текущего пользователя
    const nextCurrent = currentBooks.map((b) =>
      String(b.id) === String(id) ? updatedBook : b
    );
    saveBooksForUser(effectiveUserId, nextCurrent);
    setBooks(nextCurrent);

    // Случай 2: отдаём книгу другому пользователю (is_taken: true + given_to_id)
    if (updates.is_taken === true && updates.given_to_id) {
      const recipientId = updates.given_to_id;
      if (String(recipientId) !== String(effectiveUserId)) {
        const recipientBooks = loadBooksForUser(recipientId);
        const filtered = recipientBooks.filter(
          (b) => !(String(b.id) === String(id) && (b.is_borrowed || b.borrowed_from_id))
        );

        const myName =
          cookies.userName || localStorage.getItem('profileName') || '';
        const myUsername =
          cookies.userUsername ||
          localStorage.getItem('profileUsername') ||
          '';

        const borrowedCopy = {
          ...updatedBook,
          id: updatedBook.id,
          is_taken: false,
          is_borrowed: true,
          borrowed_from_id: effectiveUserId,
          borrowed_from_username: myUsername || myName || `@user${effectiveUserId}`,
          borrowed_from_name: myName || myUsername || '',
        };

        saveBooksForUser(recipientId, [...filtered, borrowedCopy]);
        notifyBooksUpdated(recipientId);
      }
    }

    // Случай 3: владелец забирает книгу из «Отдано» обратно на полку
    if (
      updates.is_taken === false &&
      prevBook?.given_to_id &&
      String(prevBook.given_to_id) !== String(effectiveUserId)
    ) {
      const recipientId = prevBook.given_to_id;
      const recipientBooks = loadBooksForUser(recipientId);
      const filtered = recipientBooks.filter(
        (b) => !(String(b.id) === String(id) && (b.is_borrowed || b.borrowed_from_id))
      );
      saveBooksForUser(recipientId, filtered);
      notifyBooksUpdated(recipientId);
    }
  };

  return {
    books,
    handleAddBook,
    handleDeleteBook,
    handleUpdateBook,
  };
}