import {
  BookOpen,
  Camera,
  Coffee,
  Dumbbell,
  Film,
  Folder,
  Gamepad2,
  Headphones,
  MapPin,
  Music2,
  Palette,
  Plane,
  Star,
  Trophy,
  Tv,
  type LucideIcon,
} from 'lucide-react'

export const sectionIcons: { id: string; label: string; icon: LucideIcon }[] = [
  { id: 'book', label: 'Книга', icon: BookOpen },
  { id: 'film', label: 'Фильм', icon: Film },
  { id: 'tv', label: 'Сериал', icon: Tv },
  { id: 'music', label: 'Музыка', icon: Music2 },
  { id: 'headphones', label: 'Аудио', icon: Headphones },
  { id: 'gamepad', label: 'Игры', icon: Gamepad2 },
  { id: 'map-pin', label: 'Места', icon: MapPin },
  { id: 'plane', label: 'Поездки', icon: Plane },
  { id: 'trophy', label: 'Достижения', icon: Trophy },
  { id: 'camera', label: 'Фото', icon: Camera },
  { id: 'palette', label: 'Творчество', icon: Palette },
  { id: 'coffee', label: 'Рецепты', icon: Coffee },
  { id: 'dumbbell', label: 'Спорт', icon: Dumbbell },
  { id: 'star', label: 'Избранное', icon: Star },
  { id: 'folder', label: 'Другое', icon: Folder },
]

export const SectionIcon = ({
  name,
  className,
}: {
  name: string
  className?: string
}): React.JSX.Element => {
  const Icon = sectionIcons.find((item) => item.id === name)?.icon ?? Folder
  return <Icon className={className} />
}
