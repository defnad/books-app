import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import './AddBookPage.css';

export function AddBookPage({ onAddBook }) {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [year, setYear] = useState('');
  const [cover, setCover] = useState('');

  const isFormValid = title.trim() !== '';

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!isFormValid) return;

    onAddBook({
      title: title.trim(),
      author: author.trim(),
      year: year.trim(),
      cover: cover.trim(),
    });

    setTitle('');
    setAuthor('');
    setYear('');
    setCover('');
    navigate('/');
  };

  return (
    <div className="addbook-pageContainer">
      <button type="button" className="back-btn" onClick={() => navigate('/')}>
        <ArrowLeft size={18} />
        <span>{t('common.back', 'Назад')}</span>
      </button>

      <div className="pageContainer">
        <h2>{t('addBook.title', 'Добавление книги')}</h2>

        <form className="bookForm" onSubmit={handleSubmit}>
          <div className="formGroup">
            <label htmlFor="title">{t('addBook.bookTitle', 'Название вашей книги *')}</label>
            <input
              type="text"
              id="title"
              placeholder="Например: Мастер и Маргарита"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="inputField"
              autoFocus
              required
            />
          </div>

          <div className="formGroup">
            <label htmlFor="author">{t('addBook.author', 'Автор')}</label>
            <input
              type="text"
              id="author"
              placeholder="Например: Михаил Булгаков"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="inputField"
            />
          </div>

          <div className="formGroup">
            <label htmlFor="cover">{t('addBook.cover', 'Ссылка на обложку (URL)')}</label>
            <input
              type="url"
              id="cover"
              placeholder="https://example.com/cover.jpg"
              value={cover}
              onChange={(e) => setCover(e.target.value)}
              className="inputField"
            />
          </div>

          <div className="formGroup">
            <label htmlFor="year">{t('addBook.year', 'Год издания')}</label>
            <input
              type="number"
              id="year"
              placeholder="1933"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="inputField"
            />
          </div>

          <button type="submit" className="submitBtn" disabled={!isFormValid}>
            {t('addBook.submit', 'Добавить книгу')}
          </button>
        </form>
      </div>
    </div>
  );
}