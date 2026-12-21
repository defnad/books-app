import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import './EditBookPage.css';

export function EditBookPage({ books, onUpdateBook }) {
  const navigate = useNavigate();
  const { id } = useParams();
  const book = books.find((b) => b.id === parseInt(id));

  const [cover, setCover] = useState('');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [year, setYear] = useState('');
  const [genre, setGenre] = useState('');
  const [language, setLanguage] = useState('');
  const [pages, setPages] = useState('');
  const [description, setDescription] = useState('');
  const [isRecommended, setIsRecommended] = useState(false);

  useEffect(() => {
    if (book) {
      setCover(book.cover || '');
      setTitle(book.title || '');
      setAuthor(book.author || '');
      setYear(book.year || '');
      setGenre(book.genre || '');
      setLanguage(book.language || '');
      setPages(book.pages || '');
      setDescription(book.description || '');
      setIsRecommended(book.is_recommended || book.isRecommended || false);
    }
  }, [book]);

  if (!book) {
    return <div>Книга не найдена</div>;
  }

  const isFormValid = title.trim() !== '';

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!isFormValid) return;

    const updatedBook = {
      ...book,
      cover: cover.trim(),
      title: title.trim(),
      author: author.trim(),
      year: year.trim(),
      genre: genre.trim(),
      language: language.trim(),
      pages: pages.trim(),
      description: description.trim(),
      is_recommended: isRecommended, // отправляем на сервер с подчёркиванием
    };



    onUpdateBook(updatedBook);
    navigate('/');
  };

  return (
    <div className="editbook-pageContainer">
      <button type="button" className="back-btn" onClick={() => navigate('/')}>
        <ArrowLeft size={18} />
        <span>Назад</span>
      </button>

      <div className="pageContainer">
        <h2>Редактирование книги</h2>

        <form className="bookForm" onSubmit={handleSubmit}>
          <div className="formGroup">
            <label htmlFor="title">Название книги *</label>
            <input
              type="text"
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="inputField"
              required
            />
          </div>

          <div className="formGroup">
            <label htmlFor="author">Автор</label>
            <input
              type="text"
              id="author"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="inputField"
            />
          </div>

          <div className="formGroup">
            <label htmlFor="cover">Ссылка на обложку (URL)</label>
            <input
              type="url"
              id="cover"
              value={cover}
              onChange={(e) => setCover(e.target.value)}
              className="inputField"
            />
          </div>

          <div style={{ display: 'flex', gap: '1rem' }}>
            <div className="formGroup" style={{ flex: 1 }}>
              <label htmlFor="year">Год издания</label>
              <input
                type="number"
                id="year"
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
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="inputField"
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: '1rem' }}>
            <div className="formGroup" style={{ flex: 1 }}>
              <label htmlFor="language">Язык</label>
              <input
                type="text"
                id="language"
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
                value={pages}
                onChange={(e) => setPages(e.target.value)}
                className="inputField"
              />
            </div>
          </div>

          <div className="formGroup">
            <label htmlFor="description">Описание</label>
            <textarea
              id="description"
              rows="4"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="inputField"
            />
          </div>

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
            Сохранить изменения
          </button>
        </form>
      </div>
    </div>
  );
}