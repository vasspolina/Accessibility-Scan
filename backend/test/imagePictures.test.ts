import { describe, it, expect } from "vitest";
import { groupByPicture, sharedDescriptions } from "../src/services/manualChecks/imagePictures.js";

// Two different pictures with one description, against one picture served
// twice. The first is worth a person's look and the second is correct, so a
// copy taken for a different picture would be a wrong statement about the page.

const ALT = "A red enamel kettle on a gas hob";
const pair = (a: string, b: string) => [a, b].map((src) => ({ src, alt: ALT }));

describe("copies of one picture", () => {
  it.each([
    ["the same address twice", "/img/kettle.jpg", "/img/kettle.jpg"],
    ["another query", "/img/kettle.jpg?w=400", "/img/kettle.jpg?w=800&dpr=2"],
    ["another file type", "/img/kettle.webp", "/img/kettle.jpg"],
    ["WordPress sizes", "/uploads/kettle-300x200.jpg", "/uploads/kettle-scaled.jpg"],
    ["Shopify sizes", "/cdn/kettle_400x.jpg", "/cdn/kettle_1200x.jpg"],
    ["pixel density", "/img/kettle.png", "/img/kettle@2x.png"],
    ["a size word", "/img/kettle-mobile.jpg", "/img/kettle-desktop.jpg"],
    ["a size folder", "/img/small/kettle.jpg", "/img/large/kettle.jpg"],
    ["Cloudinary", "https://res.cloudinary.com/x/w_400,c_fill/kettle.jpg", "https://res.cloudinary.com/x/w_1200,h_800,c_fill/kettle.jpg"],
    ["Cloudflare", "/cdn-cgi/image/width=400,quality=80/img/kettle.jpg", "/cdn-cgi/image/width=900,quality=80/img/kettle.jpg"],
    ["Next.js", "/_next/image?url=%2Fimg%2Fkettle.jpg&w=640&q=75", "/_next/image?url=%2Fimg%2Fkettle.jpg&w=1080&q=75"],
  ])("%s: one row, and no word about sharing", (_name, a, b) => {
    const images = pair(a, b);
    expect(groupByPicture(images)).toHaveLength(1);
    expect(sharedDescriptions(images).size).toBe(0);
  });

  it.each([
    ["a width in the name", "/img/kettle-640.jpg", "/img/kettle-1280.jpg"],
    ["a width as a folder", "/img/640/kettle.jpg", "/img/1280/kettle.jpg"],
  ])("%s may be a size or a product: two rows, and nothing claimed", (_name, a, b) => {
    const images = pair(a, b);
    expect(groupByPicture(images)).toHaveLength(2);
    expect(sharedDescriptions(images).size).toBe(0);
  });
});

describe("different pictures", () => {
  it.each([
    ["two files", "/img/logo.svg", "/img/illustration.png"],
    ["numbered files", "/img/photo-1.jpg", "/img/photo-2.jpg"],
    ["camera files", "/img/IMG_2041.jpg", "/img/IMG_2043.jpg"],
    ["the same name in two folders", "/products/kettle/main.jpg", "/products/teapot/main.jpg"],
    ["names with a hyphen", "/img/red-kettle.jpg", "/img/blue-kettle.jpg"],
    ["two through an image service", "/_next/image?url=%2Fa.jpg&w=640", "/_next/image?url=%2Fb.jpg&w=640"],
    ["two inline images", "data:image/gif;base64,AAAA", "data:image/gif;base64,BBBB"],
  ])("%s share a description", (_name, a, b) => {
    const images = pair(a, b);
    expect(groupByPicture(images)).toHaveLength(2);
    const shared = sharedDescriptions(images);
    expect(shared.get(images[0])?.others).toBe(1);
    expect(shared.get(images[1])?.others).toBe(1);
  });

  it("are not reported for a description of one or two words", () => {
    const images = [{ src: "/a.jpg", alt: "Blue kettle" }, { src: "/b.jpg", alt: "Blue kettle" }];
    expect(sharedDescriptions(images).size).toBe(0);
  });

  it("are compared by their words, whatever the spacing and the full stop", () => {
    const images = [{ src: "/a.jpg", alt: "The  shop front in May." }, { src: "/b.jpg", alt: "the shop front in May" }];
    expect(sharedDescriptions(images).size).toBe(2);
  });

  it("counts the other pictures and not their copies", () => {
    const images = [
      { src: "/a.jpg", alt: ALT },
      { src: "/b-300x200.jpg", alt: ALT },
      { src: "/b.jpg", alt: ALT },
      { src: "/c.jpg", alt: ALT },
    ];
    const rows = groupByPicture(images);
    expect(rows).toHaveLength(3);
    expect(sharedDescriptions(rows).get(rows[0])?.others).toBe(2);
  });
});
