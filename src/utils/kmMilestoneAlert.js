import { Haptics, NotificationType } from '@capacitor/haptics';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { Capacitor } from '@capacitor/core';

export function createMilestoneTracker({ onAlert } = {}) {
  let lastKm = 0;

  const notify = async (message) => {
    try {
      await Haptics.notification({ type: NotificationType.Success });
    } catch (_) {}
    try {
      await TextToSpeech.speak({ text: message, lang: 'en-IN', rate: 1.0 });
    } catch (_) {}
  };

  return {
    update({ distanceMeters, elapsedSeconds, paceSecondsPerKm }) {
      const completedKm = Math.floor((Number(distanceMeters) || 0) / 1000);
      if (completedKm <= lastKm || completedKm < 1) return null;
      lastKm = completedKm;

      const pace = paceSecondsPerKm || (elapsedSeconds > 0 ? Math.round(elapsedSeconds / (distanceMeters / 1000)) : null);
      const paceText = pace ? `${Math.floor(pace / 60)}:${String(pace % 60).padStart(2, '0')} /km` : 'unavailable';
      const message = `Kilometer ${completedKm} completed. Average pace ${paceText}.`;

      if (Capacitor.isNativePlatform()) {
        void notify(message);
      }
      onAlert?.({ km: completedKm, message });
      return { km: completedKm, message };
    },
    reset() {
      lastKm = 0;
    },
  };
}
