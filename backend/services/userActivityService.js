import UserActivity from '../models/UserActivity.js';

export const recordUserActivity = (user, type, details = '') => UserActivity.create({
  user,
  type,
  details,
});
