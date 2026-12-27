import { describe, expect, it } from "bun:test";

import {
  clampDocumentPage,
  createPustakaDocumentSearch,
  createPustakaVideoSearch,
  DOC_PAGE_SIZE,
  documentPageItems,
  documentTotalPages,
  fallbackYoutubeThumbnail,
  filterPustakaSearch,
  formatBytes,
  isSafeYoutubeId,
  parsePustakaDocuments,
  parsePustakaVideos,
  pustakaCollectionLd,
  pustakaVideoListLd,
  safeDocumentUrl,
  youtubeEmbedUrl,
  youtubeThumbUrl,
} from "../../src/lib/pustaka";
import { SITE_URL } from "../../src/lib/site";
import type { DocumentItem, VideoItem } from "../../src/types";

function makeVideos(count: number): VideoItem[] {
  return Array.from({ length: count }, (_, index) => ({
    title: `Video ${index + 1}`,
    youtube_id: `vid${String(index + 1).padStart(4, "0")}`,
    description: `Deskripsi video ${index + 1}`,
    date: "2026-08-08",
  }));
}

function makeDocuments(count: number): DocumentItem[] {
  return Array.from({ length: count }, (_, index) => ({
    title: `Dokumen ${index + 1}`,
    date: "2026-12-27",
    file_url: `/dokumen/${index + 1}.pdf`,
  }));
}

describe("YouTube helpers", () => {
  it("accepts only 6-20 character word/hyphen YouTube IDs", () => {
    expect(isSafeYoutubeId("W9SAMBMg2kg")).toBe(true);
    expect(isSafeYoutubeId("abc123")).toBe(true);
    expect(isSafeYoutubeId("abc_12-34")).toBe(true);
    expect(isSafeYoutubeId("a".repeat(20))).toBe(true);

    expect(isSafeYoutubeId("a".repeat(5))).toBe(false);
    expect(isSafeYoutubeId("a".repeat(21))).toBe(false);
    expect(isSafeYoutubeId("abc 123")).toBe(false);
    expect(isSafeYoutubeId("../abc123")).toBe(false);
    expect(isSafeYoutubeId("abc123&x=1")).toBe(false);
    expect(isSafeYoutubeId("")).toBe(false);
    expect(isSafeYoutubeId(null)).toBe(false);
    expect(isSafeYoutubeId(123456)).toBe(false);
  });

  it("builds thumbnail and privacy-enhanced embed URLs only for safe IDs", () => {
    expect(youtubeThumbUrl("W9SAMBMg2kg", "maxres")).toBe(
      "https://img.youtube.com/vi/W9SAMBMg2kg/maxresdefault.jpg",
    );
    expect(youtubeThumbUrl("W9SAMBMg2kg", "hq")).toBe(
      "https://img.youtube.com/vi/W9SAMBMg2kg/hqdefault.jpg",
    );
    expect(youtubeThumbUrl("bad id", "maxres")).toBeNull();
    expect(youtubeEmbedUrl("W9SAMBMg2kg")).toBe(
      "https://www.youtube-nocookie.com/embed/W9SAMBMg2kg?autoplay=1&rel=0",
    );
    expect(youtubeEmbedUrl("abc/../evil")).toBeNull();
  });

  it("falls back once from maxres to hq without looping", () => {
    const maxres = youtubeThumbUrl("W9SAMBMg2kg", "maxres");
    const hq = youtubeThumbUrl("W9SAMBMg2kg", "hq");
    if (!maxres || !hq) throw new Error("failed to build thumbnail URLs");

    expect(fallbackYoutubeThumbnail(maxres, "W9SAMBMg2kg")).toBe(hq);
    expect(fallbackYoutubeThumbnail(hq, "W9SAMBMg2kg")).toBeNull();
    expect(fallbackYoutubeThumbnail(maxres, "bad id")).toBeNull();
    expect(
      fallbackYoutubeThumbnail("https://example.com/cover.jpg", "W9SAMBMg2kg"),
    ).toBeNull();
  });

  it("falls back once when the video ID contains maxres", () => {
    const youtubeId = "maxres12345";
    const maxres = youtubeThumbUrl(youtubeId, "maxres");
    const hq = youtubeThumbUrl(youtubeId, "hq");
    if (!maxres || !hq) throw new Error("failed to build thumbnail URLs");

    expect(fallbackYoutubeThumbnail(maxres, youtubeId)).toBe(hq);
    expect(fallbackYoutubeThumbnail(hq, youtubeId)).toBeNull();
    expect(fallbackYoutubeThumbnail(hq, youtubeId)).toBeNull();
  });
});

describe("document helpers", () => {
  it("formats bytes with the old thresholds", () => {
    expect(formatBytes(undefined)).toBeNull();
    expect(formatBytes(0)).toBeNull();
    expect(formatBytes(-5)).toBeNull();
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1023)).toBe("1023 B");
    expect(formatBytes(1024)).toBe("1 KB");
    expect(formatBytes(1536)).toBe("2 KB");
    expect(formatBytes(1024 * 1024)).toBe("1.0 MB");
    expect(formatBytes(1846359)).toBe("1.8 MB");
  });

  it("allows only site-relative or safe http(s) document URLs", () => {
    expect(safeDocumentUrl("/dokumen/ad-art.pdf")).toBe("/dokumen/ad-art.pdf");
    expect(safeDocumentUrl("https://s3.intikepri.com/assets/doc.pdf")).toBe(
      "https://s3.intikepri.com/assets/doc.pdf",
    );
    expect(safeDocumentUrl("http://example.com/doc.pdf")).toBe(
      "http://example.com/doc.pdf",
    );
    expect(safeDocumentUrl("javascript:alert(1)")).toBeNull();
    expect(
      safeDocumentUrl("data:text/html,<script>alert(1)</script>"),
    ).toBeNull();
    expect(safeDocumentUrl("//evil.example/doc.pdf")).toBeNull();
    expect(safeDocumentUrl("/\\evil.example/doc.pdf")).toBeNull();
    expect(safeDocumentUrl("relative/doc.pdf")).toBeNull();
    expect(safeDocumentUrl("")).toBeNull();
    expect(safeDocumentUrl(null)).toBeNull();
    expect(safeDocumentUrl(42)).toBeNull();
  });

  it("parses documents, filters unsafe file URLs, and drops unsafe covers", () => {
    const parsed = parsePustakaDocuments([
      {
        title: "AD/ART",
        description: "Anggaran dasar",
        author: "DPP INTI",
        date: "2026-12-27",
        file_url: "/dokumen/ad-art.pdf",
        file_bytes: 2048,
        cover_url: "/images/ad-art-cover.jpg",
        pages: 19,
        extra: "ignored",
      },
      {
        title: "Laporan",
        date: "2026-12-28",
        file_url: "https://s3.intikepri.com/assets/doc.pdf",
        cover_url: "https://s3.intikepri.com/assets/cover.jpg",
      },
      {
        title: "Cover tidak aman",
        date: "2026-12-28",
        file_url: "https://s3.intikepri.com/assets/doc2.pdf",
        cover_url: "javascript:alert(1)",
      },
      {
        title: "Javascript",
        date: "2026-12-28",
        file_url: "javascript:alert(1)",
      },
      {
        title: "Data",
        date: "2026-12-28",
        file_url: "data:text/html,<script>alert(1)</script>",
      },
      {
        title: "Protocol relative",
        date: "2026-12-28",
        file_url: "//evil.example/doc.pdf",
      },
      { title: "", date: "2026-12-28", file_url: "/dokumen/empty.pdf" },
      { title: "No file", date: "2026-12-28" },
      null,
      "invalid",
    ]);

    expect(parsed).toEqual([
      {
        title: "AD/ART",
        description: "Anggaran dasar",
        author: "DPP INTI",
        date: "2026-12-27",
        file_url: "/dokumen/ad-art.pdf",
        file_bytes: 2048,
        cover_url: "/images/ad-art-cover.jpg",
        pages: 19,
      },
      {
        title: "Laporan",
        date: "2026-12-28",
        file_url: "https://s3.intikepri.com/assets/doc.pdf",
        cover_url: "https://s3.intikepri.com/assets/cover.jpg",
      },
      {
        title: "Cover tidak aman",
        date: "2026-12-28",
        file_url: "https://s3.intikepri.com/assets/doc2.pdf",
      },
    ]);
    expect(parsePustakaDocuments(null)).toBeNull();
    expect(parsePustakaDocuments({ items: [] })).toBeNull();
    expect(parsePustakaDocuments([])).toEqual([]);
  });

  it("drops all records when only unsafe documents or invalid videos exist", () => {
    expect(
      parsePustakaDocuments([
        {
          title: "Javascript",
          date: "2026-12-28",
          file_url: "javascript:alert(1)",
        },
        {
          title: "Data",
          date: "2026-12-28",
          file_url: "data:text/html,x",
        },
        {
          title: "Protocol relative",
          date: "2026-12-28",
          file_url: "//evil.example/doc.pdf",
        },
        {
          title: "Backslash",
          date: "2026-12-28",
          file_url: "/\\evil.example/doc.pdf",
        },
      ]),
    ).toEqual([]);
    expect(
      parsePustakaVideos([
        { title: "Short", youtube_id: "abc", date: "2026-12-28" },
        {
          title: "Injection",
          youtube_id: "abc123/../evil",
          date: "2026-12-28",
        },
      ]),
    ).toEqual([]);
  });

  it("parses videos and excludes invalid YouTube IDs", () => {
    const parsed = parsePustakaVideos([
      {
        title: "Musda V",
        youtube_id: "W9SAMBMg2kg",
        description: "Rekaman kegiatan",
        date: "2026-08-08",
        extra: "ignored",
      },
      {
        title: "Tanpa deskripsi",
        youtube_id: "abc123",
        date: "2026-08-09",
      },
      { title: "Terlalu pendek", youtube_id: "abc", date: "2026-08-10" },
      {
        title: "Injeksi",
        youtube_id: "abc123/../evil",
        date: "2026-08-10",
      },
      { title: "", youtube_id: "abc123", date: "2026-08-10" },
      { title: "Tanpa ID", date: "2026-08-10" },
      null,
      "invalid",
    ]);

    expect(parsed).toEqual([
      {
        title: "Musda V",
        youtube_id: "W9SAMBMg2kg",
        description: "Rekaman kegiatan",
        date: "2026-08-08",
      },
      {
        title: "Tanpa deskripsi",
        youtube_id: "abc123",
        date: "2026-08-09",
      },
    ]);
    expect(parsePustakaVideos(null)).toBeNull();
    expect(parsePustakaVideos({ items: [] })).toBeNull();
    expect(parsePustakaVideos([])).toEqual([]);
  });
});

describe("Pustaka search and pagination", () => {
  it("searches video title and description with Fuse", () => {
    const videos: VideoItem[] = [
      {
        title: "Musyawarah Daerah INTI",
        youtube_id: "W9SAMBMg2kg",
        description: "Rekaman kegiatan",
        date: "2026-08-08",
      },
      {
        title: "Bakti Sosial",
        youtube_id: "abc123",
        description: "Pembagian sembako di Batam",
        date: "2026-05-01",
      },
    ];
    const fuse = createPustakaVideoSearch(videos);

    expect(
      filterPustakaSearch(videos, fuse, "sembako").map((v) => v.title),
    ).toEqual(["Bakti Sosial"]);
    expect(
      filterPustakaSearch(videos, fuse, "musyawarah").map((v) => v.title),
    ).toEqual(["Musyawarah Daerah INTI"]);
    expect(filterPustakaSearch(videos, fuse, "   ")).toEqual(videos);
    expect(filterPustakaSearch(videos, fuse, "zzzz-tidak-ada")).toEqual([]);
  });

  it("searches document title, description, and author with Fuse", () => {
    const documents: DocumentItem[] = [
      {
        title: "AD/ART",
        description: "Anggaran dasar",
        author: "DPP INTI",
        date: "2026-01-01",
        file_url: "/docs/ad-art.pdf",
      },
      {
        title: "Laporan Tahunan",
        description: "Kegiatan 2025",
        author: "Sekretariat",
        date: "2026-02-01",
        file_url: "https://example.com/report.pdf",
      },
    ];
    const fuse = createPustakaDocumentSearch(documents);

    expect(
      filterPustakaSearch(documents, fuse, "DPP INTI").map((d) => d.title),
    ).toEqual(["AD/ART"]);
    expect(
      filterPustakaSearch(documents, fuse, "Sekretariat").map((d) => d.title),
    ).toEqual(["Laporan Tahunan"]);
    expect(
      filterPustakaSearch(documents, fuse, "kegiatan 2025").map((d) => d.title),
    ).toEqual(["Laporan Tahunan"]);
    expect(filterPustakaSearch(documents, fuse, "")).toEqual(documents);
  });

  it("paginates documents at 8 per page and clamps invalid pages", () => {
    expect(DOC_PAGE_SIZE).toBe(8);
    expect(documentTotalPages(0)).toBe(1);
    expect(documentTotalPages(1)).toBe(1);
    expect(documentTotalPages(8)).toBe(1);
    expect(documentTotalPages(9)).toBe(2);
    expect(documentTotalPages(16)).toBe(2);
    expect(documentTotalPages(17)).toBe(3);

    const documents = makeDocuments(17);
    expect(documentPageItems(documents, 1).map((d) => d.title)).toEqual(
      Array.from({ length: 8 }, (_, index) => `Dokumen ${index + 1}`),
    );
    expect(documentPageItems(documents, 2).map((d) => d.title)).toEqual(
      Array.from({ length: 8 }, (_, index) => `Dokumen ${index + 9}`),
    );
    expect(documentPageItems(documents, 3).map((d) => d.title)).toEqual([
      "Dokumen 17",
    ]);
    expect(documentPageItems(documents, 99).map((d) => d.title)).toEqual([
      "Dokumen 17",
    ]);
    expect(documentPageItems(documents, 0)).toHaveLength(8);
    expect(documentPageItems(documents, Number.NaN)).toHaveLength(8);
    expect(clampDocumentPage(-5, 17)).toBe(1);
    expect(clampDocumentPage(2, 17)).toBe(2);
    expect(clampDocumentPage(99, 17)).toBe(3);
    expect(clampDocumentPage(Number.NaN, 17)).toBe(1);
    expect(documentPageItems([], 1)).toEqual([]);
  });
});

describe("Pustaka JSON-LD helpers", () => {
  it("returns the exact CollectionPage schema", () => {
    expect(pustakaCollectionLd()).toEqual({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "Pustaka & Media INTI Kepri",
      url: `${SITE_URL}/pustaka/`,
      isPartOf: { "@type": "WebSite", url: `${SITE_URL}/` },
    });
  });

  it("builds the exact VideoObject ItemList fields and order", () => {
    const ld = pustakaVideoListLd([
      {
        title: "Video Satu",
        youtube_id: "W9SAMBMg2kg",
        description: "",
        date: "2026-08-08",
      },
      {
        title: "Video Dua",
        youtube_id: "abc123",
        description: "Deskripsi",
        date: "2026-08-09",
      },
    ]);

    expect(ld).toEqual({
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          item: {
            "@type": "VideoObject",
            name: "Video Satu",
            description: "Video Satu",
            thumbnailUrl:
              "https://img.youtube.com/vi/W9SAMBMg2kg/hqdefault.jpg",
            uploadDate: "2026-08-08",
            embedUrl: "https://www.youtube.com/embed/W9SAMBMg2kg",
          },
        },
        {
          "@type": "ListItem",
          position: 2,
          item: {
            "@type": "VideoObject",
            name: "Video Dua",
            description: "Deskripsi",
            thumbnailUrl: "https://img.youtube.com/vi/abc123/hqdefault.jpg",
            uploadDate: "2026-08-09",
            embedUrl: "https://www.youtube.com/embed/abc123",
          },
        },
      ],
    });
    expect(JSON.stringify(ld)).toBe(
      '{"@context":"https://schema.org","@type":"ItemList","itemListElement":[{"@type":"ListItem","position":1,"item":{"@type":"VideoObject","name":"Video Satu","description":"Video Satu","thumbnailUrl":"https://img.youtube.com/vi/W9SAMBMg2kg/hqdefault.jpg","uploadDate":"2026-08-08","embedUrl":"https://www.youtube.com/embed/W9SAMBMg2kg"}},{"@type":"ListItem","position":2,"item":{"@type":"VideoObject","name":"Video Dua","description":"Deskripsi","thumbnailUrl":"https://img.youtube.com/vi/abc123/hqdefault.jpg","uploadDate":"2026-08-09","embedUrl":"https://www.youtube.com/embed/abc123"}}]}',
    );
    expect(pustakaVideoListLd([])).toBeNull();
    expect(pustakaVideoListLd(makeVideos(0))).toBeNull();
  });
});
