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

These photographs illustrate the storefront catalogue. The customization studio renders configurable garment illustrations as SVG. Product photos remain ordinary storefront artwork and are not used as preview textures.

## Catalogue isolation

`GET /api/products?catalogue=storefront` selects only products explicitly tagged `catalogueVisibility: storefront`. The unscoped existing product interface remains compatible for admin/integration consumers. Older integration fixtures are not guessed from their names or deleted. They remain in the database and are absent from the shopping collection because they are not explicitly published.

`node scripts/seedStorefrontDemo.js` from the backend adds seven deterministic demo records to `luvenza_integration_test` only. It validates database identity, disables automatic indexes/collections, refuses an ID collision, and retains existing records without updating them. It does not connect to or write to `luvenza`. No seed command runs automatically at app startup.

For future catalogue publishing, the existing admin product API accepts local `image`, `imageAlt`, `category`, `colors` and `catalogueVisibility` fields. A new product is unlisted until explicitly published. Approved image assets must be present under frontend `/images/`; unsafe or external image URLs are rejected. Historical virtual try-on metadata in existing product documents is retained in the Mongoose schema for backward-compatible reads; it is not used by current application flows.
