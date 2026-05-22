/**
 * @fileOverview This file formerly contained a mock database for prototyping.
 * It has been emptied as the application now relies exclusively on Firebase Firestore.
 */

import { User } from './types';

// Remaining utility for legacy compatibility if needed, but primarily empty.
export const getCurrentUser = () => {
  if (typeof window === 'undefined') return null;
  const user = localStorage.getItem('curiosity_auth');
  return user ? JSON.parse(user) as User : null;
};

export const logoutMock = () => {
  localStorage.removeItem('curiosity_auth');
};
