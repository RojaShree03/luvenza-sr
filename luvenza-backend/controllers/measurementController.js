const Measurement = require('../models/measurement');

const measurementBoundsCm = {
    height: [100, 230], bust: [50, 180], waist: [40, 180], hip: [50, 200],
    shoulder: [20, 65], sleeveLength: [10, 90], armhole: [15, 80], dressLength: [30, 180]
};
const validateMeasurementInput = measurements => {
    if (!measurements || typeof measurements !== 'object' || Array.isArray(measurements)) return 'Measurements are required';
    if (!['cm', 'inches'].includes(measurements.unit)) return 'Choose cm or inches for these measurements';
    const factor = measurements.unit === 'inches' ? 2.54 : 1;
    let provided = 0;
    for (const [key, raw] of Object.entries(measurements)) {
        if (key === 'unit' || raw === '' || raw === null || raw === undefined) continue;
        const bounds = measurementBoundsCm[key];
        if (!bounds || !Number.isFinite(Number(raw))) return `Invalid ${key} measurement`;
        provided += 1;
        const valueCm = Number(raw) * factor;
        if (valueCm < bounds[0] || valueCm > bounds[1]) return `${key} must be between ${bounds[0]} and ${bounds[1]} cm`;
    }
    if (!provided) return 'Enter at least one measurement';
    return null;
};

const validateProfileName = value => {
    if (typeof value !== 'string' || !value.trim()) return 'Profile name is required';
    if (value.trim().length > 100) return 'Profile name must be 100 characters or fewer';
    return null;
};

// GET - View all measurement profiles
const getMeasurements = async (req, res) => {
    try {
        const measurements = await Measurement.find({
            userId: req.user._id
        });

        res.status(200).json({
            success: true,
            count: measurements.length,
            measurements
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};


// GET - View one measurement profile
const getMeasurementById = async (req, res) => {
    try {
        const measurement = await Measurement.findOne({
            _id: req.params.id,
            userId: req.user._id
        });

        if (!measurement) {
            return res.status(404).json({
                message: 'Measurement profile not found'
            });
        }

        res.status(200).json({
            success: true,
            measurement
        });

    } catch (error) {
        res.status(400).json({ message: error.message });
    }
};


// POST - Save a new measurement profile
const createMeasurement = async (req, res) => {
    try {
        const { profileName, measurements } = req.body;

        const nameError = validateProfileName(profileName);
        if (nameError || !measurements) {
            return res.status(400).json({
                message: nameError || 'Profile name and measurements are required'
            });
        }
        const measurementError = validateMeasurementInput(measurements);
        if (measurementError) return res.status(400).json({ message: measurementError });

        const newMeasurement = await Measurement.create({
            userId: req.user._id,
            profileName,
            measurements
        });

        res.status(201).json({
            success: true,
            message: 'Measurement profile saved',
            measurement: newMeasurement
        });

    } catch (error) {
        res.status(400).json({ message: error.message });
    }
};


// PUT - Update a measurement profile
const updateMeasurement = async (req, res) => {
    try {
        const { profileName, measurements } = req.body;

        const measurement = await Measurement.findOne({
            _id: req.params.id,
            userId: req.user._id
        });

        if (!measurement) {
            return res.status(404).json({
                message: 'Measurement profile not found'
            });
        }

        if (profileName !== undefined) {
            const nameError = validateProfileName(profileName);
            if (nameError) return res.status(400).json({ message: nameError });
            measurement.profileName = profileName.trim();
        }

        if (measurements !== undefined) {
            const measurementError = validateMeasurementInput(measurements);
            if (measurementError) return res.status(400).json({ message: measurementError });
            measurement.measurements = measurements;
        }

        await measurement.save();

        res.status(200).json({
            success: true,
            message: 'Measurement profile updated',
            measurement
        });

    } catch (error) {
        res.status(400).json({ message: error.message });
    }
};


// DELETE - Delete a measurement profile
const deleteMeasurement = async (req, res) => {
    try {
        const measurement = await Measurement.findOneAndDelete({
            _id: req.params.id,
            userId: req.user._id
        });

        if (!measurement) {
            return res.status(404).json({
                message: 'Measurement profile not found'
            });
        }

        res.status(200).json({
            success: true,
            message: 'Measurement profile deleted'
        });

    } catch (error) {
        res.status(400).json({ message: error.message });
    }
};

module.exports = {
    getMeasurements,
    getMeasurementById,
    createMeasurement,
    updateMeasurement,
    deleteMeasurement,
    validateMeasurementInput,
    validateProfileName
};
