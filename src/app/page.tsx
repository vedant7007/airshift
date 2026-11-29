import type { JSX } from "react";
import { headers } from "next/headers";
import { AirShiftApp } from "@/components/airshift-app";
import { approximatePlace } from "@/lib/http/geo";

export default async function Home(): Promise<JSX.Element> {
  const guess = approximatePlace(await headers());
  return (
    <AirShiftApp
      guess={
        guess && {
          name: guess.name,
          latitude: guess.latitude,
          longitude: guess.longitude,
          ...(guess.countryCode ? { countryCode: guess.countryCode } : {}),
        }
      }
    />
  );
}
