const Order = require('../models/order');
const User = require('../models/user');
const { storedStatusValues } = require('../utils/orderStatus');

const getDashboardOverview = async (req, res) => {
    try {
        const [totalAssignedOrders, pendingOrders, activeOrders, completedOrders] = await Promise.all([
            Order.countDocuments({ assignedTailor: req.user._id }),
            Order.countDocuments({ assignedTailor: req.user._id, status: { $in: storedStatusValues('In_Production') } }),
            Order.countDocuments({ assignedTailor: req.user._id, status: { $in: storedStatusValues('Quality_Check') } }),
            Order.countDocuments({ assignedTailor: req.user._id, status: { $in: [...storedStatusValues('Ready_For_Dispatch'), ...storedStatusValues('Shipped'), ...storedStatusValues('Out_For_Delivery'), ...storedStatusValues('Delivered')] } })
        ]);
        res.status(200).json({ totalAssignedOrders, pendingOrders, activeOrders, completedOrders });
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch tailor dashboard', error: error.message });
    }
};

const getAssignedOrders = async (req, res) => {
    try {
        const orders = await Order.find({ assignedTailor: req.user._id })
            .populate('customerId', 'name email phone')
            .populate({
                path: 'customizationId',
                select: 'customizationName status designOptions measurementId',
                populate: { path: 'measurementId' }
            })
            .populate({
                path: 'items.customizationId',
                select: 'customizationName designOptions measurementId',
                populate: { path: 'measurementId' }
            })
            .sort({ createdAt: -1 });
        res.status(200).json({ count: orders.length, orders });
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch assigned orders', error: error.message });
    }
};

const updateTailoringProgress = async (req, res) => {
    const { id } = req.params;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    if (!require('mongoose').isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid order ID' });
    }
    if (note.length > 500) {
        return res.status(400).json({ message: 'Progress note must be 500 characters or fewer' });
    }
    try {
        const updated = await Order.findOneAndUpdate({
            _id: id,
            assignedTailor: req.user._id,
            status: { $in: storedStatusValues('In_Production') }
        }, {
            $set: { status: 'Quality_Check' },
            $push: {
                activityHistory: {
                    performedBy: req.user._id,
                    role: 'tailor',
                    action: 'tailoring_completed',
                    description: note || 'Tailoring is complete and ready for studio quality review',
                    createdAt: new Date()
                }
            }
        }, { new: true, runValidators: true });
        if (!updated) {
            return res.status(409).json({ message: 'Order is not assigned to you or has already moved from production' });
        }
        return res.status(200).json({ message: 'Tailoring progress submitted for quality review', order: updated });
    } catch (error) {
        return res.status(500).json({ message: 'Failed to update tailoring progress' });
    }
};

const getMonthlyReport = async (req, res) => {
    const year = Number(req.query.year);
    const month = Number(req.query.month);
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
        return res.status(400).json({ message: 'Provide a valid year and month' });
    }
    try {
        const startDate = new Date(year, month - 1, 1);
        const endDate = new Date(year, month, 1);
        const [assigned, completed] = await Promise.all([
            Order.countDocuments({ assignedTailor: req.user._id, createdAt: { $gte: startDate, $lt: endDate } }),
            Order.countDocuments({ assignedTailor: req.user._id, status: { $in: [...storedStatusValues('Ready_For_Dispatch'), ...storedStatusValues('Shipped'), ...storedStatusValues('Out_For_Delivery'), ...storedStatusValues('Delivered')] }, updatedAt: { $gte: startDate, $lt: endDate } })
        ]);
        res.status(200).json({ year, month, assigned, completed });
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch tailor report', error: error.message });
    }
};

const getProfile = async (req, res) => {
    const user = await User.findOne({ _id: req.user._id, role: 'tailor' }).select('-password');
    if (!user) return res.status(404).json({ message: 'Tailor not found' });
    res.status(200).json({ profile: user });
};

const updateProfile = async (req, res) => {
    const updates = {};
    if (req.body.name !== undefined || req.body.username !== undefined) updates.name = req.body.name ?? req.body.username;
    if (req.body.phone !== undefined) updates.phone = req.body.phone;
    if (req.body.professionalDetails !== undefined) updates.professionalDetails = req.body.professionalDetails;
    if (!Object.keys(updates).length) return res.status(400).json({ message: 'No valid profile fields provided' });
    try {
        const user = await User.findOneAndUpdate({ _id: req.user._id, role: 'tailor' }, { $set: updates }, { new: true, runValidators: true }).select('-password');
        res.status(200).json({ profile: user });
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
};

const updateAvailability = async (req, res) => {
    const { availabilityStatus } = req.body;
    if (!['available', 'unavailable'].includes(availabilityStatus)) return res.status(400).json({ message: 'Availability must be available or unavailable' });
    const user = await User.findOneAndUpdate({ _id: req.user._id, role: 'tailor' }, { $set: { availabilityStatus } }, { new: true }).select('availabilityStatus');
    res.status(200).json({ availabilityStatus: user.availabilityStatus });
};

module.exports = { getDashboardOverview, getAssignedOrders, updateTailoringProgress, getMonthlyReport, getProfile, updateProfile, updateAvailability };
