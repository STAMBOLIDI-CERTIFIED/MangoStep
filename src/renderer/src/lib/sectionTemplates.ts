import type { SectionFieldInput } from '@shared/types'

export interface SectionTemplate {
  id: string
  label: string
  description: string
  icon: string
  color: string
  statusLabel: string
  statuses: { label: string; color: string }[]
  fields: SectionFieldInput[]
}

export const sectionTemplates: SectionTemplate[] = [
  {
    id: 'books',
    label: 'Книги',
    description: 'Автор, дата прочтения, оценка и вердикт.',
    icon: 'book',
    color: '#F5A524',
    statusLabel: 'Статус',
    statuses: [
      { label: 'Хочу прочитать', color: '#5B7CFF' },
      { label: 'Читаю', color: '#F5A524' },
      { label: 'Прочитано', color: '#3DD68C' },
      { label: 'Брошено', color: '#F45B69' },
    ],
    fields: [
      { label: 'Автор', type: 'text' },
      { label: 'Дата прочтения', type: 'date' },
    ],
  },
  {
    id: 'films',
    label: 'Фильмы',
    description: 'Режиссёр, год, дата просмотра и оценка.',
    icon: 'film',
    color: '#A78BFA',
    statusLabel: 'Статус',
    statuses: [
      { label: 'Хочу посмотреть', color: '#5B7CFF' },
      { label: 'Смотрю', color: '#F5A524' },
      { label: 'Просмотрено', color: '#3DD68C' },
      { label: 'Брошено', color: '#F45B69' },
    ],
    fields: [
      { label: 'Режиссёр', type: 'text' },
      { label: 'Год', type: 'number' },
      { label: 'Дата просмотра', type: 'date' },
    ],
  },
  {
    id: 'games',
    label: 'Игры',
    description: 'Платформа, часы, год и дата прохождения.',
    icon: 'gamepad',
    color: '#22D3EE',
    statusLabel: 'Статус',
    statuses: [
      { label: 'Хочу поиграть', color: '#5B7CFF' },
      { label: 'Играю', color: '#F5A524' },
      { label: 'Пройдено', color: '#3DD68C' },
      { label: 'Брошено', color: '#F45B69' },
    ],
    fields: [
      {
        label: 'Платформа',
        type: 'select',
        options: ['PC', 'PlayStation', 'Xbox', 'Nintendo Switch', 'Mobile'],
      },
      { label: 'Год', type: 'number' },
      { label: 'Часов', type: 'number' },
      { label: 'Дата прохождения', type: 'date' },
    ],
  },
  {
    id: 'places',
    label: 'Места',
    description: 'Город, страна, дата посещения и ссылка.',
    icon: 'map-pin',
    color: '#3DD68C',
    statusLabel: 'Статус',
    statuses: [
      { label: 'Хочу посетить', color: '#5B7CFF' },
      { label: 'Планирую', color: '#F5A524' },
      { label: 'Посетил', color: '#3DD68C' },
    ],
    fields: [
      { label: 'Город', type: 'text' },
      { label: 'Страна', type: 'text' },
      { label: 'Дата посещения', type: 'date' },
      { label: 'Ссылка', type: 'url' },
    ],
  },
  {
    id: 'recipes',
    label: 'Рецепты',
    description: 'Источник, время, порции и ингредиенты.',
    icon: 'coffee',
    color: '#FB923C',
    statusLabel: 'Статус',
    statuses: [
      { label: 'Хочу приготовить', color: '#5B7CFF' },
      { label: 'Готовлю', color: '#F5A524' },
      { label: 'Приготовлено', color: '#3DD68C' },
    ],
    fields: [
      { label: 'Источник', type: 'url' },
      { label: 'Минут', type: 'number' },
      { label: 'Порций', type: 'number' },
      { label: 'Ингредиенты', type: 'longtext' },
    ],
  },
  {
    id: 'blank',
    label: 'Пустой',
    description: 'Только базовые поля: название, обложка, статус, оценка, вердикт.',
    icon: 'folder',
    color: '#5B7CFF',
    statusLabel: 'Статус',
    statuses: [
      { label: 'Хочу', color: '#5B7CFF' },
      { label: 'В процессе', color: '#F5A524' },
      { label: 'Готово', color: '#3DD68C' },
    ],
    fields: [],
  },
]
