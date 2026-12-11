/**
 * Activity categories are free-form lower_snake_case keys (users can type their own).
 * These are suggested in the UI, in this order.
 */
export const DEFAULT_CATEGORIES = [
  'meeting',
  'code_review',
  'learning',
  'support',
  'documentation',
  'planning',
  'interview',
  'other',
];

export const CATEGORY_PATTERN = /^[a-z0-9_]+$/;
