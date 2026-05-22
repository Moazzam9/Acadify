'use client';

import { Firestore, doc, getDoc, updateDoc, increment, setDoc } from 'firebase/firestore';

/**
 * Utility to grant XP to a student and handle potential leveling up.
 * XP is awarded for:
 * - Quiz completions (Attempt + Score based)
 * - Attendance (Marked 'present')
 */
export async function grantXp(firestore: Firestore, userId: string, amount: number) {
  if (!firestore || !userId) return;

  const profileRef = doc(firestore, 'userGamificationProfiles', userId);
  
  try {
    const snap = await getDoc(profileRef);
    
    if (!snap.exists()) {
      // Initialize if doesn't exist
      await setDoc(profileRef, {
        id: userId,
        userId: userId,
        xpPoints: amount,
        level: Math.floor(amount / 500) + 1,
        lastActivityAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      return;
    }

    const data = snap.data();
    const newXp = (data.xpPoints || 0) + amount;
    const newLevel = Math.floor(newXp / 500) + 1;

    await updateDoc(profileRef, {
      xpPoints: increment(amount),
      level: newLevel,
      lastActivityAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    console.error('Gamification Error:', error);
  }
}
