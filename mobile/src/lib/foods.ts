import type { Food } from '@/data/progress';
import type { Enums } from './database.types';

export const MEALS: Record<Enums<'meal_kind'>, string> = { breakfast: 'Завтрак', lunch: 'Обед', snack: 'Перекус', dinner: 'Ужин' };

const food = (name: string, kcal: number, protein: number, fat: number, carbs: number): Food => ({ name, kcal, protein, fat, carbs });

/** Частые продукты на обычную порцию. Значения приблизительные, своё блюдо вводится вручную. */
export const FOODS: Food[] = [
  food('Куриная грудка, 200 г', 330, 62, 7, 0),
  food('Рис отварной, 150 г', 195, 4, 0, 43),
  food('Гречка, 150 г', 165, 6, 2, 32),
  food('Яйца, 3 шт', 230, 19, 16, 1),
  food('Творог 5%, 200 г', 240, 34, 10, 6),
  food('Овсянка, 80 г', 300, 10, 5, 54),
  food('Банан', 105, 1, 0, 27),
  food('Протеиновый коктейль', 130, 25, 2, 3),
  food('Лосось, 150 г', 310, 30, 20, 0),
  food('Греческий йогурт, 150 г', 130, 15, 4, 8),
  food('Орехи, 30 г', 185, 5, 16, 5),
  food('Авокадо', 240, 3, 22, 12),
  food('Цельнозерновой хлеб, 2 ломтя', 160, 8, 2, 28),
  food('Говядина, 150 г', 375, 39, 24, 0),
  food('Овощной салат', 90, 2, 6, 8),
  food('Паста, 200 г', 310, 11, 2, 62),
];
