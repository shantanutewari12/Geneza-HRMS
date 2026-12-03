export type Place = { city: string | null; state: string | null; country: string | null };

/** "Lucknow, Uttar Pradesh, India": whichever parts are known, in order, or null when none are. */
export function formatPlace(place: Partial<Place> | null | undefined): string | null {
    if (!place) return null;
    const parts = [place.city, place.state, place.country]
        .map((part) => part?.trim())
        .filter((part): part is string => Boolean(part));
    // Some places repeat themselves (a city-state such as Singapore): show each name once.
    const unique = parts.filter((part, index) => parts.indexOf(part) === index);
    return unique.length > 0 ? unique.join(", ") : null;
}
