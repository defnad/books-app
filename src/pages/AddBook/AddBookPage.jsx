import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import './AddBookPage.css';

export function AddBookPage({ onAddBook }) {
  const navigate = useNavigate();

  const [cover, setCover] = useState('');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [year, setYear] = useState('');
  const [genre, setGenre] = useState('');
  const [language, setLanguage] = useState('');
  const [pages, setPages] = useState('');
  const [description, setDescription] = useState('');
  const [isRecommended, setIsRecommended] = useState(false); // чекбокс

  const isFormValid = title.trim() !== '';

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!isFormValid) return;

    const newBook = {
      cover: cover.trim(),
      title: title.trim(),
      author: author.trim(),
      year: year.trim(),
      genre: genre.trim(),
      language: language.trim(),
      pages: pages.trim(),
      description: description.trim(),
      isRecommended: isRecommended, // отправляем с большой буквы
    };

  

    onAddBook(newBook);

    // Сброс
    setCover('');
    setTitle('');
    setAuthor('');
    setYear('');
    setGenre('');
    setLanguage('');
    setPages('');
    setDescription('');
    setIsRecommended(false);

    navigate('/');
  };

  return (
    <div className="addbook-pageContainer">
      <button type="button" className="back-btn" onClick={() => navigate('/')}>
        <ArrowLeft size={18} />
        <span>Назад</span>
      </button>

      <div className="pageContainer">
        <h2>Добавление книги</h2>

        <form className="bookForm" onSubmit={handleSubmit}>
          {/* Название */}
          <div className="formGroup">
            <label htmlFor="title">Название вашей книги *</label>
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

          {/* Автор */}
          <div className="formGroup">
            <label htmlFor="author">Автор</label>
            <input
              type="text"
              id="author"
              placeholder="Например: Михаил Булгаков"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="inputField"
            />
          </div>

          {/* Обложка */}
          <div className="formGroup">
            <label htmlFor="cover">Ссылка на обложку (URL)</label>
            <input
              type="url"
              id="cover"
              placeholder="https://example.com/cover.jpg"
              value={cover}
              onChange={(e) => setCover(e.target.value)}
              className="inputField"
            />
          </div>

          {/* Год и жанр */}
          <div style={{ display: 'flex', gap: '1rem' }}>
            <div className="formGroup" style={{ flex: 1 }}>
              <label htmlFor="year">Год издания</label>
              <input
                type="number"
                id="year"
                placeholder="1933"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="inputField"
              />
            </div>
            <div className="formGroup" style={{ flex: 1 }}>
              <label htmlFor="genre">Жанр</label>
              <input
                type="text"
                id="genre"
                placeholder="Например: Роман"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="inputField"
              />
            </div>
          </div>

          {/* Язык и страницы */}
          <div style={{ display: 'flex', gap: '1rem' }}>
            <div className="formGroup" style={{ flex: 1 }}>
              <label htmlFor="language">Язык</label>
              <input
                type="text"
                id="language"
                placeholder="Русский"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="inputField"
              />
            </div>
            <div className="formGroup" style={{ flex: 1 }}>
              <label htmlFor="pages">Количество страниц</label>
              <input
                type="number"
                id="pages"
                placeholder="350"
                value={pages}
                onChange={(e) => setPages(e.target.value)}
                className="inputField"
              />
            </div>
          </div>

          {/* Описание */}
          <div className="formGroup">
            <label htmlFor="description">Описание</label>
            <textarea
              id="description"
              rows="4"
              placeholder="Краткое описание книги..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="inputField"
            />
          </div>

          {/* ⭐ Чекбокс */}
          <div className="formGroup checkbox-group">
            <label htmlFor="isRecommended">
              <input
                type="checkbox"
                id="isRecommended"
                checked={isRecommended}
                onChange={(e) => setIsRecommended(e.target.checked)}
              />
              Добавить книгу в рекомендации
            </label>
          </div>

          <button type="submit" className="submitBtn" disabled={!isFormValid}>
            Добавить книгу
          </button>
        </form>
      </div>
    </div>
  );
}