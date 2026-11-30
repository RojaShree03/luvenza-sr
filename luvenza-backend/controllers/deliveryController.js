
const mongoose = require("mongoose");

const User = require("../models/user.js");
const Order = require("../models/order.js");
const { normalizeOrderStatus, storedStatusValues, canTransitionOrderStatus } = require('../utils/orderStatus');

// Check MongoDB ID
const isValidId = (id) => mongoose.isValidObjectId(id);

// Record delivery activity
const addActivity = (order, userId, action, description) => {
    order.activityHistory.push({
        performedBy: userId,
        role: "deliver_partner",
        action,
        description,
        createdAt: new Date()
    });
};

// Update availability based on active deliveries
const updatePartnerAvailability = async (userId) => {
    const activeDelivery = await Order.exists({
        assignedDeliveryPartner: userId,
        status: {
            $in: [
                ...storedStatusValues('Shipped'),
                ...storedStatusValues('Out_For_Delivery')
            ]
        }
    });

    await User.findOneAndUpdate(
        { _id: userId, role: "deliver_partner" },
        {
            availabilityStatus: activeDelivery ? "busy" : "available"
        }
    );
};


// 1. View assigned deliveries
exports.getAssignedDeliveries = async (req, res) => {
    try {
        const orders = await Order.find({
            assignedDeliveryPartner: req.user._id,
            status: {
                $in: [
                    ...storedStatusValues('Shipped'),
                    ...storedStatusValues('Out_For_Delivery'),
                    ...storedStatusValues('Delivered')
                ]
            }
        })
        .populate("customerId", "name email phone address")
        .populate({
            path: "customizationId",
            populate: {
                path: "productId",
                select: "productName"
            }
        })
        .sort({ createdAt: -1 });

        res.status(200).json({
            count: orders.length,
            orders
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch assigned deliveries",
            error: error.message
        });
    }
};


// 2. View one assigned delivery
exports.getDeliveryById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!isValidId(id)) {
            return res.status(400).json({
                message: "Invalid order ID"
            });
        }

        const order = await Order.findOne({
            _id: id,
            assignedDeliveryPartner: req.user._id
        })
        .populate("customerId", "name email phone address")
        .populate({
            path: "customizationId",
            populate: {
                path: "productId",
                select: "productName"
            }
        });

        if (!order) {
            return res.status(404).json({
                message: "Delivery order not found"
            });
        }

        res.status(200).json({ order });

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch delivery details",
            error: error.message
        });
    }
};


// 3. Accept delivery assignment
exports.acceptDelivery = async (req, res) => {
    try {
        const { id } = req.params;

        if (!isValidId(id)) {
            return res.status(400).json({
                message: "Invalid order ID"
            });
        }

        const order = await Order.findOneAndUpdate(
            {
                _id: id,
                assignedDeliveryPartner: req.user._id,
                status: { $in: storedStatusValues('Shipped') },
                'deliveryDetails.acceptedAt': { $exists: false }
            },
            {
                $set: {
                    "deliveryDetails.acceptedAt": new Date()
                },
                $push: {
                    activityHistory: {
                        performedBy: req.user._id,
                        role: 'deliver_partner',
                        action: 'delivery_accepted',
                        description: 'Delivery assignment accepted',
                        createdAt: new Date()
                    }
                }
            },
            { new: true }
        );

        if (!order) {
            return res.status(400).json({
                message: "Order not found, already accepted, or not assigned to you"
            });
        }

        await updatePartnerAvailability(req.user._id);

        res.status(200).json({
            message: "Delivery assignment accepted",
            order
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to accept delivery",
            error: error.message
        });
    }
};


// 4. Reject delivery assignment
exports.rejectDelivery = async (req, res) => {
    try {
        const { id } = req.params;
        const { reason } = req.body;

        if (!isValidId(id)) {
            return res.status(400).json({
                message: "Invalid order ID"
            });
        }

        if (!reason || !reason.trim()) {
            return res.status(400).json({
                message: "Rejection reason is required"
            });
        }

        const order = await Order.findOneAndUpdate({
            _id: id,
            assignedDeliveryPartner: req.user._id,
            status: { $in: storedStatusValues('Shipped') },
            'deliveryDetails.acceptedAt': { $exists: false }
        }, {
            $set: {
                status: 'Ready_For_Dispatch',
                'deliveryDetails.rejectionReason': reason.trim()
            },
            $unset: { assignedDeliveryPartner: 1 },
            $push: {
                activityHistory: {
                    performedBy: req.user._id,
                    role: 'deliver_partner',
                    action: 'delivery_rejected',
                    description: `Delivery assignment rejected: ${reason.trim()}`,
                    createdAt: new Date()
                }
            }
        }, { new: true, runValidators: true });

        if (!order) {
            return res.status(400).json({
                message: "Order cannot be rejected. It may already be accepted or not assigned to you."
            });
        }

        await updatePartnerAvailability(req.user._id);

        res.status(200).json({
            message: "Delivery assignment rejected. It is available for reassignment.",
            order
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to reject delivery",
            error: error.message
        });
    }
};


// 5. Update delivery status
exports.updateDeliveryStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, trackingNote } = req.body;

        if (!isValidId(id)) {
            return res.status(400).json({
                message: "Invalid order ID"
            });
        }

        const order = await Order.findOne({
            _id: id,
            assignedDeliveryPartner: req.user._id
        });

        if (!order) {
            return res.status(404).json({
                message: "Assigned delivery not found"
            });
        }

        // Only allow valid next steps
        const currentStatus = normalizeOrderStatus(order.status);
        const nextStatus = normalizeOrderStatus(status);
        if (!nextStatus || !canTransitionOrderStatus(currentStatus, nextStatus, 'deliver_partner')
            || !['Out_For_Delivery', 'Delivered'].includes(nextStatus)) {
            return res.status(400).json({
                message: "Invalid delivery status transition"
            });
        }
        if (!order.deliveryDetails?.acceptedAt) {
            return res.status(409).json({ message: 'Accept this delivery assignment before updating its status' });
        }
        if (nextStatus === 'Out_For_Delivery') {
            const customer = await User.findById(order.customerId).select('address');
            const address = customer?.address || {};
            const requiredAddressFields = ['addressLine1', 'city', 'state', 'postalCode', 'country'];
            if (requiredAddressFields.some(field => typeof address[field] !== 'string' || !address[field].trim())) {
                return res.status(409).json({ message: 'The customer must complete a delivery address before dispatch' });
            }
        }

        const details = order.deliveryDetails?.toObject
            ? order.deliveryDetails.toObject()
            : (order.deliveryDetails || {});

        if (nextStatus === "Out_For_Delivery") {
            details.pickedUpAt = new Date();
        }

        if (nextStatus === "Delivered") {
            details.deliveredAt = new Date();
        }

        if (trackingNote) {
            details.trackingNote = trackingNote;
        }

        order.deliveryDetails = details;

        addActivity(
            order,
            req.user._id,
            nextStatus,
            nextStatus === "Delivered"
                ? "Order successfully delivered"
                : "Order picked up and is out for delivery"
        );

        const updated = await Order.findOneAndUpdate({
            _id: order._id,
            assignedDeliveryPartner: req.user._id,
            status: { $in: storedStatusValues(currentStatus) },
            'deliveryDetails.acceptedAt': { $exists: true }
        }, {
            $set: { status: nextStatus, deliveryDetails: details },
            $push: { activityHistory: order.activityHistory[order.activityHistory.length - 1] }
        }, { new: true, runValidators: true });
        if (!updated) return res.status(409).json({ message: 'Order status changed; reload and retry' });

        if (nextStatus === "Delivered") {
            await updatePartnerAvailability(req.user._id);
        }

        res.status(200).json({
            message: `Order status updated to ${status}`,
            order: updated
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to update delivery status",
            error: error.message
        });
    }
};


// 6. Update availability
exports.updateAvailability = async (req, res) => {
    try {
        const { availabilityStatus } = req.body;

        if (!["available", "unavailable"].includes(availabilityStatus)) {
            return res.status(400).json({
                message: "Availability must be available or unavailable"
            });
        }

        if (availabilityStatus === "available") {
            const activeDelivery = await Order.exists({
                assignedDeliveryPartner: req.user._id,
                status: {
                    $in: [
                        ...storedStatusValues('Shipped'),
                        ...storedStatusValues('Out_For_Delivery')
                    ]
                }
            });

            if (activeDelivery) {
                return res.status(400).json({
                    message: "Complete or reject active deliveries before becoming available"
                });
            }
        }

        const partner = await User.findOneAndUpdate(
            {
                _id: req.user._id,
                role: "deliver_partner",
                isActive: true,
                isApproved: true
            },
            { availabilityStatus },
            { new: true }
        ).select("-password");

        if (!partner) {
            return res.status(403).json({
                message: "Delivery partner account is inactive or not approved"
            });
        }

        res.status(200).json({
            message: "Availability updated",
            availabilityStatus: partner.availabilityStatus
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to update availability",
            error: error.message
        });
    }
};


// 7. View own profile
exports.getDeliveryProfile = async (req, res) => {
    try {
        const partner = await User.findOne({
            _id: req.user._id,
            role: "deliver_partner"
        }).select("-password");

        if (!partner) {
            return res.status(404).json({
                message: "Delivery partner not found"
            });
        }

        res.status(200).json({ partner });

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch profile",
            error: error.message
        });
    }
};


// 8. Update own profile
exports.updateDeliveryProfile = async (req, res) => {
    try {
        const { username, phone, deliveryDetails } = req.body;

        const updates = {};

        if (username !== undefined) updates.name = username;
        if (phone !== undefined) updates.phone = phone;

        if (deliveryDetails !== undefined) {
            updates.deliveryDetails = deliveryDetails;
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                message: "No valid fields provided"
            });
        }

        const partner = await User.findOneAndUpdate(
            {
                _id: req.user._id,
                role: "deliver_partner"
            },
            { $set: updates },
            { new: true, runValidators: true }
        ).select("-password");

        if (!partner) {
            return res.status(404).json({
                message: "Delivery partner not found"
            });
        }

        res.status(200).json({
            message: "Profile updated successfully",
            partner
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to update profile",
            error: error.message
        });
    }
};


// 9. Dashboard overview
exports.getDashboardOverview = async (req, res) => {
    try {
        const partnerId = req.user._id;

        const [
            totalAssigned,
            pending,
            accepted,
            outForDelivery,
            delivered,
            partner
        ] = await Promise.all([
            Order.countDocuments({
                assignedDeliveryPartner: partnerId
            }),
            Order.countDocuments({
                assignedDeliveryPartner: partnerId,
                status: { $in: storedStatusValues('Shipped') }
            }),
            Order.countDocuments({
                assignedDeliveryPartner: partnerId,
                status: { $in: storedStatusValues('Shipped') }
            }),
            Order.countDocuments({
                assignedDeliveryPartner: partnerId,
                status: { $in: storedStatusValues('Out_For_Delivery') }
            }),
            Order.countDocuments({
                assignedDeliveryPartner: partnerId,
                status: { $in: storedStatusValues('Delivered') }
            }),
            User.findById(partnerId).select("availabilityStatus")
        ]);

        res.status(200).json({
            totalAssigned,
            pending,
            accepted,
            outForDelivery,
            delivered,
            availabilityStatus: partner?.availabilityStatus
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch dashboard overview",
            error: error.message
        });
    }
};


// 10. Delivery order statistics
exports.getDeliveryStatistics = async (req, res) => {
    try {
        const statistics = await Order.aggregate([
            {
                $match: {
                    assignedDeliveryPartner: req.user._id
                }
            },
            {
                $group: {
                    _id: "$status",
                    count: { $sum: 1 }
                }
            },
            {
                $sort: { _id: 1 }
            }
        ]);

        res.status(200).json({ statistics });

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch delivery statistics",
            error: error.message
        });
    }
};


// 11. Performance report
exports.getPerformanceReport = async (req, res) => {
    try {
        const report = await Order.aggregate([
            {
                $match: {
                    assignedDeliveryPartner: req.user._id,
                    status: { $in: storedStatusValues('Delivered') },
                    "deliveryDetails.pickedUpAt": { $ne: null },
                    "deliveryDetails.deliveredAt": { $ne: null }
                }
            },
            {
                $project: {
                    durationMinutes: {
                        $divide: [
                            {
                                $subtract: [
                                    "$deliveryDetails.deliveredAt",
                                    "$deliveryDetails.pickedUpAt"
                                ]
                            },
                            60000
                        ]
                    }
                }
            },
            {
                $group: {
                    _id: null,
                    completedDeliveries: { $sum: 1 },
                    averageDeliveryMinutes: {
                        $avg: "$durationMinutes"
                    }
                }
            }
        ]);

        res.status(200).json({
            performance: report[0] || {
                completedDeliveries: 0,
                averageDeliveryMinutes: 0
            }
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch performance report",
            error: error.message
        });
    }
};


// 12. Recent activity
exports.getRecentActivity = async (req, res) => {
    try {
        const orders = await Order.find({
            "activityHistory.performedBy": req.user._id
        })
        .select("activityHistory customerId")
        .sort({ updatedAt: -1 })
        .limit(20);

        const activities = [];

        orders.forEach((order) => {
            order.activityHistory.forEach((activity) => {
                if (
                    activity.performedBy &&
                    activity.performedBy.toString() === req.user._id.toString()
                ) {
                    activities.push({
                        orderId: order._id,
                        action: activity.action,
                        description: activity.description,
                        date: activity.createdAt
                    });
                }
            });
        });

        activities.sort(
            (a, b) => new Date(b.date) - new Date(a.date)
        );

        res.status(200).json({
            activities: activities.slice(0, 20)
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch recent activity",
            error: error.message
        });
    }
};


// 13. Monthly report
exports.getMonthlyReport = async (req, res) => {
    try {
        const year = Number(req.query.year);
        const month = Number(req.query.month);

        if (
            !Number.isInteger(year) ||
            !Number.isInteger(month) ||
            month < 1 ||
            month > 12
        ) {
            return res.status(400).json({
                message: "Provide a valid year and month"
            });
        }

        const startDate = new Date(year, month - 1, 1);
        const endDate = new Date(year, month, 1);

        const [
            assigned,
            completed
        ] = await Promise.all([
            Order.countDocuments({
                assignedDeliveryPartner: req.user._id,
                createdAt: { $gte: startDate, $lt: endDate }
            }),
            Order.countDocuments({
                assignedDeliveryPartner: req.user._id,
                status: { $in: storedStatusValues('Delivered') },
                "deliveryDetails.deliveredAt": {
                    $gte: startDate,
                    $lt: endDate
                }
            })
        ]);

        res.status(200).json({
            year,
            month,
            assigned,
            completed
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch monthly report",
            error: error.message
        });
    }
};
