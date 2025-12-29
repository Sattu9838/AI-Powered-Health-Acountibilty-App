
export interface LocationData {
  latitude: number;
  longitude: number;
  temperature?: number;
  aqi?: number;
  city?: string;
  weatherDescription?: string;
  address?: string;
  windSpeed?: number;
  humidity?: number;
  sunrise?: string;
  sunset?: string;
}

export interface UserProfile {
  name: string;
  age: number;
  gender: string;
  dob: string;
  weight: number;
  height: number;
  profileImage: string; // base64
}

export interface DayEntry {
  id: string;
  dayNumber: number;
  date: string; // ISO String
  imageUrl?: string;
  videoUrl?: string;
  isGymVerified: boolean;
  isPersonVerified: boolean;
  verificationMessage?: string;
  location?: LocationData;
  isComplete: boolean;
  isGeneratingVideo?: boolean;
}

export interface HabitState {
  entries: DayEntry[];
  currentStreak: number;
  profile?: UserProfile;
}
