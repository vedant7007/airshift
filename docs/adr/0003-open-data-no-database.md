# ADR 0003: Live open data, no database

## Status

Accepted

## Context

The challenge favours low cost and no Google Cloud spend. Families need tomorrow's air for their own location.

## Decision

Use Open-Meteo's free, keyless air quality (Copernicus CAMS) and geocoding APIs from the server, with caching (forecast 15 minutes, places 24 hours) and coordinates rounded to about 1 km. Household details live only in the browser's local storage.

## Consequences

- Zero data-hosting cost and no personal data stored on the server.
- Forecasts are area estimates, which the UI states plainly.
- Plans do not sync across devices.
