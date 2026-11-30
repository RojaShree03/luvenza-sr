# Demo catalogue photographs

Photographs are downloaded and served from local `/images/catalogue/` assets. No runtime image hotlink or paid image API is required. The collection is an isolated, fictional demonstration catalogue: editorial models and photographers do not endorse LUVENZA, and imagery does not represent inventory or a promise of exact fabric composition.

The [Pexels license](https://www.pexels.com/license/) permits free use on websites and apps, allows modification, and does not require attribution. It prohibits implying endorsement and redistributing unaltered files as stock. Photographer credits and original source pages are retained below. The license terms were checked during final cleanup; the individual photo pages could not all be independently fetched by the available review tool, so attribution and source URLs below remain the asset provenance record.

| Local file | Photographer | Source |
| --- | --- | --- |
| ruby-satin.jpg | Nazila Azimzada | [Red satin dress](https://www.pexels.com/photo/18509447/) |
| oat-dress.jpg | Becca Correia | [Beige dress](https://www.pexels.com/photo/36701533/) |
| sand-trousers.jpg | Engin Akyurt | [Beige trousers](https://www.pexels.com/photo/17135748/) |
| ivory-blouse.jpg | cottonbro studio | [White ribbon blouse](https://www.pexels.com/photo/7716936/) |
| cotton-tee.jpg | Daniel & Hannah Snipes | [Cotton tee detail](https://www.pexels.com/photo/37704838/) |
| ribbon-blouse.jpg | Eman Genatilan | [White puff-sleeve blouse](https://www.pexels.com/photo/28761338/) |
| terracotta-tee.jpg | Dmitriy Steinke | [Orange tee on a hanger](https://www.pexels.com/photo/36392069/) |

Only the complete front-view marigold tee is offered as a catalogue garment input for the existing flat-lay inference workflow. Cropped details and model-worn editorial photos are not enabled as catalogue AI inputs. Customers can supply another clear complete garment photograph. This photo has been visually checked for input suitability; no claim is made that a new AI inference was run with it.

## Catalogue isolation

`GET /api/products?catalogue=storefront` selects only products explicitly tagged `catalogueVisibility: storefront`. The unscoped existing product interface remains compatible for admin/integration consumers. Older integration fixtures are not guessed from their names or deleted. They remain in the database and are absent from the shopping collection because they are not explicitly published.

`node scripts/seedStorefrontDemo.js` from the backend adds seven deterministic demo records to `luvenza_integration_test` only. It validates database identity, disables automatic indexes/collections, refuses an ID collision, and retains existing records without updating them. It does not connect to or write to `luvenza`. No seed command runs automatically at app startup.

For future catalogue publishing, the existing admin product API accepts the optional local `image`, `imageAlt`, `category`, `colors`, `catalogueVisibility`, `tryOnImage` and `tryOnCategory` fields. A new product is unlisted until explicitly published. Approved image assets must be present under frontend `/images/`; unsafe or external image URLs are rejected.
