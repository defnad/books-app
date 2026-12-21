import React, { useState, useCallback } from 'react';
import { Routes, Route } from 'react-router-dom';
import { useCookies } from 'react-cookie';
import './App.css';

import { useBooks } from './context/useBooks';
import { ProtectedRoute } from './components/ProtectedRoute/ProtectedRoute';

import { CatalogPage } from './pages/Catalog/CatalogPage';
import { BookPage } from './pages/Book/BookPage';
import { ProfilePage } from './pages/Profile/ProfilePage';
import { SettingsPage } from './pages/Settings/SettingsPage';
import { AddBookPage } from './pages/AddBook/AddBookPage';
import LoginPage from './pages/Login/LoginPage';
import RegisterPage from './pages/Register/RegisterPage';
import { EditBookPage } from './pages/EditBookPage/EditBookPage';
import { UserProfilePage } from './pages/UserProfilePage';

function App() {
  const [searchQuery, setSearchQuery] = useState('');
  const [cookies] = useCookies(['userId']);
  const userId = cookies.userId;

  const {
    books = [],
    handleAddBook,
    handleDeleteBook,
    handleUpdateBook,
  } = useBooks(userId);

  const wrappedUpdateBook = useCallback(
    (bookId, updates = {}) => {
      const target = books.find((b) => String(b.id) === String(bookId));
      const realId = target ? target.id : bookId;
      return handleUpdateBook(realId, updates);
    },
    [books, handleUpdateBook]
  );

  const wrappedDeleteBook = useCallback(
    (bookId) => {
      const target = books.find((b) => String(b.id) === String(bookId));
      const realId = target ? target.id : bookId;
      return handleDeleteBook(realId);
    },
    [books, handleDeleteBook]
  );

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route
        element={
          <ProtectedRoute
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
          />
        }
      >
        <Route
          path="/"
          element={
            <CatalogPage
              books={books}
              onDeleteBook={wrappedDeleteBook}
              onUpdateBook={wrappedUpdateBook}
              searchQuery={searchQuery}
            />
          }
        />
        <Route
          path="/book/:id"
          element={<BookPage books={books} onUpdateBook={wrappedUpdateBook} />}
        />
        <Route path="/settings" element={<SettingsPage books={books} />} />
        <Route
          path="/addbook"
          element={<AddBookPage onAddBook={handleAddBook} />}
        />
        <Route
          path="/edit/:id"
          element={
            <EditBookPage books={books} onUpdateBook={wrappedUpdateBook} />
          }
        />
        <Route
          path="/profile"
          element={
            <ProfilePage books={books} onUpdateBook={wrappedUpdateBook} />
          }
        />
        <Route
          path="/user/:id"
          element={<UserProfilePage books={books} />}
        />
      </Route>
    </Routes>
  );
}

export default App;