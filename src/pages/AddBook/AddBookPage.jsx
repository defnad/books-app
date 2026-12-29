import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import './AddBookPage.css';

const LANGUAGES = [
  'Русский', 'Английский', 'Французский', 'Немецкий', 'Испанский',
  'Итальянский', 'Португальский', 'Китайский', 'Японский', 'Корейский',
  'Арабский', 'Турецкий', 'Польский', 'Украинский', 'Белорусский',
  'Казахский', 'Нидерландский', 'Шведский', 'Норвежский', 'Датский',
  'Финский', 'Чешский', 'Греческий', 'Иврит', 'Хинди', 'Вьетнамский',
  'Тайский',
];

const GENRES = [
  'Классика', 'Роман', 'Фантастика', 'Фэнтези', 'Научная фантастика',
  'Детектив', 'Триллер', 'Ужасы', 'Мистика', 'Приключения',
  'Исторический роман', 'Нон-фикшн', 'Биография', 'Мемуары', 'История',
  'Психология', 'Философия', 'Научпоп', 'Поэзия', 'Драма', 'Комедия',
  'Сатира', 'Детская литература', 'Подростковая литература',
  'Саморазвитие', 'Бизнес', 'Комиксы', 'Манга', 'Кулинария',
  'Путешествия', 'Религия', 'Эзотерика',
];

function SearchableSelect({ id, label, value, onChange, options, placeholder }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value || '');
  const wrapperRef = useRef(null);

  useEffect(() => {
    setQuery(value || '');
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const q = (query || '').trim().toLowerCase();
  const filtered = q
    ? options.filter((opt) => opt.toLowerCase().includes(q))
    : options;

  return (
    <div
      className="formGroup"
      ref={wrapperRef}
      style={{ position: 'relative' }}
    >
      <label htmlFor={id}>{label}</label>
      <input
        type="text"
        id={id}
        value={query}
        placeholder={placeholder}
        className="inputField"
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          const val = e.target.value;
          setQuery(val);
          onChange(val);
          setOpen(true);
        }}
      />

      {open && (
        <div className="searchable-dropdown">
          {filtered.length === 0 ? (
            <div className="searchable-empty">
              Ничего не найдено — можно оставить свой вариант
            </div>
          ) : (
            filtered.map((opt) => (
              <button
                type="button"
                key={opt}
                className={`searchable-option ${
                  opt === value ? 'selected' : ''
                }`}
                onClick={() => {
                  setQuery(opt);
                  onChange(opt);
                  setOpen(false);
                }}
              >
                {opt}
              </button>
            ))
          )}
        </div>
      )}

      <style>{`
        .searchable-dropdown{position:absolute;top:100%;left:0;right:0;max-height:210px;overflow-y:auto;background:#fff;color:#1f2937;border:1px solid rgba(128,128,128,.35);border-radius:10px;margin-top:4px;z-index:1000;box-shadow:0 10px 26px rgba(0,0,0,.22);}
        body.dark-theme .searchable-dropdown,html.dark-theme .searchable-dropdown{background:#181c26;color:#f3f4f6;border-color:rgba(255,255,255,.15);}
        .searchable-option{display:block;width:100%;text-align:left;padding:9px 12px;background:transparent;border:none;border-bottom:1px solid rgba(128,128,128,.12);color:inherit;cursor:pointer;font-size:14px;}
        .searchable-option:last-child{border-bottom:none;}
        .searchable-option:hover,.searchable-option.selected{background:rgba(99,102,241,.15);}
        .searchable-empty{padding:10px 12px;font-size:13px;opacity:.75;}
      `}</style>
    </div>
  );
}

export function AddBookPage({ onAddBook }) {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [year, setYear] = useState('');
  const [cover, setCover] = useState('');
  const [language, setLanguage] = useState('');
  const [genre, setGenre] = useState('');

  const isFormValid = title.trim() !== '';

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!isFormValid) return;

    onAddBook({
      title: title.trim(),
      author: author.trim(),
      year: year.trim(),
      cover: cover.trim(),
      language: language.trim(),
      genre: genre.trim(),
    });

    setTitle('');
    setAuthor('');
    setYear('');
    setCover('');
    setLanguage('');
    setGenre('');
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
            <label htmlFor="title">
              {t('addBook.bookTitle', 'Название вашей книги *')}
            </label>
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
            <label htmlFor="cover">
              {t('addBook.cover', 'Ссылка на обложку (URL)')}
            </label>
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

          <div style={{ display: 'flex', gap: '1rem' }}>
            <div style={{ flex: 1 }}>
              <SearchableSelect
                id="language"
                label={t('addBook.language', 'Язык')}
                value={language}
                onChange={setLanguage}
                options={LANGUAGES}
                placeholder={t(
                  'addBook.langPlaceholder',
                  'Начните вводить язык...'
                )}
              />
            </div>
            <div style={{ flex: 1 }}>
              <SearchableSelect
                id="genre"
                label={t('addBook.genre', 'Жанр')}
                value={genre}
                onChange={setGenre}
                options={GENRES}
                placeholder={t(
                  'addBook.genrePlaceholder',
                  'Начните вводить жанр...'
                )}
              />
            </div>
          </div>

          <button type="submit" className="submitBtn" disabled={!isFormValid}>
            {t('addBook.submit', 'Добавить книгу')}
          </button>
        </form>
      </div>
    </div>
  );
}