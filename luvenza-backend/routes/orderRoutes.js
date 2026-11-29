const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const { getMyOrders } = require('../controllers/customerOrderController');

<<<<<<< HEAD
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
=======
const router = express.Router();
router.get('/', authMiddleware, authorizeRoles('customer'), getMyOrders);

module.exports = router;
>>>>>>> 5c7af91694dfeb1642fa40146b7919ab9f01707f
