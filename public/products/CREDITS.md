# Product image credits

These are **placeholder photographs**, not photos of this station's actual
products. Replace them with your own product photography before launch — see
"Using your own photos" below.

All five come from [Unsplash](https://unsplash.com) under the
[Unsplash License](https://unsplash.com/license): free to use commercially and
non-commercially, no permission needed. Attribution is not required, but is
recorded here as good practice.

| File | Product | Photographer | Source |
| --- | --- | --- | --- |
| `p1.jpg` | Round Slim Gallon Refill | [@thilinaalagiyawanna](https://unsplash.com/@thilinaalagiyawanna) | [Rows of blue plastic water cooler jugs](https://unsplash.com/photos/rows-of-blue-plastic-water-cooler-jugs-s07YyIaOkDU) |
| `p2.jpg` | Round Slim Gallon (with container) | [@studioduabelas](https://unsplash.com/@studioduabelas) | [Water jugs with orange lids](https://unsplash.com/photos/water-jugs-with-orange-lids-are-shown-etbRgzNRU5g) |
| `p3.jpg` | Alkaline Water Refill | [@globencer](https://unsplash.com/@globencer) | [Clear glass bottle with water](https://unsplash.com/photos/clear-glass-bottle-with-water-Iss-GUXx2qQ) |
| `p4.jpg` | Distilled Water Refill | [@mitchel3uo](https://unsplash.com/@mitchel3uo) | [Water pouring on clear drinking glass](https://unsplash.com/photos/water-pouring-on-clear-drinking-glass-vnaRbknSyGc) |
| `p5.jpg` | Small Bottle 500ml | [@jon_chng](https://unsplash.com/@jon_chng) | [White plastic bottle lot](https://unsplash.com/photos/white-plastic-bottle-lot-OTDyDgPoJ_0) |

Each file was fetched at 800×600 (4:3, entropy-cropped, q72) and is 48–151 KB.

## Using your own photos

1. Save a JPEG as `public/products/<product id>.jpg` — e.g. `p3.jpg` for the
   product whose id is `p3`. Around 4:3 and at least 800px wide looks best;
   the storefront crops with `object-cover`.
2. If the id is new, add it to `PHOTO_IDS` in
   `src/components/customer/ProductImage.tsx`.

Products with no photo fall back to a drawn SVG illustration, so a card is
never blank — including products added later through the owner's inventory
screen, which has no image upload.
