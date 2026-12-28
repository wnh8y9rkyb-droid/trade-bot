import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import type { State } from './store';
import { today } from './store';

/**
 * Local reminders only (no server): a daily practice nudge at the time the user picks,
 * skipped on days they already practiced, plus one note before the free trial ends.
 */
export type RemindCfg = { on: boolean; hour: number; asked: boolean };
const KEY = 'tradereps_remind_v1';
export const DEFAULT_CFG: RemindCfg = { on: false, hour: 19, asked: false };
export const HOURS = [8, 12, 19, 21];
export const hourLabel = (h: number) => (h === 12 ? '12 PM' : h > 12 ? `${h - 12} PM` : `${h} AM`);

const native = Platform.OS !== 'web';
const TRIAL_MS = 3 * 24 * 3600000;

if (native) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

export async function loadCfg(): Promise<RemindCfg> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...DEFAULT_CFG, ...JSON.parse(raw) } : DEFAULT_CFG;
  } catch {
    return DEFAULT_CFG;
  }
}
export async function saveCfg(c: RemindCfg) {
  await AsyncStorage.setItem(KEY, JSON.stringify(c));
}

/** Ask the OS for permission. Returns true if reminders can be shown. */
export async function askPermission(): Promise<boolean> {
  if (!native) return false;
  try {
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    if (!cur.canAskAgain) return false;
    const r = await Notifications.requestPermissionsAsync();
    return r.granted;
  } catch {
    return false;
  }
}

const at = (dayOffset: number, hour: number) => {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, 0, 0, 0);
  return d;
};

const LINES = [
  ['Your Daily 5 is ready', 'Five quick reps, about 3 minutes.'],
  ['One lesson today?', 'Keep your skills sharp. Practice only, no real money.'],
  ['Quick chart rep', 'Read a real chart, place a paper trade, see what happens.'],
];

/** Rebuild every scheduled reminder from the current state. Safe to call often. */
export async function syncReminders(s: State, cfg: RemindCfg) {
  if (!native) return;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    const now = Date.now();
    if (cfg.on) {
      const doneToday = s.lastDay === today();
      for (let i = 0; i < 7; i++) {
        const when = at(i, cfg.hour);
        if (when.getTime() <= now + 60000) continue;
        if (i === 0 && doneToday) continue;
        // Streak line only where it is true: today (streak still alive) or tomorrow if they practiced today
        const streakLive = s.streak > 0 && ((i === 0 && !doneToday) || (i === 1 && doneToday));
        const [title, body] = streakLive
          ? [`Keep your ${s.streak}-day streak`, 'Your Daily 5 is ready. About 3 minutes.']
          : LINES[i % LINES.length];
        await Notifications.scheduleNotificationAsync({
          content: { title, body },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when },
        });
      }
    }
    // Trial reminder: 12 hours before the 3-day trial ends
    if (s.trialStart && !s.pro) {
      const when = s.trialStart + TRIAL_MS - 12 * 3600000;
      if (when > now + 60000) {
        await Notifications.scheduleNotificationAsync({
          content: { title: 'Your free trial ends in 12 hours', body: 'Keep Pro or cancel anytime. No surprises.' },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(when) },
        });
      }
    }
  } catch {
    // Reminders are a nice-to-have; never break the app over them
  }
}
