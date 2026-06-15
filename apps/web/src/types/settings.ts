// Subscription type definition
export interface Subscription {
  id?: string;
  planName: string;
  status: string;
  price: number;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | Date;
}

export interface NotificationPreferences {
  email: {
    sessionReminders: boolean;
    weeklySummary: boolean;
    productUpdates: boolean;
  };
  push: {
    sessionReminders: boolean;
    progressUpdates: boolean;
  };
}

export interface UserSettings {
  name: string;
  email: string;
  image: string | null;
  phone: string;
  location: string;
  website: string;
  linkedinUrl: string;
  currentRole: string;
  currentCompany: string;
  bio: string;
  timezone: string;
  notificationPreferences: NotificationPreferences;
}

export type UpdateUserSettingsPayload = Partial<{
  name: string | null;
  phone: string | null;
  location: string | null;
  website: string | null;
  linkedinUrl: string | null;
  currentRole: string | null;
  currentCompany: string | null;
  bio: string | null;
  timezone: string | null;
  notificationPreferences: NotificationPreferences;
}>;
