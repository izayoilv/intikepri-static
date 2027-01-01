import Fuse from "fuse.js";

import { CONTACT, SITE_URL } from "@/lib/site";
import { absoluteUrl, safeHttpUrl } from "@/lib/url";
import type { Business, BusinessContacts, BusinessContactValue } from "@/types";

export const BUSINESS_PAGE_SIZE = 6;
export const BUSINESS_ALL = "Semua";

const CONTACT_KEYS = [
  "phone",
  "whatsapp",
  "telegram",
  "email",
  "website",
  "instagram",
  "facebook",
  "tiktok",
  "x",
  "threads",
  "shopee",
  "line",
  "googlemaps",
] as const satisfies readonly (keyof BusinessContacts)[];

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function sanitizeContacts(value: unknown): BusinessContacts | undefined {
  const record = asRecord(value);
  if (!record) return undefined;
  const contacts: Record<string, BusinessContactValue> = {};
  for (const key of CONTACT_KEYS) {
    const entry = record[key];
    if (typeof entry === "string") {
      if (entry.length > 0) contacts[key] = entry;
      continue;
    }
    if (Array.isArray(entry)) {
      const values = entry.filter(
        (item): item is string => typeof item === "string" && item.length > 0,
      );
      if (values.length === 1) {
        contacts[key] = values[0]!;
      } else if (values.length > 1) {
        contacts[key] = values;
      }
    }
  }
  return Object.keys(contacts).length > 0
    ? (contacts as BusinessContacts)
    : undefined;
}

export function sanitizeBusiness(value: unknown): Business | null {
  const record = asRecord(value);
  if (!record) return null;
  const name = nonEmptyString(record.name);
  if (!name) return null;

  const business: Business = {
    name,
    category: stringValue(record.category),
    description: stringValue(record.description),
    location: stringValue(record.location),
  };

  const productsServices = nonEmptyString(record.products_services);
  if (productsServices) business.products_services = productsServices;
  const owner = nonEmptyString(record.owner);
  if (owner) business.owner = owner;
  const address = nonEmptyString(record.address);
  if (address) business.address = address;
  const contacts = sanitizeContacts(record.contacts);
  if (contacts) business.contacts = contacts;
  const image = nonEmptyString(record.image);
  if (image) business.image = image;
  const banner = nonEmptyString(record.banner);
  if (banner) business.banner = banner;
  if (Array.isArray(record.photos)) {
    const photos = record.photos.filter(
      (photo): photo is string => typeof photo === "string" && photo.length > 0,
    );
    if (photos.length > 0) business.photos = photos;
  }
  if (typeof record.is_featured === "boolean") {
    business.is_featured = record.is_featured;
  }
  if (
    typeof record.sort_order === "number" &&
    Number.isFinite(record.sort_order)
  ) {
    business.sort_order = record.sort_order;
  }
  const since = nonEmptyString(record.since);
  if (since) business.since = since;

  return business;
}

export function parseBusinesses(value: unknown): Business[] | null {
  if (!Array.isArray(value)) return null;
  const businesses: Business[] = [];
  for (const raw of value) {
    const business = sanitizeBusiness(raw);
    if (business) businesses.push(business);
  }
  return businesses;
}

export function businessPhoto(business: Business): string | null {
  return business.banner || business.image || null;
}

export function isFeaturedBusiness(business: Business): boolean {
  return (business.sort_order ?? 999) < 999;
}

export function sortBusinesses(items: readonly Business[]): Business[] {
  return [...items].sort(
    (a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999),
  );
}

export function businessCategories(items: readonly Business[]): string[] {
  const categories = new Set(
    items.map((business) => (business.category || "").trim()),
  );
  return [
    BUSINESS_ALL,
    ...Array.from(categories).sort((a, b) => a.localeCompare(b)),
  ];
}

export function businessLocations(items: readonly Business[]): string[] {
  const locations = new Set(
    items.map((business) => (business.location || "").trim()).filter(Boolean),
  );
  return [
    BUSINESS_ALL,
    ...Array.from(locations).sort((a, b) => a.localeCompare(b)),
  ];
}

export interface BusinessListFilters {
  search: string;
  category: string;
  location: string;
}

export interface BusinessListState {
  all: Business[];
  sorted: Business[];
  filtered: Business[];
  items: Business[];
  categories: string[];
  locations: string[];
  totalPages: number;
  currentPage: number;
}

export function createBusinessSearch(
  items: readonly Business[],
): Fuse<Business> {
  return new Fuse([...items], {
    keys: [
      "name",
      "description",
      "category",
      "owner",
      "products_services",
      "location",
      "address",
    ],
    threshold: 0.4,
    ignoreLocation: true,
  });
}

export function filterBusinessList(
  items: readonly Business[],
  filters: BusinessListFilters,
  fuse?: Fuse<Business>,
): Business[] {
  const sorted = sortBusinesses(items);
  const query = filters.search.trim();
  const base = query
    ? (fuse ?? createBusinessSearch(sorted))
        .search(filters.search)
        .map((result) => result.item)
    : sorted;
  return base.filter((business) => {
    const matchCategory =
      filters.category === BUSINESS_ALL ||
      business.category === filters.category;
    const matchLocation =
      filters.location === BUSINESS_ALL ||
      business.location === filters.location;
    return matchCategory && matchLocation;
  });
}

export function computeBusinessList(
  items: readonly Business[],
  filters: BusinessListFilters,
  page = 1,
  fuse?: Fuse<Business>,
): BusinessListState {
  const sorted = sortBusinesses(items);
  const search = fuse ?? createBusinessSearch(sorted);
  const filtered = filterBusinessList(sorted, filters, search);
  const totalPages = Math.max(
    1,
    Math.ceil(filtered.length / BUSINESS_PAGE_SIZE),
  );
  const requestedPage = Number.isFinite(page) ? Math.trunc(page) : 1;
  const currentPage = Math.min(Math.max(1, requestedPage), totalPages);
  const start = (currentPage - 1) * BUSINESS_PAGE_SIZE;
  return {
    all: [...items],
    sorted,
    filtered,
    items: filtered.slice(start, start + BUSINESS_PAGE_SIZE),
    categories: businessCategories(items),
    locations: businessLocations(items),
    totalPages,
    currentPage,
  };
}

export function businessHandle(value: string): string {
  return encodeURIComponent(value.trim().replace(/^@/, ""));
}

export type ContactPlatformKey = keyof BusinessContacts;

export function contactValues(
  contacts: BusinessContacts | undefined,
  key: ContactPlatformKey,
): string[] {
  const value = contacts?.[key];
  if (typeof value === "string") return value.length > 0 ? [value] : [];
  if (!Array.isArray(value)) return [];
  return value.filter(
    (entry): entry is string => typeof entry === "string" && entry.length > 0,
  );
}

export function firstContactValue(
  contacts: BusinessContacts | undefined,
  key: ContactPlatformKey,
): string | undefined {
  return contactValues(contacts, key)[0];
}

export function contactEntries(
  contacts: BusinessContacts | undefined,
): Array<{ key: ContactPlatformKey; value: string }> {
  const entries: Array<{ key: ContactPlatformKey; value: string }> = [];
  for (const platform of CONTACT_PLATFORMS) {
    for (const value of contactValues(contacts, platform.key)) {
      entries.push({ key: platform.key, value });
    }
  }
  return entries;
}

export interface ContactPlatform {
  key: ContactPlatformKey;
  label: string;
  href: (value: string) => string | null;
}

export const CONTACT_PLATFORMS: readonly ContactPlatform[] = [
  {
    key: "phone",
    label: "Phone",
    href: (value) => {
      const tel = value.replace(/[^\d+]/g, "");
      return tel ? `tel:${tel}` : null;
    },
  },
  {
    key: "whatsapp",
    label: "WhatsApp",
    href: (value) => {
      const digits = value.replace(/\D/g, "").replace(/^0/, "62");
      return digits ? `https://wa.me/${digits}` : null;
    },
  },
  {
    key: "telegram",
    label: "Telegram",
    href: (value) =>
      safeHttpUrl(value) ?? `https://t.me/${businessHandle(value)}`,
  },
  {
    key: "email",
    label: "Email",
    href: (value) => {
      const trimmed = value.trim();
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
        ? `mailto:${trimmed}`
        : null;
    },
  },
  {
    key: "website",
    label: "Website",
    href: (value) => safeHttpUrl(value),
  },
  {
    key: "instagram",
    label: "Instagram",
    href: (value) =>
      safeHttpUrl(value) ?? `https://instagram.com/${businessHandle(value)}`,
  },
  {
    key: "facebook",
    label: "Facebook",
    href: (value) =>
      safeHttpUrl(value) ?? `https://facebook.com/${businessHandle(value)}`,
  },
  {
    key: "tiktok",
    label: "TikTok",
    href: (value) =>
      safeHttpUrl(value) ?? `https://tiktok.com/@${businessHandle(value)}`,
  },
  {
    key: "x",
    label: "X (Twitter)",
    href: (value) =>
      safeHttpUrl(value) ?? `https://x.com/${businessHandle(value)}`,
  },
  {
    key: "threads",
    label: "Threads",
    href: (value) =>
      safeHttpUrl(value) ?? `https://threads.net/@${businessHandle(value)}`,
  },
  {
    key: "shopee",
    label: "Shopee",
    href: (value) => safeHttpUrl(value),
  },
  {
    key: "line",
    label: "LINE",
    href: (value) =>
      safeHttpUrl(value) ?? `https://line.me/R/ti/p/${businessHandle(value)}`,
  },
  {
    key: "googlemaps",
    label: "Google Maps",
    href: (value) =>
      safeHttpUrl(value) ??
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(value)}`,
  },
];

export const BUSINESS_REGISTRATION_SUBJECT =
  "Pendaftaran Direktori Bisnis INTI Kepri";

export function businessRegistrationBody(): string {
  return `Halo Admin INTI Kepri,

Saya ingin mendaftarkan bisnis saya ke Direktori Bisnis INTI Kepri.

DATA USAHA
* Wajib diisi

Nama Usaha *:
Kategori *:
Produk / Jasa yang Ditawarkan *:
Deskripsi Singkat (opsional):

INFORMASI USAHA
Pemilik:
Tahun Berdiri:

LOKASI & KONTAK
Kota/Kabupaten:
Alamat Lengkap:
Kontak (boleh lebih dari satu jenis/akun; isi yang relevan):
- Phone:
- WhatsApp:
- Telegram:
- LINE:
- Email:
- Website:
- Instagram:
- Facebook:
- Google Maps:
- TikTok:
- X (Twitter):
- Threads:
- Shopee:

FOTO & MEDIA
Banner / foto utama (disarankan 1600×900 px, rasio 16:9; JPG/JPEG/PNG/WebP/AVIF; maksimal 8MB; opsional):
Foto Tambahan (disarankan 1200×900 px, rasio 4:3; maksimal 5 foto; masing-masing maksimal 8MB; opsional; tuliskan urutan tampil yang diinginkan):

Lampirkan banner dan foto tambahan pada email ini. Nama, kategori, dan Produk / Jasa wajib diisi. Jaga objek utama di tengah agar tidak terpotong.

Terima kasih.`;
}

export function businessRegistrationHref(
  email: string = CONTACT.email,
): string {
  return `mailto:${email}?subject=${encodeURIComponent(
    BUSINESS_REGISTRATION_SUBJECT,
  )}&body=${encodeURIComponent(businessRegistrationBody())}`;
}

export interface BusinessListItemLd {
  "@type": "ListItem";
  position: number;
  item: {
    "@type": "LocalBusiness";
    name: string;
    description?: string;
    image?: string;
    telephone?: string;
    url?: string;
    address: {
      "@type": "PostalAddress";
      streetAddress?: string;
      addressLocality: string;
      addressRegion: "Kepulauan Riau";
      addressCountry: "ID";
    };
  };
}

export interface BusinessItemListLd {
  "@context": "https://schema.org";
  "@type": "ItemList";
  name: "Direktori Bisnis INTI Kepri";
  url: string;
  itemListElement: BusinessListItemLd[];
}

export function businessItemListLd(
  items: readonly Business[],
): BusinessItemListLd | null {
  if (items.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Direktori Bisnis INTI Kepri",
    url: `${SITE_URL}/direktori/`,
    itemListElement: items.map((business, index) => {
      const image = business.banner || business.image;
      const website = safeHttpUrl(
        firstContactValue(business.contacts, "website"),
      );
      const phone = firstContactValue(business.contacts, "phone");
      return {
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "LocalBusiness",
          name: business.name,
          ...(business.description
            ? { description: business.description }
            : {}),
          ...(image ? { image: absoluteUrl(SITE_URL, image) } : {}),
          ...(phone ? { telephone: phone } : {}),
          ...(website ? { url: website } : {}),
          address: {
            "@type": "PostalAddress",
            ...(business.address ? { streetAddress: business.address } : {}),
            addressLocality: business.location,
            addressRegion: "Kepulauan Riau",
            addressCountry: "ID",
          },
        },
      };
    }),
  };
}
