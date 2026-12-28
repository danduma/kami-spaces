# My Travel Globe

MIT application code adapted for Kami Spaces. Install with npm ci and build with npm run build. The installed Space supplies window.kamiSpace. A standalone page cannot access private storage.

Geography uses Natural Earth public domain boundaries distributed by [World Atlas](https://github.com/topojson/world-atlas) at 1:110m. Runtime license texts for World Atlas, TopoJSON Client, D3 Geo, D3 Array, InternMap, Lucide, React, React DOM and Scheduler are in public/NOTICE.txt and ship with the build. Screenshots use a fictional history. Installations start empty.

## Helping an installer reconstruct history

Only on request, use the installer's authorized sources and requested date range. If email access is unavailable, ask for trip details. Review duplicates, cancellations and transit. A reservation alone is Booked. Show the proposed stays and ask for approval before writing. Keep message content, identifiers and contact details out of the Space.

Use the installed Space's read_data and write_data tools when available. Read the latest document, preserve unrelated keys and merge approved entries under travelGlobe. This object has two arrays.

- locations contains objects with unique string id, city, country, numeric lat and lon in decimal degrees. Reuse matching places.
- stays contains objects with unique string id, locationId referencing a location, start and end as YYYY-MM-DD, status and optional note. Use an empty string for unknown departure. Skip unknown arrivals. Status is Visited, Inferred, Booked, Uncertain, Transit or Cancelled. Respect corrected entries and preserve manual notes.

Avoid duplicating existing stays. Review conflicts before retrying a write. Stay within the Space's 2 MiB JSON limit. Verify the saved result and reopen the Space to refresh. Without write access, provide the list for manual entry.
