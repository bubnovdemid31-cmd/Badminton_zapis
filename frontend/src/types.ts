export type Format = "GROUP" | "PERSONAL" | "KIDS" | "MINIGROUP" | "SPLIT";
export type Level = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
export type User = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: "CLIENT" | "ADMIN";
  balance?: number;
  creditLimit?: number;
  playerLevelId?: string | null;
  experience?: string;
  emailNotifications?: boolean;
  blocked?: boolean;
  _count?: { bookings: number };
};
export type Trainer = {
  id: string;
  name: string;
  displayName?: string;
  bio: string;
  photoUrl?: string;
  phone: string;
  telegram: string;
  archived: boolean;
};
export type Venue = {
  id: string;
  name: string;
  address: string;
  mapUrl?: string;
  entrance?: string;
  parking?: string;
  photoUrl?: string;
  archived: boolean;
  courts: Court[];
};
export type Court = {
  id: string;
  name: string;
  venueId: string;
  archived: boolean;
  venue: Venue;
};
export type FAQEntry = { question: string; answer: string };
export type Club = {
  faq: FAQEntry[] | null;
  name: string;
  contactName?: string;
  timezone: string;
  phone: string;
  email: string;
  address: string;
  balancePolicy?: string;
  cancelHours: number;
  publicInfo: ClubInfo | null;
  siteContent: SiteContent;
};
export type Session = {
  id: string;
  startsAt: string;
  endsAt: string;
  trainerId: string;
  courtId: string;
  trainer: Trainer;
  court: Court;
  format: Format;
  customFormatId?: string | null;
  customFormat?: TrainingFormat | null;
  level: Level;
  allowedLevels?: { levelId: string; level: { name: string } }[];
  price: number;
  priceFrom: boolean;
  capacity: number;
  open: boolean;
  cancelled: boolean;
  seriesId?: string;
  _count: { bookings: number };
};
export type Booking = {
  id: string;
  sessionId: string;
  session: Session;
  userId: string | null;
  user?: User;
  guestName: string | null;
  guestPhone: string | null;
  childName: string | null;
  childAge: number | null;
  priceSnapshot: number;
  status:
    "BOOKED" | "CANCELLED_CLIENT" | "CANCELLED_CLUB" | "ATTENDED" | "MISSED";
};
export type SiteContent = {
  homeTitle: string;
  description: string;
  aboutTagline: string;
  benefits: string[];
  achievements: string;
  trainingKit: string[];
  trainingKitNote: string;
  contactNote: string;
  teamPhotoUrl: string;
  entrancePhotoUrl: string;
  trainingPhotoUrl: string;
  logoUrl: string;
};
export type TrainingFormat = {
  id: string;
  name: string;
  description: string;
  preparation: string;
  duration: number;
  price: number;
  capacity: number;
  archived: boolean;
};
export type WaitlistEntry = {
  id: string;
  sessionId: string;
  userId: string;
  createdAt: string;
  session: Pick<Session, "startsAt" | "format" | "customFormat" | "court">;
  user?: Pick<User, "name" | "email" | "phone" | "blocked">;
};
export type PublicData = {
  club: Club;
  trainers: Trainer[];
  venues: Venue[];
  trainingFormats: TrainingFormat[];
};
export const formats: Record<Format, string> = {
  GROUP: "Групповая",
  MINIGROUP: "Мини-группа",
  SPLIT: "Сплит",
  PERSONAL: "Индивидуальная",
  KIDS: "Детская",
};
export const sessionFormat = (
  session: Pick<Session, "format" | "customFormat">,
) => session.customFormat?.name ?? formats[session.format];
export const levels: Record<Level, string> = {
  BEGINNER: "Начинающий",
  INTERMEDIATE: "Средний",
  ADVANCED: "Продвинутый",
};
export const statuses: Record<Booking["status"], string> = {
  BOOKED: "Записан",
  CANCELLED_CLIENT: "Отменено клиентом",
  CANCELLED_CLUB: "Отменено клубом",
  ATTENDED: "Посещено",
  MISSED: "Пропуск",
};
export const money = (n: number) =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(n / 100);
export const dateTime = (s: string, tz: string) =>
  new Intl.DateTimeFormat("ru-RU", {
    timeZone: tz,
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(s));
export const time = (s: string, tz: string) =>
  new Intl.DateTimeFormat("ru-RU", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(s));

export type ClubInfo = {
  version: number;
  venues: { id: string; name: string; address: string }[];
  pricing: {
    id: string;
    title: string;
    venue: string | null;
    format: Format;
    price: number;
    priceFrom: boolean;
    capacity: number | null;
  }[];
  week: {
    day: string;
    slots: {
      venueId: string;
      startsAt: string;
      endsAt: string;
      trainer: string | null;
      format: Format;
      levelLabel: string | null;
      capacity: number;
      price?: number;
    }[];
  }[];
};
export const sessionPrice = (s: { price: number; priceFrom?: boolean }) =>
  (s.priceFrom ? "от " : "") + money(s.price);
