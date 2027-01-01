import { describe, expect, it } from "bun:test";

import {
  BUSINESS_ALL,
  BUSINESS_PAGE_SIZE,
  businessCategories,
  businessHandle,
  businessItemListLd,
  businessLocations,
  businessPhoto,
  businessRegistrationBody,
  businessRegistrationHref,
  computeBusinessList,
  CONTACT_PLATFORMS,
  contactEntries,
  createBusinessSearch,
  filterBusinessList,
  firstContactValue,
  isFeaturedBusiness,
  parseBusinesses,
  sanitizeBusiness,
  sortBusinesses,
} from "../../src/lib/business";
import { CONTACT } from "../../src/lib/site";
import type { Business } from "../../src/types";
import fixtureData from "../fixtures/business-products.json";

function fixtureBusinesses(): Business[] {
  const parsed = parseBusinesses(fixtureData);
  if (!parsed) throw new Error("fixture did not parse");
  return parsed;
}

function platform(key: (typeof CONTACT_PLATFORMS)[number]["key"]) {
  const found = CONTACT_PLATFORMS.find((entry) => entry.key === key);
  if (!found) throw new Error(`missing platform ${key}`);
  return found;
}

describe("business sanitization", () => {
  it("keeps supported fields including products_services and drops internal_contact", () => {
    const sanitized = sanitizeBusiness(fixtureData[0]);
    expect(sanitized).toEqual({
      name: "Bank Uji",
      category: "Perbankan",
      description: "Layanan perbankan untuk anggota komunitas.",
      products_services: "Tabungan dan kredit",
      owner: "Pengurus Uji",
      location: "Batam",
      address: "Jl. Uji No. 1, Batam",
      is_featured: true,
      sort_order: 1,
      since: "2010",
      banner: "https://s3.intikepri.com/assets/business/banner/bank-uji.jpg",
      image: "https://s3.intikepri.com/assets/business/image/bank-uji.jpg",
      photos: [
        "https://s3.intikepri.com/assets/business/photos/bank-uji-1.jpg",
        "https://s3.intikepri.com/assets/business/photos/bank-uji-2.jpg",
      ],
      contacts: {
        phone: "+62 812-3456-789",
        whatsapp: "0812-3456-789",
        telegram: "@bankuji",
        email: "bank@example.com",
        website: "https://bank.example.com/",
        instagram: "@bankuji",
        facebook: "https://facebook.com/bankuji",
        tiktok: "@bankuji",
        x: "@bankuji",
        threads: "@bankuji",
        shopee: "javascript:alert(1)",
        line: "@bankuji",
        googlemaps: "https://www.google.com/maps/search/?api=1&query=Bank+Uji",
      },
    });
    const serialized = JSON.stringify(sanitized);
    expect(serialized).not.toContain("internal_contact");
    expect(serialized).not.toContain("SECRET");
  });

  it("drops unknown contact keys and malformed records", () => {
    expect(
      sanitizeBusiness({
        name: "Toko",
        category: "Retail",
        description: "Deskripsi",
        location: "Batam",
        contacts: {
          phone: "0812",
          internal_contact: "SECRET",
          secret_agent: "hidden",
        },
      }),
    ).toEqual({
      name: "Toko",
      category: "Retail",
      description: "Deskripsi",
      location: "Batam",
      contacts: { phone: "0812" },
    });
    expect(sanitizeBusiness(null)).toBeNull();
    expect(sanitizeBusiness("invalid")).toBeNull();
    expect(sanitizeBusiness({ name: "" })).toBeNull();
  });

  it("keeps legacy single contacts and accepts ordered contact arrays", () => {
    const sanitized = sanitizeBusiness({
      name: "Toko Multi",
      category: "Retail",
      description: "",
      location: "Batam",
      contacts: {
        phone: "0811",
        whatsapp: ["0812", "0813"],
        email: ["a@b.c"],
        website: [123, ""],
      },
    });
    expect(sanitized).toEqual({
      name: "Toko Multi",
      category: "Retail",
      description: "",
      location: "Batam",
      contacts: {
        phone: "0811",
        whatsapp: ["0812", "0813"],
        email: "a@b.c",
      },
    });
    expect(contactEntries(sanitized?.contacts)).toEqual([
      { key: "phone", value: "0811" },
      { key: "whatsapp", value: "0812" },
      { key: "whatsapp", value: "0813" },
      { key: "email", value: "a@b.c" },
    ]);
    expect(firstContactValue(sanitized?.contacts, "whatsapp")).toBe("0812");
  });

  it("parses arrays and rejects non-array payloads", () => {
    const parsed = parseBusinesses(fixtureData);
    expect(parsed).not.toBeNull();
    expect(parsed).toHaveLength(8);
    expect(JSON.stringify(parsed)).not.toContain("internal_contact");
    expect(JSON.stringify(parsed)).not.toContain("SECRET");
    expect(parseBusinesses(null)).toBeNull();
    expect(parseBusinesses({ items: [] })).toBeNull();
    expect(parseBusinesses([])).toEqual([]);
  });
});

describe("business search and filtering", () => {
  const items = fixtureBusinesses();

  it("searches products_services, name, category, description, location, and address", () => {
    const fuse = createBusinessSearch(items);
    const search = (query: string) =>
      filterBusinessList(
        items,
        { search: query, category: BUSINESS_ALL, location: BUSINESS_ALL },
        fuse,
      ).map((item) => item.name);

    expect(search("Tabungan")).toContain("Bank Uji");
    expect(search("Tabungan dan kredit")).toContain("Bank Uji");
    expect(search("Laksa")[0]).toBe("Kuliner Uji");
    expect(search("Servis AC")).toContain("Jasa Uji");
    expect(search("Karimun")).toContain("Retail Uji");
    expect(search("Jl. Uji No. 1")).toContain("Bank Uji");
    expect(search("tidak-ada-bisnis")).toEqual([]);
  });

  it("sorts by sort_order and identifies featured businesses", () => {
    const sorted = sortBusinesses([...items].reverse());
    expect(sorted.map((item) => item.name)).toEqual([
      "Bank Uji",
      "Kuliner Uji",
      "Jasa Uji",
      "Retail Uji",
      "Kesehatan Uji",
      "Pendidikan Uji",
      "Otomotif Uji",
      "Properti Uji",
    ]);
    expect(isFeaturedBusiness(sorted[0]!)).toBe(true);
    expect(isFeaturedBusiness(sorted[7]!)).toBe(false);
    expect(businessPhoto(sorted[0]!)).toBe(
      "https://s3.intikepri.com/assets/business/banner/bank-uji.jpg",
    );
    expect(businessPhoto(items[1]!)).toBe("/images/Logo-INTI.png");
    expect(businessPhoto(items[2]!)).toBeNull();
  });

  it("derives sorted category and location labels from the API data", () => {
    expect(businessCategories(items)).toEqual([
      "Semua",
      "Jasa",
      "Kesehatan",
      "Kuliner",
      "Otomotif",
      "Pendidikan",
      "Perbankan",
      "Properti",
      "Retail",
    ]);
    expect(businessLocations(items)).toEqual([
      "Semua",
      "Batam",
      "Karimun",
      "Tanjungpinang",
    ]);
    expect(businessCategories([])).toEqual(["Semua"]);
    expect(businessLocations([])).toEqual(["Semua"]);
  });

  it("filters by category and location and paginates six per page", () => {
    expect(BUSINESS_PAGE_SIZE).toBe(6);
    const pageOne = computeBusinessList(
      items,
      { search: "", category: BUSINESS_ALL, location: BUSINESS_ALL },
      1,
    );
    expect(pageOne.totalPages).toBe(2);
    expect(pageOne.currentPage).toBe(1);
    expect(pageOne.items).toHaveLength(6);
    expect(pageOne.items.map((item) => item.name)).toEqual([
      "Bank Uji",
      "Kuliner Uji",
      "Jasa Uji",
      "Retail Uji",
      "Kesehatan Uji",
      "Pendidikan Uji",
    ]);

    const pageTwo = computeBusinessList(
      items,
      { search: "", category: BUSINESS_ALL, location: BUSINESS_ALL },
      2,
    );
    expect(pageTwo.currentPage).toBe(2);
    expect(pageTwo.items.map((item) => item.name)).toEqual([
      "Otomotif Uji",
      "Properti Uji",
    ]);

    const clamped = computeBusinessList(
      items,
      { search: "", category: BUSINESS_ALL, location: BUSINESS_ALL },
      99,
    );
    expect(clamped.currentPage).toBe(2);
    expect(clamped.items).toHaveLength(2);

    const filtered = computeBusinessList(
      items,
      { search: "", category: "Kuliner", location: "Tanjungpinang" },
      1,
    );
    expect(filtered.filtered.map((item) => item.name)).toEqual(["Kuliner Uji"]);
    expect(filtered.totalPages).toBe(1);

    const batam = computeBusinessList(
      items,
      { search: "", category: "Jasa", location: "Batam" },
      1,
    );
    expect(batam.filtered.map((item) => item.name)).toEqual(["Jasa Uji"]);

    const empty = computeBusinessList(
      [],
      { search: "", category: BUSINESS_ALL, location: BUSINESS_ALL },
      1,
    );
    expect(empty.items).toEqual([]);
    expect(empty.totalPages).toBe(1);
    expect(empty.currentPage).toBe(1);
  });
});

describe("business contact links", () => {
  it("keeps the original platform order and labels", () => {
    expect(CONTACT_PLATFORMS.map((entry) => [entry.key, entry.label])).toEqual([
      ["phone", "Phone"],
      ["whatsapp", "WhatsApp"],
      ["telegram", "Telegram"],
      ["email", "Email"],
      ["website", "Website"],
      ["instagram", "Instagram"],
      ["facebook", "Facebook"],
      ["tiktok", "TikTok"],
      ["x", "X (Twitter)"],
      ["threads", "Threads"],
      ["shopee", "Shopee"],
      ["line", "LINE"],
      ["googlemaps", "Google Maps"],
    ]);
  });

  it("normalizes phone and WhatsApp numbers", () => {
    expect(platform("phone").href("+62 812-3456-789")).toBe(
      "tel:+628123456789",
    );
    expect(platform("phone").href("abc")).toBeNull();
    expect(platform("phone").href("")).toBeNull();
    expect(platform("whatsapp").href("0812-3456-789")).toBe(
      "https://wa.me/628123456789",
    );
    expect(platform("whatsapp").href("+62 812 3456")).toBe(
      "https://wa.me/628123456",
    );
    expect(platform("whatsapp").href("")).toBeNull();
  });

  it("validates email addresses", () => {
    expect(platform("email").href(" bank@example.com ")).toBe(
      "mailto:bank@example.com",
    );
    expect(platform("email").href("bukan-email")).toBeNull();
    expect(platform("email").href("a b@example.com")).toBeNull();
  });

  it("rejects unsafe URLs and falls back to encoded profile or map links", () => {
    expect(platform("website").href("https://bank.example.com/")).toBe(
      "https://bank.example.com/",
    );
    expect(platform("website").href("javascript:alert(1)")).toBeNull();
    expect(platform("website").href("data:text/html,hi")).toBeNull();
    expect(platform("website").href("/relative")).toBeNull();
    expect(platform("shopee").href("javascript:alert(1)")).toBeNull();
    expect(platform("shopee").href("https://shopee.co.id/toko")).toBe(
      "https://shopee.co.id/toko",
    );

    expect(businessHandle(" @bank uji ")).toBe("bank%20uji");
    expect(platform("instagram").href("@bank uji")).toBe(
      "https://instagram.com/bank%20uji",
    );
    expect(platform("facebook").href("javascript:alert(1)")).toBe(
      "https://facebook.com/javascript%3Aalert(1)",
    );
    expect(platform("tiktok").href("@bankuji")).toBe(
      "https://tiktok.com/@bankuji",
    );
    expect(platform("x").href("@bankuji")).toBe("https://x.com/bankuji");
    expect(platform("threads").href("@bankuji")).toBe(
      "https://threads.net/@bankuji",
    );
    expect(platform("telegram").href("https://t.me/bankuji")).toBe(
      "https://t.me/bankuji",
    );
    expect(platform("telegram").href("@bank uji")).toBe(
      "https://t.me/bank%20uji",
    );
    expect(platform("line").href("@bankuji")).toBe(
      "https://line.me/R/ti/p/bankuji",
    );
    expect(platform("googlemaps").href("Bank Uji, Batam")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Bank%20Uji%2C%20Batam",
    );
    expect(platform("googlemaps").href("https://maps.google.com/?q=Bank")).toBe(
      "https://maps.google.com/?q=Bank",
    );
  });
});

describe("business registration mailto", () => {
  it("matches current CMS fields, contact platforms, and image guidance", () => {
    const body = businessRegistrationBody();
    expect(body).toBe(`Halo Admin INTI Kepri,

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

Terima kasih.`);

    const href = businessRegistrationHref(CONTACT.email);
    expect(href.startsWith(`mailto:${CONTACT.email}?subject=`)).toBe(true);
    expect(href).toContain("Produk%20%2F%20Jasa%20yang%20Ditawarkan%20*%3A");
    const url = new URL(href);
    expect(url.searchParams.get("subject")).toBe(
      "Pendaftaran Direktori Bisnis INTI Kepri",
    );
    expect(url.searchParams.get("body")).toBe(body);
    expect(businessRegistrationHref(CONTACT.email)).toBe(
      businessRegistrationHref(),
    );
  });
});

describe("business JSON-LD", () => {
  it("returns null for empty data", () => {
    expect(businessItemListLd([])).toBeNull();
  });

  it("matches the existing LocalBusiness ItemList schema with original images", () => {
    const ld = businessItemListLd(fixtureBusinesses().slice(0, 2));
    expect(ld).toEqual({
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Direktori Bisnis INTI Kepri",
      url: "https://intikepri.com/direktori/",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          item: {
            "@type": "LocalBusiness",
            name: "Bank Uji",
            description: "Layanan perbankan untuk anggota komunitas.",
            image:
              "https://s3.intikepri.com/assets/business/banner/bank-uji.jpg",
            telephone: "+62 812-3456-789",
            url: "https://bank.example.com/",
            address: {
              "@type": "PostalAddress",
              streetAddress: "Jl. Uji No. 1, Batam",
              addressLocality: "Batam",
              addressRegion: "Kepulauan Riau",
              addressCountry: "ID",
            },
          },
        },
        {
          "@type": "ListItem",
          position: 2,
          item: {
            "@type": "LocalBusiness",
            name: "Kuliner Uji",
            description: "Makanan khas Kepulauan Riau.",
            image: "https://intikepri.com/images/Logo-INTI.png",
            address: {
              "@type": "PostalAddress",
              streetAddress: "Jl. Kuliner No. 2",
              addressLocality: "Tanjungpinang",
              addressRegion: "Kepulauan Riau",
              addressCountry: "ID",
            },
          },
        },
      ],
    });
    const serialized = JSON.stringify(ld);
    expect(serialized).not.toContain("internal_contact");
    expect(serialized).not.toContain("SECRET");
    expect(serialized).not.toContain("/cdn-cgi/image/");
  });

  it("omits empty descriptions and uses the first phone and website values", () => {
    const ld = businessItemListLd([
      {
        name: "Tanpa Deskripsi",
        category: "Jasa",
        description: "",
        location: "Batam",
        contacts: {
          phone: ["0811", "0812"],
          website: ["https://a.example/", "https://b.example/"],
        },
      },
    ]);
    expect(ld?.itemListElement[0]?.item).toEqual({
      "@type": "LocalBusiness",
      name: "Tanpa Deskripsi",
      telephone: "0811",
      url: "https://a.example/",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Batam",
        addressRegion: "Kepulauan Riau",
        addressCountry: "ID",
      },
    });
  });

  it("omits unsafe website URLs and missing optional fields", () => {
    const ld = businessItemListLd([
      {
        name: "Tanpa Kontak",
        category: "Jasa",
        description: "Deskripsi",
        location: "Batam",
        contacts: { website: "javascript:alert(1)" },
      },
    ]);
    expect(ld?.itemListElement[0]?.item).toEqual({
      "@type": "LocalBusiness",
      name: "Tanpa Kontak",
      description: "Deskripsi",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Batam",
        addressRegion: "Kepulauan Riau",
        addressCountry: "ID",
      },
    });
  });
});
