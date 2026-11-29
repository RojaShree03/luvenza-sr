const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const {
    placeOrder,
    getMyOrders,
    getOrderById,
    cancelOrder
} = require('../controllers/orderController');
const { startPaymentAttempt } = require('../controllers/paymentController');

router.post('/', authMiddleware, authorizeRoles('customer'), placeOrder);
router.post('/:orderId/payment-attempts', authMiddleware, authorizeRoles('customer'), startPaymentAttempt);
router.get('/my-orders', authMiddleware, getMyOrders);
router.get('/:id', authMiddleware, getOrderById);
router.put('/:id/cancel', authMiddleware, cancelOrder);

module.exports = router;
