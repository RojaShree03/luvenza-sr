# Demo catalogue photographs

Photographs are downloaded and served from local `/images/catalogue/` assets. No runtime image hotlink or paid image API is required. The collection is an isolated, fictional demonstration catalogue: editorial models and photographers do not endorse LUVENZA, and imagery does not represent inventory or a promise of exact fabric composition.

The [Pexels license](https://www.pexels.com/license/) permits use on websites and apps, allows modification and does not require attribution. It prohibits implying endorsement and redistributing unaltered files as stock. Photographer credits and original source pages are retained below. In this review, the Pexels license page and the cotton-tee source page were accessible; the other six individual photo pages could not be fetched. Their photographer names and source URLs remain from the existing provenance record and should be treated as unverified metadata until those pages can be checked directly.

| Local file | Photographer | Source |
| --- | --- | --- |
| ruby-satin.jpg | Nazila Azimzada | [Red satin dress](https://www.pexels.com/photo/18509447/) |
| oat-dress.jpg | Becca Correia | [Beige dress](https://www.pexels.com/photo/36701533/) |
| sand-trousers.jpg | Engin Akyurt | [Beige trousers](https://www.pexels.com/photo/17135748/) |
| ivory-blouse.jpg | cottonbro studio | [White ribbon blouse](https://www.pexels.com/photo/7716936/) |
| cotton-tee.jpg | Daniel & Hannah Snipes | [Cotton tee detail](https://www.pexels.com/photo/37704838/) |
| ribbon-blouse.jpg | Eman Genatilan | [White puff-sleeve blouse](https://www.pexels.com/photo/28761338/) |
| terracotta-tee.jpg | Dmitriy Steinke | [Orange tee on a hanger](https://www.pexels.com/photo/36392069/) |
| embroidered-kurta.jpg | Muneeb Malhotra | [Embroidered kurta and dupatta](https://www.pexels.com/photo/elegant-woman-wearing-an-embroidered-kurta-and-dupatta-set-20792015/) |
| olive-kurta.jpg | MK | [Embellished kurta](https://www.pexels.com/photo/brunette-in-elegant-kurta-with-embellishments-22064230/) |
| red-kurti.jpg | Kunal Yadav | [Red traditional attire](https://www.pexels.com/photo/elegant-portrait-of-a-woman-in-traditional-indian-attire-35521738/) |
| matching-set.jpg | Lucretius Mooka | [Matching set](https://www.pexels.com/photo/woman-with-short-hair-dressed-in-a-fashionable-matching-set-8205479/) |
| blue-coord.jpg | Luna Joie | [Blue matching set](https://www.pexels.com/photo/young-woman-in-an-elegant-matching-set-and-high-heels-16934403/) |
| office-blue.jpg | Vitaly Gariev | [Office fashion](https://www.pexels.com/photo/confident-businesswoman-in-a-modern-office-36733305/) |
| evening-gown.jpg | Mustapha Damilola | [Evening gown](https://www.pexels.com/photo/elegant-woman-in-glamorous-evening-gown-35649468/) |
| lace-blouse.jpg | Shotiko Photographer | [White lace blouse](https://www.pexels.com/photo/portrait-of-woman-in-white-lace-blouse-40675619/) |
| blush-blouse.jpg | Elisabeth Ende | [Button blouse](https://www.pexels.com/photo/woman-in-white-button-up-shirt-7432236/) |
| festive-kurta.jpg | Xena Fashion | [Embroidered kurta](https://www.pexels.com/photo/a-model-wearing-an-embroidered-traditional-kurta-20788490/) |

These photographs illustrate the storefront catalogue. The customization studio renders configurable garment illustrations as SVG. Product photos remain ordinary storefront artwork and are not used as preview textures.

The prepared 48-product expansion uses these 17 locally optimized photographs across multiple fictional styles. Some photos are editorial inspiration rather than an exact depiction of the named variant, colour or finish. The live SVG is an illustration of selections, not a photograph of a finished piece. Original source pages and the Pexels license should be rechecked before publishing the expanded catalogue externally.

## Prepared expansion

Run `node scripts/previewAcademicCatalogue.js` from `luvenza-backend` for an offline, read-only validation of 48 products, eight Category records, eight Collection records, Mongoose constraints and local image files. `--verify` additionally checks collisions on the isolated `luvenza_demo` database through a restricted account and makes no writes. `--apply` is coded for a later separately approved publication; it requires both `ACADEMIC_CATALOGUE_WRITE_APPROVED=1` and `ACADEMIC_DEMO_DB_WRITE_APPROVED=1`, verifies the database identity and user role, inserts only missing deterministic IDs in Category → Collection → Product order, and refuses name or ID collisions. Neither database mode was run during this visual review. The expansion is not seeded into Atlas until the visual design and catalogue are approved separately. Its deterministic product IDs begin at academic catalogue offset 2000, leaving the existing three demo products untouched.

## Catalogue isolation

`GET /api/products?catalogue=storefront` selects only products explicitly tagged `catalogueVisibility: storefront`. The unscoped existing product interface remains compatible for admin/integration consumers. Older integration fixtures are not guessed from their names or deleted. They remain in the database and are absent from the shopping collection because they are not explicitly published.

`node scripts/seedStorefrontDemo.js` from the backend adds seven deterministic demo records to `luvenza_integration_test` only. It validates database identity, disables automatic indexes/collections, refuses an ID collision, and retains existing records without updating them. It does not connect to or write to `luvenza`. No seed command runs automatically at app startup.

For future catalogue publishing, the existing admin product API accepts local `image`, `imageAlt`, `category`, `colors` and `catalogueVisibility` fields. A new product is unlisted until explicitly published. Approved image assets must be present under frontend `/images/`; unsafe or external image URLs are rejected. Historical virtual try-on metadata in existing product documents is retained in the Mongoose schema for backward-compatible reads; it is not used by current application flows.
