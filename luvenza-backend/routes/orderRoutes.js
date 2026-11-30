const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const {
    placeOrder,
    getMyOrders,
    getOrderById,
    cancelOrder
} = require('../controllers/orderController');
const { startPaymentAttempt } = require('../controllers/paymentController');

const router = express.Router();

router.post('/', authMiddleware, authorizeRoles('customer'), placeOrder);
router.post('/:orderId/payment-attempts', authMiddleware, authorizeRoles('customer'), startPaymentAttempt);
router.get('/my-orders', authMiddleware, authorizeRoles('customer'), getMyOrders);
router.get('/:id', authMiddleware, getOrderById);
router.put('/:id/cancel', authMiddleware, authorizeRoles('customer'), cancelOrder);

module.exports = router;
