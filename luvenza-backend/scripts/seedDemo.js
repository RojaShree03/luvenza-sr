if (!process.env.MONGODB_URI) require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
mongoose.set('autoCreate', false);
mongoose.set('autoIndex', false);

const User = require('../models/user');
const Category = require('../models/category');
const Product = require('../models/product');
const Collection = require('../models/collection');
const DesignComponent = require('../models/designComponent');
const Template = require('../models/template');
const Measurement = require('../models/measurement');
const Customization = require('../models/customization');
const Order = require('../models/order');
const Cart = require('../models/cart');
const Wishlist = require('../models/wishlist');
const { assertScopedDemoUser } = require('./provisionAcademicDemoDatabase');

const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD;
const objectId = (number) => new mongoose.Types.ObjectId((0x670000000000000000000000n + BigInt(number)).toString(16).padStart(24, '0'));

async function seedById(Model, id, data) {
    return Model.findOneAndUpdate(
        { _id: id },
        { $setOnInsert: { _id: id, ...data } },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, runValidators: true }
    );
}

async function run() {
    if (process.env.ALLOW_DEMO_SEED !== '1') {
        throw new Error('Set ALLOW_DEMO_SEED=1 to confirm that demo records should be added.');
    }
    if (!process.env.MONGODB_URI) {
        throw new Error('MONGODB_URI is required. Configure it in luvenza-backend/.env.');
    }
    if (process.env.NODE_ENV === 'production') {
        throw new Error('Demo seeding is disabled when NODE_ENV=production.');
    }
    if (process.env.ACADEMIC_DEMO_DB_WRITE_APPROVED !== '1') {
        throw new Error('Set ACADEMIC_DEMO_DB_WRITE_APPROVED=1 only after explicit approval for luvenza_demo writes.');
    }
    if (typeof DEMO_PASSWORD !== 'string' || DEMO_PASSWORD.length < 16) {
        throw new Error('DEMO_SEED_PASSWORD must be configured with at least 16 characters.');
    }
    let uriPath = '';
    try {
        uriPath = decodeURIComponent(new URL(process.env.MONGODB_URI).pathname);
    } catch {
        throw new Error('MONGODB_URI must target the isolated luvenza_demo database.');
    }
    if (uriPath !== '/luvenza_demo') {
        throw new Error('Demo seeding is allowed only for the isolated luvenza_demo database.');
    }

    await mongoose.connect(process.env.MONGODB_URI, {
        dbName: 'luvenza_demo',
        autoCreate: false,
        autoIndex: false,
        serverSelectionTimeoutMS: 12000
    });
    if (mongoose.connection.name !== 'luvenza_demo') {
        throw new Error('Connected database does not match the isolated luvenza_demo target.');
    }
    await assertScopedDemoUser(mongoose.connection.db);
    const expectedCollections = [User, Category, Product, Collection, DesignComponent, Template,
        Measurement, Customization, Order, Cart, Wishlist].map(model => model.collection.collectionName);
    const existingCollections = new Set((await mongoose.connection.db.listCollections({}, { nameOnly: true, authorizedCollections: true }).toArray())
        .map(({ name }) => name));
    const missingCollections = expectedCollections.filter(name => !existingCollections.has(name));
    if (missingCollections.length) {
        throw new Error('Demo database collections must be provisioned first: ' + missingCollections.join(', '));
    }

    const ids = {
        users: { admin: objectId(1), customers: [objectId(2), objectId(3), objectId(4)], tailor: objectId(5), delivery: objectId(6) },
        categories: [objectId(100), objectId(101), objectId(102)],
        products: [objectId(200), objectId(201), objectId(202)],
        collections: [objectId(300), objectId(301), objectId(302)],
        components: [objectId(400), objectId(401), objectId(402)],
        templates: [objectId(500), objectId(501), objectId(502)],
        measurements: [objectId(600), objectId(601), objectId(602)],
        customizations: [objectId(700), objectId(701), objectId(702)],
        orders: [objectId(800), objectId(801), objectId(802)],
        carts: [objectId(900), objectId(901), objectId(902)],
        wishlists: [objectId(1000), objectId(1001), objectId(1002)]
    };

    const password = await bcrypt.hash(DEMO_PASSWORD, 12);
    const users = [
        { _id: ids.users.admin, name: 'Luvenza Demo Admin', email: 'admin@luvenza.demo', phone: '+919800000001', password, role: 'admin', profileCompleted: true, isActive: true, isApproved: true },
        ...ids.users.customers.map((id, index) => ({ _id: id, name: `Demo Customer ${index + 1}`, email: `customer${index + 1}@luvenza.demo`, phone: `+91980000000${index + 2}`, password, role: 'customer', profileCompleted: true, isActive: true, isApproved: true, personalDetails: { firstName: `Demo`, lastName: `Customer ${index + 1}`, gender: 'female' }, address: { street: `${index + 1} Boutique Lane`, city: 'Bengaluru', state: 'Karnataka', country: 'India', pincode: '560001' } })),
        { _id: ids.users.tailor, name: 'Demo Master Tailor', email: 'tailor@luvenza.demo', phone: '+919800000005', password, role: 'tailor', profileCompleted: true, isActive: true, isApproved: true, availabilityStatus: 'busy', professionalDetails: { specialization: 'Bridal and occasion wear', experience: 8, portfolio: [] } },
        { _id: ids.users.delivery, name: 'Demo Delivery Partner', email: 'delivery@luvenza.demo', phone: '+919800000006', password, role: 'deliver_partner', profileCompleted: true, isActive: true, isApproved: true, availabilityStatus: 'busy', deliveryDetails: { vehicleType: 'Scooter', vehicleNumber: 'KA 01 DEMO', licenseNumber: 'DEMO-LIC-001' } }
    ];
    for (const user of users) await seedById(User, user._id, user);

    const categoryData = [
        ['Occasion Dresses', 'Thoughtful silhouettes for celebrations and special moments.'],
        ['Modern Classics', 'Timeless shapes in a soft, versatile palette.'],
        ['Tailored Trousers', 'Easy everyday shapes with a polished finish.']
    ];
    for (let i = 0; i < 3; i++) await seedById(Category, ids.categories[i], { name: categoryData[i][0], description: categoryData[i][1], isActive: true });

    const products = [
        { productName: 'The Ruby Satin Dress', catalogueVisibility: 'storefront', image: '/images/catalogue/ruby-satin.jpg', imageAlt: 'Ruby satin occasion dress', category: 'dress', colors: [{ name: 'Ruby', hex: '#b72d37' }], rating: 4.8, reviewCount: 24, pricing: { newPrice: 3490, strikePrice: 4290, discountPercentage: 19 }, shortContent: ['A fluid occasion silhouette', 'Customize the finishing details'], features: ['Smooth satin finish', 'Made to your measurements', 'Choose your preferred details'], availableSizes: ['XS', 'S', 'M', 'L', 'XL'], initialQuantity: 12, longDescription: 'A fluid ruby occasion dress styled for a polished, comfortable fit.' },
        { productName: 'The Oat Atelier Dress', catalogueVisibility: 'storefront', image: '/images/catalogue/oat-dress.jpg', imageAlt: 'Oat-coloured atelier dress', category: 'dress', colors: [{ name: 'Oat', hex: '#c6b898' }], rating: 4.9, reviewCount: 18, pricing: { newPrice: 5890, strikePrice: 6990, discountPercentage: 16 }, shortContent: ['A sculptural neutral silhouette', 'Choose your preferred details'], features: ['Soft neutral palette', 'Lined bodice', 'Custom colour options'], availableSizes: ['XS', 'S', 'M', 'L', 'XL'], initialQuantity: 8, longDescription: 'A sculptural neutral dress with wrap details and an easy, tailored silhouette.' },
        { productName: 'The Sand Everyday Trouser', catalogueVisibility: 'storefront', image: '/images/catalogue/sand-trousers.jpg', imageAlt: 'Sand-coloured everyday trousers', category: 'trousers', colors: [{ name: 'Sand', hex: '#d6cdb9' }], rating: 4.6, reviewCount: 31, pricing: { newPrice: 2490, strikePrice: 2990, discountPercentage: 17 }, shortContent: ['A relaxed everyday shape', 'Made for comfortable movement'], features: ['Soft cotton feel', 'Easy straight leg', 'Adjustable fit'], availableSizes: ['XS', 'S', 'M', 'L', 'XL'], initialQuantity: 20, longDescription: 'An easy ankle-length trouser with a relaxed leg and a clean everyday finish.' }
    ];
    for (let i = 0; i < 3; i++) await seedById(Product, ids.products[i], products[i]);

    const collections = [
        { name: 'Ruby Occasion Edit', description: 'A curated selection of fluid occasion silhouettes.', coverImage: '/images/catalogue/ruby-satin.jpg', images: [], category: ids.categories[0], isActive: true },
        { name: 'Oat Atelier', description: 'Sculptural neutral pieces for thoughtful dressing.', coverImage: '/images/catalogue/oat-dress.jpg', images: [], category: ids.categories[1], isActive: true },
        { name: 'Everyday Form', description: 'Comfortable shapes made with care.', coverImage: '/images/catalogue/sand-trousers.jpg', images: [], category: ids.categories[2], isActive: true }
    ];
    for (let i = 0; i < 3; i++) await seedById(Collection, ids.collections[i], collections[i]);

    const components = [
        { name: 'Mulberry Silk', type: 'fabric', description: 'Smooth silk blend with a soft sheen.', additionalCost: 1200, isAvailable: true },
        { name: 'Antique Gold', type: 'color', description: 'Warm gold tone for festive accents.', additionalCost: 350, isAvailable: true },
        { name: 'Bell sleeves', type: 'sleeve', description: 'A softly flared sleeve finish.', additionalCost: 0, isAvailable: true }
    ];
    for (let i = 0; i < 3; i++) await seedById(DesignComponent, ids.components[i], components[i]);

    const templates = [
        { name: 'Ruby Occasion Dress', description: 'A clean base for personal finishing choices.', category: ids.categories[0], basePrice: 3290, availableSizes: ['XS', 'S', 'M', 'L', 'XL'], designOptions: { fabric: ['Cotton', 'Silk'], colors: ['Ruby', 'Oat'], sleeveStyles: ['Short sleeves', 'Bell sleeves'], neckStyles: ['Round neck', 'V neck'], patterns: ['Solid', 'Fine stripes'] }, isActive: true },
        { name: 'Oat Celebration Dress', description: 'A flowing silhouette ready for celebration.', category: ids.categories[1], basePrice: 6290, availableSizes: ['XS', 'S', 'M', 'L', 'XL'], designOptions: { fabric: ['Silk', 'Linen'], colors: ['Oat', 'Emerald'], sleeveStyles: ['Short sleeves', 'Long sleeves'], neckStyles: ['Square neck', 'Round neck'], patterns: ['Botanical', 'Solid'] }, isActive: true },
        { name: 'Sand Everyday Trouser', description: 'An easy fit for everyday movement.', category: ids.categories[2], basePrice: 2290, availableSizes: ['XS', 'S', 'M', 'L', 'XL'], designOptions: { fabric: ['Cotton', 'Linen'], colors: ['Sand', 'Navy'], patterns: ['Solid', 'Stripe'] }, isActive: true }
    ];
    for (let i = 0; i < 3; i++) await seedById(Template, ids.templates[i], templates[i]);

    const measurements = [
        { profileName: 'Everyday Fit', measurements: { height: 164, bust: 91, waist: 74, hip: 98, shoulder: 38, sleeveLength: 43, armhole: 42, dressLength: 102, unit: 'cm' } },
        { profileName: 'Occasion Fit', measurements: { height: 159, bust: 86, waist: 69, hip: 94, shoulder: 36, sleeveLength: 45, armhole: 40, dressLength: 108, unit: 'cm' } },
        { profileName: 'Relaxed Fit', measurements: { height: 170, bust: 96, waist: 81, hip: 104, shoulder: 40, sleeveLength: 44, armhole: 44, dressLength: 100, unit: 'cm' } }
    ];
    for (let i = 0; i < 3; i++) await seedById(Measurement, ids.measurements[i], { userId: ids.users.customers[i], ...measurements[i] });

    const customizations = [
        { customizationName: 'Ruby Satin Occasion Dress', designOptions: { fabric: { name: 'Satin', visual: 'satin' }, color: { name: 'Ruby', hex: '#b72d37' }, neck: { name: 'V neck', visual: 'v' }, sleeve: { name: 'Bell sleeves', visual: 'bell' }, pattern: { name: 'Fine stripes', visual: 'stripes' }, embellishment: { name: 'Minimal', visual: 'minimal' }, buttons: { name: 'No buttons', visual: 'none' }, length: { name: 'Midi', visual: 'midi' }, silhouette: { name: 'A-line', visual: 'aline' } }, status: 'pending_review', designerReview: {} },
        { customizationName: 'Oat Celebration Dress', designOptions: { fabric: { name: 'Silk', visual: 'silk' }, color: { name: 'Oat', hex: '#c6b898' }, neck: { name: 'Round neck', visual: 'round' }, sleeve: { name: 'Short sleeves', visual: 'short' }, pattern: { name: 'Solid', visual: 'solid' }, embellishment: { name: 'Pearl detail', visual: 'pearls' }, buttons: { name: 'Ivory buttons', visual: 'ivory' }, length: { name: 'Long', visual: 'long' }, silhouette: { name: 'Flared', visual: 'flared' } }, status: 'approved', designerReview: { notes: 'Ready for tailoring.', suggestedFabric: 'Silk', estimatedCost: 7200, reviewedAt: new Date() }, assignedTailor: ids.users.tailor },
        { customizationName: 'Sand Everyday Trouser', designOptions: { fabric: { name: 'Cotton', visual: 'cotton' }, color: { name: 'Sand', hex: '#d6cdb9' }, pattern: { name: 'Solid', visual: 'solid' }, buttons: { name: 'Antique gold', visual: 'gold' }, length: { name: 'Long', visual: 'long' }, silhouette: { name: 'Straight', visual: 'straight' } }, status: 'in_progress', designerReview: { notes: 'Pattern is being prepared.', estimatedCost: 2490, reviewedAt: new Date() }, assignedTailor: ids.users.tailor }
    ];
    for (let i = 0; i < 3; i++) await seedById(Customization, ids.customizations[i], { userId: ids.users.customers[i], productId: ids.products[i], measurementId: ids.measurements[i], ...customizations[i] });

    const orderData = [
        { customerId: ids.users.customers[0], customizationId: ids.customizations[0], items: [{ productId: ids.products[0], customizationId: ids.customizations[0], productName: 'The Ruby Satin Dress', quantity: 1, selectedSize: 'M', unitPrice: 3490, itemTotal: 3490 }], totalAmount: 3490, status: 'Pending' },
        { customerId: ids.users.customers[1], customizationId: ids.customizations[1], assignedTailor: ids.users.tailor, items: [{ productId: ids.products[1], customizationId: ids.customizations[1], productName: 'The Oat Atelier Dress', quantity: 1, selectedSize: 'S', unitPrice: 7200, itemTotal: 7200 }], totalAmount: 7200, status: 'In_Production' },
        { customerId: ids.users.customers[2], customizationId: ids.customizations[2], assignedTailor: ids.users.tailor, assignedDeliveryPartner: ids.users.delivery, items: [{ productId: ids.products[2], customizationId: ids.customizations[2], productName: 'The Sand Everyday Trouser', quantity: 1, selectedSize: 'L', unitPrice: 2490, itemTotal: 2490 }], totalAmount: 2490, status: 'Out_For_Delivery', deliveryDetails: { pickedUpAt: new Date(), deliveryAddress: '3 Boutique Lane, Bengaluru', trackingNote: 'On the way to the customer.' }, activityHistory: [{ performedBy: ids.users.delivery, role: 'deliver_partner', action: 'out_for_delivery', description: 'Synthetic demo order is out for delivery.' }] }
    ];
    for (let i = 0; i < 3; i++) await seedById(Order, ids.orders[i], { ...orderData[i], payment: { status: 'not_started', currency: 'INR' } });

    for (let i = 0; i < 3; i++) {
        await seedById(Cart, ids.carts[i], { userId: ids.users.customers[i], items: [{ productId: ids.products[i], quantity: i + 1, selectedSize: ['M', 'S', 'L'][i] }] });
        await seedById(Wishlist, ids.wishlists[i], { userId: ids.users.customers[i], products: [{ productId: ids.products[(i + 1) % 3] }] });
    }

    const seededCounts = await Promise.all([
        User.countDocuments({ email: /@luvenza\.demo$/ }), Category.countDocuments({ _id: { $in: ids.categories } }), Product.countDocuments({ _id: { $in: ids.products } }), Collection.countDocuments({ _id: { $in: ids.collections } }), DesignComponent.countDocuments({ _id: { $in: ids.components } }), Template.countDocuments({ _id: { $in: ids.templates } }), Measurement.countDocuments({ _id: { $in: ids.measurements } }), Customization.countDocuments({ _id: { $in: ids.customizations } }), Order.countDocuments({ _id: { $in: ids.orders } }), Cart.countDocuments({ _id: { $in: ids.carts } }), Wishlist.countDocuments({ _id: { $in: ids.wishlists } })
    ]);
    const names = ['users (includes dashboard roles)', 'categories', 'products', 'collections', 'design components', 'templates', 'measurements', 'customizations', 'orders', 'carts', 'wishlists'];
    console.log('Luvenza demo data is ready:');
    names.forEach((name, index) => console.log(`  ${name}: ${seededCounts[index]}`));
    console.log('Synthetic demo logins are ready; account emails and password are documented for the demo owner.');
}

run()
    .catch((error) => {
        console.error('Demo seed failed:', error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
