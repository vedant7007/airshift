import manifest from "@/app/manifest";
import OpengraphImage, { alt, contentType, size } from "@/app/opengraph-image";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

describe("site metadata", () => {
  it("describes an installable app with standard and maskable icons", () => {
    const app = manifest();
    expect(app.short_name).toBe("AirShift");
    expect(app.start_url).toBe("/");
    expect(app.icons?.map((icon) => icon.sizes)).toEqual(["192x192", "512x512", "512x512"]);
    expect(app.icons?.some((icon) => icon.purpose === "maskable")).toBe(true);
  });

  it("lets search engines index the page but not the API", () => {
    const rules = robots().rules;
    expect(rules).toMatchObject({ allow: "/", disallow: "/api/" });
    expect(sitemap()[0]?.url).toBe("https://airshift-app.vercel.app/");
  });

  it("draws a 1200 by 630 share image", () => {
    expect(size).toEqual({ width: 1200, height: 630 });
    expect(contentType).toBe("image/png");
    expect(alt).toMatch(/AirShift/);
    expect(OpengraphImage()).toBeInstanceOf(Response);
  });
});
