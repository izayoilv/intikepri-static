import { agendaIso, isAgendaVisible, sortAgenda } from "@/lib/agenda";
import { SITE_URL } from "@/lib/site";
import { absoluteUrl } from "@/lib/url";
import type { AgendaEvent } from "@/types";

export const AGENDA_SENTINEL_SLUG = "belum-ada-agenda";

export function agendaDetailPaths(
  slugs: readonly string[],
): { slug: string }[] {
  if (slugs.length === 0) return [{ slug: AGENDA_SENTINEL_SLUG }];
  return slugs.map((slug) => ({ slug }));
}

export function agendaDescription(event: AgendaEvent): string {
  const text = event.description.replace(/\s+/g, " ").trim();
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text;
}

export function agendaEventLd(event: AgendaEvent): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.description.replace(/\s+/g, " ").slice(0, 300),
    startDate: agendaIso(event.date, event.start_time),
    ...(event.end_date || event.end_time
      ? {
          endDate: agendaIso(
            event.end_date || event.date,
            event.end_time || null,
          ),
        }
      : {}),
    ...(event.image ? { image: absoluteUrl(SITE_URL, event.image) } : {}),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: event.venue || event.location,
      address: {
        "@type": "PostalAddress",
        addressLocality: event.location,
        addressRegion: "Kepulauan Riau",
        addressCountry: "ID",
      },
    },
    organizer: {
      "@type": "Organization",
      name: "INTI Kepri",
      url: `${SITE_URL}/`,
    },
    url: `${SITE_URL}/agenda/${event.slug}/`,
  };
}

export function agendaRelatedEvents(
  all: readonly AgendaEvent[],
  slug: string,
  now: Date | null,
): AgendaEvent[] {
  const others = all.filter((event) => event.slug !== slug);
  const sorted = sortAgenda(
    now ? others.filter((event) => isAgendaVisible(event, now)) : others,
  );
  return sorted.slice(0, 3);
}
