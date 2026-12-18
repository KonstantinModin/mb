import { ApiError } from './api-route';

export const invalid: (field: string, message: string) => never = (field, message) => {
  throw new ApiError(400, 'INVALID_INPUT', message, field);
};

export const record = (value: unknown): Record<string, unknown> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    invalid('body', 'Expected a JSON object.');
  }
  return value as Record<string, unknown>;
};

export const text = (value: unknown, field: string, maximumLength: number): string => {
  if (typeof value !== 'string' || value.includes('\0') || !value.trim() || value.trim().length > maximumLength) {
    invalid(field, `${field} must contain between 1 and ${maximumLength} characters.`);
  }
  return value.trim();
};

export const integer = (value: unknown, field: string, minimum: number, maximum: number): number => {
  const number = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isInteger(number) || number < minimum || number > maximum) {
    invalid(field, `${field} must be a whole number between ${minimum} and ${maximum}.`);
  }
  return number;
};

export const tagList = (value: unknown): string[] => {
  if (!Array.isArray(value) || value.length > 20) invalid('tags', 'Provide up to 20 tags.');
  const tags = new Map<string, string>();
  for (const rawTag of value) {
    const tag = text(rawTag, 'tags', 100);
    const key = tag.toLowerCase();
    if (!tags.has(key)) tags.set(key, tag);
  }
  return [...tags.values()];
};

export const calendarDate = (value: unknown, field: string): string => {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) {
    invalid(field, 'Use YYYY-MM-DD.');
  }
  const timestamp = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(timestamp.getTime()) || timestamp.toISOString().slice(0, 10) !== value) {
    invalid(field, 'Enter a valid calendar date.');
  }
  return value;
};
