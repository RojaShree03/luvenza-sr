const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
if (process.env.LUVENZA_INTEGRATION_MODE !== '1') dotenv.config();

if (process.env.LUVENZA_INTEGRATION_MODE === '1') {
    const mongoose = require('mongoose');
    require('./config/integrationConfig').configureMongooseForIntegration(mongoose);
}
if (process.env.DEMO_MODE === '1') {
    const mongoose = require('mongoose');
    mongoose.set('autoCreate', false);
    mongoose.set('autoIndex', false);
}

const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');

const connectDB = require('./config/db');
const { validateRuntimeConfig } = require('./config/runtimeConfig');
const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const userRoutes = require('./routes/userRoutes');
const wishlistRoutes = require('./routes/wishlistRoutes');
const cartRoutes = require('./routes/cartRoutes');
const measurementRoutes = require('./routes/measurementRoutes');
const customizationRoutes = require('./routes/customizationRoutes');
const orderRoutes = require('./routes/orderRoutes');
const { verifyPaymentIndexReadiness } = require('./repositories/paymentIndexReadinessRepository');

const adminCustomerRoutes = require("./routes/adminCustomerRoutes");
const collectionRoutes = require("./routes/collectionRoutes");
const designComponentRoutes = require("./routes/designComponentRoutes");
const templateRoutes = require("./routes/templateRoutes");
const designerRequestRoutes = require("./routes/designerRequestRoutes");
const adminRoutes = require("./routes/adminRoutes");
const deliveryRoutes = require("./routes/deliveryRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const tailorRoutes = require("./routes/tailorRoutes");
const paymentWebhookRoutes = require("./routes/paymentWebhookRoutes");

const app = express();

const parseAllowedFrontendOrigins = configured => new Set(
    configured.split(',').map(value => value.trim()).filter(Boolean).map(value => {
        let url;
        try {
            url = new URL(value);
        } catch {
            throw new Error('FRONTEND_URL must contain valid HTTP(S) origins.');
        }
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
            || url.pathname !== '/' || url.search || url.hash) {
            throw new Error('FRONTEND_URL must contain valid HTTP(S) origins.');
        }
        return url.origin;
    })
);

const allowedFrontendOrigins = parseAllowedFrontendOrigins(
    process.env.FRONTEND_URL?.trim() || 'http://localhost:5173'
);
// Local Vite origins are accepted only by non-production servers. Production
// continues to use the explicit FRONTEND_URL allowlist above.
if (process.env.NODE_ENV !== 'production') {
    for (const origin of ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:5175', 'http://127.0.0.1:5175']) {
        allowedFrontendOrigins.add(origin);
    }
}

app.use(cors({
    origin: (origin, callback) => callback(null, !origin || allowedFrontendOrigins.has(origin)),
    credentials: true
}));

app.use("/api/payments/webhook", paymentWebhookRoutes);

app.use(express.json());
app.use(helmet());
app.use(morgan("dev"));
app.use(cookieParser());

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/users', userRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/measurements', measurementRoutes);
app.use('/api/customizations', customizationRoutes);
app.use("/api/admin/customers", adminCustomerRoutes);
app.use("/api/collections", collectionRoutes);
app.use("/api/design-components", designComponentRoutes);
app.use("/api/templates", templateRoutes);
app.use("/api/designer/requests", designerRequestRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/delivery", deliveryRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/tailor", tailorRoutes);

app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "response from server 5000"
    })
});

app.get('/health', (req, res) => res.status(200).json({ status: 'ok' }));

const startServer = async()=>{
    try{
        const runtimeConfig = validateRuntimeConfig();
        await connectDB(runtimeConfig.mongodbUri);
        await verifyPaymentIndexReadiness();
        app.listen(runtimeConfig.port, runtimeConfig.host, () => {
            console.log(`Server is running in the port: ${runtimeConfig.port}`);
            
        })
    }catch(error){
        console.log(`server startup is failed: `, error.message);
        process.exit(1);
    }
}

if (require.main === module) startServer();

module.exports = { app, startServer, parseAllowedFrontendOrigins };
